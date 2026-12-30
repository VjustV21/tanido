import { Color, PointLight, Vector3, type Camera, type Object3D } from 'three';
import { isFinisher } from '../../sim/combat/arsenal';
import type { EnemyId } from '../../sim/enemies/defs';
import type { SimEvent } from '../../sim/events';
import type { Tones } from '../look';
import { PAL } from '../palette';
import { Particles } from './particles';
import { Rubble, type Matter } from './rubble';

const HOT = new Color(1.6, 0.95, 0.6);
/** Coral de los Mudos y del peligro. El de cada personaje viene en `Tones`. */
const CORAL = new Color(1.5, 0.45, 0.32);
const COLD = new Color(0.7, 1.15, 1.6);
const EMBER = new Color(1.3, 0.55, 0.3);
const WHITE = new Color(1.7, 1.5, 1.2);
const STRAW = new Color(0.62, 0.47, 0.26);
const WAX = new Color(1.15, 0.82, 0.42);
/** De qué está hecho quien recibe: salta bronce, cera o paja. */
const MATTER: Partial<Record<EnemyId, Matter>> = {
  pabilo: 'cera', goteron: 'cera', madre: 'cera', celador: 'bronce', sacristan: 'bronce', campanero: 'bronce', campanilla: 'bronce', marquesa: 'bronce', tiznado: 'tela', cascajo: 'bronce', derrumbe: 'bronce', acomodador: 'tela', figurin: 'tela', tramoyista: 'tela', director: 'tela', sereno: 'tela', esgrimista: 'tela', crupier: 'tela', portero: 'bronce', sombra: 'tela', oni: 'tela', esquirla: 'bronce', fuelle: 'tela', yunque: 'bronce', mano: 'bronce', diana: 'bronce', gatera: 'bronce', metronomo: 'bronce', muneco: 'paja', muneco_blindado: 'bronce', polilla: 'tela',
};
/** Qué salta con este golpe: de una guardia, siempre bronce. */
export const matterOf = (e: Extract<SimEvent, { type: 'hit' }>): Matter => (e.reaction === 'guardia' ? 'bronce' : (MATTER[e.kind ?? 'pabilo'] ?? 'cera'));
const DUST = PAL.stoneLight.clone().lerp(PAL.mist, 0.4);

interface Flare {
  light: PointLight;
  life: number;
  power: number;
}

export interface FeelSink {
  shake(amount: number): void;
  kick(fov: number): void;
  /** Empujón breve hacia un rumbo; `down` 0..1 lo inclina hacia el suelo. */
  jolt(yaw: number, down: number, amount: number): void;
  screenFlash(kind: 'daño' | 'parada' | 'perfecta' | 'repique', amount: number): void;
}

/** Traduce eventos de la simulación a luz, partículas y sacudida. */
export class Effects {
  readonly particles: Particles;
  /** Grietas, arañazos y cascotes. */
  readonly rubble: Rubble;
  private readonly flares: Flare[] = [];
  private readonly p = new Vector3();
  private ambientClock = 0;
  private auraClock = 0;
  /** Golpes ya dibujados en este cuadro. */
  private crowd = 0;
  /** Resonancia (0..5) y Repique, que visten los golpes. */
  rank = 0;
  repique = false;
  /** Rumbo del último golpe ligero de armas respecto al frente, o `null` si es de los que pesan. */
  lash: number | null = null;
  /** 0..1, de las opciones de accesibilidad. */
  flashScale = 1;

  constructor(scene: Object3D, private readonly feel: FeelSink, private readonly tones: Tones) {
    this.particles = new Particles(scene);
    this.rubble = new Rubble(scene, tones.gold);
    for (let i = 0; i < 2; i++) {
      const light = new PointLight(0xffffff, 0, 11, 1.6);
      scene.add(light);
      this.flares.push({ light, life: 0, power: 0 });
    }
  }

  /** Un fogonazo que ilumina de verdad lo que tiene alrededor. */
  flare(p: Vector3, color: Color, power: number, life = 0.16): void {
    const f = this.flares.reduce((a, b) => (a.life < b.life ? a : b));
    f.light.color.copy(color);
    f.light.position.copy(p);
    f.power = power * this.flashScale * this.tones.flare;
    f.life = life;
    f.light.userData['max'] = life;
  }

