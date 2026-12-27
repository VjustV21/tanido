import { CAIDA } from './caida';
import { TEST_ROOM } from './testRoom';
import type { LevelDef } from './types';

export type LevelId = 'caida' | 'sala';
/** Dónde se puede jugar. */
export const LEVELS: Record<LevelId, LevelDef> = { caida: CAIDA, sala: TEST_ROOM };
