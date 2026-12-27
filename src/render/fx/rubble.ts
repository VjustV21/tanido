import { Color, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { clamp, type Vec3 } from '../../core/math';
import { Batches } from '../batch';
import { Geo } from '../geo';
import { stylized } from '../materials';
import { PAL } from '../palette';

const SCAR = new Color('#14131c');
const MAX_ROCKS = 90;
const MAX_SCARS = 6;
/** Segundos que tarda el suelo en olvidar un golpe, y los últimos en los que todo se hunde. */
const SCAR_LIFE = 5.5;
const FADE = 0.7;

interface Rock {
  p: Vector3;
  v: Vector3;
  q: Quaternion;
  axis: Vector3;
  spin: number;
  size: number;
  life: number;
  floor: number;
}
interface Scar {
  cracks: { m: Matrix4 }[];
  slabs: { m: Matrix4 }[];
  life: number;
}

/** Suelo roto: grietas oscuras, losas levantadas y cascotes que saltan, botan y se quedan un rato. */
export class Rubble {
  private readonly parts: Batches<'rock' | 'slab' | 'crack'>;
  private readonly rocks: Rock[] = [];
  private readonly scars: Scar[] = [];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly s = new Vector3();
  private readonly v = new Vector3();

  constructor(scene: Object3D) {
    const rock = new Geo().ico(0.5, 0, PAL.stoneLight, { vary: 0.25 });
    const slab = new Geo().box(1, 0.16, 0.8, PAL.stoneLight, { vary: 0.2 });
    const crack = new Geo().box(1, 0.012, 1, SCAR, { vary: 0 });
    this.parts = new Batches(scene, { rock: rock.build(), slab: slab.build(), crack: crack.build() }, stylized({ instanced: true, rim: 0.2 }), 320, false);
  }

  /** Un golpe contra el suelo: `radius` manda en lo que se abre y en lo que salta. Devuelve las grietas, por si alguien las enciende. */
  smash(at: Vec3, radius: number, yaw: number): Vector3[][] {
    const lines: Vector3[][] = [];
    const cracks: Scar['cracks'] = [];
    const slabs: Scar['slabs'] = [];
    const arms = Math.round(4 + radius);
    for (let i = 0; i < arms; i++) {
      let a = yaw + (i / arms) * Math.PI * 2 + (Math.random() - 0.5) * 0.7;
      let x = at.x;
      let z = at.z;
      const line = [new Vector3(x, at.y + 0.03, z)];
      const steps = 5;
      const len = (radius * (0.4 + Math.random() * 0.45)) / steps;
      for (let k = 0; k < steps; k++) {
        a += (Math.random() - 0.5) * 1.2;
        const nx = x + Math.sin(a) * len;
        const nz = z + Math.cos(a) * len;
        this.m.makeRotationY(a).setPosition((x + nx) / 2, at.y + 0.012, (z + nz) / 2);
        cracks.push({ m: this.m.clone().scale(this.s.set(0.11 * (1 - k / (steps + 0.6)) * (0.7 + radius * 0.12), 1, len * 1.16)) });
        x = nx;
        z = nz;
        line.push(new Vector3(x, at.y + 0.03, z));
      }
      lines.push(line);
    }
    for (let i = 0; i < Math.round(radius * 1.6); i++) {
      const a = Math.random() * 6.283;
      const r = radius * (0.16 + Math.random() * 0.22);
      const w = 0.2 + Math.random() * 0.16 + radius * 0.03;
      // Se levantan por el lado de dentro, como si el centro se hubiera hundido.
      this.q.setFromAxisAngle(this.v.set(Math.cos(a), 0, -Math.sin(a)), -0.25 - Math.random() * 0.4);
      this.m.compose(this.v.set(at.x + Math.sin(a) * r, at.y - 0.01, at.z + Math.cos(a) * r), this.q, this.s.set(w, w * 0.8, w));
      slabs.push({ m: this.m.clone().multiply(new Matrix4().makeRotationY(a)) });
    }
    if (this.scars.length >= MAX_SCARS) this.scars.shift();
    this.scars.push({ cracks, slabs, life: SCAR_LIFE });
    this.toss(at, Math.round(4 + radius * 3), radius * 0.35, 3.4 + radius * 0.7, 0.09 + radius * 0.012);
    return lines;
  }

  /** Cascotes sueltos. */
  toss(at: Vec3, n: number, spread: number, speed: number, size: number): void {
    for (let i = 0; i < n; i++) {
      if (this.rocks.length >= MAX_ROCKS) this.rocks.shift();
      const a = Math.random() * 6.283;
      const r = Math.sqrt(Math.random()) * spread;
      const out = speed * (0.25 + Math.random() * 0.6);
      this.rocks.push({
        p: new Vector3(at.x + Math.sin(a) * r, at.y + 0.08, at.z + Math.cos(a) * r),
        v: new Vector3(Math.sin(a) * out, speed * (0.6 + Math.random() * 0.75), Math.cos(a) * out),
        q: new Quaternion(), axis: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        spin: 6 + Math.random() * 14, size: size * (0.5 + Math.random() * 1.1), life: 1.5 + Math.random() * 1.3, floor: at.y,
      });
    }
  }

  update(dt: number): void {
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const o = this.rocks[i]!;
      if ((o.life -= dt) <= 0) {
        this.rocks[i] = this.rocks[this.rocks.length - 1]!;
        this.rocks.pop();
        continue;
      }
      o.v.y -= 24 * dt;
      o.p.addScaledVector(o.v, dt);
      const rest = o.floor + o.size * 0.3;
      if (o.p.y < rest && o.v.y < 0) {
        o.p.y = rest;
        o.v.set(o.v.x * 0.55, o.v.y < -2 ? -o.v.y * 0.34 : 0, o.v.z * 0.55);
        o.spin *= 0.45;
      }
      o.q.premultiply(this.q.setFromAxisAngle(o.axis, o.spin * dt));
      this.parts.push('rock', this.m.compose(o.p, o.q, this.s.setScalar(o.size * clamp(o.life / 0.35, 0, 1))));
    }
    for (let i = this.scars.length - 1; i >= 0; i--) {
      const o = this.scars[i]!;
      if ((o.life -= dt) <= 0) {
        this.scars.splice(i, 1);
        continue;
      }
      const k = clamp(o.life / FADE, 0, 1);
      // Se abre desde el centro y, al final, el suelo se cierra.
      const open = clamp((SCAR_LIFE - o.life) / 0.07, 0, 1);
      o.cracks.forEach((c, j) => {
        if ((j % 5) / 5 > open) return;
        this.parts.push('crack', this.m.copy(c.m).scale(this.s.set(k, 1, 1)));
      });
      for (const c of o.slabs) this.parts.push('slab', this.m.copy(c.m).scale(this.s.setScalar(k * open)));
    }
    this.parts.flush();
  }
}
