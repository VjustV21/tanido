import { Color, Matrix4, Quaternion, Vector3, type BufferGeometry, type Object3D } from 'three';
import { clamp, damp, lerp } from '../../core/math';
import { ticks } from '../../core/time';
import { glintAt } from '../../sim/enemies/defs';
import type { Enemy } from '../../sim/enemies/enemy';
import { boneMatrix, solveTwoBone } from '../anim/ik';
import { Batches, type Flash } from '../batch';
import { ARMS, BLADE, LIMBS, TALL, oniBody } from '../characters/ina/oni';
import { PENULTIMA } from '../characters/ina/parts';
import { Geo, cached } from '../geo';
import { wornMaterial } from '../world/material';

type P3 = readonly [x: number, y: number, z: number];
/** Una mano y hacia dónde apunta lo que lleva. Escrito para la derecha; la izquierda, en espejo. */
type Key = readonly [at: P3, dir: P3];
/** Los cuatro brazos: arriba derecha e izquierda, abajo derecha e izquierda. */
interface Pose { ur: Key; ul: Key; lr: Key; ll: Key; lean: number; twist: number; up: number; look: number }
const VIOLET = new Color('#a88cff');
const SIZE = 1.08;
const TRAIL = 9;

const HELD: Key = [[-1.02, 2.62, 0.5], [-0.34, 0.86, 0.34]];
/** En la primera fase, los de abajo van cruzados al pecho: no los usa. */
const FOLDED: Key = [[0.2, 2.28, 0.46], [0.5, 0.84, 0.16]];
const READY: Key = [[-0.94, 1.96, 0.5], [-0.16, 0.05, 0.98]];
const WIDE: Key = [[-1.24, 1.9, 0.1], [-0.8, -0.1, 0.5]];
const cut = { wind: [[-1.34, 2.95, -0.4], [-0.5, 0.62, -0.62]], coil: [[-1.3, 3.1, -0.66], [-0.45, 0.45, -0.8]], hit: [[-0.35, 2.2, 1.12], [0.05, -0.2, 0.98]], end: [[0.66, 1.9, 0.82], [0.92, -0.26, 0.3]] } satisfies Record<string, Key>;
const low = { wind: [[-1.3, 1.9, -0.3], [-0.9, 0.1, -0.4]], coil: [[-1.26, 1.86, -0.52], [-0.84, 0, -0.56]], hit: [[-0.3, 1.9, 1.06], [0.1, 0.05, 1]], end: [[0.5, 2.05, 0.85], [0.88, 0.2, 0.42]] } satisfies Record<string, Key>;
const over = { wind: [[-0.62, 3.6, 0.1], [-0.16, 0.86, -0.46]], coil: [[-0.56, 3.72, -0.16], [-0.12, 0.5, -0.86]], hit: [[-0.42, 1.95, 1.24], [0.05, -0.4, 0.92]], end: [[-0.36, 1.6, 1.12], [0.1, -0.66, 0.74]] } satisfies Record<string, Key>;
const hip = { wind: [[0.42, 1.78, 0.34], [-0.4, 0.1, -0.9]], coil: [[0.5, 1.7, 0.2], [-0.34, 0.06, -0.94]], hit: [[-0.3, 2.2, 1.3], [-0.2, 0, 0.98]], end: [[-1.2, 2.3, 0.6], [-0.95, 0.14, 0.2]] } satisfies Record<string, Key>;

function build(): { estela: BufferGeometry; fogonazo: BufferGeometry } {
  return {
    estela: new Geo().box(0.05, 0.05, 1, VIOLET, { glow: 1.5 }).build(true),
    fogonazo: new Geo().ico(0.22, 1, VIOLET, { scale: [0.7, 0.7, 1.8], glow: 3 }).build(true),
  };
}

