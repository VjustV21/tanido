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
export type Voice = 'bombo' | 'parche' | 'bajo' | 'chapa' | 'cuerda' | 'coro' | 'campana' | 'toque' | 'pizz' | 'fuelle' | 'silbo' | 'palma'
  | 'pico' | 'tarareo' | 'piano' | 'arco' | 'shami' | 'clave' | 'metal' | 'timbal';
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

/** Una partitura: tempo, notas y armonía. Todas comparten las siete capas, así que el juego las mezcla igual. */
export interface Score {
  stepSeconds: number;
  notesAt: (step: number) => Note[];
  chordAt: (step: number) => readonly number[];
  hitNote: (step: number, n: number) => number;
}
export const COMBAT: Score = { stepSeconds: STEP_SECONDS, notesAt, chordAt, hitNote };

const climb = (chords: (step: number) => readonly number[]) => (step: number, n: number): number => {
  const c = chords(step);
  return c[(n % 6) % 3]! + 12 * Math.floor((n % 6) / 3);
};
const wrap = (step: number, n: number): number => ((step % n) + n) % n;

/** Paseo por el barrio: casi nada, a 66. Una nota de campana que llega tarde y un coro que respira. */
const WALK_CHORDS: readonly (readonly number[])[] = [[0, 3, 7], [-4, 0, 3], [-7, 0, 5], [-5, -2, 2]];
const WALK_BELL: readonly [bar: number, step: number, degree: number, octave: number][] = [[0, 6, 2, 1], [1, 9, 1, 1], [2, 3, 0, 2], [2, 11, 2, 1], [3, 7, 1, 1]];
const walkChord = (step: number): readonly number[] => WALK_CHORDS[Math.floor(wrap(step, 64) / 16)]!;
export const WALK: Score = {
  stepSeconds: 60 / 66 / 4,
  chordAt: walkChord,
  hitNote: climb(walkChord),
  notesAt: (step) => {
    const s = wrap(step, 64);
    const bar = Math.floor(s / 16);
    const i = s % 16;
    const chord = walkChord(step);
    const out: Note[] = [];
    if (i === 0) for (const n of chord) out.push({ layer: 0, voice: 'coro', semi: n, gain: 0.42 });
    if (i === 0) out.push({ layer: 0, voice: 'bajo', semi: chord[0]!, gain: 0.35 });
    if ([2, 5, 8, 12].includes(i)) out.push({ layer: 0, voice: 'cuerda', semi: chord[(i + bar) % 3]! + 12, gain: 0.4 });
    for (const [b, st, d, o] of WALK_BELL) if (b === bar && st === i) out.push({ layer: 0, voice: 'campana', semi: chord[d]! + 12 * o, gain: 0.4 });
    return out;
  },
};

/** El Campanero Hueco: compás de doce a 144, con su campana doblando en cada entrada y el bajo cojeando detrás. */
const DUEL_BAR = 12;
const DUEL_CHORDS: readonly (readonly number[])[] = [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-2, 1, 5], [-4, 0, 3], [-7, -4, 0], [1, 5, 8], [-1, 2, 5]];
const DUEL_STEPS = DUEL_BAR * DUEL_CHORDS.length;
const DUEL_LEAD: readonly [bar: number, step: number, degree: number, octave: number][] = [
  [0, 0, 0, 2], [0, 6, 2, 1], [1, 0, 1, 1], [1, 3, 2, 1], [1, 9, 1, 1], [2, 0, 0, 2], [2, 9, 1, 2], [3, 0, 2, 1], [3, 6, 1, 1],
  [4, 0, 2, 1], [4, 6, 1, 1], [4, 9, 2, 1], [5, 0, 2, 1], [5, 6, 0, 2], [6, 0, 1, 1], [6, 3, 2, 1], [6, 6, 0, 2], [7, 0, 2, 1], [7, 6, 1, 1], [7, 9, 0, 1],
];
const duelChord = (step: number): readonly number[] => DUEL_CHORDS[Math.floor(wrap(step, DUEL_STEPS) / DUEL_BAR)]!;
export const BOSS: Score = {
  stepSeconds: 60 / 144 / 3,
  chordAt: duelChord,
  hitNote: climb(duelChord),
  notesAt: (step) => {
    const s = wrap(step, DUEL_STEPS);
    const bar = Math.floor(s / DUEL_BAR);
    const i = s % DUEL_BAR;
    const chord = duelChord(step);
    const out: Note[] = [];
    const add = (layer: number, voice: Voice, semi: number, gain: number): void => void out.push({ layer, voice, semi, gain });
    // Fondo: el doble de la campana y un pulso que nunca cae donde se espera.
    if (i === 0) add(0, 'toque', chord[0]!, 0.75);
    if (i === 0 || i === 7) add(0, 'bombo', 0, i === 0 ? 0.95 : 0.6);
    if ([0, 3, 5, 6, 9, 11].includes(i)) add(1, 'bajo', chord[0]!, i % 6 === 0 ? 1 : 0.62);
    if (i === 3 || i === 9) add(2, 'parche', 0, 0.85);
    if (i === 10 || (bar === 7 && i >= 6)) add(2, 'parche', i - 10, 0.4);
    add(3, 'cuerda', chord[[0, 1, 2, 1, 2, 0][i % 6]!]! + 12, i % 3 === 0 ? 0.7 : 0.42);
    if (i % 3 === 0) add(3, 'chapa', 0, i % 6 === 3 ? 0.65 : 0.3);
    if (i === 0) for (const n of chord) add(4, 'coro', n + 12, 0.6);
    if (i === 6) add(4, 'bombo', 0, 0.4);
    for (const [b, st, d, o] of DUEL_LEAD) if (b === bar && st === i) add(5, 'campana', chord[d]! + 12 * o, 0.8);
    if (i % 6 === 0) add(6, 'toque', chord[0]! + (i ? 12 : 0), i ? 0.5 : 1);
    if (i % 3 === 2) add(6, 'cuerda', chord[(i + bar) % 3]! + 24, 0.5);
    return out;
  },
};

