import { Euler, Matrix4, Quaternion, Vector3, type BufferGeometry, type Object3D } from 'three';
import { clamp, damp, lerp } from '../../core/math';
import { ticks } from '../../core/time';
import type { TeatroRun } from '../../sim/chapters/teatro';
import { glintAt } from '../../sim/enemies/defs';
import type { Enemy } from '../../sim/enemies/enemy';
import { Batches, type Flash } from '../batch';
import { Geo, cached, madeOf } from '../geo';
import { dissolveShadow } from '../materials';
import { wornMaterial } from '../world/material';
import { c } from './stage';

type Bit = 'pecho' | 'cabeza' | 'ojos' | 'brazo' | 'antebrazo' | 'guante' | 'abierto' | 'batuta' | 'punta' | 'pierna' | 'cania' | 'zapato' | 'faldon' | 'estela' | 'voces' | 'hoja';
const TAIL = c('#1c1826');
const LINING = c('#7a1f33');
const SHIRT = c('#efe8da');
const GLOVE = c('#f6f1e6');
const MASK = c('#eadfcb');
const GILT = c('#d9a64c');
const LIGHT = c('#ffe2a4');
madeOf('cloth', TAIL, LINING, SHIRT, GLOVE);
madeOf('bronze', GILT);
const UPPER = 0.82;
const LOWER = 0.8;
const THIGH = 0.78;
const SHIN = 0.8;

/** Manos respecto a los pies, en el rumbo del Director. `reach`, cuánto apunta la batuta hacia delante; `open`, la palma izquierda. */
interface Pose { pitch: number; twist: number; roll: number; up: number; lx: number; ly: number; lz: number; rx: number; ry: number; rz: number; nod: number; look: number; tip: number; side: number; step: number }
const REST: Pose = { pitch: 0.02, twist: 0, roll: 0, up: 0, lx: 0.55, ly: 1.75, lz: 0.5, rx: -0.6, ry: 1.9, rz: 0.55, nod: 0, look: 0, tip: 0.9, side: 0.2, step: 0 };
const KEYS = Object.keys(REST) as (keyof Pose)[];

