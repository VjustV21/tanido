import { BufferGeometry, CatmullRomCurve3, CylinderGeometry, Float32BufferAttribute, LatheGeometry, Matrix4, Shape, ShapeGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { Geo, WROUGHT, type Finish } from '../../geo';
import { SKELETON } from './body';
import { fist, gunHand, restHand } from './hands';
import { irises } from './head';
import { TONE } from './tones';

const FINE: Finish = { ...WROUGHT, bevel: 0.003, wear: 0.12, crease: 0.6 };
/** Penúltima, a lo largo de +Y desde el agarre y con el filo hacia +Z: puntas de la empuñadura, la hoja y la vaina. */
export const PENULTIMA = { end: -0.175, guard: 0.098, blade: 0.125, tip: 0.91, sheath: 0.945, r: 0.027 } as const;
/** Última, con el cañón hacia +Y y las miras hacia +Z: eje del cañón y boca. */
export const ULTIMA = { axis: 0.066, muzzle: 0.29, r: 0.032 } as const;
/** Curva común a la hoja y a su vaina: por eso entra. */
export const sori = (y: number): number => -0.07 * (Math.max(0, y - PENULTIMA.guard) / 0.82) ** 2;

type Ring = readonly (readonly [x: number, z: number])[];
/** Superficie que recorre la curva con la sección dada a cada altura. */
function sweep(ys: readonly number[], section: (y: number, i: number) => Ring): BufferGeometry {
  const pos: number[] = [];
  const at = ys.map((y, i) => section(y, i).map(([x, z]) => [x, y, z + sori(y)] as const));
  const n = at[0]!.length;
  for (let i = 0; i < ys.length - 1; i++) for (let k = 0; k < n; k++) {
    const [a, b, c, d] = [at[i]![k]!, at[i]![(k + 1) % n]!, at[i + 1]![(k + 1) % n]!, at[i + 1]![k]!];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  for (const [i, turn] of [[0, true], [ys.length - 1, false]] as const) for (let k = 1; k < n - 1; k++) {
    const t = [at[i]![0]!, at[i]![k]!, at[i]![k + 1]!];
    for (const p of turn ? t.reverse() : t) pos.push(...p);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(new Array(pos.length).fill(0), 3));
  return g;
}
const steps = (a: number, b: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
/** Sección ovalada, con el sentido de giro que mira hacia fuera. */
const oval = (rx: number, rz: number, n = 14): Ring => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * Math.PI * 2) * rx, Math.cos((i / n) * Math.PI * 2) * rz] as const);

