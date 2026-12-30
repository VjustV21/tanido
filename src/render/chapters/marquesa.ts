import { Euler, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { clamp, damp, lerp } from '../../core/math';
import { ticks } from '../../core/time';
import { glintAt } from '../../sim/enemies/defs';
import type { Enemy } from '../../sim/enemies/enemy';
import { Batches, type Flash } from '../batch';
import { Clay, ball, cord, type Mass } from '../clay';
import { Geo, cached } from '../geo';
import { dissolveShadow } from '../materials';
import { PAL } from '../palette';
import { wornMaterial } from '../world/material';

type Bit = 'cuerpo' | 'cabeza' | 'muslo' | 'pata' | 'cola' | 'parpado' | 'pupila' | 'corona';
/** Medidas, en metros. */
const UP = 0.66;
const LOW = 0.68;
const NECK = [0, 0.6, 1.3] as const;
const EYE = [0.24, 0.1, 0.49] as const;
const LINK = 0.46;
/** Delantera izquierda y derecha, trasera izquierda y derecha. */
const LEGS = [[0.34, -0.12, 0.86], [-0.34, -0.12, 0.86], [0.38, -0.08, -0.86], [-0.38, -0.08, -0.86]] as const;

/** Todo en radianes o metros. `a` es el muslo (positivo, hacia delante) y `b` lo que dobla la caña. */
interface Pose {
  pitch: number; roll: number; yaw: number; up: number; long: number; flip: number;
  a0: number; b0: number; a1: number; b1: number; a2: number; b2: number; a3: number; b3: number;
  nod: number; look: number; tilt: number; lids: number; pupil: number;
  tail: number; curl: number; wag: number; brush: number;
}
const REST: Pose = {
  pitch: 0, roll: 0, yaw: 0, up: 0, long: 1, flip: 0,
  a0: 0.12, b0: -0.16, a1: 0.12, b1: -0.16, a2: 0.34, b2: -0.6, a3: 0.34, b3: -0.6,
  nod: 0.12, look: 0, tilt: 0, lids: 0.32, pupil: 0.36, tail: 0.7, curl: 0.3, wag: 0, brush: 1,
};
const KEYS = Object.keys(REST) as (keyof Pose)[];
/** Hecha un pan, con las patas debajo. */
const LOAF: Partial<Pose> = { a0: 1.5, b0: -0.1, a1: 1.5, b1: -0.1, a2: 1.42, b2: -2.7, a3: 1.42, b3: -2.7, tail: -0.1, curl: 0.1, wag: 0.5 };
const CROUCH: Partial<Pose> = { a0: 0.95, b0: -0.75, a1: 0.95, b1: -0.75, a2: 1.0, b2: -1.75, a3: 1.0, b3: -1.75 };

function build(): Record<Bit, ReturnType<Geo['build']>> {
  const B = PAL.bronze;
  /** Rayas repujadas, en bronce oscuro. */
  const stripe = (k: number) => (x: number, y: number, z: number) => (Math.sin(z * k + Math.abs(x) * 3) > 0.62 && y > -0.2 ? PAL.bronzeDark : B);
  const mold = (m: Mass, pins: Geo | null = null): ReturnType<Geo['build']> => {
    const clay = new Clay(new Map([['x', new Matrix4()]])).add(m);
    if (pins) clay.pin('x', pins.build(true));
    return clay.build().geometry;
  };
  const fine = { bevel: 0.01, crease: 1.1, wear: 0.2, worn: true };
  const collar = new Geo(fine).torus(0.43, 0.06, 20, PAL.coralDeep, { at: [0, 0.4, 1.14], rot: [-0.95, 0, 0] });
  for (let i = -2; i <= 2; i++) collar.ico(i ? 0.09 : 0.15, 2, PAL.gold, { at: [Math.sin(i * 0.5) * 0.45, 0.12 + Math.abs(i) * 0.06, 1.42 - Math.abs(i) * 0.07] });
  // Remaches y la placa del regalo.
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) collar.ico(0.035, 1, PAL.bronzeDark, { at: [s * 0.5, 0.02, -0.8 + i * 0.3] });
  const face = new Geo(fine);
  for (const s of [-1, 1]) {
    face.ico(0.125, 3, PAL.gold, { at: [s * EYE[0], EYE[1], EYE[2]], scale: [1, 1.05, 0.55], rot: [0, s * 0.4, 0], glow: 0.85 });
    face.torus(0.135, 0.022, 16, PAL.bronzeDark, { at: [s * EYE[0], EYE[1], EYE[2] + 0.005], rot: [0, s * 0.4, 0] });
    face.cone(0.12, 0.26, 4, PAL.coralDeep, { at: [s * 0.39, 0.6, 0.06], scale: [1, 1, 0.3], rot: [-0.08, 0, -s * 0.3] });
    for (const k of [-1, 0, 1]) face.box(0.62, 0.012, 0.012, PAL.gold, { at: [s * 0.44, -0.12 + k * 0.07, 0.56], rot: [0, s * 0.45, s * k * 0.17] });
    // Un lunar de señora.
    if (s > 0) face.ico(0.028, 1, PAL.bronzeDark, { at: [0.25, -0.16, 0.6] });
  }
  face.ico(0.07, 2, PAL.coralDeep, { at: [0, -0.03, 0.68], scale: [1.3, 0.8, 0.8] });
  face.box(0.02, 0.1, 0.02, PAL.bronzeDark, { at: [0, -0.12, 0.665] });
  const claws = new Geo(fine);
  for (const k of [-1, 0, 1]) claws.cone(0.028, 0.13, 6, PAL.wax, { at: [k * 0.085, -LOW + 0.045, 0.27], rot: [1.9, 0, 0] });
  const crown = new Geo(fine).cyl(0.2, 0.18, 0.1, 16, PAL.gold, { at: [0, 0.05, 0] });
  for (let i = 0; i < 7; i++) {
    const t = (i / 7) * Math.PI * 2;
    crown.cone(0.05, 0.2, 4, PAL.gold, { at: [Math.sin(t) * 0.17, 0.18, Math.cos(t) * 0.17] }).ico(0.028, 1, PAL.coral, { at: [Math.sin(t) * 0.17, 0.3, Math.cos(t) * 0.17], glow: 0.9 });
  }
  return {
    cuerpo: mold({ cell: 0.062, blend: 0.16, lumps: [
      cord('x', [[0, 0, -0.86, 0.47], [0, 0.04, -0.2, 0.44], [0, 0, 0.45, 0.48], [0, 0.05, 0.86, 0.46]], stripe(8)),
      cord('x', [[0, 0.1, 0.8, 0.4], [0, 0.42, 1.18, 0.33]], B),
      ...[-1, 1].map((s) => ball('x', [s * 0.3, -0.06, -0.84], [0.27, 0.42, 0.42], B)),
      // Pechera.
      ball('x', [0, -0.08, 0.98], [0.32, 0.4, 0.3], PAL.wax),
    ] }, collar),
    cabeza: mold({ cell: 0.045, blend: 0.1, lumps: [
      ball('x', [0, 0.05, 0.08], [0.57, 0.48, 0.47], (x, y) => (y > 0.22 && Math.sin(x * 20) > 0.5 ? PAL.bronzeDark : B)),
      ...[-1, 1].map((s) => ball('x', [s * 0.14, -0.15, 0.48], [0.2, 0.15, 0.17], PAL.wax)),
      ...[-1, 1].map((s) => ball('x', [s * 0.4, -0.1, 0.2], [0.24, 0.24, 0.24], B)),
      ...[-1, 1].map((s) => cord('x', [[s * 0.31, 0.34, 0, 0.19], [s * 0.39, 0.58, -0.02, 0.11], [s * 0.45, 0.8, -0.03, 0.03]], B, { flat: 0.6, k: 0.08 })),
    ] }, face),
    muslo: mold({ cell: 0.05, blend: 0.08, lumps: [cord('x', [[0, 0.04, 0, 0.24], [0, -UP * 0.6, 0.02, 0.17], [0, -UP, 0, 0.14]], (_x, y) => (Math.sin(y * 16) > 0.7 ? PAL.bronzeDark : B))] }),
    pata: mold({ cell: 0.045, blend: 0.07, lumps: [cord('x', [[0, 0.02, 0, 0.145], [0, -LOW * 0.75, 0, 0.115]], (_x, y) => (y < -0.4 ? PAL.wax : B)), ball('x', [0, -LOW + 0.1, 0.09], [0.18, 0.115, 0.22], PAL.wax)] }, claws),
    cola: mold({ cell: 0.045, blend: 0.05, lumps: [cord('x', [[0, 0, 0, 0.12], [0, LINK, 0, 0.115]], (_x, y) => (Math.sin(y * 14) > 0.35 ? PAL.bronzeDark : B))] }),
    parpado: mold({ cell: 0.03, blend: 0.01, lumps: [ball('x', [0, 0, 0], [0.155, 0.155, 0.1], B)] }, new Geo(fine).box(0.25, 0.03, 0.05, PAL.bronzeDark, { at: [0, -0.09, 0.06] })),
    pupila: new Geo({ bevel: 0, crease: 1.4 }).ico(0.09, 2, PAL.abyss, { scale: [1, 1, 0.25] }).build(true),
    corona: crown.build(true),
  };
}

