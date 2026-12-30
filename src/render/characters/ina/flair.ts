import { Color, CylinderGeometry, Matrix4, OctahedronGeometry, Quaternion, Vector3, type Object3D } from 'three';
import { clamp, lerp } from '../../../core/math';
import { ticks } from '../../../core/time';
import { attackById } from '../../../sim/combat/arsenal';
import { ECO } from '../../../sim/combat/tambor';
import type { SimEvent } from '../../../sim/events';
import type { Player } from '../../../sim/player/player';
import { Batches } from '../../batch';
import type { Effects } from '../../fx/effects';
import { Pool } from '../../fx/particles';
import { Strips } from '../../fx/strips';
import { Geo, WROUGHT } from '../../geo';
import type { Flair } from '../../look';
import { stylized } from '../../materials';
import type { PerformerFrame } from '../../performer';
import { SpiritOni } from './oni';
import type { InaRig } from './rig';
import { TONE } from './tones';

export const VIOLET = new Color(0.62, 0.3, 1.5);
const DEEP = new Color(0.3, 0.14, 0.85);
export const SILVER = new Color(1.15, 1.15, 1.4);
const FIRE = new Color(1.25, 0.8, 1.35);
const SMOKE = new Color(0.42, 0.38, 0.5);
const GLASS = `varying vec4 vC; varying vec2 vUv; void main(){ gl_FragColor = vec4(vC.rgb * vC.a * (0.4 + 0.8 * fract(vUv.x * 3.0 + vUv.y)), 1.0); }`;

/** Topes de cada piscina: al llenarse se recicla lo más viejo. */
const CAP = { cuts: 72, shots: 28, shells: 36, marks: 160 } as const;
/** Tajos que van más lejos que la hoja: cuánto y en qué plano (0 tumbado, 1 de pie). */
const FAR: Readonly<Record<string, readonly (readonly [length: number, plane: number] | null)[]>> = {
  kh1: [[5.6, 0]], kcuatro: [[6, 0], null, null], klh: [null, [4.6, 1]], kplunge_land: [[4.6, 1]], kcontra: [[4.4, 0]], kraf: [null, null, null, null, [3.6, 1]],
};

/** Un tajo de luz: una aguja que se abre y se apaga. */
interface Cut {
  p: Vector3;
  dir: Vector3;
  length: number;
  width: number;
  wait: number;
  life: number;
  max: number;
  color: Color;
}
/** El rastro de una bala que ya ha llegado. */
interface Shot {
  from: Vector3;
  to: Vector3;
  life: number;
  width: number;
}
interface Shell {
  p: Vector3;
  v: Vector3;
  a: number;
  w: number;
  floor: number;
  life: number;
}
/** Cola circular: los objetos se crean una vez y se vuelven a usar. */
class Ring<T extends { life: number }> {
  readonly items: T[];
  private next = 0;
  constructor(n: number, make: () => T) {
    this.items = Array.from({ length: n }, make);
  }
  take(): T {
    return this.items[this.next++ % this.items.length]!;
  }
}

/** Lo que solo levanta Ina: balas, casquillos, ecos, cortes que aparecen donde no está la hoja y la estela del paso. */
export class InaFlair implements Flair {
  private readonly strips: Strips;
  private readonly marks: Pool;
  private readonly brass: Batches<'casquillo'>;
  private readonly cuts = new Ring<Cut>(CAP.cuts, () => ({ p: new Vector3(), dir: new Vector3(), length: 1, width: 0.1, wait: 0, life: 0, max: 1, color: VIOLET }));
  private readonly shots = new Ring<Shot>(CAP.shots, () => ({ from: new Vector3(), to: new Vector3(), life: 0, width: 0.05 }));
  private readonly shells = new Ring<Shell>(CAP.shells, () => ({ p: new Vector3(), v: new Vector3(), a: 0, w: 0, floor: 0, life: 0 }));
  private readonly dash = Array.from({ length: 3 }, () => Array.from({ length: 14 }, () => new Vector3()));
  private dashN = 0;
  private dashLife = 0;
  /** Salto del gancho: de dónde a dónde, y lo que le queda. */
  private readonly leap = { from: new Vector3(), to: new Vector3(), life: 0 };
  /** Fogonazo pendiente: se dibuja cuando el cañón ya está en su sitio. */
  private flash = 0;
  private spent = 0;
  private oni: SpiritOni | null = null;
  /** Las cintas del Oni van por encima de él, que se dibuja después que las demás. */
  private readonly arcs: Strips;
  /** Segundos de aparición. */
  private rising = -1;
  private last: 0 | 1 = 0;
  private shine = 0;
  private clock = 0;
  private serial = -1;
  private fired = 0;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly s = new Vector3();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly c = new Vector3();
  private readonly up = new Vector3(0, 1, 0);
  private readonly side = new Vector3(1, 0, 0);

