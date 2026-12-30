import { Color } from 'three';
import type { ArenaId } from '../../sim/endless/data';

/** Capas de la textura común. El orden es el del `sampler2DArray`. */
export const LAYER = { stone: 0, earth: 1, bronze: 2, wood: 3 } as const;
/**
 * Las de lo que se lleva o se mueve. Desde `steel` no hay textura propia: cada una toma prestada otra a su
 * escala (`BORROW`, en `material.ts`) y pone su aspereza y su forma de coger la luz. `fabric` es tela sin trama.
 */
export const WORN_LAYER = { ...LAYER, cloth: 4, wax: 5, steel: 6, skin: 7, hair: 8, leather: 9, fabric: 10 } as const;
export type Layer = keyof typeof LAYER;

/** Todo lo que distingue un sitio de otro. Una zona nueva es una entrada en `ZONES`, no código. */
export interface WorldLook {
  seed: number;
  /** Tinte de cada material sobre la paleta. */
  tint: Record<Layer, Color>;
  patina: Color;
  /** Metros que ocupa una repetición de la textura y fuerza del relieve. */
  scale: number;
  relief: number;
  /** Tierra acumulada: desde `base` sube `height` metros; `amount` cubre lo llano, a partir de esa inclinación. */
  earth: { base: number; height: number; amount: number; slope: number };
  env: { sky: Color; horizon: Color; glow: Color; ground: Color; intensity: number };
  /** Niebla que se posa: espesor en `base` y metros en que se disipa. */
  mist: { base: number; falloff: number; density: number };
  /** `bevel` en metros; `damage` 0..1, esquinas rotas y piezas que faltan. */
  shape: { bevel: number; damage: number };
  /** Piezas sueltas por metro de borde. */
  density: { rocks: number; ruins: number; bronze: number };
}

const c = (hex: string): Color => new Color(hex);
const FOUNDRY: WorldLook = {
  seed: 31,
  tint: { stone: c('#f4f0ff'), earth: c('#ffe0d4'), bronze: c('#ffd9b0'), wood: c('#ffd8c4') },
  patina: c('#4f9285'),
  scale: 3.2,
  relief: 1,
  earth: { base: 2, height: 1.5, amount: 0.5, slope: 0.75 },
  env: { sky: c('#34386e'), horizon: c('#57497f'), glow: c('#ff7d62'), ground: c('#2a1d3c'), intensity: 0.9 },
  mist: { base: 2, falloff: 1.6, density: 0.02 },
  shape: { bevel: 0.07, damage: 0.35 },
  density: { rocks: 0.9, ruins: 0.22, bronze: 0.14 },
};

/** Misma obra, otro barrio: solo lo que cambia. */
const vary = (base: number, seed: number, o: { [K in keyof WorldLook]?: Partial<WorldLook[K]> } = {}): WorldLook => ({
  ...FOUNDRY, seed, patina: (o.patina as Color) ?? FOUNDRY.patina, scale: (o.scale as number) ?? FOUNDRY.scale, relief: (o.relief as number) ?? FOUNDRY.relief,
  tint: { ...FOUNDRY.tint, ...o.tint },
  earth: { ...FOUNDRY.earth, base, ...o.earth },
  env: { ...FOUNDRY.env, ...o.env },
  mist: { ...FOUNDRY.mist, base, ...o.mist },
  shape: { ...FOUNDRY.shape, ...o.shape },
  density: { ...FOUNDRY.density, ...o.density },
});
const ALL = Infinity;

