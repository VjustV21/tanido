import { CHARACTERS, MAIN, type CharacterId } from '../sim/characters';
import type { WeaponId } from '../sim/combat/types';
import { CHAPTER_IDS, REGION_IDS, regionOf, type ChapterId } from '../sim/level';
import type { Progress } from '../sim/level/types';
import { repairProgress } from '../sim/region';
import { GRADES, gradeOf, repairSheet, type Sheet } from '../sim/score';

/** Partida de un personaje: el arma con la que empieza y lo que lleva hecho en cada región. */
export interface SaveGame {
  weapon: WeaponId;
  /** Sin entrada, esa región está sin empezar. */
  regions?: Record<string, Progress>;
  /** La última en la que se jugó. */
  last?: string;
  /** Capítulos: lo que lleva hecho en cada uno, y cuáles ha terminado alguna vez. Aparte de la historia: no cambian nada de ella. */
  chapters?: Record<string, Progress>;
  won?: string[];
  /** Lo mejor que ha hecho en cada capítulo. */
  marks?: Record<string, Mark>;
}
/** Marca de un capítulo. Sin `best` no se ha terminado; sin `grade`, se terminó antes de que hubiera notas. */
export interface Mark {
  /** Segundos. */
  best?: number;
  grade?: number;
  /** Puntos de la vuelta en curso, para que salir a mitad no los pierda. */
  sheet?: Sheet;
}
/** Un capítulo se abre al terminar la primera región con su personaje, y ya no se cierra. */
export const chapterOpen = (save: SaveGame | null | undefined, id: ChapterId): boolean =>
  !!save && !!(save.chapters?.[id] || save.won?.includes(id) || save.regions?.[REGION_IDS[0]!]?.done || save.regions?.[REGION_IDS[1]!]);
/** La mejor vuelta, contando la que esté terminada y sin apuntar: las de antes de que hubiera marcas. */
export function bestTime(save: SaveGame | null | undefined, id: ChapterId): number | null {
  const run = save?.chapters?.[id];
  const all = [save?.marks?.[id]?.best, run?.done ? run.time : undefined].filter((n): n is number => n !== undefined && n > 0);
  return all.length ? Math.min(...all) : null;
}
/** Apunta una vuelta terminada. Solo tiene nota si se han contado los puntos desde el principio. */
export function record(mark: Mark | undefined, seconds: number, sheet: Sheet | null): Mark {
  const whole = sheet && sheet.stats.time / 60 >= seconds * 0.97;
  const grade = whole ? gradeOf(sheet, 'capitulo') : undefined;
  const out: Mark = { ...mark, best: Math.min(mark?.best ?? Infinity, seconds) };
  if (grade !== undefined) out.grade = Math.max(mark?.grade ?? 0, grade);
  return out;
}
function repairMarks(raw: unknown): Record<string, Mark> {
  if (!raw || typeof raw !== 'object') return {};
  const out = { ...(raw as Record<string, Mark>) };
  for (const id of CHAPTER_IDS) {
    if (out[id] === undefined) continue;
    const { best, grade, sheet, ...rest } = (out[id] && typeof out[id] === 'object' ? out[id] : {}) as Mark;
    out[id] = {
      ...rest,
      ...(typeof best === 'number' && best > 0 && Number.isFinite(best) && { best }),
      ...(Number.isInteger(grade) && grade! >= 0 && grade! < GRADES.length && { grade }),
      ...(sheet && typeof sheet === 'object' && { sheet: repairSheet(sheet) }),
    };
  }
  return out;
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
  const { weapon, regions, chapters, won, marks } = raw as Partial<SaveGame>;
  const out: SaveGame = { ...raw, weapon: weapons.includes(weapon!) ? weapon! : weapons[0] };
  if (chapters !== undefined) {
    if (!chapters || typeof chapters !== 'object') delete out.chapters;
    else {
      out.chapters = { ...chapters };
      for (const c of CHAPTER_IDS) if (chapters[c] !== undefined) out.chapters[c] = repairProgress(regionOf(c), chapters[c]);
    }
  }
  if (won !== undefined) out.won = Array.isArray(won) ? won.filter((x) => typeof x === 'string') : [];
  if (marks !== undefined) out.marks = repairMarks(marks);
  if (regions === undefined) return out;
  if (!regions || typeof regions !== 'object') delete out.regions;
  // Las regiones que esta versión no conoce se quedan como están.
  else {
    out.regions = { ...regions };
    for (const r of REGION_IDS) if (regions[r] !== undefined) out.regions[r] = repairProgress(regionOf(r), regions[r]);
  }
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
