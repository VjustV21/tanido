import { Color, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { clamp, damp, lerp, wrapAngle } from '../../../core/math';
import { ticks } from '../../../core/time';
import type { SimEvent } from '../../../sim/events';
import type { Player } from '../../../sim/player/player';
import { boneMatrix } from '../../anim/ik';
import type { Pose, PoseKey } from '../../anim/pose';
import type { Flash } from '../../batch';
import type { Effects } from '../../fx/effects';
import { BodyRig, Carried, type ArmFrame, type Panel } from '../../bodyRig';
import { GREETING, HORN_CLIPS, SWORD_CLIPS } from './clips';
import { RING, SKELETON, SOLE, WAIST } from './body';
import { BLADE, HORN, MOUTH, PENDULUM, buildParts } from './parts';

const RAD = Math.PI / 180;
const DIGIT = 0.09;
const SCRAPE = new Color(1.3, 0.62, 0.28);
/** Bajo de la chaqueta, por el nombre de cada trozo. */
const HEM = { back: 0, backR: 1, sideR: 2, sideL: 3, backL: 4 } as const;
const PANELS: readonly Panel[] = ([[180, 'hem'], [-126, 'hem'], [-70, 'flap'], [70, 'flap'], [126, 'hem']] as const).map(([deg, part]) => ({ phi: deg * RAD, part }));
/** Jade con que se encienden las marcas del antebrazo. */
const EMBER = { r: 0, g: 0.42, b: 0.26 } as const;
const io = (k: number): number => k * k * (3 - 2 * k);
/** Cuánto pisa cada nota los dedos de una mano. Se eligen por orden: basta con que cambien. */
const FINGERINGS = [0b1111, 0b0111, 0b0011, 0b1011, 0b0001, 0b1101, 0b0101, 0b1001] as const;

/** Yugen: Meridiana a la espalda o en las manos, y Vigilia en la correa, en las manos o en la boca. */
export class YugenRig extends BodyRig {
  protected readonly shaft = BLADE - 0.2;
  private readonly blade = new Carried();
  /** Hoja en espacio raíz: la usa el espadón espectral. */
  readonly swordM = new Matrix4();
  /** Sin pelear un rato, la hoja vuelve sola a la espalda. Sale en cuanto se ataca. */
  private stowed = false;
  private stowK = 0;
  private calm = 0;
  private bladeT = 1;
  private bladeTime = 0.1;
  /** Rumbo de la cara plana: gira para que el filo vaya siempre por delante. */
  private readonly flat = new Vector3(0, 1, 0);
  private readonly wasDir = new Vector3(0, 0, 1);
  private pendA = 0;
  private pendV = 0;
  /** 0 en la correa, 1 en las manos, 2 en la boca. Sigue a la postura sin saltar nunca. */
  private hornK = 0;
  private twirl = 0;
  private readonly hornM = new Matrix4();
  private readonly hornQ = new Quaternion();
  /** Campana del saxofón en el mundo: de ahí nace la magia. */
  readonly bell = new Vector3();
  readonly bellDir = new Vector3(0, 0, 1);
  /** Centro de los anillos, su tamaño y cuánto vibran. */
  private readonly halo = { at: new Vector3(), open: 0, buzz: 0, spin: 0, shield: 0 };
  /** Cuánto corre: braceo. */
  private arm = 0;
  private readonly press = new Float32Array(8);
  private note = 0;
  private greetT = 9;
  private greetFor = 0;
  private playing = false;
  /** 1 = la punta va rozando. */
  private scuff = 0;
  private scraping = false;
  /** Hacia dónde y a qué velocidad va la punta de la hoja, en el mundo. */
  readonly sweep = new Vector3();
  private readonly wasTip = new Vector3();
  private readonly ember: Flash = { r: 0, g: 0, b: 0, boost: 0 };
  private fx: Effects | null = null;
  private cue: (cue: string) => void = () => {};
  /** Ataque en marcha y tajos suyos que ya han sonado. */
  private serial = -1;
  private cuts = 0;
  private readonly m = new Matrix4();
  private readonly m2 = new Matrix4();
  private readonly qa = new Quaternion();
  private readonly qb = new Quaternion();
  private readonly tv = Array.from({ length: 7 }, () => new Vector3());
  private readonly one = new Vector3(1, 1, 1);

  constructor(scene: Object3D) {
    super(
      scene,
      {
        skeleton: SKELETON, parts: buildParts, clips: { ...SWORD_CLIPS, ...HORN_CLIPS },
        panels: PANELS, sole: SOLE,
        // Peso: pisa de verdad, cae doblando las rodillas y la tela tarda en moverse y en pararse.
        gait: { cycle: [1.12, 0.66], full: 7.5, reach: 0.98, bob: 0.045 },
        landing: { drop: 0.36, time: 0.46, bow: 17 },
        drape: { spring: 72, damp: 9.5, wind: 0.058, rest: 0.2, hang: 0.8, waist: WAIST },
        ghost: [0.1, 0.4, 0.3], ghostly: ['mplunge', 'mlh', 'mrel', 'marel'],
      },
      ['meridiana', 'vigilia'],
    );
  }

  get edged(): boolean {
    return this.weapon === 'meridiana' && !this.stowed;
  }
  /** Corriendo, la punta toca el suelo a ratos: no es un arado. */
  override get scrapes(): boolean {
    return this.edged && this.scuff > 0.6;
  }
  protected override get clearance(): number {
    return lerp(0.2, 0.09, this.scuff);
  }
  override connect(fx: Effects, cue: (cue: string) => void): void {
    this.fx = fx;
    this.cue = cue;
  }
  protected get free(): boolean {
    return this.weapon === 'vigilia';
  }
  /** Está soplando ahora mismo: anillos, dedos y cintas lo siguen. */
  get blowing(): boolean {
    return this.playing;
  }
  protected override get greeting(): boolean {
    return this.greetT < this.greetFor;
  }
  override greet(seconds: number): void {
    this.greetT = 0;
    this.greetFor = seconds;
  }

  override onEvent(e: SimEvent): void {
    super.onEvent(e);
    if (e.type === 'swing' && e.weapon === 'vigilia') this.note++;
    if (e.type === 'waveOut' || e.type === 'parry') this.halo.buzz = 1;
    if (e.type === 'shock' && this.weapon === 'vigilia') this.halo.buzz = 1.6;
    if (e.type === 'charge') this.halo.buzz = 1;
  }

  protected override onDraw(): void {
    this.carry(false, this.drawTime);
    this.twirl = this.weapon === 'vigilia' ? 1 : 0;
  }

  private carry(stowed: boolean, time: number): void {
    this.stowed = stowed;
    this.calm = 0;
    this.blade.lift();
    this.bladeT = 0;
    this.bladeTime = time;
  }
  /** ¿Toca guardarla, o sacarla? */
  private sheathe(p: Player, dt: number): void {
    const busy = !['suelo', 'aire', 'pared'].includes(p.state) || p.sim.hostiles > 0 || this.rest !== null || this.weapon !== 'meridiana';
    // Corriendo aguanta el doble con ella en la mano.
    this.calm = busy ? 0 : this.calm + (p.speed > 5 ? dt / 2 : dt);
    if (busy && this.stowed) this.carry(false, p.state === 'ataque' ? 0.07 : 0.16);
    else if (!this.stowed && this.calm > 3) this.carry(true, 0.34);
    const want = this.stowed ? 1 : 0;
    this.stowK += clamp(want - this.stowK, -dt / 0.07, dt / 0.3);
  }

  // --- Posturas -------------------------------------------------------------

  protected override adorn(p: Player, t: number, dt: number, o: Pose): void {
    this.greetT += dt;
    this.sheathe(p, dt);
    this.playing = false;
    this.scrape(p, dt);
    if (this.weapon === 'meridiana') this.heave(p, t, o);
    else {
      this.carryHorn(p, t, o);
      if (this.greeting && p.state === 'suelo') this.recital(o);
    }
  }

  /** Al correr la hoja va baja y atrás; a ratos la punta roza, chispea y suena. */
  private scrape(p: Player, dt: number): void {
    const run = this.edged && p.state === 'suelo' && p.speed > 5.5;
    const touch = run && Math.sin(this.stride * 0.5 + 0.4) + 0.6 * Math.sin(this.stride * 0.31) > 0.45;
    this.scuff = damp(this.scuff, touch || (this.edged && p.state === 'ataque') ? 1 : 0, 22, dt);
    if (touch && !this.scraping && dt > 0) {
      this.cue('roce');
      this.fx?.particles.sparks(this.tip, this.yaw + Math.PI, 7, 6, 1, SCRAPE, 0.034, 0.5);
    }
    this.scraping = touch;
  }

  /** El aire que desplaza cada tajo suena un poco antes del contacto, cuando la hoja arranca de verdad. */
  private gust(p: Player, t: number): void {
    if (p.attackSerial !== this.serial) {
      this.serial = p.attackSerial;
      this.cuts = 0;
    }
    const def = p.attack!;
    const h = def.hits[this.cuts];
    if (def.weapon !== 'meridiana' || !h || t < ticks(h.from ?? def.startup) - 7) return;
    this.cuts++;
    this.cue(h.power === 'ligero' ? 'tajo' : 'tajo pesado');
  }

  /** Andando y corriendo: el tronco se echa al lado contrario de la hoja y cada paso la arrastra. */
  private lug(p: Player, o: Pose): void {
    const w = 1 - this.stowK;
    const run = clamp(p.speed / 7.5, 0, 1);
    const walk = clamp(p.speed / 2, 0, 1) * (1 - run);
    // El peso pasa de un pie a otro; sobre el derecho, el de la hoja, se hunde más.
    const over = Math.cos(this.stride - 3.4);
    const move = walk + run * 0.7;
    o.hx += (0.028 - over * 0.034 * move) * w;
    o.hr += (-3 + over * 2.6 * move) * w;
    o.cr += (-2.5 - over * 2 * move) * w;
    o.hy -= (0.02 + Math.max(0, over) * 0.022 * move) * w;
    o.cp += 6 * move * w;
    o.kp -= 3 * move * w;
    // Hombros vencidos hacia la hoja: el torso braza a medias.
    o.cw = lerp(o.cw, o.cw * 0.45 - 16 * run, w);
    o.kw = lerp(o.kw, 22 * (1 - run) + 12 * run, w);
    o.az = lerp(o.az, -164 + Math.sin(this.stride) * 4 * run, w * run);
    o.el = lerp(o.el, -34, w * move);
    o.gy -= 0.05 * run * w;
    o.gz -= 0.12 * run * w;
    // El brazo libre se abre para compensar.
    o.lx = lerp(o.lx, 0.36, w * move);
    o.ly += 0.08 * move * w;
  }

  /** El cuerpo tira en contra de la hoja: cuanto más lejos va, más se cuelga hacia el otro lado. */
  private heave(p: Player, t: number, o: Pose): void {
    if (p.state === 'gancho') {
      // El lazo sale de la mano izquierda; la hoja queda atrás.
      const fly = p.hook?.mode === 'ir';
      const k = io(clamp(t / 6, 0, 1));
      Object.assign(o, {
        az: -150, el: fly ? -8 : -24, reach: 0.34, gx: -0.2, gy: -0.34, gz: -0.08, two: 0, cw: fly ? -20 : lerp(34, -24, k), hw: lerp(16, -12, k),
        lx: lerp(0.3, 0.02, k), ly: lerp(0.1, fly ? 0.16 : 0.04, k), lz: lerp(-0.3, 0.62, k), kw: lerp(-20, 20, k),
      });
      return;
    }
    if (p.state === 'esquiva') {
      // Paso corto y erguido, con la hoja pegada: no es una voltereta.
      const back = Math.abs(wrapAngle(p.dodgeYaw - p.yaw)) > 1.6 ? -1 : 1;
      Object.assign(o, { az: -158, el: -14, reach: 0.34, gy: -0.38, gx: -0.2, lx: 0.4, ly: -0.24, lz: -0.2 * back, ...this.shove(p, t, back) });
      return;
    }
    if (p.state === 'parada') {
      // La hoja plantada en diagonal delante, con las dos manos.
      Object.assign(o, { az: 62, el: 62 - clamp((t - 9) / 13, 0, 1) * 34, reach: 0.36, gx: -0.14, gy: -0.3, gz: 0.06 });
      return;
    }
    if (this.stowK > 0) {
      o.two *= 1 - this.stowK;
      // Sin peso en las manos, anda más erguido.
      if (p.state === 'suelo') o.cw *= 1 - this.stowK * 0.5;
    }
    if (p.state === 'suelo') this.lug(p, o);
    if (p.state !== 'ataque') return;
    this.gust(p, t);
    if (o.two < 0.5) return;
    const az = o.az * RAD;
    const out = Math.cos(o.el * RAD);
    o.hx -= Math.sin(az) * out * 0.07;
    o.hz -= Math.cos(az) * out * 0.06;
    o.hr += Math.sin(az) * out * 5;
  }

  /** Esquiva: empuja con el pie de atrás, desliza bajo y clava los dos para frenar. */
  private shove(p: Player, t: number, back: number): Partial<Pose> {
    const k = clamp(t / ticks(p.sim.character.dodge.ms), 0, 1);
    const push = 1 - clamp(k / 0.3, 0, 1);
    const brake = io(clamp((k - 0.55) / 0.3, 0, 1));
    return {
      hy: -0.24 - push * 0.08 - brake * 0.12,
      hp: lerp(26, -8, brake) * back,
      cp: lerp(14, 20, brake) * back,
      kp: lerp(-20, -8, brake) * back,
      hz: -0.1 * brake * back,
      rz: lerp(-0.6, -0.34, brake) * back, ry: lerp(0.08 * (1 - push), 0, brake),
      fz: lerp(0.42, 0.52, brake) * back, fy: lerp(0.1, 0, brake), fx: 0.24, rx: -0.24,
    };
  }

  /** Con Vigilia, fuera de los ataques: siempre una mano en el instrumento. */
  private carryHorn(p: Player, t: number, o: Pose): void {
    const arms = (rx: number, ry: number, rz: number, lx: number, ly: number, lz: number): void => {
      Object.assign(o, { rhx: rx, rhy: ry, rhz: rz, lhx: lx, lhy: ly, lhz: lz });
    };
    if (p.state === 'ataque') {
      arms(0, -0.3, 0.3, 0, -0.2, 0.3);
      const def = p.attack!;
      const from = (def.startup * 0.06) * 0.85;
      this.playing = t > from && t < (def.startup + def.active) * 0.06 + 3;
      if (def.sustain && p.sustained > 0) {
        // La nota larga respira: el cuerpo la mece sin soltarla.
        const s = p.sustained / 60;
        const k = clamp(s * 3, 0, 1);
        o.cp += (Math.sin(s * 4.1) * 6 - 4) * k;
        o.hpit += Math.sin(s * 4.1 - 0.5) * 7 * k;
        o.cr += Math.sin(s * 2.05) * 5 * k;
        o.hy += Math.sin(s * 4.1) * 0.02 * k;
        o.hrol += Math.sin(s * 9) * 1.4 * k;
      }
      return;
    }
    o.two = 0;
    o.horn = 1;
    o.gripL = 1;
    o.gripR = 1;
    o.hpit = 2;
    switch (p.state) {
      case 'suelo': {
        const run = clamp(p.speed / 8.5, 0, 1);
        const s = Math.sin(this.stride);
        arms(lerp(-0.12, -0.2, run), -0.32 + Math.max(0, -s) * 0.13 * run, 0.05 - s * 0.36 * run, 0.1, -0.3, 0.3);
        // Al correr lo aprieta contra el pecho con la izquierda y la derecha braza.
        o.gripR = 1 - io(run);
        o.horn = 1 - run * 0.12;
        o.cw *= 1 - run * 0.4;
        o.hrol = Math.sin(this.stride) * 3 * run;
        o.cw += (1 - run) * 8;
        return;
      }
      case 'aire': {
        const up = clamp(p.vel.y / 10, -1, 1);
        arms(-0.4, 0.06 - up * 0.2, -0.08, 0.1, -0.3, 0.3);
        o.gripR = 0;
        return;
      }
      case 'pared':
        arms(-0.4, 0, -0.1, 0.1, -0.3, 0.3);
        o.gripR = 0;
        o.horn = 0.9;
        return;
      case 'esquiva': {
        const back = Math.abs(wrapAngle(p.dodgeYaw - p.yaw)) > 1.6 ? -1 : 1;
        arms(-0.3, -0.16, -0.32 * back, 0.1, -0.3, 0.3);
        Object.assign(o, { gripR: 0, horn: 0.8, hrol: 10, ...this.shove(p, t, back) });
        return;
      }
      case 'parada': {
        // Se gira de lado y los tres anillos se abren delante.
        const k = io(clamp(t / 3, 0, 1));
        arms(-0.02, 0.06, lerp(0.3, 0.62, k), 0.1, -0.3, 0.3);
        Object.assign(o, { gripR: 0, horn: 0.8, hw: -26, cw: -20, kw: 40, hy: -0.14, hp: 4, cp: 2, rz: -0.36, fz: 0.32 });
        return;
      }
      case 'gancho': {
        const fly = p.hook?.mode === 'ir';
        const k = io(clamp(t / 6, 0, 1));
        arms(lerp(-0.34, 0.06, k), lerp(0.2, 0.14, k), lerp(-0.34, 0.64, k), 0.1, -0.3, 0.3);
        Object.assign(o, { gripR: 0, horn: fly ? 0.7 : 0.9, cw: fly ? 18 : lerp(-34, 24, k) });
        return;
      }
      case 'herida':
        arms(-0.4, 0.1, 0.2, 0.1, -0.3, 0.3);
        Object.assign(o, { gripR: 0, horn: 0.5 });
        return;
      case 'muerta':
        arms(-0.1, -0.56, 0.16, 0.12, -0.5, 0.2);
        Object.assign(o, { gripR: 0, gripL: 0, horn: 0.2 });
    }
  }

  private recital(o: Pose): void {
    const t = this.greetT;
    let i = 0;
    while (i < GREETING.length - 2 && t >= GREETING[i + 1]![0]) i++;
    const [t0, a] = GREETING[i]!;
    const [t1, b] = GREETING[i + 1]!;
    const k = io(clamp((t - t0) / (t1 - t0), 0, 1));
    const out = io(clamp((this.greetFor - t) / 0.4, 0, 1));
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<PoseKey>) o[key] = lerp(o[key], lerp(a[key] ?? 0, b[key] ?? 0, k), out);
    this.playing = t > 0.6 && t < this.greetFor - 0.5;
    if (this.playing) this.note = Math.floor(t / 0.21);
  }

  // --- Saxofón ----------------------------------------------------------------

  protected override beforeArms({ p, t, dt }: ArmFrame): void {
    const o = this.pose;
    this.arm = clamp(p.speed / 8.5, 0, 1);
    // Sube de golpe para llegar a la nota; al soltarla baja despacio, hasta la correa.
    const want = o.horn;
    const rate = want > this.hornK ? 24 : 5.5;
    this.hornK += clamp(want - this.hornK, -rate * dt, rate * dt);
    this.twirl = Math.max(0, this.twirl - dt / 0.26);
    if (this.playing && p.attack && p.freeze === 0) {
      // En las frases rápidas los dedos cambian con cada nota.
      const every = p.attack.sustain ? 7 : 5;
      if (Math.floor(t / every) !== Math.floor((t - dt * 60) / every)) this.note++;
    }

    const [at, from, ctrl, tmp] = this.tv as [Vector3, Vector3, Vector3, Vector3];
    const k = this.hornK;
    const low = clamp(k, 0, 1);
    const high = clamp(k - 1, 0, 1);
    const chestYaw = o.hw + o.cw * 0.9;
    const pitch = (o.hp + o.cp) * 0.75;
    const carry = this.qb;

    // Colgado: junto a la cadera izquierda, por fuera del pantalón, y se mece con él.
    const sway = this.swing[HEM.sideL]!.a - 0.2;
    from.set(0.35 + Math.max(0, sway) * 0.16, 0.36, -0.12).applyMatrix4(this.mHip);
    this.hornQ.copy(this.rot(-6 + o.hp * 0.3 + sway * 26, 26 + o.hw, -9 - sway * 14));
    // En las manos: bajo la barbilla, listo.
    at.set(0.035, 0.5, 0.172).applyMatrix4(this.mChest);
    carry.copy(this.rot(-pitch * 0.4 - 6, chestYaw + 12, 6));
    this.hornQ.slerp(carry, io(low));
    ctrl.set(0.3, 0.02, 0.2);
    from.lerp(at, io(low)).addScaledVector(ctrl, low * (1 - low) * 2.2);
    // En la boca, siempre exacta: la cabeza manda.
    tmp.copy(MOUTH).applyMatrix4(this.mHead);
    from.lerp(tmp, io(high));
    carry.copy(this.rot(pitch * 0.55 - o.hpit, chestYaw * 0.8 + o.kw * 0.4 + o.hyaw, o.hrol));
    this.hornQ.slerp(carry, io(high));
    this.hornM.compose(from, this.hornQ, this.one);
    // El giro con que llega a las manos, sobre su propio eje.
    if (this.twirl > 0) {
      this.hornM.multiply(this.m.makeTranslation(0, 0, HORN.axis)).multiply(this.m.makeRotationY(io(this.twirl) * Math.PI * 2)).multiply(this.m.makeTranslation(0, 0, -HORN.axis));
    }
    const tremble = this.playing && !p.freeze ? 0.0016 : 0;
    if (tremble) this.hornM.multiply(this.m.makeTranslation(0, Math.sin(performance.now() * 0.21) * tremble * io(1 - high), 0));
    this.bell.copy(HORN.bell).applyMatrix4(this.hornM).applyMatrix4(this.mRoot);
    this.bellDir.copy(HORN.bellDir).transformDirection(this.hornM).transformDirection(this.mRoot);
  }

  protected override guide(hand: Vector3, side: 0 | 1): void {
    if (this.weapon === 'meridiana') {
      // Con la hoja a la espalda, la derecha cuelga y braza como la otra.
      if (this.stowK > 0 && !side) hand.lerp(this.tv[4]!.set(-0.35, -0.04 + Math.abs(Math.sin(this.stride)) * 0.06 * this.arm, 0.1 - Math.sin(this.stride) * 0.34 * this.arm).applyMatrix4(this.mChest), io(this.stowK));
      return;
    }
    const k = (side ? this.pose.gripL : this.pose.gripR) * io(clamp(this.hornK * 1.6 - 0.2, 0, 1));
    if (k > 0.001) hand.lerp(this.tv[4]!.copy(HORN.palm[side]).applyMatrix4(this.hornM), k);
  }

  /** Cuatro dedos por mano: de la palma a su llave, y suben o bajan con cada nota. */
  private digits(f: ArmFrame): void {
    const down = FINGERINGS[this.note % FINGERINGS.length]! | (FINGERINGS[(this.note * 3 + 2) % FINGERINGS.length]! << 4);
    const [knuckle, key, front] = this.tv as [Vector3, Vector3, Vector3];
    for (let i = 0; i < 8; i++) {
      this.press[i] = damp(this.press[i]!, this.playing && down & (1 << i) ? 1 : this.playing ? 0 : 0.6, 34, f.dt);
      const side = i < 4 ? 0 : 1;
      if (!this.fingering(side)) continue;
      const n = i % 4;
      const out = side ? 1 : -1;
      const palm = HORN.palm[side];
      const base = HORN.key[side];
      knuckle.set(palm.x + out * 0.004, base.y - n * HORN.keyStep + 0.004, palm.z + 0.034).applyMatrix4(this.hornM);
      key.set(base.x + out * 0.014, base.y - n * HORN.keyStep, base.z + 0.006 + (1 - this.press[i]!) * 0.028).applyMatrix4(this.hornM);
      front.set(0, 0, 1).transformDirection(this.hornM);
      this.emit('digit', boneMatrix(knuckle, key, front, this.m, knuckle.distanceTo(key) / DIGIT));
    }
  }

  /** ¿Están los dedos de esta mano en las llaves? */
  private fingering(side: 0 | 1): boolean {
    return (side ? this.pose.gripL : this.pose.gripR) >= 0.6 && this.hornK >= 0.6 && this.weapon === 'vigilia';
  }
  /** El resto del tiempo la mano va cerrada. */
  private fists(): void {
    if (!this.fingering(0)) this.emit('fistR', this.forearms[0]);
    if (!this.fingering(1)) this.emit('fistL', this.forearms[1]);
  }

  // --- Dibujo de las armas ------------------------------------------------------

  protected emitWeapons(f: ArmFrame): void {
    this.emit('horn', this.hornM);
    this.digits(f);
    this.fists();
    // Las marcas de bronce del antebrazo prenden en jade con la Resonancia.
    const k = clamp(this.heat / 1.1, 0, 1.4);
    Object.assign(this.ember, { r: EMBER.r * k, g: EMBER.g * k, b: EMBER.b * k });
    this.emit('marks', this.forearms[0], this.ember);
    // La correa: del pecho al enganche del saxofón.
    const [a, b, z] = this.tv as [Vector3, Vector3, Vector3];
    a.set(...RING).lerp(b.set(0.02, 0.42, 0.153), clamp(this.hornK, 0, 1)).applyMatrix4(this.mChest);
    b.copy(HORN.strap).applyMatrix4(this.hornM);
    this.emit('cord', boneMatrix(a, b, z.set(0, 0, 1), this.m, a.distanceTo(b)));
    this.rings(f);
    this.sword(f);
  }

  /**
   * Tres anillos rotos alrededor del saxofón. Callados giran pegados a él; con cada nota se abren y
   * vibran; en la parada se ponen delante, uno dentro de otro, como un escudo.
   */
  private rings({ p, dt }: ArmFrame): void {
    const h = this.halo;
    const shield = p.state === 'parada' && this.weapon === 'vigilia' ? 1 : 0;
    h.shield = damp(h.shield, shield, shield ? 40 : 9, dt);
    h.open = damp(h.open, this.weapon === 'vigilia' ? (this.playing ? 1 : 0.55) : 0.12, this.playing ? 22 : 7, dt);
    h.buzz = damp(h.buzz, 0, 6, dt);
    h.spin += dt * (0.8 + h.open * 1.6 + (this.playing ? 3.4 : 0));
    const [at, front] = this.tv as [Vector3, Vector3];
    // De la mitad del cuerpo hacia la campana según se abren.
    at.copy(HORN.middle).lerp(HORN.bell, h.open * 0.55).applyMatrix4(this.hornM);
    if (h.at.lengthSq() === 0) h.at.copy(at);
    h.at.copy(at).lerp(front.set(0, 1.28, 0.78), h.shield);
    const jitter = h.buzz * 0.05 + (this.playing ? 0.012 : 0);
    const clock = performance.now() * 0.001;
    (['ringA', 'ringB', 'ringC'] as const).forEach((part, i) => {
      const dir = i === 1 ? -1 : 1;
      const wobble = Math.sin(clock * (46 + i * 9) + i * 2) * jitter;
      const r = lerp(lerp(0.15 + i * 0.026, 0.27 + i * 0.075, h.open), 0.34 + i * 0.2, h.shield) * (1 + wobble);
      this.qa.copy(this.hornQ).multiply(this.rot(62 + i * 34 * dir + Math.sin(h.spin * 0.5 + i) * 16, i * 58, 0));
      this.qa.slerp(this.qb.identity(), h.shield);
      this.qa.multiply(this.rot(0, 0, (h.spin * (1 - i * 0.22) * dir * 60) % 360));
      this.emit(part, this.m.compose(h.at, this.qa, front.set(r, r, r)));
    });
  }

  private sword({ p, dt, hand, dir }: ArmFrame): void {
    const [at, v, tip, neg] = this.tv as [Vector3, Vector3, Vector3, Vector3];
    if (this.edged) {
      // El filo mira hacia donde se mueve la hoja. Por el lado que quede más cerca: nunca da un vuelco.
      v.subVectors(dir, this.wasDir);
      if (dt > 0 && v.length() / dt > 1.6) {
        v.cross(dir).normalize();
        if (v.dot(this.flat) < 0) v.negate();
        this.flat.lerp(v, 1 - Math.exp(-16 * dt)).normalize();
      } else if (p.state !== 'ataque') this.flat.lerp(v.set(1, 0.35, 0).normalize(), 1 - Math.exp(-6 * dt)).normalize();
      boneMatrix(hand, neg.copy(hand).addScaledVector(dir, -1), this.flat, this.m);
    } else {
      // A la espalda: puño sobre el hombro derecho, punta hacia la pantorrilla izquierda, por fuera de la chaqueta.
      const open = Math.max(this.swing[HEM.back]!.a, this.swing[HEM.backR]!.a, this.swing[HEM.backL]!.a, 0.2);
      const tilt = 37 * RAD;
      v.set(Math.sin(tilt), -Math.cos(tilt), -0.04 - (open - 0.1) * 0.42).normalize();
      at.set(-0.36, 0.8, -0.27).applyMatrix4(this.mChest);
      v.transformDirection(this.mChest);
      tip.copy(at).addScaledVector(v, BLADE);
      const floor = p.grounded && Math.abs(this.pose.flip) < 1 ? 0.07 - tip.y : 0;
      if (floor > 0) at.addScaledVector(v, floor / Math.min(-0.3, v.y));
      boneMatrix(at, neg.copy(at).addScaledVector(v, -1), tip.set(0, 0, -1).transformDirection(this.mChest), this.m);
      this.flat.set(1, 0.35, 0).normalize();
    }
    if (dt > 0) {
      this.sweep.subVectors(this.tip, this.wasTip).divideScalar(dt);
      this.wasTip.copy(this.tip);
    }
    this.bladeT = Math.min(1, this.bladeT + dt / this.bladeTime);
    this.blade.settle(this.m, this.bladeT, this.mix);
    this.swordM.copy(this.m);
    this.emit('sword', this.m);

    // Péndulo: lo empuja la hoja al girar y siempre conserva algo de vaivén.
    const push = clamp(dir.x * this.wasDir.z - dir.z * this.wasDir.x + (dir.y - this.wasDir.y), -0.3, 0.3);
    this.wasDir.copy(dir);
    const h = Math.min(dt, 0.033);
    this.pendV += (-this.pendA * 30 - this.pendV * 0.7 + Math.sin(performance.now() * 0.0052) * 0.7) * h + push * 3;
    this.pendA += this.pendV * h;
    if (Math.abs(this.pendA) > 0.15) {
      this.pendA = Math.sign(this.pendA) * 0.15;
      this.pendV *= -0.45;
    }
    this.m2.makeTranslation(0.008, PENDULUM.pivot, 0).multiply(this.m.makeRotationZ(this.pendA));
    this.emit('pendulum', this.m2.premultiply(this.swordM));
  }

  /** La hoja en el mundo. */
  sword3(out: Matrix4): Matrix4 {
    return out.multiplyMatrices(this.mRoot, this.swordM);
  }

  closeUp(out: Vector3): number {
    if (this.edged) {
      out.copy(this.tip).lerp(this.hands[0], 0.5);
      return 4;
    }
    out.copy(HORN.middle).applyMatrix4(this.hornM).applyMatrix4(this.mRoot);
    return 2.3;
  }
}
