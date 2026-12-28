import type { Character } from '../characters';
import type { Settings } from '../core/settings';
import type { InputManager, MenuInput } from '../input/input';
import type { Foyer, Stage } from '../render/showroom/foyer';
import type { Faces } from '../render/showroom/portraits';
import type { CharacterId } from '../sim/characters';
import { WEAPONS } from '../sim/combat/arsenal';
import type { WeaponId } from '../sim/combat/types';
import { el } from './dom';
import { ULTIMATE_ICON, WEAPON_ICON, hintGlyphs, type Hint } from './glyphs';
import { ultimateOf, type Move } from './moves';
import { shard } from './shard';
import { Sheet } from './sheet';

/** Lo que se cuenta de una partida empezada. */
export interface GameCard {
  /** Dónde va y cuánto lleva. */
  status: string;
  /** Regiones que se perderían al empezar otra. */
  regions: string;
}
type Phase = 'elegir' | 'equipo';
type Column = 'plan' | 'movimientos';

/** Una fila de la columna de la izquierda, en Equipo. */
interface Row {
  node: HTMLElement;
  /** Qué hace el botón de aceptar. */
  verb: () => string;
  ok: () => void;
  weapon?: WeaponId;
  ultimate?: boolean;
}
interface FootHint extends Hint {
  label: () => string;
  /** Con acción es también un botón para el ratón. */
  act?: () => void;
}
const ULTIMATE = -2;

/** Selector: a la izquierda las caras, en medio la figura y a la derecha quién es. Al confirmar, su equipo. La escena la pone `Foyer`. */
export class Selector {
  private readonly root = el('section', 'pantalla');
  private readonly faces = el('div', 'caras');
  private readonly card = el('div', 'carta');
  private readonly kit = el('div', 'equipo');
  private readonly plan = el('div', 'plan');
  private readonly foot = el('div', 'mandos');
  private readonly sheet: Sheet;
  private nodes: HTMLElement[] = [];
  private rows: Row[] = [];
  private room: Foyer | null = null;
  private who!: Character;
  private chosen!: CharacterId;
  private phase: Phase = 'elegir';
  private column: Column = 'plan';
  private row = 0;
  private move = 0;
  private playing = -1;
  /** Preguntando si se borra la partida. */
  private asking = false;
  /** Arma con la que empezará, y la que se está mirando. */
  private active!: WeaponId;
  private selected!: WeaponId;
  open = false;
  /** Se señala una cara; se confirma; se elige arma inicial. */
  onFocus: (id: CharacterId) => void = () => {};
  onChoose: (id: CharacterId) => void = () => {};
  onEquip: (w: WeaponId) => void = () => {};
  onContinue: () => void = () => {};
  onNew: () => void = () => {};
  onClose: () => void = () => {};
  onLayout: () => void = () => {};
  /** Calla lo que esté sonando. */
  onHush: () => void = () => {};
  onSound: (kind: 'mover' | 'elegir' | 'equipar') => void = () => {};
  /** Partida empezada de un personaje, y su arma. */
  game: (id: CharacterId) => GameCard | null = () => null;
  weaponOf: (id: CharacterId) => WeaponId = (id) => this.cast.find((c) => c.def.id === id)!.def.weapons[0];

  private readonly hints: Record<Phase, readonly FootHint[]> = {
    elegir: [
      { key: ['ArrowUp', 'ArrowDown'], pad: ['dpad'], label: () => 'Personaje' },
      { key: ['Enter'], pad: [0], label: () => 'Ver equipo', act: () => this.accept() },
      { key: ['Drag'], pad: ['RS'], label: () => 'Girar' },
      { key: ['Escape'], pad: [1], label: () => 'Volver al menú', act: () => this.back() },
    ],
    equipo: [
      { key: ['ArrowUp', 'ArrowDown'], pad: ['dpad'], label: () => 'Elegir' },
      { key: ['KeyQ', 'KeyE'], pad: [4, 5], label: () => 'Equipo / Movimientos', act: () => this.go(this.column === 'plan' ? 'movimientos' : 'plan') },
      { key: ['Enter'], pad: [0], label: () => (this.column === 'movimientos' ? (this.current?.locked ? 'Bloqueado' : this.current?.combo ? 'Ver movimiento' : 'Se explica abajo') : this.rows[this.row]!.verb()), act: () => this.accept() },
      { key: ['Drag'], pad: ['RS'], label: () => 'Girar' },
      { key: ['Wheel'], pad: [6, 7], label: () => 'Zoom' },
      { key: ['KeyF'], pad: [3], label: () => (this.room?.inspecting ? 'Dejar el arma' : 'Inspeccionar'), act: () => this.inspect() },
      { key: ['KeyR'], pad: [11], label: () => 'Centrar', act: () => this.reset() },
      { key: ['Escape'], pad: [1], label: () => 'Volver', act: () => this.back() },
    ],
  };