  constructor(private readonly scene: Object3D, private readonly fx: Effects, private readonly rig: InaRig) {
    this.strips = new Strips(scene, 2200);
    this.arcs = new Strips(scene, 480, 9);
    this.marks = new Pool(scene, new OctahedronGeometry(0.5), GLASS, CAP.marks, true);
    const shell = new Geo({ ...WROUGHT, seed: 2, bevel: 0 }).add(new CylinderGeometry(0.009, 0.009, 0.034, 8), TONE.bronze, { vary: 0.05 }).build(true);
    this.brass = new Batches(scene, { casquillo: shell }, stylized({ instanced: true, rim: 0.4 }), CAP.shells, false);
  }

  /** Un tajo suelto: por dónde pasa, hacia dónde, cuánto mide y cuándo sale. */
  slash(p: Vector3, dir: Vector3, length: number, width: number, max: number, color: Color, wait = 0): void {
    const c = this.cuts.take();
    c.p.copy(p);
    c.dir.copy(dir).normalize();
    Object.assign(c, { length, width, wait, life: max, max, color });
  }

  onEvent(e: SimEvent, p: Player): void {
    const { particles } = this.fx;
    switch (e.type) {
      case 'gunshot':
        this.flash = Math.max(this.flash, e.last ? 1.6 : attackById(e.attack).hits[0]!.power === 'ligero' ? 0.8 : 1.3);
        this.spent++;
        break;
      case 'hookCast':
        this.flash = 1;
        break;
      case 'reload':
        if (e.on) this.eject(p);
        else particles.add('star', this.rig.hands[0], { color: SILVER, size: 0.5, max: 0.12, alpha: 0.6 });
        break;
      case 'waveEnd': {
        if (!e.bullet) break;
        const s = this.shots.take();
        s.to.set(e.pos.x, e.pos.y, e.pos.z);
        s.from.copy(e.oni && this.oni ? this.oni.muzzles[this.last] : this.rig.muzzle);
        s.life = 1;
        s.width = 0.045;
        particles.sparks(s.to, e.yaw + Math.PI, 4, 7, 1.6, VIOLET, 0.034, 0.5);
        break;
      }
      case 'seal':
        if (e.echo) particles.add('ring', this.a.set(e.pos.x, e.pos.y, e.pos.z), { color: e.count >= ECO.max ? SILVER : VIOLET, size: 0.6 + e.count * 0.1, max: 0.18, alpha: 0.6 });
        break;
      case 'charge':
        if (e.full) this.shine = 1;
        break;
      case 'just':
        this.shine = 1;
        particles.add('star', this.rig.guardAt, { color: SILVER, size: 2.4, grow: 1, max: 0.2, alpha: 0.5 + 0.5 * this.fx.flashScale });
        particles.add('ring', this.a.set(p.pos.x, p.pos.y + 0.1, p.pos.z), { color: SILVER, size: 3, max: 0.3, alpha: 0.7 });
        break;
      case 'farCut': {
        this.a.set(e.pos.x, e.pos.y, e.pos.z);
        // Uno largo que lo cruza todo y otros cortos que lo cierran.
        const n = e.just ? 7 : 4;
        for (let i = 0; i < n; i++) {
          const tilt = i === 0 ? 0.3 : -1.2 + (i / (n - 1)) * 2.6;
          this.across(e.yaw, tilt, this.b);
          this.slash(this.a, this.b, e.radius * (i ? 2 : 3.2), i ? 0.07 : e.just ? 0.2 : 0.14, i ? 0.2 : 0.3, i % 2 || e.just ? SILVER : VIOLET, i * 0.018);
        }
        particles.add('star', this.a, { color: e.just ? SILVER : VIOLET, size: e.just ? 3 : 2, grow: 0.6, max: 0.16, alpha: 0.3 + 0.5 * this.fx.flashScale });
        particles.sparks(this.a, e.yaw, e.just ? 22 : 12, 13, 5, SILVER, 0.04, 0.4);
        break;
      }
      case 'sheathe':
        particles.add('star', this.rig.guardAt, { color: SILVER, size: e.echoes ? 1.3 : 0.6, max: 0.13, alpha: 0.7 });
        break;
      case 'echoBurst':
        // Por delante del cuerpo: dentro de uno grande no se verían.
        this.a.set(e.pos.x - Math.sin(e.yaw) * 0.6, e.pos.y, e.pos.z - Math.cos(e.yaw) * 0.6);
        for (let i = 0; i < e.count; i++) {
          this.across(e.yaw, i * 2.4 + 0.5, this.b);
          this.c.copy(this.a).addScaledVector(this.up, (((i * 0.618) % 1) - 0.5) * 0.9);
          this.slash(this.c, this.b, 2 + e.count * 0.3, 0.075 + e.count * 0.008, 0.22, i % 2 ? SILVER : VIOLET, i * 0.028);
        }
        particles.add('star', this.a, { color: e.count >= ECO.max ? SILVER : VIOLET, size: 1.2 + e.count * 0.3, grow: 0.6, max: 0.17, alpha: 0.3 + 0.5 * this.fx.flashScale });
        if (e.count >= ECO.max) particles.add('ring', this.a, { color: VIOLET, size: 3.6, max: 0.3, alpha: 0.7, face: e.yaw });
        break;
      case 'oniStart':
        this.rising = 0;
        break;
      case 'oni':
        this.a.set(e.pos.x, e.pos.y + 0.1, e.pos.z);
        particles.add('ring', this.a, { color: VIOLET, size: e.on ? 9 : 4, max: 0.5, alpha: e.on ? 0.7 : 0.4 });
        particles.sparks(this.a.setY(e.pos.y + 1.9), 0, e.on ? 34 : 18, e.on ? 12 : 6, 6.28, e.on ? SILVER : VIOLET, 0.05, 0.6);
        if (e.on) this.fx.rubble.smash(e.pos, 1.8, this.rig.yaw, false, 0);
        break;
      case 'oniShot':
        this.last = e.side ? 1 : 0;
        this.oni?.recoil(this.last, e.yaw);
        if (this.oni) this.blast(this.oni.muzzles[this.last], this.oni.barrels[this.last], 1.1);
        break;
      case 'oniCut':
        // Dos tajos anchos cruzados, por delante del cuerpo.
        this.a.set(e.pos.x - Math.sin(e.yaw) * 0.5, e.pos.y, e.pos.z - Math.cos(e.yaw) * 0.5);
        for (const t of [0.6, -0.6]) this.slash(this.a, this.across(e.yaw, t, this.b), 2.3, 0.1, 0.18, t > 0 ? VIOLET : DEEP);
        break;
      case 'oniStrike': {
        this.a.set(e.pos.x, e.pos.y + 0.1, e.pos.z);
        for (const [k, color] of [[2, SILVER], [1.3, VIOLET]] as const) particles.add('ring', this.a, { color, size: e.radius * k, max: 0.4, alpha: 0.35 });
        // Una corona de tajos hasta donde llega de verdad.
        for (let i = 0; i < 18; i++) {
          const yaw = (i / 18) * 6.283 + 0.2;
          const far = e.radius * (0.3 + 0.55 * ((i * 0.618) % 1));
          this.c.set(e.pos.x + Math.sin(yaw) * far, e.pos.y + 0.6 + ((i * 0.37) % 1) * 1.5, e.pos.z + Math.cos(yaw) * far);
          this.slash(this.c, this.across(yaw, -1 + ((i * 0.47) % 1) * 2, this.b), 3.6, 0.13, 0.3, i % 2 ? SILVER : VIOLET, i * 0.006);
        }
        this.fx.rubble.smash(e.pos, 3, this.rig.yaw, true, 0);
        if (this.oni) for (const i of [0, 1] as const) this.blast(this.oni.muzzles[i], this.oni.barrels[i], 1.8);
        break;
      }
      case 'dodge':
        this.dashLife = 1;
        this.dashN = 0;
        this.vanish(this.a.set(e.pos.x, e.pos.y + 0.95, e.pos.z));
        break;
      case 'blink':
        this.leap.from.set(e.from.x, e.from.y, e.from.z);
        this.leap.to.set(e.to.x, e.to.y, e.to.z);
        this.leap.life = 1;
        this.vanish(this.a.copy(this.leap.from).setY(e.from.y + 0.95));
        this.vanish(this.a.copy(this.leap.to).setY(e.to.y + 0.95));
        break;
      case 'respawn':
        this.rising = -1;
        this.spent = 0;
        this.dashLife = this.leap.life = 0;
    }
  }
  /** Donde estaba, solo queda violeta que se deshace. */
  private vanish(at: Vector3): void {
    this.fx.particles.sparks(at, 0, 14, 5, 6.28, VIOLET, 0.045, 0.5);
    this.fx.particles.add('ring', at, { color: VIOLET, size: 1.7, max: 0.24, alpha: 0.6, face: this.rig.yaw });
  }
  /** Dirección de un tajo de lado a lado visto desde Ina, con la inclinación dada. */
  private across(yaw: number, tilt: number, out: Vector3): Vector3 {
    const c = Math.cos(tilt);
    return out.set(Math.cos(yaw) * c, Math.sin(tilt), -Math.sin(yaw) * c);
  }
  /** Abre el tambor y caen los casquillos gastados. */
  private eject(p: Player): void {
    const { yaw } = this.rig;
    for (let i = 0; i < Math.min(6, this.spent); i++) {
      const s = this.shells.take();
      s.p.copy(this.rig.muzzle).lerp(this.rig.hands[0], 0.75);
      const out = 0.5 + Math.random() * 0.9;
      s.v.set(-Math.cos(yaw) * out + Math.random() * 0.4 - 0.2, 0.9 + Math.random() * 0.9, Math.sin(yaw) * out + Math.random() * 0.4 - 0.2);
      s.a = Math.random() * 6;
      s.w = 12 + Math.random() * 14;
      s.floor = p.grounded ? p.pos.y : p.pos.y - 30;
      s.life = 1.6;
    }
    this.spent = 0;
  }

