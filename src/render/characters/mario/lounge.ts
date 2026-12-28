import { Vector3, type Object3D } from 'three';
import { clamp, damp, dampAngle, lerp, wrapAngle } from '../../../core/math';
import type { Player } from '../../../sim/player/player';
import type { Lounge } from '../../look';
import { CAT_SIZE, CatTroupe, STAND, type CatPose } from './catTroupe';
import { CAT } from './catBody';
import { BURP, type MarioRig } from './rig';

export const BURPS = ['eructo0', 'eructo1', 'eructo2', 'eructo3'] as const;
/** Entre un eructo y otro, en segundos. */
const WAIT = [20, 40] as const;
/** Sitio del gato respecto a Mario, y desde cuánto se levanta a seguirlo. */
const SPOT = [0.64, -0.2] as const;
const FAR = 0.55;
const WALK = 1.7;
/** Lo que tarda en enterarse y lo que dura el enfado. */
const NOTICE = 0.14;
const GRUDGE = 3.2;
const COAT = 0;

/** Hecho un ovillo: la barriga en el suelo, las patas recogidas y la cabeza encima. */
const ASLEEP: CatPose = { ...STAND, lift: 0.06 - CAT.leg, legs: [1.5, 1.45, 1.35, 1.35], nod: -0.42, look: 0.3, tail: -0.62, curl: 0.2, wag: 0.62, lids: 1 };
const CROSS: CatPose = { ...ASLEEP, nod: 0.42, look: 0, tail: -0.5, wag: 0.3, lids: 0.42 };

const mix = (a: CatPose, b: CatPose, k: number): CatPose => ({
  pitch: lerp(a.pitch, b.pitch, k), roll: lerp(a.roll, b.roll, k), lift: lerp(a.lift, b.lift, k), long: lerp(a.long, b.long, k),
  legs: [0, 1, 2, 3].map((i) => lerp(a.legs[i]!, b.legs[i]!, k)) as unknown as CatPose['legs'],
  nod: lerp(a.nod, b.nod, k), look: lerp(a.look, b.look, k), tail: lerp(a.tail, b.tail, k), curl: lerp(a.curl, b.curl, k), wag: lerp(a.wag, b.wag, k),
  lids: lerp(a.lids ?? 0, b.lids ?? 0, k),
});

/** Mario en los menús: un gato duerme a su lado y, de vez en cuando, un eructo. */
export class MarioLounge implements Lounge {
  private readonly cats: CatTroupe;
  /** Segundos hasta el próximo. */
  next: number;
  private last = -1;
  private burp = 99;
  private said = true;
  private clock = 0;
  readonly at = new Vector3();
  private yaw = -0.5;
  private placed = false;
  /** De 0 a 1: en pie, y despierto y enfadado. */
  up = 0;
  awake = 0;
  private grudge = 0;
  private stride = 0;

  constructor(scene: Object3D, private readonly rig: MarioRig, private readonly say: (sound: string) => void, private readonly random: () => number = Math.random) {
    this.cats = new CatTroupe(scene, false);
    this.next = this.pause();
  }
  private pause(): number {
    return lerp(WAIT[0], WAIT[1], this.random());
  }

  update(p: Player, dt: number, free: boolean): void {
    this.clock += dt;
    const calm = p.state === 'suelo' && p.speed < 0.6;
    this.belch(dt, free && calm);
    this.follow(p, dt);
    this.grudge = Math.max(0, this.grudge - dt);
    this.awake = damp(this.awake, this.grudge > 0 ? 1 : 0, this.grudge > 0 ? 16 : 2.6, dt);
    this.cats.draw(COAT, this.at, this.yaw, CAT_SIZE, this.pose(p));
    this.cats.flush();
  }

  private belch(dt: number, calm: boolean): void {
    if (this.burp < BURP.end) {
      // Si se pone a otra cosa, se le corta.
      if (!calm) {
        this.burp = 99;
        this.rig.burp(false);
        return;
      }
      this.burp += dt;
      if (!this.said && this.burp >= BURP.out) {
        this.said = true;
        // Nunca dos veces seguidas el mismo.
        this.last = this.last < 0 ? Math.floor(this.random() * BURPS.length) : (this.last + 1 + Math.floor(this.random() * (BURPS.length - 1))) % BURPS.length;
        this.say(BURPS[this.last % BURPS.length]!);
      }
      if (this.said && this.burp >= BURP.out + NOTICE && this.burp - dt < BURP.out + NOTICE) this.grudge = GRUDGE;
      return;
    }
    this.next = Math.max(0, this.next - dt);
    if (this.next > 0 || !calm) return;
    this.next = this.pause();
    this.burp = 0;
    this.said = false;
    this.rig.burp(true);
  }

  /** Si Mario se muda, el gato se levanta, va detrás y se vuelve a tumbar. */
  private follow(p: Player, dt: number): void {
    const [dx, dz] = [p.pos.x + SPOT[0] - this.at.x, p.pos.z + SPOT[1] - this.at.z];
    const d = Math.hypot(dx, dz);
    if (!this.placed) {
      this.placed = true;
      this.at.set(p.pos.x + SPOT[0], 0, p.pos.z + SPOT[1]);
      return;
    }
    // Mientras pelea para enseñar un golpe, ni se inmuta.
    const move = p.state === 'suelo' && (d > FAR || (this.up > 0.05 && d > 0.05));
    this.up = clamp(this.up + (move ? dt / 0.22 : -dt / 0.4), 0, 1);
    if (move && this.up > 0.6) {
      const step = Math.min(d, WALK * clamp(d / 0.4, 0.35, 1) * dt);
      this.at.x += (dx / d) * step;
      this.at.z += (dz / d) * step;
      this.stride += (step / 0.3) * Math.PI * 2;
      this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 9, dt);
    } else if (!move) this.yaw = dampAngle(this.yaw, -0.5, 4, dt);
  }

  private pose(p: Player): CatPose {
    const air = Math.sin(this.clock * 1.5);
    const nap: CatPose = { ...ASLEEP, lift: ASLEEP.lift + air * 0.004, long: 1 + air * 0.012 };
    const to = wrapAngle(Math.atan2(p.pos.x - this.at.x, p.pos.z - this.at.z) - this.yaw);
    // La punta de la cola delata el humor.
    const low = mix(nap, { ...CROSS, look: clamp(to, -1.25, 1.25), wag: 0.3 + Math.sin(this.clock * 13) * 0.22 }, this.awake);
    if (this.up <= 0) return low;
    const [s, c] = [Math.sin(this.stride) * 0.5, Math.cos(this.stride) * 0.5];
    return mix(low, { ...STAND, legs: [s, -s, -c, c], lift: Math.abs(c) * 0.012, tail: 1.3, curl: 0.18, wag: s * 0.15, nod: 0.05, lids: 0.35 }, this.up * this.up * (3 - 2 * this.up));
  }
}