  constructor(parent: HTMLElement, private readonly cast: readonly Character[], s: Settings, private readonly input: InputManager) {
    this.sheet = new Sheet(s, input);
    this.root.id = 'personajes';
    this.root.hidden = true;
    this.kit.append(this.plan, this.sheet.root);
    this.root.append(el('div', 'losa izquierda'), el('div', 'losa derecha'), this.faces, this.card, this.kit, this.foot);
    parent.append(this.root);
    this.sheet.onPress = (i) => {
      if (this.asking) return;
      this.go('movimientos', false);
      this.focusMove(i);
      this.accept();
    };
    this.root.addEventListener('pointerdown', (e) => {
      if (e.target !== this.root) return;
      this.root.setPointerCapture(e.pointerId);
      this.root.classList.add('girando');
    });
    this.root.addEventListener('pointermove', (e) => {
      if (this.root.hasPointerCapture(e.pointerId)) this.room?.turn(e.movementX * 0.0085, e.movementY * 0.004);
    });
    this.root.addEventListener('lostpointercapture', () => this.root.classList.remove('girando'));
    let rolled = 0;
    this.root.addEventListener('wheel', (e) => {
      if (this.phase === 'equipo') {
        // Sobre la lista, la rueda la desplaza.
        if (!(e.target as Element).closest('.movimientos')) this.room?.zoom(Math.sign(-e.deltaY) * Math.min(0.22, Math.abs(e.deltaY) * 0.0016));
        return;
      }
      // Una cara por muesca, también con ruedas y paneles que mandan muchos avisos pequeños.
      rolled = Math.sign(rolled) === Math.sign(e.deltaY) ? rolled + e.deltaY : e.deltaY;
      if (Math.abs(rolled) < 60) return;
      this.step(rolled > 0 ? 1 : -1);
      rolled = 0;
    }, { passive: true });
  }

  /** Los retratos llegan una vez, con la escena ya montada. */
  setFaces(faces: Faces): void {
    this.nodes = this.cast.map(({ def, accent }) => {
      const b = el('button', 'cara');
      b.type = 'button';
      b.setAttribute('aria-label', def.name);
      b.style.setProperty('--suyo', accent.base);
      const { back, front } = shard();
      const img = el('img');
      img.src = faces[def.id];
      img.alt = '';
      img.draggable = false;
      b.append(back, img, front, el('span', 'nombre', def.name));
      b.addEventListener('click', () => (def.id === this.who.def.id ? this.accept() : this.focus(def.id)));
      return b;
    });
    this.faces.replaceChildren(...this.nodes);
  }

  show(room: Foyer, chosen: CharacterId): void {
    this.open = true;
    this.room = room;
    this.chosen = chosen;
    this.who = this.cast.find((c) => c.def.id === chosen)!;
    this.root.hidden = false;
    // Los paneles entran desde fuera: hay que haberlos dibujado fuera antes.
    this.root.dataset['fase'] = '';
    void this.root.offsetWidth;
    this.enter('elegir');
    this.introduce();
  }

  /** Dónde va la figura en cada momento. */
  stage(): Stage {
    const { clientWidth: w, clientHeight: h } = this.root;
    return this.phase === 'elegir' ? { x: w * 0.4, y: h * 0.47 } : { x: w * 0.205, y: h * 0.47 };
  }
  /** Ha cambiado el dispositivo: otros iconos. */
  redraw(): void {
    if (this.phase === 'equipo') this.look();
    this.paint();
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.root.dataset['fase'] = phase;
    this.room!.setMode(phase);
    this.onLayout();
  }

