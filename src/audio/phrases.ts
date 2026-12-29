import { STEP_SECONDS } from './score';

/** Lo que toca el saxofón, como datos: sin Web Audio y comprobable. Todas las frases son originales. */
export interface Note {
  /** Segundos desde el arranque de la frase; negativo, antes del contacto. */
  at: number;
  midi: number;
  len: number;
  gain: number;
  /** Semitonos desde los que llega y a los que cae al soltarla. */
  from?: number;
  fall?: number;
}
/** [ms desde el contacto, grado sobre el acorde, ms, volumen, desde, caída]. Grado 0 = fundamental en La3. */
type Raw = readonly [at: number, degree: number, len: number, gain: number, from?: number, fall?: number];

const LINES: Readonly<Record<string, readonly (readonly Raw[])[]>> = {
  // Las cuatro de la cadena se contestan: dos preguntas, la aguda y la grave que cierra.
  v1: [[[0, 2, 210, 0.85, -1]], [[0, 1, 90, 0.7], [80, 2, 170, 0.85]]],
  v2: [[[0, 3, 210, 0.9, -1]], [[0, 4, 90, 0.75], [80, 3, 170, 0.85]]],
  v3: [[[0, 5, 300, 1, -2, -1]], [[-40, 4, 70, 0.6], [15, 5, 280, 1, 0, -1]]],
  v4: [[[0, -1, 460, 1.25, 1, -3]], [[0, 0, 100, 1], [90, -2, 400, 1.25, 1, -2]]],
  vsoplo: [[[0, 0, 150, 1.3, 3, -6]]],
  vh1: [[[0, -3, 520, 1.35, 2, -1]]],
  vh2: [[[-90, 0, 90, 0.8], [0, -3, 700, 1.45, 3, -2]]],
  vlh: [[[-120, 1, 55, 0.6], [-75, 2, 55, 0.7], [-35, 3, 50, 0.8], [0, 5, 360, 1.15, -2, -2]]],
  vllh: [[[0, 4, 80, 0.9], [65, 3, 70, 0.7], [130, 5, 80, 0.95], [195, 4, 80, 0.75], [280, 6, 340, 1.15, -1, -3]]],
  vlaunch: [[[-110, 0, 60, 0.65], [-65, 1, 60, 0.72], [-20, 2, 60, 0.8], [25, 3, 60, 0.88], [70, 4, 60, 0.95], [115, 5, 60, 1], [160, 6, 330, 1.05, -2]]],
  vdodge: [[[0, 4, 70, 0.85], [55, 2, 70, 0.8], [110, 3, 200, 0.9, -1]]],
  vcontra: [[[-100, 0, 60, 0.9], [-50, 2, 55, 1], [0, 5, 620, 1.4, -3, -3]]],
  vrel: [[[-45, 6, 55, 0.85], [0, 5, 60, 0.95], [50, 4, 60, 0.9], [100, 3, 60, 0.85], [150, 1, 260, 1, 0, -1]]],
  va1: [[[0, 6, 60, 0.85], [55, 5, 60, 0.8], [110, 4, 150, 0.8]], [[0, 5, 60, 0.85], [55, 6, 60, 0.8], [110, 5, 150, 0.8]]],
  va2: [[[0, 4, 50, 0.8], [45, 5, 50, 0.85], [90, 6, 60, 0.9], [140, 5, 50, 0.85], [185, 4, 50, 0.8], [230, 3, 180, 0.9]]],
  va3: [[[-130, 3, 45, 0.7], [-90, 4, 45, 0.8], [-50, 5, 45, 0.9], [0, 6, 90, 1.1], [80, 3, 60, 1], [130, 0, 320, 1.2, 0, -4]]],
  vrelift: [[[-60, 1, 50, 0.7], [-20, 2, 50, 0.78], [20, 3, 50, 0.86], [60, 4, 50, 0.92], [100, 5, 50, 1], [140, 6, 240, 1, -1]]],
  vpica: [[[-100, 4, 70, 0.9], [-40, 1, 50, 1], [0, -3, 480, 1.35, 5, -2]]],
  varel: [[[0, 2, 60, 0.85], [50, 4, 60, 0.95], [100, 6, 240, 1, -2]]],
};

const LOW = 45;
const HIGH = 81;
const fit = (m: number): number => {
  while (m > HIGH) m -= 12;
  while (m < LOW) m += 12;
  return m;
};
export const degree = (chord: readonly number[], d: number): number => fit(57 + chord[((d % 3) + 3) % 3]! + 12 * Math.floor(d / 3));

/**
 * Frase de un ataque en el acorde que suena. Nunca sale igual dos veces, y con la Resonancia se adorna:
 * primero una apoyatura, luego una respuesta al final. El contacto no se mueve jamás.
 */
