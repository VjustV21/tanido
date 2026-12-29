import { PANO_LOOK } from '../render/characters/pano/look';
import { STAMP } from '../render/characters/pano/rig';
import { CHARACTERS } from '../sim/characters';
import { OSO } from '../sim/combat/oso';
import { BURIED_MS } from '../sim/combat/pala';
import type { Portrait } from '../render/showroom/portraits';
import type { Character } from './types';

/** Ceño junto y mirada al suelo: a punto de decir algo importante. */
const FACE: Portrait = {
  pose: { kp: 9, kw: 12, cw: 12, hw: 8 },
  tugs: [
    { at: [0.02, 0.105, 0.122], r: 0.032, move: [-0.005, -0.011, 0.003] },
    { at: [-0.02, 0.105, 0.122], r: 0.032, move: [0.005, -0.011, 0.003] },
    { at: [0.075, 0.108, 0.092], r: 0.028, move: [0, 0.008, 0] },
    { at: [-0.075, 0.108, 0.092], r: 0.028, move: [0, 0.008, 0] },
  ],
};

export const PANO: Character = {
  def: CHARACTERS.pano,
  text: {
    phrase: '«He cavado mucho buscando la verdad. De momento, he encontrado sobre todo piedras».',
    style: 'Pocos golpes, todos definitivos',
    difficulty: { level: 2, word: 'Exigente' },
    intro: 'Pica piedra por la mañana y filosofa por la tarde, sin quitarse el casco ni la toga. Tiene una pala, dos manos enormes y un oso dentro.',
    relay: `La Pala entierra ${BURIED_MS / 1000} segundos y las manos arrancan: cambia en mitad del combo y lánzalos.`,
    ultimate: 'Os Mataré',
    repique: `Un rugido de ${OSO.roar / 1000} segundo atrae a los enemigos cercanos y un oso espectral te envuelve ${OSO.ms / 1000} segundos con el medidor lleno. Andas a la mitad, nada te interrumpe, recibes la mitad de daño y las zarpas llegan más lejos: cada golpe manda a volar a cualquiera contra los demás. Los jefes no vuelan, se tambalean. Púlsalo otra vez para despedir al oso; lo que quede se pierde.`,
  },
  accent: { base: '#4c7dff', light: '#dfe6f5', wall: [0.02, 0.076, 0.678] },
  portrait: FACE,
  call(audio) {
    // La Pala, que toca piedra.
    audio.play('dig', { gain: 0.9, rate: 1.15 });
    audio.play('iron', { gain: 0.55, rate: 1.5 });
  },
  greet(audio) {
    // Planta la Pala en el suelo.
    audio.play('dig', { gain: 0.9, delay: STAMP });
    audio.play('iron', { gain: 0.5, rate: 1.2, delay: STAMP });
    return STAMP + 0.35;
  },
  look: PANO_LOOK,
};
