import { damp } from '../core/math';
import type { EndlessRun } from '../sim/endless/run';
import { el } from './dom';

export const stopwatch = (ticks: number): string => {
  const s = ticks / 60;
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
};

/** Lo que «Sin Campana» añade a la interfaz: oleada, lo que queda, el nombre de lo que llega y el jefe. */
export class EndlessHud {
  readonly root = el('div', 'region sin');
  private readonly wave = el('div', 'cuenta');
  private readonly number = el('b');
  private readonly rest = el('span');
  private readonly score = el('i');
  private readonly card = el('div', 'tarjeta');
  private readonly boss = el('div', 'jefe');
  private readonly name = el('b');
  private readonly life = el('i', 'llena');
  private readonly ghost = el('i', 'resto');
  private readonly guard = el('i');
  private ghostK = 1;
  private cardLeft = 0;

  constructor() {
    const bar = el('div', 'pista');
    const guard = el('div', 'guardia');
    bar.append(this.ghost, this.life);
    guard.append(this.guard);
    this.boss.append(this.name, bar, guard);
    this.wave.append(this.number, this.score, this.rest);
    this.root.append(this.wave, this.card, this.boss);
  }

  announce(title: string, text: string, seconds: number): void {
    this.card.replaceChildren(el('b', '', title), el('span', '', text));
    this.cardLeft = seconds;
  }
  clear(): void {
    this.cardLeft = 0;
    this.ghostK = 1;
  }

  update(run: EndlessRun, dt: number): void {
    const trial = run.state.mode === 'jefes';
    write(this.number, trial ? stopwatch(run.state.time) : run.state.wave ? `Oleada ${run.state.wave}` : 'Sin Campana');
    const { total, multiplier } = run.tally;
    write(this.score, `${total.toLocaleString('es-ES')}${multiplier > 1 ? ` ×${String(multiplier).replace('.', ',')}` : ''}`);
    write(this.rest, run.phase === 'pelea' && !trial ? `Quedan ${run.left}` : '');
    this.wave.style.opacity = '1';
    this.cardLeft -= dt;
    this.card.style.opacity = this.cardLeft > 0 ? '1' : '0';
    const e = run.boss;
    this.boss.style.opacity = e ? '1' : '0';
    if (!e) {
      this.ghostK = 1;
      return;
    }
    write(this.name, e.def.name);
    const k = Math.max(0, e.hp / e.def.hp);
    this.ghostK = k > this.ghostK ? k : damp(this.ghostK, k, 3, dt);
    this.life.style.transform = `scaleX(${k.toFixed(4)})`;
    this.ghost.style.transform = `scaleX(${this.ghostK.toFixed(4)})`;
    this.guard.style.transform = `scaleX(${(e.guard / Math.max(1, e.def.guard)).toFixed(4)})`;
    this.boss.classList.toggle('abierto', e.state === 'aturdido');
  }
}
const write = (n: HTMLElement, text: string): void => {
  if (n.textContent !== text) n.textContent = text;
};
