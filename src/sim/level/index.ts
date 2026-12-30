import type { CharacterId } from '../characters';
import type { SkillId } from '../combat/premios';
import type { ArenaId } from '../endless/data';
import { ARENAS } from './arenas';
import { CAIDA } from './caida';
import { COLMENA } from './colmena';
import { GRIETA } from './grieta';
import { MINA } from './mina';
import { RONDA } from './ronda';
import { TEATRO } from './teatro';
import { TEJADOS } from './tejados';
import { TEST_ROOM } from './testRoom';
import type { LevelDef, Progress, RegionDef } from './types';

export type RegionId = 'caida' | 'colmena';
/** Los capítulos: uno por personaje, aparte de la historia. */
export type ChapterId = 'tejados' | 'mina' | 'teatro' | 'ronda' | 'grieta';
export type LevelId = RegionId | ChapterId | 'sala' | ArenaId;
/** Dónde se puede jugar. */
export const LEVELS: Record<LevelId, LevelDef> = { caida: CAIDA, colmena: COLMENA, tejados: TEJADOS, mina: MINA, teatro: TEATRO, ronda: RONDA, grieta: GRIETA, sala: TEST_ROOM, ...ARENAS };
/** Las regiones, en el orden del camino: cada una se abre al terminar la anterior. */
export const REGION_IDS: readonly RegionId[] = ['caida', 'colmena'];
export const regionOf = (id: RegionId | ChapterId): RegionDef => LEVELS[id].region!;
export const isRegion = (id: LevelId): id is RegionId => (REGION_IDS as readonly LevelId[]).includes(id);
/** De quién es cada capítulo. */
export const CHAPTERS: Readonly<Record<ChapterId, CharacterId>> = { tejados: 'mario', mina: 'pano', teatro: 'yugen', ronda: 'ina', grieta: 'tanedora' };
/** El movimiento que se gana en cada uno. */
export const CHAPTER_SKILL: Readonly<Record<ChapterId, SkillId>> = { tejados: 'ovillo', mina: 'barreno', teatro: 'coda', ronda: 'cuatro', grieta: 'instante' };
export const CHAPTER_IDS = Object.keys(CHAPTERS) as readonly ChapterId[];
export const isChapter = (id: LevelId): id is ChapterId => id in CHAPTERS;
export const chapterOf = (who: CharacterId): ChapterId | null => CHAPTER_IDS.find((id) => CHAPTERS[id] === who) ?? null;
/** Las de «Sin Campana». */
export const isArena = (id: LevelId): id is ArenaId => id in ARENAS;

export type Regions = Readonly<Record<string, Progress | undefined>>;
/** Abierta si es la primera, si la anterior está terminada o si ya se había empezado. */
export const isOpen = (id: RegionId, done: Regions): boolean => {
  const i = REGION_IDS.indexOf(id);
  return i === 0 || done[id] !== undefined || done[REGION_IDS[i - 1]!]?.done === true;
};
