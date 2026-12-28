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
  /** El aire en pleno tajo, si lo marca el dibujo. */
  cut?(play: Play, heavy: boolean): void;
  /** Toca de verdad: cada ataque es una frase, y suena en el contacto. */
  plays?: boolean;
  /** Onda en el suelo, y gancho, si no suenan como los de siempre. */
  shock?(play: Play, at: { x: number; z: number }, radius: number): void;
  cast?: PlayOptions & { name: SoundName };
}

/** Los gatos suenan igual lleve Mario lo que lleve: el gancho es cosa suya. */
const CATS: Pick<WeaponVoice, 'cast'> = {
  cast: { name: 'miau2', gain: 1.2, rate: 1.1 },
};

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
    // Al pulsar, el esfuerzo de levantarla; el aire que desplaza lo pone el dibujo, con el tajo (`cut`).
    swing: (play, e) => play('whooshL', { rate: 0.5, gain: e.power === 'ligero' ? 0.5 : 0.75 }),
    cut: (play, heavy) => play('gust', { rate: heavy ? 0.85 : 1.15, gain: heavy ? 1.25 : 0.9 }),
    // Tres capas: el choque, el metal grave y, en los fuertes, un retumbo que llega después.
    hit(play, e) {
      const at = e.pos;
      const light = e.power === 'ligero';
      play('thump', { at, gain: light ? 0.85 : 1.05, rate: 0.78 });
      play('crack', { at, gain: 0.7, rate: 0.75 });
      play('iron', { at, gain: light ? 0.6 : 0.95, rate: light ? 1.3 : 0.95 });
      play('blade', { at, gain: light ? 0.45 : 0.6, rate: light ? 0.95 : 0.7 });
      if (light) return;
      play('boom', { at, gain: 0.8, rate: 0.82 });
      play('crush', { at, gain: 0.8, rate: 0.75 });
      play('quake', { at, gain: e.hitstop > 150 ? 0.95 : 0.65, delay: 0.07 });
      if (e.power === 'devastador') play('bigToll', { at, rate: 1.1 });
    },
    shock(play, at, radius) {
      play('boom', { at, gain: 0.95, rate: 1 - radius * 0.05 });
      play('iron', { at, gain: 0.55, rate: 0.72 });
      play('quake', { at, gain: 0.5 + radius * 0.1, rate: 1.15 - radius * 0.06, delay: 0.05 });
      play('stones', { at, gain: 0.6 + radius * 0.12, delay: 0.1 });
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
  barra: {
    ...CATS,
    draw: 'clonc',
    swing: (play, e) => play(e.power === 'ligero' ? 'whooshL' : 'whooshH', { rate: e.power === 'ligero' ? 1.35 : 1.25 }),
    // El tubo canta siempre; en los fuertes, más grave, más alto y con cuerpo debajo.
    hit(play, e) {
      const at = e.pos;
      const light = e.power === 'ligero';
      play('clonc', { at, gain: light ? 0.75 : 1.2, rate: light ? (e.hitstop < 40 ? 1.42 : 1.16) : 0.88 });
      play('thump', { at, gain: light ? 0.55 : 0.95 });
      if (light) return;
      play('boom', { at, gain: 0.55, rate: 1.1 });
      if (e.power === 'devastador') play('clonc', { at, gain: 1.2, rate: 0.6, delay: 0.05 });
    },
    shock(play, at, radius) {
      play('clonc', { at, gain: 1, rate: 0.72 });
      play('boom', { at, gain: 0.8, rate: 1.25 - radius * 0.07 });
    },
  },
  trigo: {
    ...CATS,
    draw: 'whooshL',
    // La espiga corta el aire: fina y aguda. Quien suena de verdad es el gato.
    swing: (play, e) => play('whooshL', { rate: e.power === 'ligero' ? 2 : 1.6, gain: 0.6 }),
    hit(play, e) {
      const at = e.pos;
      const light = e.power === 'ligero';
      play('zarpa', { at, gain: light ? 0.9 : 1.2, rate: light ? 1.1 : 0.85 });
      play('thump', { at, gain: light ? 0.35 : 0.7, rate: 1.35 });
      if (e.power === 'devastador') play('miau3', { at, gain: 1.2, rate: 0.62 });
    },
    shock: (play, at, radius) => play('boom', { at, gain: 0.6, rate: 1.4 - radius * 0.07 }),
  },
  pala: {
    draw: 'iron',
    cast: { name: 'whooshH', rate: 1.2, gain: 1 },
    // La hoja es ancha: empuja aire, no lo corta.
    swing: (play, e) => {
      play('whooshH', { rate: e.power === 'ligero' ? 0.95 : 0.75, gain: e.power === 'ligero' ? 0.7 : 0.95 });
      if (e.attack === 'ph1') play('dig', { delay: 0.11, gain: 0.9 });
    },
    // Hierro plano: suena a pala, seco y con poca cola, y el cuerpo por debajo.
    hit(play, e) {
      const at = e.pos;
      const light = e.power === 'ligero';
      play('thump', { at, gain: light ? 0.95 : 1.1, rate: 0.72 });
      play('iron', { at, gain: light ? 0.7 : 0.9, rate: light ? 1.55 : 1.25 });
      play('crack', { at, gain: 0.55, rate: 0.85 });
      if (light) return;
      play('boom', { at, gain: 0.75, rate: 0.8 });
      play('crush', { at, gain: 0.7, rate: 0.8 });
      if (e.power === 'devastador') play('bigToll', { at, rate: 1.2 });
    },
    shock(play, at, radius) {
      play('dig', { at, gain: 1.2, rate: 1.05 - radius * 0.06 });
      play('boom', { at, gain: 0.9, rate: 1 - radius * 0.05 });
      play('stones', { at, gain: 0.7 + radius * 0.12, delay: 0.08 });
    },
  },
  manos: {
    draw: 'thump',
    cast: { name: 'whooshH', rate: 1.2, gain: 1 },
    swing: (play, e) => play('whooshL', { rate: e.power === 'ligero' ? 0.85 : 0.7, gain: 0.8 }),
    hit(play, e) {
      const at = e.pos;
      const light = e.power === 'ligero';
      play('thump', { at, gain: light ? 1 : 1.15, rate: light ? 0.95 : 0.75 });
      play('crack', { at, gain: light ? 0.5 : 0.7, rate: light ? 0.9 : 0.7 });
      if (light) return;
      play('boom', { at, gain: 0.6, rate: 1.05 });
      if (e.attack === 'ncabeza') play('clang', { at, gain: 0.8, rate: 0.7 });
      if (e.power === 'devastador') play('bigToll', { at, rate: 1.4 });
    },
    shock(play, at, radius) {
      play('palmada', { at, gain: 1.2, rate: 1.1 - radius * 0.05 });
      play('boom', { at, gain: 0.7, rate: 1.2 - radius * 0.06 });
    },
  },
  penultima: {
    draw: 'drawBlade',
    // En su gancho siempre dispara, lleve lo que lleve.
    cast: { name: 'disparo', gain: 0.8, rate: 1.15 },
    swing(play, e) {
      play('filo', { rate: e.power === 'ligero' ? 1.15 : 0.85, gain: e.power === 'ligero' ? 0.9 : 1.2 });
      if (e.attack === 'kraf') for (const i of [1, 2, 3, 4]) play('filo', { rate: 1.1 + i * 0.07, gain: 0.8, delay: i * 0.07 });
    },
    // Corta, no golpea: metal fino encima y poco cuerpo.
    hit(play, e) {
      const at = e.pos;
      const light = e.power === 'ligero';
      play('blade', { at, gain: light ? 0.6 : 0.9, rate: light ? 1.5 : 1.15 });
      play('snap', { at, gain: light ? 0.35 : 0.6, rate: 1.5 });
      play('thump', { at, gain: light ? 0.4 : 0.8, rate: 1.15 });
      if (light) return;
      play('boom', { at, gain: 0.4, rate: 1.35 });
      if (e.power === 'devastador') play('bigToll', { at, rate: 1.6 });
    },
  },
  ultima: {
    draw: 'tambor',
    cast: { name: 'disparo', gain: 0.8, rate: 1.15 },
    // El estampido lo pone cada bala (`gunshot`), no el gesto.
    swing: (play, e) => void (e.attack === 'rlaunch' || e.attack === 'rrelift' ? play('whooshL', { rate: 1.3 }) : undefined),
    hit(play, e) {
      const at = e.pos;
      const light = e.power === 'ligero';
      play('thump', { at, gain: light ? 0.5 : 0.9, rate: 1.1 });
      play('crack', { at, gain: light ? 0.55 : 0.85, rate: 1.25 });
      if (light) return;
      play('boom', { at, gain: 0.45, rate: 1.2 });
      if (e.power === 'devastador') play('bigToll', { at, rate: 1.7 });
    },
  },
};
