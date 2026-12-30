import { DodecahedronGeometry, Euler, Matrix4, Quaternion, Vector3, type BufferGeometry, type Object3D } from 'three';
import { clamp, damp, lerp } from '../../core/math';
import { ticks } from '../../core/time';
import { Rng } from '../../core/rng';
import { glintAt } from '../../sim/enemies/defs';
import type { Enemy } from '../../sim/enemies/enemy';
import type { MineRun } from '../../sim/chapters/mina';
import { Batches, type Flash } from '../batch';
import { Geo, cached, madeOf } from '../geo';
import { dissolveShadow } from '../materials';
import { PAL } from '../palette';
import { wornMaterial } from '../world/material';
import { c, crag } from './stage';

type Bit = 'lomo' | 'cabeza' | 'brazo' | 'puno' | 'pata' | 'ojos' | 'brasa' | 'lasca';
const ROCK = c('#6d6a72');
const ROCK_DARK = c('#46444e');
const ROCK_WARM = c('#85786c');
const TIMBER = c('#7a5636');
const EMBER = c('#ff7a34');
madeOf('stone', ROCK, ROCK_DARK, ROCK_WARM);
madeOf('wood', TIMBER);
const ARM = 1.45;

/** Todo en radianes o metros. Las manos, respecto al cuerpo: izquierda y derecha. */
interface Pose { pitch: number; twist: number; roll: number; up: number; lx: number; ly: number; lz: number; rx: number; ry: number; rz: number; nod: number; look: number; spill: number; heat: number }
const REST: Pose = { pitch: 0.22, twist: 0, roll: 0, up: 0, lx: 1.5, ly: 0.35, lz: 1.1, rx: -1.5, ry: 0.35, rz: 1.1, nod: 0, look: 0, spill: 0, heat: 0.5 };
const KEYS = Object.keys(REST) as (keyof Pose)[];

