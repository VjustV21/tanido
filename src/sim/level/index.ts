import { CAIDA } from './caida';
import { COLMENA } from './colmena';
import { TEST_ROOM } from './testRoom';
import type { LevelDef, Progress, RegionDef } from './types';

export type RegionId = 'caida' | 'colmena';
export type LevelId = RegionId | 'sala';
/** Dónde se puede jugar. */
export const LEVELS: Record<LevelId, LevelDef> = { caida: CAIDA, colmena: COLMENA, sala: TEST_ROOM };
/** Las regiones, en el orden del camino: cada una se abre al terminar la anterior. */
export const REGION_IDS: readonly RegionId[] = ['caida', 'colmena'];
export const regionOf = (id: RegionId): RegionDef => LEVELS[id].region!;
export const isRegion = (id: LevelId): id is RegionId => id !== 'sala';

export type Regions = Readonly<Record<string, Progress | undefined>>;
/** Abierta si es la primera, si la anterior está terminada o si ya se había empezado. */
export const isOpen = (id: RegionId, done: Regions): boolean => {
  const i = REGION_IDS.indexOf(id);
  return i === 0 || done[id] !== undefined || done[REGION_IDS[i - 1]!]?.done === true;
};
