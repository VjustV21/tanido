import { ticks } from '../core/time';
import { Act, type ActionName } from './actions';

export const BUFFER_MS = 150;

/** A igualdad de antigüedad gana lo defensivo. */
const PRIORITY: readonly ActionName[] = ['dodge', 'parry', 'hook', 'jump', 'launcher', 'heavy', 'light'];

/**
 * Recuerda cada pulsación 150 ms. Al consumir una acción se olvidan las pulsadas antes o a la vez:
 * manda la última intención del jugador. No envejece durante el hitstop.
 */
export class InputBuffer {
  private readonly age = new Map<ActionName, number>();

  press(mask: number): void {
    for (const a of PRIORITY) if (mask & Act[a]) this.age.set(a, 0);
  }

  tick(): void {
    for (const [a, n] of this.age) {
      if (n + 1 > ticks(BUFFER_MS)) this.age.delete(a);
      else this.age.set(a, n + 1);
    }
  }

  /** Devuelve y consume la pulsación más reciente que `allowed` acepte ahora mismo. */
  take(allowed: (a: ActionName) => boolean): ActionName | null {
    let best: ActionName | null = null;
    let bestAge = Infinity;
    for (const a of PRIORITY) {
      const n = this.age.get(a);
      if (n !== undefined && n < bestAge && allowed(a)) {
        best = a;
        bestAge = n;
      }
    }
    if (best) for (const [a, n] of this.age) if (n >= bestAge) this.age.delete(a);
    return best;
  }

  has(a: ActionName): boolean {
    return this.age.has(a);
  }

  clear(): void {
    this.age.clear();
  }
}