  /** Sacudida dirigida, para quien pega con peso. Como toda sacudida, solo si `attack` es un remate. */
  jolt(yaw: number, down: number, amount: number, attack: string | undefined): void {
    if (isFinisher(attack)) this.feel.jolt(yaw, down, amount);
  }
  /** La cámara acusa un golpe: el campo de visión, con todos los que pesan; la sacudida, solo con los remates. */
  private blow(e: Extract<SimEvent, { type: 'hit' }>, shake: number): void {
    const top = e.power === 'devastador';
    const last = top || isFinisher(e.attack);
    if (last) this.feel.shake((top ? 0.62 : 0.34) * shake);
    if (last || e.power === 'pesado') this.feel.kick(top ? -4 : last ? -2.4 : -1.2);
  }
  /** Lo que se desprende de quien recibe el golpe, en `this.p`: el bronce chispea, la cera gotea y la paja y la tela hacen polvo. */
  private chip(e: Extract<SimEvent, { type: 'hit' }>, of: Matter, big: boolean, k: number): void {
    const { particles: fx, p } = this;
    const n = Math.ceil((big ? 9 : 5) * k);
    if (of === 'bronce') {
      fx.sparks(p, e.yaw, n + 2, big ? 15 : 11, 2.4, HOT, 0.028, 0.4, 0.03);
      return;
    }
    if (of !== 'cera') {
      fx.puffs(p, big ? 4 : 2, 0.16, 1.5, of === 'paja' ? STRAW : PAL.clothLight, 0.5, 0.17);
      return;
    }
    for (let i = 0; i < n; i++) {
      const a = e.yaw + (Math.random() - 0.5) * 1.8;
      const v = 2 + Math.random() * (big ? 6 : 4);
      fx.add('spark', p, { v: fx.vel.set(Math.sin(a) * v, 1.5 + Math.random() * 3.5, Math.cos(a) * v), color: WAX, size: 0.055, max: 0.45 + Math.random() * 0.3, gravity: 19, drag: 0.8, alpha: 0.85 });
    }
    if (big) fx.puffs(p, 2, 0.12, 1.2, PAL.wax, 0.35, 0.16);
  }
  /** Una pisada con carga: algo de polvo. */
  tread(at: Vector3, k: number): void {
    this.p.copy(at).setY(at.y - 0.05);
    this.particles.puffs(this.p, 2, 0.08, 0.7 + k * 0.5, DUST, 0.2 + k * 0.12, 0.16 + k * 0.08);
  }