/** El Oni de Ina, de frente. El mismo cuerpo que ella llama con el Frenetismo; aquí nadie lo manda. */
export class OniRig {
  private readonly it: ReturnType<typeof oniBody>;
  private readonly parts: Batches<'estela' | 'fogonazo'>;
  private readonly arms = LIMBS.map(() => ({ at: new Vector3(0, 2, 0), dir: new Vector3(0, 1, 0) }));
  private readonly tips = [0, 1].map(() => Array.from({ length: TRAIL }, () => new Vector3()));
  private lean = 0;
  private twist = 0;
  private up = -1.4;
  private look = 0;
  private hot = 0;
  private shown = 0;
  private readonly root = new Matrix4();
  private readonly chest = new Matrix4();
  private readonly m = new Matrix4();
  private readonly w = new Matrix4();
  private readonly q = new Quaternion();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly c = new Vector3();
  private readonly d = new Vector3();
  private readonly pole = new Vector3();
  private readonly fore = new Vector3(0, 0, 1);

  constructor(scene: Object3D) {
    this.it = oniBody(scene);
    this.parts = new Batches(scene, cached('oni-jefe', build), wornMaterial({ rim: 0.4 }), 40);
  }
  flush(): void {
    this.it.show(this.shown > 0);
    this.shown = Math.max(0, this.shown - 1);
    this.it.body.flush({ r: 0, g: 0, b: 0, boost: 0 });
    this.parts.flush();
  }

  draw(e: Enemy, p: Vector3, yaw: number, dt: number, now: number, flash: Flash, recoil: { along: number; aside: number; force: number }): void {
    this.shown = 2;
    const { it } = this;
    const boss = e.sim.region?.boss;
    const stage = boss?.enemy === e ? boss.stage : 'duelo';
    const gone = !e.alive && stage !== 'vencido';
    it.k.value = damp(it.k.value, gone ? 0 : 1, e.state === 'aparecer' ? 2.4 : 5, dt);
    it.t.value = now;
    it.hit.value = Math.min(0.5, (flash.r + flash.g + flash.b) * 0.4);
    const four = (boss?.phase ?? 1) >= 2;
    const [pose, rate] = this.want(e, stage, four, now);
    for (const [i, k] of (['ur', 'ul', 'lr', 'll'] as const).entries()) {
      const s = i % 2 ? -1 : 1;
      const [at, dir] = pose[k];
      const arm = this.arms[i]!;
      const f = 1 - Math.exp(-rate * dt);
      arm.at.lerp(this.a.set(s * at[0], at[1], at[2]), f);
      arm.dir.lerp(this.a.set(s * dir[0], dir[1], dir[2]).normalize(), f).normalize();
    }
    const kick = recoil.force > 0.05 ? recoil.along * recoil.force * 0.14 : 0;
    this.lean = damp(this.lean, pose.lean - kick, rate, dt);
    this.twist = damp(this.twist, pose.twist + recoil.aside * recoil.force * 0.2, rate, dt);
    this.up = damp(this.up, pose.up, Math.min(rate, 12), dt);
    this.look = damp(this.look, pose.look, 8, dt);
    const speed = Math.hypot(e.vel.x, e.vel.z);
    this.root.makeRotationY(yaw).scale(this.a.setScalar(SIZE)).setPosition(p.x, p.y + this.up - 0.3 + Math.sin(now * 1.7) * 0.05, p.z);
    this.bones(now, Math.min(0.24, speed * 0.03));
    this.trails(e, flash, dt);
  }

