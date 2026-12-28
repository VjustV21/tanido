import { CatmullRomCurve3, SphereGeometry, TubeGeometry, Vector3, type BufferGeometry } from 'three';
import { cord, rows, trunk, type Lump, type Mass, type Slice } from '../../clay';
import { Geo } from '../../geo';
import { SEWN, baggy, type P3 } from '../yugen/body';
import { sheet } from './head';
import { TONE } from './tones';

const BOTH = [-1, 1] as const;
export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
/** Valor entre puntos [x, y] ordenados. */
export const curve = (pts: readonly (readonly [number, number])[], x: number): number => {
  let i = 0;
  while (i < pts.length - 2 && x > pts[i + 1]![0]) i++;
  const [a, b] = [pts[i]!, pts[i + 1]!];
  return a[1] + (b[1] - a[1]) * clamp01((x - a[0]) / (b[0] - a[0]));
};

/** Del pecho a la pelvis, con el cuerpo recto. */
const UP = 0.1;
/** Bajo de la chaqueta, en la pelvis: pasada la cadera. */
export const HEM = -0.205;
/** Donde el vuelo empieza a moverse, en la pelvis: por encima de Última. */
export const FOLD = 0.15;
/** Grueso de la tela. */
const WALL = 0.017;
/** La chaqueta entera, en el espacio de la pelvis. Cae recta desde la espalda: debajo cabe Última y no se nota. */
const COAT: readonly Slice[] = [
  { y: -0.21, rx: 0.254, rz: 0.211, z: -0.02 }, { y: -0.1, rx: 0.25, rz: 0.208, z: -0.021 }, { y: 0, rx: 0.247, rz: 0.205, z: -0.022 }, { y: 0.1, rx: 0.245, rz: 0.202, z: -0.022 }, { y: 0.2, rx: 0.243, rz: 0.198, z: -0.021 },
  { y: 0.32, rx: 0.241, rz: 0.193, z: -0.02 }, { y: 0.42, rx: 0.236, rz: 0.182, z: -0.015 }, { y: 0.52, rx: 0.222, rz: 0.163, z: -0.01 }, { y: 0.6, rx: 0.188, rz: 0.143, z: -0.01 }, { y: 0.65, rx: 0.15, rz: 0.124, z: -0.009 }, { y: 0.69, rx: 0.122, rz: 0.112, z: -0.008 },
];
const SQUARE = 0.84;
const part = (key: 'rx' | 'rz' | 'z') => COAT.map((c) => [c.y, c[key] ?? 0] as const);
const [RX, RZ, RC] = [part('rx'), part('rz'), part('z')];
/** Cortes entre dos alturas, siempre en los mismos puntos: así dos trozos vecinos coinciden. */
function cuts(from: number, to: number, base: number, inset = 0): Slice[] {
  const ys = [from, to];
  for (let n = Math.ceil((from + 1e-6) / 0.04); n * 0.04 < to - 1e-6; n++) ys.push(n * 0.04);
  return ys.map((y) => ({ y: y - base, rx: curve(RX, y) - inset, rz: curve(RZ, y) - inset, z: curve(RC, y) }));
}
/** Pocos pliegues y largos: tela gruesa que cae. */
const fall = (y: number, a: number): number => (0.0035 * Math.sin(a * 4 + 0.8) + 0.002 * Math.sin(a * 7 - y * 6)) * clamp01((0.5 - y) * 2.2);
/** Grosor que falta (positivo) o sobra hasta la cara de fuera, en la pelvis y con el cuerpo recto. */
const outer = trunk('pelvis', cuts(-0.25, 0.68, 0), TONE.brown, { square: SQUARE, puff: fall });
export const coatDepth = (x: number, y: number, z: number): number => -outer.d(x, y, z);

/** Medio ancho de la abertura, también en el cuello. */
const GAP = [[-0.21, 0.122], [0, 0.108], [0.2, 0.088], [0.4, 0.066], [0.56, 0.054], [0.65, 0.056], [0.82, 0.08]] as const;
const COLLAR: readonly Slice[] = [
  { y: 0.52, rx: 0.166, rz: 0.13, z: -0.009 }, { y: 0.55, rx: 0.145, rz: 0.123, z: -0.009 }, { y: 0.59, rx: 0.132, rz: 0.121, z: -0.009 }, { y: 0.64, rx: 0.13, rz: 0.125, z: -0.011 }, { y: 0.69, rx: 0.137, rz: 0.133, z: -0.014 }, { y: 0.73, rx: 0.143, rz: 0.139, z: -0.016 },
];
const collar = trunk('chest', COLLAR, TONE.brown);
const collarIn = trunk('chest', COLLAR.map((c) => ({ ...c, rx: c.rx - WALL, rz: c.rz - WALL })), TONE.violet);
/** Borde de arriba del cuello: alto detrás, algo más bajo delante. */
const rim = (z: number): number => 0.645 - 0.32 * Math.max(0, z + 0.02);

