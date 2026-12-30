import { saveSettings, defaults, type Quality, type Settings } from '../core/settings';
import { CONTROL_NAMES, keyName, padName, rebind, type Control } from '../input/bindings';
import type { InputManager, MenuInput } from '../input/input';
import { DIFFICULTY, type Difficulty } from '../sim/combat/damage';
import { el } from './dom';
import type { Character } from '../characters';
import { CHARACTERS, type CharacterId } from '../sim/characters';
import { REGION_IDS, isArena, isChapter, regionOf, type ChapterId, type LevelId, type RegionId } from '../sim/level';
import { CHAPTER_TEXT } from '../textos';
import type { RegionDef } from '../sim/level/types';
import { KINDS } from '../extras/catalog';
import { moveList } from './moves';
import { endlessPage, type Desk, type EndlessPage } from './endlessMenu';

/** La de `package.json`. */
declare const __VERSION__: string;
declare global {
  interface Window {
    /** Solo existe en la aplicación de escritorio. */
    escritorio?: { salir(): void };
  }
}

export interface Row {
  label: string;
  note?: string;
  value?: () => string;
  /** 0..1 para dibujar barra. */
  bar?: () => number;
  ok?: () => void;
  shift?: (dir: 1 | -1) => void;
  waiting?: () => boolean;
  /** Al llegar a ella: probarse lo que ofrece. */
  see?: () => void;
}
export type Page = EndlessPage | 'inicio' | 'pausa' | 'opciones' | 'controles' | 'golpes' | 'creditos' | 'borrar' | 'final' | 'viaje' | 'capitulo';
/** Una región abierta, y cómo va; sin `journey`, por empezar. */
export interface Trip {
  id: RegionId;
  def: RegionDef;
  journey: Journey | null;
}
/** El capítulo de quien juega, si ya está abierto. */
export interface Tale {
  id: ChapterId;
  def: RegionDef;
  journey: Journey | null;
  won: boolean;
}
/** Lo que el menú cuenta de una región. */
export interface Journey {
  place: string;
  seconds: number;
  deaths: number;
  echoes: readonly [heard: number, total: number];
  /** Encuentros vencidos. */
  fights: readonly [won: number, total: number];
  done: boolean;
}
/** Cómo va, en pocas palabras. */
export const status = (j: Journey): string => (j.done ? `terminada en ${clock(j.seconds)}` : `${j.place} · ${clock(j.seconds)}`);
export const clock = (s: number): string => {
  const [h, m] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60)];
  return h ? `${h} h ${m} min` : m ? `${m} min` : 'menos de un minuto';
};

const CREDITS: readonly (readonly [string, string])[] = [
  ['El juego', 'Modelos, animaciones, textos, sonidos y música: originales, hechos con código para este juego.'],
  ['Saxofón de Yugen', 'Timbre de Versilian Community Sample Library, de Versilian Studios (CC0 1.0). Las frases son propias.'],
  ['Three.js', 'Dibujo 3D (MIT).'],
  ['Rapier', 'Física, de Dimforge (Apache 2.0).'],
  ['Marcellus', 'Tipografía de títulos, de Astigmatic (SIL OFL 1.1).'],
  ['Alegreya Sans', 'Tipografía de texto, de Juan Pablo del Peral y Huerta Tipográfica (SIL OFL 1.1).'],
];

/** Cómo se llama en «Sin Campana» la fila de cada página suya. */
const PARENT = { modificadores: 'Trabas', marcas: 'Marcas', tienda: 'Tienda', maestria: 'Maestría' } as const;
const cycle = <T>(list: readonly T[], v: T, d: number): T => list[(list.indexOf(v) + d + list.length) % list.length] as T;
const pct = (v: number): string => `${Math.round(v * 100)} %`;

