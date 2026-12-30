import { Euler, Matrix4, Quaternion, Vector3, type BufferGeometry, type Object3D } from 'three';
import { clamp, damp, lerp } from '../../core/math';
import { ticks } from '../../core/time';
import type { GrietaRun } from '../../sim/chapters/grieta';
import { glintAt } from '../../sim/enemies/defs';
import type { Enemy } from '../../sim/enemies/enemy';
import { Batches, type Flash } from '../batch';
import { Geo, cached, madeOf } from '../geo';
import { dissolveShadow } from '../materials';
import { PAL } from '../palette';
import { wornMaterial } from '../world/material';
import { c } from './stage';

type Bit = 'palma' | 'falange' | 'nudillo' | 'yema' | 'puno' | 'aguja' | 'rueda' | 'eslabon';
const BRONZE = c('#e0aa62');
const DARK = c('#80573c');
const WORN = c('#b07c48');
const IRON = c('#4a4252');
const HOT = c('#ff7048');
madeOf('bronze', BRONZE, DARK, WORN, IRON);

/** Del tamaño de una casa pequeña. */
const BIG = 1.32;
/** Dedos en orden: índice, corazón, anular, meñique. Dónde nacen en la palma, a qué altura, y su largo y grueso. */
const FINGERS = [[0.62, 1.56, 0.96, 1], [0.21, 1.68, 1.08, 1.04], [-0.21, 1.62, 1, 1], [-0.61, 1.42, 0.8, 0.86]] as const;
const BONES = [0.62, 0.48, 0.4] as const;

/** Muñeca (metros, respecto al jefe), giros en radianes y cuánto se cierra cada dedo, de 0 a 1. `thumb`: 0 abierto, 1 cruzado. */
interface Pose { x: number; y: number; z: number; pitch: number; twist: number; roll: number; f0: number; f1: number; f2: number; f3: number; thumb: number; spread: number; heat: number }
const REST: Pose = { x: 0, y: 0.95, z: -0.35, pitch: 0.12, twist: 0, roll: 0, f0: 0.14, f1: 0.2, f2: 0.26, f3: 0.32, thumb: 0.2, spread: 0.1, heat: 0.5 };
const KEYS = Object.keys(REST) as (keyof Pose)[];
type Want = Partial<Pose>;
const FIST: Want = { f0: 1, f1: 1, f2: 1, f3: 1, thumb: 1, spread: 0 };
const OPEN: Want = { f0: 0, f1: 0, f2: 0, f3: 0, thumb: 0, spread: 0.3 };
const POINT: Want = { f0: 0, f1: 1, f2: 1, f3: 1, thumb: 0.9, spread: 0 };

