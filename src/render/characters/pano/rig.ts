import { Color, Matrix4, Vector3, type Object3D } from 'three';
import { clamp, lerp } from '../../../core/math';
import { ticks } from '../../../core/time';
import { PANO_BUILD } from '../../../sim/characters';
import type { WeaponId } from '../../../sim/combat/types';
import type { Player } from '../../../sim/player/player';
import { boneMatrix } from '../../anim/ik';
import { STANCE, attackPhase, type Pose } from '../../anim/pose';
import { BodyRig, Carried, type ArmFrame } from '../../bodyRig';
import type { Skin } from '../../clay';
import type { Effects } from '../../fx/effects';
import { cached } from '../../geo';
import { FACE, HEM, LOOSE, SKELETON, SOLE, TEMPER, WAIST, backAt, buildSkin } from './body';
import { MANOS_CLIPS, PALA_CLIPS, SLIDE } from './clips';
import { PALA, bladeAt, buildParts } from './parts';

let skin: Skin | null = null;
/** Cuánto se cruza la Pala en la espalda: la hoja asoma tras el hombro derecho. */
const TILT = 0.42;

/** Sitio de la Pala en el pecho: tan pegada a la espalda como deja la toga, sin hundirse en ella. */
export function sling(): Matrix4 {
  const [s, c] = [Math.sin(TILT), Math.cos(TILT)];
  const mid = (PALA.top + PALA.blade) / 2;
  const at = (u: number, w: number): readonly [number, number] => [-0.12 - s * (u - mid) + c * w, 0.45 + c * (u - mid) + s * w];
  let best = { z: -9, k: 0, snug: -9 };
  for (let k = -0.25; k <= 0.25; k += 0.01) {
    let z = 9;
    for (let u = PALA.end; u <= PALA.top; u += 0.03) {
      const v = (u - PALA.blade) / (PALA.top - PALA.blade);
      const wide = v > 0 ? bladeAt(v) : PALA.r;
      for (const w of [-wide, 0, wide]) {
        const [x, y] = at(u, w);
        if (Math.abs(x) < 0.3) z = Math.min(z, backAt(x, y) - 0.012 - k * (u - mid));
      }
    }
    // La que deja más pegado el conjunto, no solo la hoja.
    const snug = z - k * (mid - (PALA.top + PALA.end) / 2);
    if (snug > best.snug) best = { z, k, snug };
  }
  const dir = new Vector3(-s, c, best.k).normalize();
  const front = new Vector3(0, 0, 1).addScaledVector(dir, -dir.z).normalize();
  const [x, y] = at(mid, 0);
  return new Matrix4().makeBasis(new Vector3().crossVectors(dir, front), dir, front).setPosition(new Vector3(x, y, best.z).addScaledVector(dir, -mid));
}

/** Planta la Pala al elegirlo: cuándo da en el suelo. */
export const STAMP = 0.34;
/** Segundos de calma hasta que se echa la Pala a la espalda. */
const CALM = 2.4;
const DUST = new Color(0.42, 0.36, 0.3);
const io = (k: number): number => k * k * (3 - 2 * k);
/** Largo de los dedos de la mano que clava la Pala al tirarla: cuánto entra la hoja en lo que alcanza. */
const BITE = 0.32;

/** Pano: la Pala a la espalda, en las manos o clavada donde la tire; con las manos, siempre a la espalda. */
export class PanoRig extends BodyRig {
  /** En reposo va a la espalda; sale en cuanto pelea. */
  stowed = false;
  /** Fuerza lo anterior: para retratarlo. */
  keep: boolean | null = null;
  protected readonly shaft = PALA.top;
  private calm = 0;
  private moveT = 1;
  private moveTime = 0.1;
  private slide = 0;
  /** Cuánto ha llegado la Pala al sitio donde se clava, y desde dónde salió. */
  private thrown = -1;
  private readonly pinned = new Matrix4();
  /** La hoja está fuera de su mano: hay que dibujar el jirón que las une. */
  get flying(): boolean {
    return this.thrown >= 0;
  }
  /** Extremo del mango y centro de la hoja, en el mundo. */
  readonly butt = new Vector3();
  readonly scoop = new Matrix4();
  private readonly shovel = new Carried();
  private readonly m = new Matrix4();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly c = new Vector3();
  private readonly wrist = new Vector3();
  readonly back = sling();
  private fx: Effects | null = null;

