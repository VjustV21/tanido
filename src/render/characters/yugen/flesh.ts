import type { Color } from 'three';
import { faceBones, flexFace, type FaceDef } from '../../anim/face';
import { digits, handBones } from '../../anim/fingers';
import type { Temper } from '../../anim/life';
import { Clay, ball, channels, cord, rows, slab, trunk, type Lump, type Mass, type Skin, type Slice } from '../../clay';
import { sculptPose } from '../../bodyRig';
import { Geo } from '../../geo';
import { EYES, JACKET, SEWN, SHIN_CUTS, SKELETON, SOLE, THIGH_CUTS, baggy, boot, chest, drape, head, irises, lapel, lids, pelvis, quilt, skull, tube } from './body';
import { TONE } from './tones';

const { upper: UPPER, fore: FORE, thigh: THIGH } = SKELETON;
const RAD = Math.PI / 180;
/** Valor entre puntos [x, y] ordenados. */
const curve = (pts: readonly (readonly [number, number])[], x: number): number => {
  let i = 0;
  while (i < pts.length - 2 && x > pts[i + 1]![0]) i++;
  const [a, b] = [pts[i]!, pts[i + 1]!];
  return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
};

/** Camiseta gris plomo: pecho ancho y cintura firme. */
const shirtMass = (): Mass => ({
  cell: 0.025, blend: 0.02,
  lumps: [
    trunk('chest', [
      { y: -0.08, rx: 0.165, rz: 0.13 }, { y: 0.1, rx: 0.168, rz: 0.134 }, { y: 0.27, rx: 0.198, rz: 0.15, z: 0.002 }, { y: 0.39, rx: 0.215, rz: 0.158 },
      { y: 0.49, rx: 0.196, rz: 0.14, z: -0.004 }, { y: 0.545, rx: 0.14, rz: 0.112, z: -0.006 }, { y: 0.582, rx: 0.094, rz: 0.09, z: -0.006 },
    ], TONE.lead, { square: 0.86, puff: (y, a) => 0.0035 * Math.sin(a * 7 + y * 22) + 0.003 * Math.sin(y * 34 - a * 3) }),
    ...[-1, 1].map((s) => ball('chest', [s * 0.075, 0.39, 0.115], [0.085, 0.062, 0.045], TONE.lead, { k: 0.04 })),
  ],
});

/** Chaqueta acolchada y sus mangas: canales hinchados, uno encima de otro, como los anillos de una campana. */
function jacketMass(): Mass {
  const trunkPuff = channels(JACKET.slice(0, 4).map((c) => c.y), 0.024, 0.009);
  const [upL, foreL, upR] = [[-0.03, -0.145, -0.26, -0.365], [0.02, -0.09, -0.2, -0.27], [-0.03, -0.14, -0.235]] as const;
  // Entre costuras, arrugas cortas que tiran de ellas.
  const pull = (y: number, a: number): number => 0.0028 * Math.sin(a * 8 + Math.sin(y * 31) * 1.4);
  const sleeve = (bone: string, list: readonly (readonly [number, number])[], seams: readonly number[], soft: number): Lump => {
    const puff = channels(seams, 0.013, 0.003);
    return trunk(bone, rows(list, 1.04), TONE.ivory, { puff: (y, a) => puff(y) + pull(y, a), soft: baggy(0.02, soft) });
  };
  const cap = [[0.112, 0.02], [0.088, 0.064], [0.045, 0.094], [0.002, 0.107]] as const;
  return {
    cell: 0.0195, blend: 0.03, grip: 0.016,
    lumps: [
      trunk('chest', JACKET, TONE.ivory, { square: 0.86, puff: (y, a) => {
        // Junto a la abertura el acolchado muere en la vista.
        const edge = Math.abs(a) / RAD - curve(JACKET.map((c) => [c.y, c.arc![0]] as const), y);
        return (trunkPuff(y) + pull(y, a)) * Math.min(1, Math.max(0.25, edge / 16));
      }, soft: lapel }),
      sleeve('uarmL', [...cap, [-0.03, 0.116], [-0.145, 0.108], [-0.26, 0.1], [-0.365, 0.09]], upL, -0.365),
      sleeve('farmL', [[0.075, 0.05], [0.04, 0.082], [0, 0.092], [-0.09, 0.092], [-0.2, 0.086], [-0.262, 0.064], [-0.285, 0.054]], foreL, -0.265),
      sleeve('uarmR', [...cap, [-0.03, 0.116], [-0.14, 0.108], [-0.24, 0.096]], upR, -0.235),
    ],
    // Abierta por delante, con vista de jade.
    carve: [{
      bone: 'chest', min: [-0.26, -0.1, 0], max: [0.26, 0.64, 0.24], color: TONE.jadeDeep, k: 0.012,
      d(x, y, z) {
        const c = curve(JACKET.map((q) => [q.y, q.rx * Math.sin(q.arc![0] * RAD) ** 0.86] as const), y);
        return Math.max(Math.abs(x) - c, 0.02 - z);
      },
    }],
  };
}

