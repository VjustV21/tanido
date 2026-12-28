import { Color, Matrix4, OctahedronGeometry, Quaternion, RingGeometry, Vector3, type Object3D } from 'three';
import { clamp, lerp } from '../../../core/math';
import { ticks } from '../../../core/time';
import { attackById } from '../../../sim/combat/arsenal';
import { CHARACTERS } from '../../../sim/characters';
import type { SimEvent } from '../../../sim/events';
import type { Player } from '../../../sim/player/player';
import { Batches } from '../../batch';
import { ghostMaterial } from '../../bodyRig';
import type { Effects } from '../../fx/effects';
import { Pool } from '../../fx/particles';
import { Rubble } from '../../fx/rubble';
import { Strips } from '../../fx/strips';
import type { Flair } from '../../look';
import { PAL } from '../../palette';
import type { PerformerFrame } from '../../performer';
import { swordGeometry } from './parts';
import type { YugenRig } from './rig';

const JADE = new Color(0.28, 1.25, 0.85);
/** Polvo de losa: gris azulado, como la piedra de la sala. */
const DUST = PAL.stoneLight.clone().lerp(PAL.mist, 0.3);
const JADE_SOFT = new Color(0.14, 0.7, 0.5);
const GOLD = new Color(1.5, 1, 0.4);
const EMBER = new Color(1.1, 0.62, 0.22);
const DELAY = CHARACTERS.yugen.echo!.delay / 60;

/** Arco que se apaga hacia las puntas: el frente de una onda. */
const ARC = `varying vec4 vC; varying vec2 vUv; void main(){
  vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = abs(atan(p.y, p.x)) / 1.1;
  float w = pow(smoothstep(0.7, 0.97, r), 2.0) * smoothstep(1.0, 0.97, r) * smoothstep(1.0, 0.35, a);
  gl_FragColor = vec4(vC.rgb * w * vC.a, 1.0); }`;
const GLASS = `varying vec4 vC; varying vec2 vUv; void main(){ gl_FragColor = vec4(vC.rgb * vC.a * (0.35 + 0.9 * fract(vUv.x * 3.0 + vUv.y)), 1.0); }`;

/** Frente de onda suelto: avanza, crece y se apaga. */
interface Front {
  p: Vector3;
  yaw: number;
  pitch: number;
  speed: number;
  size: number;
  grow: number;
  life: number;
  max: number;
  color: Color;
  alpha: number;
}
interface Shard {
  p: Vector3;
  v: Vector3;
  q: Quaternion;
  spin: Vector3;
  size: number;
  life: number;
  max: number;
  gravity: number;
  floor: number;
  color: Color;
  wait: number;
}
interface Spiral {
  p: Vector3;
  t: number;
  radius: number;
  height: number;
  turns: number;
}
interface Crack {
  lines: Vector3[][];
  life: number;
}
/** Espadón espectral que cae sobre quien ha tocado una nota durante el Repique. */
interface Drop {
  p: Vector3;
  yaw: number;
  t: number;
}

/**
 * Lo que solo levanta Yugen: ondas, cintas, cristales, sellos y el espadón del Repique. Todo sale de la
 * campana del saxofón o de la hoja, y se apaga cerca de Yugen y a la altura de los avisos enemigos.
 */
