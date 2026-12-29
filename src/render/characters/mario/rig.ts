import { Color, Matrix4, Vector3, type Object3D } from 'three';
import { clamp, damp, lerp } from '../../../core/math';
import type { WeaponId } from '../../../sim/combat/types';
import type { Player } from '../../../sim/player/player';
import { ERUCTO } from '../../../sim/combat/eructo';
import { boneMatrix } from '../../anim/ik';
import { STANCE, attackPhase, type Pose } from '../../anim/pose';
import { BodyRig, Carried, type ArmFrame } from '../../bodyRig';
import type { Flash } from '../../batch';
import type { Skin } from '../../clay';
import type { Effects } from '../../fx/effects';
import { cached } from '../../geo';
import { FACE, LOOSE, SKELETON, SOLE, TEMPER, backAt, buildSkin } from './body';
import { BAR_CLIPS, WHEAT_CLIPS, WHEEL } from './clips';
import { FUME } from './fumes';
import { BAR, SPIKE, buildParts } from './parts';

let skin: Skin | null = null;
/** Cuánto se cruza la Barra en la espalda. */
const TILT = 0.66;
/** Segundos de calma hasta que la guarda. */
const CALM = 2.6;
const SPARK = new Color(1.5, 0.8, 0.3);
/** Un eructo, en segundos: se hincha, sale y se queda tan ancho. */
export const BURP = { out: 1.25, quiet: 2.05, end: 4.2 } as const;
/** Golpe de Barra en el suelo al elegirlo: cuándo suena. */
export const THUMP = 0.3;
/** El de verdad, en segundos: cuándo da la Barra en el suelo y cuándo sale. */
const PLANT = 0.16;
const ROAR = ERUCTO.out / 1000;
const DUST = new Color(0.42, 0.38, 0.34);
const BREATH = new Color(0.62, 0.66, 0.5);
const io = (k: number): number => k * k * (3 - 2 * k);

/** Sitio de la Barra en el pecho: apoyada en la chepa y en los riñones, sin hundirse en ninguna. */
export function sling(): Matrix4 {
  const mid = (BAR.top + BAR.end) / 2;
  const [s, c] = [Math.sin(TILT), Math.cos(TILT)];
  const at = (u: number): readonly [number, number] => [-s * u, 0.26 + c * u];
  // La recta más pegada a la espalda que la libra entera.
  let best = { z: -1, k: 0 };
  for (let k = -0.3; k <= 0.3; k += 0.01) {
    let z = 1;
    for (let u = -0.4; u <= 0.3; u += 0.02) {
      const [x, y] = at(u);
      if (Math.abs(x) < 0.17 && y > -0.17 && y < 0.5) z = Math.min(z, backAt(x, y) - BAR.r - 0.011 - k * u);
    }
    if (z > best.z) best = { z, k };
  }
  const dir = new Vector3(-s, c, best.k).normalize();
  const out = new Vector3(0, 0, -1).addScaledVector(dir, dir.z).normalize();
  return new Matrix4().makeBasis(new Vector3().crossVectors(dir, out), dir, out).setPosition(new Vector3(0, 0.26, best.z).addScaledVector(dir, -mid));
}

/** Mario: encorvado, con la Barra a la espalda, al hombro o en las manos, y el Trigo en la boca. */
export class MarioRig extends BodyRig {
  /** Lo que lleva en la mano está en su sitio de reposo, la espalda o la boca: lo guarda en calma y sale en cuanto ataca. */
  stowed = false;
  /** Fuerza lo anterior: para retratarlo. */
  keep: boolean | null = null;
  private calm = 0;
  private barT = 1;
  private barTime = 0.1;
  private spikeT = 1;
  private spikeTime = 0.1;
  /** Andando la lleva al hombro, de 0 a 1. */
  private shoulderK = 0;
  private fx: Effects | null = null;
  private cue: (cue: string) => void = () => {};
  private rasp = 0;
  private serial = -1;
  private burpT: number = BURP.end;
  private thumpT = 9;
  /** Cuánto se ha hinchado, de 0 a 1, y cuánto tiene la Barra en vilo. */
  swell = 0;
  private lifted = 0;
  /** Segundos de eructo en plena partida; -1 si no. Y cuánto se apoya en la Barra. */
  private roarT = -1;
  private planted = 0;
  private readonly puffed = new Matrix4();
  private readonly bar = new Carried();
  private readonly spike = new Carried();
  private readonly m = new Matrix4();
  /** La Barra en espacio raíz, tal como se dibuja. */
  readonly barM = new Matrix4();
  private readonly back = sling();
  private readonly bite = MarioRig.teeth();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly wrist = new Vector3();
  private readonly held = new Vector3();

