import { saveSettings, defaults, type Quality, type Settings } from '../core/settings';
import { CONTROL_NAMES, keyName, padName, rebind, type Control } from '../input/bindings';
import type { InputManager, MenuInput } from '../input/input';
import { DIFFICULTY, type Difficulty } from '../sim/combat/damage';
import { GRADES } from '../sim/score';
import type { Faces } from '../render/showroom/portraits';
import { el } from './dom';
import { hintGlyphs, type Hint } from './glyphs';
import { shard } from './shard';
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
  /** Fila de un capítulo. */
  tome?: Tome;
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
/** Un capítulo en el menú de inicio, esté abierto o no. */
export interface Tome {
  id: ChapterId;
  who: Character;
  def: RegionDef;
  open: boolean;
  won: boolean;
  journey: Journey | null;
  /** La mejor vuelta: segundos y nota. */
  best: number | null;
  grade: number | null;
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

/** Minutos y segundos. */
const lap = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Pie del inicio. */
const HANDS: readonly (readonly [string, Hint])[] = [
  ['Elegir', { key: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], pad: ['dpad'] }],
  ['Confirmar', { key: ['Enter'], pad: [0] }],
  ['Volver', { key: ['Escape'], pad: [1] }],
];
const SHELF = 'Uno por personaje, aparte de la historia. Cada uno deja un movimiento y un aspecto.';
/** Desde qué fila del inicio se entra en cada página: al volver, el foco se queda en ella. */
const DOORS: Partial<Record<Page, string>> = { opciones: 'Opciones', viaje: 'Viajar', borrar: 'Empezar de nuevo', controles: 'Controles', golpes: 'Lista de golpes' };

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
  /** Empezar un capítulo desde el inicio, con su personaje. */
  onTale: (id: ChapterId) => void = () => {};
  /** Se llega al inicio. */
  onHome: () => void = () => {};
  /** El capítulo señalado en el inicio, o ninguno. */
  onSpot: (id: ChapterId | null) => void = () => {};
  /** Ha cambiado la página: la figura de detrás puede tener que moverse. */
  onPage: () => void = () => {};
  private tomes: readonly Tome[] = [];
  /** Filas de la primera lista: en el inicio, detrás van las de los capítulos. */
  private split = 0;
  /** Dónde se quedó el foco en la otra lista. */
  private left = 0;
  private portraits: Faces | null = null;
  set faces(f: Faces) {
    this.portraits = f;
    if (this.front) this.render();
  }
  /** Los capítulos, en su orden y con lo que lleva hecho cada personaje. */
  shelve(tomes: readonly Tome[]): void {
    this.tomes = tomes;
    if (this.front) this.render();
  }
  /** Está puesto el inicio, con sus dos listas. */
  get front(): boolean {
    return this.open && this.page === 'inicio';
  }
  get spotted(): ChapterId | null {
    return this.front ? (this.rows[this.index]?.tome?.id ?? null) : null;
  }
  /** Ha cambiado el mando por el teclado, o al revés. */
  retool(): void {
    if (this.front) this.render();
  }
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

  /** La última página de un capítulo sigue abierta detrás de esta: volver es volver a ella. */
  private closing = false;

  /** `focus`: nombre de la fila donde dejar el foco, o el capítulo. */
  show(page: Page, focus?: string): void {
    if (page !== 'creditos') this.ended = page === 'final';
    if (page === 'capitulo') this.closing = true;
    else if (page === 'inicio') {
      this.closing = false;
      this.onHome();
    }
    if (page !== 'inicio' && this.spotted) this.onSpot(null);
    this.page = page;
    this.open = true;
    this.index = 0;
    this.left = 0;
    this.rows = [];
    this.root.hidden = false;
    this.render();
    const i = this.rows.findIndex((r) => focus !== undefined && (r.tome?.id === focus || r.label === focus));
    if (i > 0) this.focus(i);
    this.onPage();
  }
  hide(): void {
    this.closing = false;
    this.open = false;
    this.root.hidden = true;
    saveSettings(this.s);
  }

  private back(): void {
    if (this.page === 'pausa') this.play();
    else if (this.page === 'inicio') {
      // De los capítulos, a la lista de al lado.
      if (this.index >= this.split) this.cross();
    } else if (this.page === 'final') this.show('inicio');
    else if (this.page === 'capitulo') this.show('inicio', this.tale?.id);
    else if (this.closing && (this.page === 'golpes' || this.page.startsWith('maestria:'))) {
      this.desk.bare();
      this.show('capitulo');
    }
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
    else this.show(this.home, DOORS[this.page]);
  }
  private started = false;
  private play(): void {
    this.started = true;
    this.hide();
    this.onPlay();
  }
  /** Deja el sitio a otra pantalla. Sigue mandando el menú: vuelve con `show`. */
  aside(): void {
    this.closing = false;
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
            ...(trips.length > 1 ? [{ ...go('Viajar', 'viaje'), note: 'A otra región ya abierta.' }] : []),
            away('Personajes', 'Equipo, movimientos y partida.', () => this.onCharacters(), () => this.who.def.name),
            { ...go('Sin Campana', 'campana'), note: this.desk?.note() ?? '' },
            { label: 'Sala de pruebas', note: 'Muñecos y oleadas, sin historia.', ok: () => this.enter('sala') },
            go('Opciones', 'opciones'),
            ...(trip ? [go('Empezar de nuevo', 'borrar')] : []),
            go('Créditos', 'creditos'),
            ...(window.escritorio ? [{ label: 'Salir', note: 'Cierra el juego. Todo queda guardado.', ok: () => window.escritorio?.salir() }] : []),
          ],
          foot: '',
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
          text: tale && this.started ? `Cada sitio guarda por su cuenta lo que llevas hecho. El capítulo es solo de ${this.who.def.name}.` : 'Cada región guarda por su cuenta lo que llevas hecho.',
          rows: [
            ...trips.map((t): Row => ({ label: t.def.title, note: t.journey ? status(t.journey) : t.def.intro, ok: () => (!this.started ? this.enter(t.id) : t.id === level ? this.play() : this.onDepart(t.id)) })),
            ...(tale && this.started ? [this.taleRow(tale)] : []),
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
            { label: 'Volver al menú', note: 'Todo queda guardado.', ok: () => this.back() },
            { label: text.prize.move.split(':')[0]!, note: text.prize.move.split(': ')[1], ok: () => this.show('golpes') },
            { label: text.prize.look.split(':')[0]!, note: text.prize.look.split(': ')[1], ok: () => this.show(`maestria:${this.who.def.id}`) },
            { label: region.ending.rest, note: trip && trip.echoes[0] < trip.echoes[1] ? 'Queda algo por encontrar.' : '', ok: () => this.enter(here.id) },
            { label: region.ending.rematch, note: 'El capítulo entero, desde el principio.', ok: () => { this.onAgain(here.id as ChapterId); this.enter(here.id); } },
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

  private tomeRow(t: Tome): Row {
    return { label: t.def.title, tome: t, ok: () => this.onTale(t.id) };
  }
  /** Bloqueado: la frase de abajo, que dice cómo abrirlo, da un respingo. */
  private balk(): void {
    this.phrase.classList.remove('respingo');
    void this.phrase.offsetWidth;
    this.phrase.classList.add('respingo');
  }
  private readonly phrase = el('div', 'frase');
  /** Lo que se dice del capítulo señalado: de qué va, sin contarlo, y en qué punto está. */
  private tell(t: Tome | undefined): void {
    this.phrase.style.setProperty('--suyo', t?.who.accent.light ?? 'inherit');
    if (!t) return this.phrase.replaceChildren(el('span', '', SHELF));
    const name = t.who.def.name.replace(/^La /, 'la ');
    const { journey: j } = t;
    const how = !t.open ? `Bloqueado. Termina ${regionOf(REGION_IDS[0]!).title} con ${name} y se abre.`
      : j?.done ? 'Terminado. Empieza otra vez desde el principio.'
      : j && j.seconds > 1 ? `Sigue donde lo dejaste: ${j.place}.` : '';
    this.phrase.replaceChildren(el('span', '', CHAPTER_TEXT[t.id].hook), ...(how ? [el('b', '', how)] : []));
  }
  /** La cara, el título y cómo va. */
  private dressTome(b: HTMLElement, t: Tome): void {
    b.classList.add('tomo');
    b.classList.toggle('cerrado', !t.open);
    b.style.setProperty('--suyo', t.who.accent.base);
    b.style.setProperty('--claro', t.who.accent.light);
    const face = el('span', 'rostro');
    const { back, front } = shard();
    face.append(back);
    if (this.portraits) {
      const img = el('img');
      img.src = this.portraits[t.who.def.id];
      img.alt = '';
      img.draggable = false;
      face.append(img);
    }
    face.append(front);
    const title = el('span', 'titulo', t.def.title);
    title.append(el('small', '', t.who.def.name));
    const state = el('span', 'estado', !t.open ? 'Bloqueado' : t.won ? 'Completado' : 'Disponible');
    const marks = [t.grade !== null && GRADES[t.grade], t.best !== null && lap(t.best)].filter(Boolean).join(' · ');
    if (marks) state.append(el('small', '', marks));
    b.append(face, title, state);
  }

  private commit(): void {
    saveSettings(this.s);
    this.onChange();
    this.render();
  }

  private render(): void {
    const { title, text, rows, foot } = this.build();
    const spotted = this.spotted;
    this.split = rows.length;
    this.rows = this.page === 'inicio' ? [...rows, ...this.tomes.map((t) => this.tomeRow(t))] : rows;
    // La primera lista puede haber cambiado de largo: el foco sigue en su capítulo.
    if (spotted) this.index = this.rows.findIndex((r) => r.tome?.id === spotted);
    this.nodes = [];
    this.index = Math.min(this.index, Math.max(0, this.rows.length - 1));
    const scroll = this.root.querySelector('.lista')?.scrollTop ?? 0;
    this.root.replaceChildren(el(this.page === 'inicio' ? 'h1' : 'h2', '', title));
    this.root.classList.toggle('portada', !this.started);
    this.root.classList.toggle('doble', this.page === 'inicio');
    if (text) this.root.append(el('p', '', text));
    const list = el('div', 'lista');
    const shelf = el('div', 'lista tomos');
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
      if (r.tome) this.dressTome(b, r.tome);
      else {
        const left = el('span', '', r.label);
        if (r.note) left.append(el('small', 'nota', r.note));
        b.append(left);
      }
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
      (r.tome ? shelf : list).append(b);
    });
    const base = el('div', 'pie', foot);
    if (this.page === 'inicio') {
      for (const [name, hint] of HANDS) {
        const h = el('span', 'mandato');
        h.append(...hintGlyphs(hint, this.input), name);
        base.append(h);
      }
      base.append(el('span', 'version', `Versión ${__VERSION__}`));
      const side = el('section', 'capitulos');
      side.append(el('h2', '', 'Capítulos'), shelf, this.phrase);
      this.root.append(list, side, base);
    } else this.root.append(list, base);
    list.scrollTop = scroll;
    this.focus(this.index, false);
  }

  private focus(i: number, scroll = true): void {
    // También al cruzar con el ratón.
    if (this.page === 'inicio' && (i < this.split) !== (this.index < this.split)) this.left = this.index < this.split ? this.index : this.index - this.split;
    this.index = i;
    this.nodes.forEach((n, k) => n.classList.toggle('activa', k === i));
    if (scroll) this.nodes[i]?.scrollIntoView({ block: 'nearest' });
    this.rows[i]?.see?.();
    if (this.page !== 'inicio') return;
    this.phrase.classList.remove('respingo');
    const tome = this.rows[i]?.tome;
    this.tell(tome);
    this.root.style.setProperty('--fondo', tome ? `color-mix(in srgb, ${tome.who.accent.base} 26%, #0a0b1f)` : '#0a0b1f');
    // Detrás de otra pantalla, la figura es cosa suya.
    if (!this.root.hidden) this.onSpot(this.spotted);
  }
  /** De una lista a la otra, cada una por donde se dejó. */
  private cross(): void {
    const aside = this.index < this.split;
    this.focus(Math.min(aside ? this.split + this.left : this.left, (aside ? this.nodes.length : this.split) - 1));
  }
  private accept(): void {
    const r = this.rows[this.index];
    if (!r) return;
    this.onSound();
    if (r.tome && !r.tome.open) this.balk();
    else if (r.ok) {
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
    // Cada lista da la vuelta por su cuenta.
    const [from, len] = this.page !== 'inicio' ? [0, n] : this.index < this.split ? [0, this.split] : [this.split, n - this.split];
    const step = (d: number): void => this.focus(from + ((this.index - from + d + len) % len));
    if (code === 'ArrowDown' || code === 'KeyS') step(1);
    else if (code === 'ArrowUp' || code === 'KeyW') step(-1);
    else if (this.page === 'inicio' && /^(ArrowLeft|ArrowRight|KeyA|KeyD)$/.test(code)) {
      // Izquierda lleva a las opciones y derecha, a los capítulos.
      if ((this.index < this.split) === (code === 'ArrowRight' || code === 'KeyD')) this.cross();
    }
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