/** Menús navegables por igual con ratón, teclado y mando. */
export class Menu {
  private readonly root = el('section', 'panel');
  private page: Page = 'inicio';
  private rows: Row[] = [];
  private nodes: HTMLElement[] = [];
  private index = 0;
  private bindDevice: 'key' | 'pad' = 'key';
  private waiting: Control | null = null;
  open = true;
  onPlay: () => void = () => {};
  /** Desde el inicio: a la región o a la sala. */
  onEnter: (where: LevelId) => void = () => {};
  onRestart: () => void = () => {};
  /** Volver al último punto de reunión, repetir el duelo y empezar la región de cero. */
  onRetreat: () => void = () => {};
  onRematch: () => void = () => {};
  onErase: () => void = () => {};
  onChange: () => void = () => {};
  onSound: () => void = () => {};
  onCharacters: () => void = () => {};
  onLeave: () => void = () => {};
  /** Deja la región en la que se juega: a otra, o al inicio con `null`. */
  onDepart: (to: RegionId | ChapterId | null) => void = () => {};
  /** Lo que el menú necesita de «Sin Campana». Lo pone el juego. */
  desk!: Desk;
  private who: Character;
  /** Quién juega: cambian el texto de la portada y la lista de golpes. */
  set character(c: Character) {
    this.who = c;
    this.root.style.setProperty('--acento', c.accent.base);
    if (this.open && this.page === 'inicio') this.render();
  }
  /** Las regiones abiertas y la que toca: donde se está jugando o donde se jugó por última vez. */
  travel(here: RegionId, trips: readonly Trip[], tale: Tale | null = null): void {
    this.trips = trips;
    this.tale = tale;
    this.here = trips.find((t) => t.id === here) ?? trips[0]!;
    if (this.open && this.page === 'inicio') this.render();
  }
  private trips: readonly Trip[] = [];
  private tale: Tale | null = null;
  /** Empezar el capítulo otra vez. */
  onAgain: (id: ChapterId) => void = () => {};
  private here: Trip = { id: REGION_IDS[0]!, def: regionOf(REGION_IDS[0]!), journey: null };
  /** Dónde se está jugando: cambia lo que ofrece la pausa. */
  level: LevelId = 'sala';

  constructor(parent: HTMLElement, private readonly s: Settings, private readonly input: InputManager, who: Character) {
    this.who = who;
    parent.append(this.root);
    this.show('inicio');
  }

  /** Página a la que se vuelve desde cualquier otra. */
  get home(): Page {
    return this.started ? 'pausa' : 'inicio';
  }

  /** Se ha llegado a los créditos desde el final, no desde la pausa. */
  private ended = false;

  /** `focus`: nombre de la fila donde dejar el foco. */
  show(page: Page, focus?: string): void {
    if (page !== 'creditos') this.ended = page === 'final';
    this.page = page;
    this.open = true;
    this.index = 0;
    this.root.hidden = false;
    this.render();
    const i = this.rows.findIndex((r) => r.label === focus);
    if (i > 0) this.focus(i);
  }
  hide(): void {
    this.open = false;
    this.root.hidden = true;
    saveSettings(this.s);
  }

  private back(): void {
    if (this.page === 'pausa') this.play();
    else if (this.page === 'final') this.show('inicio');
    else if (this.page === 'creditos') this.accept();
    else if (this.page.startsWith('marcas:')) this.show('marcas');
    else if (this.page.startsWith('maestria:')) this.show('maestria', CHARACTERS[this.page.slice(9) as CharacterId].name);
    else if (this.page === 'maestria') {
      this.desk.bare();
      this.show('campana', PARENT.maestria);
    } else if (this.page.startsWith('tienda:')) {
      this.desk.bare();
      this.show('tienda', KINDS.find((k) => `tienda:${k.id}` === this.page)?.name);
    }
    else if (this.page === 'modificadores' || this.page === 'marcas' || this.page === 'tienda') this.show('campana', PARENT[this.page]);
    else if (this.page === 'campana') this.show('inicio', 'Sin Campana');
    else if (this.page !== 'inicio') this.show(this.home);
  }
  private started = false;
  private play(): void {
    this.started = true;
    this.hide();
    this.onPlay();
  }
  /** Deja el sitio a otra pantalla. Sigue mandando el menú: vuelve con `show`. */
  aside(): void {
    this.root.hidden = true;
  }
  /** Se acabó la partida en curso: la página de inicio vuelve a ser la de casa. */
  settle(): void {
    this.started = false;
  }
  /** Primera entrada desde el inicio. */
  enter(where: LevelId): void {
    this.level = where;
    this.started = true;
    this.hide();
    this.onEnter(where);
  }

  private slider(label: string, key: 'mouse' | 'pad' | 'shake' | 'rumble' | 'flash' | 'volume' | 'fx' | 'music' | 'ambient', max: number, note?: string): Row {
    const s = this.s;
    return {
      label, note,
      value: () => (max > 1 ? `×${s[key].toFixed(1)}` : pct(s[key])),
      bar: () => s[key] / max,
      shift: (d) => {
        s[key] = Math.round(Math.min(max, Math.max(max > 1 ? 0.2 : 0, s[key] + d * 0.1)) * 10) / 10;
      },
    };
  }

