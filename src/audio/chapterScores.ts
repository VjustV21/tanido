import { type Note, type Score, type Voice } from './score';

/**
 * Partituras de los capítulos de personaje, escritas como se escribe una caja de ritmos.
 * Cada parte: capa, instrumento, dibujo y volumen. En el dibujo, un signo por paso:
 * `.` nada · `0 1 2` ese grado del acorde · `a b c` lo mismo una octava arriba · `A B C` dos · `x` sin afinar.
 * Un dibujo puede durar varios compases: se repite por su cuenta.
 */
type Part = readonly [layer: number, voice: Voice, pattern: string, gain: number, octave?: number];
interface Sheet {
  bpm: number;
  /** Pasos por compás y por tiempo. */
  bar: number;
  beat: number;
  chords: readonly (readonly number[])[];
  parts: readonly Part[];
  /** Melodía: [compás, paso, semitonos sobre La, volumen]. */
  tune?: { layer: number; voice: Voice; notes: readonly (readonly [bar: number, step: number, semi: number, gain?: number])[] };
}
const SIGNS: Record<string, readonly [degree: number, octave: number]> = { 0: [0, 0], 1: [1, 0], 2: [2, 0], a: [0, 1], b: [1, 1], c: [2, 1], A: [0, 2], B: [1, 2], C: [2, 2] };

function compose(s: Sheet): Score {
  const total = s.bar * s.chords.length;
  const parts = s.parts.map(([layer, voice, pattern, gain, octave = 0]) => ({ layer, voice, gain, octave, signs: pattern.replace(/[\s|]/g, '') }));
  const at = (step: number): number => ((step % total) + total) % total;
  const chordAt = (step: number): readonly number[] => s.chords[Math.floor(at(step) / s.bar)]!;
  return {
    stepSeconds: 60 / s.bpm / s.beat,
    chordAt,
    hitNote: (step, n) => chordAt(step)[(n % 6) % 3]! + 12 * Math.floor((n % 6) / 3),
    notesAt: (step) => {
      const k = at(step);
      const chord = chordAt(k);
      const out: Note[] = [];
      for (const p of parts) {
        const sign = p.signs[k % p.signs.length]!;
        if (sign === '.') continue;
        const hit = SIGNS[sign];
        out.push({ layer: p.layer, voice: p.voice, semi: hit ? chord[hit[0]]! + 12 * (hit[1] + p.octave) : 0, gain: p.gain });
      }
      if (s.tune) for (const [b, i, semi, gain = 0.8] of s.tune.notes) if (b * s.bar + i === k) out.push({ layer: s.tune.layer, voice: s.tune.voice, semi, gain });
      return out;
    },
  };
}
export interface PlaceScores { walk: Score; duel: Score; fight?: Score }

