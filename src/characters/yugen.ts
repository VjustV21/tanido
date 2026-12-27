import { Color } from 'three';
import type { Cloth } from '../render/look';
import { YugenFlair } from '../render/characters/yugen/flair';
import { TONE } from '../render/characters/yugen/tones';
import { YugenRig } from '../render/characters/yugen/rig';
import { CHARACTERS } from '../sim/characters';
import { attackById } from '../sim/combat/arsenal';
import type { Character } from './types';

const JADE = new Color(0.16, 0.72, 0.52);
const HOT = new Color(0.5, 0.95, 0.75);
const GOLD = new Color(1.2, 0.8, 0.32);
/** Los cabos de la cinta que le recoge el pelo. */
const tail = (side: number, phase: number, length: number): Cloth => ({
  from: TONE.jadeDeep, to: TONE.jadeDeep, side, phase, width: 0.011, flare: 0.006, length, glow: 0, up: 0.27, back: -0.01, drag: 0.87,
});

export const YUGEN: Character = {
  def: CHARACTERS.yugen,
  text: {
    phrase: '«Guardo el silencio que cabe entre dos campanadas. Hoy voy a gastarlo».',
    style: 'Prepara con el saxofón, remata con el espadón',
    difficulty: { level: 2, word: 'Exigente' },
    intro: 'Entre una campanada y la siguiente hay un silencio, y alguien lo custodia. Yugen solo lo rompe para combatir.',
    relay: 'Cambia en mitad del combo y ataca: cada arma entra con un golpe propio. Con Vigilia sellas al grupo; con Meridiana detonas los sellos.',
    repique: 'un espadón espectral repite tus golpes, nada te interrumpe y curas el doble',
  },
  accent: { base: '#2fc79a', light: '#8fe8cb' },
  tune: (audio) => audio.tuneSax(),
  greet: (audio) => audio.greetSax(),
  look: {
    rig: (scene) => new YugenRig(scene),
    tones: { main: JADE, hot: HOT, gold: GOLD, flare: 0.36, shake: 0.5, snap: new Color(0.25, 0.65, 0.48), spark: new Color(0.35, 1.05, 0.75), rank: [JADE, JADE, HOT, GOLD, GOLD, new Color(1.1, 1.2, 0.95)] },
    trail: {
      rank: ([[0.2, 0.7, 0.53], [0.2, 0.7, 0.53], [0.28, 0.8, 0.58], [0.5, 0.85, 0.48], [0.8, 0.85, 0.4], [0.95, 1.02, 0.72]] as const).map(([r, g, b]) => new Color(r, g, b)),
      ringing: new Color(1.1, 1.2, 0.6),
    },
    cloth: [tail(0.018, 0.6, 0.034), tail(-0.018, 3, 0.027)],
    lamp: 8,
    shows: 'vigilia',
    rest: {
      // Meridiana al hombro: con 2,2 m de hoja no cabe de punta en el suelo.
      meridiana: {
        hy: -0.02, hp: 0, hw: -6, hr: 2, cp: -1, cw: 3, cr: -1, kp: 4, kw: 8,
        az: -146, el: 40, two: 0, rhx: 0.04, rhy: -0.2, rhz: 0.3, lhx: 0.1, lhy: -0.5, lhz: 0.06,
        rx: -0.17, rz: -0.02, fx: 0.17, fz: 0.1,
      },
      // El saxofón en las manos, listo para tocar.
      vigilia: {
        hy: -0.03, hp: 0, hw: 8, hr: -2, cp: 0, cw: 6, cr: 1, kp: 5, kw: -8,
        horn: 1, gripR: 1, gripL: 1, two: 0, rx: -0.16, rz: 0.1, fx: 0.19, fz: -0.06,
      },
    },
    flair: (scene, fx, rig) => new YugenFlair(scene, fx, rig as YugenRig),
    // Las notas pegan en pequeño, de frente; la hoja, con todo.
    sweep: (e) => (e.type === 'hookGrab' ? 0 : e.type === 'hit' && e.attack && attackById(e.attack).weapon === 'vigilia' ? 0 : null),
  },
};