/** Pantalón ancho: cadera y dos perneras con pliegues, recogidas en el tobillo. */
function trouserMass(): Mass {
  // Pliegues largos que caen de la cadera y otros, cruzados, detrás de la rodilla.
  const fall = (y: number, a: number): number => 0.007 * Math.sin(a * 5 + Math.sin(y * 9) * 1.2) + 0.003 * Math.sin(a * 11 - y * 14);
  const knee = (y: number, a: number, at: number): number => 0.008 * Math.sin(y * 62 + a * 1.4) * Math.exp(-(((y - at) / 0.075) ** 2));
  return {
    cell: 0.0235, blend: 0.03, grip: 0.028,
    lumps: [
      trunk('pelvis', [{ y: 0.1, rx: 0.17, rz: 0.134 }, { y: 0.02, rx: 0.186, rz: 0.146 }, { y: -0.08, rx: 0.2, rz: 0.15 }, { y: -0.15, rx: 0.176, rz: 0.134 }, { y: -0.2, rx: 0.105, rz: 0.09 }], TONE.coal, { square: 0.88, puff: (y, a) => 0.003 * Math.sin(a * 10 + y * 20) }),
      ...['', ':1'].flatMap((t) => [
        trunk(`thigh${t}`, THIGH_CUTS, TONE.coal, { puff: (y, a) => fall(y, a) + knee(y, a, -THIGH + 0.03), soft: baggy(-0.06, -THIGH - 0.03) }),
        trunk(`shin${t}`, SHIN_CUTS, TONE.coal, { puff: (y, a) => fall(y, a) * Math.min(1, (y + 0.4) * 9) + knee(y, a, -0.33) * 0.8, soft: baggy(0.03, -0.385) }),
      ]),
    ],
  };
}

/** Brazo derecho al aire. */
const armMass = (): Mass => ({
  cell: 0.0125, blend: 0.022, grip: 0.012,
  lumps: [
    trunk('uarmR', rows([[-0.19, 0.068], [-0.25, 0.066], [-UPPER, 0.056], [-UPPER - 0.03, 0.045]]), TONE.skin),
    trunk('farmR', rows([[0.045, 0.034], [0.02, 0.055], [-0.05, 0.067], [-0.11, 0.0695], [-0.19, 0.06], [-0.27, 0.046], [-0.345, 0.04]], 1.08), TONE.skin),
  ],
});

