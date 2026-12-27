import type { Character } from '../characters';
import type { InputManager, MenuInput } from '../input/input';
import type { Foyer } from '../render/showroom/foyer';
import type { Stage } from '../render/showroom/showroom';
import type { CharacterId } from '../sim/characters';
import { WEAPONS } from '../sim/combat/arsenal';
import { el } from './dom';
import { WEAPON_ICON, hintGlyphs, type Hint } from './glyphs';

/** Pantalla de personajes: nombres bajo las figuras y ficha del señalado. La escena la pone `Foyer`. */
export class Selector {
  private readonly root = el('section', 'pantalla');
  private readonly tabs = el('div', 'elenco');
  private readonly card = el('div', 'ficha');
  private readonly foot = el('div', 'mandos');
  private nodes: HTMLElement[] = [];
  private room: Foyer | null = null;
  private picked!: CharacterId;
  private chosen!: CharacterId;
  open = false;
  onChoose: (id: CharacterId) => void = () => {};
  onClose: () => void = () => {};
  onSound: (kind: 'mover' | 'elegir') => void = () => {};
  /** ¿Tiene partida empezada? Se dice en la ficha. */
  hasGame: (id: CharacterId) => boolean = () => false;

  private readonly hints: readonly (Hint & { label: string; act?: () => void })[] = [
    { key: ['ArrowLeft', 'ArrowRight'], pad: ['dpad'], label: 'Cambiar de personaje' },
    { key: ['Enter'], pad: [0], label: 'Elegir', act: () => this.accept() },
    { key: ['Escape'], pad: [1], label: 'Volver', act: () => this.close() },
  ];

  constructor(parent: HTMLElement, private readonly cast: readonly Character[], private readonly input: InputManager) {
    this.root.id = 'personajes';
    this.root.hidden = true;
    this.root.append(this.tabs, this.card, this.foot);
    parent.append(this.root);
    // Un clic sobre la figura la señala; sobre la ya señalada, la elige.
    this.root.addEventListener('click', (e) => {
      if (e.target !== this.root) return;
      const id = this.room?.at(e.clientX - this.root.getBoundingClientRect().left);
      if (id) this.press(id);
    });
  }

  show(room: Foyer, chosen: CharacterId): void {
    this.open = true;
    this.room = room;
    this.picked = this.chosen = chosen;
    this.root.hidden = false;
    this.nodes = this.cast.map(({ def, accent }) => {
      const b = el('button', 'actor');
      b.type = 'button';
      b.style.setProperty('--acento', accent.base);
      b.append(el('span', 'nombre', def.name), el('small', '', ''));
      b.addEventListener('click', () => this.press(def.id));
      return b;
    });
    this.tabs.replaceChildren(...this.nodes);
    room.setMode('elenco');
    this.fill();
  }

  /** Hueco que deja la ficha, donde van las figuras. */
  stage(): Stage {
    const box = this.root.getBoundingClientRect();
    return { x: (this.card.getBoundingClientRect().left - box.left) / 2, y: (this.tabs.getBoundingClientRect().top - box.top) * 0.53 };
  }

  redraw(): void {
    this.fill();
  }

  private fill(): void {
    const who = this.cast.find((c) => c.def.id === this.picked)!;
    const { def, text, accent } = who;
    this.root.style.setProperty('--acento', accent.base);
    this.nodes.forEach((n, i) => {
      const { id } = this.cast[i]!.def;
      n.classList.toggle('activa', id === this.picked);
      n.setAttribute('aria-current', String(id === this.picked));
      n.querySelector('small')!.textContent = id === this.chosen ? 'Elegido para jugar' : '';
    });
    const { level, word } = text.difficulty;
    const pips = el('span', 'puntos');
    for (let i = 1; i <= 3; i++) pips.append(el('i', i <= level ? 'lleno' : ''));
    const row = (name: string, ...v: (string | Node)[]): HTMLElement => {
      const d = el('div', 'dato');
      const cell = el('span', 'valor');
      cell.append(...v);
      d.append(el('span', '', name), cell);
      return d;
    };
    const arms = def.weapons.map((id) => {
      const w = WEAPONS[id];
      const d = el('div', 'arma');
      const t = el('div');
      t.append(el('span', 'nombre', w.name), el('small', 'estilo', w.style), el('p', '', w.about));
      d.append(WEAPON_ICON[id](), t);
      return d;
    });
    this.card.replaceChildren(
      el('h2', '', def.name), el('p', 'frase', text.phrase),
      row('Estilo', text.style), row('Dificultad', pips, word), row('Partida', this.hasGame(def.id) ? 'Empezada' : 'Sin empezar'),
      el('h3', '', 'Sus dos armas'), ...arms,
    );
    this.foot.replaceChildren(...this.hints.map((h) => {
      const n = el(h.act ? 'button' : 'span', 'mandato');
      n.append(...hintGlyphs(h, this.input), h.label);
      if (h.act) n.addEventListener('click', h.act);
      return n;
    }));
  }

  private press(id: CharacterId): void {
    if (id === this.picked) this.accept();
    else this.pick(id);
  }
  private pick(id: CharacterId): void {
    if (id === this.picked) return;
    this.picked = id;
    this.room!.pick(id);
    this.onSound('mover');
    this.fill();
  }
  private step(d: 1 | -1): void {
    const n = this.cast.length;
    this.pick(this.cast[(this.cast.findIndex((c) => c.def.id === this.picked) + d + n) % n]!.def.id);
  }
  private accept(): void {
    this.onSound('elegir');
    this.chosen = this.picked;
    this.onChoose(this.picked);
    this.close();
  }
  private close(): void {
    this.open = false;
    this.root.hidden = true;
    this.room!.pick(this.chosen);
    this.room!.setMode('portada');
    this.room = null;
    this.onClose();
  }

  key(code: string): void {
    switch (code) {
      case 'ArrowLeft': case 'KeyA': return this.step(-1);
      case 'ArrowRight': case 'KeyD': return this.step(1);
      case 'Enter': case 'Space': return this.accept();
      case 'Escape': this.onSound('mover'); return this.close();
    }
  }
  pad(m: MenuInput): void {
    if (m.left || m.prev) this.step(-1);
    if (m.right || m.next) this.step(1);
    if (m.ok) this.accept();
    else if (m.back) this.key('Escape');
  }
}
