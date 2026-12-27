import { ticks } from '../../core/time';
import type { DifficultyDef } from '../combat/damage';

/** Desde fuera de plano solo se ataca si nadie ha tenido turno en este tiempo: parar la cámara no protege. */
const UNSEEN_GAP = ticks(3500);

/**
 * Reparte turnos de ataque: como mucho `maxAttackers` a la vez y nunca dos arranques pegados.
 * Además agenda los impactos: dos golpes de enemigos distintos siempre dejan hueco para responder
 * a ambos. Quien no tiene turno rodea y presiona.
 */
export class AttackDirector {
  private readonly holders = new Set<number>();
  /** Momento de cada impacto previsto, por enemigo. */
  private readonly landings = new Map<number, number[]>();
  private gap = 0;
  private unseenGap = 0;
  /** Reloj en tiempo enemigo: con la esquiva perfecta los impactos también se retrasan. */
  private clock = 0;

  constructor(public rules: DifficultyDef) {}

  get active(): number {
    return this.holders.size;
  }

  has(id: number): boolean {
    return this.holders.has(id);
  }

  /** `seen`: si la cámara ve al enemigo. Desde fuera de plano se ataca poco y nunca en compañía. */
  request(id: number, seen = true): boolean {
    if (this.holders.has(id)) return true;
    if (this.gap > 0 || this.holders.size >= this.rules.maxAttackers) return false;
    if (!seen && (this.unseenGap > 0 || this.holders.size > 0)) return false;
    this.unseenGap = UNSEEN_GAP;
    this.holders.add(id);
    this.gap = ticks(this.rules.attackGap);
    return true;
  }

  /** Reserva los impactos de un ataque que empieza ahora. `false` = caería encima de otro: espera. */
  reserve(id: number, strikes: readonly { from: number }[]): boolean {
    const min = ticks(this.rules.landingGap);
    const mine = strikes.map((s) => this.clock + ticks(s.from));
    for (const [other, list] of this.landings) {
      if (other !== id && list.some((a) => a >= this.clock - min && mine.some((b) => Math.abs(a - b) < min))) return false;
    }
    this.landings.set(id, mine);
    return true;
  }

  /** Libera turno e impactos pendientes; los ya dados siguen contando para espaciar el siguiente. */
  release(id: number): void {
    this.holders.delete(id);
    const past = this.landings.get(id)?.filter((t) => t <= this.clock);
    if (past?.length) this.landings.set(id, past);
    else this.landings.delete(id);
  }

  tick(scale = 1): void {
    this.clock += scale;
    if (this.gap > 0) this.gap--;
    if (this.unseenGap > 0) this.unseenGap--;
    for (const [id, list] of this.landings) if (!this.holders.has(id) && list.every((t) => t < this.clock - 60)) this.landings.delete(id);
  }

  reset(): void {
    this.holders.clear();
    this.landings.clear();
    this.gap = this.unseenGap = 0;
  }
}
