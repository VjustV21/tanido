import { BufferAttribute, BufferGeometry, DynamicDrawUsage, LineBasicMaterial, LineSegments, type Object3D } from 'three';
import { DEG } from '../core/math';
import { ticks } from '../core/time';
import type { HitShape } from '../sim/combat/types';
import type { Simulation } from '../sim/sim';

const MAX = 24000;
type RGB = readonly [number, number, number];
const HURT: RGB = [0.3, 0.9, 1];
const SAFE: RGB = [1, 1, 1];
const STRIKE: RGB = [1, 0.25, 0.15];
const READY: RGB = [1, 0.8, 0.2];

/** Dibuja los volúmenes reales que usa la simulación, no una aproximación. */
export class DebugDraw {
  private readonly pos = new Float32Array(MAX * 3);
  private readonly col = new Float32Array(MAX * 3);
  private readonly geo = new BufferGeometry();
  private readonly mesh: LineSegments;
  private n = 0;
  visible = false;

  constructor(scene: Object3D) {
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    this.geo.setAttribute('color', new BufferAttribute(this.col, 3).setUsage(DynamicDrawUsage));
    this.mesh = new LineSegments(this.geo, new LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.85 }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    scene.add(this.mesh);
  }

  private line(a: RGB, b: RGB, c: RGB): void {
    if (this.n + 2 > MAX) return;
    this.pos.set(a, this.n * 3);
    this.col.set(c, this.n++ * 3);
    this.pos.set(b, this.n * 3);
    this.col.set(c, this.n++ * 3);
  }
  private circle(x: number, y: number, z: number, r: number, c: RGB, from = 0, to = Math.PI * 2): void {
    const k = Math.max(4, Math.ceil(((to - from) / (Math.PI * 2)) * 24));
    for (let i = 0; i < k; i++) {
      const a = from + ((to - from) * i) / k;
      const b = from + ((to - from) * (i + 1)) / k;
      this.line([x + Math.sin(a) * r, y, z + Math.cos(a) * r], [x + Math.sin(b) * r, y, z + Math.cos(b) * r], c);
    }
  }
  private cylinder(x: number, y: number, z: number, r: number, h: number, c: RGB): void {
    this.circle(x, y + 0.02, z, r, c);
    this.circle(x, y + h, z, r, c);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      this.line([x + Math.sin(a) * r, y, z + Math.cos(a) * r], [x + Math.sin(a) * r, y + h, z + Math.cos(a) * r], c);
    }
  }
  private shape(s: HitShape, o: { x: number; y: number; z: number }, yaw: number, scale: number, c: RGB): void {
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const w = (x: number, y: number, z: number): RGB => [o.x + x * cos + z * sin, o.y + y, o.z - x * sin + z * cos];
    if (s.kind === 'arc') {
      const r = s.radius * scale;
      const h = Math.min(180, s.halfAngle) * DEG;
      for (const y of [Math.max(0.05, s.y0), s.y1]) {
        this.circle(o.x, o.y + y, o.z, r, c, yaw - h, yaw + h);
        if (s.halfAngle < 180) for (const k of [-h, h]) this.line(w(0, y, 0), w(Math.sin(k) * r, y, Math.cos(k) * r), c);
      }
    } else if (s.kind === 'sphere') {
      const r = s.radius * scale;
      const [x, y, z] = s.offset;
      for (const e of [-0.6, 0, 0.6]) {
        const p = w(x, y + e * r, z);
        this.circle(p[0], p[1], p[2], r * Math.sqrt(1 - e * e), c);
      }
    } else {
      const [hx, hy, hz] = s.half.map((v) => v * scale) as [number, number, number];
      const [x, y, z] = s.offset;
      const P = [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k) => w(x + i * hx, y + j * hy, z + k * hz))));
      for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const) this.line(P[a]!, P[b]!, c);
    }
  }

  update(sim: Simulation): void {
    this.mesh.visible = this.visible;
    if (!this.visible) return;
    this.n = 0;
    const p = sim.player;
    const safe = p.invuln > 0 || (p.state === 'esquiva' && p.fsm.t < ticks(200)) || (p.state === 'parada' && p.fsm.t < ticks(150));
    this.cylinder(p.pos.x, p.pos.y, p.pos.z, p.radius, p.height, safe ? SAFE : HURT);
    if (p.attack) {
      const reach = 1 + ((p.attack.charge?.radiusMul ?? 1) - 1) * p.charge;
      for (const h of p.attack.hits) {
        const from = ticks(h.from ?? p.attack.startup);
        const to = ticks(h.to ?? p.attack.startup + p.attack.active);
        if (p.fsm.t > from && p.fsm.t <= to) this.shape(h.shape, p.pos, p.yaw, reach, STRIKE);
        else if (p.fsm.t <= from) this.shape(h.shape, p.pos, p.yaw, reach, READY);
      }
    }
    for (const e of sim.enemies) {
      this.cylinder(e.pos.x, e.pos.y, e.pos.z, e.radius, e.height, HURT);
      if (e.state !== 'ataque' || !e.attack) continue;
      for (const s of e.attack.strikes) {
        if (e.fsm.t > ticks(s.to)) continue;
        this.shape(s.shape, e.pos, e.yaw, 1, e.fsm.t > ticks(s.from) ? STRIKE : READY);
      }
    }
    for (const d of sim.projectiles.items) {
      for (const e of [-0.6, 0, 0.6]) this.circle(d.pos.x, d.pos.y + e * d.radius, d.pos.z, d.radius * Math.sqrt(1 - e * e), d.friendly ? HURT : STRIKE);
    }
    this.geo.setDrawRange(0, this.n);
    this.geo.getAttribute('position').needsUpdate = true;
    this.geo.getAttribute('color').needsUpdate = true;
  }
}
