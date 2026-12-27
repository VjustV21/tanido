import { Color } from 'three';

/** Índigo profundo, bronce oxidado y luz coral. Todo el juego sale de aquí. */
const c = (hex: string): Color => new Color(hex);
export const PAL = {
  abyss: c('#0a0b1f'),
  indigo: c('#1c1d4a'),
  indigoMid: c('#34377a'),
  mist: c('#4a4d8f'),
  stone: c('#4b4d78'),
  stoneDark: c('#2e3060'),
  stoneLight: c('#6f719c'),
  bronze: c('#a8763e'),
  bronzeDark: c('#5f4430'),
  patina: c('#4f9285'),
  coral: c('#ff6b55'),
  coralHot: c('#ffb29a'),
  coralDeep: c('#c23a45'),
  wax: c('#d8c3a5'),
  waxDark: c('#9a7f73'),
  cloth: c('#3b2f55'),
  clothLight: c('#5c4775'),
  coat: c('#232a6e'),
  coatLight: c('#3f49a0'),
  skin: c('#c9a18f'),
  hair: c('#e8e2ef'),
  straw: c('#b99a62'),
  wood: c('#5a4038'),
  parry: c('#bfe9ff'),
  gold: c('#ffc46b'),
  white: c('#ffffff'),
} as const;
