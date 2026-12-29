import { INA_LOOK } from '../render/characters/ina/look';
import { CHARACTERS } from '../sim/characters';
import { FRENETISMO } from '../sim/combat/frenetismo';
import { ECO, TAMBOR } from '../sim/combat/tambor';
import type { Portrait } from '../render/showroom/portraits';
import type { Character } from './types';

/** Apenas pone cara: mira de reojo y alza una ceja tres milímetros. Con el revólver guardado: el cañón se metía en el retrato. */
const FACE: Portrait = { weapon: 'penultima', pose: { kp: 3, kw: 13, cw: 11, hw: 7 }, tugs: [{ at: [0.037, 0.108, 0.104], r: 0.03, move: [0.001, 0.0032, 0] }] };

export const INA: Character = {
  def: CHARACTERS.ina,
  text: {
    phrase: '«Siempre hay una última bala. Lo importante es saber cuál era la penúltima».',
    style: 'Dispara, corta y envaina: el orden importa',
    difficulty: { level: 3, word: 'Experta' },
    intro: 'Colecciona finales. Nadie recuerda haber visto a Ina con prisa, ni haber visto cómo llegó hasta aquí.',
    relay: `Cada bala de Última deja un eco, hasta ${ECO.max}. Cambia en mitad del combo y envaina Penúltima: estallan todos.`,
    ultimate: 'Frenetismo',
    repique: `Un segundo intocable y, durante ${FRENETISMO.ms / 1000}, un Oni a su espalda. Repite cada corte, dispara solo y todo rompe guardias. Al acabar, o al pulsar otra vez, envaina y estallan todos los ecos.`,
  },
  accent: { base: '#8f6bff', light: '#d3c8ff', wall: [0.118, 0.05, 0.678] },
  portrait: FACE,
  call(audio) {
    // La vaina que se cierra.
    audio.solo('clic', undefined, { gain: 1.8 });
  },
  greet(audio) {
    // El tambor gira y, sin prisa, la vaina.
    audio.solo('giroTambor', undefined, { gain: 1.3 });
    audio.solo('cierre', undefined, { gain: 1.2, delay: 0.45 });
    audio.solo('clic', undefined, { gain: 1.7, delay: TAMBOR.reload / 1000 });
    return TAMBOR.reload / 1000 + 0.3;
  },
  look: INA_LOOK,
};
