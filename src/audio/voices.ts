import type { WeaponId } from '../sim/combat/types';
import type { SimEvent } from '../sim/events';
import type { SoundName } from './synth';

export interface PlayOptions {
  at?: { x: number; z: number };
  gain?: number;
  rate?: number;
  delay?: number;
}
type Play = (name: SoundName, o?: PlayOptions) => void;
type Swing = Extract<SimEvent, { type: 'swing' }>;
type Hit = Extract<SimEvent, { type: 'hit' }>;

/** Cómo suena cada arma al sacarla, al moverse y al dar. */
export interface WeaponVoice {
  draw: SoundName;
  swing(play: Play, e: Swing): void;
  hit(play: Play, e: Hit): void;
}

export const VOICES: Record<WeaponId, WeaponVoice> = {
  badajo: {
    draw: 'drawHammer',
    swing: (play, e) => play(e.power === 'ligero' ? 'whooshL' : 'whooshH'),
    hit(play, e) {
      const at = e.pos;
      play('thump', { at, gain: e.power === 'ligero' ? 0.75 : 1 });
      play('crack', { at, gain: e.power === 'ligero' ? 0.8 : 1.1 });
      if (e.power !== 'ligero') {
        play('boom', { at, gain: 0.75 });
        play('crush', { at });
        play('clang', { at });
      }
      if (e.power === 'devastador') play('bigToll', { at, rate: 1.5 });
    },
  },
  cuerdas: {
    draw: 'drawWhip',
    swing: (play, e) => play('whip', { gain: e.power === 'ligero' ? 0.85 : 1.2, rate: e.power === 'ligero' ? 1.1 : 0.8 }),
    hit(play, e) {
      const at = e.pos;
      play('snap', { at, gain: e.power === 'ligero' ? 0.8 : 1.2, rate: e.power === 'ligero' ? 1.1 : 0.85 });
      play('thump', { at, gain: e.power === 'ligero' ? 0.4 : 0.8, rate: 1.3 });
      if (e.power === 'ligero') return;
      play('boom', { at, gain: 0.4, rate: 1.3 });
      if (e.power === 'devastador') play('bigToll', { at, rate: 1.7 });
    },
  },
};