function build(): Record<Bit, BufferGeometry> {
  const fine = { bevel: 0.025, crease: 0.8, wear: 0.24, worn: true };
  // La palma mira hacia +Z y nace en la muñeca. En ella, una esfera de trece horas.
  const palma = new Geo(fine);
  palma.box(1.72, 1.24, 0.5, BRONZE, { at: [0, 0.98, 0], vary: 0.06 }).box(1.44, 0.6, 0.46, WORN, { at: [0, 0.34, -0.02], vary: 0.06 });
  for (const s of [-1, 1]) palma.cyl(0.26, 0.24, 1.2, 14, BRONZE, { at: [s * 0.84, 0.98, 0], vary: 0.05 });
  palma.ico(0.4, 2, BRONZE, { at: [0.55, 0.52, 0.16], scale: [1, 1.2, 0.72] }).ico(0.32, 2, BRONZE, { at: [-0.55, 0.6, 0.14], scale: [0.9, 1.4, 0.62] });
  palma.cyl(0.56, 0.56, 0.1, 40, DARK, { at: [0, 1.02, 0.25], rot: [Math.PI / 2, 0, 0] }).torus(0.56, 0.045, 40, WORN, { at: [0, 1.02, 0.3] });
  for (let i = 0; i < 13; i++) palma.box(0.04, i ? 0.1 : 0.17, 0.03, i ? BRONZE : HOT, { at: [Math.sin((i / 13) * 6.283) * 0.44, 1.02 + Math.cos((i / 13) * 6.283) * 0.44, 0.31], rot: [0, 0, (-i / 13) * 6.283], glow: i ? 0 : 1.8 });
  // El dorso: tendones de cable, placas y remaches.
  for (const [x, y] of FINGERS) palma.cyl(0.055, 0.07, 1.4, 8, IRON, { at: [x * 0.8, y - 0.76, -0.31], rot: [0, 0, -x * 0.16] }).box(0.36, 0.3, 0.12, WORN, { at: [x, y - 0.1, -0.24], vary: 0.1 });
  for (let i = 0; i < 9; i++) palma.ico(0.045, 1, PAL.gold, { at: [-0.72 + i * 0.18, 0.62, -0.27] });
  // Grietas al rojo, por donde se le va la vida.
  for (const [x, y, r, l] of [[-0.3, 1.36, 0.5, 0.36], [-0.44, 1.12, -0.4, 0.3], [0.62, 1.1, 0.3, 0.4], [0.5, 0.82, -0.6, 0.26]] as const) palma.box(0.045, l, 0.03, HOT, { at: [x, y, 0.262], rot: [0, 0, r], glow: 2.2 });
  // El puño de la muñeca: una campana boca abajo, con el cable roto dentro.
  const puno = new Geo(fine).shell([[0.5, 0.24], [0.62, 0.12], [0.66, -0.1], [0.72, -0.34], [0.94, -0.62], [0.88, -0.63], [0.6, -0.34], [0.52, 0]], 34, WORN, { dent: 0.02 }, { vary: 0.06 });
  puno.torus(0.66, 0.05, 34, BRONZE, { at: [0, 0.02, 0], rot: [Math.PI / 2, 0, 0] }).torus(0.92, 0.055, 38, BRONZE, { at: [0, -0.6, 0], rot: [Math.PI / 2, 0, 0] }).torus(0.71, 0.025, 34, HOT, { at: [0, -0.32, 0], rot: [Math.PI / 2, 0, 0], glow: 1.5 });
  puno.cyl(0.3, 0.2, 0.7, 12, IRON, { at: [0, -0.4, 0] }).ico(0.24, 1, HOT, { at: [0, -0.72, 0], glow: 1.7 });
  for (let i = 0; i < 6; i++) puno.box(0.09, 0.28, 0.06, DARK, { at: [Math.sin(i * 1.047) * 0.68, -0.12, Math.cos(i * 1.047) * 0.68], rot: [0, i * 1.047, 0] });
  const gear = new Geo(fine).cyl(0.36, 0.36, 0.1, 24, DARK, { rot: [Math.PI / 2, 0, 0] }).torus(0.3, 0.04, 24, BRONZE).ico(0.09, 1, PAL.gold);
  for (let i = 0; i < 12; i++) gear.box(0.09, 0.13, 0.1, BRONZE, { at: [Math.sin((i / 12) * 6.283) * 0.4, Math.cos((i / 12) * 6.283) * 0.4, 0], rot: [0, 0, (-i / 12) * 6.283] });
  return {
    palma: palma.build(true), puno: puno.build(true), rueda: gear.build(true),
    // Un hueso de un metro: se escala a lo largo.
    falange: new Geo(fine).cyl(0.18, 0.21, 0.86, 14, BRONZE, { at: [0, 0.5, 0], vary: 0.05 }).box(0.3, 0.6, 0.1, WORN, { at: [0, 0.5, -0.16], vary: 0.08 }).torus(0.205, 0.03, 16, DARK, { at: [0, 0.16, 0], rot: [Math.PI / 2, 0, 0] }).torus(0.19, 0.028, 16, DARK, { at: [0, 0.84, 0], rot: [Math.PI / 2, 0, 0] }).build(true),
    nudillo: new Geo(fine).ico(0.19, 2, DARK).cyl(0.13, 0.13, 0.44, 12, WORN, { rot: [0, 0, Math.PI / 2] }).torus(0.135, 0.02, 14, HOT, { at: [0.2, 0, 0], rot: [0, Math.PI / 2, 0], glow: 1.3 }).torus(0.135, 0.02, 14, HOT, { at: [-0.2, 0, 0], rot: [0, Math.PI / 2, 0], glow: 1.3 }).build(true),
    yema: new Geo(fine).ico(0.195, 2, BRONZE, { scale: [1, 1.05, 0.94] }).box(0.2, 0.22, 0.05, DARK, { at: [0, 0.04, -0.16], rot: [0.2, 0, 0] }).build(true),
    aguja: new Geo(fine).box(0.05, 0.4, 0.03, HOT, { at: [0, 0.17, 0], glow: 2.2 }).ico(0.05, 1, PAL.gold, { glow: 1.6 }).build(true),
    eslabon: new Geo(fine).torus(0.13, 0.036, 12, IRON, { scale: [0.8, 1.2, 1] }).build(true),
  };
}

/** La Mano que Tañó: una mano sin nadie detrás. Todo lo que va a hacer lo dicen los dedos. */
export class ManoRig {
  private readonly parts: Batches<Bit>;
  private readonly pose: Pose = { ...REST };
  private hour = 0;
  private readonly m = new Matrix4();
  private readonly body = new Matrix4();
  private readonly joint = new Matrix4();
  private readonly t = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly v = new Vector3();
  private readonly s = new Vector3();

