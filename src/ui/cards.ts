import type { Character } from '../characters';
import type { InputManager, MenuInput } from '../input/input';
import { boonOf, boonText, topOf, type BoonId } from '../sim/endless/boons';
import type { EndlessRun } from '../sim/endless/run';
import { el } from './dom';

/** Dibujos de las cartas, por lo que tocan. Trazo de 48×48. */
const DRAW = {
  onda: '<circle cx="24" cy="24" r="5"/><path d="M24 9a15 15 0 0 1 15 15M24 39A15 15 0 0 1 9 24M24 3a21 21 0 0 1 21 21M24 45A21 21 0 0 1 3 24"/>',
  filo: '<path d="M8 40 36 6l4 4L14 42zM6 30l12 12"/>',
  salto: '<path d="M24 40V12M13 22 24 10l11 12M10 44h28"/>',
  gota: '<path d="M24 5c8 12 13 18 13 25a13 13 0 0 1-26 0c0-7 5-13 13-25zM18 31a7 7 0 0 0 6 6"/>',
  campana: '<path d="M10 37c4-4 4-9 5-16 1-8 4-12 9-12s8 4 9 12c1 7 1 12 5 16zM20 41a4 4 0 0 0 8 0M24 9V4"/>',
  escudo: '<path d="M24 5 40 11v12c0 10-7 17-16 21C15 40 8 33 8 23V11zM24 14v20M16 22h16"/>',
  hilo: '<path d="M6 36C14 10 20 10 24 24s10 14 18-12"/><circle cx="6" cy="38" r="3"/><circle cx="42" cy="10" r="3"/>',
  estrella: '<path d="M24 4v14M24 30v14M4 24h14M30 24h14M10 10l9 9M29 29l9 9M38 10l-9 9M19 29l-9 9"/>',
} as const;
const ICON: Record<BoonId, keyof typeof DRAW> = {
  tercera: 'campana', contracanto: 'onda', filo: 'filo', contratiempo: 'estrella', plomada: 'onda', mecha: 'estrella', sedal: 'hilo', peldano: 'salto',
  sed: 'gota', borde: 'filo', obertura: 'campana', compas: 'salto', relevo: 'estrella', coraza: 'escudo', esquirlas: 'onda',
  yunque: 'onda', trenza: 'hilo', resonador: 'campana', tinta: 'gota', fuga: 'estrella', suelta: 'campana', unas: 'filo', digestion: 'gota', bolera: 'onda',
  mudanza: 'onda', abono: 'gota', roble: 'escudo', recamara: 'estrella', chasquido: 'filo', rebote: 'hilo',
  vuelta: 'escudo', avaricia: 'gota', cosido: 'hilo', hora: 'campana', iman: 'onda', racha: 'salto',
};
export function boonIcon(id: BoonId): SVGSVGElement {
  const n = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  n.setAttribute('viewBox', '0 0 48 48');
  n.setAttribute('aria-hidden', 'true');
  n.innerHTML = DRAW[ICON[id]];
  return n;
}
/** Rombos: los que hay encendidos y los que faltan. */
export function pips(n: number, of: number): HTMLElement {
  const row = el('span', 'puntos');
  for (let i = 0; i < of; i++) row.append(el('i', i < n ? 'lleno' : ''));
  return row;
}

/** Lo que tarda en hacer caso: quien sale de pelear aún está pulsando. */
const GUARD = 0.45;

/** Entre oleada y oleada: tres cartas y una elección. */
export class BoonCards {
  private readonly root = el('section', 'pantalla cartas');
  private readonly row = el('div', 'mano');
  private readonly title = el('h2');
  private readonly foot = el('p', 'pie');
  private cards: HTMLElement[] = [];
  private index = 1;
  private age = 0;
  open = false;
  onPick: (i: number) => void = () => {};
  onSound: () => void = () => {};

  constructor(parent: HTMLElement, private readonly input: InputManager) {
    this.root.hidden = true;
    this.root.append(this.title, this.row, this.foot);
    parent.append(this.root);
  }

  show(run: EndlessRun, who: Character): void {
    this.open = true;
    this.age = 0;
    this.root.hidden = false;
    this.root.style.setProperty('--acento', who.accent.base);
    this.root.style.setProperty('--claro', who.accent.light);
    this.title.textContent = `Oleada ${run.state.wave} vencida`;
    this.foot.textContent = this.input.device === 'mando' ? 'Izquierda y derecha eligen. A se la queda hasta el final de la partida.' : 'Flechas o A y D eligen. Intro o un clic se la queda hasta el final de la partida.';
    this.cards = run.offer.map((id, i) => {
      const b = boonOf(id);
      const level = run.kit.lvl(id) + 1;
      const card = el('button', b.who ? 'naipe suyo' : 'naipe');
      card.type = 'button';
      card.append(
        el('span', 'clase', b.who ? `Solo ${who.def.name}` : level > 1 ? `Sube a nivel ${level}` : 'Mejora'),
        boonIcon(id), el('b', '', b.name), pips(level, topOf(id)), el('p', '', boonText(id, level)),
      );
      card.addEventListener('mousemove', (e) => (e.movementX || e.movementY) && this.focus(i));
      card.addEventListener('click', () => {
        this.focus(i);
        this.pick();
      });
      return card;
    });
    this.row.replaceChildren(...this.cards);
    this.focus(Math.min(1, this.cards.length - 1), true);
  }
  hide(): void {
    this.open = false;
    this.root.hidden = true;
  }

  private focus(i: number, quiet = false): void {
    if (i === this.index && !quiet) return;
    this.index = i;
    this.cards.forEach((c, k) => c.classList.toggle('activa', k === i));
    if (!quiet) this.onSound();
  }
  private pick(): void {
    if (this.age < GUARD || !this.open) return;
    this.onSound();
    this.hide();
    this.onPick(this.index);
  }
  update(dt: number): void {
    this.age += dt;
  }
  key(code: string): void {
    const n = this.cards.length;
    if (code === 'ArrowRight' || code === 'KeyD') this.focus((this.index + 1) % n);
    else if (code === 'ArrowLeft' || code === 'KeyA') this.focus((this.index + n - 1) % n);
    else if (code === 'Enter' || code === 'Space') this.pick();
  }
  pad(m: MenuInput): void {
    if (m.right) this.key('ArrowRight');
    if (m.left) this.key('ArrowLeft');
    if (m.ok) this.key('Enter');
  }
}