/** La Marquesa: tres metros de gata de bronce que se mueve como una gata de tres kilos. */
export class MarquesaRig {
  private readonly parts: Batches<Bit>;
  private readonly pose: Pose = { ...REST };
  private gait = 0;
  private spin = 0;
  private still = 0;
  private readonly m = new Matrix4();
  private readonly body = new Matrix4();
  private readonly head = new Matrix4();
  private readonly t = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly v = new Vector3();
  private readonly s = new Vector3();

  constructor(scene: Object3D) {
    this.parts = new Batches(scene, cached('marquesa', build), wornMaterial({ rim: 0.7, veil: true, dissolve: true }), 8, true, dissolveShadow());
  }

  draw(e: Enemy, p: Vector3, yaw: number, dt: number, now: number, flash: Flash, recoil: { along: number; aside: number; force: number }): void {
    const { pose } = this;
    const [to, rate] = this.want(e, dt, now);
    if (recoil.force > 0.05 && to.flip !== 1) {
      to.pitch = (to.pitch ?? 0) + recoil.along * recoil.force * 0.12;
      to.roll = (to.roll ?? 0) - recoil.aside * recoil.force * 0.14;
    }
    for (const k of KEYS) pose[k] = damp(pose[k], to[k] ?? REST[k], k === 'lids' || k === 'pupil' ? 14 : rate, dt);
    const o = pose;
    // Se apoya en la pata que llegue más abajo: nunca flota ni se hunde.
    const reach = LEGS.map(([, y, z], i) => {
      const [a, b] = this.leg(i);
      return y * Math.cos(o.pitch) + z * Math.sin(o.pitch) - UP * Math.cos(a - o.pitch) - LOW * Math.cos(a + b - o.pitch);
    });
    const stand = Math.max(0.5, -Math.min(...reach));
    const high = lerp(stand, 0.52, o.flip) + Math.sin(o.flip * Math.PI) * 0.5 + o.up;
    this.body.compose(this.v.set(p.x, p.y + high, p.z), this.q.setFromEuler(this.e.set(-o.pitch, yaw + o.yaw + this.spin, o.roll + o.flip * Math.PI, 'YXZ')), this.s.set(1, 1, o.long));
    this.parts.push('cuerpo', this.body, flash);

    this.head.copy(this.body).multiply(this.at(NECK[0], NECK[1], NECK[2], -o.nod + o.pitch * 0.7, o.look, o.tilt + o.flip * 0.5));
    this.parts.push('cabeza', this.head, flash);
    this.parts.push('corona', this.m.copy(this.head).multiply(this.at(0.05, 0.5, -0.02, -0.1, 0, -0.16 - o.flip * 0.5)), flash);
    for (const s of [-1, 1]) {
      const [x, y, z] = [s * EYE[0], EYE[1], EYE[2]];
      this.parts.push('pupila', this.m.copy(this.head).multiply(this.at(x + s * 0.026, y, z + 0.062, 0, s * 0.4, 0, clamp(o.pupil, 0.16, 1), 1.12)), flash);
      this.parts.push('parpado', this.m.copy(this.head).multiply(this.at(x, y + (1 - o.lids) * 0.17, z - (1 - o.lids) * 0.05, -(1 - o.lids) * 0.5, s * 0.4, s * 0.25 * (1 - o.lids))), flash);
    }
    LEGS.forEach(([x, y, z], i) => {
      const [a, b] = this.leg(i);
      this.m.copy(this.body).multiply(this.at(x, y, z, -a, 0, 0));
      this.parts.push('muslo', this.m, flash);
      this.m.multiply(this.at(0, -UP, 0, -b, 0, 0));
      this.parts.push('pata', this.m, flash);
    });
    this.m.copy(this.body).multiply(this.at(0, 0.18, -1.18, -Math.PI / 2 + o.tail, 0, o.wag, o.brush, 1));
    this.parts.push('cola', this.m, flash);
    for (let i = 0; i < 5; i++) {
      this.m.multiply(this.at(0, LINK * 0.96, 0, o.curl, 0, o.wag + Math.sin(now * 2.6 - i * 0.7) * 0.07, 0.96, 1));
      this.parts.push('cola', this.m, flash);
    }
  }
  flush(): void {
    this.parts.flush();
  }