  update(p: Player, f: PerformerFrame): void {
    const { sdt } = f;
    this.clock += sdt;
    this.strike(p);
    if (this.flash > 0) this.muzzle();
    this.bullets(p);
    this.drawCuts(sdt);
    this.casings(sdt);
    this.echoes(f);
    this.steps(p, sdt);
    this.gleam(p, sdt);
    this.frenzy(p, f);
    this.eyes();
    this.strips.flush();
    this.marks.flush();
    this.brass.flush();
  }

  /** Los tajos largos salen justo en el contacto. */
  private strike(p: Player): void {
    const def = p.attack;
    if (p.state !== 'ataque' || !def) return;
    if (p.attackSerial !== this.serial) (this.serial = p.attackSerial), (this.fired = 0);
    const next = def.hits[this.fired];
    if (!next || p.fsm.t <= ticks(next.from ?? def.startup)) return;
    if (def.weapon === 'penultima' && (p.sim.oni.on || (def.id === 'kcuatro' && this.fired))) this.oni?.swing();
    const far = FAR[def.id]?.[this.fired];
    this.fired++;
    if (!far) return;
    const { root, yaw } = this.rig;
    const [length, plane] = far;
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    this.a.set(root.x + s * length * 0.54, root.y + (plane ? 0.7 : 1.15), root.z + c * length * 0.54);
    this.slash(this.a, this.b.set(s, 0, c), length, 0.13, 0.24, SILVER);
    this.slash(this.a, this.b.set(s + c * 0.09, plane * 0.12, c - s * 0.09), length * 0.9, 0.09, 0.3, VIOLET, 0.015);
    if (!plane) return;
    // De pie: una línea que sube del suelo, y las chispas por donde lo raya.
    for (let i = 0; i < 4; i++) this.fx.particles.sparks(this.c.set(root.x + s * (1 + i), root.y + 0.06, root.z + c * (1 + i)), yaw, 2, 6, 1.4, SILVER, 0.034, 1);
  }