  constructor(scene: Object3D) {
    this.parts = new Batches(scene, cached('mano', build), wornMaterial({ rim: 0.85, veil: true, dissolve: true }), 40, true, dissolveShadow());
  }
  flush(): void {
    this.parts.flush();
  }

  draw(e: Enemy, p: Vector3, yaw: number, dt: number, now: number, flash: Flash, recoil: { along: number; aside: number; force: number }): void {
    const { pose: o } = this;
    const [to, rate] = this.want(e, now);
    if (recoil.force > 0.05) {
      to.pitch = (to.pitch ?? REST.pitch) - recoil.along * recoil.force * 0.12;
      to.roll = (to.roll ?? 0) - recoil.aside * recoil.force * 0.14;
    }
    for (const k of KEYS) o[k] = damp(o[k], to[k] ?? REST[k], rate, dt);
    const own = e.sim.region?.own as GrietaRun | undefined;
    const stolen = own?.stolen ?? false;
    const [sn, cs] = [Math.sin(yaw), Math.cos(yaw)];
    this.body.compose(this.v.set(p.x + (o.x * cs + o.z * sn) * BIG, p.y + o.y * BIG, p.z + (o.z * cs - o.x * sn) * BIG), this.q.setFromEuler(this.e.set(o.pitch, yaw + o.twist, o.roll, 'YXZ')), this.s.setScalar(BIG));
    this.parts.push('palma', this.body, flash);
    this.parts.push('puno', this.m.copy(this.body), flash);
    for (const s of [-1, 1]) this.parts.push('rueda', this.m.copy(this.body).multiply(this.at(s * 0.34, 0.24, -0.34, 0, 0, s * this.hour * 1.4)), flash);
    // Las agujas de la palma: con el tiempo en su mano, corren.
    this.hour += dt * (stolen ? 9 : 0.5 + o.heat * 1.2);
    const f = { ...flash, boost: flash.boost < 0 ? flash.boost : flash.boost + (stolen ? 1.2 : 0), b: flash.b + (stolen ? 0.9 : 0) };
    this.parts.push('aguja', this.m.copy(this.body).multiply(this.at(0, 1.02, 0.34, 0, 0, -this.hour)), f);
    this.parts.push('aguja', this.m.copy(this.body).multiply(this.at(0, 1.02, 0.35, 0, 0, -this.hour * 0.083, [1.3, 0.7, 1])), f);
    const curls = [o.f0, o.f1, o.f2, o.f3];
    for (const [i, [x, y, len, fat]] of FINGERS.entries()) {
      const k = curls[i]!;
      this.joint.copy(this.body).multiply(this.at(x, y, 0.02, k * 1.35, 0, -x * o.spread * 1.1));
      this.finger(len, fat, [k * 1.7, k * 1.25], flash);
    }
    const k = o.thumb;
    this.joint.copy(this.body).multiply(this.at(0.86, 0.5, 0.12, 0.25 + k * 0.85, k * 0.3, -0.95 + k * 1.25));
    this.finger(1.02, 1.12, [k * 0.5, k * 0.75], flash, k * 0.5);
    // Lo que colgaba de ella: tres eslabones que se bambolean.
    for (let i = 0; i < 4; i++) this.parts.push('eslabon', this.m.copy(this.body).multiply(this.at(Math.sin(now * 2 + i * 0.5) * 0.03 * i, -0.86 - i * 0.2, 0, 0, (i % 2) * 1.57, Math.sin(now * 2.3 + i) * 0.1)), flash);
  }
  /** Tres huesos desde donde esté `joint`. */
  private finger(len: number, fat: number, curl: readonly [number, number], flash: Flash, aside = 0): void {
    for (const [i, l] of BONES.entries()) {
      if (i) this.joint.multiply(this.at(0, BONES[i - 1]! * len, 0, curl[i - 1]!, 0, aside));
      this.parts.push('nudillo', this.m.copy(this.joint).multiply(this.at(0, 0, 0, 0, 0, 0, [fat, fat, fat])), flash);
      this.parts.push('falange', this.m.copy(this.joint).multiply(this.at(0, 0, 0, 0, 0, 0, [fat * (1 - i * 0.07), l * len, fat * (1 - i * 0.07)])), flash);
    }
    this.parts.push('yema', this.m.copy(this.joint).multiply(this.at(0, BONES[2] * len, 0, 0, 0, 0, [fat * 0.88, fat * 0.9, fat * 0.88])), flash);
  }
  private at(x: number, y: number, z: number, rx: number, ry: number, rz: number, k: readonly [number, number, number] = [1, 1, 1]): Matrix4 {
    return this.t.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'ZXY')), this.s.set(...k));
  }

  private want(e: Enemy, now: number): [Want, number] {
    const boss = e.sim.region?.boss;
    const stage = boss?.enemy === e ? boss.stage : 'duelo';
    const angry = (boss?.phase ?? 1) >= 2;
    const own = e.sim.region?.own as GrietaRun | undefined;
    const b = Math.sin(now * 1.7);
    if (stage === 'vencido' || !e.alive) return [{ ...OPEN, y: 0.34, z: -1.7, pitch: 1.5, f0: 0.12, f1: 0.1, f2: 0.14, f3: 0.2, spread: 0.2, heat: 0 }, 2.4];
    // Rendida, tapa la grieta con la palma: es lo único que se le ocurre.
    if (stage === 'remate') return [{ ...OPEN, y: 0.42 + b * 0.02, z: -1.9, pitch: 1.48, f0: 0.16, f1: 0.14, f2: 0.18, f3: 0.24, heat: 0.2 }, 3];
    if (stage === 'rendido') return [{ y: 0.62 + b * 0.05, z: -1.2, pitch: 1.05 + b * 0.03, f0: 0.4, f1: 0.45, f2: 0.5, f3: 0.55, thumb: 0.4, heat: 0.1 }, 4];
    if (e.state === 'aturdido') return [{ ...OPEN, y: 0.6, z: -1.4, pitch: 1.36, roll: Math.sin(now * 3) * 0.12, f0: 0.3 + Math.sin(now * 9) * 0.12, f1: 0.34 + Math.sin(now * 8 + 1) * 0.12, f2: 0.3 + Math.sin(now * 10 + 2) * 0.12, f3: 0.36, thumb: 0.1, heat: 1.2 }, 9];
    if (e.state === 'aparecer' || e.state === 'rito') {
      const t = e.fsm.t;
      if (stage === 'entrada') return e.grounded ? [{ ...FIST, y: 0.55, z: -1.5, pitch: 1.5, heat: 1 }, 16] : [{ ...FIST, y: 1.8, pitch: 0.6, heat: 1 }, 12];
      // El chasquido del cambio de fase: puño que tiembla, y los dedos.
      return t < ticks(1300) ? [{ ...FIST, y: 1.5, pitch: 0.2, roll: Math.sin(now * 34) * 0.03, heat: 1.6 }, 8] : [{ y: 1.5, pitch: 0.4, f0: 0.1, f1: 1, f2: 0.9, f3: 0.9, thumb: 0.2, heat: 1.6 }, 40];
    }
    if (e.state === 'ataque' && e.attack) return this.act(e, angry, own, now);
    const speed = Math.hypot(e.vel.x, e.vel.z);
    const w = Math.min(1, speed / 3);
    const drum = (i: number): number => Math.max(0, Math.sin(now * 5 - i * 0.8)) * 0.16 * (1 - w);
    if (own?.stolen) return [{ y: 1.4 + b * 0.08, pitch: 0.32, f0: 0.1, f1: 0.9, f2: 0.9, f3: 0.9, thumb: 0.8, heat: 1.4 }, 8];
    return [{ y: 1 + b * 0.09, pitch: 0.12 + w * 0.2, roll: b * 0.04, f0: 0.14 + drum(0), f1: 0.2 + drum(1), f2: 0.24 + drum(2), f3: 0.28 + drum(3), thumb: 0.2, heat: angry ? 1 : 0.5 }, 9];
  }

  private act(e: Enemy, angry: boolean, own: GrietaRun | undefined, now: number): [Want, number] {
    const a = e.attack!;
    const t = e.fsm.t;
    let n = 0;
    while (n < a.strikes.length - 1 && t > ticks(a.strikes[n]!.to) + 4) n++;
    const s = a.strikes[n]!;
    const [from, to] = [ticks(s.from), ticks(s.to)];
    const before = t <= from;
    const coil = clamp((t - ticks(a.shot ? s.from - 360 : glintAt(a, n))) / 8, 0, 1);
    const k = clamp((t - from) / Math.max(1, to - from), 0, 1);
    const heat = before ? 0.9 + coil * 0.7 : angry ? 1 : 0.6;
    const go = (up: Want, hit: Want, quick = 32): [Want, number] => [{ ...(before ? up : hit), heat }, before ? (n > 0 ? 14 : 8) : t > to + 6 ? 8 : quick];
    switch (a.id) {
      case 'palmada':
        return go({ ...OPEN, y: 2.5 + coil * 0.35, z: -1.2, pitch: -0.35 - coil * 0.2 }, { ...OPEN, y: 0.36, z: -1.7, pitch: 1.55 });
      case 'reves': {
        // Barrido con el canto: primero hacia un lado y luego de vuelta, con el dorso.
        const o = n ? -1 : 1;
        return go({ y: 1.5, z: -0.5, pitch: 1.05, twist: (1.35 + coil * 0.25) * o, roll: 0.5 * o, f0: 0.06, f1: 0.08, f2: 0.1, f3: 0.12, thumb: 0.5, spread: 0 }, { y: 1.15, z: -0.2, pitch: 1.36, twist: lerp(0.9, -1.4, k) * o, roll: 0.9 * o, f0: 0.05, f1: 0.05, f2: 0.05, f3: 0.05, thumb: 0.6, spread: 0 });
      }
      case 'puno':
        if (n < 2) {
          const o = n ? -1 : 1;
          return go({ ...FIST, x: 0.7 * o, y: 1.5, z: -1.7 - coil * 0.4, pitch: 0.9, twist: -0.3 * o }, { ...FIST, x: -0.1 * o, y: 1.3, z: 0.9, pitch: 1.5, twist: 0.12 * o });
        }
        return go({ ...FIST, y: 3 + coil * 0.3, z: -1.2, pitch: 0.1 - coil * 0.25 }, { ...FIST, y: 0.75, z: 0.3, pitch: 1.6 });
      case 'indice':
        return go({ ...POINT, y: 1.5, z: -1.6 - coil * 0.5, pitch: 1.36 + Math.sin(t * 0.6) * 0.02 }, { ...POINT, y: 1.4, z: 0.1, pitch: 1.55 });
      case 'sacude':
        return go({ f0: 0.8, f1: 0.8, f2: 0.8, f3: 0.8, thumb: 0.7, y: 1.7, pitch: -0.5 - coil * 0.2, twist: n ? 0.5 : -0.5, roll: Math.sin(t * 0.9) * 0.05 }, { ...OPEN, y: 1.4, z: 0.1, pitch: 0.95, twist: n ? -0.3 : 0.3 });
      case 'agarra': {
        const held = (own?.grip ?? 0) > 0;
        if (held) {
          const w = Math.sin(now * 40) * 0.03;
          return [{ y: 1.15 + w, z: 0.35, pitch: 0.92 + w, f0: 0.68, f1: 0.7, f2: 0.72, f3: 0.76, thumb: 0.72, spread: 0, heat: 1.6 }, 22];
        }
        return go({ ...OPEN, y: 1.4, z: -1.5 - coil * 0.3, pitch: 0.55, f0: 0.12, f1: 0.12, f2: 0.12, f3: 0.12, spread: 0.55 + coil * 0.15 }, { y: 1.05, z: 0.5, pitch: 1.05, f0: 0.25 + k * 0.65, f1: 0.25 + k * 0.65, f2: 0.25 + k * 0.65, f3: 0.25 + k * 0.65, thumb: k * 0.9, spread: 0.1 });
      }
      case 'chasquido': {
        const f = clamp(t / from, 0, 1);
        // Pulgar y corazón se buscan, aprietan… y ya.
        return go({ y: 1.9, z: -0.3, pitch: 0.22, twist: -0.25, f0: 0.16, f1: 0.66 + f * 0.06, f2: 0.86, f3: 0.92, thumb: 0.86, spread: 0, roll: coil * Math.sin(t * 1.6) * 0.03 }, { y: 2.1, z: -0.2, pitch: 0.3, twist: 0.1, f0: 0.05, f1: 1, f2: 0.9, f3: 0.95, thumb: 0.15, spread: 0 }, 50);
      }
      case 'siembra':
        return go({ f0: 0.75, f1: 0.78, f2: 0.8, f3: 0.8, thumb: 0.7, y: 1.6, z: -0.6, pitch: 0.5, twist: n ? -0.9 : 0.9 }, { ...OPEN, y: 1.4, z: 0, pitch: 1.1, twist: n ? lerp(-0.4, 0.8, k) : lerp(0.4, -0.8, k) });
      case 'campanada':
        return go({ ...FIST, y: 3 + coil * 0.45, z: -1, pitch: -0.1 - coil * 0.2, roll: Math.sin(t * 0.8) * 0.03 }, { ...FIST, y: 0.6, z: -1.1, pitch: 1.62 });
      default:
        return go({ y: 1.6, pitch: -0.2 }, { y: 0.8, pitch: 1.2 });
    }
  }
}
