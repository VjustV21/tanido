import { clamp } from '../core/math';

/** Cifras de la lista de caras. Segundos y caras. */
export const ROSTER = {
  /** Las que se ven a la vez. */
  rows: 4,
  /** Lo que tarda en encajar. */
  time: 0.2,
  /** Muelle: llega frenando y se pasa un 4 % antes de quedarse. */
  freq: 22.4,
  damp: 23.3,
  /** Ni pulsando sin parar corre más: así el rebote sigue siendo leve. */
  fastest: 30,
  /** Al mantener: espera, y luego una cada tanto. */
  wait: 0.35,
  every: 0.12,
} as const;

/** Un muelle hacia cero. Exacto con cualquier `dt`. */
class Spring {
  gap = 0;
  private speed = 0;

  stop(): void {
    this.gap = this.speed = 0;
  }
  update(dt: number): void {
    const { freq: w, damp: a, fastest } = ROSTER;
    const { gap: x, speed: v } = this;
    const [c, s, e] = [Math.cos(w * dt), Math.sin(w * dt), Math.exp(-a * dt)];
    this.gap = e * (x * c + ((v + a * x) / w) * s);
    this.speed = clamp(e * (v * c - ((a * v + (a * a + w * w) * x) / w) * s), -fastest, fastest);
  }
}

/**
 * Lista con principio y fin, y una ventana de unas pocas filas. El marcador va de una en una; al salirse de la
 * ventana, es la lista la que corre un puesto. No sabe nada de caras ni de pantallas.
 */
export class Roster {
  /** Señalada, y la primera a la vista. */
  index = 0;
  top = 0;
  moving = false;
  /** Lo que les falta para llegar al marcador y a la lista, en filas. */
  private readonly mark = new Spring();
  private readonly roll = new Spring();
  private clock = 0;

  constructor(readonly size: number, readonly rows: number = ROSTER.rows) {}

  /** Hay más por encima o por debajo de la ventana. */
  get above(): boolean {
    return this.top > 0;
  }
  get below(): boolean {
    return this.top + this.rows < this.size;
  }
  /** Se planta en una sin moverse, con la lista lo más arriba que se pueda. */
  set(i: number): void {
    this.index = i;
    this.top = Math.max(0, i - this.rows + 1);
    this.rest();
  }
  /** Acaba el movimiento ya. */
  rest(): void {
    this.mark.stop();
    this.roll.stop();
    this.moving = false;
  }
  /** Se puede pedir en cualquier momento: sigue desde donde esté. Devuelve cuántas ha avanzado: en los extremos, ninguna. */
  step(d: number): number {
    const to = clamp(this.index + d, 0, this.size - 1);
    const n = to - this.index;
    if (!n) return 0;
    const top = clamp(this.top, to - this.rows + 1, to);
    this.mark.gap -= n;
    this.roll.gap -= top - this.top;
    this.index = to;
    this.top = top;
    this.clock = 0;
    this.moving = true;
    return n;
  }
  /** Avanza y dice si acaba de encajar. */
  update(dt: number): boolean {
    if (!this.moving) return false;
    this.mark.update(dt);
    this.roll.update(dt);
    this.clock += dt;
    if (this.clock < ROSTER.time - 1e-6 || Math.max(Math.abs(this.mark.gap), Math.abs(this.roll.gap)) > 0.02) return false;
    this.rest();
    return true;
  }
  /** En qué fila de la ventana está una: 0, la de arriba. */
  row(i: number): number {
    return i - this.top - this.roll.gap;
  }
  /** A cuántas está del marcador: negativo por encima. */
  away(i: number): number {
    return i - this.index - this.mark.gap;
  }
}

/** Una dirección mantenida: espera y repite. Devuelve cuántas veces toca en este cuadro. */
export class Repeater {
  private dir = 0;
  private left = 0;

  /** Vuelve a esperar desde el principio. */
  reset(): void {
    this.dir = 0;
  }
  update(dir: number, dt: number): number {
    if (dir !== this.dir) {
      this.dir = dir;
      this.left = ROSTER.wait;
      return 0;
    }
    if (!dir) return 0;
    let n = 0;
    for (this.left -= dt; this.left <= 1e-6; this.left += ROSTER.every) n++;
    return n;
  }
}