  /** El Oni: sale mientras Ina baja la cabeza y se queda hasta el final. */
  private frenzy(p: Player, f: PerformerFrame): void {
    const { rig } = this;
    if (p.state !== 'frenetismo') this.rising = -1;
    else if (this.rising >= 0) {
      const before = this.rising;
      this.rising += f.sdt;
      if (Math.floor(before * 8) !== Math.floor(this.rising * 8) && this.rising < 0.9) {
        // Anillos que se cierran sobre sus pies.
        this.a.copy(rig.root).setY(rig.root.y + 0.1);
        this.fx.particles.add('ring', this.a, { color: VIOLET, size: 5 * (1.1 - this.rising), grow: -0.7, max: 0.3, alpha: 0.45 });
      }
    }
    // Tras el pacto, también asoma lo que dura un golpe.
    const lent = p.state === 'ataque' && p.attack?.id === 'kcuatro';
    if (lent && this.oni && this.oni.k < 0.5) this.oni.k = 0.5;
    const on = p.sim.oni.out || this.rising > 0.22 || lent;
    // En la partida se modela al entrar, para que la aparición no dé un tirón; en los menús, solo si se enseña.
    if ((on || f.enemies !== undefined) && !this.oni) this.oni = new SpiritOni(this.scene);
    this.oni?.update(p, rig, on, f, this.arcs, { edge: SILVER, glow: DEEP });
    this.arcs.flush();
    if (p.sim.oni.on && f.sdt > 0 && Math.random() < 0.5) {
      const a = Math.random() * 6.28;
      this.a.set(rig.root.x + Math.sin(a) * 0.9, rig.root.y + 0.4 + Math.random() * 2, rig.root.z + Math.cos(a) * 0.9);
      this.fx.particles.add('spark', this.a, { v: this.b.set(0, 1.3 + Math.random(), 0), color: VIOLET, size: 0.04, max: 0.5, drag: 1 });
    }
  }

