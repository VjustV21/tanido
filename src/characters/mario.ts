import { MARIO_LOOK } from '../render/characters/mario/look';
import { THUMP } from '../render/characters/mario/rig';
import { CHARACTERS } from '../sim/characters';
import type { Character } from './types';

export const MARIO: Character = {
  def: CHARACTERS.mario,
  text: {
    phrase: '«¿Ya es de noche? Pues entonces me he levantado pronto».',
    style: 'Rápido y disperso',
    difficulty: { level: 2, word: 'Exigente' },
    intro: 'Se quedó dormido antes de que se parara el tiempo y nadie le avisó. Tiene una barra, una espiga de trigo y más gatos de los que ha pedido.',
    relay: 'Los gatos marcan y la Barra cobra: cambia en mitad del combo.',
    repique: 'un gato gigante remata cada golpe de un zarpazo, nada te interrumpe y curas el doble',
  },
  accent: { base: '#e2ad35', light: '#f3d584' },
  greet(audio) {
    // Un golpe de Barra en el suelo.
    audio.play('clonc', { gain: 0.8, delay: THUMP });
    return THUMP;
  },
  look: MARIO_LOOK,
};
