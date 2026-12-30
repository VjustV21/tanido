import type { BoxSolid, Mover, Progress, Prop, Solid, Spot, Surface, Zone } from './types';

/** Piezas con las que se escribe una región. Todo en metros y por su cara útil. */
export type V = readonly [number, number, number];
export const N = Math.PI;
export const E = Math.PI / 2;
export const W = -Math.PI / 2;

export const box = (c: V, h: V, surface: Surface, extra: Partial<BoxSolid> = {}): BoxSolid => ({ kind: 'box', c, h, surface, ...extra });
/** Plataforma por su cara de arriba. */
export const deck = (x: number, top: number, z: number, hx: number, hz: number, surface: Surface = 'losa', hy = 1.5): BoxSolid => box([x, top - hy, z], [hx, hy, hz], surface);
/** Pared por su base. */
export const wall = (x: number, y: number, z: number, hx: number, height: number, hz: number, extra: Partial<BoxSolid> = {}): BoxSolid => box([x, y + height / 2, z], [hx, height / 2, hz], 'muro', extra);
export const post = (x: number, y: number, z: number, r: number, height: number): Solid => ({ kind: 'cyl', c: [x, y + height / 2, z], r, hh: height / 2, surface: 'columna' });
export const spot = (x: number, y: number, z: number, yaw = N): Spot => ({ x, y: y + 0.05, z, yaw });
export const zone = (x: number, y: number, z: number, r: number): Zone => ({ x, y, z, r });
export const pt = (x: number, y: number, z: number) => ({ x, y, z });

/** Puerta que se hunde en el suelo. */
export const door = (id: string, c: V, h: V, placed: boolean): Mover => ({ id, solid: box(c, h, 'bronce'), away: [0, -h[1] * 2 - 0.4, 0], ms: placed ? 1300 : 320, placed, look: 'puerta' });
/** Trozo de barrio detenido en el aire. */
export const chunk = (id: string, x: number, top: number, z: number, hx: number, hz: number, away: V, ms = 1500): Mover => ({ id, solid: deck(x, top, z, hx, hz, 'losa', 0.45), away, ms, look: 'escombro' });

/** Fachada que cruza el camino con un hueco de `gap` metros de medio ancho en medio. */
export const front = (y: number, z: number, wide: number, gap: number, height: number, lintel: number): BoxSolid[] => {
  const side = (wide - gap) / 2;
  return [
    ...[-1, 1].map((s) => wall(s * (gap + side), y, z, side, height, 0.8)),
    box([0, y + lintel + (height - lintel) / 2, z], [gap, (height - lintel) / 2, 0.8], 'muro'),
  ];
};

export const has = (list: keyof Pick<Progress, 'cleared' | 'rung'>, ...ids: string[]) => (p: Progress): boolean => ids.every((i) => p[list].includes(i));

// Los adornos con los que se puede chocar son sólidos; el dibujo es suyo.
const BULK: Partial<Record<Prop['kind'], readonly [r: number, height: number]>> = { farol: [0.2, 3], cuba: [1.5, 1.7], velon: [0.75, 3.4] };
export function bulk(props: readonly Prop[]): Solid[] {
  return props.flatMap((p): Solid[] => {
    const b = BULK[p.kind];
    return b ? [{ kind: 'cyl', c: [p.x, p.y + b[1] / 2, p.z], r: b[0] * (p.s ?? 1), hh: b[1] / 2, surface: 'bronce', bare: true }] : [];
  });
}