  /** Los ojos, tras los cristales: un punto que se alarga a los lados. */
  private eyes(): void {
    const { gleam, eyes, yaw } = this.rig;
    if (gleam < 0.02) return;
    this.b.set(Math.cos(yaw), 0, -Math.sin(yaw));
    for (const at of eyes) for (const [l, w, c] of [[0.075, 0.011, VIOLET], [0.018, 0.006, SILVER]] as const) {
      this.strips.begin();
      for (let i = 0; i <= 6; i++) {
        const u = i / 3 - 1;
        this.strips.to(this.a.copy(at).addScaledVector(this.b, u * l * gleam), this.b, w * gleam * (1 - u * u) + 0.0004, c, 0.85 * gleam);
      }
    }
  }

  private muzzle(): void {
    this.blast(this.rig.muzzle, this.rig.barrel, this.flash);
    this.flash = 0;
  }
  private blast(muzzle: Vector3, barrel: Vector3, k: number): void {
    const { particles } = this.fx;
    const yaw = Math.atan2(barrel.x, barrel.z);
    this.a.copy(muzzle).addScaledVector(barrel, 0.08);
    particles.add('star', this.a, { color: FIRE, size: 0.85 * k, grow: 0.4, max: 0.06, rot: Math.random() * 1.5, alpha: 0.4 + 0.6 * this.fx.flashScale });
    particles.sparks(this.a, yaw, Math.round(5 * k), 14, 0.5, FIRE, 0.03, 0.2);
    particles.puffs(this.a, 2, 0.04, 0.7, SMOKE, 0.2 * k, 0.12);
    this.slash(this.a.addScaledVector(barrel, 0.18 * k), barrel, 0.55 * k, 0.07 * k, 0.06, FIRE);
    this.fx.flare(this.a, FIRE, 30 * k, 0.09);
  }

