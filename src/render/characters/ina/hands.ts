import { Matrix4, type BufferGeometry } from 'three';
import { Clay, ball, cord, rows, slab, trunk, type Lump, type Mass } from '../../clay';
import { TONE } from './tones';

type P4 = readonly [x: number, y: number, z: number, r: number];
/** Grueso de los dedos, del índice al meñique, y su sitio a lo largo de lo que agarran (+Z, el pulgar). */
const FINGERS = [[0.0092, 0.029], [0.0096, 0.01], [0.0092, -0.009], [0.0082, -0.0265]] as const;
/** Muñeca y palma. Lo que se empuña pasa por el +Z de la muñeca, pegado a la palma. */
export function palms(s: -1 | 1, fore: number): Mass[] {
  const n = s < 0 ? 'R' : 'L';
  const y = -fore;
  return [
    { cell: 0.0095, blend: 0.01, lumps: [trunk(`farm${n}`, rows([[y + 0.16, 0.037], [y + 0.1, 0.031], [y + 0.055, 0.0265], [y + 0.04, 0.024]]), TONE.skin)] },
    {
      cell: 0.0082, blend: 0.013,
      lumps: [
        trunk(`palm${n}`, rows([[y + 0.085, 0.022], [y + 0.066, 0.0262], [y + 0.036, 0.0275]]), TONE.skin),
        slab(`palm${n}`, [s * 0.0285, y + 0.006, 0], [0.0125, 0.038, 0.0375], 0.0115, TONE.skin),
        ball(`palm${n}`, [s * 0.017, y + 0.036, 0.023], [0.017, 0.021, 0.016], TONE.skin),
      ],
    },
  ];
}
/** El pulgar primero, y cada dedo en su propia malla. */
const hand = (lumps: readonly Lump[]): BufferGeometry[] => lumps.map((l) => new Clay(new Map([['mano', new Matrix4()]])).add({ cell: 0.0056, blend: 0.0022, lumps: [l] }).build().geometry);
const finger = (pts: readonly P4[]): Lump => cord('mano', pts, TONE.skin);
/** Un dedo enrollado: del nudillo, alrededor de una barra de radio `R`, hasta que la yema vuelve a la palma. */
const curl = (s: number, fore: number, z: number, r: number, R: number, cy: number): Lump => finger([[18, 0.0085], [58, 0.002], [100, 0], [145, 0], [190, 0], [222, 0]].map(([deg, more]) => {
  const [a, d] = [(deg! * Math.PI) / 180, R + r * 0.93 + more!];
  return [s * Math.cos(a) * d, cy - fore - Math.sin(a) * d, z, r * (deg! > 200 ? 0.86 : 1)] as const;
}));
/** El pulgar cruza por encima de las yemas. */
const thumb = (s: number, fore: number, R: number, cy: number): Lump => finger([[s * 0.016, 0.04, 0.026, 0.0118], [s * -0.006, 0.034 + cy, 0.034, 0.0108], [s * -(R + 0.011), 0.018 + cy, 0.0385, 0.0098], [s * -(R + 0.0165), -0.006 + cy, 0.0375, 0.0086]].map(([x, y, z, r]) => [x!, y! - fore, z!, r!] as const));

/** Puño cerrado sobre una empuñadura de radio `R`. */
const fist = (s: -1 | 1, fore: number, R: number): BufferGeometry[] => hand([thumb(s, fore, R, 0), ...FINGERS.map(([r, z]) => curl(s, fore, z, r, R, 0))]);
/** Mano del revólver: tres dedos en la culata y el índice estirado junto al armazón, fuera del gatillo. */
function gunHand(fore: number, R: number): BufferGeometry[] {
  return hand([
    thumb(-1, fore, R, -lean(0.03)),
    finger([[-0.0305, -0.018 - fore, 0.028, 0.0096], [-0.0302, -0.046 - fore, 0.033, 0.0092], [-0.0298, -0.07 - fore, 0.036, 0.0086], [-0.0288, -0.092 - fore, 0.038, 0.0076]]),
    ...FINGERS.slice(1).map(([r, z]) => curl(-1, fore, z - 0.004, r, R, -lean(z - 0.004))),
  ]);
}
/** Mano suelta: los dedos caen un poco doblados, más cuanto más lejos del índice. */
const restHand = (s: -1 | 1, fore: number): BufferGeometry[] => hand([
  finger([[s * 0.018, 0.034 - fore, 0.03, 0.0116], [s * 0.012, 0.008 - fore, 0.042, 0.0104], [s * 0.007, -0.02 - fore, 0.043, 0.0088]]),
  ...FINGERS.map(([r, z], i) => {
    const [l, c] = [[0.95, 1, 0.94, 0.78][i]!, 1 + i * 0.16];
    return finger([[s * 0.0285, -0.02 - fore, z, r * 1.04], [s * 0.0275, -0.02 - 0.03 * l - fore, z, r], [s * (0.0275 - 0.009 * c), -0.02 - 0.055 * l - fore, z * 0.98, r * 0.94], [s * (0.0275 - 0.023 * c), -0.02 - 0.073 * l - fore, z * 0.96, r * 0.84]]);
  }),
]);

/** Por dónde pasa el eje de la culata a cada altura de la mano. */
export const lean = (z: number): number => 0.25 * z - 0.001;
/** Todas sus manos: en cada cuadro se ve una por lado. */
export const buildHands = (fore: number) => ({ puñoR: fist(-1, fore, 0.0172), puñoL: fist(1, fore, 0.0172), vainaL: fist(1, fore, 0.0205), tiroR: gunHand(fore, 0.0158), manoR: restHand(-1, fore) });
