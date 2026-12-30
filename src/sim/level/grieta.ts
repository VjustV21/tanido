import { TANEDORA_TEXT } from '../../textos/capitulos';
import { GrietaRun, type GrietaDef, type Loop } from '../chapters/grieta';
import type { BoxSolid, LevelDef, Mover, Solid } from './types';
import { box, chunk, deck, has, pt, spot, wall, zone, type V } from './build';

/**
 * «La primera grieta». Una torre que se rompe una y otra vez: de la calle al labio de la Campana, treinta y seis metros más arriba.
 * Casi nada está quieto. En marcha, los trozos llevan y los badajos barren; parado, la campanada se puede pisar.
 */
const { goals, tips, finds, places, boss, ending } = TANEDORA_TEXT;

const TAU = Math.PI * 2;
const sway = (k: number): number => (1 - Math.cos(k * TAU)) / 2;
const slab = (x: number, top: number, z: number, hx: number, hz: number, hy = 0.25): BoxSolid => deck(x, top, z, hx, hz, 'bronce', hy);
/** Cae, se queda un momento en el suelo y se deshace la caída. */
const drop = (h: number) => (k: number): V => {
  if (k < 0.5) return [0, h, 0];
  if (k < 0.62) return [0, h * (1 - ((k - 0.5) / 0.12) ** 2), 0];
  if (k < 0.76) return [0, 0, 0];
  return [0, h * ((k - 0.76) / 0.24) ** 1.6, 0];
};
/** De lado a lado, colgado de algo que está `long` metros más arriba. */
const swing = (wide: number, long: number) => (k: number): V => {
  const x = Math.sin(k * TAU) * wide;
  return [x, long - Math.sqrt(long * long - x * x), 0];
};

const rubble = (id: string, z: number): Loop => ({ id, kind: 'golpe', solid: box([0, 7.4, z], [4.9, 1.4, 1.1], 'losa'), at: drop(6), ms: 1700, phase: 0, look: 'cascote' });
const wave = (id: string, x: number, top: number, z: number, hx: number, hz: number): Loop => ({ id, kind: 'onda', solid: slab(x, top, z, hx, hz), look: 'onda' });
const clapper = (id: string, y: number, z: number, wide: number, ms: number, phase: number, big = 1): Loop => ({ id, kind: 'golpe', solid: box([0, y + 2 * big, z], [1.4 * big, 1.9 * big, 1.3 * big], 'bronce'), at: swing(wide, 17), ms, phase, look: 'badajo' });
const tile = (id: string, x: number, top: number, z: number): Loop => ({ id, kind: 'monta', solid: deck(x, top, z, 2.1, 1.9, 'teja', 0.4), at: (k) => [0, 8 - 17 * k, 0], ms: 6600, phase: 0.1, look: 'teja' });

export const CAMPO = { x: 0, y: 34, z: -192, h: 10.4 } as const;
export const CAMPANA = { x: 0, y: 42, z: -254, r: 15 } as const;

export const GRIETA_DEF: GrietaDef = {
  loops: [
    rubble('cascote1', -9.6), rubble('cascote2', -13), rubble('cascote3', -16.4),
    { id: 'trozo1', kind: 'monta', solid: deck(0, 6, -25.4, 2, 2, 'losa', 0.6), at: (k) => [0, sway(k) * 6.2, 0], ms: 6400, phase: 0, look: 'trozo' },
    wave('onda1', 0, 12, -41.4, 1.9, 1.9), wave('onda2', 0.6, 12.4, -48.6, 1.9, 1.9), wave('onda3', 0, 12.8, -55.8, 1.9, 1.9),
    { id: 'trozo2', kind: 'monta', solid: deck(0, 13, -71, 2, 2, 'losa', 0.6), at: (k) => [-Math.cos(k * TAU) * 6.4, sway(k) * 3, 0], ms: 7600, phase: 0, look: 'trozo' },
    wave('onda4', 6.4, 17, -77.4, 2, 1.9), wave('onda5', 2.8, 18, -83, 2.2, 1.9),
    clapper('badajo1', 18, -108.2, 9, 2900, 0), wave('onda6', 0, 18, -118, 1.7, 5.4),
    clapper('badajo2', 18, -127.6, 9, 2500, 0.3), wave('onda7', 0, 18, -137.2, 1.7, 5.4), clapper('badajo3', 18, -137.2, 9, 2700, 0.62),
    wave('onda8', 0, 26, -163.2, 2.3, 2.7), wave('onda9', 0, 34, -178, 2.3, 2.4),
    clapper('badajo4', 34, CAMPO.z, 13, 3800, 0, 1.25),
    tile('teja1', -1.6, 35.6, -206.4), tile('teja2', 1.6, 37.2, -211.9), tile('teja3', -1.6, 38.8, -217.4), tile('teja4', 1.6, 40.4, -222.9),
  ],
};