function build(): Record<Bit, BufferGeometry> {
  const rng = new Rng(77);
  const fine = { bevel: 0.02, crease: 0.4, wear: 0.22, worn: true };
  const chunk = (g: Geo, x: number, y: number, z: number, r: number, tone = ROCK): void => {
    g.add(new DodecahedronGeometry(r, 0), tone, { at: [x, y, z], rot: [rng.range(0, 3), rng.range(0, 3), rng.range(0, 3)], scale: [rng.range(0.85, 1.2), rng.range(0.75, 1.05), rng.range(0.85, 1.2)], vary: 0.16 });
  };
  const lomo = new Geo(fine);
  // Una galería entera a cuestas: piedra alrededor de un hueco, y dentro, la brasa.
  for (const [x, y, z, r] of [[0, 0.65, -0.55, 0.95], [0.75, 0.62, -0.25, 0.8], [-0.75, 0.62, -0.25, 0.8], [0.42, 1.12, -0.2, 0.7], [-0.42, 1.12, -0.2, 0.7], [0, 0.05, -0.35, 0.75], [0.62, 0.05, 0.1, 0.55], [-0.62, 0.05, 0.1, 0.55], [0.95, 0.95, 0.15, 0.58], [-0.95, 0.95, 0.15, 0.58]] as const) chunk(lomo, x, y, z, r, rng.next() < 0.3 ? ROCK_DARK : ROCK);
  for (let i = 0; i < 9; i++) chunk(lomo, Math.sin(i * 0.8 + 2.4) * 0.72, 0.6 + Math.cos(i * 0.8 + 2.4) * 0.62, 0.4, 0.24, ROCK_WARM);
  // Puntales rotos clavados en la espalda, y un trozo de vía.
  for (const [x, z, a, l] of [[0.5, -0.8, 0.5, 1.7], [-0.35, -0.95, -0.35, 2], [-0.85, -0.5, -0.8, 1.4]] as const) lomo.box(0.2, l, 0.2, TIMBER, { at: [x + Math.sin(-a) * -l * 0.3, 1.35, z], rot: [-0.5, 0, -a], vary: 0.2 });
  for (const s of [-1, 1]) lomo.box(0.07, 1.8, 0.09, PAL.bronzeDark, { at: [0.25 + s * 0.22, 1.5, -0.75], rot: [-0.7, 0, 0.3], vary: 0.1 });
  for (let i = -1; i <= 1; i++) lomo.box(0.66, 0.1, 0.12, TIMBER, { at: [0.25 - i * 0.14, 1.5 + i * 0.4, -0.72 - i * 0.34], rot: [-0.7, 0, 0.3], vary: 0.2 });
  const cabeza = new Geo(fine);
  chunk(cabeza, 0, 0.12, 0.1, 0.5);
  chunk(cabeza, 0.26, -0.05, 0.3, 0.27, ROCK_DARK);
  chunk(cabeza, -0.26, -0.05, 0.3, 0.27, ROCK_DARK);
  cabeza.add(crag(0.95, 0.2, 0.55, 5, { step: 0.25, rough: 0.07 }), ROCK_WARM, { at: [0, 0.34, 0.38], rot: [0.28, 0, 0], vary: 0.14 });
  for (const x of [-0.24, -0.08, 0.08, 0.24]) cabeza.cone(0.07, 0.24, 5, ROCK_WARM, { at: [x, -0.22, 0.5], rot: [Math.PI, 0, 0], vary: 0.1 });
  const brazo = new Geo(fine);
  for (let i = 0; i < 4; i++) chunk(brazo, rng.range(-0.06, 0.06), -i * 0.42, rng.range(-0.06, 0.06), 0.4 - i * 0.03, i % 2 ? ROCK_DARK : ROCK);
  brazo.torus(0.4, 0.06, 12, PAL.bronzeDark, { at: [0, -0.62, 0], rot: [Math.PI / 2, 0, 0], vary: 0.15 });
  const puno = new Geo(fine);
  chunk(puno, 0, 0, 0, 0.62);
  for (const [x, z] of [[0.3, 0.38], [0, 0.48], [-0.3, 0.38]] as const) chunk(puno, x, -0.16, z, 0.27, ROCK_WARM);
  chunk(puno, 0.1, 0.4, -0.05, 0.34, ROCK_DARK);
  const pata = new Geo(fine);
  chunk(pata, 0, 0, 0, 0.42);
  chunk(pata, 0, -0.45, 0.05, 0.36, ROCK_DARK);
  pata.add(crag(0.75, 0.3, 0.95, 9, { step: 0.3, rough: 0.08 }), ROCK_WARM, { at: [0, -0.78, 0.14], vary: 0.14 });
  const ojos = new Geo(fine);
  for (const s of [-1, 1]) ojos.box(0.19, 0.075, 0.08, PAL.coral, { at: [s * 0.2, 0.13, 0.56], rot: [0, s * 0.3, -s * 0.3], glow: 2.6 });
  return {
    lomo: lomo.build(true), cabeza: cabeza.build(true), brazo: brazo.build(true), puno: puno.build(true), pata: pata.build(true), ojos: ojos.build(true),
    brasa: new Geo(fine).add(new DodecahedronGeometry(0.42, 0), EMBER, { glow: 0.95 }).add(new DodecahedronGeometry(0.24, 0), PAL.gold, { at: [0, 0.05, 0.22], glow: 1.4 }).build(true),
    lasca: new Geo(fine).add(new DodecahedronGeometry(0.2, 0), ROCK, { vary: 0.2 }).build(true),
  };
}

/** El Derrumbe: el hueco que dejó la mina, puesto en pie. Se arrastra sobre los puños, como quien aún carga con el techo. */
export class DerrumbeRig {
  private readonly parts: Batches<Bit>;
  private readonly pose: Pose = { ...REST };
  private gait = 0;
  /** 1, a la vista; 0, hecho un montón a oscuras. */
  private there = 1;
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
  private readonly down = new Vector3(0, -1, 0);

