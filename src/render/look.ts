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
  /** Desde la nuca: arriba y atrás. */
  up?: number;
  back?: number;
}

/** Efectos que solo tiene un personaje. */
export interface Flair {
  onEvent(e: SimEvent, p: Player): void;
  update(p: Player, f: PerformerFrame): void;
}

/** Cómo se ve y se mueve un personaje. Lo leen `Performer`, Equipo y el selector. */
export interface Look {
  rig(scene: Object3D): BodyRig;
  tones: Tones;
  trail: { rank: readonly Color[]; ringing: Color };
  cloth: readonly Cloth[];
  /** Reposo con cada arma en Equipo y en el selector. */
  rest: Rest;
  /** Arma con la que se presenta en el selector. */
  shows: WeaponId;
  flair?(scene: Object3D, fx: Effects, rig: BodyRig): Flair;
  /** Hacia dónde barre el golpe que acaba de dar, si no es de frente y con peso. */
  sweep?(e: SimEvent, p: Player): number | null;
}