  constructor(scene: Object3D) {
    super(
      scene,
      {
        skeleton: SKELETON, size: PANO_BUILD.size, parts: () => cached('pano', buildParts), skin: () => (skin ??= buildSkin()), clips: { ...PALA_CLIPS, ...MANOS_CLIPS }, panels: HEM.map(({ phi }, i) => ({ phi: (phi * Math.PI) / 180, part: `bajo${i}` })),
        sole: SOLE, foot: [-0.1, 0.236], loose: LOOSE, temper: TEMPER, face: FACE, gait: { cycle: [1.2, 0.7], full: 7, reach: 0.98, bob: 0.05, lift: 0.14 },
        landing: { drop: 0.26, time: 0.36, bow: 16 },
        drape: { spring: 80, damp: 9.5, wind: 0.05, rest: 0.05, hang: 0.8, waist: WAIST, legs: 0.158 }, ghost: [0.1, 0.24, 0.6], ghostly: ['ndodge'],
      },
      ['pala', 'manos'],
    );
  }

  override connect(fx: Effects): void {
    this.fx = fx;
  }

  get edged(): boolean {
    return this.weapon === 'pala' && !this.stowed && !this.flying;
  }
  /** Con las manos, el puño deja un rastro corto; con las zarpas, entero. */
  override get streak(): number {
    return this.edged ? 1 : this.weapon !== 'manos' ? 0 : this.wild ? 1 : 0.35;
  }
  /** El oso lo envuelve. */
  wild = false;
  override get scrapes(): boolean {
    return false;
  }
  protected get free(): boolean {
    return this.stowed || this.weapon === 'manos';
  }
  protected override get bare(): boolean {
    return !this.stowed && this.weapon === 'manos';
  }
  /** Los puños también buscan a la víctima. */
  protected override get warps(): boolean {
    return !this.stowed;
  }
  protected override get clearance(): number {
    return this.restK > 0 || this.weapon === 'pala' ? 0.004 : 0.1;
  }
  /** Para y se engancha con la Pala, lleve lo que lleve. */
  protected override wields(p: Player): WeaponId {
    return p.state === 'gancho' || p.state === 'parada' ? 'pala' : super.wields(p);
  }

  // --- Posturas -------------------------------------------------------------

  private sheathe(p: Player, dt: number): void {
    if (this.keep !== null) {
      this.stowed = this.keep;
      return;
    }
    const busy = !['suelo', 'aire', 'pared'].includes(p.state) || p.sim.hostiles > 0 || this.rest !== null;
    this.calm = busy ? 0 : this.calm + dt;
    const stow = busy ? false : this.stowed || this.calm > CALM;
    if (stow === this.stowed) return;
    this.stowed = stow;
    this.lift(stow ? 0.4 : p.state === 'ataque' || p.state === 'parada' || p.state === 'gancho' ? 0.06 : 0.18);
    if (this.weapon === 'pala') this.regrip();
  }
  private lift(time: number): void {
    this.shovel.lift();
    this.moveT = 0;
    this.moveTime = time;
  }
  protected override onDraw(): void {
    this.lift(this.drawTime);
  }