  // --- Elegir -------------------------------------------------------------------

  private focus(id: CharacterId, from: 1 | 0 | -1 = 0): void {
    const at = (x: CharacterId): number => this.cast.findIndex((c) => c.def.id === x);
    if (id === this.who.def.id) return;
    const dir = from || (at(id) > at(this.who.def.id) ? 1 : -1);
    this.who = this.cast[at(id)]!;
    this.room!.pick(id, dir);
    this.onFocus(id);
    this.introduce();
  }

  /** Quién es. Se rehace entero: así la entrada empieza de cero aunque la anterior no hubiera acabado. */
  private introduce(): void {
    const { def, text, accent } = this.who;
    this.root.style.setProperty('--acento', accent.base);
    this.root.style.setProperty('--claro', accent.light);
    const { level, word } = text.difficulty;
    const pips = el('span', 'puntos');
    for (let i = 1; i <= 3; i++) pips.append(el('i', i <= level ? 'lleno' : ''));
    const how = el('p', 'dato');
    how.append(pips, word);
    const game = this.game(def.id);
    this.card.replaceChildren(
      el('h2', def.name.length > 6 ? 'largo' : '', def.name), el('p', 'frase', text.phrase), el('p', 'estilo', text.style), how,
      el('p', 'dato partida', game ? `Partida empezada: ${game.status}` : 'Sin partida empezada'),
    );
    this.paint();
  }

  /** Coloca las caras en diagonal, algo menores si pasan de cuatro. Si ni así caben, la columna corre para tener siempre a la vista la señalada y sus vecinas. */
  private arrange(): void {
    const n = this.nodes.length;
    const now = this.cast.indexOf(this.who);
    const FIT = 5;
    this.faces.style.setProperty('scale', n > 4 ? '.85' : '1');
    const mid = n <= FIT ? (n - 1) / 2 : Math.min(n - 1 - (FIT - 1) / 2, Math.max((FIT - 1) / 2, now));
    this.nodes.forEach((node, i) => {
      const on = i === now;
      const y = (i - mid) * 18 + Math.sign(i - now) * 2.2;
      node.classList.toggle('activa', on);
      node.setAttribute('aria-current', String(on));
      node.classList.toggle('fuera', Math.abs(i - mid) > FIT / 2 + 0.6);
      node.style.setProperty('--y', y.toFixed(2));
    });
  }

  // --- Equipo -------------------------------------------------------------------

  private unfold(): void {
    const { def, text } = this.who;
    this.active = this.selected = this.weaponOf(def.id);
    this.column = 'plan';
    this.move = 0;
    this.playing = -1;
    this.asking = false;
    const top = el('div', 'cabeza');
    top.append(el('h2', '', def.name), el('p', 'estilo', text.style));
    const game = this.game(def.id);
    const play: Row[] = [];
    if (game) play.push(this.line('Continuar', game.status, 'jugar', () => 'Continuar', () => this.leave(() => this.onContinue())));
    play.push(this.line('Nueva partida', game ? 'Borra la que tiene empezada.' : 'Desde el principio.', 'jugar', () => 'Empezar', () => (game ? this.ask(true) : this.leave(() => this.onNew()))));
    const arms = def.weapons.map((w): Row => {
      const r = this.line(WEAPONS[w].name, WEAPONS[w].style, 'arma', () => (w === this.active ? 'Ya es la inicial' : 'Empezar con ella'), () => this.equip(w));
      r.node.prepend(WEAPON_ICON[w]());
      r.node.append(el('span', 'uso', 'Inicial'));
      return { ...r, weapon: w };
    });
    const m = ultimateOf(this.who);
    const last: Row = { ...this.line(m.name, 'Con el medidor lleno.', 'arma', () => 'Verla en acción', () => this.perform(m, ULTIMATE)), ultimate: true };
    last.node.prepend(ULTIMATE_ICON());
    this.rows = [...play, ...arms, last];
    const doubt = el('div', 'aviso');
    if (game) {
      const no = this.line('No, conservarla', '', 'jugar', () => 'Conservarla', () => this.ask(false));
      const yes = this.line('Sí, borrar y empezar', '', 'jugar', () => 'Borrar y empezar', () => this.leave(() => this.onNew()));
      doubt.append(el('p', '', `Se borra todo lo que ${def.name} lleva hecho en ${game.regions}. Sus armas y la partida de los demás no se tocan.`), no.node, yes.node);
      this.answers = [no, yes];
    }
    this.plan.replaceChildren(top, ...play.map((r) => r.node), doubt, el('h3', '', 'Arma inicial'), ...arms.map((r) => r.node), el('h3', '', 'Definitiva'), last.node);
    this.main = this.rows;
    this.row = 0;
    this.look();
    this.paint();
  }
  /** Las filas de siempre y, mientras se pregunta, las dos respuestas. */
  private main: Row[] = [];
  private answers: Row[] = [];

