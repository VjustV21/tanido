import { Color, Euler, Matrix4, Quaternion, Vector3, type BufferGeometry, type Object3D } from 'three';
import { dissolveShadow } from '../materials';
import { Batches, type Flash } from '../batch';
import { Clay, ball, cord } from '../clay';
import { Geo, cached, madeOf } from '../geo';
import { wornMaterial } from '../world/material';

/** Gente que acompaña o mira: un cuerpo, una cabeza y dos brazos que se mueven. */
export interface Person {
  coat: Color;
  legs: Color;
  skin: Color;
  hair: Color;
  /** Anchura y altura, sobre un metro setenta. */
  wide?: number;
  tall?: number;
  /** Falda en vez de piernas. */
  skirt?: boolean;
  /** Sentado: piernas dobladas hacia delante. */
  sat?: boolean;
  /** Lo que se le añade a mano, en el espacio del cuerpo, de la cabeza (su base) o de la mano. */
  body?: (g: Geo) => void;
  head?: (g: Geo) => void;
  hand?: (g: Geo) => void;
}
const HIP = 0.92;
const NECK = 1.46;
const SHOULDER = [0.2, 1.38] as const;
const fine = { bevel: 0.004, crease: 1.1, worn: true };

function mold(o: Person): { body: BufferGeometry; head: BufferGeometry; arm: BufferGeometry } {
  const w = o.wide ?? 1;
  madeOf('cloth', o.coat, o.legs);
  const one = (cell: number, blend: number, lumps: Parameters<Clay['add']>[0]['lumps'], pins?: (g: Geo) => void): BufferGeometry => {
    const clay = new Clay(new Map([['x', new Matrix4()]])).add({ cell, blend, lumps });
    if (pins) {
      const g = new Geo(fine);
      pins(g);
      const b = g.build(true);
      if (b.getAttribute('position').count) clay.pin('x', b);
    }
    return clay.build().geometry;
  };
  const base = o.sat ? 0.5 : HIP;
  const up = base - HIP;
  const legs = o.skirt
    ? [cord('x', o.sat ? [[0, base + 0.06, 0, 0.17 * w], [0, base - 0.02, 0.3, 0.2 * w], [0, 0.1, 0.44, 0.22 * w]] : [[0, base + 0.04, 0, 0.15 * w], [0, 0.45, 0, 0.23 * w], [0, 0.08, 0, 0.31 * w]], o.legs, { k: 0.08 })]
    : [-1, 1].flatMap((s) => [
      cord('x', o.sat ? [[s * 0.09, base, 0, 0.095 * w], [s * 0.11, base - 0.02, 0.42, 0.075 * w], [s * 0.11, 0.08, 0.46, 0.055 * w]] : [[s * 0.085, base, 0, 0.1 * w], [s * 0.1, 0.48, 0.02, 0.075 * w], [s * 0.1, 0.08, 0, 0.055 * w]], o.legs, { k: 0.03 }),
      ball('x', [s * 0.105, 0.055, o.sat ? 0.53 : 0.06], [0.06, 0.055, 0.12], o.hair, { k: 0.02 }),
    ]);
  return {
    body: one(0.03, 0.06, [
      cord('x', [[0, base, 0, 0.15 * w], [0, base + 0.22, 0.01, 0.145 * w], [0, base + 0.42, 0, 0.165 * w]], o.coat, { flat: 0.78 }),
      cord('x', [[-SHOULDER[0] * w, SHOULDER[1] + up, 0, 0.075], [SHOULDER[0] * w, SHOULDER[1] + up, 0, 0.075]], o.coat, { k: 0.07 }),
      cord('x', [[0, NECK - 0.06 + up, 0, 0.055], [0, NECK + 0.05 + up, 0.01, 0.05]], o.skin, { k: 0.02 }),
      ...legs,
    ], o.body && ((g) => o.body!(g))),
    head: one(0.019, 0.03, [
      ball('x', [0, 0.14, 0], [0.095, 0.125, 0.108], o.skin),
      ball('x', [0, 0.12, 0.112], [0.018, 0.024, 0.022], o.skin, { k: 0.015 }),
      ...[-1, 1].map((s) => ball('x', [s * 0.036, 0.158, 0.098], [0.013, 0.013, 0.012], new Color('#1b1520'), { k: 0.001 })),
      ball('x', [0, 0.185, -0.025], [0.106, 0.108, 0.104], o.hair, { k: 0.008 }),
    ], o.head && ((g) => o.head!(g))),
    arm: one(0.024, 0.03, [
      cord('x', [[0, 0, 0, 0.066], [0, -0.28, 0, 0.052], [0, -0.3, 0.02, 0.05], [0, -0.52, 0.14, 0.04]], o.coat),
      ball('x', [0, -0.57, 0.17], [0.04, 0.05, 0.045], o.skin, { k: 0.012 }),
    ], o.hand && ((g) => o.hand!(g))),
  };
}

/** Postura: brazos (cabeceo y apertura de cada uno), tronco y cabeza, en radianes. */
export interface Gesture { r?: number; l?: number; ro?: number; lo?: number; lean?: number; roll?: number; nod?: number; look?: number; sink?: number }

export class Folk<K extends string> {
  private readonly parts: Batches<string>;
  private readonly m = new Matrix4();
  private readonly root = new Matrix4();
  private readonly t = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  constructor(parent: Object3D, key: string, private readonly cast: Record<K, Person>, cap = 8) {
    const geos = cached(`gente-${key}`, () => Object.fromEntries((Object.keys(cast) as K[]).flatMap((k) => {
      const { body, head, arm } = mold(cast[k]);
      return [[`${k}-body`, body], [`${k}-head`, head], [`${k}-arm`, arm]];
    })));
    this.parts = new Batches<string>(parent, geos, wornMaterial({ rim: 0.55, dissolve: true }), cap, true, dissolveShadow());
  }
  draw(k: K, at: Vector3 | { x: number; y: number; z: number }, yaw: number, g: Gesture = {}, flash?: Flash): void {
    const p = this.cast[k];
    const [w, h] = [p.wide ?? 1, p.tall ?? 1];
    const up = p.sat ? 0.5 - HIP : 0;
    this.root.compose(this.v.set(at.x, at.y - (g.sink ?? 0), at.z), this.q.setFromEuler(this.e.set(0, yaw, 0)), this.s.setScalar(h)).multiply(this.at(0, 0, 0, g.lean ?? 0, 0, g.roll ?? 0));
    this.parts.push(`${k}-body`, this.root, flash);
    this.parts.push(`${k}-head`, this.m.copy(this.root).multiply(this.at(0, NECK + 0.02 + up, 0.01, (g.nod ?? 0) - (g.lean ?? 0) * 0.6, g.look ?? 0, 0)), flash);
    for (const s of [-1, 1]) this.parts.push(`${k}-arm`, this.m.copy(this.root).multiply(this.at(s * (SHOULDER[0] * w + 0.045), SHOULDER[1] + up, 0, -((s < 0 ? g.r : g.l) ?? 0.05), 0, s * ((s < 0 ? g.ro : g.lo) ?? 0.12))), flash);
  }
  flush(): void {
    this.parts.flush();
  }
  private at(x: number, y: number, z: number, rx: number, ry: number, rz: number): Matrix4 {
    return this.t.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), this.s.setScalar(1));
  }
}
