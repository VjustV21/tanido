import { CHARACTERS, MAIN, type CharacterId } from '../sim/characters';
import type { WeaponId } from '../sim/combat/types';
import { CAIDA } from '../sim/level/caida';
import type { Progress } from '../sim/level/types';
import { repairProgress } from '../sim/region';

/** Partida de un personaje: el arma con la que empieza y lo que lleva hecho en cada región. */
export interface SaveGame {
  weapon: WeaponId;
  /** Sin entrada, esa región está sin empezar. */
  regions?: Record<string, Progress>;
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
  const { weapon, regions } = raw as Partial<SaveGame>;
  const out: SaveGame = { ...raw, weapon: weapons.includes(weapon!) ? weapon! : weapons[0] };
  if (regions === undefined) return out;
  if (!regions || typeof regions !== 'object') delete out.regions;
  // Las regiones que esta versión no conoce se quedan como están.
  else if (regions['caida'] !== undefined) out.regions = { ...regions, caida: repairProgress(CAIDA.region!, regions['caida']) };
  return out;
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