  protected override adorn(p: Player, t: number, dt: number, o: Pose): void {
    this.wild = p.sim.bear.on;
    this.sheathe(p, dt);
    const s = Math.max(0, t / 60);
    if (p.state === 'suelo') this.stroll(p, o);
    else if (p.state === 'aire') this.fall(p, o);
    else if (p.state === 'esquiva') this.charge(p, o);
    else if (p.state === 'parada') this.shield(t, o);
    else if (p.state === 'gancho') this.pick(p, t, o);
    else if (p.state === 'rugido') this.roar(s, o);
    else if (p.state === 'pared' || p.state === 'herida' || p.state === 'muerta') {
      const down = p.state === 'muerta';
      Object.assign(o, { rhx: -0.16, rhy: down ? -0.5 : -0.2, rhz: 0.24, lhx: 0.16, lhy: down ? -0.5 : -0.2, lhz: 0.24, two: 0 });
    }
    // La Pala corre entre las manos mientras la hoja barre, y vuelve a su sitio al acabar.
    const reach = p.state === 'ataque' ? (SLIDE[p.attack!.id] ?? 0) : 0;
    const ph = p.state === 'ataque' ? attackPhase(p.attack!, Math.max(0, t)) : 0;
    this.slide = reach * (ph < 1 ? io(clamp((ph - 0.7) / 0.3, 0, 1)) : 1 - io(clamp((ph - 2.05) / 0.5, 0, 1)));
  }

  /** Anda como un oso con prisa: el peso pasa de un pie a otro y los brazos no se cierran. */
  private stroll(p: Player, o: Pose): void {
    const run = io(clamp(p.speed / 6.5, 0, 1));
    const go = clamp(p.speed / 1.5, 0, 1);
    const s = Math.sin(this.stride);
    const over = Math.cos(this.stride - 3.4);
    o.hr += over * 3.4 * go;
    o.cr -= over * 3.2 * go;
    o.hx -= over * 0.025 * go;
    o.hy += 0.03 * (1 - run);
    o.hw *= lerp(0.5, 0.8, go);
    o.cw *= lerp(0.5, 0.7, go);
    const swing = 0.3 * run * go + 0.12 * go * (1 - run);
    if (this.free) {
      // En combate, puños arriba; en calma, brazos caídos y separados del cuerpo.
      const up = p.sim.hostiles > 0 && !this.rest ? 1 - run * 0.6 : 0;
      Object.assign(o, {
        two: 0,
        rhx: lerp(-0.13, 0.06, up), rhy: lerp(-0.6 + run * 0.16, -0.16, up), rhz: lerp(0.1 - s * swing, 0.34 - s * swing * 0.4, up),
        lhx: lerp(0.13, -0.06, up), lhy: lerp(-0.6 + run * 0.16, -0.14, up), lhz: lerp(0.1 + s * swing, 0.38 + s * swing * 0.4, up),
      });
      return;
    }
    // Cruzada delante del cuerpo, hoja arriba a la izquierda: la guardia de quien está acostumbrado a cavar.
    Object.assign(o, { az: 40 + s * 5 * go, el: lerp(38, 26, run), reach: 0.36, gx: -0.2, gy: -0.36 + Math.abs(s) * 0.02 * go, gz: 0.02 - s * 0.05 * go, two: 1 });
  }

  private fall(p: Player, o: Pose): void {
    const up = clamp(p.vel.y / 10, -1, 1);
    if (this.free) Object.assign(o, { rhx: -0.3, rhy: -0.06 - up * 0.26, rhz: 0.1, lhx: 0.3, lhy: -0.02 - up * 0.26, lhz: 0.1 });
    else Object.assign(o, { az: 36, el: 30 + up * 16, reach: 0.36, gx: -0.18, gy: -0.24, gz: 0.04, two: 1 });
  }

  /** Carga de hombro: el izquierdo por delante, la barbilla dentro y la Pala pegada al costado. */
  private charge(p: Player, o: Pose): void {
    const back = o.hp < 0 ? -1 : 1;
    Object.assign(o, {
      hy: -0.24, hp: 24 * back, cp: 14 * back, hr: 0, hw: -46 * back, cw: -26 * back, kw: 62 * back, kp: -14,
      rz: -0.5 * back, ry: 0.06, fz: 0.46 * back, rx: -0.22, fx: 0.22, two: 0, az: -150, el: -6, reach: 0.3, gx: -0.14, gy: -0.3, gz: -0.06,
      lx: 0.1, ly: -0.36, lz: 0.24, rhx: -0.1, rhy: -0.4, rhz: -0.1, lhx: -0.22, lhy: -0.34, lhz: 0.22,
    });
    if (p.grounded) this.fx?.particles.puffs(this.a.copy(this.root), 1, 0.3, 1.2, DUST, 0.5, 0.3);
  }

