import { Color } from 'three';
import { madeOf } from '../../geo';

const c = (hex: string): Color => new Color(hex);
/** Mina y ágora: azul cobalto, blanco mármol, bronce abollado y tierra. */
export const TONE = {
  cobalt: c('#1f55c4'),
  cobaltDark: c('#163b8c'),
  cobaltHot: c('#6fa4ff'),
  marble: c('#e2ddd0'),
  marbleMid: c('#c4bfb3'),
  marbleShade: c('#a19c92'),
  earth: c('#6e4a2c'),
  skin: c('#bf8661'),
  grime: c('#8a5e42'),
  lip: c('#8a4f42'),
  beard: c('#643817'),
  beardLight: c('#7d4a22'),
  leather: c('#74482a'),
  leatherDark: c('#4a2f20'),
  boot: c('#54392a'),
  sole: c('#262129'),
  bronze: c('#a8763a'),
  bronzeDark: c('#6b4824'),
  iron: c('#59606b'),
  ironDark: c('#3b4048'),
  edge: c('#939ba6'),
  wood: c('#8b5f38'),
  lamp: c('#ffd58a'),
  eye: c('#efe7d8'),
  pupil: c('#17151c'),
} as const;
madeOf('cloth', TONE.cobalt, TONE.cobaltDark, TONE.marble, TONE.marbleMid, TONE.marbleShade);
madeOf('leather', TONE.leather, TONE.leatherDark, TONE.boot);
madeOf('skin', TONE.skin, TONE.grime, TONE.lip);
madeOf('hair', TONE.beard, TONE.beardLight);
madeOf('steel', TONE.iron, TONE.ironDark, TONE.edge);
madeOf('bronze', TONE.bronze, TONE.bronzeDark);