const rapado = (x: number, y: number, z: number): Color => {
  const deg = Math.abs(Math.atan2(x, z)) / RAD;
  return y > 0.03 && deg > curve([[0.03, 112], [0.074, 99], [0.112, 77], [0.15, 44], [0.19, 18]], y) ? TONE.shaved : TONE.skin;
};
/** Cabeza y cuello: cráneo ancho, ceño fuerte, nariz rota de lado y media sonrisa. */
function headMass(): Mass {
  const s = [-1, 1] as const;
  return {
    cell: 0.0068, blend: 0.014, grip: 0.02,
    lumps: [
      trunk('head', [-0.052, -0.028, 0.004, 0.036, 0.074, 0.112, 0.15, 0.186, 0.204].map((y) => skull(y)), rapado, { square: 0.92 }),
      trunk('chest', [{ y: 0.5, rx: 0.125, rz: 0.092, z: -0.014 }, { y: 0.565, rx: 0.082, rz: 0.078, z: -0.008 }, { y: 0.63, rx: 0.069, rz: 0.069 }, { y: 0.7, rx: 0.064, rz: 0.066 }], TONE.skin, { k: 0.03 }),
      cord('head', [[-0.07, 0.101, 0.078, 0.01], [-0.034, 0.106, 0.1, 0.0125], [0, 0.103, 0.105, 0.0095], [0.034, 0.109, 0.1, 0.0125], [0.07, 0.106, 0.078, 0.01]], TONE.skin),
      ...s.map((k) => ball('head', [k * 0.06, 0.06, 0.076], [0.028, 0.019, 0.026], TONE.skin, { k: 0.022, turn: k * 0.35 })),
      ball('head', [0, -0.036, 0.082], [0.034, 0.022, 0.026], TONE.skin, { k: 0.02 }),
      cord('head', [[0, 0.1, 0.103, 0.0095], [0.004, 0.079, 0.121, 0.0112], [-0.002, 0.058, 0.131, 0.0148]], TONE.skin, { k: 0.01 }),
      ...s.map((k) => ball('head', [k * 0.0165 - 0.001, 0.0535, 0.118], [0.0105, 0.0095, 0.013], TONE.skin, { k: 0.007 })),
      cord('head', [[-0.024, 0.0185, 0.106, 0.004], [-0.007, 0.0225, 0.1145, 0.0052], [0.009, 0.023, 0.1145, 0.0052], [0.029, 0.027, 0.104, 0.004]], TONE.lip, { k: 0.004 }),
      cord('head', [[-0.02, 0.0135, 0.106, 0.0045], [0, 0.0095, 0.113, 0.0066], [0.024, 0.0195, 0.105, 0.0045]], TONE.lip, { k: 0.004 }),
      ...s.map((k) => ball('head', [k * 0.106, 0.067, -0.008], [0.0095, 0.031, 0.02], TONE.skin, { k: 0.008, turn: k * 0.18 })),
    ],
    carve: [
      ...s.map((k) => ({ ...ball('head', [k * 0.04, 0.0862, 0.116], [0.0235, 0.0135, 0.019], TONE.skin, { k: 0.012 }), color: undefined as never })),
      ...s.map((k) => ({ ...ball('head', [k * 0.118, 0.069, 0], [0.0085, 0.019, 0.011], TONE.skin, { k: 0.006 }), color: undefined as never })),
    ],
  };
}

/** Pelo, barba, bigote y cejas: mechones gruesos que se funden en la raíz. */
function hairMass(): Mass {
  const silver = TONE.silver;
  const lock = (pts: readonly (readonly [number, number, number, number])[], k = 0.006): Lump => cord('head', pts, silver, { k });
  const jaw: Slice[] = [
    skull(0.112, 0.005), skull(0.078, 0.01), skull(0.044, 0.014), skull(0.008, 0.017), skull(-0.02, 0.022), { y: -0.05, rx: 0.079, rz: 0.066, z: 0.062 },
    { y: -0.076, rx: 0.056, rz: 0.05, z: 0.07 }, { y: -0.092, rx: 0.024, rz: 0.024, z: 0.076 },
  ];
  const strands = (y: number, a: number): number => 0.0024 * Math.sin(a * 21 + y * 38) + 0.0016 * Math.sin(a * 13 - y * 60);
  const shell = trunk('head', jaw, silver, { square: 0.92, puff: strands });
  // Por arriba, la línea de la barba: bajo el labio, por el carrillo y hasta la patilla.
  const top = [[0, 0.0065], [15, 0.0085], [27, 0.02], [50, 0.046], [76, 0.084], [90, 0.112], [180, 0.112]] as const;
  const beard: Lump = {
    ...shell,
    d(x, y, z) {
      const deg = Math.abs(Math.atan2(x, z)) / RAD;
      const back = y < -0.03 ? -z - 0.012 : (deg - 103) * 0.0017;
      return Math.max(shell.d(x, y, z), (y - curve(top, deg)) * 0.8, back);
    },
  };
  const swept = [-0.066, -0.044, -0.022, 0, 0.022, 0.044, 0.066].map((x, i) => {
    const up = [0, 0.004, 0.009, 0.013, 0.008, 0.005, 0][i]!;
    const lean = Math.sin(i * 2.3) * 0.006;
    return lock([[x * 0.92, 0.166, 0.082 - Math.abs(x) * 0.35, 0.014], [x * 1.04 + lean, 0.194 + up, 0.055, 0.0175], [x + lean, 0.207 + up, 0.005, 0.0185], [x * 0.78, 0.207 + up, -0.05, 0.0175], [x * 0.3, 0.212, -0.1, 0.012]], 0.005);
  });
  const face = [-1, 1].flatMap((s) => {
    const up = s > 0 ? 0.013 : 0.002;
    return [
      lock([[s * 0.004, 0.0385, 0.127, 0.0085], [s * 0.028, 0.0335, 0.124, 0.0105], [s * 0.053, 0.021 + up, 0.108, 0.0085], [s * 0.07, 0.018 + up * 1.4, 0.093, 0.003]], 0.004),
      lock([[s * 0.006, 0.045, 0.124, 0.0065], [s * 0.032, 0.0405, 0.118, 0.008], [s * 0.057, 0.031 + up, 0.1, 0.0065], [s * 0.074, 0.03 + up, 0.086, 0.003]], 0.004),
    ];
  });
  return {
    cell: 0.0075, blend: 0.006,
    lumps: [
      trunk('head', [skull(0.15, 0.004), skull(0.186, 0.008), skull(0.202, 0.012)], silver, { square: 0.92 }), ...swept,
      // Nudo alto, con las puntas que se escapan.
      ball('head', [0, 0.226, -0.126], [0.049, 0.04, 0.045], silver, { puff: (x, y, z) => 0.0026 * Math.sin(Math.atan2(y, x) * 9 + z * 60) }),
      ...[[-0.022, 0.5], [0.02, -0.4], [0, 0], [-0.008, 0.9]].map(([x, r]) => lock([[x!, 0.222, -0.15, 0.014], [x! + r! * -0.02, 0.21, -0.184, 0.01], [x! + r! * -0.05, 0.18, -0.205, 0.0025]])),
      beard,
      ...[-0.036, -0.018, 0, 0.018, 0.036].map((x, i) => lock([[x, -0.05, 0.112 - Math.abs(x) * 0.5, 0.0135], [x * 0.86, -0.075, 0.115 - Math.abs(x) * 0.6, 0.011], [x * 0.5 + (i % 2) * 0.006, -0.1, 0.104, 0.0025]])),
      lock([[0.001, 0.001, 0.1165, 0.0055], [0.001, -0.022, 0.116, 0.0095]]),
      ...face,
      // Cejas espesas; la izquierda, levantada: algo le hace gracia.
      lock([[-0.016, 0.1065, 0.1135, 0.0062], [-0.041, 0.1115, 0.1105, 0.0095], [-0.069, 0.103, 0.087, 0.0042]], 0.004),
      lock([[0.018, 0.1125, 0.1135, 0.0062], [0.044, 0.1245, 0.1065, 0.0095], [0.071, 0.115, 0.084, 0.0042]], 0.004),
    ],
    carve: [{ ...cord('head', [[-0.022, 0.0175, 0.12, 0.0055], [0, 0.0175, 0.128, 0.006], [0.026, 0.0235, 0.12, 0.0055]], TONE.lip, { k: 0.005 }), color: undefined as never }],
  };
}