  /** La hoja delante, a dos manos: detrás de ella cabe medio Pano. */
  private shield(t: number, o: Pose): void {
    const out = clamp((t - 9) / 13, 0, 1);
    Object.assign(o, STANCE, {
      hy: -0.2 + out * 0.06, hp: 10, hw: -8, cp: 10, cw: 6, kp: -10, kw: 4, two: 1,
      az: 6, el: 78 - out * 30, reach: 0.4, gx: 0.06, gy: -0.5 + out * 0.1, gz: 0.18 - out * 0.06, rx: -0.32, rz: -0.4, fx: 0.3, fz: 0.36,
    });
  }

  /** Lanza la Pala como un arpón y, cuando agarra, se recoge tirando del jirón con las dos manos. */
  private pick(p: Player, t: number, o: Pose): void {
    if (p.hook?.mode === 'ir') Object.assign(o, { lx: 0.12, ly: 0.02, lz: 0.5, hw: 0, cw: 0 });
    else {
      const k = clamp(t / 6, 0, 1);
      Object.assign(o, { hy: -0.16, rz: -0.44, fz: 0.44, cp: lerp(-14, 22, k * k), lx: 0.4 - 0.2 * k, ly: -0.1, lz: 0.36 - 0.3 * k });
    }
  }

  /** Coge aire encogiéndose y lo suelta con los brazos abiertos y la cabeza atrás. */
  private roar(s: number, o: Pose): void {
    const gather = io(clamp(s / 0.28, 0, 1));
    const open = io(clamp((s - 0.26) / 0.16, 0, 1)) * (1 - io(clamp((s - 0.86) / 0.14, 0, 1)));
    const shake = Math.sin(s * 90) * open;
    Object.assign(o, STANCE, {
      hy: -0.24 * gather + 0.14 * open, hz: 0, hp: 14 * gather - 14 * open, hw: 0, cp: 28 * gather - 50 * open + shake * 1.2, cw: shake, kp: -10 + 34 * open + shake * 2, kw: shake,
      rx: -0.34, rz: -0.16, fx: 0.34, fz: 0.2, two: 0, az: -120, el: lerp(-30, 24, open), reach: 0.6, gx: -0.1, gy: lerp(-0.4, 0, open), gz: 0,
      lx: lerp(0.1, 0.66, open), ly: lerp(-0.3, 0.1, open), lz: lerp(0.3, 0.1, open),
      rhx: lerp(0.1, -0.5, open), rhy: lerp(-0.3, 0.12, open), rhz: lerp(0.3, 0.14, open), lhx: lerp(-0.1, 0.5, open), lhy: lerp(-0.3, 0.12, open), lhz: lerp(0.3, 0.14, open),
    });
  }

  private stampT = 9;
  override greet(_seconds: number): void {
    this.stampT = 0;
  }
  override hush(): void {
    this.stampT = 9;
  }
  /** Alza la Pala un palmo y la deja caer de punta. Con las manos, se da un golpe en el pecho. */
  protected override quirk(dt: number, o: Pose): void {
    this.stampT += dt;
    if (this.stampT >= STAMP) return;
    const k = this.stampT / STAMP;
    const up = Math.sin(Math.min(1, k / 0.72) * Math.PI * 0.5) * (1 - clamp((k - 0.72) / 0.28, 0, 1) ** 2);
    o.rhy += 0.16 * up;
    o.rhz += (this.weapon === 'manos' ? 0.14 : 0) * up;
  }

  // --- La Pala --------------------------------------------------------------