  constructor(scene: Object3D) {
    super(
      scene,
      {
        skeleton: SKELETON, parts: () => cached('mario', buildParts), skin: () => (skin ??= buildSkin()), clips: { ...BAR_CLIPS, ...WHEAT_CLIPS }, panels: [], sole: SOLE, temper: TEMPER, face: FACE,
        // La espiga se queda atrás y da el latigazo cuando la mano para.
        loose: { ...LOOSE, trigo: { at: SPIKE, max: 0.46, puff: 0, stiff: 170, brake: 6.5 } },
        // Pasos largos y sin prisa; las sandalias no patinan.
        gait: { cycle: [1.22, 0.62], full: 8.2, reach: 0.9, bob: 0.05 },
        landing: { drop: 0.3, time: 0.34, bow: 20 },
        ghost: [0.5, 0.36, 0.1], ghostly: ['bplunge', 'blh'],
      },
      ['barra', 'trigo'],
    );
  }

  /** El tallo entre los dientes: sale hacia un lado y la espiga se vence. */
  private static teeth(): Matrix4 {
    const dir = new Vector3(0.62, -0.02, 0.78).normalize();
    const down = new Vector3(0, -1, 0).addScaledVector(dir, dir.y).normalize();
    const k = 0.5;
    return new Matrix4().makeBasis(new Vector3().crossVectors(dir, down), dir, down).scale(new Vector3(k, k, k)).setPosition(new Vector3(0.012, 0.0145, 0.104).addScaledVector(dir, 0.03));
  }

  override connect(fx: Effects, cue: (cue: string) => void): void {
    this.fx = fx;
    this.cue = cue;
  }

  get edged(): boolean {
    return this.weapon === 'barra' && !this.stowed;
  }
  /** La espiga también corta el aire, aunque pese poco. */
  override get streak(): number {
    return this.edged ? 1 : this.weapon === 'trigo' && !this.stowed ? 0.5 : 0;
  }
  override get scrapes(): boolean {
    return false;
  }
  protected get shaft(): number {
    return this.weapon === 'barra' ? BAR.top : SPIKE;
  }
  protected get free(): boolean {
    return this.stowed || (this.weapon === 'trigo' && this.rest !== null);
  }
  protected override get clearance(): number {
    return this.weapon === 'barra' && (this.restK > 0 || this.planted > 0 || this.serial >= 0) ? BAR.r : 0.1;
  }

  // --- En los menús ---------------------------------------------------------

