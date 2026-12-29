import { ticks } from '../../core/time';

/** Ventanas defensivas, en ms, iguales para todos. Lo que dura y recorre cada esquiva está en `characters.ts`. */
export const DODGE_INVULN_MS = 200;
export const PERFECT_MS = 150;
export const SLOW_MS = 1000;
export const SLOW_SCALE = 0.18;
export const PARRY_MS = 150;
export const PARRY_RECOVERY_MS = 220;
export const COUNTER_MS = 700;

export interface DefenseState {
  /** Ticks desde que empezó la esquiva, o null si no está esquivando. */
  dodgeT: number | null;
  /** Ticks desde que empezó la parada, o null. */
  parryT: number | null;
  /** Invulnerabilidad residual (tras recibir un golpe, contraataque, reaparición). */
  invuln: number;
}

export type Incoming = 'golpe' | 'parada' | 'perfecta' | 'evitado';

export const dodgeInvulnerable = (t: number): boolean => t < ticks(DODGE_INVULN_MS);
export const parryActive = (t: number, keen = 1): boolean => t < ticks(PARRY_MS * keen);

/** Qué ocurre cuando un ataque enemigo alcanza a la Tañedora en este tick. `keen`: parte que queda de las ventanas. */
export function resolveIncoming(d: DefenseState, parryable: boolean, keen = 1): Incoming {
  if (d.parryT !== null && parryActive(d.parryT, keen) && parryable) return 'parada';
  if (d.dodgeT !== null && dodgeInvulnerable(d.dodgeT)) {
    return d.dodgeT < ticks(PERFECT_MS * keen) ? 'perfecta' : 'evitado';
  }
  return d.invuln > 0 ? 'evitado' : 'golpe';
}
