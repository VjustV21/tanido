import { YUGEN_TEXT } from '../../textos/capitulos';
import { TeatroRun, type TeatroDef } from '../chapters/teatro';
import { E, W, box, deck, front, has, post, pt, spot, wall, zone, type V } from './build';
import type { LevelDef, Mover, Solid } from './types';

/**
 * «Concierto para nadie». Hacia el norte (-Z) y por detrás de todo: vestíbulo → sala de ensayo → telar, colgado en alto → mar pintado
 * → bosque del tercer acto → camerino → el escenario, con el patio de butacas al fondo.
 */
const { goals, tips, finds, places, boss, ending } = YUGEN_TEXT;

const floor = (x: number, top: number, z: number, hx: number, hz: number, hy = 1.2): Solid => deck(x, top, z, hx, hz, 'madera', hy);
/** Tarima de escotillón: sube desde abajo. */
const trap = (id: string, x: number, top: number, z: number, hx: number, hz: number, drop: number, thick = 0.3): Mover => ({ id, solid: deck(x, top, z, hx, hz, 'madera', thick), away: [0, -drop, 0], ms: 1100, look: 'tarima' });
const cloud = (id: string, x: number, top: number, z: number, hx: number, hz: number, side: number): Mover => ({ id, solid: deck(x, top, z, hx, hz, 'madera', 0.22), away: [side, 0, 0], ms: 1500, look: 'nube' });
const wave = (id: string, x: number, top: number, z: number, r: number): Mover => ({ id, solid: deck(x, top, z, r, r, 'madera', 0.4), away: [0, -7, 0], ms: 900, look: 'ola' });
const gate = (id: string, c: V, h: V, placed: boolean, look: 'puerta' | 'telon' = 'puerta'): Mover => ({ id, solid: box(c, h, 'madera'), away: [0, h[1] * 2 + 0.3, 0], ms: placed ? 1500 : 420, placed, look });

/** El escenario. */
export const STAGE = { x: 0, y: 10, z: -214, hx: 16, hz: 16.6 } as const;

const solids: Solid[] = [
  // El vestíbulo.
  floor(0, 6, -6, 9.4, 12.4),
  wall(-10, 6, -6, 0.8, 11, 12.6), wall(10, 6, -6, 0.8, 11, 12.6), wall(0, 6, 7, 10.6, 11, 0.8),
  ...([[-5, -2], [5, -2], [-5, -9], [5, -9]] as const).map(([x, z]) => post(x, 6, z, 0.42, 10)),
  ...front(6, -18.6, 10.6, 2.4, 11, 4.6),
  // La sala de ensayo: al fondo, un palco a ocho metros.
  floor(0, 6, -33, 9, 14.2),
  wall(-9.8, 6, -33, 0.8, 18, 14.6), wall(9.8, 6, -33, 0.8, 18, 14.6),
  box([0, 9.4, -50.4], [9, 4.6, 3.4], 'madera'),
  wall(-9.8, 14, -50.6, 0.8, 10, 3.4), wall(9.8, 14, -50.6, 0.8, 10, 3.4),
  ...front(14, -54.4, 10.6, 2.2, 10, 4.4),
  // El telar: pasarelas colgadas sobre lo hondo.
  floor(0, 14, -59, 3.8, 4, 0.5),
  floor(0, 14, -77.4, 7.4, 6.4, 0.5),
  floor(0, 14, -96, 3.8, 2.8, 0.5),
  // El mar pintado.
  floor(0, 12, -110, 6, 2.6),
  floor(-5, 10.4, -121, 2.7, 2.7), floor(5, 10.4, -130.4, 2.7, 2.7), floor(-4, 10.4, -141.4, 3, 3),
  // El bosque.
  floor(0, 10, -167.6, 13.4, 15),
  wall(-14.2, 10, -167.6, 0.8, 14, 15), wall(14.2, 10, -167.6, 0.8, 14, 15),
  ...([[-10.6, -157], [10.8, -159], [-11.2, -168], [11, -167.4], [-10.4, -176.4], [10.6, -175.6], [-6.4, -154.6], [6.8, -155]] as const).map(([x, z]) => post(x, 10, z, 0.5, 9)),
  ...front(10, -183.4, 15, 2.6, 14, 4.8),
  // El camerino.
  floor(0, 10, -190.4, 7, 7),
  wall(-7.8, 10, -190.4, 0.8, 8, 7), wall(7.8, 10, -190.4, 0.8, 8, 7),
  ...front(10, -197.6, 17.6, 2.8, 16, 5.2),
  // El escenario: madera hasta las candilejas, y un pretil que no se ve.
  floor(STAGE.x, STAGE.y, STAGE.z, STAGE.hx, STAGE.hz, 2),
  wall(-16.8, 10, -214, 0.8, 16, 16.6), wall(16.8, 10, -214, 0.8, 16, 16.6),
  { ...wall(0, 10, -231.2, 17, 9, 0.6), bare: true },
];

