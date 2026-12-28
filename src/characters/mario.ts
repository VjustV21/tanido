import { MARIO_LOOK } from '../render/characters/mario/look';
import { THUMP } from '../render/characters/mario/rig';
import { CHARACTERS } from '../sim/characters';
import { ERUCTO } from '../sim/combat/eructo';
import type { Character } from './types';

const { radius, ms, poison } = ERUCTO;
const pc = (k: number): string => `${Math.round(k * 100)} %`;

export const MARIO: Character = {
  def: CHARACTERS.mario,
  text: {
    phrase: '«¿Ya es de noche? Pues entonces me he levantado pronto».',
    style: 'Rápido y disperso',
    difficulty: { level: 2, word: 'Exigente' },
    intro: 'Se quedó dormido antes de que se parara el tiempo y nadie le avisó. Tiene una barra, una espiga de trigo, más gatos de los que ha pedido y un eructo que envenena a diez metros.',
    relay: 'Los gatos marcan y la Barra cobra: cambia en mitad del combo.',
    repique: `Un eructo de ${radius} metros que empuja, aturde y envenena ${poison.ms / 1000} segundos con el medidor lleno: ${pc(poison.share.ligero)} de la vida a los ligeros, ${pc(poison.share.élite)} a los élites y ${pc(poison.share.jefe)} a los jefes. Gasta los arañazos y con cada uno duele un ${pc(poison.claw)} más. Dura ${(ms / 1000).toString().replace('.', ',')} segundos, nada te toca mientras tanto y los muros lo paran.`,
  },
  accent: { base: '#e2ad35', light: '#f3d584' },
  greet(audio) {
    // Un golpe de Barra en el suelo.
    audio.play('clonc', { gain: 0.8, delay: THUMP });
    return THUMP;
  },
  look: MARIO_LOOK,
};
