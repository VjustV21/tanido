import type { EndlessMode } from '../sim/endless/run';
import type { BoonId } from '../sim/endless/boons';
import { boonOf, boonText } from '../sim/endless/boons';
import { general, type Entry, type Ledger } from '../extras/ledger';
import { CHARACTERS, CHARACTER_IDS, type CharacterId } from '../sim/characters';
import { DIFFICULTY } from '../sim/combat/damage';
import { stopwatch } from './endlessHud';
import type { Page, Row } from './menu';

/** Las páginas de «Sin Campana» dentro del menú de siempre. */
export type EndlessPage = 'campana' | 'mejoras' | 'modificadores' | 'marcas' | `marcas:${CharacterId}` | 'tienda' | 'maestria';

/** Lo que el juego le presta al menú: datos ya contados y lo que se puede pedir. */
export interface Desk {
  /** La nota de la fila de inicio. */
  note(): string;
  start(mode: EndlessMode): void;
  /** Cómo va la partida en curso. */
  state(): string;
  boons(): readonly [BoonId, number][];
  quit(): void;
  ledger(): Ledger;
}
interface Kit {
  go(label: string, page: Page): Row;
  back(): void;
  play(): void;
  foot: string;
}

const points = (n: number): string => n.toLocaleString('es-ES');
const entry = (e: Entry, i: number, named: boolean): Row => ({
  label: named ? `${i + 1}. ${CHARACTERS[e.who].name}` : `${i + 1}.`,
  value: () => points(e.score),
  note: `Oleada ${e.wave}, ${stopwatch(e.time).split('.')[0]}, ${DIFFICULTY[e.difficulty].name}${e.mods.length ? `, ${e.mods.length} ${e.mods.length === 1 ? 'traba' : 'trabas'}` : ''}`,
  ok: () => {},
});
const ROMAN = ['', 'I', 'II', 'III'];

export function endlessPage(page: EndlessPage, desk: Desk, k: Kit): { title: string; text?: string; rows: Row[]; foot: string } {
  const back: Row = { label: 'Volver', ok: () => k.back() };
  switch (page) {
    case 'mejoras': {
      const mine = desk.boons();
      return {
        title: 'Mis mejoras',
        text: mine.length ? undefined : 'Todavía ninguna. La primera llega al vencer una oleada.',
        rows: [...mine.map(([id, level]): Row => ({ label: `${boonOf(id).name} ${ROMAN[level]}`, note: boonText(id, level), ok: () => {} })), back],
        foot: k.foot,
      };
    }
    case 'marcas': {
      const l = desk.ledger();
      const all = general(l);
      return {
        title: 'Marcas',
        text: all.length || Object.keys(l.trial).length ? 'Las mejores partidas guardadas aquí, de todos.' : 'Aún no hay ninguna. La primera partida deja la primera.',
        rows: [
          ...all.map((e, i) => entry(e, i, true)),
          ...CHARACTER_IDS.filter((who) => l.best[who] || l.trial[who]).map((who): Row => ({
            ...k.go(CHARACTERS[who].name, `marcas:${who}`),
            note: `Mejor: ${points(l.best[who]?.[0]?.score ?? 0)}${l.trial[who] ? `. Contrarreloj: ${stopwatch(l.trial[who])}` : ''}`,
          })),
          back,
        ],
        foot: k.foot,
      };
    }
    default: {
      const own = CHARACTER_IDS.find((who) => page === `marcas:${who}`);
      if (own) {
        const l = desk.ledger();
        return {
          title: CHARACTERS[own].name,
          text: l.trial[own] ? `Mejor contrarreloj: ${stopwatch(l.trial[own])}.` : 'Sin contrarreloj terminado.',
          rows: [...(l.best[own] ?? []).map((e, i) => entry(e, i, false)), back],
          foot: k.foot,
        };
      }
      return {
        title: 'Sin Campana',
        text: 'Aquí nada marca la hora de parar. Llegan oleadas hasta que caes; entre una y otra, eliges con qué seguir.',
        rows: [
          { label: 'Entrar', note: 'Un jefe cada cinco oleadas y otra arena cada diez.', ok: () => desk.start('oleadas') },
          { label: 'Contrarreloj', note: 'Todos los jefes seguidos, sin mejoras.', ok: () => desk.start('jefes') },
          k.go('Marcas', 'marcas'),
          back,
        ],
        foot: k.foot,
      };
    }
  }
}
