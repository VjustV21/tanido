import type { Character } from '../characters';
import type { MenuInput } from '../input/input';
import type { Receipt } from '../extras/ledger';
import { DIFFICULTY } from '../sim/combat/damage';
import { RANKS } from '../sim/combat/resonance';
import { LEVELS } from '../sim/level';
import { GRADES, LINES, totalOf, type Line, type Sheet } from '../sim/score';
import { el } from './dom';
import { stopwatch } from './endlessHud';

export interface Choice {
  label: string;
  ok: () => void;
}
export interface Telling {
  title: string;
  receipt: Receipt;
  /** Total del mundo, para la segunda columna. */
  overall?: Sheet;
  /** Lo que queda por encontrar. */
  missing?: readonly string[];
  /** Líneas de más, al pie: lo ganado. */
  gains?: readonly string[];
  /** Lo que dice quien ha jugado. */
  words?: string;
  choices: readonly Choice[];
}

const NAMES: Record<Line, string> = {
  enemigos: 'Enemigos', estilo: 'Estilo', paradas: 'Paradas', perfectas: 'Esquivas perfectas', limpias: 'Oleadas limpias', secretos: 'Secretos', jefes: 'Jefes',
};
/** Segundos: entre línea y línea como mucho, para todas las líneas, lo que sube cada número y el total. */
const PACE = { step: 0.26, lines: 1.7, rise: 0.4, stats: 0.25, total: 0.85, after: 0.25 } as const;
const format = (n: number): string => Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' } as Intl.NumberFormatOptions);

/** Un número que sube desde cero. */
interface Riser {
  node: HTMLElement;
  to: number;
  at: number;
  over: number;
}

