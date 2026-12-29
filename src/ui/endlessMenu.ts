import type { EndlessMode } from '../sim/endless/run';
import type { BoonId } from '../sim/endless/boons';
import { boonOf, boonText } from '../sim/endless/boons';
import type { Page, Row } from './menu';

/** Las páginas de «Sin Campana» dentro del menú de siempre. */
export type EndlessPage = 'campana' | 'mejoras' | 'modificadores' | 'marcas' | 'tienda' | 'maestria';

/** Lo que el juego le presta al menú: datos ya contados y lo que se puede pedir. */
export interface Desk {
  /** La nota de la fila de inicio. */
  note(): string;
  start(mode: EndlessMode): void;
  /** Cómo va la partida en curso. */
  state(): string;
  boons(): readonly [BoonId, number][];
  quit(): void;
}
interface Kit {
  go(label: string, page: Page): Row;
  back(): void;
  play(): void;
  /** Vuelve a dibujar la página. */
  again(): void;
  foot: string;
}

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
    default:
      return {
        title: 'Sin Campana',
        text: 'Aquí nada marca la hora de parar. Llegan oleadas hasta que caes; entre una y otra, eliges con qué seguir.',
        rows: [
          { label: 'Entrar', note: 'Un jefe cada cinco oleadas y otra arena cada diez.', ok: () => desk.start('oleadas') },
          { label: 'Contrarreloj', note: 'Todos los jefes seguidos, sin mejoras.', ok: () => desk.start('jefes') },
          back,
        ],
        foot: k.foot,
      };
  }
}