export class YugenFlair implements Flair {
  private readonly arcs: Pool;
  private readonly glass: Pool;
  private readonly strips: Strips;
  private readonly spectre: Batches<'sword'>;
  private readonly rubble: Rubble;
  private readonly fronts: Front[] = [];
  private readonly shards: Shard[] = [];
  private readonly spirals: Spiral[] = [];
  private readonly cracks: Crack[] = [];
  private readonly drops: Drop[] = [];
  /** Rastro de cada onda en vuelo. */
  private readonly tails = new Map<number, { pts: Vector3[]; color: Color; dead: number; from: number }>();
  private readonly dash: Vector3[][] = [[], [], []];
  private dashLife = 0;
  private readonly past: { at: number; m: Matrix4; on: boolean }[] = [];
  private clock = 0;
  private ringing = false;
  private serial = -1;
  private fired = 0;
  private readonly m = new Matrix4();
  private readonly m2 = new Matrix4();
  private readonly q = new Quaternion();
  private readonly q2 = new Quaternion();
  private readonly s = new Vector3();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly c = new Vector3();
  private readonly d = new Vector3();
  private readonly up = new Vector3(0, 1, 0);
  private readonly turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2);

  constructor(scene: Object3D, private readonly fx: Effects, private readonly rig: YugenRig) {
    this.arcs = new Pool(scene, new RingGeometry(0.35, 0.5, 26, 1, -1.1, 2.2), ARC, 160, true);
    this.glass = new Pool(scene, new OctahedronGeometry(0.5), GLASS, 220, true);
    this.strips = new Strips(scene, 2600);
    this.rubble = new Rubble(scene);
    this.spectre = new Batches(scene, { sword: swordGeometry() }, ghostMaterial(), 5, false);
  }

  // --- Sucesos ----------------------------------------------------------------

  onEvent(e: SimEvent, p: Player): void {
    const { bell, bellDir } = this.rig;
    switch (e.type) {
      case 'waveOut':
        this.front(bell, e.yaw, 6, 0.5, 1.4, 0.16, GOLD, 0.7);
        break;
      case 'waveEnd':
        this.burst(this.b.set(e.pos.x, e.pos.y, e.pos.z), 4, 4, 0.5);
        break;
      case 'shock':
        if (p.attack?.weapon !== 'meridiana') break;
        // El suelo se abre, salta y empuja la vista hacia abajo.
        if (this.cracks.length > 5) this.cracks.shift();
        this.cracks.push({ lines: this.rubble.smash(e.pos, e.radius, this.rig.yaw), life: 1 });
        this.fx.particles.puffs(this.a.set(e.pos.x, e.pos.y, e.pos.z), Math.round(5 + e.radius * 2), e.radius * 0.3, 1.2 + e.radius * 0.5, DUST, 1 + e.radius * 0.12, 0.3);
        this.fx.jolt(this.rig.yaw, 0.85, 0.06 + e.radius * 0.028);
        break;
      case 'charge': {
        this.a.copy(this.rig.neck);
        this.fx.particles.add('ring', this.a, { color: e.full ? GOLD : JADE, size: 0.9 + (e.level ?? 1) * 0.45, max: 0.24, alpha: 0.8 });
        this.fx.particles.add('star', this.a, { color: e.full ? GOLD : JADE, size: 0.7 + (e.level ?? 1) * 0.35, max: 0.16, alpha: 0.6 * this.fx.flashScale + 0.2 });
        break;
      }
      case 'seal':
        this.a.set(e.pos.x, e.pos.y, e.pos.z);
        this.fx.particles.add('ring', this.a, { color: e.count >= 3 ? GOLD : JADE, size: 0.7 + e.count * 0.15, max: 0.2, alpha: 0.6 });
        break;
      case 'detonate': {
        this.a.set(e.pos.x, e.pos.y, e.pos.z);
        const n = e.count;
        // Un acorde: una voz por sello, cada una más ancha, y con tres, la rueda entera.
        for (let i = 0; i < n * 5; i++) this.front(this.a, e.yaw + (i / (n * 5)) * Math.PI * 2, 6 + n * 3, 0.6, 1 + n * 0.7, 0.2 + n * 0.05, i % 3 ? JADE : GOLD, 0.9);
        this.burst(this.a, 5 + n * 6, 7 + n * 2, 0.7 + n * 0.12);
        this.fx.particles.add('star', this.a, { color: n >= 3 ? GOLD : JADE, size: 1.4 + n * 0.7, grow: 0.8, max: 0.16, alpha: 0.35 + 0.5 * this.fx.flashScale });
        if (n > 1) this.fx.particles.add('ring', this.b.copy(this.a).setY(p.pos.y + 0.1), { color: n >= 3 ? GOLD : JADE, size: e.radius * 1.1, max: 0.36, alpha: 0.7 });
        break;
      }
      case 'parry':
        // Los anillos paran el golpe: se parte cristal de más.
        if (p.weapon === 'vigilia') this.burst(this.a.set(e.pos.x, e.pos.y, e.pos.z), 12, 7, 0.6);
        break;
      case 'dodge':
        this.dashLife = 1;
        for (const l of this.dash) l.length = 0;
        break;
      case 'hookGrab':
        this.a.set(e.pos.x, e.pos.y, e.pos.z);
        this.fx.particles.add('ring', this.a, { color: JADE, size: 1.3, max: 0.25, alpha: 0.8 });
        break;
      case 'hit':
        if (e.attack && attackById(e.attack).weapon === 'meridiana') this.impact(e);
        if (this.ringing && e.attack && p.sim.repique.active && e.reaction !== 'guardia' && this.rig.weapon === 'vigilia' && this.drops.length < 4) {
          this.drops.push({ p: new Vector3(e.pos.x, e.pos.y, e.pos.z), yaw: e.yaw, t: -(e.hitstop / 1000) });
        }
        break;
      case 'repique':
        if (e.on) for (let i = 0; i < 16; i++) this.front(this.a.set(e.pos.x, e.pos.y + 1.2, e.pos.z), (i / 16) * Math.PI * 2, 13, 0.8, 3, 0.4, i % 2 ? GOLD : JADE, 0.7);
        break;
      case 'swing':
        // Sale del pabellón un soplo: el aire que se ha tomado.
        if (e.weapon === 'vigilia') this.fx.particles.add('spark', bell, { v: bellDir.clone().multiplyScalar(3), color: JADE, size: 0.04, max: 0.2 });
    }
  }

  private front(p: Vector3, yaw: number, speed: number, size: number, grow: number, max: number, color: Color, alpha: number, pitch = 0): void {
    if (this.fronts.length > 90) this.fronts.shift();
    this.fronts.push({ p: p.clone(), yaw, pitch, speed, size, grow, life: max, max, color, alpha });
  }
  private shard(p: Vector3, v: Vector3, size: number, max: number, gravity: number, floor: number, color: Color, wait = 0): void {
    if (this.shards.length > 200) this.shards.shift();
    const r = (): number => Math.random() * 2 - 1;
    this.shards.push({ p: p.clone(), v, q: new Quaternion().setFromAxisAngle(this.d.set(r(), r(), r()).normalize(), Math.random() * 3), spin: new Vector3(r(), r(), r()).normalize(), size, life: max, max, gravity, floor, color, wait });
  }
  /** Cristal que salta en todas direcciones. */
  private burst(p: Vector3, n: number, speed: number, size: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const el = Math.random() * 1.2 - 0.2;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.shard(p, new Vector3(Math.sin(a) * Math.cos(el) * s, Math.sin(el) * s + 1.5, Math.cos(a) * Math.cos(el) * s), size * (0.1 + Math.random() * 0.12), 0.25 + Math.random() * 0.3, 18, -99, i % 4 ? JADE : GOLD);
    }
  }

  /** La vista se va con la hoja: hacia donde barría, y tanto como el golpe detiene el tiempo. */
  private impact(e: Extract<SimEvent, { type: 'hit' }>): void {
    const { sweep, yaw } = this.rig;
    const flat = Math.hypot(sweep.x, sweep.z);
    const down = clamp(-sweep.y / (flat + Math.abs(sweep.y) + 0.01), -1, 1);
    const force = e.reaction === 'guardia' ? 0.05 : 0.03 + e.hitstop * 0.0009;
    this.fx.jolt(flat > 1 ? Math.atan2(sweep.x, sweep.z) : yaw, down, force);
  }

  // --- Ataques: lo que sale justo en el contacto ---------------------------------

  private strike(id: string, k: number, p: Player): void {
    const { bell, yaw, root } = this.rig;
    const ahead = (d: number, y: number): Vector3 => this.b.set(root.x + Math.sin(yaw) * d, root.y + y, root.z + Math.cos(yaw) * d);
    const fan = (n: number, half: number, speed: number, size: number, grow: number, max: number, from = bell): void => {
      for (let i = 0; i < n; i++) this.front(from, yaw + (n > 1 ? (i / (n - 1)) * 2 - 1 : 0) * half, speed, size, grow, max, i % 2 ? GOLD : JADE, 0.85);
    };
    const wheel = (n: number, speed: number, grow: number, max: number, y: number): void => {
      for (let i = 0; i < n; i++) this.front(ahead(0.3, y), yaw + (i / n) * Math.PI * 2, speed, 0.7, grow, max, i % 2 ? GOLD : JADE, 0.75);
    };
    switch (id) {
      case 'v4':
        fan(7, 0.8, 26, 1, 2.4, 0.24);
        fan(4, 0.6, 17, 0.8, 1.8, 0.28);
        break;
      case 'vsoplo':
        fan(5, 1, 16, 0.6, 1.5, 0.15);
        fan(3, 0.6, 10, 0.5, 1.2, 0.16);
        break;
      case 'vh1':
        wheel(12, 20, 2.2, 0.27, 0.75);
        break;
      case 'vh2':
        wheel(14, 24, 2.8, 0.3, 0.9);
        wheel(8, 14, 2, 0.32, 0.5);
        this.burst(ahead(0.4, 0.4), 10, 9, 0.7);
        break;
      case 'vcontra':
        wheel(16, 26, 3.4, 0.3, 1.1);
        wheel(10, 15, 2.4, 0.36, 1.8);
        this.burst(ahead(0.6, 1.3), 22, 12, 0.9);
        break;
      case 'vlaunch':
      case 'vrelift': {
        const t = p.target?.alive ? p.target.pos : null;
        const at = id === 'vrelift' ? ahead(0, 0) : t ? this.b.set(t.x, root.y, t.z) : ahead(2, 0);
        this.spirals.push({ p: at.clone(), t: 0, radius: id === 'vrelift' ? 1.7 : 1.05, height: id === 'vrelift' ? 3.4 : 4.4, turns: 2.4 });
        break;
      }
      case 'varel':
        wheel(12, 18, 2, 0.26, 1.2);
        break;
      case 'va1':
        this.rain(p, 13, 3.2, 0.9);
        break;
      case 'va2':
        this.rain(p, 11 + k * 4, 3.4, 0.9);
        break;
      case 'va3':
        this.rain(p, 24, 3.2, 1.5);
        break;
      case 'vpica':
        wheel(10, 11, 1.6, 0.28, 0.9);
        this.rain(p, 16, 2.6, 1.2);
    }
  }

  /** Cristales que caen en abanico por delante, hasta el suelo que haya debajo. */
  private rain(p: Player, n: number, reach: number, size: number): void {
    const { root, yaw } = this.rig;
    const top = root.y + 3;
    const hit = p.sim.physics.raycast(root.x, root.y + 0.5, root.z, 0, -1, 0, 14);
    const floor = hit ? root.y + 0.5 - hit.dist : root.y - 8;
    for (let i = 0; i < n; i++) {
      const a = yaw + (Math.random() - 0.5) * 2;
      const r = 1.1 + Math.sqrt(Math.random()) * reach;
      this.a.set(root.x + Math.sin(a) * r, top + Math.random() * 1.2, root.z + Math.cos(a) * r);
      this.shard(this.a, new Vector3(Math.sin(yaw) * 2, -24 - Math.random() * 8, Math.cos(yaw) * 2), size * (0.1 + Math.random() * 0.08), 0.7, 0, floor, i % 4 ? JADE : GOLD, i * 0.006);
    }
  }

  // --- Cada cuadro ---------------------------------------------------------------

  update(p: Player, f: PerformerFrame): void {
    const { sdt } = f;
    this.clock += sdt;
    this.ringing = f.ringing ?? false;
    const def = p.attack;
    if (def && p.state === 'ataque') {
      if (p.attackSerial !== this.serial) {
        this.serial = p.attackSerial;
        this.fired = 0;
      }
      const next = def.hits[this.fired];
      if (next && p.fsm.t > ticks(next.from ?? def.startup)) this.strike(def.id, this.fired++, p);
    }
    this.waves(p, sdt);
    this.beam(p);
    this.lasso(p);
    this.dashTrail(p, sdt);
    this.ribbons();
    this.seals(f);
    this.loose(sdt);
    this.rubble.update(sdt);
    this.sword(p, sdt);
    this.arcs.flush();
    this.glass.flush();
    this.strips.flush();
    this.spectre.flush();
  }

  /** Arco de pie que mira a `yaw`: es lo que se ve de cada onda. */
  private arc(p: Vector3, yaw: number, pitch: number, size: number, tilt: number, color: Color, alpha: number): void {
    this.q.setFromAxisAngle(this.up, yaw).multiply(this.q2.setFromAxisAngle(this.s.set(1, 0, 0), pitch)).multiply(this.q2.setFromAxisAngle(this.s.set(0, 0, 1), tilt)).multiply(this.turn);
    // El centro queda detrás: el frente del arco está en `p`.
    this.d.set(-size * 0.45, 0, 0).applyQuaternion(this.q).add(p);
    this.arcs.push(this.m.compose(this.d, this.q, this.s.set(size, size, size)), color, alpha);
  }

  private waves(p: Player, dt: number): void {
    const seen = new Set<number>();
    for (const w of p.sim.notes.items) {
      seen.add(w.id);
      let t = this.tails.get(w.id);
      if (!t) this.tails.set(w.id, (t = { pts: [this.rig.bell.clone()], color: w.id % 3 ? JADE : GOLD, dead: 1, from: this.rig.bell.y - w.pos.y }));
      // Nace a la altura de la campana y baja en los primeros metros a la del golpe.
      const near = clamp(1 - (w.range - w.left) / 3, 0, 1);
      this.a.set(w.pos.x, w.pos.y + t.from * near * near, w.pos.z);
      const r = w.hit.wave!.radius;
      const born = clamp((w.range - w.left) / 1.6, 0.25, 1);
      const fade = clamp(w.left / 2.5, 0.2, 1);
      const pitch = -Math.atan(w.rise) * 0.6;
      // Tumbado y de pie: se lee como una media esfera desde cualquier ángulo.
      this.arc(this.a, w.yaw, pitch, r * 2.5 * born, Math.PI / 2, JADE, 1.1 * fade);
      this.arc(this.a, w.yaw, pitch, r * 2.1 * born, 0.35, GOLD, 0.7 * fade);
      this.b.set(this.a.x - Math.sin(w.yaw) * 0.45, this.a.y, this.a.z - Math.cos(w.yaw) * 0.45);
      this.arc(this.b, w.yaw, pitch, r * 1.8 * born, Math.PI / 2, JADE_SOFT, 1 * fade);
      if (dt > 0) {
        const s = Math.sin(this.clock * 34 + w.id * 2) * 0.16;
        t.pts.unshift(this.b.set(this.a.x + Math.cos(w.yaw) * s, this.a.y + Math.cos(this.clock * 34 + w.id * 2) * 0.16, this.a.z - Math.sin(w.yaw) * s).clone());
        if (t.pts.length > 9) t.pts.pop();
      }
    }
    for (const [id, t] of this.tails) if (!seen.has(id) && (t.dead -= dt * 8) <= 0) this.tails.delete(id);
  }

  private line(pts: readonly Vector3[], width: (k: number) => number, color: Color, alpha: (k: number) => number): void {
    this.strips.begin();
    const n = pts.length;
    if (n < 2) return;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      this.c.subVectors(pts[Math.max(0, i - 1)]!, pts[Math.min(n - 1, i + 1)]!);
      this.strips.to(pts[i]!, this.c, width(k), color, alpha(k));
    }
  }

  private ribbons(): void {
    for (const t of this.tails.values()) this.line(t.pts, (k) => 0.05 * (1 - k * 0.7), t.color, (k) => (1 - k) * 0.8 * t.dead);
    for (const c of this.cracks) {
      const heat = c.life * c.life;
      for (const l of c.lines) this.line(l, (k) => 0.075 * (1 - k * 0.8), heat > 0.5 ? GOLD : EMBER, (k) => heat * (1.1 - k * 0.6));
    }
    for (const s of this.spirals) {
      const head = clamp(s.t / 0.24, 0, 1);
      const out = clamp((0.55 - s.t) / 0.3, 0, 1);
      for (let r = 0; r < 3; r++) {
        this.strips.begin();
        const N = 26;
        for (let i = 0; i <= N; i++) {
          const k = (i / N) * head;
          const a = k * s.turns * Math.PI * 2 + (r / 3) * Math.PI * 2 - s.t * 5;
          const rad = s.radius * (0.75 + 0.35 * Math.sin(k * 3));
          this.a.set(s.p.x + Math.sin(a) * rad, s.p.y + 0.1 + k * s.height, s.p.z + Math.cos(a) * rad);
          this.c.set(Math.cos(a), 0.5, -Math.sin(a));
          this.strips.to(this.a, this.c, 0.05 + 0.05 * k, r === 1 ? GOLD : JADE, out * (0.35 + 0.65 * k) * (i === N ? 0.2 : 1));
        }
      }
    }
  }

  /** La nota larga: tres hebras trenzadas de la campana a donde llegue, con anillos que la recorren. */
  private beam(p: Player): void {
    if (!p.attack?.sustain || p.beam <= 0) return;
    const { bell, yaw, root } = this.rig;
    const len = p.beam - 0.5;
    const end = this.b.set(root.x + Math.sin(yaw) * p.beam, bell.y - 0.1, root.z + Math.cos(yaw) * p.beam).clone();
    const side = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const t = this.clock;
    const flat = new Vector3().subVectors(end, bell);
    const swell = 0.85 + Math.sin(t * 26) * 0.15;
    for (let r = 0; r < 4; r++) {
      this.strips.begin();
      const N = 28;
      for (let i = 0; i <= N; i++) {
        const k = i / N;
        const w = r === 3 ? 0 : (0.06 + 0.32 * Math.min(1, k * 3)) * swell;
        const a = k * len * 1.5 - t * 22 + (r / 3) * Math.PI * 2;
        this.a.lerpVectors(bell, end, k).addScaledVector(side, Math.sin(a) * w);
        this.a.y += Math.cos(a) * w;
        const edge = Math.min(1, k * 7) * (1 - k ** 6 * 0.5);
        this.strips.to(this.a, flat, r === 3 ? 0.15 * swell : 0.055, r === 1 ? GOLD : JADE, edge * (r === 3 ? 0.55 : 0.85));
      }
    }
    for (let i = 0; i < 5; i++) {
      const k = (t * 2.4 + i / 5) % 1;
      this.a.lerpVectors(bell, end, k);
      this.arc(this.a, yaw, 0, 0.8 + k * 0.8, Math.PI / 2 + i, i % 2 ? GOLD : JADE, Math.sin(k * Math.PI) * 0.7);
    }
    if (Math.random() < 0.5) this.fx.particles.sparks(end, yaw + Math.PI, 1, 7, 2.4, JADE, 0.04, 0.5);
  }

  /** Lazo de luz: dos hebras que se cruzan y un nudo que se cierra en lo que atrapa. */
  private lasso(p: Player): void {
    if (p.state !== 'gancho') return;
    const from = this.rig.hands[this.rig.weapon === 'meridiana' ? 1 : 0];
    const at = p.hookPoint();
    const t = p.fsm.t;
    const flying = p.hook?.mode === 'ir';
    const reach = flying ? 1 : clamp(t / 6, 0, 1);
    const { yaw } = this.rig;
    const goal = at ? this.b.set(at.x, at.y, at.z).clone() : from.clone().add(this.b.set(Math.sin(yaw) * 7, 0.6, Math.cos(yaw) * 7));
    const end = from.clone().lerp(goal, at ? reach : reach * clamp((16 - t) / 8, 0, 1));
    const along = end.clone().sub(from);
    const side = new Vector3(along.z, 0, -along.x).normalize();
    const slack = 0.1 + (1 - reach) * 0.45;
    for (let r = 0; r < 2; r++) {
      this.strips.begin();
      for (let i = 0; i <= 22; i++) {
        const k = i / 22;
        const a = k * 13 - this.clock * 18 + r * Math.PI;
        this.a.lerpVectors(from, end, k).addScaledVector(side, Math.sin(a) * slack * Math.sin(k * Math.PI));
        this.a.y += Math.cos(a) * slack * Math.sin(k * Math.PI);
        this.strips.to(this.a, along, 0.045, r ? GOLD : JADE, 1);
      }
    }
    this.strips.begin();
    const rad = at && reach >= 1 ? 0.34 : 0.22;
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      this.a.copy(end).addScaledVector(side, Math.sin(a) * rad);
      this.a.y += Math.cos(a) * rad;
      this.c.copy(side).multiplyScalar(Math.cos(a)).setY(-Math.sin(a));
      this.strips.to(this.a, this.c, 0.045, GOLD, 1);
    }
  }

  /** La esquiva deja tres cintas: a la altura de los hombros, la cintura y las rodillas. */
  private dashTrail(p: Player, dt: number): void {
    const on = p.state === 'esquiva';
    if (!on) this.dashLife = Math.max(0, this.dashLife - dt * 4);
    if (this.dashLife <= 0) return;
    const { root, shoulders } = this.rig;
    if (on && dt > 0) {
      this.dash.forEach((l, i) => {
        const h = lerp(0.35, shoulders.y - root.y, i / 2);
        l.unshift(new Vector3(root.x, root.y + h + Math.sin(this.clock * 30 + i * 2) * 0.05, root.z));
        if (l.length > 16) l.pop();
      });
    }
    this.dash.forEach((l, i) => this.line(l, (k) => 0.1 * (1 - k * 0.6), i === 1 ? GOLD : JADE, (k) => Math.min(1, k * 4) * (1 - k) * 0.6 * this.dashLife));
  }

  /** Sellos: esquirlas que giran a la cintura del enemigo. Bajas, para no tapar el destello. */
  private seals({ enemies = [], drawn }: PerformerFrame): void {
    for (const e of enemies) {
      if (!e.alive || !e.seals) continue;
      const at = drawn?.get(e.id) ?? e.pos;
      const full = e.seals >= 3;
      const r = e.radius + 0.3;
      for (let i = 0; i < e.seals; i++) {
        const a = this.clock * (full ? 5 : 2.6) + (i / e.seals) * Math.PI * 2 + e.id;
        this.a.set(at.x, at.y + e.height * 0.36 + Math.sin(a * 2 + i) * 0.05, at.z);
        this.q.setFromAxisAngle(this.up, a);
        // Arco tumbado alrededor del cuerpo, y un cristal en su centro.
        this.q2.setFromAxisAngle(this.s.set(1, 0, 0), -Math.PI / 2);
        this.arcs.push(this.m.compose(this.a, this.q2.premultiply(this.q), this.s.setScalar(r * 2.3)), full ? GOLD : JADE, 0.95);
        this.b.set(at.x + Math.cos(a) * r * 1.1, this.a.y, at.z - Math.sin(a) * r * 1.1);
        this.glass.push(this.m.compose(this.b, this.q, this.s.set(0.085, 0.2, 0.085)), full ? GOLD : JADE, 1.2);
      }
    }
  }

  private loose(dt: number): void {
    const drop = <T>(l: T[], i: number): void => {
      l[i] = l[l.length - 1]!;
      l.pop();
    };
    for (let i = this.fronts.length - 1; i >= 0; i--) {
      const o = this.fronts[i]!;
      if ((o.life -= dt) <= 0) {
        drop(this.fronts, i);
        continue;
      }
      const k = 1 - o.life / o.max;
      o.p.x += Math.sin(o.yaw) * o.speed * dt;
      o.p.z += Math.cos(o.yaw) * o.speed * dt;
      this.arc(o.p, o.yaw, o.pitch, o.size + o.grow * k, Math.PI / 2, o.color, o.alpha * (1 - k * k));
    }
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const o = this.shards[i]!;
      if (o.wait > 0) {
        o.wait -= dt;
        continue;
      }
      o.life -= dt;
      o.v.y -= o.gravity * dt;
      o.p.addScaledVector(o.v, dt);
      if (o.p.y < o.floor) {
        // Se rompe contra las losas.
        this.a.copy(o.p).setY(o.floor + 0.06);
        this.fx.particles.sparks(this.a, Math.random() * 6.28, 2, 5, 2, o.color, 0.035, 0.8);
        o.life = 0;
      }
      if (o.life <= 0) {
        drop(this.shards, i);
        continue;
      }
      const fall = o.gravity === 0;
      if (fall) this.q.setFromAxisAngle(this.up, this.clock * 9 + i);
      else this.q.copy(o.q).multiply(this.q2.setFromAxisAngle(o.spin, this.clock * 12));
      const k = fall ? 1 : o.life / o.max;
      this.glass.push(this.m.compose(o.p, this.q, this.s.set(o.size * k, o.size * (fall ? 5 : 2.4) * k, o.size * k)), o.color, fall ? 0.42 : 0.8);
    }
    for (let i = this.spirals.length - 1; i >= 0; i--) if ((this.spirals[i]!.t += dt) > 0.55) drop(this.spirals, i);
    for (let i = this.cracks.length - 1; i >= 0; i--) if ((this.cracks[i]!.life -= dt / 1.9) <= 0) drop(this.cracks, i);
  }

  /** El espadón del Repique: repite los tajos con retardo, o cae sobre quien ha tocado una nota. */
  private sword(p: Player, dt: number): void {
    const glow = (k: number): { r: number; g: number; b: number; boost: number } => ({ r: 0.42 * k, g: 0.75 * k, b: 0.5 * k, boost: 0 });
    if (!this.ringing) {
      this.past.length = 0;
    } else if (dt > 0) {
      this.past.push({ at: this.clock, m: this.rig.sword3(new Matrix4()), on: p.state === 'ataque' && this.rig.edged });
      while (this.past.length > 1 && this.past[1]!.at <= this.clock - DELAY) this.past.shift();
    }
    const ghost = this.past[0];
    if (ghost?.on && ghost.at <= this.clock - DELAY + 0.03) this.spectre.push('sword', ghost.m, glow(0.75));
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const o = this.drops[i]!;
      o.t += dt;
      if (o.t > DELAY + 0.22) {
        this.drops.splice(i, 1);
        continue;
      }
      const fall = clamp(o.t / DELAY, 0, 1);
      const k = o.t > DELAY ? 1 - (o.t - DELAY) / 0.22 : fall;
      if (k <= 0) continue;
      // De punta, desde arriba.
      this.a.set(o.p.x, o.p.y + 1.7 + (1 - fall ** 3) * 2.6, o.p.z);
      this.q.setFromAxisAngle(this.up, o.yaw).multiply(this.q2.setFromAxisAngle(this.s.set(0, 0, 1), Math.PI));
      this.spectre.push('sword', this.m2.compose(this.a, this.q, this.s.setScalar(0.95)), glow(k * 0.8));
    }
  }
}