function katana(): BufferGeometry {
  const g = new Geo({ ...FINE, seed: 3 });
  const { end, guard, blade, tip } = PENULTIMA;
  // Hoja: lomo, plano y filo; el temple, más claro, es otra tira.
  const slim = (y: number): number => 1 - 0.18 * ((y - blade) / (tip - blade));
  const point = (y: number): number => Math.min(1, Math.max(0.03, (tip - y) / 0.055)) ** 0.7;
  const ys = [...steps(guard, tip - 0.055, 22), ...steps(tip - 0.048, tip, 6)];
  g.add(sweep(ys, (y) => {
    const [w, p] = [0.0155 * slim(y), point(y)];
    return [[0, -w], [0.0034, -w * 0.62], [0.0026, w * (2 * p - 1) * 0.45], [0, w * (2 * p - 1)], [-0.0026, w * (2 * p - 1) * 0.45], [-0.0034, -w * 0.62]];
  }), TONE.silver, { vary: 0.02 });
  g.add(sweep(ys, (y) => {
    const [w, p] = [0.0155 * slim(y), point(y)];
    const top = w * (2 * p - 1);
    const wave = w * 0.12 * Math.sin(y * 70) + w * 0.06 * Math.sin(y * 163);
    const low = Math.min(top - 0.0008, top - w * 0.62 + wave);
    return [[0.0024, low], [0, top + 0.0006], [-0.0024, low]];
  }), TONE.white, { vary: 0.02 });
  g.box(0.013, 0.02, 0.031, TONE.bronze, { at: [0, blade - 0.001, 0] });
  // Guarda: una campana partida, con la boca hacia la hoja.
  const wall = [[0.013, 0], [0.024, 0.004], [0.03, 0.017], [0.034, 0.03], [0.044, 0.041], [0.0405, 0.044], [0.03, 0.033], [0.025, 0.019], [0.019, 0.009], [0.013, 0.007]] as const;
  const cleft = 0.5;
  const [from, sweepBy] = [0.55 + cleft / 2, Math.PI * 2 - cleft];
  g.add(new LatheGeometry([...wall, wall[0]].map(([r, y]) => new Vector2(r, y)), 26, from, sweepBy), TONE.bronze, { at: [0, guard - 0.006, 0], vary: 0.05 });
  const cut = new Shape(wall.map(([r, y]) => new Vector2(r, y)));
  for (const a of [from, from + sweepBy]) g.add(new ShapeGeometry(cut), TONE.bronzeDark, { at: [0, guard - 0.006, 0], rot: [0, a - Math.PI / 2, 0] });
  g.torus(0.0315, 0.0022, 22, TONE.fitting, { at: [0, guard + 0.018, 0], rot: [Math.PI / 2, 0, 0] });
  // Empuñadura: trenzado azul sobre piel blanca.
  const handle = [guard - 0.004, end + 0.012] as const;
  g.add(sweep(steps(handle[1], handle[0], 8), () => oval(0.0125, 0.0172)), TONE.white, { vary: 0.03 });
  const turns = 9;
  for (let i = 0; i < turns; i++) {
    const y = handle[1] + ((i + 0.5) / turns) * (handle[0] - handle[1]);
    for (const s of [-1, 1]) {
      const pts = Array.from({ length: 9 }, (_, k) => {
        const a = (k / 8) * Math.PI * 2;
        return new Vector3(Math.sin(a) * 0.0142, y + s * 0.0088 * Math.cos(a * 2), Math.cos(a) * 0.0188);
      });
      g.add(new TubeGeometry(new CatmullRomCurve3(pts.slice(0, 8), true), 16, 0.0039, 6, true), TONE.navy, { vary: 0.03 });
    }
  }
  g.cyl(0.0175, 0.015, 0.02, 12, TONE.fitting, { at: [0, end + 0.006, 0], scale: [0.86, 1, 1.16] });
  g.cyl(0.0165, 0.0165, 0.012, 12, TONE.fitting, { at: [0, handle[0] - 0.002, 0], scale: [0.86, 1, 1.16] });
  return g.build(true);
}