export interface WorldZone {
  id: string;
  /** Rectángulo en planta: x0, z0, x1, z1. */
  area: readonly [number, number, number, number];
  look: WorldLook;
}
/** Gana la primera que contenga el punto; la última lo contiene todo. */
export const ZONES: readonly [WorldZone, ...WorldZone[]] = [
  { id: 'calle', area: [-ALL, -34, ALL, ALL], look: vary(0, 12, { density: { rocks: 0.5, bronze: 0.06 }, shape: { damage: 0.25 } }) },
  { id: 'patio', area: [-22, -64, 22, -34], look: FOUNDRY },
  // Gradas: lo que se soltó; roca viva y casi sin polvo.
  { id: 'gradas', area: [-ALL, -84, 15, -34], look: vary(2, 23, { shape: { damage: 0.6 }, earth: { amount: 0.3 } }) },
  // Corro: hundido y verde de óxido.
  { id: 'corro', area: [15, -106, ALL, -34], look: vary(3, 47, { tint: { stone: c('#dfe9f2'), earth: c('#cfe6d8') }, patina: c('#57a08c'), earth: { amount: 0.75 }, density: { rocks: 1.1, ruins: 0.35 } }) },
  // Taller de cera: piedra tibia, hollín y poca niebla.
  { id: 'cera', area: [-ALL, -140, -24.5, -84], look: vary(8, 58, { tint: { stone: c('#ffe9df'), earth: c('#fff0d2') }, env: { horizon: c('#6a4a72') }, earth: { amount: 0.6 } }) },
  // Tendederos: altos y limpios, piedra violeta.
  { id: 'telas', area: [24.5, -140, ALL, -106], look: vary(14, 69, { tint: { stone: c('#eedfff') }, earth: { amount: 0.3 }, shape: { damage: 0.2 }, mist: { density: 0.012 } }) },
  { id: 'plaza', area: [-24.5, -140, 24.5, -84], look: vary(8, 71, { shape: { damage: 0.22 }, density: { ruins: 0.1 }, earth: { amount: 0.4 } }) },
  { id: 'atrio', area: [-ALL, -188, ALL, -140], look: vary(10, 83, { tint: { stone: c('#ffffff') }, density: { ruins: 0.3, bronze: 0.2 } }) },
  // Campanario: sillares oscuros y mucho bronce caído.
  { id: 'torre', area: [-ALL, -ALL, ALL, ALL], look: vary(20, 97, { tint: { stone: c('#dcd8f6'), bronze: c('#ffcf9c') }, density: { rocks: 0.6, bronze: 0.3 }, mist: { density: 0.01 } }) },
];
/** La Colmena: piedra tibia y, donde en otros barrios hay tierra, cera derramada. */
const hive = (base: number, seed: number, o: Parameters<typeof vary>[2] = {}): WorldLook => vary(base, seed, {
  ...o,
  tint: { stone: c('#ffe0a4'), earth: new Color(5.8, 4.9, 2.3), bronze: c('#ffd29a'), wood: c('#ffcfa8'), ...o.tint },
  earth: { amount: 0.72, height: 2.4, slope: 0.7, ...o.earth },
  env: { sky: c('#4a3a66'), horizon: c('#8a5a58'), glow: c('#ffb061'), ground: c('#4a2a20'), ...o.env },
  mist: { density: 0.012, ...o.mist },
  density: { rocks: 0.4, ruins: 0.12, bronze: 0.08, ...o.density },
});
const HIVE: readonly [WorldZone, ...WorldZone[]] = [
  { id: 'postigo', area: [-14, -11.9, 14, ALL], look: hive(4, 111, { earth: { amount: 0.4 } }) },
  { id: 'cirio', area: [-26, -118, 26, -44], look: hive(2, 122, { tint: { stone: c('#ffeab8') }, shape: { damage: 0.15 } }) },
  { id: 'muelle', area: [-19, -44, 19, -11.9], look: hive(2, 133) },
  // Pozo de las mechas: hundido, tiznado.
  { id: 'pozo', area: [19, -48, ALL, ALL], look: hive(0, 144, { tint: { stone: c('#c4a488') }, earth: { amount: 0.5 }, density: { rocks: 0.9 } }) },
  // El panal: alto y dorado.
  { id: 'panal', area: [26, -100, ALL, -48], look: hive(10, 155, { tint: { stone: c('#ffd27c') }, shape: { damage: 0.18 } }) },
  { id: 'velas', area: [-ALL, -86.5, -19, ALL], look: hive(6, 166, { tint: { stone: c('#ffe4b4') }, earth: { amount: 0.8 } }) },
  { id: 'celda', area: [-ALL, -112, -47, -86.5], look: hive(14, 177, { tint: { stone: c('#ecd2ff') }, earth: { amount: 0.45 } }) },
  { id: 'obrador', area: [-ALL, -ALL, ALL, ALL], look: hive(4, 188, { tint: { stone: c('#ecc08c'), bronze: c('#ffc27e') }, density: { rocks: 0.6, bronze: 0.24 } }) },
];

