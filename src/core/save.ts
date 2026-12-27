import { CHARACTERS, MAIN, type CharacterId } from '../sim/characters';
import type { WeaponId } from '../sim/combat/types';

/** Partida de un personaje. Por ahora, el arma con la que se empieza. */
export interface SaveGame {
  weapon: WeaponId;
}
/** Todo lo guardado: quién está elegido y una partida por personaje. */
export interface SaveFile {
  chosen: CharacterId;
  games: Partial<Record<CharacterId, SaveGame>>;
}
const KEY = 'tanido.partidas.v2';
/** Antes de que hubiera más de un personaje. Se lee una vez y no se borra. */
const OLD_KEY = 'tanido.partida.v1';

type Loose = Record<string, unknown>;
const read = (key: string): Loose | null => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return raw && typeof raw === 'object' ? (raw as Loose) : null;
  } catch {
    return null;
  }
};
/** Conserva los campos que no conoce: una partida de otra versión no debe perder nada por abrirla aquí. */
function repair(id: CharacterId, raw: unknown): SaveGame | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const { weapons } = CHARACTERS[id];
  const { weapon } = raw as Partial<SaveGame>;
  return { ...raw, weapon: weapons.includes(weapon!) ? weapon! : weapons[0] };
}

export function loadSave(): SaveFile {
  const file = read(KEY);
  if (file) {
    const games = { ...(file['games'] as SaveFile['games']) };
    for (const id of Object.keys(CHARACTERS) as CharacterId[]) {
      const g = repair(id, games[id]);
      if (g) games[id] = g;
      else delete games[id];
    }
    const chosen = file['chosen'] as CharacterId;
    return { chosen: chosen in CHARACTERS ? chosen : MAIN, games };
  }
  // Lo guardado hasta ahora era siempre de ella.
  const old = repair(MAIN, read(OLD_KEY));
  const out: SaveFile = { chosen: MAIN, games: old ? { [MAIN]: old } : {} };
  if (old) writeSave(out);
  return out;
}

export function writeSave(s: SaveFile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Almacenamiento bloqueado: la partida dura lo que la sesión.
  }
}