// ─── Los tejados: vals de patio ────────────────────────────────────────────────
// La mayor con aire de pueblo: pizzicato, fuelle y palmas. A la hora de la siesta, a media voz.
const PATIO = [[0, 4, 7], [0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7], [9, 12, 16], [2, 5, 9], [7, 11, 14]] as const;
const TEJADOS: PlaceScores = {
  walk: compose({
    bpm: 104, bar: 6, beat: 2, chords: PATIO,
    parts: [[0, 'pizz', '0..... 2.....', 0.5, -1], [0, 'pizz', '..1.2. ..2.1.', 0.3], [0, 'fuelle', '0.....', 0.16], [0, 'fuelle', '1.....', 0.12]],
    tune: { layer: 0, voice: 'silbo', notes: [[0, 0, 16, 0.4], [0, 4, 19, 0.35], [1, 0, 16, 0.4], [2, 0, 21, 0.4], [2, 4, 19, 0.3], [3, 0, 18, 0.4], [4, 0, 16, 0.4], [4, 3, 14, 0.3], [4, 4, 12, 0.35], [5, 0, 16, 0.4], [6, 0, 14, 0.4], [6, 4, 17, 0.3], [7, 0, 11, 0.4]] },
  }),
  fight: compose({
    bpm: 168, bar: 6, beat: 2, chords: PATIO,
    parts: [
      [0, 'bombo', 'x.....', 0.8], [0, 'palma', '..x.x.', 0.5], [1, 'bajo', '0..0.. 0...2.', 0.8], [2, 'palma', '.xx.xx', 0.45], [2, 'parche', '..x..x', 0.4],
      [3, 'pizz', '0a1b2a 2b1a0b', 0.5], [4, 'fuelle', '0.1.2.', 0.3], [4, 'fuelle', '..2...', 0.25], [6, 'campana', 'a..b..', 0.5], [6, 'palma', 'xxxxxx', 0.4],
    ],
    tune: { layer: 5, voice: 'silbo', notes: [[0, 0, 28], [0, 3, 31], [1, 0, 28], [1, 4, 24], [2, 0, 33], [2, 2, 31], [2, 4, 29], [3, 0, 30], [4, 0, 28], [4, 2, 26], [4, 4, 24], [5, 0, 28], [5, 3, 33], [6, 0, 29], [6, 2, 26], [6, 4, 29], [7, 0, 31], [7, 3, 35]] },
  }),
  // La Marquesa: un pasodoble muy digno, al que se le van los pies. En menor hasta que le pisan la cola.
  duel: compose({
    bpm: 138, bar: 8, beat: 4, chords: [[0, 3, 7], [0, 3, 7], [-2, 2, 5], [-2, 2, 5], [-4, 0, 3], [-4, 0, 3], [-5, -1, 2], [-5, -1, 2]],
    parts: [
      [0, 'bombo', 'x...x...', 0.9], [0, 'fuelle', '..1...1.', 0.42], [0, 'fuelle', '..2...2.', 0.36], [1, 'bajo', '0...2..0', 0.9], [2, 'parche', '..x...x. ..x..xxx', 0.6],
      [3, 'pizz', 'a.bca.cb', 0.55], [3, 'chapa', 'x.x.x.x.', 0.4], [4, 'fuelle', '0.......', 0.45, 1], [4, 'palma', '..x...xx', 0.5], [6, 'toque', '0.......', 0.9], [6, 'pizz', '.C.B.A.B', 0.45],
    ],
    tune: { layer: 5, voice: 'silbo', notes: [[0, 0, 24], [0, 3, 27], [0, 4, 26], [0, 6, 24], [1, 0, 31], [1, 6, 29], [2, 0, 26], [2, 3, 29], [2, 4, 27], [2, 6, 26], [3, 0, 22], [4, 0, 24], [4, 3, 27], [4, 4, 26], [4, 6, 24], [5, 0, 32], [5, 4, 31], [6, 0, 31], [6, 2, 30], [6, 4, 31], [6, 6, 26], [7, 0, 28], [7, 4, 31]] },
  }),
};

