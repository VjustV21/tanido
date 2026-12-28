import type { Character } from '../characters';
import type { Settings } from '../core/settings';
import { keyName, padName, type Control } from '../input/bindings';
import type { InputManager } from '../input/input';
import { WEAPONS } from '../sim/combat/arsenal';
import { weaponProfile, type WeaponProfile } from '../sim/combat/profile';
import type { WeaponId } from '../sim/combat/types';
import { otherWeapon } from '../sim/characters';
import { el } from './dom';
import { controlGlyph } from './glyphs';
import { movesOf, ultimateOf, type Move } from './moves';

const PROFILE = Object.fromEntries((Object.keys(WEAPONS) as WeaponId[]).map((w) => [w, weaponProfile(WEAPONS[w])])) as Record<WeaponId, WeaponProfile>;
const num = (v: number, digits: number): string => v.toLocaleString('es', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const STATS: readonly { key: keyof WeaponProfile; label: string; text: (v: number) => string }[] = [
  { key: 'damage', label: 'Daño', text: (v) => num(v, 0) },
  { key: 'speed', label: 'Velocidad', text: (v) => `${num(v, 1)}/s` },
  { key: 'reach', label: 'Alcance', text: (v) => `${num(v, 1)} m` },
  { key: 'area', label: 'Área', text: (v) => `${num(v, 0)} m²` },
];

/** Ficha de lo que se está mirando en el selector: un arma, con sus cifras y movimientos, o la definitiva. */
export class Sheet {
  readonly root = el('div', 'ficha');
  private readonly note = el('p', 'detalle');
  private bars: { fill: HTMLElement; mark: HTMLElement; text: HTMLElement }[] = [];
  private nodes: HTMLElement[] = [];
  moves: readonly Move[] = [];
  /** Se ha pulsado con el ratón una fila de la lista. */
  onPress: (i: number) => void = () => {};

  constructor(private readonly s: Settings, private readonly input: InputManager) {}

  /** Cifras, comparadas con la otra arma de quien la lleva, y movimientos. */
  weapon(who: Character, id: WeaponId): void {
    const w = WEAPONS[id];
    const other = otherWeapon(id);
    const stats = el('div', 'barras');
    const was = this.bars.map((b) => b.fill.style.width);
    this.bars = STATS.map(({ label }, i) => {
      const track = el('span', 'pista');
      const fill = el('i');
      fill.style.width = was[i] ?? '0%';
      const mark = el('b');
      track.append(fill, mark);
      const text = el('span', 'cifra');
      stats.append(el('span', '', label), track, text);
      return { fill, mark, text };
    });
    this.moves = movesOf(id);
    const list = el('div', 'movimientos');
    this.nodes = this.moves.map((m, i) => this.row(m, i));
    list.append(...this.nodes);
    // Con filas por encima, el borde de arriba también se desvanece.
    list.addEventListener('scroll', () => list.classList.toggle('sigue', list.scrollTop > 4));
    this.root.replaceChildren(
      el('h2', '', w.name), el('p', 'estilo', w.style[0]!.toUpperCase() + w.style.slice(1)), el('p', '', w.about), stats,
      el('p', 'leyenda', `La marca clara señala a ${WEAPONS[other].name}.`),
      el('h3', '', 'Movimientos'), list, this.note,
    );
    // Un cuadro después: así la barra se mueve desde el valor anterior.
    void stats.offsetWidth;
    STATS.forEach(({ key, text }, i) => {
      const top = Math.max(...who.def.weapons.map((x) => PROFILE[x][key]));
      const { fill, mark, text: cell } = this.bars[i]!;
      fill.style.width = `${(PROFILE[id][key] / top) * 100}%`;
      mark.style.left = `${(PROFILE[other][key] / top) * 100}%`;
      cell.textContent = text(PROFILE[id][key]);
    });
  }

  ultimate(who: Character): void {
    const m = ultimateOf(who);
    this.nodes = [];
    this.moves = [];
    this.bars = [];
    this.root.replaceChildren(el('h2', '', m.name), el('p', 'estilo', 'Definitiva'), el('p', 'largo', m.note));
  }

  private row(m: Move, i: number): HTMLElement {
    const b = el('button', m.locked ? 'mov cerrado' : 'mov');
    b.type = 'button';
    const keys = el('span', 'pulsa');
    const { seq = [], air, hold } = m.combo ?? {};
    // Sin rival delante no se puede enseñar: se explica con palabras.
    if (!m.combo) keys.append(el('small', '', m.input(this.controlName)));
    if (air) keys.append(el('small', '', 'en el aire'));
    if (hold) keys.append(el('small', '', 'mantén'));
    // Cuatro iguales se leen antes como «×4».
    const same = seq.length > 2 && seq.every((c) => c === seq[0]);
    for (const c of same ? [seq[0]!] : seq) keys.append(controlGlyph(c, this.s, this.input));
    if (same) keys.append(el('small', '', `×${seq.length}`));
    b.append(el('span', 'nombre', m.name), keys);
    b.addEventListener('click', () => this.onPress(i));
    return b;
  }
  private readonly controlName = (c: Control): string => (this.input.device === 'mando' ? padName(this.s.bindings[c].pad) : keyName(this.s.bindings[c].key));

  /** `focus`: fila señalada, o -1. `playing`: la que se está tocando. */
  paint(focus: number, playing: number): void {
    this.nodes.forEach((n, i) => {
      n.classList.toggle('activa', i === focus);
      n.classList.toggle('sonando', i === playing);
    });
    const m = this.moves[focus];
    this.note.textContent = !m ? 'Elige un movimiento para verlo.' : m.locked ? `Bloqueado. ${m.locked}` : m.note;
  }
  reveal(i: number): void {
    this.nodes[i]?.scrollIntoView({ block: 'nearest' });
  }
}
