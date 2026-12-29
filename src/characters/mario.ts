import { MARIO_LOOK } from '../render/characters/mario/look';
import { THUMP } from '../render/characters/mario/rig';
import { CHARACTERS } from '../sim/characters';
import { ERUCTO } from '../sim/combat/eructo';
import type { Portrait } from '../render/showroom/portraits';
import type { Character } from './types';

const { radius, ms, poison } = ERUCTO;
const pc = (k: number): string => `${Math.round(k * 100)} %`;

/** A medio eructo: la boca abierta, las cejas arriba y ninguna vergüenza. */
const FACE: Portrait = {
  pose: { kp: -12, kw: -14, cw: -10, hw: -8 },
  tugs: [
    { at: [0, 0.006, 0.106], r: 0.042, move: [0, -0.034, -0.004] },
    { at: [0, 0.0205, 0.11], r: 0.022, move: [0, 0.0045, 0.003] },
    { at: [0, 0.114, 0.095], r: 0.05, move: [0, 0.009, 0] },
  ],
};

export const MARIO: Character = {
  def: CHARACTERS.mario,
  text: {
    phrase: '«¿Ya es de noche? Pues entonces me he levantado pronto».',
    style: 'Rápido y disperso',
    difficulty: { level: 2, word: 'Exigente' },
    intro: 'Se quedó dormido antes de que se parara el tiempo y nadie le avisó. Tiene a Diavlo, que es de metal; una espiga a la que llama Habladurías, más gatos de los que ha pedido y un eructo que envenena a diez metros.',
    relay: 'Los gatos marcan y Diavlo cobra: cambia en mitad del combo.',
    ultimate: 'WeloPeste',
    repique: `Un eructo de ${radius} metros que empuja, aturde y envenena ${poison.ms / 1000} segundos con el medidor lleno: ${pc(poison.share.ligero)} de la vida a los ligeros, ${pc(poison.share.élite)} a los élites y ${pc(poison.share.jefe)} a los jefes. Gasta los arañazos y con cada uno duele un ${pc(poison.claw)} más. Dura ${(ms / 1000).toString().replace('.', ',')} segundos, nada te toca mientras tanto y los muros lo paran.`,
  },
  accent: { base: '#e2ad35', light: '#f3d584', wall: [0.631, 0.262, 0.012] },
  portrait: FACE,
  call: (audio) => audio.play('eructo0', { gain: 1.1 }),
  greet(audio) {
    // Un golpe de Barra en el suelo.
    audio.play('clonc', { gain: 0.8, delay: THUMP });
    return THUMP;
  },
  look: MARIO_LOOK,
};
