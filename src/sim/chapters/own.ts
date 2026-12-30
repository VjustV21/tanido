import type { HitModifiers } from '../combat/damage';
import type { HitWindow } from '../combat/types';
import type { Enemy } from '../enemies/enemy';
import type { Spot } from '../level/types';

/** Lo que un capítulo añade a la región: su mecánica. La región no sabe cuál es; solo le pregunta. */
export interface Own {
  tick(): void;
  /** Esta pieza ha dejado su sitio de partida por algo suyo. */
  moved?(id: string): boolean;
  /** Le han dado a una diana. */
  struck?(e: Enemy, hit: HitWindow, mod: HitModifiers): void;
  /** Pide la definitiva. `true`: aquí hace otra cosa. */
  burst?(): boolean;
  /** Otro sitio donde volver, si toca. */
  respawn?(died: boolean): Spot | null;
}