  private line(name: string, note: string, cls: string, verb: () => string, ok: () => void): Row {
    const node = el('button', `linea ${cls}`);
    node.type = 'button';
    const t = el('span', 'texto');
    t.append(el('span', 'nombre', name));
    if (note) t.append(el('small', '', note));
    node.append(t);
    const row: Row = { node, verb, ok };
    node.addEventListener('click', () => {
      const i = this.rows.findIndex((r) => r.node === node);
      if (i < 0) return;
      const same = this.column === 'plan' && this.row === i;
      this.go('plan', false);
      this.focusRow(i);
      // Un arma se mira con un clic y se elige con otro; lo demás, a la primera.
      if (same || !this.rows[i]!.weapon) this.accept();
    });
    return row;
  }

  /** Lo que enseñan la ficha y la figura según dónde esté el foco. */
  private look(): void {
    if (this.rows[this.row]?.ultimate) this.sheet.ultimate(this.who);
    else this.sheet.weapon(this.who, this.selected);
  }
  private watch(w: WeaponId): void {
    this.selected = w;
    this.move = 0;
    this.playing = -1;
    this.room?.select(w);
  }

  private ask(on: boolean): void {
    this.asking = on;
    this.rows = on ? this.answers : this.main;
    // Al echarse atrás, el foco vuelve a donde estaba la pregunta.
    this.row = on ? 0 : 1;
    this.onSound('elegir');
    this.paint();
  }
  private equip(w: WeaponId): void {
    if (w === this.active) return this.onSound('elegir');
    this.active = w;
    this.onEquip(w);
    this.onSound('equipar');
    this.paint();
  }
  private perform(m: Move, as: number): void {
    if (m.locked || !m.combo) return this.onSound('elegir');
    this.onHush();
    this.onSound('elegir');
    this.room?.play(m.combo, m.from);
    this.playing = as;
    this.paint();
  }

  // --- Foco -----------------------------------------------------------------------

  private get current(): Move | undefined {
    return this.sheet.moves[this.move];
  }

  /** Foco, marcas y ayudas. No reconstruye las listas. */
  private paint(): void {
    this.arrange();
    if (this.phase === 'equipo') {
      const { column } = this;
      this.root.dataset['columna'] = column;
      this.root.classList.toggle('preguntando', this.asking);
      for (const r of [...this.main, ...this.answers]) {
        r.node.classList.toggle('activa', column === 'plan' && r === this.rows[this.row]);
        r.node.classList.toggle('mirada', r.weapon === this.selected && !this.rows[this.row]?.ultimate);
        r.node.classList.toggle('en-uso', r.weapon !== undefined && r.weapon === this.active);
        r.node.classList.toggle('sonando', !!r.ultimate && this.playing === ULTIMATE);
      }
      this.sheet.paint(column === 'movimientos' ? this.move : -1, this.playing);
    }
    this.foot.replaceChildren(...this.hints[this.phase].map((h) => {
      const n = el(h.act ? 'button' : 'span', 'mandato');
      n.append(...hintGlyphs(h, this.input), h.label());
      if (h.act) n.addEventListener('click', h.act);
      return n;
    }));
  }

