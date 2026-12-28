import { CatmullRomCurve3, Matrix4, TubeGeometry, Vector3, type BufferGeometry, type Color } from 'three';
import { Geo, WROUGHT } from '../../geo';
import { looseHand } from './body';
import { TONE } from './tones';

/** Del agarre a cada punta. */
export const BAR = { top: 1.0, end: -0.36, r: 0.0215 } as const;

/** La Barra: un tubo de metal. Recto en general, con sus abolladuras y su óxido. */
function barra(): BufferGeometry {
  const g = new Geo({ ...WROUGHT, crease: 0.9, wear: 0.5, seed: 12 });
  const rows = Array.from({ length: 40 }, (_, i) => {
    const y = BAR.top - (i / 39) * (BAR.top - BAR.end);
    // Tres golpes gordos: ahí el tubo se aplasta.
    const bump = [0.82, 0.55, -0.2].reduce((s, at, k) => s + [0.0062, 0.0045, 0.004][k]! * Math.exp(-(((y - at) / 0.035) ** 2)), 0);
    return [BAR.r - bump, y] as const;
  });
  g.shell([[BAR.r - 0.006, BAR.top - 0.03], [BAR.r - 0.0055, BAR.top], ...rows, [BAR.r - 0.0055, BAR.end], [BAR.r - 0.006, BAR.end + 0.03]], 14, TONE.metal, { dent: 0.014 }, { vary: 0.04 });
  // Rebaba en las dos bocas: la cortaron con prisa.
  for (const [y, s] of [[BAR.top, 1], [BAR.end, -1]] as const) g.shell([[BAR.r - 0.004, 0.004], [BAR.r + 0.0025, 0.002], [BAR.r + 0.002, -0.012], [BAR.r - 0.002, -0.014]], 14, TONE.metal, { dent: 0.12 }, { at: [0, y, 0], rot: [s > 0 ? 0 : Math.PI, 0, 0] });
  return rusty(g.build(true));
}
/** Óxido a manchas, más hacia las puntas y en las abolladuras. */
function rusty(g: BufferGeometry): BufferGeometry {
  const [p, c] = [g.getAttribute('position'), g.getAttribute('color')];
  const mix = TONE.metal.clone();
  const kind = g.getAttribute('kind');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(x, z);
    const n = Math.sin(y * 23 + Math.sin(a * 2 + y * 9) * 1.6) + 0.7 * Math.sin(y * 51 - a * 3) + 0.45 * Math.sin(y * 117 + a * 5);
    const ends = Math.max(0, Math.abs(y - 0.32) - 0.5) * 4.5;
    const k = Math.min(1, Math.max(0, (n - 0.15 + ends) * 1.5)) * 0.92;
    mix.setRGB(c.getX(i), c.getY(i), c.getZ(i)).lerp(TONE.rust, k);
    c.setXYZ(i, mix.r, mix.g, mix.b);
    // El óxido no brilla: la cara entera deja de ser metal.
    if (i % 3 === 0 && k > 0.45) for (let j = 0; j < 3; j++) kind.setX(i + j, -1);
  }
  return g;
}

/** Largo de la espiga de punta a punta, sin las barbas. */
export const SPIKE = 0.98;
/** Por dónde pasa el tallo a una altura: se vence hacia +Z con el peso del grano. */
const bend = (y: number): Vector3 => new Vector3(0.012 * Math.sin(y * 5), y, 0.27 * (Math.max(0, y) / SPIKE) ** 2.3);

