import type { WeaponId } from '../sim/combat/types';
import { ticks } from '../core/time';
import { attackById } from '../sim/combat/arsenal';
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
  /** Toca de verdad: cada ataque es una frase, y suena en el contacto. */
  plays?: boolean;
  /** Onda en el suelo, y gancho, si no suenan como los de siempre. */
  shock?(play: Play, at: { x: number; z: number }, radius: number): void;
  cast?: PlayOptions & { name: SoundName };
}

/** Segundos hasta el contacto de un ataque. */
export const contactOf = (id: string): number => {
  const def = attackById(id);
  return ticks(def.hits[0]!.from ?? def.startup) / 60;
};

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
  meridiana: {
    draw: 'drawBlade',
    swing: (play, e) => play(e.power === 'ligero' ? 'whooshL' : 'whooshH', { rate: e.power === 'ligero' ? 0.78 : 0.86, gain: 1.15 }),
    hit(play, e) {
      const at = e.pos;
      play('blade', { at, gain: e.power === 'ligero' ? 0.75 : 1.1, rate: e.power === 'ligero' ? 1.2 : 0.85 });
      play('thump', { at, gain: e.power === 'ligero' ? 0.8 : 1, rate: 0.88 });
      play('crack', { at, gain: 0.75, rate: 0.85 });
      if (e.power === 'ligero') return;
      play('boom', { at, gain: 0.85, rate: 0.9 });
      play('crush', { at, rate: 0.85 });
      if (e.power === 'devastador') play('bigToll', { at, rate: 1.3 });
    },
    cast: { name: 'glass', rate: 0.75, gain: 1.2 },
  },
  vigilia: {
    draw: 'breath',
    plays: true,
    // El aire suena ya, al pulsar; la nota, cuando golpea.
    swing: (play, e) => play('breath', { gain: e.power === 'ligero' ? 0.8 : 1.3, rate: e.power === 'ligero' ? 1.25 : 0.85 }),
    hit(play, e) {
      const at = e.pos;
      play('glass', { at, gain: e.power === 'ligero' ? 0.5 : 0.8, rate: e.power === 'ligero' ? 1 : 0.75 });
      play('thump', { at, gain: e.power === 'ligero' ? 0.45 : 0.85, rate: 1.15 });
      if (e.power === 'ligero') return;
      play('boom', { at, gain: 0.45, rate: 1.2 });
      if (e.power === 'devastador') play('bigToll', { at, rate: 1.7 });
    },
    shock(play, at, radius) {
      play('puff', { at, gain: 1.2, rate: 1.1 - radius * 0.05 });
      play('boom', { at, gain: 0.6, rate: 1.3 - radius * 0.06 });
    },
    cast: { name: 'glass', rate: 0.75, gain: 1.2 },
  },
};