  private bullets(p: Player): void {
    for (const w of p.sim.notes.items) {
      if (!w.hit.wave!.bullet) continue;
      const gone = Math.min(3, w.range - w.left);
      this.a.set(w.pos.x, w.pos.y, w.pos.z);
      this.b.set(this.a.x - Math.sin(w.yaw) * gone, this.a.y - w.rise * gone, this.a.z - Math.cos(w.yaw) * gone);
      this.beam(this.b, this.a, w.hit.wave!.pierce ? 0.1 : 0.055, SILVER, 1, 1);
    }
    for (const s of this.shots.items) {
      if (s.life <= 0) continue;
      this.beam(s.from, s.to, s.width * (0.4 + s.life * 0.6), VIOLET, s.life * s.life * 0.9, 0.35);
      s.life -= 0.14;
    }
  }
  /** Raya de `from` a `to`, que nace fina. */
  private beam(from: Vector3, to: Vector3, width: number, color: Color, a: number, tail: number): void {
    this.c.subVectors(to, from);
    this.strips.begin();
    for (let i = 0; i <= 4; i++) {
      const k = i / 4;
      this.strips.to(this.s.lerpVectors(from, to, k), this.c, width * (0.25 + 0.75 * k), color, a * (tail * k + (1 - tail) * Math.min(1, k * 4)));
    }
  }

  private drawCuts(dt: number): void {
    for (const c of this.cuts.items) {
      if (c.life <= 0) continue;
      if (c.wait > 0) {
        c.wait -= dt;
        continue;
      }
      const k = 1 - c.life / c.max;
      // Se abre de golpe y luego adelgaza hasta apagarse.
      const open = clamp(k * 6, 0.35, 1);
      const thin = (1 - k) ** 1.4;
      this.strips.begin();
      for (let i = 0; i <= 8; i++) {
        const u = i / 4 - 1;
        this.a.copy(c.p).addScaledVector(c.dir, u * c.length * 0.5 * open);
        this.strips.to(this.a, c.dir, c.width * (1 - u * u) * thin + 0.002, c.color, 1.2 * (1 - k * 0.5));
      }
      c.life -= dt;
    }
  }

  private casings(dt: number): void {
    for (const s of this.shells.items) {
      if (s.life <= 0) continue;
      s.life -= dt;
      s.v.y -= 16 * dt;
      s.p.addScaledVector(s.v, dt);
      if (s.p.y < s.floor + 0.012) {
        s.p.y = s.floor + 0.012;
        s.v.y = Math.abs(s.v.y) > 0.7 ? Math.abs(s.v.y) * 0.4 : 0;
        s.v.x *= 0.55;
        s.v.z *= 0.55;
        s.w *= 0.5;
      }
      s.a += s.w * dt;
      this.q.setFromAxisAngle(this.up, s.a * 0.4).multiply(this.rollQ.setFromAxisAngle(this.side, s.v.y === 0 ? Math.PI / 2 : s.a));
      this.brass.push('casquillo', this.m.compose(s.p, this.q, this.s.setScalar(Math.min(1, s.life * 4))));
    }
  }
  private readonly rollQ = new Quaternion();

