import { Color } from 'three';
import { DEG } from '../core/math';
import { TanedoraRig } from '../render/characters/tanedoraRig';
import type { Cloth } from '../render/look';
import { PAL } from '../render/palette';
import { WHIP_FEEL } from '../render/whips/clips';
import { CHARACTERS } from '../sim/characters';
import type { Portrait } from '../render/showroom/portraits';
import type { Character } from './types';

const CORAL = new Color(1.5, 0.45, 0.32);
const HOT = new Color(1.6, 0.95, 0.6);
const GOLD = new Color(1.7, 1.1, 0.42);
const scarf = (side: number, phase: number): Cloth => ({
  from: PAL.coral, to: PAL.coralDeep, side, phase, width: 0.045, flare: 0.05, length: 0.135, glow: 0.32,
});

/** Barbilla arriba y media sonrisa: ya sabe cómo acaba esto. */
const FACE: Portrait = {
  pose: { kp: -5, kw: -16, cw: -14, hw: -10 },
  tugs: [
    { at: [0.027, 0.011, 0.095], r: 0.024, move: [0.007, 0.0095, -0.002] },
    { at: [-0.024, 0.012, 0.095], r: 0.016, move: [0.002, -0.002, 0] },
  ],
};

export const TANEDORA: Character = {
  def: CHARACTERS.tanedora,
  text: {
    phrase: '«Lo que se detuvo volverá a sonar, aunque tenga que hacerlo a golpes».',
    style: 'Directa y contundente',
    difficulty: { level: 1, word: 'Asequible' },
    intro: 'La campana que medía el tiempo se partió. Llevas un pedazo fundido en el brazo: golpea, y lo detenido vuelve a moverse.',
    relay: 'Cambia en mitad del combo: la otra arma sigue desde el mismo paso, y el relevo corta la recuperación.',
    ultimate: 'Repique',
    repique: 'cada golpe suena dos veces, nada te interrumpe y curas el doble',
  },
  accent: { base: '#ff6b55', light: '#ff9b7d', wall: [0.653, 0.062, 0.04] },
  portrait: FACE,
  call(audio) {
    // Una esquila, limpia y breve.
    audio.play('clang', { gain: 1.3, rate: 1.5 });
    audio.play('guard', { gain: 0.35, rate: 1.1 });
  },
  greet(audio) {
    audio.play('toll', { gain: 0.5, rate: 1.25 });
    return 0;
  },
  look: {
    rig: (scene) => new TanedoraRig(scene),
    // Las chispas y la estela se calientan con el rango: del coral al blanco.
    tones: { main: CORAL, hot: HOT, gold: GOLD, flare: 1, snap: new Color(0.8, 0.4, 0.2), spark: new Color(1.5, 0.78, 0.34), rank: [CORAL, CORAL, HOT, GOLD, GOLD, new Color(1.7, 1.5, 1.2)] },
    trail: {
      rank: ([[1, 0.42, 0.33], [1, 0.42, 0.33], [1.1, 0.5, 0.3], [1.2, 0.62, 0.3], [1.25, 0.78, 0.36], [1.3, 1.05, 0.8]] as const).map(([r, g, b]) => new Color(r, g, b)),
      ringing: new Color(1.5, 0.95, 0.35),
    },
    cloth: [scarf(0.06, 0), scarf(-0.06, 2.4)],
    lamp: 32,
    shows: 'badajo',
    rest: {
      // Apoyada en el Badajo, clavado en el suelo a su derecha.
      badajo: {
        hy: -0.035, hp: 1, hw: -8, hr: 2.5, cp: 1, cw: 4, cr: 2, kp: -1, kw: 5,
        az: -78, el: -58, rhx: -0.24, rhy: -0.02, rhz: 0.12, lhx: 0.2, lhy: -0.5, lhz: 0.08,
        rx: -0.17, rz: 0.03, fx: 0.16, fz: 0.12,
      },
      // Una mano alta y otra baja, con un cabo colgando de cada una.
      cuerdas: {
        hy: -0.06, hp: 2, hw: 10, hr: -2, cp: 3, cw: -6, cr: -1.5, kp: -4, kw: -4,
        rhx: -0.33, rhy: -0.14, rhz: 0.27, lhx: 0.33, lhy: -0.42, lhz: 0.1,
        rx: -0.2, rz: 0.16, fx: 0.2, fz: -0.12,
      },
    },
    sweep: (e, { attack, hook }) => (attack?.weapon === 'cuerdas' ? WHIP_FEEL[attack.id]!.side * DEG : hook || e.type === 'hookGrab' ? 0 : null),
  },
};
