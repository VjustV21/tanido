import { BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { ball, cord, rows, trunk, type Lump, type Mass, type Slice } from '../../clay';
import { Geo, madeOf } from '../../geo';
import { SEWN, type P3 } from '../yugen/body';
import { clamp01, curve } from './coat';
import { TONE } from './tones';

const BOTH = [-1, 1] as const;
const RAD = Math.PI / 180;
const FACE: readonly Slice[] = [
  { y: -0.053, rx: 0.03, rz: 0.027, z: 0.063 }, { y: -0.037, rx: 0.054, rz: 0.051, z: 0.044 }, { y: -0.006, rx: 0.072, rz: 0.079, z: 0.024 }, { y: 0.036, rx: 0.083, rz: 0.097, z: 0.01 },
  { y: 0.085, rx: 0.089, rz: 0.106, z: 0.003 }, { y: 0.135, rx: 0.09, rz: 0.106, z: 0 }, { y: 0.175, rx: 0.076, rz: 0.088, z: -0.004 }, { y: 0.196, rx: 0.046, rz: 0.052, z: -0.008 },
];
const at = (y: number, k: 'rx' | 'rz' | 'z'): number => curve(FACE.map((c) => [c.y, c[k] ?? 0] as const), y);
const over = (y: number, lift: number): Slice => ({ y, rx: at(y, 'rx') + lift, rz: at(y, 'rz') + lift, z: at(y, 'z') });
/** Dónde está la piel, vista de frente. */
const skinAt = (x: number, y: number): number => at(y, 'z') + at(y, 'rz') * Math.sqrt(Math.max(0, 1 - (x / at(y, 'rx')) ** 2));
const around = (x: number, z: number): number => Math.abs(Math.atan2(x, z)) / RAD;

/** De la piel al rapado, en tonos contados: cada uno tiene que saber que es piel. */
const FADE = Array.from({ length: 12 }, (_, i) => TONE.skin.clone().lerp(TONE.shaved, i / 11));
madeOf('skin', ...FADE);
/** Nuca y sienes rapadas: la piel se oscurece desde la gorra hacia abajo, con el borde difuminado. */
const complexion = (x: number, y: number, z: number): Color => {
  const k = clamp01((y - curve([[84, 0.13], [92, 0.085], [104, 0.05], [122, 0.018], [180, 0]], around(x, z))) / 0.014);
  return FADE[Math.round(k * (FADE.length - 1))]!;
};
/** Centro de cada ojo y radio del globo. */
export const EYES: P3 = [0.036, 0.0805, 0.0895];
const EYE = (s: number): P3 => [s * EYES[0], EYES[1], EYES[2]];
const headMass = (): Mass => ({
  cell: 0.0058, blend: 0.012, grip: 0.02,
  lumps: [
    trunk('head', FACE, complexion, { square: 0.96 }),
    trunk('chest', rows([[0.52, 0.062], [0.58, 0.051], [0.64, 0.048], [0.69, 0.048]]), TONE.skin, { k: 0.02 }),
    ...BOTH.map((s) => ball('head', [s * 0.05, 0.041, 0.068], [0.03, 0.024, 0.026], TONE.skin, { k: 0.024, turn: s * 0.35 })),
    ball('head', [0, -0.037, 0.079], [0.022, 0.015, 0.017], TONE.skin, { k: 0.016 }),
    cord('head', [[-0.056, 0.105, 0.08, 0.0085], [-0.03, 0.108, 0.0965, 0.0095], [0, 0.105, 0.1005, 0.008], [0.03, 0.108, 0.0965, 0.0095], [0.056, 0.105, 0.08, 0.0085]], TONE.skin),
    cord('head', [[0, 0.1, 0.102, 0.0074], [0, 0.074, 0.1145, 0.0086], [0, 0.052, 0.1235, 0.0102]], TONE.skin, { k: 0.01 }),
    ...BOTH.map((s) => ball('head', [s * 0.0112, 0.0488, 0.1135], [0.0082, 0.007, 0.0098], TONE.skin, { k: 0.006 })),
    ...BOTH.map((s) => ball('head', [s * 0.09, 0.062, -0.004], [0.0085, 0.027, 0.0175], TONE.skin, { k: 0.007, turn: s * 0.2 })),
  ],
  carve: [
    ...BOTH.map((s) => ({ ...ball('head', [s * 0.036, 0.0805, 0.1145], [0.0225, 0.0128, 0.0185], TONE.skin, { k: 0.011 }), color: undefined as never })),
    ...BOTH.map((s) => ({ ...ball('head', [s * 0.1, 0.064, 0.001], [0.0075, 0.0165, 0.0095], TONE.skin, { k: 0.005 }), color: undefined as never })),
  ],
});
/** Labios: el de arriba con su arco, el de abajo algo más lleno; en medio, la línea de la boca. */
const mouthMass = (): Mass => {
  const lip = (pts: readonly (readonly [number, number, number])[]): Lump => cord('head', pts.map(([x, y, r]) => [x, y, skinAt(x, y) - r * 0.35, r] as const), TONE.lip, { k: 0.0025 });
  return {
    cell: 0.0029, blend: 0.0025,
    lumps: [
      lip([[-0.0225, 0.0066, 0.0015], [-0.013, 0.0088, 0.0026], [-0.0042, 0.0101, 0.0031], [0, 0.0095, 0.0029], [0.0042, 0.0101, 0.0031], [0.013, 0.0088, 0.0026], [0.0225, 0.0066, 0.0015]]),
      lip([[-0.0195, 0.0046, 0.0015], [-0.01, 0.0026, 0.0031], [0, 0.0018, 0.0037], [0.01, 0.0026, 0.0031], [0.0195, 0.0046, 0.0015]]),
    ],
  };
};
/** Barba corta y perfilada, con cuerpo: patilla, mejilla en línea limpia, mentón y bigote unidos. */
function beardMass(): Mass {
  const shell = trunk('head', [over(0.128, 0.0022), over(0.1, 0.0032), over(0.07, 0.0045), over(0.04, 0.0062), over(0.008, 0.0085), over(-0.018, 0.0105), over(-0.038, 0.0125), { y: -0.055, rx: 0.044, rz: 0.042, z: 0.0605 }, { y: -0.067, rx: 0.029, rz: 0.028, z: 0.063 }], TONE.hair, {
    square: 0.96, puff: (y, a) => 0.0011 * Math.sin(a * 34 + y * 90) + 0.0008 * Math.sin(a * 21 - y * 130),
  });
  // Línea de la mejilla: bajo el labio, comisura, carrillo y subida recta hasta la patilla.
  const TOP = [[0, -0.0038], [10, -0.0026], [13, 0.004], [21, 0.0165], [30, 0.019], [48, 0.0275], [66, 0.041], [73, 0.055], [78, 0.074], [81, 0.13], [180, 0.13]] as const;
  const edge: Lump = {
    ...shell,
    d(x, y, z) {
      const deg = around(x, z);
      const ear = (deg - curve([[-0.02, 112], [0.03, 100], [0.05, 91], [0.13, 91]], y)) * 0.0016;
      return Math.max(shell.d(x, y, z), (y - curve(TOP, deg)) * 0.72, ear, (curve([[-0.066, 0.034], [-0.045, 0.012], [-0.02, -0.02], [0, -0.06]], y) - z) * 0.8);
    },
  };
  const tash = (pts: readonly (readonly [number, number, number])[]): Lump => cord('head', pts.map(([x, y, r]) => [x, y, skinAt(x, y) + 0.0012, r] as const), TONE.hair, { k: 0.004 });
  return {
    cell: 0.0056, blend: 0.0045,
    lumps: [
      edge,
      ...BOTH.flatMap((s) => [
        tash([[s * 0.002, 0.0208, 0.0056], [s * 0.013, 0.0186, 0.0064], [s * 0.0232, 0.0128, 0.0062], [s * 0.0284, 0.003, 0.0062], [s * 0.029, -0.01, 0.0066]]),
        tash([[s * 0.004, 0.0315, 0.0032], [s * 0.017, 0.028, 0.0036], [s * 0.028, 0.02, 0.0036]]),
      ]),
      // Mosca bajo el labio.
      tash([[0, -0.0066, 0.0042], [0, -0.02, 0.0066]]),
    ],
  };
}
/** Cejas rectas y pobladas: dos hileras de pelo con la punta fina. */
const browMass = (): Mass => ({
  cell: 0.0036, blend: 0.003,
  lumps: BOTH.flatMap((s) => [
    cord('head', [[s * 0.0135, 0.1035, 0.1085, 0.0028], [s * 0.026, 0.1068, 0.1075, 0.0038], [s * 0.042, 0.1088, 0.1002, 0.0034], [s * 0.0585, 0.1045, 0.0865, 0.0014]], TONE.hair),
    cord('head', [[s * 0.016, 0.1062, 0.109, 0.0022], [s * 0.032, 0.1096, 0.1055, 0.0028], [s * 0.05, 0.1085, 0.0945, 0.0018]], TONE.hair),
  ]),
});
/** Gorra: copa redonda de seis cascos y su cinta. */
const capMass = (): Mass => ({
  cell: 0.0074, blend: 0.012,
  lumps: [
    trunk('head', [{ y: 0.122, rx: 0.1035, rz: 0.1185, z: -0.002 }, { y: 0.158, rx: 0.106, rz: 0.121, z: -0.004 }, { y: 0.19, rx: 0.098, rz: 0.112, z: -0.008 }, { y: 0.217, rx: 0.078, rz: 0.09, z: -0.012 }, { y: 0.236, rx: 0.046, rz: 0.054, z: -0.016 }, { y: 0.244, rx: 0.014, rz: 0.016, z: -0.018 }], TONE.black, {
      puff: (y, a) => clamp01((y - 0.152) * 40) * (0.0028 * Math.abs(Math.cos(a * 3)) ** 0.4 - 0.002),
    }),
  ],
});
export const headMasses = (): Mass[] => [headMass(), mouthMass(), beardMass(), browMass(), capMass()];

/** Malla a partir de una rejilla de puntos: filas de dentro afuera y luego hacia abajo, para que mire hacia fuera. */
export function sheet(rowsOf: readonly (readonly P3[])[]): BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < rowsOf.length - 1; i++) for (let k = 0; k < rowsOf[i]!.length - 1; k++) {
    const q = [rowsOf[i]![k]!, rowsOf[i + 1]![k]!, rowsOf[i + 1]![k + 1]!, rowsOf[i]![k + 1]!];
    for (const n of [0, 1, 2, 0, 2, 3]) pos.push(...q[n]!);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(new Array(pos.length).fill(0), 3));
  return g;
}
/** Visera: una lámina curva con el canto redondo, trazada punto a punto para que el borde salga limpio. */
function peak(): BufferGeometry {
  const [N, M] = [40, 8];
  const top = (x: number, z: number): number => 0.1425 - (z - 0.1) * 0.13 - x * x * 3.1;
  /** El vuelo se apaga hacia las sienes: las dos puntas mueren en la gorra. */
  const reach = (i: number): number => (1 - Math.abs((i / N) * 2 - 1) ** 4) ** 0.7;
  const point = (i: number, v: number): readonly [number, number] => {
    const t = (i / N) * 2 - 1;
    const out = reach(i);
    const [a, b] = [t * 64 * RAD, t * 84 * RAD];
    const [x0, z0, x1, z1] = [Math.sin(a) * 0.096, Math.cos(a) * 0.11 - 0.002, Math.sin(b) * 0.099, 0.083 + Math.cos(b) * 0.122];
    return [x0 + (x1 - x0) * v * out, z0 + (z1 - z0) * v * out];
  };
  const line = (v: number, drop: number): P3[] => Array.from({ length: N + 1 }, (_, i) => {
    const [x, z] = point(i, v);
    return [x, top(x, z) - drop * (0.25 + 0.75 * reach(i)), z] as const;
  });
  const T = 0.0085;
  return sheet([
    ...Array.from({ length: M }, (_, m) => line((m / M) * 0.985, 0)), line(0.985, 0), line(0.997, T * 0.16), line(1.004, T * 0.5), line(0.997, T * 0.84), line(0.985, T),
    ...Array.from({ length: M }, (_, m) => line((1 - (m + 1) / M) * 0.985, T)),
  ]);
}
/** Centro de cada cristal y medidas de la montura. */
const LENS = { x: 0.0362, y: 0.079, z: 0.1172, w: 0.0252, h: 0.0168, yaw: 0.17 } as const;
/** Punto del plano de un cristal: `u` y `v` van de -1 a 1. */
const onLens = (s: number, u: number, v: number, lift = 0): Vector3 => {
  const x = u * LENS.w;
  return new Vector3(s * LENS.x + x * Math.cos(LENS.yaw) + s * lift * Math.sin(LENS.yaw), LENS.y + v * LENS.h, LENS.z - s * x * Math.sin(LENS.yaw) + lift * Math.cos(LENS.yaw));
};
/** Contorno algo rectangular, de esquinas redondas. */
const rimOf = (s: number, k = 1, n = 36): Vector3[] => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  const ease = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.52;
  return onLens(s, ease(Math.cos(a)) * k, ease(Math.sin(a)) * k * (1 - 0.06 * (1 - s * Math.cos(a))));
});
export function headTrim(): Geo {
  const g = new Geo({ ...SEWN, seed: 4 });
  g.add(peak(), TONE.black, { vary: 0 });
  // Placa de bronce con la muesca de una campana partida.
  g.box(0.038, 0.024, 0.006, TONE.bronze, { at: [0.022, 0.169, 0.1155], rot: [-0.12, 0.2, 0], vary: 0.03 });
  g.box(0.028, 0.0045, 0.008, TONE.bronzeDark, { at: [0.022, 0.175, 0.1158], rot: [-0.12, 0.2, 0] });
  g.box(0.0035, 0.016, 0.008, TONE.bronzeDark, { at: [0.024, 0.164, 0.1165], rot: [-0.12, 0.2, 0.3] });
  g.ico(0.0075, 1, TONE.black, { at: [0, 0.2475, -0.018], scale: [1, 0.6, 1] });
  const wire = (pts: Vector3[], r: number, closed = false): void => void g.add(new TubeGeometry(new CatmullRomCurve3(pts, closed), closed ? 72 : 20, r, 7, closed), TONE.frame, { vary: 0 });
  for (const s of BOTH) {
    wire(rimOf(s), 0.00155, true);
    // Patilla: sale de la bisagra, corre pegada a la sien y dobla detrás de la oreja.
    const hinge = onLens(s, s, 0.55);
    wire([hinge, new Vector3(s * 0.0665, hinge.y + 0.0006, 0.099), new Vector3(s * 0.0835, 0.089, 0.045), new Vector3(s * 0.0965, 0.0895, 0.004), new Vector3(s * 0.0975, 0.083, -0.013), new Vector3(s * 0.0935, 0.064, -0.0235)], 0.0016);
    eye(g, s);
  }
  wire([onLens(-1, 1, 0.35), new Vector3(-0.005, 0.0885, 0.1212), new Vector3(0.005, 0.0885, 0.1212), onLens(1, -1, 0.35)], 0.0015);
  return g;
}
const orb = (r: number, from: number, to: number): BufferGeometry => new SphereGeometry(r, 22, 12, 0, Math.PI * 2, from, to - from);
/** Ojo tranquilo: globo, brillo, párpado de abajo con su grueso y su línea. */
function eye(g: Geo, s: number): void {
  const c = EYE(s);
  g.add(orb(0.0162, 0, Math.PI), TONE.eye, { at: c, vary: 0 });
  g.ico(0.0011, 1, TONE.white, { at: [c[0] - 0.0026, c[1] + 0.003, c[2] + 0.0165], glow: 0.7 });
  g.add(orb(0.017, 1.94, Math.PI), TONE.skin, { at: c, rot: [-0.04, 0, s * 0.05], vary: 0 });
  // El borde del párpado de arriba, más oscuro; el de abajo apenas se marca.
  lash(g, c, 0.017, 1.94, [-0.04, 0, s * 0.05], 0.0006, TONE.shaved);
}
function lash(g: Geo, at: P3, r: number, th: number, rot: P3, thick: number, color: Color): void {
  const pts = Array.from({ length: 13 }, (_, i) => {
    const a = ((i / 12) * 2 - 1) * 66 * RAD;
    return new Vector3(Math.sin(a) * Math.sin(th) * r, Math.cos(th) * r, Math.cos(a) * Math.sin(th) * r);
  });
  g.add(new TubeGeometry(new CatmullRomCurve3(pts), 18, thick, 5, false), color, { at, rot, vary: 0 });
}
/** Párpados de arriba, con sus pestañas: van en su propio hueso para poder cerrarse. */
export function lids(): Geo {
  const g = new Geo({ ...SEWN, seed: 5 });
  for (const s of BOTH) {
    const rot: P3 = [0.02, 0, s * -0.08];
    g.add(orb(0.0181, 0, 1.27), TONE.skin, { at: EYE(s), rot, vary: 0 });
    lash(g, EYE(s), 0.0181, 1.27, rot, 0.00105, TONE.lash);
  }
  return g;
}
/** Iris y pupila. Van sueltos para poder moverse y encenderse detrás de los cristales. */
export function irises(): BufferGeometry {
  const g = new Geo({ ...SEWN, seed: 2 });
  for (const s of BOTH) {
    const place = { at: EYE(s), rot: [Math.PI / 2, s * 0.05, 0] as P3, vary: 0 };
    g.add(orb(0.0164, 0, 0.42), TONE.lash, place);
    g.add(orb(0.01665, 0, 0.36), TONE.iris, { ...place, glow: 0.12 });
    g.add(orb(0.0169, 0, 0.17), TONE.pupil, place);
  }
  return g.build(true);
}
/** Los cristales, transparentes: una lámina casi invisible y, aparte, un reflejo en diagonal. */
export function glass(): Record<'cristal' | 'reflejo', BufferGeometry> {
  const fan = (s: number): number[] => {
    const [c, r] = [onLens(s, 0, 0), rimOf(s, 0.97)];
    return r.flatMap((p, i) => [...c.toArray(), ...p.toArray(), ...r[(i + 1) % r.length]!.toArray()]);
  };
  const streak = (s: number): number[] => [[-0.62, 0.13], [-0.34, 0.05]].flatMap(([u, w]) => {
    const q = [onLens(s, u! - w!, -0.55, 0.0004), onLens(s, u! + w!, -0.55, 0.0004), onLens(s, u! + w! + 0.42, 0.72, 0.0004), onLens(s, u! - w! + 0.42, 0.72, 0.0004)];
    return [0, 1, 2, 0, 2, 3].flatMap((i) => q[i]!.toArray());
  });
  const make = (pos: number[]): BufferGeometry => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
    return g;
  };
  return { cristal: make(BOTH.flatMap(fan)), reflejo: make(BOTH.flatMap(streak)) };
}
