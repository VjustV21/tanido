import type { CharacterId } from '../sim/characters';
import { TANEDORA } from './tanedora';
import type { Character } from './types';
import { YUGEN } from './yugen';

export type { Character } from './types';
export const CAST: Record<CharacterId, Character> = {
  tanedora: TANEDORA,
  yugen: YUGEN,
};
