import { BufferAttribute, BufferGeometry, Color, Matrix4 } from 'three';
import { Clay, ball, cord, type Mass } from '../../clay';
import { Geo } from '../../geo';

/** Piezas de un gato. Las patas y los tramos de cola se repiten. */
export const CAT_PARTS = ['cuerpo', 'cabeza', 'pata', 'cola', 'parpado'] as const;
export type CatPart = (typeof CAT_PARTS)[number];
/** Medidas a escala 1, en metros: del suelo a la cadera, y dónde va cada pieza en el cuerpo. */
export const CAT = {
  leg: 0.148, neck: [0, 0.05, 0.175], front: [0.041, -0.02, 0.115], rear: [0.044, -0.012, -0.125], tail: [0, 0.028, -0.178], link: 0.088, eye: [0.032, 0.018, 0.0635],
} as const;

const c = (hex: string): Color => new Color(hex);
const FUR = {
  orange: c('#e8893a'), stripe: c('#a9501c'), cream: c('#ffe6c2'), black: c('#231f2b'), soot: c('#3a3444'), white: c('#fff6ea'),
  sand: c('#ecd7b4'), cocoa: c('#5b3d30'), nose: c('#d98383'), rose: c('#c98a86'),
};
const EYES = [c('#9fe04a'), c('#ffc53a'), c('#8fd06a'), c('#6fc4ff')] as const;
const clamp01 = (k: number): number => Math.min(1, Math.max(0, k));
const mix = (a: Color, b: Color, k: number): Color => a.clone().lerp(b, clamp01(k));

/** Color de cada punto según el pelaje: atigrado naranja, negro con calcetines, tricolor y siamés. */
const COATS: readonly ((part: CatPart, x: number, y: number, z: number) => Color)[] = [
  (part, x, y, z) => {
    if (part === 'pata') return y < -0.115 ? FUR.cream : mix(FUR.orange, FUR.stripe, Math.sin(y * 110) * 4 - 2.4);
    if (part === 'cola') return mix(FUR.orange, FUR.stripe, Math.sin(y * 142) * 5 - 1);
    if (part === 'cabeza') {
      if (y < -0.012 && z > 0.02) return FUR.cream;
      return mix(FUR.orange, FUR.stripe, y > 0.026 && Math.abs(x) < 0.04 ? Math.cos(x * 175) * 5 - 1.6 : Math.sin(y * 150) * 4 - 3);
    }
    return y < -0.028 ? FUR.cream : mix(FUR.orange, FUR.stripe, Math.sin(z * 98 + Math.abs(x) * 22) * 5 - 1.4);
  },
  (part, x, y, z) => {
    if (part === 'pata') return y < -0.092 ? FUR.white : FUR.black;
    if (part === 'cola') return FUR.black;
    if (part === 'cabeza') return y < -0.014 && z > 0.034 ? FUR.white : Math.abs(x) < 0.011 && z > 0.03 && y < 0.03 ? FUR.white : FUR.black;
    return z > 0.09 && y < 0.02 && Math.abs(x) < 0.045 ? FUR.white : mix(FUR.black, FUR.soot, y * 9);
  },
  (part, x, y, z) => {
    if (part === 'cola') return FUR.black;
    if (part === 'pata') return y > -0.05 ? FUR.orange : FUR.white;
    if (part === 'cabeza') return y < -0.004 && z > 0.02 ? FUR.white : x > 0.01 ? FUR.orange : x < -0.012 ? FUR.black : FUR.white;
    const n = Math.sin(z * 31 + x * 26) + Math.sin(z * 17 - x * 40 + 1.3) * 0.8;
    return y < -0.03 ? FUR.white : n > 0.65 ? FUR.orange : n < -0.55 ? FUR.black : FUR.white;
  },
  (part, x, y, z) => {
    if (part === 'pata') return mix(FUR.sand, FUR.cocoa, (-0.05 - y) * 18);
    if (part === 'cola') return FUR.cocoa;
    if (part === 'cabeza') return mix(FUR.sand, FUR.cocoa, Math.max((z - 0.028) * 34, (y - 0.052) * 50) - Math.abs(x) * 3);
    return mix(FUR.sand, FUR.cocoa, Math.abs(z) * 7 - 1.05);
  },
];

