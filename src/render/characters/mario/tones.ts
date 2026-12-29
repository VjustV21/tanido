import { Color } from 'three';
import { madeOf } from '../../geo';

const c = (hex: string): Color => new Color(hex);
/** Siesta de agosto: trigo, petróleo y vaquero gastado. */
export const TONE = {
  wheat: c('#e2ad35'),
  wheatShade: c('#b98423'),
  fray: c('#f3d584'),
  petrol: c('#14586b'),
  petrolDark: c('#0d3947'),
  denim: c('#5a6b84'),
  denimPale: c('#a3b3c8'),
  thread: c('#b07b3c'),
  skin: c('#c58d69'),
  lip: c('#96594b'),
  hair: c('#5d381f'),
  beard: c('#6a4125'),
  leather: c('#7d4c2b'),
  sole: c('#3a2a22'),
  frame: c('#17161d'),
  lens: c('#0b1016'),
  metal: c('#8f969e'),
  rust: c('#a4511e'),
  stalk: c('#c7a24a'),
  grain: c('#e6bd58'),
  awn: c('#f1d98f'),
} as const;
madeOf('cloth', TONE.wheat, TONE.wheatShade, TONE.petrol, TONE.petrolDark, TONE.denim, TONE.denimPale);
madeOf('leather', TONE.leather, TONE.sole);
madeOf('skin', TONE.skin, TONE.lip);
madeOf('hair', TONE.hair, TONE.beard);
madeOf('steel', TONE.metal, TONE.lens);