  /** Empieza a eructar, o lo deja a medias. */
  burp(on: boolean): void {
    this.burpT = on ? 0 : BURP.end;
  }
  override greet(_seconds: number): void {
    this.thumpT = 0;
  }
  override hush(): void {
    this.thumpT = 9;
  }
  protected override quirk(dt: number, o: Pose): void {
    if (this.roarT >= 0) return;
    this.thumpT += dt;
    this.lifted = this.thumpT < THUMP ? 0.15 * Math.sin(Math.min(1, this.thumpT / (THUMP * 0.72)) * Math.PI * 0.5) * (1 - clamp((this.thumpT / THUMP - 0.72) / 0.28, 0, 1) ** 2) : 0;
    o.rhy += this.lifted;
    if (this.burpT >= BURP.end) {
      this.swell = damp(this.swell, 0, 12, dt);
      return;
    }
    const before = this.burpT;
    const t = (this.burpT += dt);
    const { out, quiet, end } = BURP;
    // Coge aire a tirones.
    const fill = io(clamp(t / (out - 0.12), 0, 1)) + Math.sin(clamp(t / out, 0, 1) * Math.PI * 5) * 0.05 * (t < out ? 1 : 0);
    this.swell = Math.max(0, fill * (1 - io(clamp((t - out) / 0.5, 0, 1))));
    const blow = clamp((t - out) / 0.07, 0, 1) * (1 - io(clamp((t - quiet) / 0.3, 0, 1)));
    const smug = io(clamp((t - quiet) / 0.35, 0, 1)) * (1 - io(clamp((t - end + 0.5) / 0.5, 0, 1)));
    const shake = Math.sin(t * 58) * blow;
    o.cp += -15 * this.swell + 7 * blow - 5 * smug;
    o.kp += 7 * this.swell - 15 * blow + shake * 1.8 - 5 * smug;
    o.hy += 0.02 * this.swell - 0.025 * blow;
    o.hp += 3 * this.swell - 4 * smug;
    // Mira hacia el otro lado, como si no fuera con él.
    o.kw += -14 * smug + shake;
    // La mano izquierda a la barriga, y dos palmaditas al acabar.
    const hand = io(clamp((t - 0.25) / 0.5, 0, 1)) * (1 - io(clamp((t - end + 0.55) / 0.55, 0, 1)));
    const pat = smug * Math.abs(Math.sin((t - quiet) * 7.5)) * 0.07;
    o.lhx = lerp(o.lhx, -0.09, hand);
    o.lhy = lerp(o.lhy, -0.4, hand);
    o.lhz = lerp(o.lhz, 0.25 + this.swell * 0.05 + pat, hand);
    if (blow > 0.3 && Math.floor(before * 14) !== Math.floor(t * 14)) {
      // El aliento sale de la boca y se deshace delante.
      const mouth = this.a.set(0, -0.03, 0.15).applyMatrix4(this.mHead).applyMatrix4(this.mRoot);
      const v = this.b.set(Math.sin(this.yaw), 0.25, Math.cos(this.yaw)).multiplyScalar(0.7).clone();
      this.fx?.particles.add('puff', mouth, { v, color: BREATH, size: 0.07, grow: 0.22, max: 0.45, drag: 3, alpha: 0.3, rot: t * 7 });
    }
  }
  /** El Repique: clava la Barra, coge aire hasta enderezarse y lo suelta entero. */
  private roar(p: Player, t: number, dt: number, o: Pose): void {
    if (p.state !== 'eructo') {
      this.roarT = -1;
      this.planted = Math.max(0, this.planted - dt / 0.12);
      return;
    }
    const before = this.roarT;
    const s = (this.roarT = Math.max(0, t / 60));
    const end = ERUCTO.ms / 1000;
    this.planted = clamp(s / 0.1, 0, 1);
    this.lifted = 0.24 * Math.sin(clamp(s / (PLANT * 0.7), 0, 1) * Math.PI * 0.5) * (1 - clamp((s / PLANT - 0.7) / 0.3, 0, 1) ** 2);
    const fill = io(clamp((s - PLANT) / (ROAR - PLANT - 0.03), 0, 1));
    const blow = clamp((s - ROAR) / 0.05, 0, 1) * (1 - io(clamp((s - end + 0.24) / 0.22, 0, 1)));
    this.swell = 1.7 * fill * (1 - 0.85 * io(clamp((s - ROAR) / 0.45, 0, 1)));
    // Sin aire vuelve la chepa: solo está recto mientras aguanta.
    const tall = fill * (1 - clamp((s - ROAR) / 0.07, 0, 1));
    const shake = Math.sin(s * 95) * blow;
    Object.assign(o, STANCE, {
      hy: -0.02 + 0.055 * tall - 0.09 * blow, hz: 0.03 - 0.05 * tall + 0.06 * blow, hp: -4 - 5 * tall + 15 * blow, hw: 0,
      cp: 22 - 27 * tall - 4 * blow + shake * 1.5, cw: shake * 1.2, kp: 4 + 16 * tall - 26 * blow + shake * 2.5, kw: shake,
      az: 0, el: -88, reach: 0.44, gx: -0.24, gy: 0.02 + this.lifted, gz: 0.04, two: 0,
      rx: -0.22, rz: -0.1, fx: 0.24, fz: 0.12,
    });
    if (before < PLANT && s >= PLANT) this.fx?.particles.puffs(this.a.copy(this.tip).setY(this.root.y), 8, 0.12, 2.2, DUST, 0.4, 0.4);
    if (blow > 0.3 && Math.floor(before * 40) !== Math.floor(s * 40)) {
      const mouth = this.a.set(0, -0.03, 0.17).applyMatrix4(this.mHead).applyMatrix4(this.mRoot);
      const side = Math.sin(s * 173) * 0.35;
      const v = new Vector3(Math.sin(this.yaw + side), -0.12, Math.cos(this.yaw + side)).multiplyScalar(6);
      this.fx?.particles.add('puff', mouth, { v, color: FUME, size: 0.16, grow: 0.9, max: 0.4, drag: 3.5, alpha: 0.5, rot: s * 40 });
    }
  }
  /** Al hincharse crece hacia delante: la espalda, y lo que lleva en ella, no se mueven. */
  protected override emit(part: string, local: Matrix4, flash?: Flash): void {
    if (this.swell < 1e-3 || (part !== 'chest' && part !== 'pelvis')) return super.emit(part, local, flash);
    const k = this.swell * (part === 'chest' ? 1 : 0.55);
    this.puffed.makeScale(1 + 0.09 * k, 1 + 0.02 * k, 1 + 0.32 * k).setPosition(0, 0, 0.12 * 0.32 * k);
    super.emit(part, this.puffed.premultiply(local), flash);
  }