  constructor(scene: Object3D) {
    this.parts = new Batches(scene, cached('derrumbe', build), wornMaterial({ rim: 0.75, veil: true, dissolve: true }), 20, true, dissolveShadow());
  }
  flush(): void {
    this.parts.flush();
  }

  draw(e: Enemy, p: Vector3, yaw: number, dt: number, now: number, flash: Flash, recoil: { along: number; aside: number; force: number }): void {
    const own = e.sim.region?.own as MineRun | undefined;
    const lair = own?.lair ?? null;
    this.there = damp(this.there, lair ? 0 : 1, lair ? 9 : 16, dt);
    const boost = flash.boost;
    if (lair) {
      // A oscuras, solo los ojos; y cuanto más lo alumbras, más se le ve.
      const seen = clamp(lair.seen / 20, 0, 1);
      flash.boost = Math.min(-0.001, -(1 - Math.max(this.there, seen * 0.7)));
      const blink = Math.sin(now * 2.1) > -0.2 ? 1 : 0;
      if (lair.t > 40 && blink) this.parts.push('ojos', this.m.compose(this.v.set(p.x, p.y + 1.6, p.z), this.q.setFromEuler(this.e.set(0, yaw, 0)), this.s.setScalar(1.25)));
      if (flash.boost < -0.97) {
        flash.boost = boost;
        return;
      }
    }
    const { pose } = this;
    const [to, rate] = this.want(e, now, dt);
    if (recoil.force > 0.05) {
      to.pitch = (to.pitch ?? REST.pitch) - recoil.along * recoil.force * 0.1;
      to.roll = (to.roll ?? 0) - recoil.aside * recoil.force * 0.12;
    }
    for (const k of KEYS) pose[k] = damp(pose[k], to[k] ?? REST[k], rate, dt);
    const o = pose;
    const high = 1.35 + o.up;
    this.body.compose(this.v.set(p.x, p.y + high, p.z), this.q.setFromEuler(this.e.set(o.pitch, yaw + o.twist, o.roll, 'YXZ')), this.s.setScalar(1));
    this.parts.push('lomo', this.body, flash);
    this.head.copy(this.body).multiply(this.at(0, 1.12, 0.78, o.nod - o.pitch * 0.7, o.look, 0));
    this.parts.push('cabeza', this.head, flash);
    if (e.alive && !lair) this.parts.push('ojos', this.head, flash);
    const heat = 0.75 + o.heat * 0.4 + Math.sin(now * (3 + o.heat * 5)) * 0.07;
    this.parts.push('brasa', this.m.copy(this.body).multiply(this.at(0, 0.62, 0.32, now * 0.3, now * 0.2, 0, heat)), flash);
    for (const s of [-1, 1]) {
      // Hombro en el cuerpo; mano en el rumbo del jefe, no en su inclinación: apoya de verdad.
      this.a.set(s * 1.12, 0.92, 0.12).applyMatrix4(this.body);
      const [hx, hy, hz] = s > 0 ? [o.lx, o.ly, o.lz] : [o.rx, o.ry, o.rz];
      const [sn, cs] = [Math.sin(yaw + o.twist * 0.6), Math.cos(yaw + o.twist * 0.6)];
      this.b.set(p.x + hx * cs + hz * sn, p.y + hy + 0.2, p.z - hx * sn + hz * cs);
      const len = this.v.copy(this.b).sub(this.a).length();
      this.q.setFromUnitVectors(this.down, this.v.normalize());
      this.parts.push('brazo', this.m.compose(this.a, this.q, this.s.set(1, clamp(len / ARM, 0.6, 1.7), 1)), flash);
      this.parts.push('puno', this.m.compose(this.b, this.q.setFromEuler(this.e.set(0.2, yaw, 0)), this.s.setScalar(1)), flash);
      const step = Math.sin(this.gait + (s > 0 ? 0 : Math.PI));
      this.parts.push('pata', this.m.compose(this.v.set(p.x + s * 0.55 * Math.cos(yaw) - Math.sin(yaw) * (0.45 - step * 0.22), p.y + 0.93 + Math.max(0, step) * 0.12, p.z - s * 0.55 * Math.sin(yaw) - Math.cos(yaw) * (0.45 - step * 0.22)), this.q.setFromEuler(this.e.set(0, yaw, 0)), this.s.setScalar(1)), flash);
    }
    // Lascas que giran a su alrededor: lo que no termina de sostenerse.
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = now * (0.5 + o.heat * 0.6) + (i / n) * Math.PI * 2;
      const r = 1.9 + Math.sin(i * 5) * 0.25 + o.spill * 1.2;
      this.parts.push('lasca', this.m.compose(this.v.set(p.x + Math.sin(a) * r, p.y + lerp(0.12, 1.1 + Math.sin(i * 3.3 + now) * 0.8, clamp(o.heat, 0, 1)), p.z + Math.cos(a) * r), this.q.setFromEuler(this.e.set(a * 2, i, a)), this.s.setScalar(0.7 + (i % 3) * 0.35)), flash);
    }
    flash.boost = boost;
  }
  private at(x: number, y: number, z: number, rx: number, ry: number, rz: number, k = 1): Matrix4 {
    return this.t.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), this.s.setScalar(k));
  }

  private want(e: Enemy, now: number, dt: number): [Partial<Pose>, number] {
    const boss = e.sim.region?.boss;
    const stage = boss?.enemy === e ? boss.stage : 'duelo';
    const angry = (boss?.phase ?? 1) >= 2;
    const breathe = Math.sin(now * 1.5) * 0.04;
    if (stage === 'vencido') return [{ up: -0.95, pitch: 0.5, lx: 1.6, ly: 0, rx: -1.6, ry: 0, nod: 0.7, heat: 0, spill: 0.6 }, 3];
    if (stage === 'remate' || stage === 'rendido') return [{ up: -0.62 + breathe, pitch: 0.34, lx: 1.7, ly: 0.1, lz: 0.9, rx: -1.7, ry: 0.1, rz: 0.9, nod: 0.45, heat: 0.15 + breathe, spill: 0.2 }, 4];
    if (e.state === 'aturdido') return [{ up: -0.55, pitch: 0.05 + breathe, lx: 1.9, ly: 0.15, lz: 0.2, rx: -1.9, ry: 0.15, rz: 0.2, nod: -0.5 + Math.sin(now * 3) * 0.15, look: Math.sin(now * 2.2) * 0.3, heat: 1.3, spill: 0.5 }, 9];
    if (e.state === 'aparecer' || e.state === 'rito') return [{ up: 0.35, pitch: -0.4, lx: 1.7, ly: 3, lz: 0.4, rx: -1.7, ry: 3, rz: 0.4, nod: -0.4, heat: 1.2 }, 7];
    if (e.state === 'ataque' && e.attack) return this.act(e, angry);
    const speed = Math.hypot(e.vel.x, e.vel.z);
    this.gait += dt * (1.6 + speed * 1.1) * Math.min(1, speed * 2);
    const w = Math.min(1, speed / 2);
    const k = Math.sin(this.gait);
    return [{ up: breathe, roll: k * 0.06 * w, twist: k * 0.1 * w, ly: 0.3 + Math.max(0, -k) * 0.6 * w, lz: 1.1 - k * 0.55 * w, ry: 0.3 + Math.max(0, k) * 0.6 * w, rz: 1.1 + k * 0.55 * w, heat: angry ? 1 : 0.5 }, 12];
  }

  private act(e: Enemy, angry: boolean): [Partial<Pose>, number] {
    const a = e.attack!;
    const t = e.fsm.t;
    let n = 0;
    while (n < a.strikes.length - 1 && t > ticks(a.strikes[n]!.to) + 4) n++;
    const s = a.strikes[n]!;
    const [from, to] = [ticks(s.from), ticks(s.to)];
    const before = t <= from;
    const coil = clamp((t - ticks(a.shot ? s.from - 360 : glintAt(a, n))) / 8, 0, 1);
    const k = clamp((t - from) / Math.max(1, to - from), 0, 1);
    const heat = before ? 0.9 + coil * 0.6 : angry ? 1 : 0.6;
    const both = (up: Partial<Pose>, dn: Partial<Pose>): [Partial<Pose>, number] => [{ ...(before ? up : dn), heat }, before ? (n > 0 ? 15 : 9) : 32];
    /** Un puñetazo de lado con la derecha (1) o la izquierda (-1). */
    const swing = (o: 1 | -1): [Partial<Pose>, number] => {
      const hand = before ? { x: -2.5 - coil * 0.3, y: 1.9 + coil * 0.4, z: -0.5 - coil * 0.5 } : { x: lerp(-1.9, 1.5, k), y: lerp(1.3, 0.7, k), z: lerp(2, 2.6, k) };
      const p: Partial<Pose> = { twist: (before ? -0.4 - coil * 0.3 : lerp(-0.2, 0.7, k)) * o, pitch: before ? 0.05 : 0.45, nod: -0.1 };
      if (o > 0) Object.assign(p, { rx: hand.x, ry: hand.y, rz: hand.z });
      else Object.assign(p, { lx: -hand.x, ly: hand.y, lz: hand.z });
      return [{ ...p, heat }, before ? (n > 0 ? 16 : 10) : 32];
    };
    switch (a.id) {
      case 'zarpazo': return swing(1);
      case 'mazas':
        if (n < 2) return swing(n ? -1 : 1);
        return both({ pitch: -0.35 - coil * 0.12, up: 0.2, lx: 0.6, ly: 3.4 + coil * 0.3, lz: 0.2, rx: -0.6, ry: 3.4 + coil * 0.3, rz: 0.2, nod: -0.2 }, { pitch: 0.75, up: -0.25, lx: 0.55, ly: 0.2, lz: 2.6, rx: -0.55, ry: 0.2, rz: 2.6 });
      case 'arrollar':
        return both({ pitch: 0.75 + coil * 0.1, up: -0.35 - coil * 0.15, lx: 1.4, ly: 0.2, lz: 0.4, rx: -1.4, ry: 0.2, rz: 0.4, nod: 0.4, twist: Math.sin(t * 0.5) * 0.05 }, { pitch: 1.05, up: -0.3, lx: 1, ly: 1.1, lz: 1.9, rx: -1, ry: 1.1, rz: 1.9, nod: 0.6, roll: Math.sin(t * 0.9) * 0.12 });
      case 'aplastar':
      case 'temblor':
        return both({ pitch: -0.45 - coil * 0.15, up: 0.45 + coil * 0.15, lx: 1.1, ly: 3.6, lz: 0.1, rx: -1.1, ry: 3.6, rz: 0.1, nod: -0.4 }, { pitch: 0.65, up: -0.5, lx: 1.3, ly: 0.05, lz: 1.7, rx: -1.3, ry: 0.05, rz: 1.7, nod: 0.3, spill: 1 });
      case 'cantos':
        return both({ pitch: -0.15, twist: -0.45 - coil * 0.2, rx: -1.7, ry: 2.9, rz: -0.7, lx: 1.4, ly: 1.2, lz: 1.5 }, { pitch: 0.5, twist: 0.5, rx: 0.2, ry: 1.2, rz: 2.7, lx: 1.7, ly: 0.7, lz: 0 });
      case 'brota':
        // Primero solo tiembla el suelo; luego sale todo de golpe.
        return both({ pitch: 0.6, up: -1.9 + coil * 0.25 + Math.sin(t * 1.3) * 0.04, lx: 1.3, ly: 0.1, lz: 1.2, rx: -1.3, ry: 0.1, rz: 1.2, nod: 0.6, spill: 0.6 }, { pitch: -0.4, up: 0.5 * (1 - k), lx: 1.6, ly: 3.4, lz: 0.6, rx: -1.6, ry: 3.4, rz: 0.6, nod: -0.5, spill: 1.6 });
      default: return swing(1);
    }
  }
}
