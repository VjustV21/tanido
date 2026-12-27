import { Color } from 'three';

/** Capas de la textura común. El orden es el del `sampler2DArray`. */
export const LAYER = { stone: 0, earth: 1, bronze: 2, wood: 3 } as const;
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

export interface WorldZone {
  id: string;
  /** Rectángulo en planta: x0, z0, x1, z1. */
  area: readonly [number, number, number, number];
  look: WorldLook;
}
export const ZONES: readonly WorldZone[] = [{ id: 'patio', area: [-22, -64, 22, -34], look: FOUNDRY }];
export const zoneAt = (x: number, z: number): WorldZone | undefined => ZONES.find(({ area: [x0, z0, x1, z1] }) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