/** Guantes de cuero sin dedos y dedos cerrados alrededor del +Z de la muñeca. */
function handMasses(): Mass[] {
  return ([[-1, 'R'], [1, 'L']] as const).flatMap(([s, n]) => {
    const [palm, fist, y] = [`palm${n}`, `fist${n}`, -FORE];
    const glove: Mass = {
      cell: 0.0088, blend: 0.016,
      lumps: [
        trunk(palm, rows([[y + 0.105, 0.0475], [y + 0.095, 0.05], [y + 0.075, 0.045], [y + 0.04, 0.036]]), TONE.leather),
        slab(palm, [s * 0.029, y + 0.01, 0.001], [0.0165, 0.046, 0.044], 0.014, TONE.leather),
        ball(palm, [s * 0.013, y + 0.044, 0.03], [0.021, 0.026, 0.019], TONE.leather),
        ...[0, 1, 2, 3].map((i) => cord(palm, [[s * 0.041, y - 0.012, 0.033 - i * 0.0215, 0.0085], [s * 0.034, y - 0.034, 0.033 - i * 0.0215, 0.0108]], TONE.leather, { k: 0.006 })),
      ],
    };
    const grip: Mass = {
      cell: 0.0068, blend: 0.003, grip: 0.004,
      lumps: [
        ...[0, 1, 2, 3].map((i) => {
          const z = 0.033 - i * 0.0215;
          const r = [0.0108, 0.0112, 0.0108, 0.0096][i]!;
          return cord(digits(fist)[i]!, [[s * 0.035, y - 0.032, z, r], [s * 0.006, y - 0.0475, z, r * 1.02], [s * -0.03, y - 0.032, z, r], [s * -0.034, y + 0.004, z, r * 0.88]], TONE.skin);
        }),
        cord(fist, [[s * 0.014, y + 0.046, 0.04, 0.0135], [s * -0.016, y + 0.044, 0.046, 0.0125], [s * -0.034, y + 0.016, 0.04, 0.0105]], TONE.skin),
      ],
    };
    return [glove, grip];
  });
}

