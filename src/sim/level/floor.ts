import type { Solid, Surface } from './types';

/** Qué hay bajo unos pies en (x, y, z): la cara de arriba más alta que quede a mano. La usan el sonido de los pasos y las marcas de los golpes. */
export function floorAt(solids: readonly Solid[], x: number, y: number, z: number): Surface | null {
  let best: Surface | null = null;
  let top = y - 0.7;
  for (const s of solids) {
    const up = s.c[1] + (s.kind === 'box' ? s.h[1] : s.hh);
    if (up > y + 0.35 || up < top) continue;
    const [dx, dz] = [x - s.c[0], z - s.c[2]];
    if (s.kind === 'cyl') {
      if (dx * dx + dz * dz > s.r * s.r) continue;
    } else {
      const [c, n] = [Math.cos(s.ry ?? 0), Math.sin(s.ry ?? 0)];
      if (Math.abs(dx * c - dz * n) > s.h[0] || Math.abs(dx * n + dz * c) > s.h[2]) continue;
    }
    top = up;
    best = s.surface;
  }
  return best;
}