const SHAPES: Record<CatPart, Mass> = {
  cuerpo: {
    cell: 0.0165, blend: 0.03,
    lumps: [
      cord('x', [[0, 0, -0.13, 0.064], [0, 0.016, -0.05, 0.063], [0, 0.008, 0.05, 0.066], [0, 0.012, 0.12, 0.06]], FUR.sand),
      cord('x', [[0, 0.014, 0.12, 0.05], [0, 0.046, 0.172, 0.042]], FUR.sand),
      // Ancas.
      ...[-1, 1].map((s) => ball('x', [s * 0.036, -0.012, -0.122], [0.036, 0.056, 0.052], FUR.sand)),
    ],
  },
  cabeza: {
    cell: 0.012, blend: 0.016,
    lumps: [
      ball('x', [0, 0.01, 0.01], [0.077, 0.066, 0.064], FUR.sand),
      ...[-1, 1].map((s) => ball('x', [s * 0.02, -0.02, 0.06], [0.028, 0.021, 0.024], FUR.sand)),
      ...[-1, 1].map((s) => cord('x', [[s * 0.045, 0.046, 0, 0.026], [s * 0.057, 0.08, -0.004, 0.015], [s * 0.065, 0.108, -0.006, 0.004]], FUR.sand, { flat: 0.6, k: 0.012 })),
    ],
  },
  pata: { cell: 0.0125, blend: 0.012, lumps: [cord('x', [[0, 0.012, 0, 0.029], [0, -0.06, 0.004, 0.021], [0, -0.122, -0.002, 0.0175]], FUR.sand), ball('x', [0, -0.131, 0.014], [0.023, 0.0165, 0.03], FUR.sand)] },
  parpado: { cell: 0.0075, blend: 0.004, lumps: [ball('x', [0, 0, 0], [0.0215, 0.0215, 0.0135], FUR.sand)] },
  cola: { cell: 0.0125, blend: 0.008, lumps: [cord('x', [[0, 0, 0, 0.0165], [0, CAT.link, 0, 0.0155]], FUR.sand)] },
};

/** Ojos, hocico y bigotes: lo duro de la cara. */
function face(): BufferGeometry {
  const g = new Geo({ bevel: 0, crease: 1.2 });
  for (const s of [-1, 1]) {
    g.ico(0.0165, 2, EYES[0], { at: [s * 0.032, 0.018, 0.0635], scale: [1, 1.12, 0.6], rot: [0, s * 0.42, 0], glow: 0.55 });
    g.ico(0.007, 1, FUR.black, { at: [s * 0.0345, 0.018, 0.0738], scale: [0.62, 1.7, 0.6], rot: [0, s * 0.42, 0] });
    for (const k of [-1, 0, 1]) g.box(0.052, 0.0013, 0.0013, FUR.white, { at: [s * 0.056, -0.018 + k * 0.008, 0.069], rot: [0, s * 0.5, s * k * 0.2] });
    g.cone(0.0125, 0.03, 4, FUR.rose, { at: [s * 0.0585, 0.077, 0.0065], scale: [1, 1, 0.3], rot: [-0.1, 0, -s * 0.24] });
  }
  g.ico(0.0088, 1, FUR.nose, { at: [0, -0.006, 0.085], scale: [1.2, 0.8, 0.8] });
  return g.build(true);
}

/** El borde del párpado: cerrado, es una raya; a medio bajar, el ceño. */
function lash(): BufferGeometry {
  const g = new Geo({ bevel: 0, crease: 1.2 });
  g.box(0.037, 0.0052, 0.008, FUR.black, { at: [0, -0.0125, 0.0095] });
  return g.build(true);
}

export type CatGeos = Record<`${CatPart}${number}`, BufferGeometry>;
/** Cuatro pelajes sobre una sola malla: comparten vértices, normales e índices, y solo cambia el color. */
export function buildCats(): CatGeos {
  const out = {} as CatGeos;
  for (const part of CAT_PARTS) {
    const clay = new Clay(new Map([['x', new Matrix4()]])).add(SHAPES[part]);
    if (part === 'cabeza') clay.pin('x', face());
    if (part === 'parpado') clay.pin('x', lash());
    const { geometry: g } = clay.build();
    const [p, glow, base] = [g.getAttribute('position'), g.getAttribute('glow'), g.getAttribute('color')];
    // Lo que el modelado oscurece en los pliegues se conserva: es proporción sobre el color de partida.
    const own = (i: number): number => base.getX(i) / FUR.sand.r;
    const furry = (i: number): boolean => Math.abs(base.getX(i) / FUR.sand.r - base.getZ(i) / FUR.sand.b) < 0.02 && Math.abs(base.getX(i) / FUR.sand.r - base.getY(i) / FUR.sand.g) < 0.02;
    COATS.forEach((paint, k) => {
      const tint = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const col = glow.getX(i) > 0 ? EYES[k]! : furry(i) ? (part === 'parpado' ? paint('cabeza', CAT.eye[0], 0.02, 0.05) : paint(part, p.getX(i), p.getY(i), p.getZ(i))).clone().multiplyScalar(own(i)) : new Color(base.getX(i), base.getY(i), base.getZ(i));
        col.toArray(tint, i * 3);
      }
      const q = new BufferGeometry();
      for (const name of ['position', 'normal', 'glow', 'kind']) q.setAttribute(name, g.getAttribute(name));
      q.setAttribute('color', new BufferAttribute(tint, 3));
      q.setIndex(g.index);
      out[`${part}${k}`] = q;
    });
  }
  return out;
}
