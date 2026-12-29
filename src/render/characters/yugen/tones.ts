import { Color } from 'three';
import { madeOf } from '../../geo';

const c = (hex: string): Color => new Color(hex);
/** Marfil, porcelana y jade: frío y claro donde la Tañedora es índigo y coral. */
export const TONE = {
  ivory: c('#e6dcc6'),
  ivoryShade: c('#b3a78f'),
  under: c('#262736'),
  jade: c('#2fd3a0'),
  jadeDeep: c('#17705f'),
  jadeHot: c('#b9ffe6'),
  porcelain: c('#f3efe6'),
  crack: c('#ffc766'),
  silver: c('#cdd3e4'),
  steel: c('#bfc7d2'),
  steelDark: c('#7d8798'),
  brass: c('#9a7440'),
  brassDark: c('#5d4527'),
  /** Bronce que se le quedó en la piel. */
  scar: c('#6e4416'),
  skin: c('#bd8c70'),
  skinShade: c('#8f5f48'),
  lip: c('#7d463c'),
  shaved: c('#7c7f92'),
  /** Camiseta gris plomo. */
  lead: c('#636874'),
  leadDark: c('#4d515d'),
  /** Pantalón color carbón. */
  coal: c('#3a3b45'),
  boot: c('#4a3a35'),
  leather: c('#6b4a33'),
} as const;
madeOf('steel', TONE.steel, TONE.steelDark);
madeOf('bronze', TONE.brass, TONE.brassDark);
madeOf('cloth', TONE.ivory, TONE.ivoryShade, TONE.under, TONE.lead, TONE.leadDark, TONE.coal);
madeOf('leather', TONE.leather, TONE.boot);
madeOf('skin', TONE.skin, TONE.skinShade, TONE.lip, TONE.shaved);
madeOf('hair', TONE.silver);
