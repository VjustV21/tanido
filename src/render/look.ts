import type { Color, Object3D } from 'three';
import type { WeaponId } from '../sim/combat/types';
import type { SimEvent } from '../sim/events';
import type { Player } from '../sim/player/player';
import type { BodyRig, Rest } from './bodyRig';
import type { Effects } from './fx/effects';
import type { PerformerFrame } from './performer';

/** Colores de la luz que levanta un personaje al pelear. Los de los enemigos no cambian. */
export interface Tones {
  main: Color;
  hot: Color;
  gold: Color;
  /** Fuerza de la luz que cada golpe echa sobre lo que hay alrededor. */
  flare: number;
  /** Parte de la sacudida general que llega a la cámara, si el personaje trae la suya. Por defecto, toda. */
  shake?: number;
  /** Golpes ligeros, donde manda ver el arma y a quién pega: destello y chispas. */
  snap: Color;
  spark: Color;
  /** Según el rango de Resonancia, del 0 al 5. */
  rank: readonly Color[];
}

/** Tela o pelo que cuelga de la nuca. */
export interface Cloth {
  from: Color;
  to: Color;
  /** Separación lateral en la nuca y desfase del viento. */
  side: number;
  phase: number;
  /** Ancho en la raíz y cuánto se abre, en metros. */
  width: number;
  flare: number;
  length: number;
  glow: number;
  /** Lo que conserva de su impulso en cada paso: la tela corta necesita menos para no enredarse. */
  drag?: number;
  /** Cuelga del nudo del pelo en vez de la nuca, y lo sigue cuando mueve la cabeza. */
  knot?: boolean;
}

/** Efectos que solo tiene un personaje. */
export interface Flair {
  onEvent(e: SimEvent, p: Player): void;
  update(p: Player, f: PerformerFrame): void;
}

/** Lo que hace en los menús cuando nadie le pide nada. */
export interface Lounge {
  /** `free`: a la vista y sin nada entre manos. */
  update(p: Player, dt: number, free: boolean): void;
}

/** Cómo se ve y se mueve un personaje. Lo leen `Performer`, Equipo y el selector. */
export interface Look {
  rig(scene: Object3D): BodyRig;
  tones: Tones;
  trail: { rank: readonly Color[]; ringing: Color };
  cloth: readonly Cloth[];
  /** Reposo con cada arma en Equipo y en el selector. */
  rest: Rest;
  /** Potencia del foco en el inicio: la ropa clara pide mucha menos. */
  lamp: number;
  /** Arma con la que se presenta en el selector. */
  shows: WeaponId;
  /** Compañía y manías en la portada, el selector y Equipo. */
  lounge?(scene: Object3D, rig: BodyRig, say: (sound: string) => void): Lounge;
  flair?(scene: Object3D, fx: Effects, rig: BodyRig): Flair;
  /** Hacia dónde barre el golpe que acaba de dar, si es ligero; `null`, si es de los que pesan. */
  sweep?(e: SimEvent, p: Player): number | null;
}