export interface Air {
  far: Color;
  low: Color;
  glow: Color;
}
/** Lo que distingue una región entera de otra. */
export interface RegionLook {
  zones: readonly [WorldZone, ...WorldZone[]];
  /** Niebla y cielo mientras el instante está detenido, y cuando vuelve a correr. */
  still?: Air;
  freed: Air;
  /** Luz principal; sin ella, la cálida común. */
  sun?: Color;
  /** La gran campana del horizonte. */
  bell: boolean;
  /** Lago de cera, por su altura. */
  lake?: number;
}
export const REGION_LOOKS: Record<string, RegionLook> = {
  caida: { zones: ZONES, freed: { far: c('#6d6fb4'), low: c('#2b2f6b'), glow: c('#ff9a72').multiplyScalar(0.8) }, bell: true },
  colmena: {
    zones: HIVE,
    still: { far: c('#744a42'), low: c('#1f1730'), glow: c('#ff9d52').multiplyScalar(0.55) },
    // Al apagarse la Madre, el ámbar se va y queda un alba fría.
    freed: { far: c('#7f8dbb'), low: c('#33406f'), glow: c('#ffd9b0').multiplyScalar(0.6) },
    sun: c('#ffdcae'), bell: false, lake: -6,
  },
};
export const zoneAt = (x: number, z: number, zones: RegionLook['zones'] = ZONES): WorldZone => zones.find(({ area: [x0, z0, x1, z1] }) => x >= x0 && x <= x1 && z >= z0 && z <= z1) ?? zones[0];