// ─── La mina: canto de trabajo ─────────────────────────────────────────────────
// Re dórico, a compás de pico: uno golpea y los demás tararean. El jefe trae el mismo canto, a hombros.
const TURNO = [[5, 8, 12], [5, 8, 12], [3, 7, 10], [5, 8, 12], [1, 5, 8], [3, 7, 10], [0, 3, 7], [5, 8, 12]] as const;
const MINA: PlaceScores = {
  walk: compose({
    bpm: 58, bar: 8, beat: 2, chords: TURNO,
    parts: [[0, 'pico', 'x.....x. x.......', 0.3], [0, 'tarareo', '0.......', 0.32, -1], [0, 'bajo', '0.......', 0.3], [0, 'bombo', 'x.......', 0.34]],
    tune: { layer: 0, voice: 'tarareo', notes: [[0, 2, 12, 0.3], [0, 6, 15, 0.26], [1, 0, 17, 0.32], [2, 2, 15, 0.3], [2, 6, 10, 0.24], [3, 0, 12, 0.32], [4, 2, 13, 0.3], [4, 6, 17, 0.24], [5, 0, 15, 0.32], [6, 2, 12, 0.28], [6, 6, 10, 0.24], [7, 0, 5, 0.34]] },
  }),
  fight: compose({
    bpm: 112, bar: 12, beat: 3, chords: TURNO,
    parts: [
      [0, 'bombo', 'x.....x.....', 0.9], [0, 'pico', '...x.....x..', 0.6], [1, 'bajo', '0..0.00..2.0', 0.85], [2, 'parche', '...x..x.xx.x', 0.6], [2, 'chapa', 'x.xx.xx.xx.x', 0.4],
      [3, 'cuerda', '0.12.10.12.a', 0.55], [4, 'tarareo', '0.....2.....', 0.6], [4, 'tarareo', '1...........', 0.5], [6, 'campana', '0.....a.....', 0.6], [6, 'pico', 'x.xx.xx.xx.x', 0.5],
    ],
    tune: { layer: 5, voice: 'metal', notes: [[0, 0, 17], [0, 6, 20], [1, 0, 24], [1, 9, 22], [2, 0, 22], [2, 6, 19], [3, 0, 17], [4, 0, 20], [4, 6, 17], [5, 0, 19], [5, 6, 22], [6, 0, 24], [6, 6, 19], [7, 0, 17]] },
  }),
  duel: compose({
    bpm: 92, bar: 16, beat: 4, chords: [[5, 8, 12], [5, 8, 12], [1, 5, 8], [3, 7, 10], [5, 8, 12], [-2, 1, 5], [0, 4, 7], [0, 4, 7]],
    parts: [
      [0, 'timbal', '0.....0...0.....', 0.9, -1], [0, 'pico', '....x.......x...', 0.8], [1, 'bajo', '0.0...0...0.0...', 1], [2, 'bombo', 'x..x..x.x..x..x.', 0.7], [2, 'parche', '....x.......x.xx', 0.7],
      [3, 'cuerda', '0.0.1.0.2.0.1.a.', 0.6, -1], [4, 'tarareo', '0.......2.......', 0.8, -1], [4, 'coro', '1...............', 0.7], [6, 'toque', '0...............', 0.9], [6, 'timbal', '..0...0...0.0.00', 0.5],
    ],
    tune: { layer: 5, voice: 'metal', notes: [[0, 0, 12], [0, 6, 17], [0, 8, 20], [1, 0, 19], [1, 8, 17], [2, 0, 13], [2, 6, 17], [2, 8, 20], [3, 0, 22], [3, 8, 19], [4, 0, 24], [4, 6, 20], [4, 8, 17], [5, 0, 22], [5, 8, 17], [6, 0, 19], [6, 8, 16], [7, 0, 24], [7, 8, 23]] },
  }),
};