export function phraseOf(id: string, chord: readonly number[], rank: number, rnd: () => number): Note[] {
  const options = LINES[id];
  if (!options) return [];
  const raw = options[Math.floor(rnd() * options.length)]!;
  const out: Note[] = raw.map(([at, d, len, gain, from, fall]) => ({
    at: at / 1000, midi: degree(chord, d), len: (len / 1000) * (0.92 + rnd() * 0.2), gain: gain * (0.9 + rnd() * 0.16), ...(from && { from }), ...(fall && { fall }),
  }));
  const first = out[0]!;
  const last = out[out.length - 1]!;
  const [, lastDegree] = raw[raw.length - 1]!;
  if (rank >= 2 && rnd() < 0.35 + rank * 0.1 && raw.length < 4) {
    out.unshift({ at: first.at - 0.048, midi: degree(chord, raw[0]![1] - 1), len: 0.05, gain: first.gain * 0.55 });
    delete first.from;
  }
  if (rank >= 3 && last.len < 0.4) {
    const t = last.at + last.len * 0.8;
    out.push({ at: t, midi: degree(chord, lastDegree + 1), len: 0.07, gain: 0.6 }, { at: t + 0.065, midi: degree(chord, lastDegree), len: 0.16, gain: 0.55 });
    if (rank >= 5) out.push({ at: t + 0.13, midi: degree(chord, lastDegree + 2), len: 0.22, gain: 0.6 });
  }
  return out;
}

/** Nota larga: la que sirve también al acorde que viene, para no quedarse fuera a medio sostener. */
export function longNote(now: readonly number[], next: readonly number[]): number {
  for (const d of [2, 1, 3, 4]) {
    const m = degree(now, d);
    if (next.some((n) => (((57 + n - m) % 12) + 12) % 12 === 0)) return m;
  }
  return degree(now, 2);
}

/** Acorde de la detonación: una voz por sello, y con tres se cierra. */
export const CHORD_OF_SEALS = [[2, 4], [0, 2, 4], [-3, 1, 3, 5]] as const;

/** Repique: cuatro compases, [semicorchea, grado, semicorcheas que dura, volumen]. */
const RINGING: readonly (readonly [number, number, number, number])[] = [
  [0, 2, 5, 1], [6, 3, 2, 0.8], [8, 4, 3, 0.9], [11, 3, 4, 0.85],
  [16, 1, 3, 0.85], [19, 2, 3, 0.9], [22, 4, 8, 1],
  [32, 5, 3, 1], [35, 4, 3, 0.9], [38, 5, 2, 0.9], [40, 6, 6, 1.05], [46, 5, 2, 0.8],
  [48, 4, 3, 0.95], [51, 3, 3, 0.85], [54, 1, 2, 0.8], [56, 2, 9, 1.05],
];
export function ringingPhrase(chordIn: (seconds: number) => readonly number[], start: number): Note[] {
  return RINGING.map(([s, d, len, gain]) => {
    const at = start + s * STEP_SECONDS;
    return { at, midi: degree(chordIn(at + 0.02), d), len: len * STEP_SECONDS * 0.94, gain, ...(len > 4 && { from: -1 }) };
  });
}

/** Lluvia de Notas: sube a trompicones por el acorde y se queda arriba, llamando. [ms, grado, ms, volumen, desde]. */
const CALL: readonly (readonly [number, number, number, number, number?])[] = [
  [170, -1, 190, 1, 2], [350, 1, 70, 0.75], [420, 2, 70, 0.8], [490, 4, 150, 0.95], [650, 3, 70, 0.75], [720, 5, 110, 0.95], [840, 6, 420, 1.15, -3],
];
export const rainCall = (chordIn: (seconds: number) => readonly number[]): Note[] =>
  CALL.map(([ms, d, len, gain, from]) => ({ at: ms / 1000, midi: degree(chordIn(ms / 1000 + 0.02), d), len: len / 1000, gain, ...(from && { from }) }));
/** Lo que canta cada meteorito al caer: entre los veinticuatro hacen una melodía de ocho en ocho. */
const DROPS = [2, 4, 3, 5, 4, 2, 3, 1, 2, 4, 5, 6, 5, 3, 4, 2, 1, 3, 2, 4, 5, 4, 6, 5] as const;
export const rainNote = (chord: readonly number[], n: number): Note => ({ at: 0, midi: degree(chord, DROPS[n % DROPS.length]!), len: n % 8 === 7 ? 0.42 : 0.24, gain: n % 4 ? 0.8 : 0.95, from: -1 });
/** El último: el acorde entero, en lo más hondo del instrumento. */
export const rainChord = (chord: readonly number[]): Note[] => [-3, -2, -1, 1].map((d) => ({ at: 0, midi: degree(chord, d), len: 1.7, gain: 1, from: 1, fall: -3 }));

/** Presentación, en La menor: pregunta, sube y se queda abajo. Va con los gestos de `GREETING`. */
export const GREETING_LINE: readonly Note[] = [
  { at: 0.62, midi: 69, len: 0.36, gain: 0.95, from: -1 }, { at: 0.96, midi: 72, len: 0.2, gain: 0.8 }, { at: 1.14, midi: 71, len: 0.2, gain: 0.75 }, { at: 1.32, midi: 64, len: 0.42, gain: 0.9 },
  { at: 1.78, midi: 69, len: 0.16, gain: 0.8 }, { at: 1.93, midi: 72, len: 0.16, gain: 0.9 }, { at: 2.08, midi: 76, len: 0.68, gain: 1.05, from: -2 },
  { at: 2.74, midi: 74, len: 0.2, gain: 0.85 }, { at: 2.92, midi: 70, len: 0.32, gain: 0.85 }, { at: 3.24, midi: 57, len: 0.95, gain: 1.05, from: 2 },
];
export const GREETING_SECONDS = 4.4;
/** Al señalarlo en el selector: dos notas y ya. */
export const CALL_LINE: readonly Note[] = [{ at: 0, midi: 64, len: 0.11, gain: 0.85 }, { at: 0.11, midi: 72, len: 0.3, gain: 1, from: -2, fall: -1 }];
export const PLAYED = Object.keys(LINES);