export const ROOM = vary(0, 7, { density: { ruins: 0.15 } });
/** Una arena entera: su obra, su aire y su luz. */
export interface StageLook {
  world: WorldLook;
  air?: Air;
  sun?: Color;
}
export const ARENA_LOOKS: Record<ArenaId, StageLook> = {
  brocal: { world: vary(0, 211, { density: { rocks: 0.6, bronze: 0.2 } }) },
  // Piedra verdosa y aire de agua vieja.
  aljibe: {
    world: vary(0, 223, { tint: { stone: c('#cfe9e2'), earth: c('#bfe0cf') }, patina: c('#4fa694'), earth: { amount: 0.8, height: 2.4 }, mist: { density: 0.03 } }),
    air: { far: c('#3f7f8c'), low: c('#14313f'), glow: c('#8fe0c4').multiplyScalar(0.5) }, sun: c('#d8f2e6'),
  },
  cereria: { world: hive(0, 237, { density: { rocks: 0.3, bronze: 0.2 } }), air: { far: c('#7a4a3a'), low: c('#23162a'), glow: c('#ffa256').multiplyScalar(0.6) }, sun: c('#ffd9a4') },
  // Lo más alto: piedra clara, noche violeta.
  corona: {
    world: vary(0, 251, { tint: { stone: c('#f2e6ff'), bronze: c('#ffd7a0') }, earth: { amount: 0.25 }, shape: { damage: 0.5 }, density: { ruins: 0.3, bronze: 0.4 }, mist: { density: 0.008 } }),
    air: { far: c('#7a5aa8'), low: c('#241a52'), glow: c('#ffb0d0').multiplyScalar(0.7) }, sun: c('#ffe6ee'),
  },
};
/** Piezas que se mueven: sin tierra ni niebla propia. La textura va pegada a ellas. */
/** El pueblo de tejados, a pleno sol: colores tal cual, sin polvo violeta ni niebla en el suelo. */
export const VILLAGE = vary(-1e4, 311, {
  tint: { stone: c('#ffffff'), earth: c('#ffffff'), bronze: c('#ffe2b8'), wood: c('#ffffff') }, scale: 2.6, relief: 0.8,
  env: { sky: c('#5fb6d6'), horizon: c('#ffe9c4'), glow: c('#fff0cf'), ground: c('#c98b5c'), intensity: 0.75 }, earth: { height: 1, amount: 0 }, mist: { density: 0 },
});
/** La mina: roca fría y mojada, casi sin luz de ambiente. Lo que se ve, lo enseña la lámpara. */
export const MINE = vary(-1e4, 419, {
  tint: { stone: c('#ffffff'), earth: c('#ffffff'), bronze: c('#d8b08a'), wood: c('#ffffff') }, scale: 2.2, relief: 1.1, patina: c('#4a2f22') as never,
  env: { sky: c('#141a26'), horizon: c('#1f2836'), glow: c('#3a3030'), ground: c('#0c0e14'), intensity: 0.32 }, earth: { height: 1, amount: 0 }, mist: { density: 0 },
});
/** El teatro: terciopelo, dorados y madera encerada. Colores tal cual y muy poca luz de ambiente. */
export const THEATRE = vary(-1e4, 523, {
  tint: { stone: c('#ffffff'), earth: c('#ffffff'), bronze: c('#ffdca0'), wood: c('#ffffff') }, scale: 2.4, relief: 0.55, patina: c('#6a4a2a') as never,
  env: { sky: c('#2a1c2c'), horizon: c('#4a2f30'), glow: c('#ffc27a'), ground: c('#1c1014'), intensity: 0.42 }, earth: { height: 1, amount: 0 }, mist: { density: 0 },
});
/** La ciudad de noche: adoquín mojado, pizarra y hierro. Fría, para que la poca luz que hay se note. */
export const NIGHT = vary(-1e4, 733, {
  tint: { stone: c('#ffffff'), earth: c('#ffffff'), bronze: c('#c8b494'), wood: c('#ffffff') }, scale: 2.3, relief: 0.9, patina: c('#2c3448') as never,
  env: { sky: c('#1c2342'), horizon: c('#2c3354'), glow: c('#7a6ab0'), ground: c('#0c0e18'), intensity: 0.5 }, earth: { height: 1, amount: 0 }, mist: { density: 0 },
});
/** La noche de la grieta: bronce que aún brilla y piedra que se está cayendo. */
export const RUPTURE = vary(-1e4, 1212, {
  tint: { stone: c('#ffffff'), earth: c('#ffffff'), bronze: c('#d8b48a'), wood: c('#ffffff') }, scale: 2.6, relief: 1.05, patina: c('#5a4438') as never,
  env: { sky: c('#2a2348'), horizon: c('#6a3f52'), glow: c('#ff8a66'), ground: c('#140e20'), intensity: 0.55 }, earth: { height: 1, amount: 0 }, mist: { density: 0 },
});
export const LOOSE = vary(-1e4, 5, { scale: 2, earth: { height: 1, amount: 0 }, mist: { density: 0 } });
/** La Campana y las agujas: la misma textura a escala de montaña. */
export const HORIZON = vary(-1e4, 5, { scale: 46, relief: 0.7, earth: { height: 1, amount: 0 }, mist: { density: 0 } });
/** Armas, enemigos y personajes: textura menuda y óxido apagado. */
export const WORN = vary(-1e4, 5, { scale: 0.62, relief: 0.8, patina: c('#4c5a4a') as never, env: { intensity: 0.55 }, earth: { height: 1, amount: 0 }, mist: { density: 0 } });
export const FINISH = { bevel: 0.05, damage: 0.12, wear: 0.18 };