  onEvent(e: SimEvent): void {
    const { particles: fx, feel, p } = this;
    const shake = this.tones.shake ?? 1;
    const { main, hot, gold } = this.tones;
    const star = (size: number, color: Color, max: number, rot: number): void =>
      fx.add('star', p, { color, size, grow: size * 0.5, max, rot, alpha: 0.35 + 0.65 * this.flashScale });

    switch (e.type) {
      case 'hit': {
        p.set(e.pos.x, e.pos.y, e.pos.z);
        const big = e.power !== 'ligero';
        const blocked = e.reaction === 'guardia';
        // Diez golpes en el mismo instante no pueden ser diez fogonazos.
        const k = 1 / (1 + Math.max(0, this.crowd++ - 1) * 0.5);
        this.chip(e, matterOf(e), big, k);
        if (this.lash !== null) {
          this.lashHit(e.yaw + this.lash, big, blocked, k);
          this.blow(e, 1);
          if (e.bell) fx.add('ring', p, { color: main, size: 5, max: 0.5, alpha: 0.7 });
          break;
        }
        star((big ? 2.7 : 1.8) * k, blocked ? COLD : hot, big ? 0.17 : 0.12, 0.3 + Math.random() * 1.2);
        fx.sparks(p, e.yaw, Math.ceil((big ? 20 : 11) * k), big ? 17 : 12, big ? 2.1 : 1.3, blocked ? COLD : big ? hot : main);
        if (big) fx.puffs(p, 4, 0.2, 2, DUST, 0.5, 0.2);
        // Cada rango viste el golpe: más chispa, luego anillo, luego destello largo.
        if (!blocked && this.rank >= 2) fx.sparks(p, e.yaw, this.rank * 2, 10 + this.rank, 2.4, this.tones.rank[this.rank]!, 0.05, 0.6);
        if (!blocked && this.rank >= 3) fx.add('ring', p, { color: this.tones.rank[this.rank]!, size: big ? 2.8 : 1.7, max: 0.22, alpha: 0.3 + this.rank * 0.05 });
        if (this.rank >= 5) star(big ? 4 : 2.6, WHITE, 0.14, 0);
        if (e.bell) {
          fx.add('ring', p, { color: main, size: 5, max: 0.5, alpha: 0.7 });
        }
        this.flare(p, blocked ? COLD : main, big ? 26 : 13);
        this.blow(e, shake);
        break;
      }
      case 'shock': {
        p.set(e.pos.x, e.pos.y + 0.08, e.pos.z);
        fx.add('ring', p, { color: main, size: e.radius * 1.15, max: 0.34, alpha: 0.75 });
        fx.add('ring', p, { color: hot, size: e.radius * 0.7, max: 0.2, alpha: 0.4 });
        fx.puffs(p, Math.round(6 + e.radius * 2), e.radius * 0.45, e.radius * 1.7, DUST, 0.75, 0.34);
        for (let i = 0; i < e.radius * 4; i++) {
          const a = Math.random() * 6.28;
          fx.add('spark', p, {
            v: fx.vel.set(Math.sin(a) * 6 * Math.random(), 4 + Math.random() * 7, Math.cos(a) * 6 * Math.random()),
            color: EMBER, size: 0.05, max: 0.3 + Math.random() * 0.4, gravity: 22, drag: 1.5, floor: e.pos.y,
          });
        }
        this.flare(p, main, 22, 0.2);
        if (e.power === 'devastador') feel.shake((0.1 + e.radius * 0.055) * shake);
        break;
      }
      case 'guardBreak':
        p.set(e.pos.x, e.pos.y, e.pos.z);
        star(3.6, COLD, 0.24, 0.4);
        fx.sparks(p, 0, 34, 15, 6.28, HOT, 0.07, 0.6);
        feel.kick(-2.5);
        break;
      case 'parry':
        p.set(e.pos.x, e.pos.y, e.pos.z);
        star(3.8, COLD, 0.26, 0.2);
        star(2, HOT, 0.16, 0.98);
        fx.add('ring', p, { color: COLD, size: 4.2, max: 0.4, alpha: 0.9 });
        fx.sparks(p, 0, 36, 19, 6.28, COLD, 0.05, 0.4);
        this.flare(p, COLD, 46, 0.26);
        feel.kick(-3);
        feel.screenFlash('parada', 1);
        break;
      case 'perfect':
        p.set(e.pos.x, e.pos.y - 0.9, e.pos.z);
        fx.add('ring', p, { color: COLD, size: 8, max: 0.5, alpha: 0.28 });
        feel.kick(3);
        feel.screenFlash('perfecta', 1);
        break;
      case 'dodge':
        p.set(e.pos.x, e.pos.y + 0.1, e.pos.z);
        if (!e.air) fx.puffs(p, 5, 0.2, 1.6, DUST, 0.5, 0.26);
        feel.kick(1.5);
        break;
      case 'charge':
        if (e.full) feel.kick(2);
        break;
      case 'playerHit':
        p.set(e.pos.x, e.pos.y, e.pos.z);
        star(2.4, CORAL, 0.16, 0.7);
        fx.sparks(p, e.yaw, 10, 9, 2, CORAL);
        this.flare(p, CORAL, 16);
        feel.screenFlash('daño', 1);
        break;
      case 'playerDeath':
        p.set(e.pos.x, e.pos.y + 1, e.pos.z);
        fx.sparks(p, 0, 40, 8, 6.28, CORAL, 0.06, 0.8);
        feel.screenFlash('daño', 1.4);
        break;
      case 'respawn':
        p.set(e.pos.x, e.pos.y + 0.1, e.pos.z);
        fx.add('ring', p, { color: main, size: 4, max: 0.7, alpha: 0.9 });
        break;
      case 'jump':
        p.set(e.pos.x, e.pos.y + 0.05, e.pos.z);
        if (e.kind === 'suelo') fx.puffs(p, 5, 0.2, 1.8, DUST, 0.42, 0.26);
        else fx.add('ring', p, { color: e.kind === 'pisotón' ? hot : main, size: 1.5, max: 0.3, alpha: 0.7 });
        break;
      case 'land':
        p.set(e.pos.x, e.pos.y, e.pos.z);
        if (e.speed > 7) fx.puffs(p, 7, 0.3, 2.4, DUST, 0.45, 0.28);
        if (e.load > 0 && e.speed > 5) {
          // Con carga la caída levanta una corona de polvo.
          const k = Math.min(1, e.speed / 20) * e.load;
          fx.puffs(p, Math.round(6 + 10 * k), 0.45, 2.6 + 3 * k, DUST, 0.42 + 0.3 * k, 0.3);
        }
        break;
      case 'crash':
        p.set(e.pos.x, e.pos.y + 0.05, e.pos.z);
        fx.add('ring', p, { color: EMBER, size: 1.8, max: 0.26, alpha: 0.7 });
        fx.puffs(p, 8, 0.4, 3, DUST, 0.6, 0.32);
        break;
      case 'glint':
        p.set(e.pos.x, e.pos.y, e.pos.z);
        star(2.8, e.parryable ? COLD : CORAL, 0.26, 0);
        break;
      case 'death':
        p.set(e.pos.x, e.pos.y + 0.9, e.pos.z);
        fx.sparks(p, e.yaw, 26, 11, 4, EMBER, 0.06, 0.6);
        fx.puffs(p, 7, 0.3, 2.2, PAL.clothLight, 0.9, 0.34);
        fx.add('ring', p, { color: CORAL, size: 2.6, max: 0.34, alpha: 0.6 });
        if (e.last) feel.kick(-3);
        break;
      case 'spawn':
        p.set(e.pos.x, e.pos.y + 0.06, e.pos.z);
        fx.add('ring', p, { color: CORAL, size: 1.7, max: 0.8, alpha: 0.8 });
        fx.puffs(p, 5, 0.4, 0.8, PAL.clothLight, 0.8, 0.3);
        break;
      case 'bell':
        p.set(e.pos.x, e.pos.y, e.pos.z);
        fx.add('ring', p, { color: CORAL, size: 12, max: 0.9, alpha: 0.7 });
        break;
      case 'enemyShock':
        p.set(e.pos.x, e.pos.y + 0.08, e.pos.z);
        fx.add('ring', p, { color: CORAL, size: e.radius * 1.1, max: 0.4, alpha: 1 });
        fx.puffs(p, 14, e.radius * 0.5, e.radius * 1.6, DUST, 0.9, 0.4);
        this.flare(p, CORAL, 26, 0.22);
        break;
      case 'swap':
        if (e.combo) feel.kick(1.5);
        break;
      case 'hookGrab':
        p.set(e.pos.x, e.pos.y, e.pos.z);
        star(2.2, hot, 0.14, 0.6);
        fx.sparks(p, 0, 12, 9, 6.28, hot);
        if (e.mode === 'ir') feel.kick(4);
        break;
      case 'rank':
        if (e.up) feel.kick(1 + e.rank * 0.4);
        break;
      case 'repique':
        p.set(e.pos.x, e.pos.y + 0.1, e.pos.z);
        if (!e.on) {
          fx.add('ring', p, { color: gold, size: 3, max: 0.5, alpha: 0.4 });
          break;
        }
        for (const [size, max, alpha] of [[14, 0.7, 0.4], [9, 0.5, 0.3]] as const) fx.add('ring', p, { color: gold, size, max, alpha });
        p.y += 1;
        fx.sparks(p, 0, 40, 20, 6.28, gold, 0.05, 0.7);
        this.flare(p, gold, 26, 0.4);
        feel.shake(0.6);
        feel.kick(-5);
        feel.screenFlash('repique', 1);
        break;
      case 'burpStart':
      case 'bearStart':
      case 'oniStart':
      case 'rainStart':
        feel.kick(-4);
        break;
      case 'burp':
        feel.shake(0.85);
        feel.kick(6);
        break;
      case 'oniStrike':
        feel.shake(0.8);
        feel.kick(6);
        break;
      case 'shield':
        p.set(e.pos.x, e.pos.y, e.pos.z);
        star(3, gold, 0.24, 0.2);
        fx.sparks(p, 0, 34, 15, 6.28, gold, 0.07, 0.6);
        feel.shake(0.3);
        break;
      case 'revive':
        p.set(e.pos.x, e.pos.y + 0.1, e.pos.z);
        for (const [size, max, alpha] of [[13, 0.8, 0.5], [6, 0.5, 0.4]] as const) fx.add('ring', p, { color: gold, size, max, alpha });
        feel.shake(0.7);
        feel.screenFlash('repique', 1.3);
        break;
      case 'hour':
        p.set(e.pos.x, e.pos.y + 0.1, e.pos.z);
        fx.add('ring', p, { color: gold, size: 20, max: 0.9, alpha: 0.35 });
        feel.kick(-3);
        break;
      case 'meteorHit':
        if (!e.big) break;
        feel.shake(0.8);
        feel.kick(6);
        break;
      case 'oni':
      case 'rain':
      case 'bear':
        if (!e.on) break;
        feel.shake(0.7);
        feel.kick(5);
        break;
      case 'echo':
        p.set(e.pos.x, e.pos.y, e.pos.z);
        fx.add('ring', p, { color: gold, size: 1.9, max: 0.26, alpha: 0.75 });
        star(1.5, gold, 0.12, 0.785);
        break;
      case 'shot':
        p.set(e.pos.x, e.pos.y, e.pos.z);
        fx.sparks(p, 0, 8, 5, 6.28, CORAL);
        this.flare(p, CORAL, 12, 0.12);
        break;
      case 'reflect':
        p.set(e.pos.x, e.pos.y, e.pos.z);
        star(2.8, COLD, 0.2, 0.4);
        fx.sparks(p, 0, 16, 13, 6.28, COLD);
        break;
      case 'splash':
        p.set(e.pos.x, e.pos.y, e.pos.z);
        fx.sparks(p, 0, 14, 7, 6.28, CORAL, 0.06, 0.6);
        fx.puffs(p, 4, 0.1, 1.4, PAL.wax, 0.4, 0.3);
        break;
      case 'pour':
        p.set(e.pos.x, e.pos.y + 0.12, e.pos.z);
        fx.sparks(p, 0, 12, 5, 6.28, EMBER, 0.06, 0.5);
        fx.puffs(p, 6, e.radius * 0.5, e.radius * 0.8, PAL.wax, 0.5, 0.3);
        break;
      case 'draft':
        p.set(e.pos.x, e.pos.y + 0.2, e.pos.z);
        fx.add('ring', p, { color: gold, size: 3.4, max: 0.5, alpha: 0.5 });
        fx.puffs(p, 8, 1, 2, DUST, 0.7, 0.3);
        break;
      case 'hop':
        p.set(e.pos.x, e.pos.y + 0.1, e.pos.z);
        fx.puffs(p, 8, 0.4, 2.4, DUST, 0.6, 0.32);
        break;
      case 'chime':
        p.set(e.pos.x, e.pos.y, e.pos.z);
        for (const [size, max, alpha] of [[16, 1, 0.6], [9, 0.7, 0.5]] as const) fx.add('ring', p, { color: CORAL, size, max, alpha });
        fx.sparks(p, 0, 34, 13, 6.28, EMBER, 0.05, 0.9);
        this.flare(p, CORAL, 24, 0.5);
        feel.kick(-3);
        break;
      case 'mover':
        p.set(e.pos.x, e.pos.y, e.pos.z);
        if (e.end) fx.puffs(p, 14, 1.6, 3.4, DUST, 1.1, 0.5);
        break;
      case 'checkpoint':
        p.set(e.pos.x, e.pos.y + 0.15, e.pos.z);
        fx.add('ring', p, { color: gold, size: 4.5, max: 0.8, alpha: 0.8 });
        if (e.first) fx.sparks(p, 0, 18, 6, 6.28, gold, 0.045, 0.9);
        break;
      case 'echoHeard':
        p.set(e.pos.x, e.pos.y + 1.25, e.pos.z);
        fx.sparks(p, 0, 22, 4, 6.28, CORAL, 0.045, 1);
        fx.add('ring', p, { color: CORAL, size: 3, max: 0.7, alpha: 0.6 });
        break;
      case 'bossEnter':
        p.set(e.pos.x, e.pos.y + 0.1, e.pos.z);
        fx.add('ring', p, { color: CORAL, size: 11, max: 0.8, alpha: 0.9 });
        feel.kick(-4);
        break;
      case 'bossPhase':
        p.set(e.pos.x, e.pos.y + 2.4, e.pos.z);
        for (const [size, max, alpha] of [[20, 1, 0.55], [11, 0.7, 0.6]] as const) fx.add('ring', p, { color: CORAL, size, max, alpha });
        fx.sparks(p, 0, 46, 16, 6.28, EMBER, 0.06, 0.9);
        this.flare(p, CORAL, 30, 0.5);
        feel.kick(-4);
        break;
      case 'crumble':
        for (let i = 0; i < 9; i++) {
          p.set(e.pos.x + Math.sin(i * 0.7) * 9, e.pos.y, e.pos.z + Math.cos(i * 0.7) * 9);
          fx.puffs(p, 6, 2, 4, DUST, 1.5, 0.8);
        }
        feel.kick(4);
        break;
      case 'bossKneel':
        p.set(e.pos.x, e.pos.y + 1.4, e.pos.z);
        star(4, CORAL, 0.3, 0.3);
        fx.sparks(p, 0, 40, 12, 6.28, EMBER, 0.06, 0.9);
        break;
      case 'finale':
        p.set(e.pos.x, e.pos.y + 1.6, e.pos.z);
        star(7, WHITE, 0.5, 0.2);
        for (const [size, max] of [[26, 1.6], [16, 1.1], [8, 0.7]] as const) fx.add('ring', p, { color: gold, size, max, alpha: 0.6 });
        fx.sparks(p, 0, 70, 20, 6.28, gold, 0.06, 1.2);
        this.flare(p, gold, 40, 0.8);
        feel.shake(0.75);
        feel.kick(-6);
        feel.screenFlash('repique', 1.4);
        break;
      case 'ring':
      case 'encounter':
      case 'learned':
      case 'regionDone':
      case 'progress':
      case 'hookCast':
      case 'wave':
      case 'wavesClear':
      case 'swing':
      case 'parryStart':
      case 'wallrun':
      case 'telegraph':
      case 'enemySwing':
      // Cosa de cada personaje: las dibuja su `Flair`.
      case 'attackEnd':
      case 'release':
      case 'waveOut':
      case 'waveEnd':
      case 'buried':
      case 'grab':
      case 'seal':
      case 'detonate':
      case 'meteor':
        break;
    }
  }