  protected emitWeapons({ hand, dir, p, t, dt }: ArmFrame): void {
    const held = this.weapon === 'pala' && !this.stowed;
    const both = held && this.pose.two > 0.5;
    const cast = p.state === 'gancho' ? this.reachFor(p, t) : null;
    if (cast) this.thrown = clamp((t - 4) / Math.max(1, ticks(150) - 4), 0, 1);
    else if (this.flying) {
      // Vuelve a la mano de un tirón.
      this.thrown = -1;
      this.shovel.lift();
      this.moveT = 0;
      this.moveTime = 0.12;
    }
    for (const side of [0, 1] as const) {
      const arm = this.forearms[side];
      const grips = held && !this.flying && (side === 0 || both);
      const closed = grips || this.flying || (this.weapon === 'manos' && (p.state === 'ataque' ? !OPEN.has(p.attack!.id) : p.sim.hostiles > 0));
      const front = this.a.setFromMatrixColumn(arm, 2).lerp(dir, grips ? 1 : 0);
      boneMatrix(this.b.setFromMatrixPosition(arm), this.wrist.set(0, -SKELETON.fore, 0).applyMatrix4(arm), front, this.m);
      this.emit(side ? 'palmL' : 'palmR', this.m);
      this.grasp(closed ? (side ? 'fistL' : 'fistR') : side ? 'manoL' : 'manoR', this.m, side, closed ? 1 : 2.5);
    }
    if (!held) this.m.multiplyMatrices(this.mChest, this.back);
    else {
      this.a.copy(hand).addScaledVector(dir, this.slide);
      boneMatrix(this.a, this.b.copy(this.a).addScaledVector(dir, -1), this.wrist.set(-0.25, 0.3, 1), this.m);
    }
    if (cast && this.flying) {
      // Sale girada hacia donde va y se queda clavada en el mundo mientras él llega.
      this.a.copy(cast).applyMatrix4(this.inv);
      this.c.subVectors(this.a, hand).normalize();
      this.a.addScaledVector(this.c, BITE - PALA.top);
      boneMatrix(this.a, this.b.copy(this.a).addScaledVector(this.c, -1), this.wrist.set(0, 0.3, 1), this.pinned);
      this.mix(this.m, this.pinned, this.thrown);
      this.m.copy(this.pinned);
    }
    this.moveT = Math.min(1, this.moveT + dt / this.moveTime);
    this.shovel.settle(this.m, this.moveT, this.mix);
    this.emit('pala', this.m);
    this.butt.set(0, PALA.end, 0).applyMatrix4(this.m).applyMatrix4(this.mRoot);
    this.scoop.multiplyMatrices(this.mRoot, this.m).multiply(this.pinned.makeTranslation(0, (PALA.top + PALA.blade) / 2, 0));
    if (held) {
      this.tip.set(0, PALA.top, 0).applyMatrix4(this.m).applyMatrix4(this.mRoot);
      this.neck.set(0, PALA.blade * 0.8, 0).applyMatrix4(this.m).applyMatrix4(this.mRoot);
    } else {
      // El puño que va por delante es el que deja rastro.
      const far = this.hands[1].distanceToSquared(this.root) > this.hands[0].distanceToSquared(this.root) ? 1 : 0;
      this.neck.copy(this.hands[far]);
      this.c.setFromMatrixPosition(this.forearms[far]).applyMatrix4(this.mRoot);
      this.tip.copy(this.neck).sub(this.c).setLength(this.wild ? 0.7 : 0.16).add(this.neck);
    }
  }
  private readonly target3 = new Vector3();
  /** Dónde se clava, en el mundo; sin blanco, tan lejos como llega el tiro. */
  private reachFor(p: Player, _t: number): Vector3 {
    const at = p.hookPoint();
    if (at) return this.target3.set(at.x, at.y, at.z);
    return this.target3.set(this.root.x + Math.sin(this.yaw) * 6, this.root.y + 1.2, this.root.z + Math.cos(this.yaw) * 6);
  }

  closeUp(out: Vector3): number {
    if (this.weapon === 'manos') {
      out.copy(this.hands[0]).lerp(this.hands[1], 0.5);
      return 2;
    }
    out.copy(this.tip).lerp(this.hands[0], 0.45);
    return 2.4;
  }
}
/** Golpes que se dan con la mano abierta. */
const OPEN: ReadonlySet<string> = new Set(['n4', 'nh1', 'nlanza', 'ncontra', 'ncabeza']);