function build(): Record<Bit, BufferGeometry> {
  const fine = { bevel: 0.01, crease: 0.8, worn: true };
  const pecho = new Geo(fine)
    .shell([[0.1, 0.98], [0.27, 0.9], [0.34, 0.74], [0.3, 0.42], [0.21, 0.08], [0.23, -0.06]], 22, TAIL, { folds: 0, depth: 0 }, { scale: [1.1, 1, 0.72], vary: 0.04 })
    .shell([[0.06, 0.96], [0.14, 0.86], [0.16, 0.5], [0.1, 0.14]], 14, SHIRT, { folds: 0, depth: 0 }, { at: [0, 0, 0.115], scale: [1, 1, 0.62] })
    .box(0.17, 0.075, 0.05, SHIRT, { at: [0.09, 0.93, 0.21], rot: [0, 0, 0.35] }).box(0.17, 0.075, 0.05, SHIRT, { at: [-0.09, 0.93, 0.21], rot: [0, 0, -0.35] }).ico(0.035, 1, SHIRT, { at: [0, 0.93, 0.225] });
  for (const s of [-1, 1]) {
    pecho.box(0.07, 0.62, 0.05, LINING, { at: [s * 0.155, 0.6, 0.205], rot: [0.08, 0, s * 0.22] });
    pecho.lathe([[0.02, 0.05], [0.13, 0.03], [0.16, -0.02], [0.13, -0.05]], 14, GILT, { at: [s * 0.36, 0.87, 0], rot: [0, 0, -s * 0.3] });
    for (let i = 0; i < 7; i++) pecho.box(0.016, 0.13, 0.016, GILT, { at: [s * (0.42 + 0.05 * Math.sin(i * 0.9)), 0.76, Math.cos(i * 0.9) * 0.1], rot: [0, 0, s * 0.12] });
  }
  for (let i = 0; i < 3; i++) pecho.ico(0.02, 1, GILT, { at: [0, 0.7 - i * 0.15, 0.225 - i * 0.012] });
  // Media cara de porcelana sin boca, y una melena hecha con partituras.
  const cabeza = new Geo(fine)
    .shell([[0.02, 0.36], [0.13, 0.31], [0.165, 0.17], [0.13, 0.02], [0.05, -0.08]], 18, TAIL, { folds: 0, depth: 0 }, {})
    .shell([[0.02, 0.33], [0.12, 0.28], [0.15, 0.17], [0.118, 0.03], [0.05, -0.06]], 18, MASK, { folds: 0, depth: 0 }, { at: [0, 0, 0.032] })
    .cone(0.028, 0.13, 5, MASK, { at: [0, 0.15, 0.19], rot: [0.35, 0, 0] });
  for (const s of [-1, 1]) cabeza.box(0.095, 0.02, 0.03, TAIL, { at: [s * 0.06, 0.235, 0.168], rot: [0, s * 0.3, s * 0.42] });
  for (let i = 0; i < 26; i++) {
    const a = Math.PI * (0.42 + (i / 25) * 1.16);
    const h = 0.14 + ((i * 5) % 7) * 0.035;
    cabeza.box(0.075, 0.36 + ((i * 3) % 5) * 0.05, 0.012, i % 4 ? SHIRT : MASK, { at: [Math.sin(a) * 0.18, h, Math.cos(a) * 0.17], rot: [-0.35 * Math.cos(a), a, 0.3 * Math.sin(a) + ((i * 7) % 5 - 2) * 0.1], vary: 0.05 });
  }
  for (let i = 0; i < 7; i++) cabeza.box(0.08, 0.26, 0.012, SHIRT, { at: [(i - 3) * 0.045, 0.37, -0.02], rot: [-0.9 + (i % 2) * 0.3, 0, -(i - 3) * 0.24], vary: 0.05 });
  const ojos = new Geo(fine);
  for (const s of [-1, 1]) ojos.box(0.062, 0.024, 0.03, LIGHT, { at: [s * 0.058, 0.185, 0.182], rot: [0, s * 0.3, s * 0.16], glow: 2.6 });
  const limb = (r0: number, r1: number, l: number, tone: ReturnType<typeof c>): Geo => new Geo(fine).cyl(r0, r1, l, 12, tone, { at: [0, -l / 2, 0], vary: 0.04 }).ico(r0 * 1.02, 1, tone).ico(r1 * 1.02, 1, tone, { at: [0, -l, 0] });
  const hand = (spread: boolean): BufferGeometry => {
    const g = new Geo(fine).ico(0.088, 1, GLOVE, { at: [0, -0.08, 0], scale: [0.9, 1.15, 0.6] }).torus(0.075, 0.022, 14, GLOVE, { at: [0, 0.01, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 4; i++) g.cyl(0.021, 0.017, spread ? 0.19 : 0.12, 7, GLOVE, { at: [(i - 1.5) * 0.042 * (spread ? 1.5 : 1), spread ? -0.24 : -0.16, spread ? 0 : 0.045], rot: [spread ? 0 : -0.9, 0, (i - 1.5) * (spread ? 0.26 : 0.05)] });
    return g.cyl(0.022, 0.018, 0.13, 7, GLOVE, { at: [0.1, -0.1, 0.03], rot: [-0.3, 0, spread ? 1 : 0.5] }).build(true);
  };
  return {
    pecho: pecho.build(true), cabeza: cabeza.build(true), ojos: ojos.build(true),
    brazo: limb(0.105, 0.085, UPPER, TAIL).build(true),
    antebrazo: limb(0.085, 0.066, LOWER, TAIL).cyl(0.075, 0.075, 0.1, 12, SHIRT, { at: [0, -LOWER + 0.05, 0] }).ico(0.02, 1, GILT, { at: [0.07, -LOWER + 0.06, 0] }).build(true),
    guante: hand(false), abierto: hand(true),
    batuta: new Geo(fine).lathe([[0, 0.05], [0.032, 0.02], [0.022, -0.06], [0.012, -0.09]], 10, GILT).cone(0.013, 1.05, 7, SHIRT, { at: [0, -0.6, 0], rot: [Math.PI, 0, 0], glow: 0.5 }).build(true),
    punta: new Geo().ico(0.055, 1, LIGHT, { glow: 2.4 }).build(true),
    pierna: limb(0.12, 0.085, THIGH, TAIL).build(true), cania: limb(0.085, 0.055, SHIN, TAIL).build(true),
    zapato: new Geo(fine).box(0.13, 0.09, 0.34, TAIL, { at: [0, 0.05, 0.08] }).box(0.11, 0.05, 0.1, GILT, { at: [0, 0.1, 0.1] }).build(true),
    faldon: new Geo(fine).shell([[0.13, 0], [0.16, -0.4], [0.14, -0.86], [0.05, -1.12]], 12, TAIL, { folds: 2, depth: 0.05 }, { scale: [1, 1, 0.3], vary: 0.04 }).box(0.2, 0.86, 0.01, LINING, { at: [0, -0.46, 0.045] }).build(true),
    estela: new Geo().box(0.045, 0.045, 1, LIGHT, { glow: 1.5 }).build(true),
    voces: new Geo().ico(0.12, 1, LIGHT, { glow: 1.6 }).build(true),
    hoja: new Geo(fine).box(0.3, 0.42, 0.01, SHIRT).build(true),
  };
}

const TRAIL = 22;
/** El Director: dos metros y medio de frac. Todo lo que va a hacer lo dicen sus manos, y la batuta lo deja escrito en el aire. */
export class DirectorRig {
  private readonly parts: Batches<Bit>;
  private readonly pose: Pose = { ...REST };
  private gait = 0;
  private readonly trail = Array.from({ length: TRAIL }, () => new Vector3());
  private fresh = true;
  private bright = 0;
  private readonly m = new Matrix4();
  private readonly body = new Matrix4();
  private readonly head = new Matrix4();
  private readonly t = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly k = new Vector3();
  private readonly n = new Vector3();
  private readonly down = new Vector3(0, -1, 0);
  private readonly fore = new Vector3(0, 0, 1);

  constructor(scene: Object3D) {
    this.parts = new Batches(scene, cached('director', build), wornMaterial({ rim: 1.05, veil: true, dissolve: true }), 34, true, dissolveShadow());
  }
  flush(): void {
    this.parts.flush();
  }

  draw(e: Enemy, p: Vector3, yaw: number, dt: number, now: number, flash: Flash, recoil: { along: number; aside: number; force: number }): void {
    const own = e.sim.region?.own as TeatroRun | undefined;
    const { pose } = this;
    const [to, rate] = this.want(e, now, dt);
    if (recoil.force > 0.05) {
      to.pitch = (to.pitch ?? REST.pitch) - recoil.along * recoil.force * 0.16;
      to.roll = (to.roll ?? 0) - recoil.aside * recoil.force * 0.16;
    }
    for (const k of KEYS) pose[k] = damp(pose[k], to[k] ?? REST[k], rate, dt);
    const o = pose;
    const [sn, cs] = [Math.sin(yaw), Math.cos(yaw)];
    const hip = 1.5 + o.up;
    this.body.compose(this.v.set(p.x, p.y + hip, p.z), this.q.setFromEuler(this.e.set(o.pitch, yaw + o.twist, o.roll, 'YXZ')), this.s.setScalar(1.06));
    this.parts.push('pecho', this.body, flash);
    this.head.copy(this.body).multiply(this.at(0, 1.02, 0.03, o.nod - o.pitch * 0.6, o.look - o.twist * 0.6, Math.sin(now * 0.9) * 0.03, 1.12));
    this.parts.push('cabeza', this.head, flash);
    if (e.alive) this.parts.push('ojos', this.head, flash);
    // Faldones.
    for (const s of [-1, 1]) this.parts.push('faldon', this.m.copy(this.body).multiply(this.at(s * 0.12, 0.02, -0.15, 0.16 + Math.min(0.9, Math.hypot(e.vel.x, e.vel.z) * 0.1) - o.pitch * 0.6 + Math.sin(now * 2 + s) * 0.03, 0, s * 0.07 + o.twist * -0.3)), flash);
    // Piernas: zancada larga; al atacar, un paso adelante.
    const speed = Math.hypot(e.vel.x, e.vel.z);
    const stride = Math.min(1, speed / 2.5);
    for (const s of [-1, 1]) {
      const w = Math.sin(this.gait + (s > 0 ? 0 : Math.PI));
      const fz = w * 0.55 * stride + (s > 0 ? o.step * 0.55 : -o.step * 0.42) + 0.02;
      this.a.set(p.x + s * 0.13 * cs, p.y + hip - 0.02, p.z - s * 0.13 * sn);
      this.b.set(p.x + s * 0.19 * cs + fz * sn, p.y + 0.1 + Math.max(0, Math.cos(this.gait + (s > 0 ? 0 : Math.PI))) * 0.2 * stride, p.z - s * 0.19 * sn + fz * cs);
      this.limb('pierna', 'cania', THIGH, SHIN, this.n.set(sn, 0.1, cs), flash);
      this.parts.push('zapato', this.m.compose(this.v.set(this.b.x, this.b.y - 0.1, this.b.z), this.q.setFromEuler(this.e.set(0, yaw + s * 0.2, 0)), this.s.setScalar(1)), flash);
    }
    for (const s of [-1, 1]) {
      this.a.set(s * 0.35, 0.85, 0).applyMatrix4(this.body);
      const [hx, hy, hz] = s > 0 ? [o.lx, o.ly, o.lz] : [o.rx, o.ry, o.rz];
      this.b.set(p.x + hx * cs + hz * sn, p.y + hy, p.z - hx * sn + hz * cs);
      this.limb('brazo', 'antebrazo', UPPER, LOWER, this.n.set(s * cs - sn * 0.5, -0.75, -s * sn - cs * 0.5), flash);
      const dir = this.v.copy(this.b).sub(this.k).normalize();
      this.q.setFromUnitVectors(this.down, dir);
      this.parts.push(s > 0 ? 'abierto' : 'guante', this.m.compose(this.b, this.q, this.s.setScalar(1.35)), flash);
      if (s < 0) {
        // La batuta: de «hacia arriba» a «hacia delante», y a un lado.
        const up = 1 - o.tip;
        dir.set(sn * o.tip + cs * o.side, up, cs * o.tip - sn * o.side).normalize();
        this.q.setFromUnitVectors(this.down, dir);
        this.parts.push('batuta', this.m.compose(this.b, this.q, this.s.setScalar(1.35)), flash);
        this.stroke(this.b.addScaledVector(dir, 1.45), e, flash, dt);
      }
    }
    // Con el pecho lleno de lo que ha robado.
    if (own?.hushed) this.parts.push('voces', this.m.copy(this.body).multiply(this.at(0, 0.55, 0.16, 0, 0, 0, 0.9 + Math.sin(now * 5) * 0.12)), flash);
  }
  /** El gesto queda en el aire un momento. En silencio, más. */
  private stroke(tip: Vector3, e: Enemy, flash: Flash, dt: number): void {
    if (this.fresh || this.trail[0]!.distanceToSquared(tip) > 25) for (const q of this.trail) q.copy(tip);
    this.fresh = false;
    this.bright = damp(this.bright, e.state === 'ataque' ? 1 : 0.12, 9, dt);
    if (dt > 0) {
      for (let i = TRAIL - 1; i > 0; i--) this.trail[i]!.copy(this.trail[i - 1]!);
      this.trail[0]!.copy(tip);
    }
    this.parts.push('punta', this.m.compose(tip, this.q.identity(), this.s.setScalar(0.8 + this.bright * 0.9)), flash);
    if (this.bright < 0.2) return;
    for (let i = 0; i < TRAIL - 1; i++) {
      const [u, w] = [this.trail[i]!, this.trail[i + 1]!];
      const len = this.v.copy(w).sub(u).length();
      if (len < 0.015) continue;
      this.q.setFromUnitVectors(this.fore, this.v.normalize());
      const thick = (1 - i / TRAIL) * this.bright;
      this.parts.push('estela', this.m.compose(this.s.copy(u).add(w).multiplyScalar(0.5), this.q, this.n.set(thick * 1.5, thick * 1.5, len)), flash);
    }
  }
  /** Dos huesos de `this.a` a `this.b`, con el codo hacia `this.n`. Deja el codo en `this.k`. */
  private limb(up: Bit, lo: Bit, l1: number, l2: number, pole: Vector3, flash: Flash): void {
    const d = this.v.copy(this.b).sub(this.a);
    const len = clamp(d.length(), 0.2, (l1 + l2) * 0.995);
    d.normalize();
    this.b.copy(this.a).addScaledVector(d, len);
    const along = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
    const out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    this.k.copy(this.a).addScaledVector(d, along).addScaledVector(pole, out);
    const one = (k: Bit, from: Vector3, to: Vector3): void => {
      this.q.setFromUnitVectors(this.down, this.v.copy(to).sub(from).normalize());
      this.parts.push(k, this.m.compose(from, this.q, this.s.setScalar(1)), flash);
    };
    one(up, this.a, this.k);
    one(lo, this.k, this.b);
  }
  private at(x: number, y: number, z: number, rx: number, ry: number, rz: number, k = 1): Matrix4 {
    return this.t.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), this.s.setScalar(k));
  }

  private want(e: Enemy, now: number, dt: number): [Partial<Pose>, number] {
    const boss = e.sim.region?.boss;
    const stage = boss?.enemy === e ? boss.stage : 'duelo';
    const breathe = Math.sin(now * 1.4) * 0.03;
    if (stage === 'vencido') return [{ up: -0.62, pitch: 0.12 + breathe, lx: 0.32, ly: 0.95, lz: 0.5, rx: -0.32, ry: 0.95, rz: 0.5, nod: 0.12, tip: 1, step: 0.7 }, 3];
    // Escucha: sigue la música con la cabeza y, al final, baja la batuta.
    if (stage === 'remate') return [{ up: -0.5, pitch: 0.16 + breathe, lx: 0.4, ly: 1.2 + Math.sin(now * 1.6) * 0.12, lz: 0.62, rx: -0.4, ry: 1 + Math.sin(now * 1.6 + 1) * 0.16, rz: 0.6, nod: 0.24 + Math.sin(now * 1.6) * 0.1, look: Math.sin(now * 0.8) * 0.2, tip: 0.9, step: 0.7 }, 3.4];
    if (stage === 'rendido') return [{ up: -0.72 + breathe, pitch: 0.5, lx: 0.45, ly: 0.55, lz: 0.75, rx: -0.5, ry: 0.5, rz: 0.7, nod: 0.5, tip: 1, step: 0.8 }, 4.5];
    if (e.state === 'aturdido') return [{ up: -0.3, pitch: -0.12 + breathe, roll: Math.sin(now * 2) * 0.09, lx: 0.95, ly: 0.95, lz: -0.1, rx: -0.95, ry: 0.95, rz: -0.1, nod: -0.4, look: Math.sin(now * 2.3) * 0.4, tip: 0.7, side: -0.8, step: 0.3 }, 9];
    // Los brazos abiertos: que entre todo el mundo, o que se calle todo el mundo.
    if (e.state === 'aparecer' || e.state === 'rito') return [{ up: 0.05, pitch: -0.2, lx: 1.1, ly: 2.9, lz: 0.3, rx: -1.1, ry: 2.9, rz: 0.3, nod: -0.3, tip: 0.1, side: -0.5 }, 6];
    if (e.state === 'ataque' && e.attack) return this.act(e);
    const speed = Math.hypot(e.vel.x, e.vel.z);
    this.gait += dt * (1 + speed * 1.45) * Math.min(1, speed * 2);
    // Sin atacar, marca el compás con la derecha.
    const beat = now * 3.1;
    return [{ up: breathe - 0.03, roll: Math.sin(this.gait) * 0.03, rx: -0.62 + Math.sin(beat) * 0.2, ry: 1.85 + Math.abs(Math.cos(beat)) * 0.24, rz: 0.6, lx: 0.55, ly: 1.62 + Math.sin(beat * 0.5) * 0.07, lz: 0.42, tip: 0.75, pitch: 0.04 + Math.min(0.16, speed * 0.025) }, 10];
  }

  private act(e: Enemy): [Partial<Pose>, number] {
    const a = e.attack!;
    const t = e.fsm.t;
    let n = 0;
    while (n < a.strikes.length - 1 && t > ticks(a.strikes[n]!.to) + 5) n++;
    const s = a.strikes[n]!;
    const [from, to] = [ticks(s.from), ticks(s.to)];
    const before = t <= from;
    const coil = clamp((t - ticks(a.shot ? s.from - 360 : glintAt(a, n))) / 8, 0, 1);
    const k = clamp((t - from) / Math.max(1, to - from), 0, 1);
    const both = (up: Partial<Pose>, dn: Partial<Pose>): [Partial<Pose>, number] => [before ? up : dn, before ? (n > 0 ? 15 : 9) : 34];
    /** Tajo de lado a lado: 1, de su derecha a su izquierda. */
    const slash = (o: 1 | -1, wide = 1): [Partial<Pose>, number] => both(
      { twist: o * (-0.5 - coil * 0.25), pitch: -0.06, rx: o > 0 ? -1.25 : 0.7, ry: 2.05 + coil * 0.25, rz: o > 0 ? -0.35 : 0.25, lx: o > 0 ? 0.35 : 0.9, ly: 1.7, lz: o > 0 ? 0.8 : -0.2, tip: 0.1, side: o * -1.1, step: 0.2 },
      { twist: o * lerp(-0.2, 0.6 * wide, k), pitch: 0.24, rx: o * lerp(-1.1, 0.95, k), ry: lerp(1.75, 1.15, k), rz: 1.15, lx: 0.95, ly: 1.4, lz: -0.3, tip: 1, side: o * lerp(-0.9, 1.1, k), step: 0.9 });
    /** Golpe de arriba abajo, con todo el cuerpo. */
    const chop = (): [Partial<Pose>, number] => both(
      { pitch: -0.26 - coil * 0.1, up: 0.08, rx: -0.2, ry: 3.35 + coil * 0.2, rz: -0.1, lx: 0.5, ly: 2.7, lz: 0.4, tip: -0.35, side: 0, nod: -0.2, step: 0.3 },
      { pitch: 0.55, up: -0.3, rx: -0.12, ry: 0.85, rz: 1.35, lx: 0.9, ly: 1.2, lz: -0.4, tip: 1.2, side: 0, nod: 0.1, step: 1.15 });
    switch (a.id) {
      case 'compas': return n === 0 ? slash(1) : n === 1 ? slash(-1) : chop();
      case 'staccato': return n === 3 ? chop() : slash(n % 2 ? -1 : 1, 0.7);
      case 'barre': return slash(1, 1.7);
      case 'ataca':
        // Señala: primero el dedo, después él.
        return both({ pitch: 0.02, twist: -0.55, up: -0.12 - coil * 0.14, rx: -0.5, ry: 1.95, rz: -0.75 - coil * 0.2, lx: 0.12, ly: 2.05, lz: 1.45, tip: 1, side: 0, step: 0.5 + coil * 0.3 }, { pitch: 0.42, twist: 0.35, up: -0.3, rx: -0.08, ry: 1.7, rz: 1.5, lx: 0.7, ly: 1.7, lz: -0.9, tip: 1, side: 0, step: 1.35 });
      case 'partitura':
        return both({ pitch: -0.12, twist: 0.5 + coil * 0.2, lx: 1.15, ly: 2.2 + coil * 0.2, lz: -0.6, rx: -0.4, ry: 1.7, rz: 0.8, tip: 0.8, step: 0.3 }, { pitch: 0.26, twist: -0.45, lx: 0.1, ly: 1.75, lz: 1.5, rx: -0.95, ry: 1.5, rz: -0.2, tip: 0.4, side: -0.6, step: 0.8 });
      case 'tutti':
        return both({ pitch: -0.3 - coil * 0.12, up: 0.12, lx: 1.15, ly: 2.95 + coil * 0.25, lz: 0.05, rx: -1.15, ry: 2.95 + coil * 0.25, rz: 0.05, tip: -0.3, side: -0.3, nod: -0.35 }, { pitch: 0.5, up: -0.55, lx: 1, ly: 0.7, lz: 0.75, rx: -1, ry: 0.7, rz: 0.75, tip: 0.8, side: -0.8, nod: 0.2, step: 0.5 });
      case 'calderon':
        // Arriba del todo, y la izquierda abierta: «sostened».
        return both({ pitch: -0.18 - coil * 0.12, up: 0.14 + Math.sin(t * 0.12) * 0.02, rx: -0.12, ry: 3.45 + coil * 0.12, rz: 0.1, lx: 0.95, ly: 2.35, lz: 0.65, tip: -0.6, side: 0, nod: -0.4 }, { pitch: 0.6, up: -0.6, rx: -0.2, ry: 0.55, rz: 1.1, lx: 0.95, ly: 0.8, lz: 0.6, tip: 1.3, side: 0, nod: 0.25, step: 0.9 });
      default: return slash(1);
    }
  }
}