  private build(): { title: string; text?: string; rows: Row[]; foot: string } {
    const s = this.s;
    const nav = 'Muévete con las flechas o la cruceta. Intro o A acepta, Esc o B vuelve.';
    const go = (label: string, p: Page): Row => ({ label, ok: () => this.show(p) });
    // Tiene pantalla propia: el menú se aparta, pero la partida sigue en pausa.
    const away = (label: string, note: string, f: () => void, value?: () => string): Row => ({ label, note, value, ok: () => { this.root.hidden = true; f(); } });
    const { level, trips, tale } = this;
    // Dentro de un capítulo, todo se refiere a él.
    const here: Trip | Tale = tale && isChapter(level) && this.page !== 'inicio' && this.page !== 'borrar' ? tale : this.here;
    const { journey: trip, def: region } = here;
    const name = region.title;
    const leave = (note: string): Row => ({ label: 'Salir al inicio', note, ok: () => { this.started = false; this.onLeave(); this.show('inicio'); } });
    const resume = (label: string, note: string, f: () => void): Row => ({ label, note, ok: () => { f(); this.play(); } });
    const rematch = resume('Repetir el duelo', region.ending.rematch, () => { this.onRematch(); this.onEnter(here.id); });
    const tally = (j: Journey): string => [`Encuentros ${j.fights[0]} de ${j.fights[1]}`, `ecos ${j.echoes[0]} de ${j.echoes[1]}`, clock(j.seconds), `muertes: ${j.deaths}`].map((x) => x.replaceAll(' ', '\u00a0')).join(' · ');
    switch (this.page) {
      default:
        return endlessPage(this.page, this.desk, { go, back: () => this.back(), play: () => this.play(), foot: nav });
      case 'inicio':
        return {
          title: 'TAÑIDO',
          text: this.who.text.intro,
          rows: [
            trip
              ? { label: 'Continuar', note: `${name}, ${status(trip)}`, ok: () => this.enter(here.id) }
              : { label: 'Empezar', note: `${name}, ${region.intro.split(',')[0]}`, ok: () => this.enter(here.id) },
            ...(trips.length > 1 || tale ? [{ ...go('Viajar', 'viaje'), note: tale && !tale.won ? `Capítulo de ${this.who.def.name}: «${tale.def.title}»` : undefined }] : []),
            away('Personajes', 'Su equipo, sus movimientos y su partida.', () => this.onCharacters(), () => this.who.def.name),
            { ...go('Sin Campana', 'campana'), note: this.desk?.note() ?? '' },
            { label: 'Sala de pruebas', note: 'Muñecos, oleadas y todos los Mudos, sin historia.', ok: () => this.enter('sala') },
            go('Controles', 'controles'), go('Lista de golpes', 'golpes'), go('Opciones', 'opciones'),
            ...(trip ? [go('Empezar de nuevo', 'borrar')] : []),
            go('Créditos', 'creditos'),
            ...(window.escritorio ? [{ label: 'Salir', note: 'Cierra el juego. Todo queda guardado.', ok: () => window.escritorio?.salir() }] : []),
          ],
          foot: nav,
        };
      case 'pausa':
        if (isArena(level)) {
          return {
            title: 'En suspenso',
            text: this.desk.state(),
            rows: [
              { label: 'Seguir', ok: () => this.play() },
              go('Mis mejoras', 'mejoras'), go('Lista de golpes', 'golpes'), go('Controles', 'controles'), go('Opciones', 'opciones'),
              { label: 'Terminar la partida', note: 'Cuenta lo que llevas hecho.', ok: () => this.desk.quit() },
            ],
            foot: nav,
          };
        }
        return {
          title: 'En suspenso',
          text: level !== 'sala' && trip ? tally(trip) : undefined,
          rows: [
            { label: 'Continuar', ok: () => this.play() },
            go('Lista de golpes', 'golpes'), go('Controles', 'controles'), go('Opciones', 'opciones'),
            ...(level === 'sala'
              ? [resume('Reiniciar la sala', '', () => this.onRestart()), leave('Para cambiar de personaje. La sala empezará de nuevo.')]
              : [
                  resume('Volver al punto de reunión', `${trip?.place ?? ''}. No pierdes nada.`, () => this.onRetreat()),
                  ...(trip?.done ? [rematch] : []),
                  ...(trips.length > 1 || tale ? [go('Viajar', 'viaje')] : []),
                  { label: 'Salir al inicio', note: 'Todo queda guardado.', ok: () => this.onDepart(null) },
                ]),
          ],
          foot: nav,
        };
      case 'final': {
        const next = trips[trips.indexOf(here as Trip) + 1];
        return {
          title: region.ending.title,
          text: `${region.ending.text} ${trip ? `${tally(trip)}.` : ''} ${next ? `El camino sigue: ${next.def.title}, ${next.def.intro}.` : 'Hasta aquí llega, por ahora, el camino: la última región aún no existe.'}`,
          rows: [
            ...(next && !next.journey?.done ? [{ label: `Ir a ${next.def.title}`, ok: () => this.enter(next.id) }] : []),
            ...(tale && !tale.won ? [this.taleRow(tale)] : []),
            { label: region.ending.rest, note: trip && trip.echoes[0] < trip.echoes[1] ? 'Quedan ecos por oír.' : '', ok: () => this.enter(here.id) },
            { label: 'Repetir el duelo', note: region.ending.rematch, ok: () => { this.onRematch(); this.enter(here.id); } },
            go('Créditos', 'creditos'),
            { label: 'Salir al inicio', note: 'Todo queda guardado.', ok: () => this.show('inicio') },
          ],
          foot: nav,
        };
      }
      case 'viaje':
        return {
          title: 'Viajar',
          text: tale ? `Cada sitio guarda por su cuenta lo que llevas hecho. El capítulo es solo de ${this.who.def.name}.` : 'Cada región guarda por su cuenta lo que llevas hecho.',
          rows: [
            ...trips.map((t): Row => ({ label: t.def.title, note: t.journey ? status(t.journey) : t.def.intro, ok: () => (!this.started ? this.enter(t.id) : t.id === level ? this.play() : this.onDepart(t.id)) })),
            ...(tale ? [this.taleRow(tale)] : []),
            { label: 'Volver', ok: () => this.back() },
          ],
          foot: nav,
        };
      case 'capitulo': {
        const text = CHAPTER_TEXT[(tale ?? here).id as ChapterId];
        return {
          title: region.ending.title,
          text: `${region.ending.text} ${trip ? `${tally(trip)}.` : ''}`,
          rows: [
            { label: text.prize.move.split(':')[0]!, note: text.prize.move.split(': ')[1], ok: () => this.show('golpes') },
            { label: text.prize.look.split(':')[0]!, note: text.prize.look.split(': ')[1], ok: () => this.show(`maestria:${this.who.def.id}`) },
            { label: region.ending.rest, note: trip && trip.echoes[0] < trip.echoes[1] ? 'Queda algo por encontrar.' : '', ok: () => this.enter(here.id) },
            { label: region.ending.rematch, note: 'El capítulo entero, desde el principio.', ok: () => { this.onAgain(here.id as ChapterId); this.enter(here.id); } },
            { label: 'Salir al inicio', note: 'Todo queda guardado.', ok: () => this.show('inicio') },
          ],
          foot: nav,
        };
      }
      case 'borrar':
        return {
          title: `¿Empezar ${name} de nuevo?`,
          text: `Se borra lo que ${this.who.def.name} lleva hecho en la región. Su arma y la partida de los demás no se tocan.`,
          rows: [{ label: 'No, volver', ok: () => this.show('inicio', 'Empezar de nuevo') }, { label: 'Sí, borrar y empezar', ok: () => { this.onErase(); this.enter(here.id); } }],
          foot: nav,
        };
      case 'creditos':
        return { title: 'Créditos', rows: [], foot: 'Esc o B para volver.' };
      case 'opciones':
        return {
          title: 'Opciones',
          rows: [
            { label: 'Dificultad', note: DIFFICULTY[s.difficulty].hint, value: () => DIFFICULTY[s.difficulty].name, shift: (d) => (s.difficulty = cycle(Object.keys(DIFFICULTY) as Difficulty[], s.difficulty, d)) },
            this.slider('Sacudida de cámara', 'shake', 1, 'A 0 % la cámara no tiembla.'),
            this.slider('Vibración del mando', 'rumble', 1),
            this.slider('Intensidad de destellos', 'flash', 1, 'Baja luces de impacto y velos de pantalla.'),
            this.slider('Volumen general', 'volume', 1),
            this.slider('Volumen de música', 'music', 1),
            this.slider('Volumen de efectos', 'fx', 1),
            this.slider('Volumen de ambiente', 'ambient', 1, 'El fondo del lugar y las campanas lejanas.'),
            this.slider('Sensibilidad del ratón', 'mouse', 3),
            this.slider('Sensibilidad del stick', 'pad', 3),
            { label: 'Invertir eje vertical', value: () => (s.invertY ? 'Sí' : 'No'), shift: () => (s.invertY = !s.invertY) },
            { label: 'Campo de visión', value: () => `${s.fov}°`, bar: () => (s.fov - 50) / 40, shift: (d) => (s.fov = Math.min(90, Math.max(50, s.fov + d * 2))) },
            { label: 'Calidad', note: 'Alta: resplandor, suavizado, sombras en los rincones y cuerpos que caen con peso. Media: resplandor y menos cuerpos a la vez. Baja: sin efectos de imagen.', value: () => ({ alta: 'Alta', media: 'Media', baja: 'Baja' })[s.quality], shift: (d) => (s.quality = cycle<Quality>(['baja', 'media', 'alta'], s.quality, d)) },
            { label: 'Resolución adaptativa', note: 'Reduce la resolución si el equipo no llega a 60 fps.', value: () => (s.adaptive ? 'Sí' : 'No'), shift: () => (s.adaptive = !s.adaptive) },
            { label: 'Ayuda de controles en pantalla', note: 'En la sala de pruebas. En las regiones, pulsa H para verla.', value: () => (s.hints ? 'Sí' : 'No'), shift: () => (s.hints = !s.hints) },
          ],
          foot: 'Izquierda y derecha cambian el valor. Se guarda solo.',
        };
      case 'controles': {
        const dev = this.bindDevice;
        const list = (Object.keys(CONTROL_NAMES) as Control[]).filter((c) => dev === 'key' || s.bindings[c].pad >= 0);
        return {
          title: 'Controles',
          rows: [
            { label: 'Dispositivo', value: () => (dev === 'key' ? 'Teclado y ratón' : 'Mando'), shift: () => { this.bindDevice = dev === 'key' ? 'pad' : 'key'; } },
            ...list.map((c): Row => ({
              label: CONTROL_NAMES[c],
              value: () => (this.waiting === c ? (dev === 'key' ? 'Pulsa una tecla…' : 'Pulsa un botón…') : dev === 'key' ? keyName(s.bindings[c].key) : padName(s.bindings[c].pad)),
              waiting: () => this.waiting === c,
              ok: () => {
                this.waiting = c;
                // El clic o botón que abre la captura no debe contar como la nueva asignación.
                setTimeout(() => this.input.startCapture(dev, (v) => {
                  if (v !== null) rebind(s.bindings, c, dev, v);
                  this.waiting = null;
                  this.commit();
                }), 60);
              },
            })),
            { label: 'Restaurar valores originales', ok: () => { s.bindings = defaults().bindings; } },
          ],
          foot: dev === 'key'
            ? 'La rueda del ratón también cambia de objetivo. Esc cancela la captura.'
            : 'Stick izquierdo: moverse. Stick derecho: cámara, o cambiar de objetivo si hay uno fijado. Start cancela la captura.',
        };
      }
      case 'golpes':
        return { title: 'Lista de golpes', rows: [], foot: 'Esc o B para volver.' };
    }
  }