const SLEEVE = [[0.046, 0.03], [0.03, 0.058], [0, 0.077], [-0.06, 0.088], [-0.14, 0.096], [-0.24, 0.099], [-0.355, 0.093]] as const;
const FORESLEEVE = [[0.055, 0.074], [0.01, 0.093], [-0.07, 0.095], [-0.15, 0.09], [-0.2, 0.082], [-0.226, 0.074]] as const;

/** Los cuatro cuartos del vuelo: delante derecha, delante izquierda, detrás derecha y detrás izquierda. */
export const FLOW = [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const;
/** Forro en el canto de la abertura; por fuera, ni una mancha. */
const lined = (deep: (x: number, y: number, z: number) => number) => (x: number, y: number, z: number) => (deep(x, y, z) > 0.0095 ? TONE.violet : TONE.brown);
/** Del cuello al bajo, una sola pieza: maciza sobre el talle, donde la llena el cuerpo, y hueca y con forro en el vuelo. */
function body(): Mass {
  const top = trunk('chest', cuts(FOLD + 0.03, 0.69, UP), lined((x, y, z) => coatDepth(x, y + UP, z)), { square: SQUARE, puff: (y, a) => fall(y + UP, a), k: 0.003 });
  const low = trunk('pelvis', cuts(HEM, FOLD + 0.11, 0), lined((x, y, z) => (y < HEM + 0.018 ? 0 : coatDepth(x, y, z))), { square: SQUARE, puff: fall, k: 0.003 });
  const inner = trunk('pelvis', cuts(-0.25, FOLD + 0.08, 0, WALL), TONE.violet, { square: SQUARE, puff: fall });
  return {
    cell: 0.0126, blend: 0.003, grip: 0.034,
    lumps: [
      top,
      { ...low, d: (x, y, z) => Math.max(low.d(x, y, z), FOLD - 0.02 - y) },
      ...FLOW.map(([sx, sz], i): Lump => ({ ...low, bone: `vuelo${i}`, d: (x, y, z) => Math.max(low.d(x, y, z), -sx * x, -sz * z, y - FOLD + 0.012) })),
      // Del cuello al brazo, una sola cuesta.
      ...BOTH.map((s) => cord('chest', [[s * 0.06, 0.545, -0.012, 0.05], [s * 0.13, 0.505, -0.011, 0.066], [s * 0.196, 0.46, -0.008, 0.077]], TONE.brown, { k: 0.05 })),
      ...BOTH.map((s) => trunk(`uarm${s < 0 ? 'R' : 'L'}`, rows([...SLEEVE.slice(0, -1), [-0.3, 0.096], [-0.345, 0.086], [-0.385, 0.062], [-0.405, 0.03]], 1.03), TONE.brown, { k: 0.06, puff: crease, soft: baggy(0, -0.345) })),
    ],
    carve: [
      { ...inner, color: TONE.violet, d: (x, y, z) => Math.max(inner.d(x, y, z), y - FOLD + 0.006), k: 0.004 },
      { bone: 'pelvis', min: [-0.26, -0.26, 0], max: [0.26, UP + 0.02, 0.26], k: 0.004, d: (x, y, z) => Math.max(Math.abs(x) - curve(GAP, y), 0.02 - z, y - UP - 0.02) },
      { bone: 'chest', min: [-0.26, -0.01, 0], max: [0.26, 0.64, 0.26], k: 0.004, d: (x, y, z) => Math.max(Math.abs(x) - curve(GAP, y + UP), 0.02 - z, -0.01 - y) },
    ],
  };
}
const crease = (y: number, a: number): number => 0.0045 * Math.sin(y * 48 + a * 1.3) * Math.exp(-(((y + 0.27) / 0.06) ** 2));
/** Del codo a la muñeca. Va aparte y redonda en el codo: al doblar el brazo gira dentro de la otra y no se hunde. */
const forearms = (): Mass => ({
  cell: 0.0145, blend: 0.01,
  lumps: BOTH.map((s) => trunk(`farm${s < 0 ? 'R' : 'L'}`, rows([[0.085, 0.03], [0.068, 0.058], [0.04, 0.08], [0, 0.0945], [-0.07, 0.0955], ...FORESLEEVE.slice(3)], 1.03), (_x, y) => (y < -0.219 ? TONE.violet : TONE.brown), { puff: (y, a) => 0.005 * Math.sin(y * 55 - a) * clamp01((y + 0.19) * 12) * clamp01(-y * 12), soft: baggy(0, -0.22) })),
});
const collarMass = (): Mass => ({
  cell: 0.008, blend: 0.004,
  lumps: [{ ...collar, color: lined((x, y, z) => -collar.d(x, y, z)), d: (x, y, z) => Math.max(collar.d(x, y, z), y - rim(z)) }],
  carve: [
    { ...collarIn, min: [-0.16, 0.5, -0.17], max: [0.16, 0.76, 0.16], color: TONE.violet, k: 0.006, d: (x, y, z) => collarIn.d(x, Math.min(0.72, y), z) },
    { bone: 'chest', min: [-0.12, 0.5, 0], max: [0.12, 0.76, 0.2], k: 0.004, d: (x, y, z) => Math.max(Math.abs(x) - curve(GAP, y + UP), -z) },
  ],
});
/** Punto del borde de la abertura a una altura de la pelvis, y su reflejo. */
function edge(y: number): readonly [number, number, number] {
  const c = curve(GAP, y) + 0.002;
  const high = y - UP > 0.56;
  const at = (k: 'rx' | 'rz' | 'z'): number => (high ? curve(COLLAR.map((q) => [q.y, q[k] ?? 0] as const), y - UP) : curve(k === 'rx' ? RX : k === 'rz' ? RZ : RC, y));
  const pow = high ? 2 : 2 / SQUARE;
  return [c, y, at('z') + (at('rz') + (high ? 0 : fall(y, Math.atan2(c, 0.18)))) * (1 - (c / at('rx')) ** pow) ** (1 / pow) - 0.006];
}
/** Donde el ribete que dobla con el talle deja paso al del cuello: ya en el pecho, donde ninguno de los dos se mueve. */
const HAND_OVER = FOLD + 0.23;
/** Ribete del vuelo y del talle. */
function piping(): Mass {
  const run = (bone: string, s: number, from: number, to: number): Lump => {
    const n = Math.ceil((to - from) / 0.035);
    return cord(bone, Array.from({ length: n + 1 }, (_, i) => {
      const [x, y, z] = edge(from + ((to - from) * i) / n);
      return [s * x, bone === 'chest' ? y - UP : y, z, 0.0116] as const;
    }), TONE.brown);
  };
  return { cell: 0.0095, blend: 0.003, grip: 0.028, lumps: BOTH.flatMap((s) => [run('pelvis', s, FOLD - 0.015, FOLD + 0.11), run('chest', s, FOLD + 0.03, HAND_OVER + 0.02), run(s < 0 ? 'vuelo0' : 'vuelo1', s, HEM + 0.008, FOLD)]) };
}
/** Un solo ribete liso sube por un lado, da la vuelta al cuello y baja por el otro. En el pecho. */
export function collarPiping(): BufferGeometry {
  const at = (y: number, k: 'rx' | 'rz' | 'z'): number => curve(COLLAR.map((q) => [q.y, q[k] ?? 0] as const), y);
  const top = UP + rim(0.115);
  const front = Math.asin(curve(GAP, top) / at(top - UP, 'rx'));
  const side = Array.from({ length: 17 }, (_, i) => edge(HAND_OVER + ((top - 0.012 - HAND_OVER) * i) / 16));
  const round = Array.from({ length: 41 }, (_, i) => {
    const a = front + 0.07 + (i / 40) * (Math.PI * 2 - front * 2 - 0.14);
    let y = 0.6;
    for (let n = 0; n < 8; n++) y = rim(at(y, 'z') + Math.cos(a) * at(y, 'rz'));
    return new Vector3(Math.sin(a) * (at(y, 'rx') - WALL / 2), y - 0.001, at(y, 'z') + Math.cos(a) * (at(y, 'rz') - WALL / 2));
  });
  const path = new CatmullRomCurve3([...side.map(([x, y, z]) => new Vector3(x, y - UP, z)), ...round, ...side.reverse().map(([x, y, z]) => new Vector3(-x, y - UP, z))], false, 'centripetal');
  return new Geo(SEWN).add(new TubeGeometry(path, 190, 0.0118, 9, false), TONE.brown, { vary: 0 }).build(true);
}
export const coatMasses = (): Mass[] => [body(), forearms(), collarMass(), piping()];
/** Rótula de tela en el codo: tapa por dentro el doblez, se doble lo que se doble. */
export const elbow = (): BufferGeometry => new Geo(SEWN).add(new SphereGeometry(0.0915, 18, 12), TONE.brown, { vary: 0 }).build(true);
/** Bocamanga: una vuelta lisa que deja ver el forro. */
export function cuff(): BufferGeometry {
  const ring = (r: number, y: number): P3[] => Array.from({ length: 33 }, (_, i) => [Math.sin((i / 32) * Math.PI * 2) * r, y, Math.cos((i / 32) * Math.PI * 2) * r * 1.03] as const);
  const g = new Geo(SEWN);
  g.add(sheet([ring(0.08, -0.184), ring(0.0885, -0.187), ring(0.0905, -0.2), ring(0.0875, -0.218), ring(0.084, -0.235), ring(0.081, -0.245), ring(0.077, -0.2485), ring(0.071, -0.247)]), TONE.brown, { vary: 0 });
  g.add(sheet([ring(0.071, -0.247), ring(0.071, -0.235), ring(0.074, -0.215)]), TONE.violet, { vary: 0 });
  // Fondo de la manga, para que no se vea a través.
  g.add(sheet([ring(0.074, -0.215), ring(0.02, -0.2)]), TONE.violet, { vary: 0 });
  return g.build(true);
}
