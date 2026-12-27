import { ticks } from '../core/time';
import type { Squad } from './enemies/defs';
import type { Simulation } from './sim';

/** Cada oleada presenta algo nuevo; la última lo junta todo: veinte a la vez. */
export const WAVES: readonly Squad[] = [
  { pabilo: 5 },
  { pabilo: 4, goteron: 2 },
  { pabilo: 4, celador: 2 },
  { pabilo: 4, polilla: 4 },
  { pabilo: 6, celador: 2, goteron: 2, polilla: 2 },
  { sacristan: 1, pabilo: 11, celador: 2, goteron: 3, polilla: 3 },
];
const PAUSE = ticks(1500);

/** Encadena oleadas. Morir no las reinicia: los enemigos siguen donde estaban. */
export class WaveRunner {
  /** Oleada en curso, desde 0; -1 = parado. */
  index = -1;
  private wait = 0;
  private time = 0;
  private hurt = 0;

  constructor(private readonly sim: Simulation) {}

  get active(): boolean {
    return this.index >= 0;
  }
  get total(): number {
    return WAVES.length;
  }

  start(): void {
    if (this.active) return;
    this.time = this.hurt = 0;
    this.sim.style.resetPeak();
    this.launch(0);
  }
  stop(): void {
    this.index = -1;
  }
  noteHurt(): void {
    this.hurt++;
  }

  tick(): void {
    if (!this.active) return;
    this.time++;
    if (this.wait > 0) {
      if (--this.wait === 0) this.launch(this.index + 1);
      return;
    }
    if (this.sim.hostiles > 0) return;
    if (this.index + 1 < WAVES.length) {
      this.wait = PAUSE;
      return;
    }
    this.sim.emit({ type: 'wavesClear', seconds: this.time / 60, peak: this.sim.style.peak, hits: this.hurt });
    this.index = -1;
  }

  private launch(i: number): void {
    this.index = i;
    this.sim.summon(WAVES[i]!);
    this.sim.emit({ type: 'wave', index: i, total: WAVES.length });
  }
}
