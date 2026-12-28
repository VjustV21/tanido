import type { CharacterId } from '../characters';
import type { Vec3 } from '../../core/math';
import type { EnemyId, Squad } from '../enemies/defs';
import type { SimEvent } from '../events';

export type Surface = 'losa' | 'muro' | 'columna' | 'bronce' | 'roca' | 'madera' | 'teja';

export interface BoxSolid {
  kind: 'box';
  c: readonly [number, number, number];
  h: readonly [number, number, number];
  /** Giro en Y, radianes. */
  ry?: number;
  surface: Surface;
  /** Permite correr por la pared. */
  runnable?: boolean;
}
export interface CylinderSolid {
  kind: 'cyl';
  c: readonly [number, number, number];
  r: number;
  hh: number;
  surface: Surface;
  /** Lo dibuja su adorno, no el sólido. */
  bare?: boolean;
}
export type Solid = BoxSolid | CylinderSolid;

/** Sitio con rumbo. */
export interface Spot extends Vec3 {
  yaw: number;
}
/** Círculo donde vive un grupo: nadie persigue más allá. */
export interface Zone extends Vec3 {
  r: number;
}

/** Sólido que se mueve entre dos sitios: puerta, escalón detenido en el aire, puente. */
export interface Mover {
  id: string;
  /** Tal como queda cuando está en su sitio (cerrado, caído, tendido). */
  solid: BoxSolid;
  /** Dónde está mientras no: desplazamiento respecto a `solid`. */
  away: readonly [number, number, number];
  ms: number;
  /** Empieza en su sitio. */
  placed?: boolean;
  look: 'puerta' | 'escombro';
}

export interface Encounter {
  id: string;
  zone: Zone;
  /** Tandas: la siguiente llega al caer la anterior. */
  waves: readonly Squad[];
  /** Radio al que se despierta. Sin él, lo despierta su campana. */
  wake?: number;
  /** Puertas que se cierran mientras dura. */
  gates: readonly string[];
  /** Se mueven al vencer. */
  moves: readonly string[];
  /** Dónde se vuelve si se muere peleando aquí. */
  entry: Spot;
}

/** Campana muda: golpearla devuelve el movimiento a algo. */
export interface Chime extends Spot {
  id: string;
  moves: readonly string[];
  /** Encuentro que despierta. */
  wakes?: string;
}

/** Fragmento de lo que pasó aquí. Suena al acercarse. */
export interface Echo extends Vec3 {
  id: string;
  text: string;
  /** Solo se oye tras vencer este encuentro. */
  after?: string;
}

/** Consejo en el sitio donde hace falta. `{jump}` se cambia por la tecla o el botón de quien juega. */
export interface Lesson extends Vec3 {
  id: string;
  r: number;
  text: string;
  /** Lo mismo para quien lo haga de otra manera. */
  own?: Partial<Record<CharacterId, string>>;
  /** Se da por aprendido cuando pasa esto, `times` veces. */
  until: (e: SimEvent) => boolean;
  times?: number;
  /** Solo durante este encuentro. */
  during?: string;
}

/** Lo que toca hacer ahora y por dónde se va. */
export interface Goal {
  text: string;
  done: (p: Progress) => boolean;
  /** Puntos de paso, en orden; el último es el destino. */
  path: readonly Vec3[];
  /** Otro camino igual de bueno: se marca el que quede más cerca. */
  alt?: readonly Vec3[];
}

export interface BossDef {
  id: EnemyId;
  name: string;
  title: string;
  /** Una zona por fase: el suelo se hunde al empezar la segunda. */
  zones: readonly Zone[];
  entries: readonly Spot[];
  gates: readonly string[];
  /** Se mueven al vencerlo. */
  moves: readonly string[];
  /** Sólidos que desaparecen al hundirse el suelo. */
  floor: readonly BoxSolid[];
}

export interface RegionDef {
  id: string;
  title: string;
  checkpoints: readonly (Spot & { id: string; name: string })[];
  movers: readonly Mover[];
  encounters: readonly Encounter[];
  chimes: readonly Chime[];
  echoes: readonly Echo[];
  lessons: readonly Lesson[];
  goals: readonly Goal[];
  boss: BossDef;
  /** Adorno sin colisión, para el dibujo. */
  props: readonly Prop[];
}

export type PropKind = 'casa' | 'arco' | 'farol' | 'estandarte' | 'cuba' | 'campana' | 'reloj' | 'tendedero' | 'cuerdas' | 'velas';
export interface Prop extends Spot {
  kind: PropKind;
  s?: number;
}

/** Lo que se guarda de la región. Todo por nombre: añadir contenido no estropea partidas. */
export interface Progress {
  checkpoint: string;
  cleared: string[];
  rung: string[];
  echoes: string[];
  learned: string[];
  /** Fase alcanzada con el jefe; 0 = sin empezar. */
  boss: number;
  done: boolean;
  /** Segundos y muertes. */
  time: number;
  deaths: number;
}

/** El nivel es un dato único: la física y el dibujo salen de la misma lista. */
export interface LevelDef {
  name: string;
  solids: readonly Solid[];
  spawn: Spot;
  /** Los enemigos no persiguen más allá de este radio, alrededor del origen o de su zona. */
  roamRadius: number;
  /** Por debajo se considera caída al vacío. */
  voidY: number;
  residents: readonly { id: EnemyId; x: number; y: number; z: number; yaw: number; calls?: Squad; waves?: boolean }[];
  /** Argollas donde muerde el gancho. */
  anchors?: readonly { x: number; y: number; z: number }[];
  region?: RegionDef;
}