/** Lo que ha dado de sí una sesión: líneas que entran una a una, total y nota. La figura la pone `Foyer`, detrás. */
export class Summary {
  private readonly root = el('section', 'pantalla resumen');
  private readonly buttons = el('div', 'salidas');
  private rows: { node: HTMLElement; at: number; sound: number }[] = [];
  private risers: Riser[] = [];
  private choices: readonly Choice[] = [];
  private index = 0;
  private clock = 0;
  private length = 0;
  open = false;
  /** Una campana por línea, cada una más aguda; `null`, el total. */
  onBell: (step: number | null) => void = () => {};
  onSound: () => void = () => {};

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    parent.append(this.root);
    this.root.addEventListener('click', () => this.busy && this.finish());
  }
  /** Las líneas aún están entrando. */
  get busy(): boolean {
    return this.open && this.clock < this.length;
  }

  show(t: Telling, who: Character): void {
    const { session, total, grade, record } = t.receipt;
    const { sheet } = session;
    this.open = true;
    this.clock = 0;
    this.index = 0;
    this.rows = [];
    this.risers = [];
    this.root.hidden = false;
    this.root.classList.toggle('lleno', t.overall !== undefined);
    this.root.style.setProperty('--acento', who.accent.base);
    this.root.style.setProperty('--claro', who.accent.light);

    const world = session.mode === 'mundo';
    const lines = LINES.filter((k) => (world ? k !== 'limpias' : k !== 'secretos') && (session.mode !== 'jefes' || k !== 'limpias'));
    const step = Math.min(PACE.step, PACE.lines / lines.length);
    const page = el('div', 'hoja');
    const place = [who.def.name, LEVELS[session.where].name, DIFFICULTY[session.difficulty].name];
    if (session.mode === 'oleadas') place.splice(1, 1, session.wave === 1 ? '1 oleada vencida' : `${session.wave} oleadas vencidas`);
    else if (session.mode === 'jefes') place.splice(1, 1, 'Contrarreloj');
    page.append(el('h2', '', t.title), el('p', 'lugar', place.join(' · ')));

    const table = el('div', t.overall ? 'puntuacion doble' : 'puntuacion');
    if (t.overall) {
      const head = el('div', 'renglon cabeza');
      head.append(el('span'), el('span'), el('b', '', 'Esta sesión'), el('b', '', 'Total'));
      table.append(head);
    }
    lines.forEach((k, i) => {
      const at = 0.15 + i * step;
      const row = el('div', 'renglon');
      const n = sheet.count[k];
      row.append(el('span', '', NAMES[k]), el('i', '', n ? `×${format(n)}` : ''), this.riser(sheet.points[k], at));
      if (t.overall) row.append(this.riser(t.overall.points[k], at));
      table.append(row);
      this.rows.push({ node: row, at, sound: sheet.points[k] > 0 ? i : -1 });
    });
    page.append(table);

    let at = 0.15 + lines.length * step + 0.1;
    const facts = el('div', 'datos');
    const { stats } = sheet;
    const all = t.overall?.stats;
    const fact = (name: string, value: string, sum?: string): void => {
      const cell = el('div');
      cell.append(el('span', '', name), el('b', '', value));
      if (sum !== undefined) cell.append(el('i', '', sum));
      facts.append(cell);
    };
    const clock = (n: number): string => (session.mode === 'jefes' ? stopwatch(n) : stopwatch(n).split('.')[0]!);
    fact('Tiempo', clock(stats.time), all && clock(all.time));
    fact('Combo más largo', String(stats.combo), all && String(all.combo));
    fact('Resonancia', RANKS[stats.rank] ?? RANKS[0], all && RANKS[all.rank]);
    fact('Daño recibido', format(stats.hurt), all && format(all.hurt));
    if (world) fact('Muertes', String(stats.deaths), all && String(all.deaths));
    page.append(facts);
    this.rows.push({ node: facts, at, sound: -1 });

    at += PACE.stats;
    const sum = el('div', 'suma');
    const big = el('div', 'cifra');
    big.append(el('span', '', 'Total'), this.riser(total, at, PACE.total));
    if (t.overall) big.append(el('i', '', `${format(totalOf(t.overall))} en este mundo`));
    const mark = el('div', `sello n${grade}`);
    mark.append(el('span', '', 'Campana'), el('b', '', GRADES[grade]!));
    sum.append(big, mark);
    page.append(sum);
    this.rows.push({ node: sum, at, sound: -1 });
    at += PACE.total;
    this.rows.push({ node: mark, at, sound: -2 });

    const notes = el('div', 'avisos');
    if (record) notes.append(el('p', 'record', 'Nuevo récord'));
    for (const g of t.gains ?? []) notes.append(el('p', '', g));
    for (const m of t.missing ?? []) notes.append(el('p', 'falta', m));
    if (t.words) notes.append(el('p', 'dicho', `«${t.words}»`));
    if (notes.childElementCount) {
      page.append(notes);
      this.rows.push({ node: notes, at: at + 0.1, sound: -1 });
    }
    this.length = at + PACE.after;

    this.choices = t.choices;
    this.buttons.replaceChildren(...t.choices.map((c, i) => {
      const b = el('button', 'salida', c.label);
      b.type = 'button';
      b.addEventListener('mousemove', (e) => (e.movementX || e.movementY) && this.focus(i));
      b.addEventListener('click', (e) => {
        if (this.busy) return;
        e.stopPropagation();
        this.focus(i, true);
        this.accept();
      });
      return b;
    }));
    page.append(this.buttons);
    this.root.replaceChildren(page);
    for (const r of this.rows) r.node.classList.add('espera');
    this.buttons.classList.add('espera');
    this.focus(0, true);
    this.paint();
  }
  hide(): void {
    this.open = false;
    this.root.hidden = true;
  }

  private riser(to: number, at: number, over: number = PACE.rise): HTMLElement {
    const node = el('b', 'numero', '0');
    this.risers.push({ node, to, at, over });
    return node;
  }
  private paint(): void {
    for (const r of this.risers) {
      const k = Math.min(1, Math.max(0, (this.clock - r.at) / r.over));
      const text = format(r.to * (1 - (1 - k) ** 3));
      if (r.node.textContent !== text) r.node.textContent = text;
    }
  }
  /** `quiet`: todo a la vez, con una sola campana. */
  private reveal(quiet = false): void {
    this.rows = this.rows.filter((r) => {
      if (r.at > this.clock) return true;
      r.node.classList.remove('espera');
      if (!quiet && r.sound >= 0) this.onBell(r.sound);
      if (r.sound === -2) this.onBell(null);
      return false;
    });
    if (!this.busy) this.buttons.classList.remove('espera');
  }
  private finish(): void {
    this.clock = this.length;
    this.reveal(true);
    this.paint();
  }

  update(dt: number): void {
    if (!this.open || !this.busy) return;
    this.clock += dt;
    this.reveal();
    this.paint();
  }

  private focus(i: number, quiet = false): void {
    if (i !== this.index && !quiet) this.onSound();
    this.index = i;
    [...this.buttons.children].forEach((b, k) => b.classList.toggle('activa', k === i));
  }
  /** Mientras entra, lo completa; después, continúa. */
  private accept(): void {
    if (this.busy) return this.finish();
    this.onSound();
    this.hide();
    this.choices[this.index]!.ok();
  }
  key(code: string): void {
    const n = this.choices.length;
    if (code === 'Enter' || code === 'Space') this.accept();
    else if (code === 'Escape') {
      if (this.busy) this.finish();
      else {
        // Salir es siempre la última.
        this.index = n - 1;
        this.accept();
      }
    } else if (!this.busy && /^(ArrowRight|ArrowDown|KeyD|KeyS)$/.test(code)) this.focus((this.index + 1) % n);
    else if (!this.busy && /^(ArrowLeft|ArrowUp|KeyA|KeyW)$/.test(code)) this.focus((this.index + n - 1) % n);
  }
  pad(m: MenuInput): void {
    if (m.ok || m.start) this.key('Enter');
    else if (m.back) this.key('Escape');
    else if (m.right || m.down) this.key('ArrowRight');
    else if (m.left || m.up) this.key('ArrowLeft');
  }
}