  private go(column: Column, sound = true): void {
    if (this.phase !== 'equipo' || this.column === column || this.asking) return;
    // La definitiva no tiene lista.
    if (column === 'movimientos' && !this.sheet.moves.length) return;
    this.column = column;
    if (sound) this.onSound('mover');
    this.paint();
    if (column === 'movimientos') this.sheet.reveal(this.move);
  }
  private focusRow(i: number): void {
    if (i === this.row) return;
    const was = this.rows[this.row]!;
    this.row = i;
    const r = this.rows[i]!;
    const w = r.weapon ?? this.active;
    const other = w !== this.selected;
    if (other) this.watch(w);
    // Señalar un arma la enseña ya, aunque siga saludando con la otra.
    else if (r.weapon) this.room?.select(w);
    if (other || !!r.ultimate !== !!was.ultimate) this.look();
    this.paint();
    r.node.scrollIntoView({ block: 'nearest' });
  }
  private focusMove(i: number): void {
    this.move = i;
    this.paint();
    this.sheet.reveal(i);
  }
  private step(d: 1 | -1): void {
    if (this.phase === 'elegir') {
      const n = this.cast.length;
      return this.focus(this.cast[(this.cast.indexOf(this.who) + d + n) % n]!.def.id, d);
    }
    this.onSound('mover');
    if (this.column === 'plan') this.focusRow((this.row + d + this.rows.length) % this.rows.length);
    else this.focusMove((this.move + d + this.sheet.moves.length) % this.sheet.moves.length);
  }

  private accept(): void {
    if (this.phase === 'elegir') {
      this.chosen = this.who.def.id;
      this.enter('equipo');
      this.unfold();
      this.room!.select(this.active, true);
      this.onChoose(this.chosen);
      this.onSound('elegir');
    } else if (this.column === 'plan') this.rows[this.row]!.ok();
    else this.perform(this.current!, this.move);
  }
  private inspect(): void {
    if (!this.room || this.phase !== 'equipo') return;
    this.room.inspecting = !this.room.inspecting;
    this.onSound('elegir');
    this.paint();
  }
  private reset(): void {
    this.room?.reset();
    this.onSound('mover');
    this.paint();
  }
  /** Cada vez, un paso: la pregunta, el arma de cerca, el equipo y, por último, la pantalla. */
  private back(): void {
    if (this.asking) return this.ask(false);
    if (this.room?.inspecting) return this.inspect();
    this.onHush();
    this.onSound('elegir');
    if (this.phase === 'elegir') return this.close();
    this.enter('elegir');
    this.introduce();
  }
  private close(): void {
    this.shut();
    this.room!.pick(this.chosen);
    this.room!.setMode('portada');
    this.room = null;
    this.onClose();
  }
  /** Se va a jugar. */
  private leave(start: () => void): void {
    this.onSound('elegir');
    this.shut();
    this.room = null;
    start();
  }
  private shut(): void {
    this.open = false;
    this.root.hidden = true;
  }

  // --- Entrada ----------------------------------------------------------------------

  key(code: string): void {
    switch (code) {
      case 'ArrowUp': case 'KeyW': return this.step(-1);
      case 'ArrowDown': case 'KeyS': return this.step(1);
      case 'ArrowLeft': case 'KeyA': case 'KeyQ': return this.go('plan');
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
    if (m.left || m.prev) this.go('plan');
    if (m.right || m.next) this.go('movimientos');
    if (m.look) this.inspect();
    if (m.reset) this.reset();
    const [x, y] = this.input.stick;
    if (x || y) room?.turn(x * Math.abs(x) * 3.4 * dt, y * Math.abs(y) * 0.9 * dt);
    if (this.phase === 'equipo') {
      if (Math.abs(this.input.zoom) > 0.06) room?.zoom(this.input.zoom * 1.5 * dt);
      const showing = room?.acting ?? false;
      this.root.classList.toggle('actuando', showing);
      if (this.playing !== -1 && !showing) {
        this.playing = -1;
        this.paint();
      }
    }
    // Al final: aceptar y volver pueden soltar la escena.
    if (m.ok) this.accept();
    else if (m.back) this.back();
  }
}
