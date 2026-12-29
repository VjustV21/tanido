import { Color } from 'three';
import { madeOf } from '../../geo';

const c = (hex: string): Color => new Color(hex);
/** Negro y marrón por fuera, violeta en el forro; la katana, blanca y azul oscuro. La tela va sin trama, que hacía puntos: solo pliegues. */
export const TONE = {
  black: c('#1d1b24'),
  blackSoft: c('#2a2733'),
  leather: c('#17141a'),
  sole: c('#0f0d12'),
  brown: c('#6e4629'),
  brownDark: c('#4b2f1d'),
  violet: c('#6b3fc4'),
  violetHot: c('#a884ff'),
  silver: c('#a4a9b9'),
  /** Remates de plata mate: el acero deslumbra en piezas tan pequeñas. */
  fitting: c('#858a9a'),
  silverDark: c('#7b8090'),
  white: c('#d3d1d8'),
  navy: c('#1a2a63'),
  navyLight: c('#2c4289'),
  bronze: c('#a5733a'),
  bronzeDark: c('#54381f'),
  ebony: c('#1c1518'),
  skin: c('#cda085'),
  shaved: c('#8b6a58'),
  lip: c('#b8806f'),
  hair: c('#3b2416'),
  eye: c('#ece6e2'),
  iris: c('#5a3a26'),
  pupil: c('#0d0a0c'),
  lash: c('#24160f'),
  frame: c('#0c0b0f'),
} as const;
madeOf('leather', TONE.leather, TONE.sole);
madeOf('skin', TONE.skin, TONE.shaved, TONE.lip);
madeOf('hair', TONE.hair);
madeOf('fabric', TONE.black, TONE.blackSoft, TONE.brown, TONE.brownDark, TONE.violet);
madeOf('wood', TONE.ebony);
madeOf('steel', TONE.silver, TONE.silverDark, TONE.bronze, TONE.bronzeDark);
