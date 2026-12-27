import { ticks } from '../../core/time';
import type { AttackDef, CancelKind } from './types';

/**
 * ¿Puede `kind` cortar el ataque en el tick `t`? La esquiva siempre puede: es una promesa del
 * diseño, no un dato ajustable, y por eso no aparece en `AttackDef.cancel`.
 */
export function canCancel(def: AttackDef, t: number, kind: CancelKind, connected: boolean): boolean {
  if (kind === 'dodge') return true;
  const base = def.cancel[kind];
  const early = connected ? def.cancel.onHit?.[kind] : undefined;
  return t >= ticks(early === undefined ? base : Math.min(base, early));
}

export type AttackButton = 'light' | 'heavy' | 'launcher';

export interface ChainContext {
  airborne: boolean;
  /** Ataque en curso o recién terminado (memoria de combo). */
  current: AttackDef | null;
  counterReady: boolean;
  fromDodge: boolean;
  airLauncherUsed: boolean;
}

/** Decide qué ataque sale al pulsar un botón. `null` = el botón no hace nada en este contexto. */
export function nextAttackId(button: AttackButton, c: ChainContext): string | null {
  if (c.counterReady && button !== 'launcher' && !c.airborne) return 'contra';
  if (c.airborne) {
    if (button === 'launcher') return c.airLauncherUsed ? null : 'relift';
    if (button === 'heavy') return 'plunge';
    return (c.current?.aerial && c.current.next.light) || 'a1';
  }
  if (button === 'launcher') return 'launcher';
  if (c.fromDodge && button === 'light') return 'estela';
  if (c.current && !c.current.aerial) {
    const chained = c.current.next[button];
    if (chained) return chained;
  }
  return button === 'light' ? 'l1' : 'h1';
}