  // --- Posturas -------------------------------------------------------------

  private carry(stowed: boolean, time: number): void {
    this.stowed = stowed;
    this.calm = 0;
    if (this.weapon === 'barra') {
      this.barT = 0;
      this.barTime = time;
      this.bar.lift();
    } else {
      this.spikeT = 0;
      this.spikeTime = time;
      this.spike.lift();
    }
    this.regrip();
  }
  private sheathe(p: Player, dt: number): void {
    if (this.keep !== null) {
      this.stowed = this.keep;
      return;
    }
    const busy = !['suelo', 'aire', 'pared'].includes(p.state) || p.sim.hostiles > 0 || this.rest !== null;
    this.calm = busy ? 0 : this.calm + dt;
    if (busy && this.stowed) this.carry(false, p.state === 'ataque' || p.state === 'parada' ? 0.06 : 0.16);
    else if (!this.stowed && this.calm > CALM) this.carry(true, 0.36);
  }

  protected override adorn(p: Player, t: number, dt: number, o: Pose): void {
    this.sheathe(p, dt);
    const resting = p.state === 'suelo' && this.edged && this.rest === null;
    this.shoulderK += clamp((resting ? 1 : 0) - this.shoulderK, -dt / 0.05, dt / 0.16);
    this.serial = p.state === 'ataque' ? p.attackSerial : -1;
    this.roar(p, t, dt, o);
    if (p.state === 'suelo') this.stroll(p, o);
    else if (p.state !== 'ataque' && p.state !== 'eructo') this.dangle(p, o);
    if (p.state === 'ataque' && p.attack!.id === 'bh1') this.drag(p, t, dt);
    else this.rasp = 0;
  }

  /** Andar de recién levantado: chepa, caderas sueltas y brazos que cuelgan. Corriendo solo se inclina más. */
  private stroll(p: Player, o: Pose): void {
    const run = io(clamp(p.speed / 8.5, 0, 1));
    const go = clamp(p.speed / 1.5, 0, 1);
    const [s, c] = [Math.sin(this.stride), Math.cos(this.stride)];
    const over = Math.cos(this.stride - 3.4);
    o.hp -= lerp(12, 7, run);
    o.cp += lerp(17, 12, run);
    o.kp += lerp(8, 6, run);
    o.hz += 0.04 * (1 - run);
    o.hy += lerp(0.055, 0.035, go) * (1 - run);
    o.hw *= lerp(0.35, 1, go);
    o.cw *= lerp(0.2, 0.8, go);
    o.kw *= 0.15;
    // La cadera cae hacia el pie libre y el tronco la compensa: nada va rígido.
    o.hr += over * 4 * go * (1 - run * 0.4);
    o.cr -= over * 4.5 * go * (1 - run * 0.3);
    o.hx += -over * 0.022 * go;
    o.kp += Math.abs(s) * 3 * go;
    if (go < 1) {
      o.rz = lerp(-0.07, o.rz, go);
      o.fz = lerp(0.09, o.fz, go);
      o.rx = lerp(-0.13, o.rx, go);
      o.fx = lerp(0.14, o.fx, go);
    }
    const swing = lerp(0.17, 0.34, run) * go;
    Object.assign(o, {
      rhx: -0.05 - 0.03 * run, rhy: -0.6 + run * 0.12 + Math.max(0, -s) * 0.1 * run, rhz: 0.09 - s * swing,
      lhx: 0.05 + 0.03 * run, lhy: -0.6 + run * 0.12 + Math.max(0, s) * 0.1 * run, lhz: 0.09 + s * swing,
      // Barra al hombro; la espiga, de paseo y a media altura.
      ...(this.weapon === 'barra' ? { az: -170 + s * 3 * go, el: 46 + Math.abs(c) * 4 * go } : { az: -16 + s * 6 * go, el: 52 - run * 16 + c * 4 * go, reach: 0.36, gx: -0.14, gy: -0.24 + s * 0.03 * go }),
      two: 0,
      lx: 0.23, ly: -0.56 + run * 0.12, lz: 0.08 + s * swing,
    });
  }