// ─── El teatro: vals ─────────────────────────────────────────────────────────
// Fa menor, a tres. En el paseo, un piano solo que nunca llega a la última nota; en los combates, la orquesta entera.
const VALS = [[-4, 3, 8], [-4, 3, 8], [1, 5, 8], [1, 5, 8], [3, 7, 10], [3, 7, 10], [0, 3, 8], [0, 4, 7]] as const;
const TEATRO: PlaceScores = {
  walk: compose({
    bpm: 84, bar: 12, beat: 4, chords: [...VALS, [-4, 3, 8], [-2, 1, 5], [1, 5, 8], [3, 8, 11], [-4, 0, 3], [1, 5, 8], [0, 4, 7], [0, 4, 7]],
    parts: [[0, 'piano', '0...........', 0.5, -1], [0, 'piano', '....1...1...', 0.24], [0, 'piano', '....2...2...', 0.22], [0, 'arco', '0...........', 0.14]],
    tune: { layer: 0, voice: 'piano', notes: [[0, 4, 15, 0.42], [0, 8, 20, 0.4], [1, 0, 19, 0.5], [2, 4, 17, 0.4], [2, 8, 20, 0.36], [3, 0, 24, 0.5], [4, 0, 22, 0.44], [4, 8, 19, 0.36], [5, 0, 15, 0.42], [6, 0, 20, 0.44], [6, 8, 15, 0.34], [7, 0, 16, 0.42], [8, 4, 20, 0.42], [8, 8, 24, 0.42], [9, 0, 25, 0.5], [9, 8, 22, 0.36], [10, 0, 20, 0.44], [10, 8, 17, 0.36], [11, 0, 23, 0.46], [12, 0, 24, 0.44], [12, 8, 20, 0.36], [13, 0, 17, 0.42], [13, 8, 20, 0.34], [14, 0, 19, 0.5], [14, 8, 16, 0.36]] },
  }),
  fight: compose({
    bpm: 152, bar: 12, beat: 4, chords: VALS,
    parts: [
      [0, 'timbal', '0...........', 0.7, -1], [0, 'clave', '....x...x...', 0.5], [1, 'bajo', '0.....0.0...', 0.9], [2, 'piano', '....1...1...', 0.6], [2, 'chapa', '....x...x.x.', 0.34],
      [3, 'arco', '0.1.2.1.2.a.', 0.5], [4, 'arco', '2...........', 0.6], [4, 'arco', '1...........', 0.5], [6, 'piano', 'a.b.c.b.a.b.', 0.5], [6, 'timbal', '0...0...0.0.', 0.5, -1],
    ],
    tune: { layer: 5, voice: 'arco', notes: [[0, 0, 20, 1], [0, 8, 24, 0.9], [1, 0, 27, 1], [2, 0, 25, 1], [2, 8, 20, 0.8], [3, 0, 17, 1], [4, 0, 22, 1], [4, 4, 24, 0.8], [4, 8, 25, 0.9], [5, 0, 27, 1], [6, 0, 24, 1], [6, 8, 20, 0.8], [7, 0, 19, 1], [7, 8, 16, 0.8]] },
  }),
  duel: compose({
    bpm: 168, bar: 12, beat: 4, chords: [[-4, 3, 8], [-4, 3, 8], [-5, 1, 7], [0, 4, 7], [-4, 3, 8], [1, 5, 8], [-1, 2, 8], [0, 4, 7]],
    parts: [
      [0, 'timbal', '0.....0.0...', 0.85, -1], [0, 'bombo', 'x...........', 0.8], [1, 'bajo', '0...0...0.0.', 1], [2, 'clave', '....x...x...', 0.6], [2, 'parche', '....x...x.xx', 0.55],
      [3, 'arco', '0.a.2.a.1.a.', 0.6], [4, 'arco', '2.....1.....', 0.8], [4, 'coro', '0...........', 0.7], [6, 'piano', 'A.c.b.a.c.b.', 0.6], [6, 'metal', '0...........', 0.8, -1],
    ],
    tune: { layer: 5, voice: 'metal', notes: [[0, 0, 20], [0, 4, 19], [0, 8, 20], [1, 0, 24], [2, 0, 25], [2, 4, 24], [2, 8, 22], [3, 0, 19], [4, 0, 20], [4, 4, 24], [4, 8, 27], [5, 0, 29], [5, 8, 25], [6, 0, 26], [6, 4, 23], [6, 8, 20], [7, 0, 19], [7, 8, 16]] },
  }),
};