  /** Ecos: agujas clavadas alrededor del cuerpo, tantas como balas ha encajado. Bajas, para no tapar el destello. */
  private echoes({ enemies = [], drawn }: PerformerFrame): void {
    for (const e of enemies) {
      if (!e.alive || !e.seals) continue;
      const at = drawn?.get(e.id) ?? e.pos;
      const full = e.seals >= ECO.max;
      const r = e.radius + 0.24;
      const beat = full ? 1 + 0.25 * Math.sin(this.clock * 16) : 1;
      for (let i = 0; i < e.seals; i++) {
        const a = (i / ECO.max) * Math.PI * 2 + this.clock * (full ? 2.4 : 0.9) + e.id;
        this.a.set(at.x + Math.sin(a) * r, at.y + e.height * (0.34 + 0.07 * (i % 2)), at.z + Math.cos(a) * r);
        this.q.setFromAxisAngle(this.up, a).multiply(this.rollQ.setFromAxisAngle(this.side, 0.5));
        this.marks.push(this.m.compose(this.a, this.q, this.s.set(0.045 * beat, 0.34 * beat, 0.045 * beat)), full ? SILVER : VIOLET, 1.25);
      }
    }
  }

  /** La esquiva y el salto del gancho: tres cintas violetas por donde ha pasado. */
  private steps(p: Player, dt: number): void {
    const { root, shoulders } = this.rig;
    if (this.dashLife > 0) {
      const on = p.state === 'esquiva';
      if (on && dt > 0) {
        this.dashN = Math.min(this.dash[0]!.length, this.dashN + 1);
        this.dash.forEach((l, i) => {
          const last = l.pop()!;
          l.unshift(last.set(root.x, root.y + lerp(0.3, shoulders.y - root.y, i / 2), root.z));
        });
      }
      this.dash.forEach((l, i) => this.ribbon(l, this.dashN, i === 1 ? 0.24 : 0.15, i === 1 ? DEEP : VIOLET, this.dashLife));
      if (!on) this.dashLife -= dt * 4.5;
    }
    const { leap } = this;
    if (leap.life <= 0) return;
    for (const [y, w, c] of [[0.35, 0.12, VIOLET], [0.95, 0.26, DEEP], [1.5, 0.12, VIOLET]] as const) {
      this.a.copy(leap.from).setY(leap.from.y + y);
      this.b.copy(leap.to).setY(leap.to.y + y);
      this.beam(this.a, this.b, w * leap.life, c, leap.life, 0.8);
    }
    leap.life -= dt * 3.4;
  }
  private ribbon(l: readonly Vector3[], n: number, width: number, color: Color, a: number): void {
    if (n < 2) return;
    this.strips.begin();
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      this.c.subVectors(l[Math.max(0, i - 1)]!, l[Math.min(n - 1, i + 1)]!);
      this.strips.to(l[i]!, this.c, width * (1 - k * 0.7), color, a * Math.min(1, k * 4) * (1 - k * 0.8));
    }
  }

  /** La boca de la vaina brilla: cargando, cada vez más; llena, un momento. Es cuando hay que soltar. */
  private gleam(p: Player, dt: number): void {
    this.shine = Math.max(0, this.shine - dt * 5);
    const k = Math.max(this.shine, p.charge > 0.05 && p.attack?.weapon === 'penultima' ? p.charge * 0.3 : 0);
    if (k <= 0.02) return;
    const at = this.rig.guardAt;
    for (const [tilt, l] of [[0.2, 0.9], [1.75, 0.55]] as const) {
      this.across(this.rig.yaw, tilt, this.b);
      this.strips.begin();
      for (let i = 0; i <= 6; i++) {
        const u = i / 3 - 1;
        this.strips.to(this.a.copy(at).addScaledVector(this.b, u * l * k), this.b, 0.045 * k * (1 - Math.abs(u)) + 0.001, SILVER, 1.3);
      }
    }
  }
}