  /** Fuera del suelo y de los ataques: brazos de trapo. */
  private dangle(p: Player, o: Pose): void {
    const arms = (x: number, y: number, z: number, dy = 0): void => {
      Object.assign(o, { rhx: -x, rhy: y, rhz: z, lhx: x, lhy: y + dy, lhz: z });
    };
    const up = clamp(p.vel.y / 10, -1, 1);
    if (p.state === 'aire') {
      arms(0.36, 0.02 - up * 0.34, -0.06, 0.08);
      o.cp += 8;
      if (this.edged) Object.assign(o, { az: -140, el: 20 - up * 30, reach: 0.42, gx: -0.14, gy: -0.16 });
    } else if (p.state === 'esquiva') {
      // Se deja caer hacia donde esquiva y resbala casi tumbado.
      const back = o.hp < 0 ? -1 : 1;
      arms(0.24, -0.26, -0.34 * back);
      Object.assign(o, { hy: -0.42, hr: -16, cr: -8, cw: 18 * back });
    } else if (p.state === 'pared') {
      arms(0.3, -0.2 + 0.2 * Math.sin(this.stride), 0.05);
      o.cp += 8;
    } else if (p.state === 'gancho') arms(0.06, 0.08, 0.5, -0.1);
    else if (p.state === 'muerta') arms(0.05, -0.56, 0.22);
    else if (p.state === 'herida') arms(0.34, 0, 0.2);
  }

  /** A rastras: chispas y chirrido mientras la punta va por el suelo. */
  private drag(p: Player, t: number, dt: number): void {
    const down = p.grounded && attackPhase(p.attack!, t) < 0.95;
    if (!down || dt === 0) return;
    if ((this.rasp -= dt) <= 0) {
      this.rasp = 0.17;
      this.cue('roce');
    }
    this.fx?.particles.sparks(this.tip, this.yaw + Math.PI, 2 + Math.round(p.charge * 4), 7 + p.charge * 5, 1.1, SPARK, 0.036, 0.7);
  }

  // --- Armas ----------------------------------------------------------------

  /** Eructa con la Barra clavada, lleve lo que lleve. */
  protected override wields(p: Player): WeaponId {
    return p.state === 'eructo' ? 'barra' : super.wields(p);
  }

  protected override guide(hand: Vector3, side: 0 | 1): void {
    // La mano libre, en la barriga: se la lleva por delante al hincharse.
    if (side && this.roarT >= 0) hand.lerp(this.a.set(-0.06, 0.05, 0.25 + this.swell * 0.055).applyMatrix4(this.mChest), io(clamp(this.roarT / 0.2, 0, 1)));
    if (side || this.shoulderK <= 0) return;
    // La mano delante del hombro, para que la Barra descanse encima.
    this.a.set(-SKELETON.shoulderR - 0.02, SKELETON.shoulder - 0.17, 0.3).applyMatrix4(this.mChest);
    hand.lerp(this.a, io(this.shoulderK));
  }