  private bones(T: number, drift: number): void {
    const { body } = this.it;
    const put = (n: string, m: Matrix4): void => void body.place(n, this.w.multiplyMatrices(this.root, m));
    const breath = Math.sin(T * 2.1) * 0.014;
    put('tail', this.m.makeRotationX(drift * 2).multiply(this.w.makeRotationZ(Math.sin(T * 1.7) * 0.08)).setPosition(0, TALL.tail, -drift * 0.4));
    put('waist', this.m.makeRotationY(this.twist * 0.5).multiply(this.w.makeRotationX(this.lean * 0.4)).setPosition(0, TALL.waist, 0));
    this.chest.makeRotationY(this.twist).multiply(this.m.makeRotationX(this.lean + drift)).setPosition(0, TALL.chest + breath, this.lean * 0.45);
    put('chest', this.chest);
    this.a.set(0, TALL.head - TALL.chest, 0.12).applyMatrix4(this.chest);
    put('head', this.m.makeRotationY(this.twist * 0.35).multiply(this.w.makeRotationX(this.look + this.lean * 0.3)).setPosition(this.a));
    LIMBS.forEach(([n, s, [x, y, z]], i) => {
      const arm = this.arms[i]!;
      const high = i < 2;
      const from = this.a.set(s * x, y, z).applyMatrix4(this.chest);
      const hand = this.b.copy(arm.at);
      const pole = this.pole.set(s * 0.75, high ? -0.55 : -0.7, -0.6).normalize();
      solveTwoBone(from, hand, ARMS.upper, ARMS.fore, pole, this.c);
      const front = this.d.copy(pole).negate();
      put(`arm${n}`, boneMatrix(from, this.c, front, this.m));
      put(`fore${n}`, boneMatrix(this.c, hand, front, this.m));
      const side = high ? front.set(-s * 0.5, -0.8, 0.5) : front.set(0, 1, 0);
      put(`hand${n}`, boneMatrix(hand, this.c.copy(hand).sub(arm.dir), side, this.m));
    });
  }
  /** Las dos hojas dejan su línea mientras cortan. */
  private trails(e: Enemy, flash: Flash, dt: number): void {
    const a = e.state === 'ataque' ? e.attack : null;
    const cutting = !!a && !a.shot && a.strikes.some((s) => e.fsm.t >= ticks(s.from) - 3 && e.fsm.t <= ticks(s.to) + 5);
    this.hot = damp(this.hot, cutting ? 1 : 0, cutting ? 40 : 9, dt);
    for (const i of [0, 1]) {
      const l = this.tips[i]!;
      const arm = this.arms[i]!;
      const tip = this.a.copy(arm.at).addScaledVector(arm.dir, PENULTIMA.tip * BLADE * 0.95).applyMatrix4(this.root);
      if (l[0]!.distanceToSquared(tip) > 30) for (const v of l) v.copy(tip);
      if (dt > 0) {
        for (let k = TRAIL - 1; k > 0; k--) l[k]!.copy(l[k - 1]!);
        l[0]!.copy(tip);
      }
      if (this.hot < 0.06) continue;
      for (let k = 0; k < TRAIL - 1; k++) {
        const len = this.c.copy(l[k + 1]!).sub(l[k]!).length();
        if (len < 0.02) continue;
        this.q.setFromUnitVectors(this.fore, this.c.normalize());
        const thick = (1 - k / TRAIL) * this.hot * 2.4;
        this.parts.push('estela', this.m.compose(this.d.copy(l[k]!).add(l[k + 1]!).multiplyScalar(0.5), this.q, this.b.set(thick, thick, len)), flash);
      }
    }
    if (a?.shot) for (const s of a.strikes) {
      const t = e.fsm.t - ticks(s.from);
      if (t < 0 || t > 5) continue;
      for (const i of [2, 3]) {
        const arm = this.arms[i]!;
        this.b.copy(arm.at).addScaledVector(arm.dir, 0.62).applyMatrix4(this.root);
        this.parts.push('fogonazo', this.m.compose(this.b, this.q.setFromUnitVectors(this.fore, this.c.copy(arm.dir).transformDirection(this.root)), this.d.setScalar(1.3 - t * 0.18)), flash);
      }
    }
  }