const movers: Mover[] = [
  gate('granpuerta', [0, 8.3, -18.6], [2.4, 2.3, 0.4], true),
  trap('tarima1', -4.6, 8.7, -40.6, 1.9, 1.9, 2.75, 1.34), trap('tarima2', 0.6, 11.4, -43.4, 1.9, 1.7, 5.45, 2.69),
  cloud('nube1', 0, 14, -67, 1.7, 4.1, 17),
  trap('tarima3', 0, 14, -88.4, 1.8, 1.7, 9), cloud('nube2', 0, 14, -103, 1.7, 4.3, -17),
  wave('ola1', 0, 10.8, -115.6, 2), wave('ola2', 0.4, 10.8, -125.6, 2), wave('ola3', 0.4, 10.8, -136, 2),
  { id: 'reflejo', solid: deck(-1.6, 10.3, -148.6, 1.6, 4.3, 'madera', 0.15), away: [0, -0.7, 0], ms: 420, look: 'luz' },
  gate('salida', [0, 12.4, -183.4], [2.6, 2.4, 0.4], true),
  gate('telon', [0, 12.6, -197.6], [2.8, 2.6, 0.4], false, 'telon'),
];

const REST = 9000;
export const TEATRO_DEF: TeatroDef = {
  cues: [
    { id: 'lampara1', ...spot(-6.8, 6, -13.6, E), voice: 'clara' },
    { id: 'lampara2', ...spot(6.8, 6, -13.6, W), voice: 'clara' },
    { id: 'foco1', ...spot(-7.6, 6, -30, E), voice: 'clara', beam: { x: 0, y: 6, z: -31, r: 4.6 }, rest: REST },
    { id: 'timbal1', ...spot(5.6, 6, -41, 0), voice: 'grave', moves: ['tarima1', 'tarima2'], hold: 13_000 },
    { id: 'tubo1', ...spot(-2.7, 14, -61.6, 0), voice: 'larga', moves: ['nube1'], hold: 9000 },
    { id: 'foco2', ...spot(6.4, 14, -73, W), voice: 'clara', beam: { x: 0, y: 14, z: -77.4, r: 4.4 }, rest: REST },
    { id: 'timbal2', ...spot(5.8, 14, -82, 0), voice: 'grave', moves: ['tarima3'], hold: 12_000 },
    { id: 'tubo2', ...spot(-2.7, 14, -97.4, 0), voice: 'larga', moves: ['nube2'], hold: 9000 },
    { id: 'caracola1', ...spot(-6.6, 10.4, -121, E), voice: 'grave', tide: true },
    { id: 'caracola2', ...spot(6.6, 10.4, -130.4, W), voice: 'grave', tide: true },
    { id: 'luna', ...spot(-5.9, 10.4, -142.6, E), voice: 'clara', moves: ['reflejo'], hold: 9000 },
    { id: 'foco3', ...spot(-11.6, 10, -162.6, E), voice: 'clara', beam: { x: -4, y: 10, z: -164, r: 4.4 }, rest: REST },
    { id: 'foco4', ...spot(11.6, 10, -171.6, W), voice: 'clara', beam: { x: 4, y: 10, z: -170, r: 4.4 }, rest: REST },
    { id: 'llave1', ...spot(-8.4, 10, -180.8, 0), voice: 'clara' },
    { id: 'llave2', ...spot(9, 10, -180.8, 0), voice: 'grave' },
    { id: 'llave3', ...spot(4.6, 10, -181, 0), voice: 'larga' },
    { id: 'focoA', ...spot(-13.6, 10, -206, E), voice: 'clara', beam: { x: -5.6, y: 10, z: -209, r: 4.6 }, rest: 12_000 },
    { id: 'focoB', ...spot(13.6, 10, -222, W), voice: 'clara', beam: { x: 5.6, y: 10, z: -219, r: 4.6 }, rest: 12_000 },
    { id: 'pesoA', ...spot(13.6, 10, -206, W), voice: 'grave', weight: { x: 7.6, y: 10, z: -209, r: 3.4 }, rest: 15_000 },
    { id: 'pesoB', ...spot(-13.6, 10, -222, E), voice: 'grave', weight: { x: -7.6, y: 10, z: -219, r: 3.4 }, rest: 15_000 },
  ],
  tides: [['ola1', 'ola3'], ['ola2']],
  together: { granpuerta: ['lampara1', 'lampara2'], salida: ['llave1', 'llave2', 'llave3'] },
};

