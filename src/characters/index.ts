import type { CharacterId } from '../sim/characters';
import { INA } from './ina';
import { MARIO } from './mario';
import { PANO } from './pano';
import { TANEDORA } from './tanedora';
import type { Character } from './types';
import { YUGEN } from './yugen';

export type { Character } from './types';
export const CAST: Record<CharacterId, Character> = {
  tanedora: TANEDORA,
  yugen: YUGEN,
  mario: MARIO,
  pano: PANO,
  ina: INA,
};