  private want(e: Enemy, stage: string, four: boolean, now: number): [Pose, number] {
    const w = Math.sin(now * 1.6) * 0.04;
    const rest: Pose = { ur: HELD, ul: HELD, lr: four ? READY : FOLDED, ll: four ? READY : FOLDED, lean: 0.06 + w * 0.4, twist: w, up: 0, look: 0.12 };
    const both = (k: Key): Pick<Pose, 'ur' | 'ul'> => ({ ur: k, ul: k });
    const down: Key = [[-0.72, 1.86, 0.62], [0.05, -0.98, 0.16]];
    if (stage === 'rendido') return [{ ...rest, ...both(down), lr: [[-0.66, 1.5, 0.4], [-0.2, -0.8, 0.5]], ll: [[-0.66, 1.5, 0.4], [-0.2, -0.8, 0.5]], lean: 0.5 + w, up: -0.72, look: 0.34 }, 4];
    if (stage === 'remate') {
      // Se yergue, los dos frente a frente, y las cuatro armas bajan despacio a la vez que la de ella.
      const k = clamp((e.sim.player.attack?.id === 'kpacto' ? e.sim.player.fsm.t : 999) / ticks(5200), 0, 1);
      const m = k * k * (3 - 2 * k);
      const mix = (a: Key, b: Key): Key => [[lerp(a[0][0], b[0][0], m), lerp(a[0][1], b[0][1], m), lerp(a[0][2], b[0][2], m)], [lerp(a[1][0], b[1][0], m), lerp(a[1][1], b[1][1], m), lerp(a[1][2], b[1][2], m)]];
      const out: Key = [[-0.5, 2.5, 0.9], [0.55, 0.62, 0.3]];
      const home: Key = [[-0.6, 1.72, 0.3], [-0.12, -0.66, -0.72]];
      return [{ ...rest, ur: mix(out, home), ul: mix(out, home), lr: mix(READY, [[-0.6, 1.62, 0.2], [-0.1, -0.95, 0.1]]), ll: mix(READY, [[-0.6, 1.62, 0.2], [-0.1, -0.95, 0.1]]), lean: 0.02, up: -0.1, look: 0.1 }, 5];
    }
    if (stage === 'vencido') return [{ ...rest, ...both([[0.24, 2.44, 0.44], [0.4, -0.7, -0.4]]), lr: FOLDED, ll: FOLDED, lean: 0, up: -0.3 + w, look: 0.06 }, 3];
    if (e.state === 'aturdido') return [{ ...rest, ...both([[-1.16, 1.7, 0.2], [-0.4, -0.7, 0.5]]), lr: [[-0.8, 1.5, 0.3], [-0.2, -0.9, 0.2]], ll: [[-0.8, 1.5, 0.3], [-0.2, -0.9, 0.2]], lean: 0.36 + Math.sin(now * 5) * 0.05, twist: Math.sin(now * 2.6) * 0.16, up: -0.4, look: 0.4 }, 9];
    if (e.state === 'aparecer' || e.state === 'rito') return [{ ...rest, ...both([[-1.2, 3.4, 0.2], [-0.5, 0.8, 0.1]]), lr: e.state === 'rito' ? WIDE : FOLDED, ll: e.state === 'rito' ? WIDE : FOLDED, lean: -0.16, up: 0.35, look: -0.24 }, 4.5];
    if (e.state === 'ataque' && e.attack) return this.act(e, rest);
    return [rest, 9];
  }

