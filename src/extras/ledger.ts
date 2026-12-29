import { MASTERY, XP, itemOf, levelAt, type Item, type Kind, type Outfit } from './catalog';
import { CHARACTERS, CHARACTER_IDS, type CharacterId } from '../sim/characters';
import type { Difficulty } from '../sim/combat/damage';
import type { LevelId } from '../sim/level';
import { isModifier, type ModifierId } from '../sim/endless/modifiers';
import { addSheets, gradeOf, newSheet, repairSheet, totalOf, type Sheet } from '../sim/score';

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
  /** Al terminar un mundo: lo que queda por encontrar en él, y los segundos que decía llevar la partida. */
  missing?: string[];
  played?: number;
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
  ecos: number;
  /** Nivel de maestría antes y después. */
  level: readonly [from: number, to: number];
  /** Al terminar un mundo: lo sumado en él desde que se empezó. */
  overall?: Sheet;
  /** Parte del mundo se jugó antes de que se apuntaran puntos: el total no la incluye. */
  partial?: boolean;
}
/** Un mundo de la historia, para un personaje. */
export interface World {
  /** Suma de sus sesiones desde que se empezó. */
  sheet: Sheet;
  /** La sesión con más puntos. */
  best: number;
}
export interface Ledger {
  /** Lo que se gasta en la tienda. */
  ecos: number;
  /** Lo comprado, por `id`. Vale para todos los personajes. */
  owned: string[];
  worn: Partial<Record<CharacterId, Outfit>>;
  /** Experiencia de cada personaje. */
  xp: Partial<Record<CharacterId, number>>;
  /** Trabas elegidas para la próxima partida. */
  mods: ModifierId[];
  /** Mejores partidas de cada personaje, de más a menos. */
  best: Partial<Record<CharacterId, Entry[]>>;
  /** Mejor tiempo contra todos los jefes, en ticks. */
  trial: Partial<Record<CharacterId, number>>;
  worlds: Partial<Record<CharacterId, Partial<Record<LevelId, World>>>>;
  /** Identificadores ya cobrados: los últimos. */
  paid: string[];
  /** Sesión abierta, o cobrada y sin enseñar: si el juego se cierra de golpe, se recoge al volver. */
  open: { session: Session; receipt?: Receipt } | null;
}

/** Un Eco cada tantos puntos; con puntos, nunca menos de `least`. Da igual ganar que perder. */
export const ECOS = { every: 500, least: 5 } as const;
export const ecosFor = (points: number): number => (points > 0 ? Math.max(ECOS.least, Math.floor(points / ECOS.every)) : 0);
export const TABLE = { own: 5, all: 10 } as const;
const PAID = 40;
const KEY = 'tanido.sincampana.v1';

export const emptyLedger = (): Ledger => ({ ecos: 0, owned: [], worn: {}, xp: {}, mods: [], best: {}, trial: {}, worlds: {}, paid: [], open: null });

const isWho = (x: unknown): x is CharacterId => typeof x === 'string' && x in CHARACTERS;
const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);

