/**
 * La partitura: datos puros, sin Web Audio. Ocho compases de 4/4 a 126, en semicorcheas.
 * Cada rango de Resonancia añade una capa; todas comparten armonía, así que entran cuando quieran.
 */
export const BPM = 126;
export const STEPS_PER_BAR = 16;
export const BARS = 8;
export const STEPS = STEPS_PER_BAR * BARS;
export const STEP_SECONDS = 60 / BPM / 4;

/** 0 fondo de combate · 1..5 un rango cada una · 6 solo en Repique. */
export const LAYERS = 7;
export type Voice = 'bombo' | 'parche' | 'bajo' | 'chapa' | 'cuerda' | 'coro' | 'campana' | 'toque';
export interface Note {
  layer: number;
  voice: Voice;
  /** Semitonos sobre La. */
  semi: number;
  gain: number;
}

/** La menor con el Si bemol de paso: grave y sin resolver, como la campana. */
const CHORDS: readonly (readonly [root: number, ...rest: number[]])[] = [
  [0, 3, 7], [0, 3, 7], [-4, 0, 3], [-4, 0, 3], [-7, -4, 0], [-7, -4, 0], [1, 5, 8], [-5, -1, 2],
];
/** Acento 3+3+2+3+3+2: empuja sin ser una marcha. */
const ACCENTS = [0, 3, 6, 8, 11, 14];
const ARP = [0, 2, 1, 2, 0, 1, 2, 1, 0, 2, 1, 2, 0, 2, 1, 2];
/** Melodía de la capa más alta: [compás, paso, grado del acorde, octava]. */
const LEAD: readonly [number, number, number, number][] = [
  [0, 0, 2, 1], [0, 6, 1, 1], [0, 11, 0, 1], [1, 3, 1, 1], [1, 8, 2, 1], [2, 0, 2, 1], [2, 6, 1, 1], [3, 0, 2, 1], [3, 8, 1, 1],
  [4, 0, 2, 1], [4, 6, 2, 1], [4, 11, 1, 1], [5, 3, 2, 1], [5, 8, 0, 2], [6, 0, 2, 1], [6, 6, 1, 1], [6, 11, 2, 1], [7, 0, 2, 1], [7, 6, 1, 1], [7, 11, 2, 1],
];

export function notesAt(step: number): Note[] {
  const s = ((step % STEPS) + STEPS) % STEPS;
  const bar = Math.floor(s / STEPS_PER_BAR);
  const i = s % STEPS_PER_BAR;
  const chord = CHORDS[bar]!;
  const out: Note[] = [];
  const add = (layer: number, voice: Voice, semi: number, gain: number): void => void out.push({ layer, voice, semi, gain });

  if (i === 0) add(0, 'bombo', 0, 0.9);
  if (i === 8) add(0, 'bombo', 0, 0.55);
  if (i === 14 && bar % 2 === 1) add(0, 'bombo', 0, 0.4);

  if (ACCENTS.includes(i)) add(1, 'bajo', chord[0], i === 0 ? 1 : 0.7);
  if (bar % 4 === 3 && i === 15) add(1, 'bajo', chord[0] + 12, 0.5);

  if (i === 4 || i === 12) add(2, 'parche', 0, 0.9);
  if (ACCENTS.includes(i) && i !== 0) add(2, 'parche', -5, 0.35);
  if (bar === 7 && i >= 12) add(2, 'parche', i - 12, 0.6);

  add(3, 'cuerda', chord[ARP[i]!]! + 12, i % 4 === 0 ? 0.75 : 0.45);
  if (i % 2 === 0) add(3, 'chapa', 0, i % 4 === 2 ? 0.7 : 0.35);

  if (i === 0) for (const n of chord) add(4, 'coro', n + 12, 0.6);
  if (i % 4 === 2) add(4, 'bombo', 0, 0.35);

  for (const [b, st, deg, oct] of LEAD) if (b === bar && st === i) add(5, 'campana', chord[deg]! + 12 * oct, 0.8);

  if (i === 0 || i === 8) add(6, 'toque', chord[0] + (i === 0 ? 0 : 12), i === 0 ? 1 : 0.6);
  if (i % 2 === 1) add(6, 'cuerda', chord[ARP[(i + 3) % 16]!]! + 24, 0.5);
  return out;
}

/** Volumen de cada capa para un estado de juego. */
export function mix(rank: number, fighting: boolean, repique: boolean): number[] {
  const on = (l: number): boolean => (l === 0 ? fighting || rank > 0 : l === 6 ? repique : repique || rank >= l);
  return Array.from({ length: LAYERS }, (_, l) => (on(l) ? 1 : 0));
}

/** Acorde que suena en un paso, en semitonos sobre La. */
export const chordAt = (step: number): readonly number[] => CHORDS[Math.floor((((step % STEPS) + STEPS) % STEPS) / STEPS_PER_BAR)]!;

/** Nota de la escala para el golpe número `n` de una racha: sube por el acorde que esté sonando. */
export function hitNote(step: number, n: number): number {
  const chord = chordAt(step);
  const k = n % 6;
  return chord[k % 3]! + 12 * Math.floor(k / 3);
}
