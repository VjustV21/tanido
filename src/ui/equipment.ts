import type { Settings } from '../core/settings';
import { keyName, padName, type Control } from '../input/bindings';
import type { InputManager, MenuInput } from '../input/input';
import type { Showroom, Stage } from '../render/showroom/showroom';
import type { Character } from '../characters';
import { otherWeapon } from '../sim/characters';
import { WEAPONS } from '../sim/combat/arsenal';
import { weaponProfile, type WeaponProfile } from '../sim/combat/profile';
import type { WeaponId } from '../sim/combat/types';
import { el } from './dom';
import { WEAPON_ICON, controlGlyph, hintGlyphs, type Hint } from './glyphs';
import { roomMoves, type Move } from './moves';

const PROFILE = Object.fromEntries((Object.keys(WEAPONS) as WeaponId[]).map((w) => [w, weaponProfile(WEAPONS[w])])) as Record<WeaponId, WeaponProfile>;
const num = (v: number, digits: number): string => v.toLocaleString('es', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const STATS: readonly { key: keyof WeaponProfile; label: string; text: (v: number) => string }[] = [
  { key: 'damage', label: 'Daño', text: (v) => num(v, 0) },
  { key: 'speed', label: 'Velocidad', text: (v) => `${num(v, 1)}/s` },
  { key: 'reach', label: 'Alcance', text: (v) => `${num(v, 1)} m` },
  { key: 'area', label: 'Área', text: (v) => `${num(v, 0)} m²` },
];

interface FootHint extends Hint {
  label: () => string;
  /** Con acción es también un botón para el ratón. */
  act?: () => void;
}
type Column = 'armas' | 'movimientos';

/** Pantalla de Equipo: lista de armas, ficha y controles. La escena la pone `Showroom`. */
export class Equipment {
  private readonly root = el('section', 'pantalla');
  private readonly stock = el('div', 'arsenal');
  private readonly card = el('div', 'ficha');
  private readonly foot = el('div', 'mandos');
  private readonly note = el('p', 'detalle');
  private weaponNodes: HTMLElement[] = [];
  private moveNodes: HTMLElement[] = [];
  private bars: { fill: HTMLElement; mark: HTMLElement; text: HTMLElement }[] = [];
  private room: Showroom | null = null;
  private column: Column = 'armas';
  private move = 0;
  private playing = -1;
  private who!: Character;
  /** Armas del personaje de la partida. */
  private ids: readonly WeaponId[] = [];
  private selected!: WeaponId;
  private active!: WeaponId;
  open = false;
  onEquip: (w: WeaponId) => void = () => {};
  onClose: () => void = () => {};
  onLayout: () => void = () => {};
  onSound: (kind: 'mover' | 'elegir' | 'equipar') => void = () => {};

  private readonly hints: readonly FootHint[] = [
    { key: ['ArrowUp', 'ArrowDown'], pad: ['dpad'], label: () => 'Elegir' },
    { key: ['KeyQ', 'KeyE'], pad: [4, 5], label: () => 'Armas / Movimientos', act: () => this.go(this.column === 'armas' ? 'movimientos' : 'armas') },
    { key: ['Enter'], pad: [0], label: () => (this.column === 'movimientos' ? (roomMoves(this.who, this.selected)[this.move]!.locked ? 'Bloqueado' : 'Ver movimiento') : this.selected === this.active ? 'Ya equipada' : 'Equipar'), act: () => this.accept() },
    { key: ['Drag'], pad: ['RS'], label: () => 'Girar' },
    { key: ['Wheel'], pad: [6, 7], label: () => 'Alejar / Acercar' },
    { key: ['KeyF'], pad: [3], label: () => (this.room?.inspecting ? 'Dejar de inspeccionar' : 'Inspeccionar'), act: () => this.inspect() },
    { key: ['KeyR'], pad: [11], label: () => 'Restablecer vista', act: () => this.reset() },
    { key: ['Escape'], pad: [1], label: () => 'Volver', act: () => this.back() },
  ];

  constructor(parent: HTMLElement, private readonly s: Settings, private readonly input: InputManager) {
    this.root.id = 'equipo';
    this.root.hidden = true;
    this.root.append(this.stock, this.card, this.foot, el('div', 'telon'));
    parent.append(this.root);
    this.root.addEventListener('pointerdown', (e) => {
      if (e.target !== this.root) return;
      this.root.setPointerCapture(e.pointerId);
      this.root.classList.add('girando');
    });
    this.root.addEventListener('pointermove', (e) => {
      if (this.root.hasPointerCapture(e.pointerId)) this.room?.turn(e.movementX * 0.0085, e.movementY * 0.004);
    });
    this.root.addEventListener('lostpointercapture', () => this.root.classList.remove('girando'));
    this.root.addEventListener('wheel', (e) => {
      // Sobre la lista, la rueda la desplaza.
      if (!(e.target as Element).closest('.movimientos')) this.room?.zoom(Math.sign(-e.deltaY) * Math.min(0.22, Math.abs(e.deltaY) * 0.0016));
    }, { passive: true });
  }

  show(who: Character, active: WeaponId): void {
    this.open = true;
    this.who = who;
    this.ids = who.def.weapons;
    this.root.style.setProperty('--acento', who.accent.base);
    this.active = this.selected = active;
    this.column = 'armas';
    this.move = 0;
    this.playing = -1;
    this.root.hidden = false;
    this.root.classList.remove('lista-ya');
    this.build();
  }
  /** La escena ya está montada: se levanta el telón. */
  attach(room: Showroom): void {
    this.room = room;
    room.select(this.selected);
    this.onLayout();
    this.root.classList.add('lista-ya');
  }
  private close(): void {
    this.open = false;
    this.room = null;
    this.root.hidden = true;
    this.root.classList.remove('lista-ya');
    this.onClose();
  }

  /** Centro del hueco que queda entre los paneles, donde va la figura. */
  stage(): Stage {
    const box = this.root.getBoundingClientRect();
    const left = this.stock.getBoundingClientRect().right;
    const right = this.card.getBoundingClientRect().left;
    const bottom = this.foot.getBoundingClientRect().top;
    return { x: (left + right) / 2 - box.left, y: (bottom - box.top) / 2 };
  }

  /** Vuelve a dibujar los textos: ha cambiado el dispositivo. */
  redraw(): void {
    this.build();
    this.onLayout();
  }

  // --- Construcción -------------------------------------------------------

  private build(): void {
    this.weaponNodes = this.ids.map((w) => {
      const b = el('button', 'arma');
      b.type = 'button';
      const name = el('span', 'nombre', WEAPONS[w].name);
      name.append(el('small', 'uso', 'En uso'));
      b.append(WEAPON_ICON[w](), name);
      b.addEventListener('click', () => {
        const same = this.column === 'armas' && this.selected === w;
        this.go('armas', false);
        if (same) this.accept();
        else this.pick(w);
      });
      return b;
    });
    this.stock.replaceChildren(el('h2', '', 'Equipo'), ...this.weaponNodes);
    this.fill();
  }

  /** Ficha del arma elegida. */
  private fill(): void {
    const w = WEAPONS[this.selected];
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
    const list = el('div', 'movimientos');
    this.moveNodes = roomMoves(this.who, this.selected).map((m, i) => this.moveRow(m, i));
    list.append(...this.moveNodes);
    // Con filas por encima, el borde de arriba también se desvanece.
    list.addEventListener('scroll', () => list.classList.toggle('sigue', list.scrollTop > 4));
    const style = el('p', 'estilo', w.style[0]!.toUpperCase() + w.style.slice(1));
    this.card.replaceChildren(
      el('h2', '', w.name), style, el('p', '', w.about), stats,
      el('p', 'leyenda', `La marca clara señala a ${WEAPONS[otherWeapon(this.selected)].name}.`),
      el('h3', '', 'Movimientos'), list, this.note,
    );
    // Un cuadro después: así la barra se mueve desde el valor anterior.
    void stats.offsetWidth;
    STATS.forEach(({ key, text }, i) => {
      const top = Math.max(...this.ids.map((id) => PROFILE[id][key]));
      const { fill, mark, text: cell } = this.bars[i]!;
      fill.style.width = `${(PROFILE[this.selected][key] / top) * 100}%`;
      mark.style.left = `${(PROFILE[otherWeapon(this.selected)][key] / top) * 100}%`;
      cell.textContent = text(PROFILE[this.selected][key]);
    });
    this.paint();
  }

  private moveRow(m: Move, i: number): HTMLElement {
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
    b.addEventListener('click', () => {
      this.go('movimientos', false);
      this.focusMove(i);
      this.accept();
    });
    return b;
  }

  private readonly controlName = (c: Control): string => (this.input.device === 'mando' ? padName(this.s.bindings[c].pad) : keyName(this.s.bindings[c].key));

  /** Foco, marcas y ayudas. No reconstruye las listas. */
  private paint(): void {
    const { column } = this;
    this.root.dataset['columna'] = column;
    this.weaponNodes.forEach((n, i) => {
      n.classList.toggle('elegida', this.ids[i] === this.selected);
      n.classList.toggle('activa', column === 'armas' && this.ids[i] === this.selected);
      n.classList.toggle('en-uso', this.ids[i] === this.active);
    });
    this.moveNodes.forEach((n, i) => {
      n.classList.toggle('activa', column === 'movimientos' && i === this.move);
      n.classList.toggle('sonando', i === this.playing);
    });
    const m = roomMoves(this.who, this.selected)[this.move]!;
    this.note.textContent = column === 'armas' ? 'Elige un movimiento para verlo.' : m.locked ? `Bloqueado. ${m.locked}` : m.note;
    this.foot.replaceChildren(...this.hints.map((h) => {
      const n = el(h.act ? 'button' : 'span', 'mandato');
      n.append(...hintGlyphs(h, this.input), h.label());
      if (h.act) n.addEventListener('click', h.act);
      return n;
    }));
  }

  // --- Acciones -------------------------------------------------------------

  private go(column: Column, sound = true): void {
    if (this.column === column) return;
    this.column = column;
    if (sound) this.onSound('mover');
    this.paint();
    if (column === 'movimientos') this.moveNodes[this.move]?.scrollIntoView({ block: 'nearest' });
  }
  private pick(w: WeaponId): void {
    if (w === this.selected) return;
    this.selected = w;
    this.move = 0;
    this.playing = -1;
    this.room?.select(w);
    this.onSound('mover');
    this.fill();
  }
  private focusMove(i: number): void {
    this.move = i;
    this.paint();
    this.moveNodes[i]?.scrollIntoView({ block: 'nearest' });
  }
  private step(d: 1 | -1): void {
    if (this.column === 'armas') {
      this.pick(this.ids[(this.ids.indexOf(this.selected) + d + this.ids.length) % this.ids.length]!);
      return;
    }
    const n = this.moveNodes.length;
    this.onSound('mover');
    this.focusMove((this.move + d + n) % n);
  }
  private accept(): void {
    if (this.column === 'armas') {
      if (this.selected === this.active) return this.onSound('elegir');
      this.active = this.selected;
      this.onEquip(this.active);
      this.onSound('equipar');
      this.paint();
      return;
    }
    const m = roomMoves(this.who, this.selected)[this.move]!;
    this.onSound('elegir');
    if (m.locked || !m.combo) return;
    this.room?.play(m.combo, m.from);
    this.playing = this.move;
    this.paint();
  }
  private inspect(): void {
    if (!this.room) return;
    this.room.inspecting = !this.room.inspecting;
    this.onSound('elegir');
    this.paint();
  }
  private reset(): void {
    this.room?.reset();
    this.onSound('mover');
    this.paint();
  }
  /** Primero deja de inspeccionar; después, sale. */
  private back(): void {
    this.onSound('elegir');
    if (this.room?.inspecting) {
      this.room.inspecting = false;
      this.paint();
    } else this.close();
  }

  // --- Entrada --------------------------------------------------------------

  key(code: string): void {
    switch (code) {
      case 'ArrowUp': case 'KeyW': return this.step(-1);
      case 'ArrowDown': case 'KeyS': return this.step(1);
      case 'ArrowLeft': case 'KeyA': case 'KeyQ': return this.go('armas');
      case 'ArrowRight': case 'KeyD': case 'KeyE': return this.go('movimientos');
      case 'Enter': case 'Space': return this.accept();
      case 'KeyF': return this.inspect();
      case 'KeyR': return this.reset();
      case 'Escape': return this.back();
    }
  }

  /** Una vez por cuadro: botones del mando, stick derecho y gatillos. */
  pad(m: MenuInput, dt: number): void {
    const { room } = this;
    if (m.up) this.step(-1);
    if (m.down) this.step(1);
    if (m.left || m.prev) this.go('armas');
    if (m.right || m.next) this.go('movimientos');
    if (m.ok) this.accept();
    if (m.look) this.inspect();
    if (m.reset) this.reset();
    const [x, y] = this.input.stick;
    if (x || y) room?.turn(x * Math.abs(x) * 3.4 * dt, y * Math.abs(y) * 0.9 * dt);
    if (Math.abs(this.input.zoom) > 0.06) room?.zoom(this.input.zoom * 1.5 * dt);
    const showing = room?.acting ?? false;
    this.root.classList.toggle('actuando', showing);
    if (this.playing >= 0 && !showing) {
      this.playing = -1;
      this.paint();
    }
    // Al final: cerrar suelta la escena.
    if (m.back || m.start) this.back();
  }
}
