import { BufferAttribute, BufferGeometry, CatmullRomCurve3, TubeGeometry, Vector3 } from 'three';
import { Geo, WROUGHT } from '../../geo';
import { looseHand } from '../mario/body';
import { HANDS, HEM, SKELETON, panel } from './body';
import { TONE } from './tones';

/** Del agarre a la punta de la hoja y al asa; dónde empieza la hoja y su medio ancho. */
export const PALA = { top: 1.16, end: -0.54, blade: 0.62, half: 0.205, r: 0.0235 } as const;
/** Medio ancho de la hoja a cada altura, de 0 (hombros) a 1 (punta). */
export const bladeAt = (v: number): number => PALA.half * (v < 0.1 ? 0.86 + v * 1.4 : 1) * Math.max(0.02, 1 - (Math.max(0, v - 0.42) / 0.58) ** 2.5) ** 0.62;

/** Hoja de hierro: cóncava, con los hombros vueltos, el filo pulido por el uso y tierra pegada. */
function blade(): BufferGeometry {
  const [N, M] = [22, 12];
  const L = PALA.top - PALA.blade;
  const at = (i: number, j: number, back: number): Vector3 => {
    const v = i / N;
    const u = (j / M) * 2 - 1;
    // Mellas: el canto no es una curva limpia.
    const nick = 1 - 0.03 * Math.max(0, Math.sin(i * 2.7 + Math.sign(u) * 1.3)) * (Math.abs(u) > 0.9 ? 1 : 0);
    const thick = 0.0085 * (1 - Math.max(Math.abs(u), v) ** 6 * 0.75);
    const dish = -0.052 * (1 - u * u) * (1 - 0.55 * v) + 0.03 * v * v + 0.005 * Math.exp(-((u / 0.16) ** 2)) * (1 - v) * -3;
    return new Vector3(u * bladeAt(v) * nick, PALA.blade + v * L, dish - back * thick);
  };
  const pos: number[] = [];
  const quad = (a: Vector3, b: Vector3, c: Vector3, d: Vector3): void => void [a, b, c, a, c, d].forEach((p) => pos.push(p.x, p.y, p.z));
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    quad(at(i, j, 0), at(i, j + 1, 0), at(i + 1, j + 1, 0), at(i + 1, j, 0));
    quad(at(i, j, 1), at(i + 1, j, 1), at(i + 1, j + 1, 1), at(i, j + 1, 1));
  }
  for (let i = 0; i < N; i++) {
    quad(at(i, 0, 0), at(i + 1, 0, 0), at(i + 1, 0, 1), at(i, 0, 1));
    quad(at(i, M, 0), at(i, M, 1), at(i + 1, M, 1), at(i + 1, M, 0));
  }
  for (let j = 0; j < M; j++) {
    quad(at(0, j, 0), at(0, j, 1), at(0, j + 1, 1), at(0, j + 1, 0));
    quad(at(N, j, 0), at(N, j + 1, 0), at(N, j + 1, 1), at(N, j, 1));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.length), 3));
  return g;
}