/** Dónde van el nudo del cordón y el tahalí, a lo largo de la vaina. */
const [KNOT, FROG] = [0.335, 0.268];
/** Vaina blanca: ondas grabadas de dos en dos, cordón azul y remates de plata. */
function vaina(): BufferGeometry {
  const g = new Geo({ ...FINE, seed: 5, wear: 0 });
  const { blade, sheath } = PENULTIMA;
  const [y0, y1] = [blade + 0.022, sheath];
  const size = (y: number): readonly [number, number] => {
    const k = (y - y0) / (y1 - y0);
    const round = Math.sqrt(Math.min(1, Math.max(0.05, (y1 - y) / 0.03)));
    return [0.0158 * (1 - 0.12 * k) * round, 0.0235 * (1 - 0.16 * k) * round];
  };
  g.add(sweep([...steps(y0, y1 - 0.03, 26), ...steps(y1 - 0.022, y1, 4)], (y) => oval(...size(y), 20)), TONE.white, { vary: 0.015 });
  // Cada onda es una línea hundida que recorre la vaina de cresta en cresta.
  const line = (from: number, to: number, at: number, amp: number, freq: number, phase: number, r: number): void => {
    const n = Math.ceil((to - from) * 95);
    const pts = steps(from, to, n).map((y) => {
      const a = at + amp * Math.sin((y - from) * freq + phase) + amp * 0.35 * Math.sin((y - from) * freq * 2 + phase * 2);
      const [rx, rz] = size(y);
      return new Vector3(Math.sin(a) * (rx - r * 0.35), y, Math.cos(a) * (rz - r * 0.35) + sori(y));
    });
    g.add(new TubeGeometry(new CatmullRomCurve3(pts), n * 2, r, 4, false), TONE.navy, { vary: 0.04 });
  };
  for (const side of [-1, 1]) for (const [k, amp] of [[-0.62, 0.3], [-0.24, 0.34], [0.14, 0.34], [0.52, 0.3]] as const) {
    line(0.41, 0.86, side * (Math.PI / 2) + k, amp, 38, k * 2, 0.0014);
    line(0.45, 0.8, side * (Math.PI / 2) + k + 0.13, amp, 38, k * 2, 0.0009);
  }
  for (const y of [0.4, 0.875]) g.add(sweep([y, y + 0.007], () => oval(size(y)[0] + 0.0008, size(y)[1] + 0.0008, 20)), TONE.navy);
  // Boca y contera.
  g.add(sweep(steps(y0 - 0.002, y0 + 0.022, 2), () => oval(0.0182, 0.0262, 20)), TONE.fitting, { vary: 0.03 });
  const cap = [[0.0155, 0.0218], [0.0152, 0.0215], [0.012, 0.0165], [0.004, 0.006]] as const;
  g.add(sweep([y1 - 0.052, y1 - 0.03, y1 - 0.008, y1 + 0.004], (_, i) => oval(cap[i]![0], cap[i]![1], 20)), TONE.fitting, { vary: 0.03 });
  // Cordón: siete vueltas, el nudo y dos cabos que cuelgan.
  for (let i = 0; i < 7; i++) {
    const y = KNOT - 0.028 + i * 0.0088;
    g.torus(1, 0.19, 16, i % 3 ? TONE.navy : TONE.navyLight, { at: [0, y, sori(y)], rot: [Math.PI / 2 + 0.05, 0, 0], scale: [0.0178, 0.0255, 0.0215], vary: 0.05 });
  }
  g.ico(0.0125, 2, TONE.navy, { at: [0.022, KNOT, 0.004], scale: [0.8, 1.1, 1.1] });
  for (const [dy, l] of [[-0.008, 0.17], [0.012, 0.135]] as const) {
    // De la vaina ceñida, abajo es hacia -Z.
    const pts = [new Vector3(0.025, KNOT + dy, 0), new Vector3(0.034, KNOT + 0.002 + dy * 1.6, -0.035), new Vector3(0.032, KNOT + 0.012 + dy * 2.4, -l * 0.7), new Vector3(0.03, KNOT + 0.012 + dy * 3, -l)];
    g.add(new TubeGeometry(new CatmullRomCurve3(pts), 12, 0.0034, 6, false), TONE.navy, { vary: 0.03 });
    g.cone(0.0085, 0.036, 8, TONE.navy, { at: [0.03, KNOT + 0.012 + dy * 3, -l - 0.012], rot: [Math.PI / 2, 0, 0], vary: 0.04 });
    g.torus(0.0048, 0.0018, 8, TONE.fitting, { at: [0.03, KNOT + 0.012 + dy * 3, -l + 0.004] });
  }
  return g.build(true);
}