  /** Lleva algo en esa mano. */
  private grips(side: 0 | 1): boolean {
    return !this.stowed && (side === 0 || (this.weapon === 'barra' && this.pose.two > 0.5));
  }
  /** Las manos giran para que lo que agarran pase entre los dedos y la palma. */
  private fists(dir: Vector3): void {
    for (const side of [0, 1] as const) {
      const arm = this.forearms[side];
      const held = this.free ? 0 : side ? clamp(this.pose.two, 0, 1) : 1;
      const front = this.a.setFromMatrixColumn(arm, 2).lerp(dir, held);
      boneMatrix(this.b.setFromMatrixPosition(arm), this.wrist.set(0, -SKELETON.fore, 0).applyMatrix4(arm), front, this.m);
      this.emit(side ? 'palmL' : 'palmR', this.m);
      if (this.grips(side)) this.emit(side ? 'fistL' : 'fistR', this.clench(this.m, SKELETON.fore, side ? 1 : -1));
      else this.emit(side ? 'manoL' : 'manoR', this.m);
    }
  }
  protected override onDraw(): void {
    this.bar.lift();
    this.barT = this.spikeT = 0;
    this.barTime = this.spikeTime = this.drawTime;
    this.spike.lift();
  }

  /** Vueltas entre los dedos: la Barra gira en vertical, por fuera del hombro. */
  private wheel(p: Player, t: number, dir: Vector3): void {
    const turns = p.attack ? WHEEL[p.attack.id] : undefined;
    if (!turns) return;
    const ph = attackPhase(p.attack!, t);
    const n = ph < 1 ? 0 : ph < 2 ? turns * (ph - 1) : lerp(turns, Math.ceil(turns), io(clamp((ph - 2) / 0.4, 0, 1)));
    const [s, c] = [Math.sin(n * Math.PI * 2), Math.cos(n * Math.PI * 2)];
    dir.set(dir.x, dir.y * c - dir.z * s, dir.y * s + dir.z * c);
  }

  protected emitWeapons({ hand, dir, p, t, dt }: ArmFrame): void {
    this.wheel(p, t, dir);
    this.fists(dir);
    const barred = this.weapon === 'barra' && !this.stowed;
    if (!barred) this.m.multiplyMatrices(this.mChest, this.back);
    else {
      // Al apoyarse, la Barra resbala en la mano hasta dar con el suelo.
      const slip = dir.y < -0.5 ? clamp((hand.y - this.lifted - BAR.r * 0.5) / -dir.y - BAR.top, 0, 0.32) * Math.max(this.restK, this.planted) : 0;
      this.a.copy(hand).addScaledVector(dir, slip);
      boneMatrix(this.a, this.b.copy(this.a).addScaledVector(dir, -1), this.wrist.set(0, 0.3, 1), this.m);
    }
    this.barT = Math.min(1, this.barT + dt / this.barTime);
    this.bar.settle(this.m, this.barT, this.mix);
    this.barM.copy(this.m);
    this.emit('barra', this.m);
    if (barred) {
      this.tip.set(0, BAR.top, 0).applyMatrix4(this.m).applyMatrix4(this.mRoot);
      this.neck.set(0, BAR.top * 0.5, 0).applyMatrix4(this.m).applyMatrix4(this.mRoot);
    }
    if (this.weapon === 'trigo' && !this.stowed) {
      // En la mano derecha; en reposo, hacia arriba y hacia delante.
      const up = this.free ? this.held.set(0.1, 0.8, 0.6).normalize() : this.held.copy(dir);
      boneMatrix(hand, this.b.copy(hand).addScaledVector(up, -1), this.wrist.set(0, -0.4, 1), this.m);
    } else this.m.multiplyMatrices(this.mHead, this.bite);
    this.spikeT = Math.min(1, this.spikeT + dt / this.spikeTime);
    this.spike.settle(this.m, this.spikeT, this.mix);
    this.emit('trigo', this.m);
    if (this.weapon === 'trigo') {
      this.tip.set(0, SPIKE, 0).applyMatrix4(this.m).applyMatrix4(this.mRoot);
      this.neck.set(0, SPIKE * 0.72, 0).applyMatrix4(this.m).applyMatrix4(this.mRoot);
    }
  }

  closeUp(out: Vector3): number {
    if (this.edged) {
      out.copy(this.tip).lerp(this.hands[0], 0.45);
      return 2.3;
    }
    out.copy(this.hands[0]);
    out.y += SPIKE * 0.4;
    return 2;
  }
}
