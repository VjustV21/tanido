import { clamp, damp, wrapAngle } from '../../core/math';
import type { SimEvent } from '../../sim/events';
import type { Player } from '../../sim/player/player';
import type { Pose, PoseKey } from './pose';

const RAD = Math.PI / 180;

/** Cómo lleva el cuerpo cada personaje: lo que no se ve en ninguna postura, sino entre ellas. */
export interface Temper {
  /** Cuánto se vence al arrancar, frenar y girar; 1 es lo común. */
  lean: number;
  /** Con qué prisa llega el tronco a donde va la cadera, en radianes por segundo. */
  follow: number;
  /** 1 llega y se queda; menos, se pasa y vuelve. */
  firm: number;
  /** Cuánto se quedan atrás la cabeza y las manos. */
  drag: number;
  breath: number;
  /** Peso que pasa de una pierna a otra cuando está quieto. */
  shift: number;
  /** Con qué facilidad se cansa. */
  tire: number;
  /** Encorvado, en grados: lo que no endereza nunca. */
  slouch?: number;
}
export const EVEN: Temper = { lean: 1, follow: 13, firm: 0.7, drag: 1, breath: 1, shift: 1, tire: 1 };

/** Muelle con freno: llega tarde y, si es flojo, se pasa. */
export class Spring {
  x = 0;
  v = 0;
  to(goal: number, follow: number, firm: number, dt: number): number {
    // Pasos cortos: con un cuadro largo, un muelle duro se dispararía.
    for (let left = Math.min(dt, 0.08); left > 1e-6; left -= 0.012) {
      const h = Math.min(0.012, left);
      this.v += ((goal - this.x) * follow * follow - this.v * 2 * firm * follow) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  still(at = 0): void {
    this.x = at;
    this.v = 0;
  }
}

/** Claves que toca: se suman a la postura y se quitan antes de calcular la siguiente. */
const KEYS = ['hx', 'hy', 'hp', 'hr', 'cp', 'cw', 'cr', 'kp', 'kw', 'lx', 'ly', 'lz', 'rhx', 'rhy', 'rhz', 'lhx', 'lhy', 'lhz'] as const satisfies readonly PoseKey[];
type Key = (typeof KEYS)[number];

/**
 * Capa que se suma a cualquier postura: respiración, cansancio, el peso que cambia de pierna y lo que
 * tarda cada parte en enterarse de que el cuerpo se ha movido. Es solo dibujo y vale cero desde el arranque
 * de un golpe hasta que acaba de pegar: no cambia dónde ni cuándo llega un arma.
 */
export class Life {
  /** Cansancio, de 0 a 1: sube al pelear y con poca vida, y se pasa solo. */
  tired = 0;
  /** Momento de la respiración, de -1 (vacío) a 1 (lleno). */
  air = 0;
  private spent = 0;
  private breath = 0;
  /** Cuánto cuenta esta capa ahora mismo: nada mientras pega. */
  weight = 1;
  private idle = 0;
  private clock = 0;
  private hip = 0;
  private hipGoal = 1;
  private hipWait = 2;
  private seed = 7;
  private readonly was = { x: 0, z: 0, yaw: 0, chest: 0 };
  private ahead = 0;
  private aside = 0;
  private readonly pitch = new Spring();
  private readonly roll = new Spring();
  private readonly turn = new Spring();
  private readonly hands = [new Spring(), new Spring(), new Spring()] as const;
  private readonly add = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<Key, number>;

  constructor(readonly temper: Temper) {}

  onEvent(e: SimEvent): void {
    const { tire } = this.temper;
    if (e.type === 'swing') this.spent += (e.power === 'ligero' ? 0.018 : 0.045) * tire;
    else if (e.type === 'dodge') this.spent += 0.035 * tire;
    else if (e.type === 'playerHit') this.spent += 0.12 * tire;
    else if (e.type === 'respawn') this.spent = 0;
  }

  /** Quita lo sumado en el cuadro anterior: la postura vuelve a ser la suya. */
  lift(io: Pose): void {
    for (const k of KEYS) {
      io[k] -= this.add[k];
      this.add[k] = 0;
    }
  }

  /** `room`: lo que queda de arranque de un golpe, de 1 a 0; 0 mientras pega y 1 si no hay golpe. */
  apply(p: Player, yaw: number, dt: number, room: number, io: Pose): void {
    const { temper: t, add, was } = this;
    const { lean, follow, firm, drag } = t;
    this.weight = Math.min(room * room, damp(this.weight, room < 1 ? 0 : 1, room < 1 ? 30 : 7, dt));
    const calm = p.state === 'suelo' && p.speed < 0.6;
    this.idle = damp(this.idle, calm ? 1 : 0, calm ? 3 : 14, dt);
    this.clock += dt;

    // --- Fuelle
    const hurt = clamp(1 - p.hp / 45, 0, 1) * 0.55;
    this.spent = clamp(this.spent - dt * 0.055, 0, 1);
    this.tired = damp(this.tired, clamp(this.spent + hurt + (p.sprint && p.speed > 6 ? 0.12 : 0), 0, 1), 3, dt);
    this.breath += dt * (1.55 + this.tired * 3.4);
    // Se coge aire más deprisa de lo que se suelta.
    this.air = Math.sin(this.breath + 0.45 * Math.sin(this.breath));
    const chest = this.air * t.breath * (0.75 + this.tired * 2.1);

    // --- Inercia: en el espacio del cuerpo, +Z delante y +X a su izquierda.
    if (dt > 0) {
      const jump = Math.hypot(p.vel.x - was.x, p.vel.z - was.z) > 60;
      const [ax, az] = jump ? [0, 0] : [(p.vel.x - was.x) / dt, (p.vel.z - was.z) / dt];
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
      this.ahead = damp(this.ahead, clamp(ax * s + az * c, -70, 70), 18, dt);
      this.aside = damp(this.aside, clamp(ax * c - az * s, -70, 70), 18, dt);
      was.x = p.vel.x;
      was.z = p.vel.z;
    }
    const spin = dt > 0 ? clamp(wrapAngle(yaw - was.yaw) / dt, -14, 14) : 0;
    was.yaw = yaw;
    const run = clamp(p.speed / 8.5, 0, 1.2);
    const pitch = this.pitch.to(clamp(this.ahead * 0.2, -11, 11) * lean, follow, firm, dt);
    const roll = this.roll.to(clamp(-this.aside * 0.16 - spin * run * 1.1, -12, 12) * lean, follow, firm, dt);

    // --- La cabeza y las manos se enteran más tarde que el pecho.
    const facing = yaw / RAD + io.hw + io.cw;
    const swing = dt > 0 ? clamp(wrapAngle((facing - was.chest) * RAD) / RAD / dt, -900, 900) : 0;
    was.chest = facing;
    const late = this.turn.to(clamp(-swing * 0.022, -13, 13) * drag, follow * 1.25, firm, dt);
    const [hx, hy, hz] = this.hands;
    const slow = follow * 0.85;
    const x = hx.to(clamp(-this.aside * 0.0016 - swing * 0.00022, -0.06, 0.06) * drag, slow, firm * 0.85, dt);
    const y = hy.to(clamp(-p.vel.y * 0.006, -0.05, 0.07) * drag * (p.grounded ? 0 : 1), slow, firm * 0.85, dt);
    const z = hz.to(clamp(-this.ahead * 0.0018, -0.075, 0.075) * drag, slow, firm * 0.85, dt);

    // --- Quieto no está nadie: cada pocos segundos el peso pasa a la otra pierna.
    this.hipWait -= dt;
    if (this.hipWait <= 0) {
      this.seed = (this.seed * 16807) % 2147483647;
      const r = this.seed / 2147483647;
      this.hipGoal = -Math.sign(this.hipGoal) * (0.65 + r * 0.35);
      this.hipWait = 3.2 + r * 3.4;
    }
    this.hip = damp(this.hip, this.hipGoal, 2.2, dt);
    const side = this.hip * this.idle * t.shift;

    const w = this.weight;
    const put = (k: Key, v: number): void => void (add[k] = v * w);
    put('hx', side * 0.024);
    put('hy', chest * 0.0035 - Math.abs(side) * 0.006 - this.tired * 0.012 * this.idle);
    put('hp', pitch * 0.45);
    put('hr', roll * 0.45 - side * 2.4);
    put('cp', pitch * 0.55 - chest * 1.35 + (t.slouch ?? 0) + this.tired * 5 * this.idle);
    put('cw', side * 2.2);
    put('cr', roll * 0.55 + side * 3.1);
    put('kp', -pitch * 0.5 + chest * 0.85 - (t.slouch ?? 0) * 0.8 - this.tired * 2 * this.idle);
    put('kw', late - side * 2.8 + Math.sin(this.clock * 0.37) * 3 * this.idle);
    const lung = chest * 0.007;
    put('lx', x);
    put('ly', y + lung);
    put('lz', z);
    put('rhx', x);
    put('rhy', y + lung);
    put('rhz', z);
    put('lhx', x);
    put('lhy', y + lung);
    put('lhz', z);
    for (const k of KEYS) io[k] += add[k];
  }
}