/** Bota pesada: empeine, caña y puntera de acero. La suela y las hebillas van aparte. */
const bootMass = (): Mass[] => ['', ':1'].flatMap((t) => {
  const b = `boot${t}`;
  const crease = (y: number, a: number): number => 0.0035 * Math.sin(y * 95 + Math.cos(a) * 2);
  const foot = (k: number, color: Color): Lump[] => [
    cord(b, [[0, -0.008, -0.036, 0.05 * k], [0, -0.004, 0.03, 0.053 * k], [0, -0.014, 0.09, 0.05 * k], [0, -0.018, 0.15, 0.0475 * k], [0, -0.021, 0.17, 0.042 * k]], color),
    ...[-1, 1].map((s) => cord(b, [[s * 0.014, -0.022, 0.07, 0.044 * k], [s * 0.017, -0.026, 0.145, 0.042 * k]], color)),
  ];
  const floor = { bone: b, min: [-0.2, -0.2, -0.2], max: [0.2, 0, 0.3], k: 0.004, d: (_x: number, y: number) => y + SOLE - 0.02 } as const;
  return [{
    cell: 0.0115, blend: 0.03,
    lumps: [
      trunk(b, rows([[0.17, 0.069], [0.1, 0.068], [0.04, 0.063], [-0.02, 0.056]]), TONE.boot, { puff: crease }),
      ...foot(1, TONE.boot),
    ],
    carve: [floor],
  }, {
    // Puntera: otra pieza, un poco más gruesa, para que el canto salga limpio.
    cell: 0.011, blend: 0.02, lumps: foot(1.06, TONE.steelDark),
    carve: [floor, { bone: b, min: [-0.2, -0.2, -0.2], max: [0.2, 0.2, 0.16], k: 0.006, d: (_x, _y, z) => z - 0.132 }],
  }];
});

/** Pesado: tarda en arrancar, se pasa al frenar y todo lo que lleva encima llega después. */
export const TEMPER: Temper = { lean: 1.3, follow: 8.5, firm: 0.6, drag: 1.35, breath: 1.3, shift: 1.15, tire: 1.1 };
export const FACE: FaceDef = {
  eye: EYES, lid: 0.6, look: 0.0024,
  brow: { at: [0.043, 0.114, 0.107], r: 0.037 },
  jaw: { at: [0, -0.045, 0.088], r: 0.078, hinge: [0.03, 0.01], mouth: 0.016, open: 0.13 },
};

/** El cuerpo de Yugen: carne y ropa en una sola malla, con lo duro prendido encima. */
export function buildSkin(): Skin {
  const g = (): Geo => new Geo(SEWN);
  const bind = sculptPose(SKELETON);
  faceBones(bind);
  handBones(bind, 'fistR', 'fistL');
  const clay = new Clay(bind);
  for (const m of [shirtMass(), jacketMass(), trouserMass(), armMass(), headMass(), hairMass(), ...handMasses(), ...bootMass()]) clay.add(m);
  flexFace(clay, FACE);
  // Puño de punto a la izquierda; a la derecha, dos vueltas que enseñan el forro.
  const knit = drape(g(), quilt(tube([[-0.262, 0.06], [-0.29, 0.053], [-0.318, 0.05]]), 0.004), TONE.jadeDeep, { seg: 10, thick: 0.01 });
  const cuffs = drape(g(), quilt(tube([[-0.215, 0.106], [-0.268, 0.11]]), 0.014), TONE.jadeDeep, { seg: 10, thick: 0.03, vary: 0.04 });
  drape(cuffs, quilt(tube([[-0.256, 0.099], [-0.302, 0.1]]), 0.013), TONE.ivoryShade, { seg: 10, thick: 0.03, vary: 0.04 });
  const ankle = g();
  drape(ankle, quilt(tube([[-0.375, 0.084], [-0.408, 0.08]]), 0.004), TONE.brassDark, { seg: 10, thick: 0.012, vary: 0.06 });
  drape(ankle, quilt(tube([[-0.4, 0.08], [-0.425, 0.09], [-0.44, 0.082]]), 0.003), TONE.coal, { seg: 10, thick: 0.014, vary: 0.05 });
  clay.pin('chest', chest().build(true)).pin('head', head().build(true)).pin('mirada', irises().build(true)).pin('parpado', lids().build(true)).pin('pelvis', pelvis().build(true)).pin('farmL', knit.build(true)).pin('uarmR', cuffs.build(true));
  for (const t of ['', ':1']) clay.pin(`shin${t}`, ankle.build(true)).pin(`boot${t}`, boot().build(true));
  return clay.build();
}