  /**
   * Impacto de un arma ligera en `this.p`: un filo de luz, chispas hacia donde va el golpe y una onda
   * vertical muy breve. Más pequeño que el de un arma pesada: aquí manda ver el arma y a quién pega.
   */
  private lashHit(yaw: number, big: boolean, blocked: boolean, k: number): void {
    const { particles: fx, p, rank } = this;
    const tone = blocked ? COLD : this.tones.rank[rank]!;
    fx.add('star', p, { color: blocked ? COLD : this.tones.snap, size: (big ? 1.15 : 0.8) * k, grow: 0.25, max: big ? 0.12 : 0.085, rot: 0.5 + Math.random() * 0.6, alpha: (big ? 0.6 : 0.8) * (0.4 + 0.6 * this.flashScale) });
    fx.sparks(p, yaw, Math.ceil((big ? 13 : 8) * k) + (blocked ? 0 : rank), big ? 15 : 12, big ? 1.5 : 0.9, blocked ? COLD : this.tones.spark, 0.036, 0.25, 0.026);
    fx.add('ring', p, { color: tone, size: (big ? 1.5 : 0.85) * (1 + rank * 0.06), max: big ? 0.2 : 0.14, alpha: (0.3 + rank * 0.06) * k, face: yaw });
    if (rank >= 3 && !blocked) fx.sparks(p, yaw, rank, 18, 0.6, tone, 0.05, 0.3, 0.026);
    this.flare(p, blocked ? COLD : this.tones.main, big ? 3.2 : 2.4, 0.1);
  }