/** Barandilla que no se ve, alrededor de la boca de la Campana. */
const rim: BoxSolid[] = Array.from({ length: 24 }, (_, i) => i).filter((i) => i !== 0).map((i) => {
  const a = (i / 24) * TAU;
  return { ...box([CAMPANA.x + Math.sin(a) * (CAMPANA.r + 0.1), CAMPANA.y + 4, CAMPANA.z + Math.cos(a) * (CAMPANA.r + 0.1)], [2.1, 4, 0.3], 'bronce'), ry: a, bare: true };
});

const solids: Solid[] = [
  // La calle de los Fundidores.
  deck(0, 6, -8, 5, 13), wall(-5.8, 6, -8, 0.8, 15, 13), wall(5.8, 6, -8, 0.8, 15, 13), wall(0, 6, 5.8, 6.6, 15, 0.8),
  // La torre partida.
  deck(0, 12, -33, 4.4, 3), deck(0, 13, -62.6, 3.6, 3),
  deck(0, 18, -95, 9.4, 9),
  // El paso de los badajos.
  deck(0, 18, -127.6, 2.8, 4), deck(0, 18, -147, 4, 4.2),
  // El campanario.
  deck(CAMPO.x, CAMPO.y, CAMPO.z, CAMPO.h, 10),
  deck(0, 42, -232, 4.4, 5.4), deck(0, 42, -239, 2.6, 2),
  { kind: 'cyl', c: [CAMPANA.x, CAMPANA.y - 1, CAMPANA.z], r: CAMPANA.r, hh: 1, surface: 'bronce' },
  ...rim,
];

const movers: Mover[] = [
  chunk('puente', 0, 18, -108.2, 1.7, 4.4, [0, 9, -3], 1700),
  { id: 'reja', solid: box([0, 36.6, -201.6], [10.4, 2.6, 0.3], 'bronce'), away: [0, -5.6, 0], ms: 1500, placed: true, look: 'verja' },
  { id: 'labio', solid: box([0, 44.6, -238.8], [2.6, 2.6, 0.3], 'bronce'), away: [0, -5.6, 0], ms: 420, look: 'verja' },
];

const past = (...ids: string[]) => (p: { checkpoint: string }): boolean => ids.includes(p.checkpoint);