// ─── La ronda: shamisen y madera ─────────────────────────────────────────────
// Re, con el segundo grado rebajado. En la calle, una nota y mucho sitio alrededor. En los duelos, el pulso va por debajo y la cuerda entra a contratiempo:
// los huecos son parte de la música, como en la pelea.
const NOCHE = [[5, 12, 17], [5, 12, 17], [6, 10, 13], [5, 12, 17], [3, 10, 15], [3, 10, 15], [1, 8, 13], [0, 7, 13]] as const;
const RONDA: PlaceScores = {
  walk: compose({
    bpm: 58, bar: 16, beat: 4, chords: NOCHE,
    parts: [[0, 'shami', '0............... ................', 0.42, -1], [0, 'clave', '............x... ................ ......x......... ................', 0.16], [0, 'arco', '1............... ................', 0.08, -1]],
    tune: { layer: 0, voice: 'shami', notes: [[0, 6, 17, 0.4], [0, 7, 18, 0.3], [0, 8, 17, 0.36], [1, 4, 12, 0.34], [2, 8, 13, 0.4], [2, 10, 18, 0.3], [3, 0, 17, 0.4], [4, 6, 15, 0.36], [4, 10, 13, 0.3], [4, 12, 12, 0.32], [6, 4, 13, 0.4], [6, 6, 12, 0.3], [6, 8, 8, 0.34], [7, 2, 7, 0.4], [7, 12, 6, 0.26]] },
  }),
  fight: compose({
    bpm: 112, bar: 16, beat: 4, chords: [[5, 12, 17], [5, 12, 17], [6, 10, 13], [5, 12, 17]],
    parts: [
      [0, 'timbal', '0.......0.....0.', 0.6, -1], [0, 'clave', '......x.........', 0.5], [1, 'shami', '0..0..0...0..0..', 0.6, -1], [2, 'parche', '....x.......x..x', 0.4],
      [3, 'shami', '..a.b...a...c...', 0.55], [4, 'bajo', '0.....0...0.....', 0.8], [5, 'arco', '1...............', 0.4], [6, 'shami', 'a.ab.a.c.ab.a.b.', 0.5], [6, 'bombo', 'x.......x.x.....', 0.7],
    ],
  }),
  duel: compose({
    bpm: 138, bar: 16, beat: 4, chords: [[5, 12, 17], [5, 12, 17], [6, 10, 13], [6, 10, 13], [3, 10, 15], [1, 8, 13], [0, 7, 13], [0, 6, 13]],
    parts: [
      [0, 'bombo', 'x.....x...x.....', 0.8], [0, 'timbal', '0.......0.......', 0.7, -1], [1, 'shami', '0.00.0.00.0.0.00', 0.7, -1], [2, 'clave', '....x..x....x...', 0.6], [2, 'parche', '....x.......x.xx', 0.5],
      [3, 'bajo', '0.....0...0...0.', 1], [4, 'coro', '0...............', 0.6], [6, 'shami', 'a.b.aac.b.a.cab.', 0.6], [6, 'metal', '0.......1.......', 0.6, -1],
    ],
    tune: { layer: 5, voice: 'shami', notes: [[0, 0, 29, 1], [0, 3, 30, 0.8], [0, 6, 29, 0.9], [0, 12, 24, 0.8], [1, 0, 25, 1], [1, 4, 24, 0.8], [1, 8, 17, 0.9], [2, 0, 25, 1], [2, 3, 30, 0.8], [2, 6, 34, 1], [3, 0, 33, 1], [3, 6, 30, 0.8], [3, 12, 29, 0.8], [4, 0, 27, 1], [4, 6, 25, 0.8], [4, 10, 24, 0.8], [5, 0, 25, 1], [5, 8, 20, 0.9], [6, 0, 19, 1], [6, 4, 20, 0.8], [6, 8, 24, 0.9], [6, 12, 25, 0.8], [7, 0, 24, 1], [7, 8, 18, 0.9]] },
  }),
};