/** Cabeza y base del tambor y dónde gira: lo mueve el dibujo. */
export const DRUM = { y: 0.088, z: ULTIMA.axis - 0.008 } as const;
function revolver(): BufferGeometry {
  const g = new Geo({ ...FINE, seed: 9, wear: 0.22 });
  const { axis, muzzle } = ULTIMA;
  const oct = (r: number, y0: number, y1: number, color = TONE.bronzeDark, z: number = axis): void => void g.add(new CylinderGeometry(r, r * 1.06, y1 - y0, 8).rotateY(Math.PI / 8), color, { at: [0, (y0 + y1) / 2, z], vary: 0.03 });
  oct(0.0165, 0.126, muzzle);
  oct(0.0185, muzzle - 0.022, muzzle + 0.002, TONE.bronze);
  g.cyl(0.0085, 0.0085, 0.004, 12, TONE.sole, { at: [0, muzzle + 0.002, axis] });
  oct(0.019, 0.124, 0.146, TONE.bronze);
  // Baqueta bajo el cañón y miras.
  g.cyl(0.0068, 0.0068, 0.1, 8, TONE.bronze, { at: [0, 0.182, axis - 0.0235] });
  g.box(0.005, 0.028, 0.011, TONE.silver, { at: [0, muzzle - 0.022, axis + 0.0205] });
  g.box(0.012, 0.012, 0.009, TONE.bronze, { at: [0, 0.034, axis + 0.033] });
  // Armazón: puente, placa trasera y suelo, con el hueco del tambor.
  g.box(0.02, 0.118, 0.01, TONE.bronzeDark, { at: [0, 0.088, axis + 0.031], vary: 0.03 });
  g.box(0.03, 0.018, 0.07, TONE.bronzeDark, { at: [0, 0.034, axis - 0.004], vary: 0.03 });
  g.box(0.02, 0.112, 0.011, TONE.bronzeDark, { at: [0, 0.084, axis - 0.045], vary: 0.03 });
  g.box(0.02, 0.02, 0.07, TONE.bronzeDark, { at: [0, 0.132, axis - 0.012], vary: 0.03 });
  // Percutor, gatillo y guardamonte.
  g.box(0.009, 0.034, 0.012, TONE.silver, { at: [0, 0.018, axis + 0.034], rot: [-0.7, 0, 0] });
  g.torus(0.0225, 0.0032, 14, TONE.bronze, { at: [0, 0.066, -0.002], rot: [0, Math.PI / 2, 0], scale: [0.86, 1.15, 1] });
  g.box(0.005, 0.007, 0.023, TONE.silver, { at: [0, 0.062, 0.002], rot: [0.35, 0, 0] });
  // Culata de madera negra, con su chapa de plata a cada lado.
  const grip = new CatmullRomCurve3([new Vector3(0, 0.018, 0.05), new Vector3(0, 0.005, 0.02), new Vector3(0, -0.004, -0.02), new Vector3(0, -0.016, -0.058), new Vector3(0, -0.028, -0.078)]);
  g.add(new TubeGeometry(grip, 16, 0.0165, 12, false), TONE.ebony, { scale: [0.86, 1, 1], vary: 0.05 });
  g.ico(0.0205, 2, TONE.ebony, { at: [0, -0.028, -0.078], scale: [0.78, 1.05, 0.8] });
  g.torus(0.0125, 0.003, 12, TONE.silver, { at: [0, -0.031, -0.0885], rot: [0.5, 0, 0], scale: 0.9 });
  // Péndulo grabado en las dos caras del cañón: hilo, disco y el arco que recorre.
  for (const s of [-1, 1]) {
    const x = s * 0.0158;
    g.box(0.0022, 0.064, 0.0026, TONE.silver, { at: [x, 0.193, axis], rot: [s * 0.05, 0, 0] });
    g.ico(0.0085, 2, TONE.silver, { at: [x, 0.232, axis - 0.003], scale: [0.2, 1, 1] });
    g.ico(0.0042, 1, TONE.violet, { at: [x + s * 0.0012, 0.232, axis - 0.003], scale: [0.35, 1, 1], glow: 0.5 });
    for (const k of [-1, 1]) g.box(0.0022, 0.013, 0.0016, TONE.silver, { at: [x - s * 0.0002, 0.25, axis + k * 0.007], rot: [k * 1.1, 0, 0] });
    g.ico(0.0032, 1, TONE.silver, { at: [x, 0.161, axis], scale: [0.4, 1, 1] });
  }
  return g.build(true);
}
/** Tambor en forma de campanilla: hombro redondo hacia el cañón y boca abierta hacia el percutor, con seis recámaras. */
function drum(): BufferGeometry {
  const g = new Geo({ ...FINE, seed: 4, wear: 0.2 });
  g.lathe([[0, -0.032], [0.0325, -0.032], [0.0335, -0.028], [0.0295, -0.021], [0.026, -0.006], [0.0245, 0.012], [0.0215, 0.026], [0.014, 0.033], [0, 0.033]], 18, TONE.bronze, { vary: 0.05 });
  g.torus(0.0252, 0.0014, 20, TONE.silver, { at: [0, 0.002, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.cyl(0.0062, 0.0062, 0.004, 8, TONE.sole, { at: [Math.sin(a) * 0.0195, -0.032, Math.cos(a) * 0.0195] });
    g.box(0.005, 0.026, 0.005, TONE.bronzeDark, { at: [Math.sin(a + 0.52) * 0.0243, 0.008, Math.cos(a + 0.52) * 0.0243], rot: [0, a + 0.52, 0] });
  }
  return g.build(true);
}
/** Funda horizontal para la espalda: abraza el cañón y el cinturón pasa por sus dos trabillas. */
function funda(): BufferGeometry {
  const g = new Geo({ ...FINE, seed: 8 });
  const { axis, muzzle } = ULTIMA;
  g.add(new CylinderGeometry(0.0235, 0.027, muzzle - 0.145, 14, 2, true), TONE.leather, { at: [0, (muzzle + 0.155) / 2, axis - 0.004], scale: [0.84, 1, 1.1], vary: 0.03 });
  for (const y of [0.17, 0.235]) g.box(0.006, 0.026, 0.074, TONE.leather, { at: [0.0215, y, axis - 0.02], vary: 0.03 });
  return g.build(true);
}
/** Tahalí: el cuero sale del cinturón por un ojal de la chaqueta y abraza la vaina. En el espacio de la vaina. */
function tahali(): BufferGeometry {
  const g = new Geo({ ...FINE, seed: 12 });
  g.add(sweep([FROG - 0.014, FROG + 0.014], () => oval(0.0192, 0.0268, 20)), TONE.leather, { vary: 0.03 });
  for (const y of [-0.0155, 0.0155]) g.add(sweep([FROG + y - 0.0015, FROG + y + 0.0015], () => oval(0.0198, 0.0274, 20)), TONE.brownDark);
  g.box(0.05, 0.022, 0.012, TONE.leather, { at: [-0.034, FROG, sori(FROG) + 0.004], vary: 0.03 });
  g.ico(0.0045, 1, TONE.silver, { at: [0.0192, FROG, sori(FROG)], scale: [0.6, 1, 1] });
  return g.build(true);
}

const { fore } = SKELETON;
/** Por dónde pasa el eje de la culata a cada altura de la mano. */
const lean = (z: number): number => 0.25 * z - 0.001;
export const buildParts = (): Record<string, BufferGeometry> => ({
  iris: irises(), katana: katana(), vaina: vaina(), tahali: tahali(), revolver: revolver(), tambor: drum(), funda: funda(),
  puñoR: fist(-1, fore, 0.0172), puñoL: fist(1, fore, 0.0172), vainaL: fist(1, fore, 0.0205), tiroR: gunHand(fore, 0.0158, lean), manoR: restHand(-1, fore), manoL: restHand(1, fore),
});

const place = (at: Vector3, along: Vector3, top: Vector3, origin: number): Matrix4 => {
  const y = along.normalize();
  const z = top.addScaledVector(y, -top.dot(y)).normalize();
  return new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z).setPosition(at.addScaledVector(y, -origin));
};
/** Penúltima en la cadera izquierda, en el espacio de la pelvis: por la boca, con la punta atrás, abajo y algo hacia fuera. */
export const SHEATHED = place(new Vector3(0.277, 0.052, 0.085), new Vector3(0.085, -0.4, -0.91), new Vector3(0, 1, 0), PENULTIMA.blade + 0.02);
/** La hoja sale resbalando por su propia curva: `out` metros fuera de la vaina. */
export function drawnBy(out: number, io: Matrix4): Matrix4 {
  return io.multiplyMatrices(PIVOT, TURN.makeRotationX(out / BEND)).multiply(BACK);
}
/** Radio de la curva y su centro: la hoja gira a su alrededor. */
const BEND = 0.82 ** 2 / 0.14;
const PIVOT = SHEATHED.clone().multiply(new Matrix4().makeTranslation(0, PENULTIMA.guard, -BEND));
const BACK = new Matrix4().makeTranslation(0, -PENULTIMA.guard, BEND);
const TURN = new Matrix4();
/** Última en los riñones, bajo la chaqueta: tumbada, con la culata a la derecha. */
export const HOLSTERED = place(new Vector3(-0.129, 0.01, -0.138), new Vector3(1, 0, 0), new Vector3(0, 1, 0), 0);