export const TEATRO: LevelDef = {
  name: YUGEN_TEXT.title,
  solids,
  spawn: spot(0, 6, 3),
  roamRadius: 400,
  voidY: 2.4,
  residents: [],
  region: {
    id: 'teatro', title: YUGEN_TEXT.title, intro: YUGEN_TEXT.intro, ending,
    checkpoints: [
      { id: 'vestibulo', name: places['vestibulo']!, ...spot(0, 6, 3) },
      { id: 'telar', name: places['telar']!, ...spot(0, 14, -51) },
      { id: 'mar', name: places['mar']!, ...spot(0, 12, -110) },
      { id: 'bosque', name: places['bosque']!, ...spot(0, 10, -154.4) },
      { id: 'camerino', name: places['camerino']!, ...spot(0, 10, -188.6) },
    ],
    movers,
    encounters: [
      { id: 'ensayo', zone: zone(0, 6, -32, 8.4), wake: 8, gates: [], moves: [], entry: spot(0, 6, -21.5), waves: [{ acomodador: 3 }, { acomodador: 2, figurin: 3 }, { acomodador: 6 }] },
      { id: 'telar', zone: zone(0, 14, -77.4, 6), wake: 5.6, gates: [], moves: [], entry: spot(0, 14, -72.4), waves: [{ figurin: 4 }, { figurin: 3, acomodador: 3 }, { figurin: 7 }] },
      { id: 'bosque', zone: zone(0, 10, -167.4, 9.6), wake: 9, gates: [], moves: [], entry: spot(0, 10, -156), waves: [{ figurin: 6 }, { tramoyista: 1, acomodador: 4 }, { tramoyista: 2, figurin: 4 }, { tramoyista: 1, acomodador: 3, figurin: 4 }] },
    ],
    chimes: [],
    own: (run) => new TeatroRun(run, TEATRO_DEF),
    talks: [
      { id: 'inicio', ...pt(0, 6, 3), r: 4 },
      { id: 'ensayo', ...pt(0, 6, -21.4), r: 2.6 },
      { id: 'telar', ...pt(0, 14, -51), r: 3 },
      { id: 'mar', ...pt(0, 12, -110), r: 3 },
      { id: 'bosque', ...pt(0, 10, -154.6), r: 3 },
      { id: 'camerino', ...pt(0, 10, -189), r: 3.4 },
    ],
    echoes: [
      { id: 'programa', ...pt(7.4, 6, 2), text: finds['programa']! },
      { id: 'abrigo', ...pt(-7.4, 6, -23), text: finds['abrigo']! },
      { id: 'cuerda', ...pt(-6, 14, -81.6), text: finds['cuerda']! },
      { id: 'concha', ...pt(6.2, 10.4, -132), text: finds['concha']! },
      { id: 'espejo', ...pt(5.4, 10, -192), text: finds['espejo']! },
    ],
    lessons: [
      { id: 'clara', ...pt(0, 6, -11), r: 9, text: tips['clara']!, until: (e) => e.type === 'mover' && e.id === 'granpuerta' },
      { id: 'foco', ...pt(0, 6, -31), r: 11, text: tips['foco']!, during: 'ensayo', until: (e) => e.type === 'cue' && e.what === 'foco' },
      { id: 'grave', ...pt(2, 6, -40), r: 9, text: tips['grave']!, until: (e) => e.type === 'cue' && e.voice === 'grave' && e.what === 'despierta' },
      { id: 'larga', ...pt(0, 14, -59), r: 5, text: tips['larga']!, until: (e) => e.type === 'cue' && e.voice === 'larga' && e.what === 'despierta' },
      { id: 'marea', ...pt(-5, 10.4, -121), r: 5, text: tips['marea']!, until: (e) => e.type === 'cue' && e.id === 'caracola1' && e.what === 'despierta' },
      { id: 'luna', ...pt(-4, 10.4, -141.4), r: 4, text: tips['luna']!, until: (e) => e.type === 'cue' && e.id === 'luna' && e.what === 'despierta' },
      { id: 'llaves', ...pt(0, 10, -178), r: 6, text: tips['llaves']!, until: (e) => e.type === 'mover' && e.id === 'salida' },
      { id: 'silencio', ...pt(0, 10, -214), r: 24, text: tips['silencio']!, during: 'jefe', phase: 2, until: (e) => e.type === 'hush' && !e.on },
      { id: 'jefe', ...pt(0, 10, -214), r: 24, text: tips['jefe']!, during: 'jefe', until: (e) => e.type === 'cue' && (e.what === 'foco' || e.what === 'suelta') },
    ],
    goals: [
      { text: goals['vestibulo']!, done: has('rung', 'lampara1', 'lampara2'), path: [pt(0, 6, -12)] },
      { text: goals['ensayo']!, done: (p) => p.checkpoint !== 'vestibulo', path: [pt(0, 6, -32), pt(4, 6, -40), pt(0, 14, -51)] },
      { text: goals['telar']!, done: (p) => !['vestibulo', 'telar'].includes(p.checkpoint), path: [pt(0, 14, -60), pt(0, 14, -77), pt(0, 14, -96), pt(0, 12, -110)] },
      { text: goals['mar']!, done: (p) => !['vestibulo', 'telar', 'mar'].includes(p.checkpoint), path: [pt(-5, 10.4, -121), pt(5, 10.4, -130), pt(-4, 10.4, -141), pt(0, 10, -154)] },
      { text: goals['bosque']!, done: has('cleared', 'bosque'), path: [pt(0, 10, -167)] },
      { text: goals['llaves']!, done: has('rung', 'llave1', 'llave2', 'llave3'), path: [pt(0, 10, -178)] },
      { text: goals['director']!, done: (p) => p.done, path: [pt(0, 10, -190), pt(0, 10, -210)] },
    ],
    clues: [],
    boss: {
      id: 'director', name: boss.name, title: boss.title, mercy: boss.mercy,
      zones: [zone(0, 10, -213, 13.6)], entries: [spot(0, 10, -201)],
      gates: ['telon'], moves: [], floor: [], crown: 2.2,
      floors: [0.5], tender: { ms: 6400, attack: 'vultimo' },
      talks: { enter: 'entrada', rite: 'silencio', kneel: 'rendido', end: 'final' },
    },
    props: [],
  },
};
