/** Quién manda cuando no cabe todo. La música va por su cuenta, por debajo. */
export const PRIORITY = { aviso: 3, golpe: 2, resto: 1 } as const;
/** Sonidos a la vez, como mucho. */
export const MAX_VOICES = 36;

export interface Sounding {
  priority: number;
  /** Segundos del reloj de audio. */
  start: number;
  end: number;
  /** Se apaga en `fade` segundos. */
  stop(fade: number): void;
}

/** Voces contadas: si no cabe una más, calla la que menos importe; entre iguales, la más antigua. */
export class VoicePool {
  private live: Sounding[] = [];

  constructor(private readonly max = MAX_VOICES) {}

  size(now: number): number {
    return (this.live = this.live.filter((v) => v.end > now)).length;
  }
  /** Hace sitio. `false`: todo lo que suena importa más. */
  room(priority: number, now: number): boolean {
    if (this.size(now) < this.max) return true;
    const least = this.live.reduce((a, b) => (b.priority < a.priority || (b.priority === a.priority && b.start < a.start) ? b : a));
    if (least.priority > priority) return false;
    least.stop(0.02);
    this.live.splice(this.live.indexOf(least), 1);
    return true;
  }
  add(v: Sounding): void {
    this.live.push(v);
  }
  /** Calla lo que cumpla la condición. */
  stop(fade: number, which: (v: Sounding) => boolean = () => true): void {
    this.live = this.live.filter((v) => !which(v) || (v.stop(fade), false));
  }
}