  /** Un capítulo terminado se empieza de nuevo: el premio ya es suyo. */
  private taleRow(t: Tale): Row {
    const inside = this.started && this.level === t.id;
    const over = t.journey?.done && !inside;
    return {
      label: `Capítulo: ${t.def.title}`,
      note: over ? 'Terminado. Se juega otra vez, desde el principio.' : t.journey ? status(t.journey) : CHAPTER_TEXT[t.id].hook,
      ok: () => {
        if (inside) return this.play();
        if (over) this.onAgain(t.id);
        if (this.started) this.onDepart(t.id);
        else this.enter(t.id);
      },
    };
  }

  private commit(): void {
    saveSettings(this.s);
    this.onChange();
    this.render();
  }

  private render(): void {
    const { title, text, rows, foot } = this.build();
    this.rows = rows;
    this.nodes = [];
    this.index = Math.min(this.index, Math.max(0, rows.length - 1));
    const scroll = this.root.querySelector('.lista')?.scrollTop ?? 0;
    this.root.replaceChildren(el(this.page === 'inicio' ? 'h1' : 'h2', '', title));
    this.root.classList.toggle('portada', !this.started);
    if (text) this.root.append(el('p', '', text));
    const list = el('div', 'lista');
    if (this.page === 'golpes') {
      const name = (c: Control): string => (this.input.device === 'mando' ? padName(this.s.bindings[c].pad) : keyName(this.s.bindings[c].key));
      for (const group of moveList(this.who)) {
        list.append(el('h3', '', group.title));
        for (const m of group.moves) {
          const d = el('div', 'golpe');
          d.append(el('b', '', m.name), el('span', '', m.input(name)), el('em', '', m.note));
          list.append(d);
        }
      }
      this.rows = [{ label: 'Volver', ok: () => this.back() }];
    }
    if (this.page === 'creditos') {
      for (const [who, what] of CREDITS) {
        const d = el('div', 'golpe credito');
        d.append(el('b', '', who), el('em', '', what));
        list.append(d);
      }
      this.rows = [{ label: 'Volver', ok: () => this.show(this.ended ? 'final' : this.home, 'Créditos') }];
    }
    this.rows.forEach((r, i) => {
      const b = el('button', 'fila');
      b.type = 'button';
      const left = el('span', '', r.label);
      if (r.note) left.append(el('small', 'nota', r.note));
      b.append(left);
      if (r.value) {
        const v = el('span', `valor${r.waiting?.() ? ' esperando' : ''}`);
        if (r.bar) {
          const bar = el('span', 'barra');
          const fill = el('i');
          fill.style.width = `${Math.min(1, Math.max(0, r.bar())) * 100}%`;
          bar.append(fill);
          v.append(bar);
        }
        v.append(r.value());
        b.append(v);
      }
      // Solo si el ratón se mueve de verdad: al redibujar, un puntero quieto robaría el foco al teclado.
      b.addEventListener('mousemove', (e) => {
        if ((e.movementX || e.movementY) && this.index !== i) this.focus(i, false);
      });
      b.addEventListener('click', (e) => {
        this.index = i;
        if (r.ok) this.accept();
        else {
          // En ajustes: clic en la barra elige; en el resto avanza al siguiente valor.
          const bar = b.querySelector('.barra')?.getBoundingClientRect();
          this.shift(bar && e.clientX < bar.left + bar.width * (r.bar?.() ?? 0) ? -1 : 1);
        }
      });
      this.nodes.push(b);
      list.append(b);
    });
    const base = el('div', 'pie', foot);
    if (this.page === 'inicio') base.append(el('span', 'version', `Versión ${__VERSION__}`));
    this.root.append(list, base);
    list.scrollTop = scroll;
    this.focus(this.index, false);
  }