  /** Las cuerdas contra las losas: una hilera de polvo y chispas bajas. */
  lashGround(at: Vector3, yaw: number, floor: number): void {
    this.p.set(at.x, at.y, at.z);
    this.particles.puffs(this.p, 3, 0.15, 1.8, DUST, 0.36, 0.26);
    this.particles.sparks(this.p, yaw, 3, 7, 5, this.tones.spark, 0.034, 0.7, 0.03);
    const [s, c] = [Math.sin(yaw) * 0.45, Math.cos(yaw) * 0.45];
    this.rubble.scrape({ x: at.x - s, y: 0, z: at.z - c }, { x: at.x + s, y: 0, z: at.z + c }, floor, 0.07, 0.5);
  }

  /** Chispas continuas: martillo arrastrado, carga y brasas de ambiente. */
  drag(p: Vector3, yaw: number): void {
    if (Math.random() < 0.4) this.particles.sparks(p, yaw + Math.PI, 1, 5, 0.8, EMBER, 0.03, 0.4);
  }
  chargeUp(p: Vector3, k: number): void {
    const a = Math.random() * 6.28;
    const r = 0.9 + Math.random() * 0.5;
    this.p.set(p.x + Math.sin(a) * r, p.y + (Math.random() - 0.5) * 1.4, p.z + Math.cos(a) * r);
    this.particles.add('spark', this.p, { v: this.particles.vel.subVectors(this.p, p).multiplyScalar(-5), color: k >= 1 ? this.tones.hot : this.tones.main, size: 0.04, max: 0.2 });
  }

