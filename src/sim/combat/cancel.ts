import { ticks } from '../../core/time';
import { CHARACTERS, MAIN } from '../characters';
import { WEAPONS } from './arsenal';
import type { AttackDef, CancelKind, WeaponId } from './types';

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
  weapon?: WeaponId;
  /** Ataque en curso o recién terminado (memoria de combo). Puede ser de la otra arma. */
  current: AttackDef | null;
  counterReady: boolean;
  fromDodge: boolean;
  airLauncherUsed: boolean;
  /** Ha dejado pasar la pausa del ataque en curso (`AttackDef.pause`). */
  late?: boolean;
  /** Metros hasta el Mudo más cercano que haya delante. */
  gap?: number;
}

/**
 * Decide qué ataque sale al pulsar un botón. `null` = el botón no hace nada en este contexto.
 * Si el arma ha cambiado a mitad de combo, la nueva continúa desde el mismo paso de la cadena.
 */
export function nextAttackId(button: AttackButton, c: ChainContext): string | null {
  const w = WEAPONS[c.weapon ?? CHARACTERS[MAIN].weapons[0]];
  const r = w.roots;
  const cur = c.current;
  const same = cur?.weapon === w.id;
  if (c.counterReady && button !== 'launcher' && !c.airborne) return r.counter;
  if (cur && !same && button === 'light' && w.relay) return c.airborne ? w.relay.air : w.relay.ground;
  if (c.airborne) {
    if (button === 'launcher') return c.airLauncherUsed ? null : r.airLauncher;
    if (button === 'heavy') return r.airHeavy;
    if (!cur?.aerial) return r.airLight;
    return (same ? cur.next.light : w.air[cur.step]) ?? r.airLight;
  }
  if (button === 'launcher') return r.launcher;
  if (c.fromDodge && button === 'light') return r.dodgeLight;
  if (cur?.pause && same && c.late && button === 'light') return cur.pause.into;
  if (cur && !cur.aerial) {
    const chained = same ? cur.next[button] : (button === 'light' ? w.ground : w.finish)[cur.step];
    if (chained) return chained;
  }
  if (button === 'light') return w.close && (c.gap ?? Infinity) < w.close.range ? w.close.id : r.light;
  return r.heavy;
}
