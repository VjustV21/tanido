import type { WeaponId } from '../sim/combat/types';
import { ticks } from '../core/time';
import { attackById } from '../sim/combat/arsenal';
import type { Part } from './blows';
import type { SoundName } from './synth';

export interface PlayOptions {
  at?: { x: number; y?: number; z: number };
  gain?: number;
  rate?: number;
  delay?: number;
}

/** Lo que un arma suena fuera de los golpes, que van por capas en `blows.ts`. */
export interface WeaponVoice {
  draw: SoundName | Part;
  /** Toca de verdad: cada ataque es una frase, y suena en el contacto. */
  plays?: boolean;
  /** El gancho, si no suena como el de siempre. */
  cast?: (PlayOptions & { name: SoundName }) | 'tiro';
}

/** Los gatos suenan igual lleve Mario lo que lleve: el gancho es cosa suya. */
const CATS: PlayOptions & { name: SoundName } = { name: 'miau2', gain: 1.2, rate: 1.1 };

/** Segundos hasta el contacto de un ataque. */
export const contactOf = (id: string): number => {
  const def = attackById(id);
  return ticks(def.hits[0]!.from ?? def.startup) / 60;
};

const HOOK: PlayOptions & { name: SoundName } = { name: 'whooshH', rate: 1.2, gain: 1 };
const GLASS: PlayOptions & { name: SoundName } = { name: 'glass', rate: 0.75, gain: 1.2 };
export const VOICES: Record<WeaponId, WeaponVoice> = {
  badajo: { draw: 'drawHammer' },
  cuerdas: { draw: 'drawWhip' },
  meridiana: { draw: 'drawBlade', cast: GLASS },
  vigilia: { draw: 'breath', cast: GLASS, plays: true },
  barra: { draw: 'clonc', cast: CATS },
  trigo: { draw: 'whooshL', cast: CATS },
  pala: { draw: 'iron', cast: HOOK },
  manos: { draw: 'thump', cast: HOOK },
  // En su gancho siempre dispara, lleve lo que lleve.
  penultima: { draw: { layer: 'desenvaine', gain: 1.6, rate: 0.9 }, cast: 'tiro' },
  ultima: { draw: { layer: 'giroTambor', gain: 1, rate: 1.1 }, cast: 'tiro' },
};