  private at(x: number, y: number, z: number, rx: number, ry: number, rz: number, wide = 1, tall = 1): Matrix4 {
    return this.t.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), this.s.set(wide, tall, wide === 1 ? 1 : Math.max(0.9, wide)));
  }
  private leg(i: number): [number, number] {
    const o = this.pose;
    return [[o.a0, o.b0], [o.a1, o.b1], [o.a2, o.b2], [o.a3, o.b3]][i] as [number, number];
  }

  /** Qué quiere hacer con el cuerpo, y a qué velocidad. */
  private want(e: Enemy, dt: number, now: number): [Partial<Pose>, number] {
    const boss = e.sim.region?.boss;
    const stage = boss?.enemy === e ? boss.stage : 'duelo';
    const angry = (boss?.phase ?? 1) >= 2;
    const breathe = Math.sin(now * 1.8) * 0.02;
    this.spin = damp(this.spin, 0, 14, dt);
    if (stage === 'remate' || stage === 'vencido') {
      // Primero no se lo cree; luego se le caen los párpados, y el resto detrás.
      this.still += dt;
      const t = this.still;
      const lean = clamp((t - 0.6) / 1.4, 0, 1);
      const sleep = clamp((t - 3) / 1.6, 0, 1);
      const knead = t < 4 ? Math.sin(now * 5) * 0.14 * lean : 0;
      return [{ ...LOAF, a0: 1.5 + knead, a1: 1.5 - knead, up: breathe * 0.7, nod: lerp(0.35, -0.55, sleep), tilt: lerp(0, 0.5, lean) - sleep * 0.1, look: 0.25 * lean, lids: Math.max(sleep, lean * 0.72), pupil: 0.8, wag: 0.5 - lean * 0.15 }, 4];
    }
    this.still = 0;
    if (stage === 'rendido') return [{ ...LOAF, nod: -0.2, tilt: Math.sin(now * 0.8) * 0.06, lids: 0.55, pupil: 0.85, up: breathe }, 5];
    if (e.state === 'aturdido') {
      // Panza arriba, dándole a un ovillo que ya no está.
      const a = now * 8;
      return [{ flip: 1, a0: 0.6 + Math.sin(a) * 0.6, b0: -1.1 + Math.cos(a) * 0.5, a1: 0.6 - Math.sin(a) * 0.6, b1: -1.1 - Math.cos(a) * 0.5, a2: 0.7 + Math.sin(a * 0.7) * 0.4, b2: -1.3, a3: 0.7 - Math.sin(a * 0.7) * 0.4, b3: -1.3, roll: Math.sin(now * 2.7) * 0.22, nod: 0.5, tilt: Math.sin(now * 3) * 0.3, lids: 0, pupil: 1, tail: 0.2, wag: Math.sin(now * 5) * 0.4 }, 11];
    }
    if (e.state === 'aparecer') return [{ pitch: -0.34, a0: 0.95, b0: 0, a1: 0.95, b1: 0, nod: 0.5, lids: 0.9, tail: 1.4, curl: 0.05 }, 9];
    if (e.state === 'ataque' && e.attack) return this.act(e, now, angry);
    if (e.state === 'retroceso') return [{ pitch: 0.2, nod: -0.3, lids: 0, pupil: 0.2, tail: 1.3, brush: 1.3 }, 16];

    // Andar: cada mano detrás de la contraria, sin prisa.
    const speed = Math.hypot(e.vel.x, e.vel.z);
    this.gait += dt * (2.2 + speed * 1.15) * Math.min(1, speed * 2);
    const w = Math.min(1, speed / 2.6);
    const run = clamp((speed - 3.5) / 3, 0, 1);
    const step = (o: number): [number, number] => {
      const k = this.gait + o;
      return [Math.sin(k) * (0.42 + run * 0.4) * w, -Math.max(0, Math.cos(k)) * (0.75 + run * 0.4) * w];
    };
    const g = [step(0), step(Math.PI + run * -2.6), step(Math.PI * 0.75 + run), step(Math.PI * 1.75 + run * -1.8)];
    return [{
      a0: REST.a0 + g[0]![0], b0: REST.b0 + g[0]![1], a1: REST.a1 + g[1]![0], b1: REST.b1 + g[1]![1], a2: REST.a2 + g[2]![0], b2: REST.b2 + g[2]![1], a3: REST.a3 + g[3]![0], b3: REST.b3 + g[3]![1],
      roll: Math.sin(this.gait) * 0.05 * w, nod: 0.1 + breathe, lids: angry ? 0.08 : 0.34, pupil: angry ? 0.95 : 0.34, tail: angry ? 1.1 : 0.75, wag: Math.sin(now * (angry ? 6 : 2.2)) * 0.22, brush: angry ? 1.35 : 1,
    }, 16];
  }

  private act(e: Enemy, now: number, angry: boolean): [Partial<Pose>, number] {
    const a = e.attack!;
    const t = e.fsm.t;
    let n = 0;
    while (n < a.strikes.length - 1 && t > ticks(a.strikes[n]!.to) + 4) n++;
    const s = a.strikes[n]!;
    const [from, to] = [ticks(s.from), ticks(s.to)];
    const before = t <= from;
    /** Tras el destello se tensa: también se ve venir en la silueta. */
    const coil = clamp((t - ticks(a.shot ? s.from - 360 : glintAt(a, n))) / 8, 0, 1);
    const k = clamp((t - from) / Math.max(1, to - from), 0, 1);
    const rest = clamp((t - to) / 20, 0, 1);
    const mood: Partial<Pose> = { lids: 0.05, pupil: before ? 0.9 : 0.25, wag: Math.sin(now * 9) * 0.25, brush: angry ? 1.35 : 1.1 };
    const fast = before ? 13 : 34;
    /** Un zarpazo con la izquierda (0), la derecha (1) o las dos (2). */
    const swipe = (which: number, low = 0): [Partial<Pose>, number] => {
      const up = { a: 1.75 + coil * 0.55, b: -0.9 - coil * 0.3 };
      const down = { a: lerp(1.75, 0.75, k), b: lerp(-0.2, 0.05, k) };
      const p = before ? up : rest > 0 ? { a: lerp(0.75, 0.2, rest), b: -0.1 } : down;
      const side = which === 2 ? 0 : which === 0 ? 1 : -1;
      const twist = before ? side * (0.3 + coil * 0.3) : -side * lerp(0.1, 0.5, k) * (1 - rest);
      const o: Partial<Pose> = { ...mood, pitch: before ? 0.18 + coil * 0.12 + (which === 2 ? 0.34 : 0) : -0.12 * (1 - rest), yaw: twist, roll: -twist * 0.3, nod: before ? 0.1 : -0.2, tail: 0.9, up: -low };
      if (which !== 1) (o.a0 = p.a, o.b0 = p.b);
      if (which !== 0) (o.a1 = p.a, o.b1 = p.b);
      if (which === 2) (o.a2 = 0.7, o.b2 = -1.2, o.a3 = 0.7, o.b3 = -1.2);
      return [o, before && n > 0 ? 17 : fast];
    };
    switch (a.id) {
      case 'brinco': {
        // Pecho en el suelo, culo en alto y meneo. Quien ha tenido gato sabe lo que viene.
        if (before) return [{ ...CROUCH, ...mood, pitch: -0.2 - coil * 0.06, a2: 0.75, b2: -1.3, a3: 0.75, b3: -1.3, yaw: Math.sin(t * 0.55) * 0.11 * (1 - coil), roll: Math.sin(t * 0.55) * 0.09 * (1 - coil), nod: 0.3, tail: 0.9, pupil: 1 }, 15];
        if (rest === 0) return [{ ...mood, up: Math.sin(k * Math.PI) * 1.7, pitch: lerp(0.5, -0.45, k), a0: 1.5, b0: 0.1, a1: 1.4, b1: 0.1, a2: -0.9, b2: -0.2, a3: -0.8, b3: -0.2, nod: 0.1, long: 1.12, tail: 0.3 }, 40];
        return [{ ...CROUCH, ...mood, pitch: -0.16, lids: 0.3 }, 12];
      }
      case 'coletazo':
        this.spin = before ? -0.5 * coil : t <= to + 6 ? -0.5 + clamp((t - from) / (to - from + 6), 0, 1) * (Math.PI * 2 + 0.5) : 0;
        return [{ ...CROUCH, ...mood, a0: 0.6, a1: 0.6, b0: -0.6, b1: -0.6, tail: before ? 1.2 - coil * 0.9 : -0.12, curl: before ? 0.35 : 0, wag: before ? 0.3 : 0.1, brush: 1.5 }, before ? 12 : 30];
      case 'bola': {
        const heave = before ? Math.sin(t * 0.62) * (1 - coil) : 0;
        return [{ ...mood, pitch: before ? 0.1 - heave * 0.14 : -0.22 * (1 - rest), nod: before ? -0.55 + heave * 0.35 + coil * 0.9 : -0.1, long: before ? 0.9 : 1.05, lids: 0.6, a0: 0.5, a1: 0.5, b0: -0.5, b1: -0.5, tail: 0.6 }, before ? 15 : 34];
      }
      case 'locura': {
        const [o, r] = swipe(n === 3 ? 2 : n % 2, 0);
        if (!before || n === 3) return [o, r];
        const w = t * 0.6;
        return [{ ...o, a2: Math.sin(w) * 0.9, b2: -0.6, a3: Math.sin(w + 0.6) * 0.9, b3: -0.6, up: Math.abs(Math.sin(w)) * 0.22, pupil: 1 }, 20];
      }
      case 'lomo':
        if (before) return [{ ...mood, long: 0.82, up: 0.12 + coil * 0.5, a0: -0.25, b0: 0.1, a1: -0.25, b1: 0.1, a2: 0.35, b2: -0.1, a3: 0.35, b3: -0.1, nod: -0.4, tail: 1.75, curl: 0, brush: 1.9, pupil: 0.2, yaw: 0.3 }, 14];
        return [{ ...CROUCH, ...mood, brush: 1.7, tail: 1.4, curl: 0 }, 36];
      case 'amasar':
        return swipe(n);
      default:
        return swipe(1);
    }
  }
}