function pala(): BufferGeometry {
  const g = new Geo({ ...WROUGHT, bevel: 0.004, wear: 0.35, crease: 0.9, seed: 7 });
  g.add(blade(), TONE.iron, { vary: 0.05 });
  const bend = (y: number): Vector3 => new Vector3(0.006 * Math.sin(y * 4), y, 0.012 * Math.sin((y + 0.5) * 2.6) - 0.012);
  const stick = (from: number, to: number, r: number, color = TONE.wood): void => {
    const pts = Array.from({ length: 7 }, (_, i) => bend(from + ((to - from) * i) / 6));
    g.add(new TubeGeometry(new CatmullRomCurve3(pts), 16, r, 10, false), color, { vary: 0.09 });
  };
  stick(PALA.end + 0.1, PALA.blade, PALA.r);
  // Vueltas de cuero donde van las manos.
  stick(-0.09, 0.09, PALA.r + 0.004, TONE.leather);
  stick(-0.4, -0.24, PALA.r + 0.004, TONE.leather);
  for (const y of [-0.09, -0.03, 0.03, 0.09, -0.4, -0.32, -0.24]) g.torus(PALA.r + 0.0045, 0.0032, 10, TONE.leatherDark, { at: bend(y).toArray(), rot: [Math.PI / 2 + 0.25, 0, 0] });
  // Cubo de hierro que abraza el palo, remaches y nervio.
  g.cyl(0.03, 0.036, 0.24, 12, TONE.ironDark, { at: [0, PALA.blade - 0.05, -0.028], rot: [-0.09, 0, 0], vary: 0.06 });
  g.ico(1, 2, TONE.ironDark, { at: [0, PALA.blade + 0.17, -0.055], scale: [0.03, 0.2, 0.017], rot: [0.06, 0, 0], vary: 0.06 });
  for (const y of [-0.12, -0.02]) for (const s of [-1, 1]) g.ico(0.0088, 1, TONE.bronze, { at: [s * 0.032, PALA.blade + y, -0.022] });
  // Hombros vueltos: ahí se apoya la bota.
  for (const s of [-1, 1]) g.cyl(0.0145, 0.0145, 0.14, 9, TONE.ironDark, { at: [s * 0.107, PALA.blade + 0.004, -0.012], rot: [0, s * 0.16, Math.PI / 2], vary: 0.06 });
  // Asa: horquilla de bronce y travesaño de madera.
  const y = PALA.end;
  for (const s of [-1, 1]) g.add(new TubeGeometry(new CatmullRomCurve3([new Vector3(0, y + 0.15, 0), new Vector3(s * 0.022, y + 0.115, 0), new Vector3(s * 0.066, y + 0.07, 0), new Vector3(s * 0.074, y + 0.012, 0)]), 14, 0.0135, 8, false), TONE.bronze, { vary: 0.07 });
  g.cyl(0.0195, 0.0195, 0.19, 10, TONE.wood, { at: [0, y + 0.012, 0], rot: [0, 0, Math.PI / 2], vary: 0.09 });
  // Jirón de toga anudado: de aquí tira cuando se cuelga de ella.
  const knot = PALA.blade - 0.2;
  for (const k of [-0.022, 0, 0.022]) g.torus(PALA.r + 0.008, 0.0125, 10, k ? TONE.marble : TONE.cobalt, { at: [0, knot + k, -0.012], rot: [Math.PI / 2 + 0.2, 0, 0], vary: 0.05 });
  for (const [s, l] of [[-1, 0.15], [1, 0.11]] as const) g.box(0.036, l, 0.007, TONE.marble, { at: [s * 0.034, knot - l / 2 - 0.012, -0.05], rot: [0.12, 0, s * 0.24], vary: 0.05 });
  return worn(g.build(true));
}
/** Filo claro, óxido a manchas y tierra en la punta. */
function worn(g: BufferGeometry): BufferGeometry {
  const [p, c] = [g.getAttribute('position'), g.getAttribute('color')];
  const n = (22 * 12 * 2 + 22 * 2 + 12 * 2) * 6;
  const mix = TONE.iron.clone();
  for (let i = 0; i < n; i++) {
    const [x, y] = [p.getX(i), p.getY(i)];
    const v = (y - PALA.blade) / (PALA.top - PALA.blade);
    const rim = Math.max(Math.abs(x) / bladeAt(v), v * 1.02);
    const stain = Math.sin(x * 34 + 1) + Math.sin(y * 27 + x * 11) + Math.sin(y * 61 - x * 23) * 0.6;
    mix.setRGB(c.getX(i), c.getY(i), c.getZ(i));
    mix.lerp(TONE.earth, 0.75 * Math.min(1, Math.max(0, stain * 0.8 - 0.35 + v * 0.5)));
    mix.lerp(TONE.edge, Math.min(1, Math.max(0, (rim - 0.88) * 9)));
    c.setXYZ(i, mix.r, mix.g, mix.b);
  }
  return g;
}

export const buildParts = () => ({
  pala: pala(), manoR: looseHand(-1, SKELETON.fore, HANDS, TONE.skin), manoL: looseHand(1, SKELETON.fore, HANDS, TONE.skin),
  ...Object.fromEntries(HEM.map((_, i) => [`bajo${i}`, panel(i)])),
});