/** Lo que falte o esté roto vuelve a su sitio; lo que no conoce se queda. */
export function repairLedger(raw: unknown): Ledger {
  const base = emptyLedger();
  if (!raw || typeof raw !== 'object') return base;
  const from = raw as Partial<Ledger>;
  const out: Ledger = { ...from, ...base };
  out.ecos = Math.floor(num(from.ecos));
  // Lo que esta versión no conoce no se enseña, pero no se pierde.
  if (Array.isArray(from.owned)) out.owned = [...new Set(from.owned.filter((x) => typeof x === 'string'))];
  for (const who of CHARACTER_IDS) {
    if (num(from.xp?.[who])) out.xp[who] = num(from.xp![who]);
    grant(out, who);
    const outfit = from.worn?.[who];
    if (outfit && typeof outfit === 'object') out.worn[who] = Object.fromEntries(Object.entries(outfit).filter(([kind, id]) => itemOf(id)?.kind === kind && (itemOf(id)!.who ?? who) === who && out.owned.includes(id)));
    const list = from.best?.[who];
    if (Array.isArray(list)) {
      out.best[who] = list
        .filter((e) => e && typeof e === 'object' && num(e.score) > 0)
        .map((e) => ({ ...e, who, score: num(e.score), wave: num(e.wave), time: num(e.time), mods: Array.isArray(e.mods) ? e.mods : [] }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TABLE.own);
    }
    const worlds = Object.entries(from.worlds?.[who] ?? {}).filter(([, w]) => w && typeof w === 'object');
    if (worlds.length) out.worlds[who] = Object.fromEntries(worlds.map(([id, w]) => [id, { sheet: repairSheet(w.sheet), best: num(w.best) }]));
    if (num(from.trial?.[who])) out.trial[who] = from.trial![who]!;
  }
  if (Array.isArray(from.mods)) out.mods = [...new Set(from.mods.filter(isModifier))];
  if (Array.isArray(from.paid)) out.paid = from.paid.filter((x) => typeof x === 'string').slice(-PAID);
  const session = from.open?.session;
  if (session && typeof session.id === 'string' && isWho(session.who)) {
    const s = { ...session, sheet: repairSheet(session.sheet) };
    const told = from.open!.receipt;
    out.open = { session: s, ...(told && Array.isArray(told.level) ? { receipt: { ...told, session: s, ...(told.overall && { overall: repairSheet(told.overall) }) } } : {}) };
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
  let overall: Sheet | undefined;
  if (session.mode === 'mundo') {
    const worlds = (l.worlds[who] ??= {});
    const { sheet, best } = worlds[session.where] ?? { sheet: newSheet(), best: 0 };
    // La primera vez no hay nada que superar.
    record = best > 0 && total > best;
    const now = (worlds[session.where] = { sheet: addSheets(sheet, session.sheet), best: Math.max(best, total) });
    if (session.won) overall = structuredClone(now.sheet);
  }
  const ecos = ecosFor(total);
  l.ecos += ecos;
  const before = levelAt(l.xp[who] ?? 0);
  l.xp[who] = (l.xp[who] ?? 0) + xpFor(session.sheet);
  grant(l, who);
  const receipt: Receipt = { session: structuredClone(session), total, grade: gradeOf(session.sheet, session.mode === 'mundo' ? 'mundo' : 'campana'), record, ecos, level: [before, levelAt(l.xp[who]!)], ...(overall && { overall, partial: (session.played ?? 0) - overall.stats.time / 60 > EARLIER }) };
  l.open = { session: receipt.session, receipt };
  return receipt;
}
/** Segundos de diferencia a partir de los cuales se dice que falta lo de antes. */
const EARLIER = 45;
/** Un mundo empieza de nuevo: su suma también. La mejor sesión se queda. */
export function forget(l: Ledger, who: CharacterId, where: LevelId): void {
  const w = l.worlds[who]?.[where];
  if (w) w.sheet = newSheet();
}
export const xpFor = (s: Sheet): number => Math.round((s.stats.time / 3600) * XP.minute + totalOf(s) / XP.points);
/** Da lo que corresponde al nivel que tenga. */
function grant(l: Ledger, who: CharacterId): void {
  const level = levelAt(l.xp[who] ?? 0);
  const fresh = MASTERY[who].filter((i) => i.level! <= level && !l.owned.includes(i.id)).map((i) => i.id);
  if (fresh.length) l.owned = [...l.owned, ...fresh];
}
export const owns = (l: Ledger, item: Item): boolean => l.owned.includes(item.id);
/** Compra. `false`: no llega o ya lo tenía, y no se toca nada. */
export function buy(l: Ledger, item: Item): boolean {
  if (item.price === undefined || owns(l, item) || l.ecos < item.price) return false;
  l.ecos -= item.price;
  l.owned = [...l.owned, item.id];
  return true;
}
/** Se lo pone, o se lo quita si ya lo llevaba. */
export function wear(l: Ledger, who: CharacterId, item: Item): void {
  if (item.kind === 'mejora' || !owns(l, item) || (item.who && item.who !== who)) return;
  const kind = item.kind as Exclude<Kind, 'mejora'>;
  const { [kind]: now, ...rest } = l.worn[who] ?? {};
  l.worn[who] = now === item.id ? rest : { ...rest, [kind]: item.id };
}
/** El resumen ya se ha visto. */
export function dismiss(l: Ledger): void {
  l.open = null;
}
/** Menos de esto y sin puntos no merece resumen. */
export const worthTelling = (s: Session): boolean => totalOf(s.sheet) > 0 || s.sheet.stats.time >= 30 * 60;
