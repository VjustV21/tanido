import type { ArenaId } from '../endless/data';
import { post, spot } from './build';
import type { LevelDef, Solid } from './types';

/** Las cuatro arenas de «Sin Campana». El centro queda despejado: aquí se pelea, no se explora. */

const disc = (r: number): Solid => ({ kind: 'cyl', c: [0, -1.5, 0], r, hh: 1.5, surface: 'losa' });
/** Pretil alrededor, menos los tramos de `gaps`. */
function parapet(r: number, n: number, height: number, gaps: readonly number[] = []): Solid[] {
  const half = Math.tan(Math.PI / n) * r;
  return Array.from({ length: n }, (_, i): Solid | null => {
    if (gaps.includes(i)) return null;
    const a = (i / n) * Math.PI * 2;
    return { kind: 'box', c: [Math.sin(a) * (r - 0.4), height / 2, Math.cos(a) * (r - 0.4)], h: [half, height / 2, 0.4], ry: a, surface: 'muro', runnable: height > 2.5 };
  }).filter((s) => s !== null);
}
const ring = (r: number, angles: readonly number[], f: (x: number, z: number, i: number) => Solid[]): Solid[] => angles.flatMap((a, i) => f(Math.sin(a) * r, Math.cos(a) * r, i));
const turns = (n: number, from = 0): number[] => Array.from({ length: n }, (_, i) => from + (i / n) * Math.PI * 2);

const arena = (name: string, r: number, solids: readonly Solid[], anchors: LevelDef['anchors'] = []): LevelDef => ({
  name, solids: [disc(r), ...solids], spawn: spot(0, 0, r * 0.45), roamRadius: r - 2, voidY: -14, residents: [], anchors,
});

export const ARENAS: Record<ArenaId, LevelDef> = {
  /** Boca de un pozo: redonda, cerrada y sin nada en medio. */
  brocal: arena('El Brocal', 21, [
    ...parapet(21, 24, 1.1),
    ...ring(18.6, turns(6, 0.5), (x, z, i) => [post(x, 0, z, 0.9, [4.5, 2.6, 6][i % 3]!)]),
  ], [{ x: 9, y: 7, z: 5 }, { x: -9, y: 7, z: -5 }]),
  /** Depósito seco: muros altos por los que correr y cuatro pilares que parten la pelea. */
  aljibe: arena('El Aljibe seco', 23, [
    ...parapet(23, 16, 6),
    ...ring(10.5, turns(4, Math.PI / 4), (x, z) => [post(x, 0, z, 1.2, 7)]),
  ], [{ x: 0, y: 7.5, z: 0 }]),
  /** Taller de velas: seis cirios apagados y poco sitio. */
  cereria: arena('La Cerería', 19.5, [
    ...parapet(19.5, 20, 2),
    ...ring(16.4, turns(6), (x, z, i) => [post(x, 0, z, 0.75 + (i % 2) * 0.35, 3 + (i % 3) * 1.4)]),
    ...ring(6.5, turns(3, 1), (x, z) => [post(x, 0, z, 0.55, 2.2)]),
  ]),
  /** Lo alto de la torre: pretil roto, y por los huecos se puede tirar a cualquiera. */
  corona: arena('La Corona', 24, [
    ...parapet(24, 28, 0.95, [3, 4, 5, 10, 11, 17, 18, 19, 24, 25]),
    ...ring(20.8, turns(5, 0.9), (x, z, i) => [post(x, 0, z, 1, [7, 3.4, 5.2][i % 3]!)]),
  ], [{ x: 12, y: 8, z: 0 }, { x: -6, y: 8, z: 10.4 }, { x: -6, y: 8, z: -10.4 }]),
};
