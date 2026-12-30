import type { ChapterId } from '../sim/level';
import { INA_TEXT, MARIO_TEXT, PANO_TEXT, TANEDORA_TEXT, YUGEN_TEXT } from './capitulos';
import type { ChapterText } from './tipos';

/** El texto de cada capítulo. */
export const CHAPTER_TEXT: Readonly<Record<ChapterId, ChapterText>> = { tejados: MARIO_TEXT, mina: PANO_TEXT, teatro: YUGEN_TEXT, ronda: INA_TEXT, grieta: TANEDORA_TEXT };
