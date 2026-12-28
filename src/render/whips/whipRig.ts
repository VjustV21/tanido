import { Euler, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { clamp, lerp, wrapAngle } from '../../core/math';
import { ticks } from '../../core/time';
import { reachOf, type WeaponId } from '../../sim/combat/types';
import type { Enemy } from '../../sim/enemies/enemy';
import type { Player } from '../../sim/player/player';
import { boneMatrix } from '../anim/ik';
import { Batches, type Flash } from '../batch';
import { Geo, WROUGHT } from '../geo';
import { wornMaterial } from '../world/material';
import { PAL } from '../palette';
import { AIM, WHIP_FEEL, aimAt, contactTick, phaseOf } from './clips';
import { Lash } from './lash';
import { LashTrail } from './lashTrail';
import { RopeMesh, TURNS, coilPoint } from './ropeMesh';

const RAD = Math.PI / 180;
/** Pasos de física por segundo: a 60 la punta de un latigazo saltaría metros entre cuadros. */
const RATE = 240;
/** Cabo que cuelga del rollo en reposo. */
export const REST = 0.3;
/** Cuerda que cabe en el rollo: con esto suelto, el enganche se queda vacío. */
const FULL = 7.4;
/** Segundos con la cuerda en la mano sin usarla antes de recogerla, y lo que tarda en volver. */
const HOLD = 0.1;
const STOW = 0.3;
/** Lo que cuelga de cada mano en la pantalla de Equipo. */
const SHOWN = 1.62;
const HOOK_TICKS = 9;
/** Enganche en la cadera: lado (x), alto y delante, en metros. */
const HOOK_AT = [0.225, 0.045, 0.015] as const;
const WRAP_TURNS = 1.7;

const smooth = (x: number): number => {
  const k = clamp(x, 0, 1);
  return k * k * (3 - 2 * k);
};

export interface WhipFrame {
  p: Player;
  /** Instante del ataque o del estado, en ticks con decimales. */
  t: number;
  /** Segundos de juego desde el cuadro anterior. */
  dt: number;
  root: Vector3;
  yaw: number;
  /** Cadera en el mundo. */
  hip: Matrix4;
  /** Rumbo de la cadera, con el giro del ataque. */
  hipYaw: number;
  /** Apertura del faldón de cada lado: el rollo descansa encima. */
  coat: readonly [number, number];
  /** Arma que se ve en las manos. */
  weapon: WeaponId;
  heat: number;
  enemies: readonly Enemy[];
  drawn: ReadonlyMap<number, Vector3>;
}

/** Lo que una cuerda tiene agarrado. */
interface Wrap {
  /** 0 suelta, 1 con todas las vueltas dadas. */
  k: number;
  at: Vector3;
  r: number;
  on: boolean;
}

/** Una cuerda: rollo en la cadera, tramo hasta la mano y látigo. */
class Side {
  readonly lash = new Lash();
  readonly root = new Vector3();
  readonly from = new Vector3();
  readonly exit = new Vector3();
  readonly hook = new Vector3();
  readonly lastHook = new Vector3();
  readonly vel = new Vector3();
  readonly m = new Matrix4();
  readonly wrap: Wrap = { k: 0, at: new Vector3(), r: 0.4, on: false };
  /** 0 = colgada del enganche, 1 = en la mano. */
  grab = 0;
  /** Segundos en la mano sin nada que hacer. */
  idle = 0;
  wanted = false;
  /** 0..1 de la recogida; -1 si no se está recogiendo. */
  stow = -1;
  length = REST;
  /** Longitud al empezar el gesto actual. */
  base = REST;
  serial = -1;
  pitch = 0;
  pitchV = 0;
  roll = 0;
  rollV = 0;
}

/**
 * Las Cuerdas en pantalla. Solo dibuja: el alcance, los tiempos y a quién se golpea los decide la
 * simulación, y aquí la cuerda se lleva hasta ese sitio en ese tick.
 */
export class WhipRig {
  readonly sides = [new Side(), new Side()] as const;
  readonly trails: readonly [LashTrail, LashTrail];
  private readonly mesh: RopeMesh;
  private readonly parts: Batches<'weight' | 'hook' | 'grip'>;
  private readonly flash: Flash = { r: 0, g: 0, b: 0, boost: 0 };
  private readonly v = Array.from({ length: 10 }, () => new Vector3());
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly q2 = new Quaternion();
  private readonly e = new Euler();
  private readonly front = new Vector3(0, 0.3, 1);
  private lastT = 0;
  private lastYaw = 0;
  private lastSerial = -1;
  private ready = false;
  /** Las manos están en otra cosa: las cuerdas vuelven solas. */
  private busy = false;
  /** Presentación: quieta, las lleva en la mano, y tarda estos segundos en sacarlas. 0 en combate. */
  show = 0;
  /** Avisa de la recogida para que suene. */
  onStow: (() => void) | null = null;
  /** Las cuerdas dan contra el suelo: puntos donde levantar polvo. */
  onSlam: ((at: Vector3, yaw: number) => void) | null = null;

  constructor(scene: Object3D) {
    this.mesh = new RopeMesh(scene);
    this.trails = [new LashTrail(scene), new LashTrail(scene)];
    this.parts = new Batches(
      scene,
      {
        // Plomada de bronce con una muesca encendida: marca dónde está la punta.
        weight: new Geo(WROUGHT)
          .shell([[0.008, 0.02], [0.03, 0.005], [0.036, -0.03], [0.05, -0.075], [0.03, -0.125], [0.004, -0.165]], 10, PAL.bronze, { dent: 0.05 }, { vary: 0.14 })
          .torus(0.049, 0.006, 8, PAL.patina, { at: [0, -0.078, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 })
          .torus(0.014, 0.005, 7, PAL.bronzeDark, { at: [0, 0.024, 0], vary: 0.2 })
          .torus(0.04, 0.009, 7, PAL.coral, { at: [0, -0.045, 0], rot: [Math.PI / 2, 0, 0], glow: 1.8 })
          .build(true),
        hook: new Geo(WROUGHT)
          .box(0.03, 0.1, 0.09, PAL.bronzeDark, { at: [-0.03, 0.045, 0], vary: 0.2 })
          .torus(0.035, 0.012, 8, PAL.bronze, { at: [0.012, 0, 0], rot: [0, Math.PI / 2, 0], vary: 0.2 })
          .cyl(0.013, 0.013, 0.07, 5, PAL.bronze, { at: [-0.004, 0.045, 0], rot: [0, 0, 0.35] })
          .ico(0.018, 1, PAL.bronze, { at: [0.03, 0.036, 0] })
          .build(true),
        // Las dos vueltas que da al puño.
        grip: new Geo(WROUGHT)
          .torus(0.062, 0.021, 9, PAL.straw, { at: [0, 0.018, 0], rot: [Math.PI / 2 + 0.2, 0, 0], vary: 0.18, glow: 0.16 })
          .torus(0.064, 0.021, 9, PAL.straw, { at: [0, -0.02, 0], rot: [Math.PI / 2 - 0.16, 0, 0], vary: 0.18, glow: 0.16 })
          .build(true),
      },
      // En los giros altos la pesa pasa rozando la cámara: ahí se desvanece.
      wornMaterial({ rim: 0.8, near: [1.4, 4] }),
      6,
    );
  }

  /** 0..1: cuánto debe estar esa mano en el enganche, al sacarla o al guardarla. */
  reachBack(side: 0 | 1): number {
    const s = this.sides[side];
    if (s.stow >= 0) return this.busy ? 0 : smooth((s.stow - 0.3) / 0.45) * s.grab;
    return s.wanted ? 1 - smooth(s.grab) : 0;
  }
  /** Tirón en curso: la cuerda tiene presa y la trae. */
  get hauling(): number {
    return Math.max(...this.sides.map((s) => (s.wrap.on ? Math.max(0.06, s.wrap.k) : 0)));
  }

  /** Rollos: péndulos que cuelgan a plomo y se apartan del faldón. */
  hang(f: WhipFrame): void {
    const h = Math.min(f.dt, 0.033);
    const sin = Math.sin(f.hipYaw);
    const cos = Math.cos(f.hipYaw);
    this.sides.forEach((s, i) => {
      const out = i === 0 ? -1 : 1;
      s.hook.set(HOOK_AT[0] * out, HOOK_AT[1], HOOK_AT[2]).applyMatrix4(f.hip);
      if (!this.ready || s.hook.distanceTo(s.lastHook) > 3) {
        s.lastHook.copy(s.hook);
        s.vel.set(0, 0, 0);
      }
      if (h > 0) {
        const v = this.v[0]!.subVectors(s.hook, s.lastHook).divideScalar(f.dt);
        const a = this.v[1]!.subVectors(v, s.vel).divideScalar(f.dt).clampLength(0, 70);
        s.vel.copy(v);
        s.lastHook.copy(s.hook);
        const ahead = a.x * sin + a.z * cos;
        const aside = (a.x * cos - a.z * sin) * out;
        const wind = v.x * sin + v.z * cos;
        const load = 0.35 + (s.grab > 0.5 ? 0.3 : 0);
        s.pitchV += ((wind * 0.05 - s.pitch) * 60 + ahead * 1.8 * (1 - load * 0.5) - s.pitchV * 5.2) * h;
        s.pitch = clamp(s.pitch + s.pitchV * h, -1, 1);
        const rest = Math.max(0.05, f.coat[i]! * 0.85) + Math.max(0, -a.y) * 0.003;
        s.rollV += ((rest - s.roll) * 90 - aside * 1.3 - s.rollV * 6.8) * h;
        s.roll += s.rollV * h;
        // Hacia dentro está la pierna: ahí no se entra.
        const least = Math.max(0.02, f.coat[i]! * 0.7);
        if (s.roll < least) {
          s.roll = least;
          s.rollV = Math.max(0, s.rollV);
        }
        if (s.roll > 1.15) {
          s.roll = 1.15;
          s.rollV = Math.min(0, s.rollV);
        }
      }
      // +X del rollo mira siempre hacia fuera.
      this.q.setFromEuler(this.e.set(0, f.hipYaw, 0, 'YXZ'));
      this.q.multiply(this.q2.setFromEuler(this.e.set(s.pitch, 0, s.roll * out, 'ZXY')));
      s.m.compose(s.hook, this.q, this.v[2]!.set(out, 1, 1));
      coilPoint(0, Math.min(1, this.turns(s) * 2), s.exit).applyMatrix4(s.m);
    });
  }

  private turns(s: Side): number {
    return TURNS * (1 - clamp((s.length - REST) / (FULL - REST), 0, 1));
  }

  update(f: WhipFrame, hands: readonly [Vector3, Vector3]): void {
    const { p } = f;
    const def = p.attack?.weapon === 'cuerdas' ? p.attack : null;
    const fresh = def !== null && p.attackSerial !== this.lastSerial;
    if (fresh) this.lastT = 0;
    this.lastSerial = p.attackSerial;
    // En un ataque el tiempo lo marca el propio ataque: el parón del impacto congela la cuerda entera.
    const step = def ? clamp(f.t - this.lastT, 0, 6) / 60 : p.freeze > 0 ? 0 : f.dt;
    const t0 = def ? this.lastT : f.t;
    this.lastT = f.t;
    this.catchPrey(f);

    this.sides.forEach((s, i) => {
      this.drive(f, s, i as 0 | 1, hands, step);
      const { lash } = s;
      s.root.lerpVectors(s.exit, hands[i]!, smooth(s.grab));
      if (!this.ready || s.root.distanceTo(s.from) > 4) {
        s.from.copy(s.root);
        lash.reset(s.root);
      }
      lash.setLength(s.length, s.from);
      // Lo que agarra da las vueltas aunque el golpe esté congelado: es cuando mejor se ve morder.
      const time = s.wrap.k > 0 && s.wrap.on ? Math.max(step, f.dt) : step;
      const n = Math.min(24, Math.ceil(time * RATE - 1e-6));
      const floor = p.grounded ? f.root.y + 0.03 : f.root.y > 0.1 ? this.ground(f) : -99;
      const trail = this.trails[i]!;
      const hand = this.v[3]!;
      for (let j = 1; j <= n; j++) {
        const k = j / n;
        hand.lerpVectors(s.from, s.root, k);
        const t = t0 + (f.t - t0) * k;
        const yaw = this.lastYaw + wrapAngle(f.yaw - this.lastYaw) * k;
        const stiff = this.steer(f, s, i as 0 | 1, hand, t, yaw, floor, hands);
        const free = !stiff || (def && t > contactTick(def) + 2);
        lash.step(time / n, hand, stiff, floor, free && s.length > 0.5 ? this.v[4]!.set(f.root.x, f.root.y, f.root.z) : null, s.length < 0.5 ? 2.6 : 1.1);
        const fast = clamp((lash.tipSpeed - 20) / 55, 0, 1);
        trail.add(lash, def ? fast : fast * 0.35);
      }
      s.from.copy(s.root);
      trail.flush();
    });
    if (def?.id === 'c4' && p.grounded && t0 < contactTick(def) - 0.01 && f.t >= contactTick(def) - 0.01) {
      for (const s of this.sides) for (const u of [0.45, 0.7, 0.95]) this.onSlam?.(s.lash.p[Math.floor(s.lash.m * u)]!, f.yaw);
    }
    this.lastYaw = f.yaw;
    this.ready = true;
    this.draw(f, hands);
  }

  private ground(f: WhipFrame): number {
    // En el aire solo importa el suelo cercano; las repisas las tapa la propia altura.
    return Math.min(0.03, f.root.y - 0.5);
  }

  /** A quién llevan atado. Con dos cuerdas y una presa, la abrazan una por cada lado. */
  private catchPrey(f: WhipFrame): void {
    const { p } = f;
    const [right, left] = this.sides;
    for (const s of this.sides) s.wrap.on = false;
    if (p.hook) {
      const at = p.hook.mode === 'ir' ? p.hookPoint() : null;
      if (!at) return;
      const e = p.hook.enemy;
      const d = e ? f.drawn.get(e.id) : undefined;
      right.wrap.at.set(d?.x ?? at.x, d ? d.y + e!.height * 0.55 : at.y - 0.42, d?.z ?? at.z);
      right.wrap.r = e ? e.radius * 0.72 : 0.12;
      right.wrap.on = true;
      return;
    }
    const aim = p.attack?.weapon === 'cuerdas' ? AIM[p.attack.id]! : null;
    const useR = aim ? aim[0].used : true;
    const useL = aim ? aim[1].used : false;
    const best: [number, number] = [-1, -1];
    const grab = (s: Side, i: 0 | 1, e: Enemy, d: Vector3, far: number): void => {
      if (far < best[i]) return;
      best[i] = far;
      s.wrap.on = true;
      s.wrap.at.set(d.x, d.y + e.height * 0.55, d.z);
      s.wrap.r = e.radius * 0.72;
    };
    const sin = Math.sin(f.yaw);
    const cos = Math.cos(f.yaw);
    let any: { e: Enemy; d: Vector3 } | null = null;
    for (const e of f.enemies) {
      if (e.state !== 'arrastrado') continue;
      const d = f.drawn.get(e.id);
      if (!d) continue;
      any = { e, d };
      const x = d.x - f.root.x;
      const z = d.z - f.root.z;
      const far = Math.hypot(x, z);
      // La cuerda atraviesa la fila y se enrolla en el último.
      if (useR && useL) {
        if (x * cos - z * sin > 0) grab(left, 1, e, d, far);
        else grab(right, 0, e, d, far);
      } else if (useL) grab(left, 1, e, d, far);
      else grab(right, 0, e, d, far);
    }
    if (any && useR && useL) {
      if (!right.wrap.on) grab(right, 0, any.e, any.d, 0);
      if (!left.wrap.on) grab(left, 1, any.e, any.d, 0);
    }
  }

  /** Decide qué hace cada cuerda ahora: en la mano, lanzada, sujetando o de vuelta al rollo. */
  private drive(f: WhipFrame, s: Side, i: 0 | 1, hands: readonly [Vector3, Vector3], step: number): void {
    const { p, dt } = f;
    const def = p.attack?.weapon === 'cuerdas' ? p.attack : null;
    const track = def ? AIM[def.id]![i] : null;
    const { wrap } = s;
    wrap.k = clamp(wrap.k + (wrap.on ? dt / 0.12 : -dt / 0.05), 0, 1);

    const hook = p.hook !== null && i === 0;
    const parry = p.state === 'parada' && f.weapon === 'cuerdas' && i === 0;
    const shown = this.show > 0 && !def && f.weapon === 'cuerdas' && p.state === 'suelo';
    const wanted = (track?.used ?? false) || hook || parry || wrap.on || shown;
    s.wanted = wanted;
    if (wanted) {
      if (s.serial !== p.attackSerial * 4 + (hook ? 1 : parry ? 2 : 0)) {
        s.serial = p.attackSerial * 4 + (hook ? 1 : parry ? 2 : 0);
        s.base = s.length;
      }
      s.idle = 0;
      s.stow = -1;
      s.grab = clamp(s.grab + Math.max(dt, step) / (shown ? this.show : 0.034), 0, 1);
      if (wrap.on) s.length = lerp(s.length, wrap.at.distanceTo(hands[i]!) + wrap.r * Math.PI * 2 * WRAP_TURNS + 0.25, wrap.k);
      else if (track && def) {
        // El alcance se mide desde el cuerpo; la mano ya va adelantada.
        const want = aimAt(track.ext, phaseOf(def, f.t)) * (reachOf(def) - 0.45);
        s.length = lerp(s.base, want, smooth(f.t / (contactTick(def) * 0.55)));
      } else if (parry) s.length = lerp(s.base, hands[0].distanceTo(hands[1]) + 0.24, clamp(f.t / 2, 0, 1));
      else if (shown) s.length += (SHOWN - s.length) * (1 - Math.exp(-9 * dt));
      return;
    }
    if (s.grab <= 0) {
      s.length = REST;
      s.stow = -1;
      return;
    }
    s.idle += dt;
    // Con un ataque de la otra mano en marcha se queda esperando su turno.
    if (def && s.stow < 0) {
      s.length += (Math.min(s.length, 1.5) - s.length) * Math.min(1, dt * 9);
      return;
    }
    const busy = (this.busy = f.weapon === 'badajo' || p.state === 'parada');
    if (s.stow < 0) {
      if (s.idle < HOLD && !busy) return;
      s.stow = 0;
      s.base = s.length;
      const h = 1 / RATE;
      s.lash.flick(-Math.sin(f.yaw) * 7, 11, -Math.cos(f.yaw) * 7, h);
      if (s.base > 1.6) this.onStow?.();
    }
    s.stow = Math.min(1, s.stow + dt / (busy ? STOW * 0.75 : STOW));
    s.length = lerp(s.base, REST, s.stow ** 1.6);
    // Con las manos ocupadas la cuerda vuelve sola; si no, la mano la acompaña hasta el enganche.
    if (busy || s.stow > 0.8) s.grab = clamp(s.grab - dt / (busy ? 0.12 : 0.07), 0, 1);
  }

  /** Coloca la guía de la cuerda en el instante `t` y dice cuánto manda; `null` = cuerda libre. */
  private steer(
    f: WhipFrame, s: Side, i: 0 | 1, hand: Vector3, t: number, yaw: number, floor: number, hands: readonly [Vector3, Vector3],
  ): ((u: number) => number) | null {
    const { p } = f;
    const { lash } = s;
    if (s.wrap.k > 0.001 && s.wrap.on) {
      this.wind(s, i, hand, floor);
      return () => 0.9;
    }
    if (p.hook && i === 0) return this.throwHook(f, s, hand, t);
    if (p.state === 'parada' && f.weapon === 'cuerdas' && i === 0) {
      const to = hands[1];
      const d = Math.max(0.05, hand.distanceTo(to));
      for (let j = 1; j <= lash.m; j++) {
        const a = j * lash.seg;
        lash.guide[j]!.lerpVectors(hand, to, Math.min(1, a / d));
        if (a > d) lash.guide[j]!.y -= a - d;
      }
      const k = clamp(t / 2, 0.2, 0.9);
      return () => k;
    }
    const def = p.attack?.weapon === 'cuerdas' ? p.attack : null;
    const track = def ? AIM[def.id]![i] : null;
    if (!def || !track?.used) return null;

    const { lag } = WHIP_FEEL[def.id]!;
    const hit = contactTick(def);
    const g = lash.guide;
    g[0]!.copy(hand);
    for (let j = 1; j <= lash.m; j++) {
      const u = j / lash.m;
      // Cada tramo repite lo que hizo la mano hace un rato: la onda viaja hacia la punta.
      const ph = phaseOf(def, Math.max(0, t - lag * u ** 1.15));
      const az = aimAt(track.az, ph) * RAD + yaw;
      const el = aimAt(track.el, ph) * RAD;
      const c = Math.cos(el) * lash.seg;
      g[j]!.set(Math.sin(az) * c, Math.sin(el) * lash.seg, Math.cos(az) * c).add(g[j - 1]!);
    }
    // Los de varios golpes pasan por el objetivo en cada uno, no solo en el primero.
    let w = 0;
    let now = false;
    for (const h of def.hits) {
      const at = h.from === undefined ? hit : ticks(h.from) + 1;
      w = Math.max(w, t <= at ? smooth((t - at + 2.6) / 2.4) : 1 - smooth((t - at - 1) / 4));
      now ||= t > at - 0.6 && t <= at;
    }
    if (w > 0) this.aimAtTarget(f, s, i, hand, w, def.id);
    for (let j = 1; j <= lash.m; j++) if (g[j]!.y < floor) lash.slide(g[j - 1]!, g[j]!, lash.seg, floor);

    const ph = phaseOf(def, t);
    const long = def.active > 150;
    const k = t <= hit
      ? 0.08 + 0.92 * smooth((t / hit - 0.35) / 0.5)
      : long
        ? 0.5 * (1 - smooth((ph - 1.9) / 0.4))
        : 0.6 * (1 - smooth((t - hit) / Math.max(4, ticks(def.active) + 2)));
    if (k <= 0.002) return null;
    if (now) return () => 1;
    // La punta siempre va más suelta que la mano.
    return (u) => k * (1 - 0.35 * u * (1 - k));
  }

  /** Gira la guía alrededor de la mano para que la cuerda pase por el objetivo en el contacto. */
  private aimAtTarget(f: WhipFrame, s: Side, i: 0 | 1, hand: Vector3, w: number, id: string): void {
    const e = f.p.target;
    const at = e?.alive ? f.drawn.get(e.id) : undefined;
    if (!e || !at) return;
    const { lash } = s;
    const to = this.v[5]!.set(at.x, at.y + e.height * 0.55, at.z);
    // Las dos a la vez pegan una a cada lado del pecho, no una encima de otra.
    const twin = id === 'c4' || id === 'claunch' || id === 'ca4' ? e.radius * 0.45 * (i === 0 ? -1 : 1) : 0;
    to.x += Math.cos(f.yaw) * twin;
    to.z -= Math.sin(f.yaw) * twin;
    to.sub(hand);
    const d = to.length();
    if (d < 0.3 || d > lash.length + 0.8) return;
    let j = lash.m;
    let gap = Infinity;
    for (let k = 1; k <= lash.m; k++) {
      const x = Math.abs(lash.guide[k]!.distanceTo(hand) - d);
      if (x < gap) {
        gap = x;
        j = k;
      }
    }
    const from = this.v[6]!.subVectors(lash.guide[j]!, hand).normalize();
    to.divideScalar(d);
    // Una cuerda que en este momento mira a otra parte (giros) no se fuerza.
    if (from.dot(to) < 0.1) return;
    // A quien está pegado a la mano la cuerda ya le pasa por encima: corregir la mandaría al cielo.
    const near = smooth((d - 0.35) / 0.8);
    const turn = Math.acos(clamp(from.dot(to), -1, 1));
    this.q2.setFromUnitVectors(from, to);
    const full = w * near * Math.min(1, 0.7 / Math.max(turn, 0.01));
    // Hasta el objetivo gira entera; pasado él, cada tramo vuelve a su dirección y la cuerda cae por detrás.
    const old = this.v[7]!.copy(hand);
    const seg = this.v[8]!;
    for (let k = 1; k <= lash.m; k++) {
      const g = lash.guide[k]!;
      seg.subVectors(g, old);
      old.copy(g);
      const past = Math.max(0, k - j) * lash.seg;
      this.q.identity().slerp(this.q2, full * (1 - smooth(past / 1.2)));
      g.copy(lash.guide[k - 1]!).add(seg.applyQuaternion(this.q));
    }
  }

  /** Cuerda tensa hasta la presa y el resto enroscándose en ella. */
  private wind(s: Side, i: 0 | 1, hand: Vector3, floor: number): void {
    const { lash, wrap } = s;
    const turnTo = i === 0 ? 1 : -1;
    const dir = this.v[5]!.subVectors(wrap.at, hand).setY(0);
    const flat = Math.max(0.05, dir.length());
    dir.divideScalar(flat);
    // Tangente al cuerpo por el lado de la mano que tira.
    const r = Math.min(wrap.r, flat * 0.8);
    const nx = -dir.z * turnTo;
    const nz = dir.x * turnTo;
    const edge = this.v[6]!.set(wrap.at.x + nx * r, wrap.at.y, wrap.at.z + nz * r);
    const straight = edge.distanceTo(hand);
    const len = WRAP_TURNS * Math.PI * 2 * r * smooth(wrap.k);
    const a0 = Math.atan2(nz, nx);
    for (let j = 1; j <= lash.m; j++) {
      const a = j * lash.seg;
      const g = lash.guide[j]!;
      if (a <= straight) {
        g.lerpVectors(hand, edge, a / straight);
        continue;
      }
      const wound = Math.min(a - straight, len);
      const th = a0 - turnTo * (wound / r);
      // Cada vuelta un poco más baja que la anterior.
      g.set(wrap.at.x + Math.cos(th) * r, wrap.at.y + Math.sin(wound / r * 0.5) * 0.07 - (wound / (r * 6.28)) * 0.1, wrap.at.z + Math.sin(th) * r);
      const over = a - straight - wound;
      if (over > 0) {
        g.x += Math.sin(th) * over * turnTo;
        g.z -= Math.cos(th) * over * turnTo;
      }
      if (g.y < floor) g.y = floor;
    }
  }

  /** Lanzada: la pesa sale recta y tira de una onda que se va alisando. */
  private throwHook(f: WhipFrame, s: Side, hand: Vector3, t: number): (u: number) => number {
    const { p } = f;
    const { lash } = s;
    const at = p.hookPoint();
    const end = this.v[5]!;
    const e = p.hook!.enemy;
    const d = e ? f.drawn.get(e.id) : undefined;
    if (at) end.set(d?.x ?? at.x, d ? d.y + e!.height * 0.55 : at.y - 0.42, d?.z ?? at.z);
    else end.set(f.root.x + Math.sin(f.yaw) * 9, f.root.y + 1.6, f.root.z + Math.cos(f.yaw) * 9);
    const fail = p.hook!.mode === 'fallo';
    const k = fail ? clamp(1 - (t - HOOK_TICKS) / 9, 0, 1) : clamp((t - 1) / (HOOK_TICKS - 1), 0, 1) ** 0.8;
    end.sub(hand);
    const far = end.length();
    const reach = Math.max(REST, far * k);
    s.length = Math.max(s.length * (fail ? 0.9 : 0), reach * 1.02);
    lash.setLength(s.length, hand);
    end.divideScalar(far || 1);
    const amp = 0.42 * (1 - k) * Math.min(1, reach / 2);
    for (let j = 1; j <= lash.m; j++) {
      const u = j / lash.m;
      const x = Math.sin((u * 2.6 - k * 1.5) * Math.PI) * amp * Math.sin(u * Math.PI);
      lash.guide[j]!.copy(hand).addScaledVector(end, reach * u);
      lash.guide[j]!.y += x;
      lash.guide[j]!.x += Math.cos(f.yaw) * x * 0.5;
      lash.guide[j]!.z -= Math.sin(f.yaw) * x * 0.5;
    }
    return fail ? () => 0.12 : () => 0.95;
  }

  private draw(f: WhipFrame, hands: readonly [Vector3, Vector3]): void {
    const { mesh, parts, v } = this;
    this.flash.boost = f.heat;
    mesh.begin();
    this.sides.forEach((s, i) => {
      const { lash } = s;
      mesh.start();
      mesh.coil(s.m, this.turns(s), v[7]!);
      if (s.grab > 0.01) this.tail(f, s, v[7]!);
      mesh.lash(lash);
      mesh.end(f.heat);

      this.q.setFromEuler(this.e.set(0, f.hipYaw, 0));
      parts.push('hook', this.m.compose(s.hook, this.q, v[8]!.set(i === 0 ? -1 : 1, 1, 1)), this.flash);
      const a = lash.p[lash.m - 1]!;
      const b = lash.tip;
      v[8]!.copy(b).multiplyScalar(2).sub(a);
      parts.push('weight', boneMatrix(b, v[8]!, this.front, this.m), this.flash);
      if (s.grab > 0.6) {
        parts.push('grip', boneMatrix(hands[i]!, v[8]!.copy(lash.p[1]!), this.front, this.m), this.flash);
      }
    });
    mesh.flush();
    parts.flush();
  }

  /** Del rollo a la mano: cuelga un poco y rodea el cuerpo por fuera. */
  private tail(f: WhipFrame, s: Side, from: Vector3): void {
    const { v } = this;
    const to = s.root;
    const d = from.distanceTo(to);
    const n = 9;
    const c = v[8]!;
    const ax = this.v[4]!.setFromMatrixPosition(f.hip);
    for (let j = 1; j < n; j++) {
      const u = j / n;
      const w = Math.sin(u * Math.PI);
      c.lerpVectors(from, to, u);
      c.y -= w * Math.min(0.16, 0.05 + d * 0.09);
      // Empuja hacia fuera lo que cruzaría el torso.
      const dx = c.x - ax.x;
      const dz = c.z - ax.z;
      const r = Math.hypot(dx, dz) || 1e-3;
      const min = 0.26 * Math.min(1, w * 1.8);
      if (r < min) {
        c.x = ax.x + (dx / r) * min;
        c.z = ax.z + (dz / r) * min;
      }
      this.mesh.to(c);
    }
  }
}