/** El Trigo: tallo largo y flexible, la espiga en dos hileras y las barbas al viento. */
function trigo(): BufferGeometry {
  const g = new Geo({ ...WROUGHT, bevel: 0.001, crease: 0.9, wear: 0.1, seed: 4 });
  // Cede cada vez más hacia la punta: el tallo se cimbrea entero, sin quebrarse.
  const soft = (_x: number, y: number): readonly [number, number, number] => [(Math.max(0, y) / SPIKE) ** 2, 0, 0];
  const add: Geo['add'] = (src, c, p = {}) => g.add(src, c, { ...p, soft });
  const stem = (from: number, to: number, r: number, c: Color): void => {
    const pts = Array.from({ length: 9 }, (_, i) => bend(from + ((to - from) * i) / 8));
    add(new TubeGeometry(new CatmullRomCurve3(pts), 20, r, 7, false), c, { vary: 0.08 });
  };
  stem(-0.12, 0.42, 0.0078, TONE.stalk);
  stem(0.4, SPIKE - 0.02, 0.0062, TONE.stalk);
  for (const y of [0.12, 0.41]) g.ico(0.0112, 1, TONE.stalk, { soft, at: bend(y).toArray(), scale: [1, 1.3, 1] });
  // Hoja larga, retorcida, que nace del segundo nudo.
  const leaf = [[0, 0.41, 0.036], [0.05, 0.5, 0.075], [0.13, 0.56, 0.1], [0.21, 0.54, 0.105]] as const;
  const blade = new TubeGeometry(new CatmullRomCurve3(leaf.map((q) => new Vector3(...q))), 14, 0.011, 6, false);
  add(blade, TONE.stalk, { scale: [1, 1, 0.42], at: [0, 0, 0.022], vary: 0.1 });

  const [m, up, side] = [new Matrix4(), new Vector3(), new Vector3()];
  const ROWS = 11;
  for (let i = 0; i < ROWS; i++) {
    const y = 0.7 + (i / (ROWS - 1)) * (SPIKE - 0.7);
    const at = bend(y);
    up.copy(bend(y + 0.01)).sub(at).normalize();
    const fat = Math.sin(((i + 1.6) / (ROWS + 1.4)) * Math.PI) ** 0.5;
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI / 2) + (i % 2) * 0.5;
      side.set(Math.cos(a), 0, Math.sin(a));
      side.addScaledVector(up, -side.dot(up)).normalize();
      const from = at.clone().addScaledVector(side, 0.0135 * fat);
      const dir = up.clone().addScaledVector(side, 0.42).normalize();
      m.makeBasis(new Vector3().crossVectors(dir, side.clone().addScaledVector(dir, -side.dot(dir)).normalize()), dir, side.clone().addScaledVector(dir, -side.dot(dir)).normalize());
      const grain = new Geo().ico(1, 1, TONE.grain).build().scale(0.0125 * fat, 0.024, 0.0105 * fat).applyMatrix4(m).translate(from.x, from.y, from.z);
      add(grain, i % 3 === 1 ? TONE.stalk : TONE.grain, { vary: 0.14 });
      const long = 0.15 + 0.05 * Math.sin(i * 2.1 + k);
      const tip = from.clone().addScaledVector(dir, long).addScaledVector(up, 0.02);
      const mid = from.clone().addScaledVector(dir, long * 0.5).addScaledVector(up, 0.018);
      add(whisker(from, mid, tip), TONE.awn);
    }
  }
  return g.build(true);
}
const whisker = (a: Vector3, b: Vector3, c: Vector3): BufferGeometry => {
  const steps = 5;
  const curve = new CatmullRomCurve3([a, b, c]);
  const g = new TubeGeometry(curve, steps, 0.0021, 3, false);
  const p = g.getAttribute('position');
  for (let i = 0; i <= steps; i++) for (let j = 0; j <= 3; j++) {
    const q = i * 4 + j;
    const o = curve.getPointAt(i / steps);
    const k = 1 - 0.8 * (i / steps);
    p.setXYZ(q, o.x + (p.getX(q) - o.x) * k, o.y + (p.getY(q) - o.y) * k, o.z + (p.getZ(q) - o.z) * k);
  }
  return g;
};

export const buildParts = () => ({ barra: barra(), trigo: trigo(), manoR: looseHand(-1), manoL: looseHand(1) });
