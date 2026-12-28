import type { WeaponDef } from './arsenal';
import { reachOf, type AttackDef, type HitShape } from './types';

/** Suelo que barre un golpe, en m². */
const swept = (s: HitShape): number =>
  s.kind === 'arc' ? Math.PI * s.radius ** 2 * (s.halfAngle / 180) : s.kind === 'sphere' ? Math.PI * s.radius ** 2 : 4 * s.half[0] * s.half[2];

const mean = (l: readonly AttackDef[], f: (d: AttackDef) => number): number => l.reduce((n, d) => n + f(d), 0) / l.length;

export interface WeaponProfile {
  /** Daño medio de un movimiento, con todos sus golpes. */
  damage: number;
  /** Ataques por segundo encadenando las series ligeras de suelo y aire. */
  speed: number;
  /** Metros hasta donde llega un movimiento, de media. */
  reach: number;
  /** Metros cuadrados que cubre un movimiento, de media. */
  area: number;
}

/** Resume un arma a partir de sus ataques: si cambian los datos, cambian las barras. */
export function weaponProfile(w: WeaponDef): WeaponProfile {
  const all = Object.values(w.attacks);
  const chain = [...w.ground, ...w.air].map((id) => w.attacks[id]!);
  return {
    damage: mean(all, (d) => d.hits.reduce((n, h) => n + h.damage * (h.cats?.n ?? 1), 0)),
    speed: 1000 / mean(chain, (d) => d.cancel.attack),
    reach: mean(all, reachOf),
    area: mean(all, (d) => Math.max(...d.hits.map((h) => swept(h.shape)))),
  };
}
