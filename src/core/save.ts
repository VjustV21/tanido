import type { WeaponId } from '../sim/combat/types';

/** Partida guardada. Por ahora, el arma con la que se empieza. */
export interface SaveGame {
  weapon: WeaponId;
}
const KEY = 'tanido.partida.v1';

export function loadGame(): SaveGame | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SaveGame> | null;
    if (!raw) return null;
    return { weapon: raw.weapon === 'cuerdas' ? 'cuerdas' : 'badajo' };
  } catch {
    return null;
  }
}

export function saveGame(s: SaveGame): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Almacenamiento bloqueado: la partida dura lo que la sesión.
  }
}