// ─── La grieta: compás de trece ───────────────────────────────────────────────
// La menor. Doce pulsos y uno de más, que es el que no existe: 3+3+3+2+2. En la torre, un reloj y un coro lejos; en los combates, timbales y metal;
// en la Mano, todo a la vez, y la melodía entra siempre un paso tarde.
const TRECE = [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-2, 2, 5], [0, 3, 7], [5, 8, 12], [-4, 0, 3], [-5, -1, 2]] as const;
const GRIETA: PlaceScores = {
  walk: compose({
    bpm: 66, bar: 13, beat: 2, chords: TRECE,
    parts: [[0, 'clave', 'x.x.x.x.x.x..', 0.12], [0, 'coro', '0............', 0.2], [0, 'campana', '0............ .............', 0.3], [0, 'timbal', '0.....0......', 0.26, -1], [0, 'arco', '2......1.....', 0.13]],
    tune: { layer: 0, voice: 'arco', notes: [[0, 6, 12, 0.28], [0, 9, 14, 0.24], [1, 0, 15, 0.32], [1, 9, 12, 0.22], [2, 0, 19, 0.32], [2, 6, 15, 0.24], [3, 0, 17, 0.32], [4, 6, 12, 0.28], [4, 9, 15, 0.24], [5, 0, 20, 0.34], [5, 9, 17, 0.24], [6, 0, 15, 0.3], [6, 6, 19, 0.26], [7, 0, 14, 0.32], [7, 9, 11, 0.24]] },
  }),
  fight: compose({
    bpm: 176, bar: 13, beat: 2, chords: TRECE,
    parts: [
      [0, 'timbal', '0..0..0..0.0.', 0.8, -1], [0, 'bombo', 'x.....x......', 0.7], [1, 'bajo', '0..0..0..0.0.', 0.9], [2, 'parche', '..x..x..x.x.x', 0.5], [2, 'chapa', 'x.xx.xx.xx.x.', 0.34],
      [3, 'arco', '0.12.12.1a.b.', 0.5], [4, 'coro', '0............', 0.7], [4, 'metal', '0........2...', 0.5, -1], [6, 'campana', 'a.....b...c..', 0.5], [6, 'timbal', '0.00.00.00.00', 0.5],
    ],
    tune: { layer: 5, voice: 'metal', notes: [[0, 0, 12, 1], [0, 6, 15, 0.9], [0, 9, 19, 0.9], [1, 0, 17, 1], [1, 9, 15, 0.8], [2, 0, 15, 1], [2, 6, 20, 0.9], [3, 0, 17, 1], [3, 9, 14, 0.8], [4, 0, 12, 1], [4, 6, 15, 0.9], [4, 9, 24, 0.9], [5, 0, 20, 1], [5, 9, 17, 0.8], [6, 0, 19, 1], [6, 6, 15, 0.8], [7, 0, 14, 1], [7, 6, 11, 0.9]] },
  }),
  duel: compose({
    bpm: 192, bar: 13, beat: 2, chords: [[0, 3, 7], [0, 3, 7], [1, 5, 8], [0, 3, 7], [-4, 0, 3], [-2, 2, 5], [5, 8, 12], [-5, -1, 2]],
    parts: [
      [0, 'bombo', 'x..x..x..x.x.', 0.85], [0, 'timbal', '0.....0..0...', 0.95, -1], [1, 'bajo', '0.00.00.00.0.', 1], [2, 'parche', '...x.....x.xx', 0.65], [2, 'clave', 'x.x.x.x.x.x..', 0.4], [2, 'chapa', 'x..x..x..x.x.', 0.4],
      [3, 'arco', 'a.0b.0c.0b.a.', 0.6], [4, 'coro', '0............', 0.95], [4, 'coro', '2.....1......', 0.7], [6, 'metal', '0..0..0..1.2.', 0.8, -1], [6, 'campana', 'a............', 0.9],
    ],
    tune: { layer: 5, voice: 'metal', notes: [[0, 1, 12], [0, 4, 15], [0, 7, 19], [1, 1, 24], [1, 10, 22], [2, 1, 20], [2, 7, 17], [3, 1, 19], [3, 10, 15], [4, 1, 20], [4, 4, 19], [4, 7, 15], [5, 1, 17], [5, 7, 22], [6, 1, 24], [6, 4, 27], [6, 7, 29], [7, 1, 26], [7, 7, 23], [7, 10, 20]] },
  }),
};

export const CHAPTER_SCORES: Record<string, PlaceScores> = { tejados: TEJADOS, mina: MINA, teatro: TEATRO, ronda: RONDA, grieta: GRIETA };
