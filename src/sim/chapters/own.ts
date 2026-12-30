import type { HitModifiers } from '../combat/damage';
import type { HitWindow } from '../combat/types';
import type { Enemy } from '../enemies/enemy';
import type { Vec3 } from '../../core/math';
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
  /** Cómo se llama ese botón mientras tanto. */
  readonly button?: string;
  /** El mundo está parado: ni enemigos ni proyectiles ni corrientes. */
  readonly halted?: boolean;
  /** A este el tiempo no le corre. */
  frozen?(e: Enemy): boolean;
  /** Con el mundo parado, ticks que aún avanza lo que se acaba de tirar. */
  readonly hang?: number;
  /** Lo que queda de un golpe al llegarle a `e`; `null` si no llega. */
  temper?(e: Enemy, hit: HitWindow, yaw: number, mod: HitModifiers): HitWindow | null;
  /** Suelo que no va a seguir ahí: no sirve para volver tras una caída. */
  fleeting?(at: Vec3): boolean;
  /** Otro sitio donde volver, si toca. */
  respawn?(died: boolean): Spot | null;
}
