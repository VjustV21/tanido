import { CHARACTERS, CHARACTER_IDS, type CharacterId } from '../sim/characters';
import type { Difficulty } from '../sim/combat/damage';
import type { LevelId } from '../sim/level';
import { gradeOf, repairSheet, totalOf, type Sheet } from '../sim/score';

/**
 * Lo que se gana jugando y no es historia: marcas, Ecos, maestría y compras. Va en su propia clave:
 * ni lee ni escribe las partidas de la historia.
 */
export interface Session {
  /** Identifica la sesión: se cobra una sola vez. */
  id: string;
  mode: 'oleadas' | 'jefes' | 'mundo';
  who: CharacterId;
  where: LevelId;
  difficulty: Difficulty;
  mods: string[];
  sheet: Sheet;
  /** Oleadas vencidas, o jefes en el contrarreloj. */
  wave: number;
  /** Terminó lo que había que terminar: el mundo, o todos los jefes. */
  won: boolean;
}
export interface Entry {
  who: CharacterId;
  score: number;
  wave: number;
  /** Ticks. */
  time: number;
  difficulty: Difficulty;
  mods: string[];
}
/** Lo que ha dejado una sesión ya cobrada. */
export interface Receipt {
  session: Session;
  total: number;
  grade: number;
  /** Mejora la mejor marca que tuviera. */
  record: boolean;
}
export interface Ledger {
  /** Mejores partidas de cada personaje, de más a menos. */
  best: Partial<Record<CharacterId, Entry[]>>;
  /** Mejor tiempo contra todos los jefes, en ticks. */
  trial: Partial<Record<CharacterId, number>>;
  /** Identificadores ya cobrados: los últimos. */
  paid: string[];
  /** Sesión abierta, o cobrada y sin enseñar: si el juego se cierra de golpe, se recoge al volver. */
  open: { session: Session; receipt?: Receipt } | null;
}

export const TABLE = { own: 5, all: 10 } as const;
const PAID = 40;
const KEY = 'tanido.sincampana.v1';

export const emptyLedger = (): Ledger => ({ best: {}, trial: {}, paid: [], open: null });

const isWho = (x: unknown): x is CharacterId => typeof x === 'string' && x in CHARACTERS;
const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);

/** Lo que falte o esté roto vuelve a su sitio; lo que no conoce se queda. */
export function repairLedger(raw: unknown): Ledger {
  const base = emptyLedger();
  if (!raw || typeof raw !== 'object') return base;
  const from = raw as Partial<Ledger>;
  const out: Ledger = { ...from, ...base };
  for (const who of CHARACTER_IDS) {
    const list = from.best?.[who];
    if (Array.isArray(list)) {
      out.best[who] = list
        .filter((e) => e && typeof e === 'object' && num(e.score) > 0)
        .map((e) => ({ ...e, who, score: num(e.score), wave: num(e.wave), time: num(e.time), mods: Array.isArray(e.mods) ? e.mods : [] }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TABLE.own);
    }
    if (num(from.trial?.[who])) out.trial[who] = from.trial![who]!;
  }
  if (Array.isArray(from.paid)) out.paid = from.paid.filter((x) => typeof x === 'string').slice(-PAID);
  const session = from.open?.session;
  if (session && typeof session.id === 'string' && isWho(session.who)) {
    const s = { ...session, sheet: repairSheet(session.sheet) };
    out.open = { session: s, ...(from.open!.receipt ? { receipt: { ...from.open!.receipt, session: s } } : {}) };
  }
  return out;
}

export function loadLedger(): Ledger {
  try {
    return repairLedger(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return emptyLedger();
  }
}
export function writeLedger(l: Ledger): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {
    // Almacenamiento bloqueado: dura lo que la sesión.
  }
}

/** Las mejores de todos, mezcladas. */
export const general = (l: Ledger): Entry[] =>
  CHARACTER_IDS.flatMap((who) => l.best[who] ?? []).sort((a, b) => b.score - a.score).slice(0, TABLE.all);

/**
 * Cobra una sesión: apunta la marca y deja el recibo a la espera de enseñarse. La misma sesión no se
 * cobra dos veces: la segunda devuelve el recibo que ya había, o `null` si ya se enseñó.
 */
export function bank(l: Ledger, session: Session): Receipt | null {
  if (l.paid.includes(session.id)) return l.open?.session.id === session.id ? (l.open.receipt ?? null) : null;
  l.paid = [...l.paid, session.id].slice(-PAID);
  const total = totalOf(session.sheet);
  const { who } = session;
  let record = false;
  if (session.mode === 'oleadas' && total > 0) {
    const list = l.best[who] ?? [];
    record = total > (list[0]?.score ?? 0);
    const entry: Entry = { who, score: total, wave: session.wave, time: session.sheet.stats.time, difficulty: session.difficulty, mods: [...session.mods] };
    l.best[who] = [...list, entry].sort((a, b) => b.score - a.score).slice(0, TABLE.own);
  } else if (session.mode === 'jefes' && session.won) {
    record = session.sheet.stats.time < (l.trial[who] ?? Infinity);
    if (record) l.trial[who] = session.sheet.stats.time;
  }
  const receipt: Receipt = { session: structuredClone(session), total, grade: gradeOf(session.sheet, session.mode === 'mundo' ? 'mundo' : 'campana'), record };
  l.open = { session: receipt.session, receipt };
  return receipt;
}
/** El resumen ya se ha visto. */
export function dismiss(l: Ledger): void {
  l.open = null;
}
/** Menos de esto y sin puntos no merece resumen. */
export const worthTelling = (s: Session): boolean => totalOf(s.sheet) > 0 || s.sheet.stats.time >= 30 * 60;