  private act(e: Enemy, rest: Pose): [Pose, number] {
    const a = e.attack!;
    const t = e.fsm.t;
    let n = 0;
    while (n < a.strikes.length - 1 && t > ticks(a.strikes[n]!.to) + 4) n++;
    const s = a.strikes[n]!;
    const [from, to] = [ticks(s.from), ticks(s.to)];
    const before = t <= from;
    const coil = clamp((t - ticks(a.shot ? s.from - 360 : glintAt(a, n))) / 8, 0, 1);
    const k = clamp((t - from) / Math.max(1, to - from), 0, 1);
    const mix = (x: Key, y: Key, m: number): Key => [[lerp(x[0][0], y[0][0], m), lerp(x[0][1], y[0][1], m), lerp(x[0][2], y[0][2], m)], [lerp(x[1][0], y[1][0], m), lerp(x[1][1], y[1][1], m), lerp(x[1][2], y[1][2], m)]];
    const at = (o: { wind: Key; coil: Key; hit: Key; end: Key }): Key => (before ? mix(o.wind, o.coil, coil) : mix(o.hit, o.end, k));
    const rate = before ? (n ? 16 : 9) : t > to ? 7 : 36;
    /** Tajo con un solo brazo; los otros esperan su turno. */
    const one = (i: 'ur' | 'ul' | 'lr' | 'll'): [Pose, number] => {
      const side = i[1] === 'r' ? 1 : -1;
      return [{ ...rest, [i]: at(i[0] === 'u' ? cut : low), twist: side * (before ? -0.3 - coil * 0.18 : lerp(0, 0.5, k)), lean: before ? -0.02 : 0.28 }, rate];
    };
    const slam = (all: boolean): [Pose, number] => [{ ...rest, ur: at(over), ul: at(over), ...(all ? { lr: WIDE, ll: WIDE } : {}), lean: before ? -0.2 - coil * 0.08 : 0.46, twist: 0, up: before ? 0.16 : -0.42, look: before ? -0.1 : 0.2 }, rate];
    switch (a.id) {
      case 'tres': return n === 2 ? slam(false) : one(n ? 'ul' : 'ur');
      case 'cinco': return n === 4 ? slam(true) : one((['ur', 'ul', 'lr', 'll'] as const)[n]!);
      case 'doslineas':
        if (n === 1) return [{ ...rest, ur: at(cut), ul: at(cut), lr: at(low), ll: at(low), lean: before ? -0.14 : 0.34 }, rate];
        return [{ ...rest, ur: at(hip), ul: at(hip), lean: before ? 0.24 + coil * 0.1 : 0.34, up: before ? -0.3 : -0.2 }, rate];
      case 'linea': return [{ ...rest, ur: at(hip), ul: before ? [[-0.42, 1.8, 0.3], [0.2, -0.5, -0.8]] : [[-1.1, 1.9, -0.2], [-0.5, -0.3, -0.7]], lean: before ? 0.24 + coil * 0.12 : 0.36, twist: before ? 0.4 : -0.3, up: before ? -0.3 : -0.2 }, rate];
      case 'silencio': {
        // Quieto del todo, encogido sobre la vaina. Es el mismo gesto que el de Ina.
        const still = before ? Math.min(1, t / 40) : 0;
        return [{ ...rest, ur: at(hip), ul: at(hip), lean: before ? 0.3 * still + coil * 0.12 : 0.3, twist: before ? 0.5 + coil * 0.1 : -0.5, up: before ? -0.46 : -0.24, look: 0 }, before ? 5 : 40];
      }
      case 'tiro': case 'abanico': {
        const kick = before ? 0 : 1 - k * 0.4;
        const aim: Key = [[-0.62, 2.1 + kick * 0.24, 1.06 - kick * 0.26], [0.06, 0.02 + kick * 0.6, 1]];
        const right = a.id === 'tiro' && n === 0;
        return [{ ...rest, ...{ ur: [[-1.3, 2.4, -0.1], [-0.7, 0.5, -0.3]] as Key, ul: [[-1.3, 2.4, -0.1], [-0.7, 0.5, -0.3]] as Key }, lr: a.id === 'abanico' || right ? aim : READY, ll: a.id === 'abanico' || !right ? aim : READY, lean: before ? 0.04 : -0.1, twist: a.id === 'tiro' ? (right ? 0.16 : -0.16) : 0 }, before ? 11 : 34];
      }
      case 'caida': case 'tormenta': return slam(a.id === 'tormenta');
      default: return one('ur');
    }
  }
}
