import type { EnemyId, Squad } from '../enemies/defs';

export type Surface = 'losa' | 'muro' | 'columna' | 'bronce';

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
}
export type Solid = BoxSolid | CylinderSolid;

/** El nivel es un dato único: la física y el dibujo salen de la misma lista. */
export interface LevelDef {
  name: string;
  solids: readonly Solid[];
  spawn: { x: number; y: number; z: number; yaw: number };
  /** Los enemigos no persiguen más allá de este radio (centro en el origen). */
  roamRadius: number;
  /** Por debajo se considera caída al vacío. */
  voidY: number;
  residents: readonly { id: EnemyId; x: number; y: number; z: number; yaw: number; calls?: Squad; waves?: boolean }[];
  /** Argollas donde muerde el gancho. */
  anchors?: readonly { x: number; y: number; z: number }[];
}