  /** Estela de una gota en vuelo. */
  dropTrail(p: Vector3, friendly: boolean): void {
    this.particles.add('spark', p, { v: this.particles.vel.set((Math.random() - 0.5) * 2, Math.random() * 1.5, (Math.random() - 0.5) * 2), color: friendly ? COLD : CORAL, size: 0.09, max: 0.3, gravity: 5 });
  }

  /** El aire alrededor arde más cuanto mejor suena. */
  private aura(dt: number, at: Vector3): void {
    const rate = this.repique ? 70 : this.rank >= 3 ? (this.rank - 2) * 9 : 0;
    if (!rate) return;
    this.auraClock += dt * rate;
    while (this.auraClock > 1) {
      this.auraClock--;
      const a = Math.random() * 6.28;
      const r = 0.35 + Math.random() * (this.repique ? 0.9 : 0.4);
      this.p.set(at.x + Math.sin(a) * r, at.y + Math.random() * 1.6, at.z + Math.cos(a) * r);
      this.particles.add('spark', this.p, {
        v: this.particles.vel.set(Math.cos(a) * 1.4, 1.5 + Math.random() * 3, -Math.sin(a) * 1.4), color: this.repique ? this.tones.gold : this.tones.rank[this.rank]!, size: 0.045, max: 0.5, drag: 1,
      });
    }
  }

  update(dt: number, camera: Camera, focus: Vector3): void {
    this.crowd = 0;
    this.aura(dt, focus);
    this.ambientClock -= dt;
    if (this.ambientClock <= 0) {
      this.ambientClock = 0.09;
      // Ceniza en suspensión, casi quieta: el tiempo aquí está detenido.
      this.p.set(focus.x + (Math.random() - 0.5) * 30, focus.y + Math.random() * 7, focus.z + (Math.random() - 0.5) * 30);
      this.particles.add('spark', this.p, {
        v: this.particles.vel.set((Math.random() - 0.5) * 0.3, 0.12, (Math.random() - 0.5) * 0.3), color: EMBER, size: 0.035, max: 3.5, alpha: 0.7,
      });
    }
    this.particles.update(dt, camera);
    this.rubble.update(dt);
    for (const f of this.flares) {
      f.life = Math.max(0, f.life - dt);
      f.light.intensity = f.life > 0 ? f.power * (f.life / (f.light.userData['max'] as number)) : 0;
    }
  }
}