  private focus(i: number, scroll = true): void {
    this.index = i;
    this.nodes.forEach((n, k) => n.classList.toggle('activa', k === i));
    if (scroll) this.nodes[i]?.scrollIntoView({ block: 'nearest' });
    this.rows[i]?.see?.();
  }
  private accept(): void {
    const r = this.rows[this.index];
    if (!r) return;
    this.onSound();
    if (r.ok) {
      const page = this.page;
      r.ok();
      if (this.open && this.page === page) this.commit();
    } else this.shift(1);
  }
  private shift(d: 1 | -1): void {
    const r = this.rows[this.index];
    if (!r?.shift) return;
    this.onSound();
    r.shift(d);
    this.commit();
  }

  key(code: string): void {
    const n = this.nodes.length;
    if ((this.page === 'golpes' || this.page === 'creditos') && /^(ArrowDown|ArrowUp|KeyS|KeyW)$/.test(code)) {
      // Página de lectura: arriba y abajo desplazan el texto.
      this.root.querySelector('.lista')?.scrollBy({ top: code === 'ArrowDown' || code === 'KeyS' ? 120 : -120 });
      return;
    }
    if (code === 'ArrowDown' || code === 'KeyS') this.focus((this.index + 1) % n);
    else if (code === 'ArrowUp' || code === 'KeyW') this.focus((this.index + n - 1) % n);
    else if (code === 'ArrowLeft' || code === 'KeyA') this.shift(-1);
    else if (code === 'ArrowRight' || code === 'KeyD') this.shift(1);
    else if (code === 'Enter' || code === 'Space') this.accept();
    else if (code === 'Escape') this.back();
  }
  pad(m: MenuInput): void {
    if (m.down) this.key('ArrowDown');
    if (m.up) this.key('ArrowUp');
    if (m.left) this.key('ArrowLeft');
    if (m.right) this.key('ArrowRight');
    if (m.ok) this.key('Enter');
    else if (m.back || (m.start && this.page !== 'inicio')) this.key('Escape');
    else if (m.start) this.accept();
  }
}
