import { clamp, wrapAngle } from '../../core/math';
import { POSE_KEYS, blendFrom, type Clip, type Pose, type PoseKey } from './pose';

const RAD = Math.PI / 180;
/** Posturas que dan la vuelta: la diferencia va por el camino corto. */
const LOOPS: ReadonlySet<PoseKey> = new Set(['az', 'laz', 'spin', 'flip']);
/** Distancias en metros; lo demás, en grados o de 0 a 1. */
const METRES: ReadonlySet<PoseKey> = new Set([
  'hx', 'hy', 'hz', 'reach', 'gx', 'gy', 'gz', 'lx', 'ly', 'lz', 'rx', 'ry', 'rz', 'fx', 'fy', 'fz', 'rhx', 'rhy', 'rhz', 'lhx', 'lhy', 'lhz',
]);
/** Lo que tiene tope propio y no debe pasarse: reparto de manos, instrumento y cuerda soltada. */
const STEADY: ReadonlySet<PoseKey> = new Set(['two', 'ext', 'lext', 'horn', 'gripR', 'gripL', 'flip', 'spin']);
/** Lo que tarda en gastarse el impulso de la postura que se deja, en segundos. */
const FADE = 0.055;

/**
 * Paso de una postura a otra sin perder el impulso: el cuerpo no se congela al cambiar de estado, sigue
 * un instante hacia donde iba mientras entra la nueva.
 */
export class Blender {
  private readonly from: Pose;
  private readonly last: Pose;
  private readonly speed: Pose;
  private readonly ghost: Pose;
  /** 1 = la postura nueva, entera. */
  k = 1;
  private t = 0;
  private time = 0.1;

  constructor(rest: Pose) {
    this.from = { ...rest };
    this.last = { ...rest };
    this.speed = { ...rest };
    this.ghost = { ...rest };
    for (const k of POSE_KEYS) this.speed[k] = 0;
  }

  /** Empieza a dejar la postura actual, `now`. */
  start(now: Pose, time: number): void {
    Object.assign(this.from, now);
    this.k = 0;
    this.t = 0;
    this.time = time;
  }

  apply(io: Pose, dt: number): void {
    if (this.k < 1) {
      this.t += dt;
      this.k = Math.min(1, this.t / this.time);
      const go = FADE * (1 - Math.exp(-this.t / FADE));
      for (const k of POSE_KEYS) {
        const most = METRES.has(k) ? 0.07 : 12;
        this.ghost[k] = this.from[k] + (STEADY.has(k) ? 0 : clamp(this.speed[k] * go, -most, most));
      }
      blendFrom(this.ghost, this.k * (2 - this.k), io);
    }
    if (dt > 0) {
      for (const k of POSE_KEYS) {
        const d = io[k] - this.last[k];
        this.speed[k] = (LOOPS.has(k) ? wrapAngle(d * RAD) / RAD : d) / dt;
      }
      Object.assign(this.last, io);
    }
  }
}

/** Cuánto se exagera la preparación y cuánto se pasa el cuerpo al acabar. */
const WIND = 0.3;
const AFTER = 0.2;
const TORSO = [['cw', 12], ['hw', 9], ['cp', 9], ['hp', 7], ['cr', 6]] as const satisfies readonly (readonly [PoseKey, number])[];

/**
 * Anticipación y seguimiento: antes del golpe el tronco se carga un punto más del lado contrario; al
 * acabar, el peso del arma se lo lleva. Es cero en el contacto y durante toda la fase activa, así que ni
 * los tiempos ni por dónde pasa el arma cambian.
 */
export function accent(clip: Clip, phase: number, k: number, io: Pose): void {
  if (phase <= 0 || phase >= 3 || (phase >= 1 && phase <= 2)) return;
  const before = phase < 1;
  // La preparación crece hasta el 55 % del arranque y se suelta antes de pegar.
  const u = before ? phase / 0.8 : (phase - 2) / 0.7;
  if (u >= 1) return;
  const bell = Math.sin(Math.PI * u) ** 2 * k;
  let ref = clip[0]!;
  let end = ref;
  for (const c of clip) {
    if (c.p <= 1 + 1e-6) ref = c;
    if (c.p <= 2 + 1e-6) end = c;
  }
  let turned = 0;
  for (const [key, most] of TORSO) {
    // Preparando, lejos del contacto; después, en la dirección en que ha barrido.
    const d = before ? (io[key] - ref.pose[key]) * WIND : (end.pose[key] - clip[0]!.pose[key]) * AFTER;
    const more = clamp(d, -most, most) * bell;
    io[key] += more;
    if (key === 'cw' || key === 'hw') turned += more;
  }
  // La mirada no se va con los hombros.
  io.kw -= turned * 0.8;
  io.hy -= (before ? 0.035 : 0.02) * bell;
  io.hz += (before ? -0.025 : 0.03) * bell;
}