export const GRIETA: LevelDef = {
  name: TANEDORA_TEXT.title,
  solids,
  spawn: spot(0, 6, 3),
  roamRadius: 500,
  voidY: -10,
  residents: [],
  region: {
    id: 'grieta', title: TANEDORA_TEXT.title, intro: TANEDORA_TEXT.intro, ending,
    checkpoints: [
      { id: 'calle', name: places['calle']!, ...spot(0, 6, 3) },
      { id: 'torre', name: places['torre']!, ...spot(0, 13, -62.6) },
      { id: 'plataforma', name: places['plataforma']!, ...spot(0, 18, -87), r: 5 },
      { id: 'respiradero', name: places['respiradero']!, ...spot(0, 18, -146.6) },
      { id: 'campanario', name: places['campanario']!, ...spot(0, 34, -184.6), r: 4 },
      { id: 'labio', name: places['labio']!, ...spot(0, 42, -231), r: 4 },
    ],
    movers,
    encounters: [
      { id: 'esquirlas', zone: zone(0, 18, -95, 8.4), wake: 7.8, gates: [], moves: ['puente'], entry: spot(0, 18, -88.6), waves: [{ esquirla: 3 }, { esquirla: 5 }, { fuelle: 1, esquirla: 3 }] },
      { id: 'campanario', zone: zone(CAMPO.x, CAMPO.y, CAMPO.z, 9.6), wake: 7, gates: [], moves: ['reja'], entry: spot(0, 34, -184.4), waves: [{ yunque: 1, esquirla: 3 }, { fuelle: 2, esquirla: 4 }, { yunque: 2, fuelle: 1 }] },
    ],
    chimes: [],
    vents: [{ id: 'aire1', x: 0, y: 12, z: -156.6, r: 3, top: 27.4 }, { id: 'aire2', x: 0, y: 18, z: -171.2, r: 3, top: 35.6 }],
    own: (run) => new GrietaRun(run, GRIETA_DEF),
    talks: [
      { id: 'inicio', ...pt(0, 6, 3), r: 4 },
      { id: 'oria', ...pt(0, 12, -33), r: 3.2 },
      { id: 'esquirlas', ...pt(0, 18, -87.4), r: 2.6 },
      { id: 'badajo', ...pt(0, 18, -101), r: 3.4, after: 'esquirlas' },
      { id: 'respiradero', ...pt(0, 18, -146.6), r: 3 },
      { id: 'campanario', ...pt(0, 34, -184), r: 2.6 },
      { id: 'instante', ...pt(0, 34, -198), r: 5, after: 'campanario' },
      { id: 'labio', ...pt(0, 42, -230), r: 3.4 },
    ],
    echoes: [
      { id: 'molde', ...pt(-3.4, 6, -2), text: finds['molde']! },
      { id: 'guante', ...pt(3.2, 12, -34.4), text: finds['guante']! },
      { id: 'planos', ...pt(-7.6, 18, -100), text: finds['planos']! },
      { id: 'cuerda', ...pt(8.4, 34, -199), text: finds['cuerda']! },
      { id: 'reloj', ...pt(-3.4, 42, -234.6), text: finds['reloj']! },
    ],
    lessons: [
      { id: 'para', ...pt(0, 6, -9), r: 11, text: tips['para']!, until: (e) => e.type === 'time' && e.what === 'para' },
      { id: 'sube', ...pt(0, 6, -21), r: 4, text: tips['sube']!, until: (e) => e.type === 'talk' && e.id === 'oria' },
      { id: 'onda', ...pt(0, 12, -35), r: 4, text: tips['onda']!, until: (e) => e.type === 'time' && e.what === 'para' },
      { id: 'fuelle', ...pt(0, 18, -95), r: 12, text: tips['fuelle']!, during: 'esquirlas', until: (e) => e.type === 'reflect' },
      { id: 'guarda', ...pt(0, 18, -95), r: 12, text: tips['guarda']!, during: 'esquirlas', until: (e) => e.type === 'time' && e.what === 'sigue' && e.n > 0, times: 2 },
      { id: 'badajo', ...pt(0, 18, -108), r: 9, text: tips['badajo']!, until: (e) => e.type === 'checkpoint' },
      { id: 'aire', ...pt(0, 18, -149), r: 5, text: tips['aire']!, until: (e) => e.type === 'checkpoint' },
      { id: 'yunque', ...pt(CAMPO.x, CAMPO.y, CAMPO.z), r: 13, text: tips['yunque']!, during: 'campanario', until: (e) => e.type === 'death' && e.kind === 'yunque' },
      { id: 'tejas', ...pt(0, 34, -199), r: 5, text: tips['tejas']!, until: (e) => e.type === 'checkpoint' },
      { id: 'chasquido', ...pt(CAMPANA.x, CAMPANA.y, CAMPANA.z), r: 18, text: tips['chasquido']!, during: 'jefe', phase: 2, until: (e) => e.type === 'time' && e.what === 'suelta', times: 2 },
      { id: 'agarra', ...pt(CAMPANA.x, CAMPANA.y, CAMPANA.z), r: 18, text: tips['agarra']!, during: 'jefe', until: (e) => e.type === 'time' && e.what === 'libre' },
      { id: 'mano', ...pt(CAMPANA.x, CAMPANA.y, CAMPANA.z), r: 18, text: tips['mano']!, during: 'jefe', until: (e) => e.type === 'time' && e.what === 'sigue' && e.n > 2 },
    ],
    goals: [
      { text: goals['calle']!, done: (p) => p.learned.includes('oria') || p.checkpoint !== 'calle', path: [pt(0, 6, -10), pt(0, 6, -20), pt(0, 12, -32)] },
      { text: goals['torre']!, done: (p) => p.learned.includes('esquirlas') || p.cleared.length > 0, path: [pt(0, 12, -35), pt(0, 13, -62.6), pt(6.4, 16, -71), pt(0, 18, -88)] },
      { text: goals['esquirlas']!, done: has('cleared', 'esquirlas'), path: [pt(0, 18, -95)] },
      { text: goals['badajos']!, done: past('respiradero', 'campanario', 'labio'), path: [pt(0, 18, -103), pt(0, 18, -127.6), pt(0, 18, -146)] },
      { text: goals['respiradero']!, done: past('campanario', 'labio'), path: [pt(0, 18, -150), pt(0, 26, -163), pt(0, 34, -178), pt(0, 34, -185)] },
      { text: goals['campanario']!, done: has('cleared', 'campanario'), path: [pt(0, 34, -192)] },
      { text: goals['tejas']!, done: past('labio'), path: [pt(0, 34, -200), pt(0, 38, -214), pt(0, 42, -230)] },
      { text: goals['mano']!, done: (p) => p.done, path: [pt(0, 42, -236), pt(0, 42, -254)] },
    ],
    clues: [],
    boss: {
      id: 'mano', name: boss.name, title: boss.title, mercy: boss.mercy,
      zones: [zone(CAMPANA.x, CAMPANA.y, CAMPANA.z, 14)], entries: [spot(0, 42, -242)],
      gates: ['labio'], moves: [], floor: [], crown: 3.4,
      floors: [0.52], tender: { ms: 7200, attack: 'bbrazo', falls: true },
      talks: { enter: 'entrada', rite: 'chasquido', kneel: 'rendido', end: 'final' },
    },
    props: [],
  },
};