/** Paseo por La Colmena: una nana de tres por cuatro a 58, que se queda siempre sin la última nota. */
const HIVE_CHORDS: readonly (readonly number[])[] = [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [0, 3, 7]];
const HIVE_BELL: readonly [bar: number, step: number, degree: number, octave: number][] = [[0, 0, 2, 1], [0, 8, 1, 1], [1, 0, 2, 1], [1, 4, 1, 1], [1, 8, 0, 1], [2, 0, 2, 1], [2, 8, 1, 1]];
const hiveChord = (step: number): readonly number[] => HIVE_CHORDS[Math.floor(wrap(step, 48) / 12)]!;
export const HIVE: Score = {
  stepSeconds: 60 / 58 / 4,
  chordAt: hiveChord,
  hitNote: climb(hiveChord),
  notesAt: (step) => {
    const s = wrap(step, 48);
    const [bar, i, chord] = [Math.floor(s / 12), s % 12, hiveChord(step)];
    const out: Note[] = [];
    if (i === 0) for (const n of chord) out.push({ layer: 0, voice: 'coro', semi: n + 12, gain: 0.34 });
    if (i === 0) out.push({ layer: 0, voice: 'bajo', semi: chord[0]!, gain: 0.32 });
    if (i === 4 || i === 8) out.push({ layer: 0, voice: 'cuerda', semi: chord[i / 4]! + 12, gain: 0.38 });
    for (const [b, st, d, o] of HIVE_BELL) if (b === bar && st === i) out.push({ layer: 0, voice: 'campana', semi: chord[d]! + 12 * o, gain: 0.36 });
    return out;
  },
};

/** La Madre de Cera: la misma nana, a 138 y sin dejar dormir a nadie. Tres por cuatro con el segundo tiempo empujado. */
const MOTHER_BAR = 12;
const MOTHER_CHORDS: readonly (readonly number[])[] = [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [0, 3, 7], [-7, -4, 0], [-4, 0, 3], [1, 5, 8], [-5, -1, 2]];
const MOTHER_STEPS = MOTHER_BAR * MOTHER_CHORDS.length;
const MOTHER_LEAD: readonly [bar: number, step: number, degree: number, octave: number][] = [
  [0, 0, 2, 1], [0, 8, 1, 1], [1, 0, 2, 1], [1, 4, 1, 1], [1, 8, 0, 1], [2, 0, 2, 1], [2, 8, 1, 1], [3, 0, 0, 2], [3, 6, 2, 1],
  [4, 0, 2, 1], [4, 8, 1, 1], [5, 0, 2, 1], [5, 4, 1, 1], [5, 8, 0, 1], [6, 0, 2, 1], [6, 6, 1, 1], [6, 10, 0, 1], [7, 0, 1, 1], [7, 8, 2, 1],
];
const motherChord = (step: number): readonly number[] => MOTHER_CHORDS[Math.floor(wrap(step, MOTHER_STEPS) / MOTHER_BAR)]!;
export const MOTHER: Score = {
  stepSeconds: 60 / 138 / 4,
  chordAt: motherChord,
  hitNote: climb(motherChord),
  notesAt: (step) => {
    const s = wrap(step, MOTHER_STEPS);
    const [bar, i, chord] = [Math.floor(s / MOTHER_BAR), s % MOTHER_BAR, motherChord(step)];
    const out: Note[] = [];
    const add = (layer: number, voice: Voice, semi: number, gain: number): void => void out.push({ layer, voice, semi, gain });
    if (i === 0) add(0, 'bombo', 0, 1);
    if (i === 7) add(0, 'bombo', 0, 0.5);
    if (i === 4 || i === 8) add(0, 'cuerda', chord[i / 4]! + 12, 0.6);
    if ([0, 3, 7, 10].includes(i)) add(1, 'bajo', chord[0]!, i ? 0.66 : 1);
    if (i === 4 || i === 8) add(2, 'parche', i === 8 ? -5 : 0, i === 8 ? 0.55 : 0.85);
    if (bar === 7 && i > 8) add(2, 'parche', i - 9, 0.5);
    add(3, 'cuerda', chord[[0, 1, 2, 1][i % 4]!]! + 24, i % 4 === 0 ? 0.55 : 0.34);
    if (i % 2 === 0) add(3, 'chapa', 0, i % 4 === 2 ? 0.55 : 0.3);
    if (i === 0) for (const n of chord) add(4, 'coro', n + 12, 0.7);
    if (i === 2 || i === 6) add(4, 'bombo', 0, 0.32);
    for (const [b, st, d, o] of MOTHER_LEAD) if (b === bar && st === i) add(5, 'campana', chord[d]! + 12 * o, 0.8);
    if (i === 0 || i === 8) add(6, 'toque', chord[0]! + (i ? 12 : 0), i ? 0.5 : 1);
    if (i % 2 === 1) add(6, 'cuerda', chord[(i + bar) % 3]! + 24, 0.45);
    return out;
  },
};

/** Lo que suena en cada región al pasear y en su duelo. */
export const REGION_SCORES: Record<string, { walk: Score; duel: Score; fight?: Score }> = { caida: { walk: WALK, duel: BOSS }, colmena: { walk: HIVE, duel: MOTHER } };
