import { saveSettings, defaults, type Quality, type Settings } from '../core/settings';
import { CONTROL_NAMES, keyName, padName, rebind, type Control } from '../input/bindings';
import type { InputManager, MenuInput } from '../input/input';
import { DIFFICULTY, type Difficulty } from '../sim/combat/damage';
import { el } from './dom';
import type { Character } from '../characters';
import { moveList } from './moves';

interface Row {
  label: string;
  note?: string;
  value?: () => string;
  /** 0..1 para dibujar barra. */
  bar?: () => number;
  ok?: () => void;
  shift?: (dir: 1 | -1) => void;
  waiting?: () => boolean;
}
type Page = 'inicio' | 'pausa' | 'opciones' | 'controles' | 'golpes';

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
  onRestart: () => void = () => {};
  onChange: () => void = () => {};
  onSound: () => void = () => {};
  onEquipment: () => void = () => {};
  onCharacters: () => void = () => {};
  onLeave: () => void = () => {};
  private who: Character;
  /** Quién juega: cambian el texto de la portada y la lista de golpes. */
  set character(c: Character) {
    this.who = c;
    this.root.style.setProperty('--acento', c.accent.base);
    if (this.open && this.page === 'inicio') this.render();
  }
  /** Hay partida guardada: el Equipo se puede abrir desde el principio. */
  get saved(): boolean {
    return this.hasSave;
  }
  set saved(on: boolean) {
    this.hasSave = on;
    // La portada ya puede estar dibujada: le falta la fila.
    if (this.open && this.page === 'inicio') this.render();
  }
  private hasSave = false;

  constructor(parent: HTMLElement, private readonly s: Settings, private readonly input: InputManager, who: Character) {
    this.who = who;
    parent.append(this.root);
    this.show('inicio');
  }

  /** Página a la que se vuelve desde cualquier otra. */
  get home(): Page {
    return this.started ? 'pausa' : 'inicio';
  }

  /** `focus`: nombre de la fila donde dejar el foco. */
  show(page: Page, focus?: string): void {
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
    else if (this.page !== 'inicio') this.show(this.home);
  }
  private started = false;
  private play(): void {
    this.started = true;
    this.hide();
    this.onPlay();
  }

  private slider(label: string, key: 'mouse' | 'pad' | 'shake' | 'rumble' | 'flash' | 'fx' | 'music', max: number, note?: string): Row {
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
    const away = (label: string, f: () => void, value?: () => string): Row => ({ label, value, ok: () => { this.root.hidden = true; f(); } });
    const equipment = away('Equipo', () => this.onEquipment());
    switch (this.page) {
      case 'inicio':
        return {
          title: 'TAÑIDO',
          text: this.who.text.intro,
          rows: [{ label: this.saved ? 'Continuar' : 'Entrar en la sala de pruebas', ok: () => this.play() }, away('Personajes', () => this.onCharacters(), () => this.who.def.name), ...(this.saved ? [equipment] : []), go('Controles', 'controles'), go('Lista de golpes', 'golpes'), go('Opciones', 'opciones')],
          foot: nav,
        };
      case 'pausa':
        return {
          title: 'En suspenso',
          rows: [
            { label: 'Continuar', ok: () => this.play() },
            equipment,
            go('Lista de golpes', 'golpes'), go('Controles', 'controles'), go('Opciones', 'opciones'),
            { label: 'Reiniciar la sala', ok: () => { this.onRestart(); this.play(); } },
            { label: 'Salir al inicio', note: 'Para cambiar de personaje. La sala empezará de nuevo.', ok: () => { this.started = false; this.onLeave(); this.show('inicio'); } },
          ],
          foot: nav,
        };
      case 'opciones':
        return {
          title: 'Opciones',
          rows: [
            { label: 'Dificultad', note: DIFFICULTY[s.difficulty].hint, value: () => DIFFICULTY[s.difficulty].name, shift: (d) => (s.difficulty = cycle(Object.keys(DIFFICULTY) as Difficulty[], s.difficulty, d)) },
            this.slider('Sacudida de cámara', 'shake', 1, 'A 0 % la cámara no tiembla.'),
            this.slider('Vibración del mando', 'rumble', 1),
            this.slider('Intensidad de destellos', 'flash', 1, 'Baja luces de impacto y velos de pantalla.'),
            this.slider('Volumen de efectos', 'fx', 1),
            this.slider('Volumen de música', 'music', 1),
            this.slider('Sensibilidad del ratón', 'mouse', 3),
            this.slider('Sensibilidad del stick', 'pad', 3),
            { label: 'Invertir eje vertical', value: () => (s.invertY ? 'Sí' : 'No'), shift: () => (s.invertY = !s.invertY) },
            { label: 'Campo de visión', value: () => `${s.fov}°`, bar: () => (s.fov - 50) / 40, shift: (d) => (s.fov = Math.min(90, Math.max(50, s.fov + d * 2))) },
            { label: 'Calidad', note: 'Alta: resplandor y suavizado. Media: resplandor. Baja: sin efectos de imagen.', value: () => ({ alta: 'Alta', media: 'Media', baja: 'Baja' })[s.quality], shift: (d) => (s.quality = cycle<Quality>(['baja', 'media', 'alta'], s.quality, d)) },
            { label: 'Resolución adaptativa', note: 'Reduce la resolución si el equipo no llega a 60 fps.', value: () => (s.adaptive ? 'Sí' : 'No'), shift: () => (s.adaptive = !s.adaptive) },
            { label: 'Ayuda de controles en pantalla', value: () => (s.hints ? 'Sí' : 'No'), shift: () => (s.hints = !s.hints) },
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
    this.root.append(list, el('div', 'pie', foot));
    list.scrollTop = scroll;
    this.focus(this.index, false);
  }

  private focus(i: number, scroll = true): void {
    this.index = i;
    this.nodes.forEach((n, k) => n.classList.toggle('activa', k === i));
    if (scroll) this.nodes[i]?.scrollIntoView({ block: 'nearest' });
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
    if (this.page === 'golpes' && /^(ArrowDown|ArrowUp|KeyS|KeyW)$/.test(code)) {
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
    else if (m.start) this.play();
  }
}
