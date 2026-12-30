import { PANO_TEXT } from '../../textos/capitulos';
import { MineRun, type MineDef } from '../chapters/mina';
import { E, W, box, deck, front, has, pt, spot, wall, zone, type V } from './build';
import type { LevelDef, Mover, Progress, Solid } from './types';

/**
 * «El fondo de la mina». Siempre hacia abajo y hacia el norte (-Z): bocamina → pozo → galería de vías → lago negro
 * → la huida → refugio → la cantera, donde duerme el Derrumbe.
 */
const { goals, tips, finds, places, boss, ending } = PANO_TEXT;

const rock = (x: number, top: number, z: number, hx: number, hz: number, hy = 1.5): Solid => deck(x, top, z, hx, hz, 'roca', hy);
/** Pared floja: lo que tapa el hueco y se viene abajo. */
const plug = (id: string, c: V, h: V): Mover => ({ id, solid: box(c, h, 'roca'), away: [0, -h[1] * 2 - 0.5, 0], ms: 420, placed: true, look: 'roca' });
const gate = (id: string, c: V, h: V, placed: boolean): Mover => ({ id, solid: box(c, h, 'madera'), away: [0, h[1] * 2 + 0.3, 0], ms: placed ? 1500 : 360, placed, look: 'puerta' });
/** Losa de la cantera, por su centro respecto al de la arena. */
export const ARENA = { x: 0, y: 4, z: -264, r: 17 } as const;
const slab = (id: string, x: number, z: number, hx: number, hz: number): Mover => ({ id, solid: deck(ARENA.x + x, ARENA.y, ARENA.z + z, hx - 0.06, hz - 0.06, 'roca', 0.9), away: [0, -16, 0], ms: 1100, placed: true, look: 'losa' });

const solids: Solid[] = [
  // La bocamina, todavía al aire.
  rock(0, 24, -3, 9, 9),
  ...front(24, -12, 11, 2.6, 9, 4.4),
  // La primera galería.
  rock(0, 24, -21, 5.5, 9.4),
  wall(-6.2, 24, -21, 0.8, 9, 9.4), wall(6.2, 24, -21, 0.8, 9, 9.4),
  ...front(24, -30.6, 7, 2, 9, 4),
  // El pozo: se baja de repisa en repisa, o de golpe.
  rock(0, 24, -34.6, 5, 3.4),
  rock(8.6, 21, -40.5, 3.4, 4), rock(6.6, 18.4, -50.4, 4.4, 4), rock(-3.4, 16.4, -54, 4.4, 3.4), rock(-9, 14.4, -46, 3, 4, 1),
  rock(0, 9, -45, 13, 14),
  wall(-13.6, 9, -45, 0.8, 26, 14.6), wall(13.6, 9, -51.8, 0.8, 26, 7.8), wall(13.6, 9, -35.6, 0.8, 26, 5.2),
  // El nicho donde aguanta Telmo.
  box([13.6, 24.2, -42.2], [0.8, 10.8, 1.8], 'roca'), rock(17, 9, -42.2, 3.4, 3),
  wall(20.6, 9, -42.2, 0.6, 5, 3.4), wall(17, 9, -38.6, 3.6, 5, 0.6), wall(17, 9, -45.8, 3.6, 5, 0.6),
  ...front(9, -59.6, 14.4, 2.2, 26, 4),
  // La galería de vías.
  rock(0, 9, -79, 7, 19.4),
  wall(-7.8, 9, -79, 0.8, 9, 19.4), wall(7.8, 9, -79, 0.8, 9, 19.4),
  // Al fondo, tres sitios por donde picar. Solo uno lleva a algún lado.
  wall(-1.9, 9, -98.6, 5.4, 9, 0.8), wall(7.2, 9, -98.6, 0.9, 9, 0.8), box([4.9, 15.4, -98.6], [1.6, 2.6, 0.8], 'roca'),
  // El lago negro: piedras sueltas en lo hondo.
  rock(3.4, 9, -101.9, 4, 2.6),
  rock(3, 8.6, -108.4, 2.3, 2.2), rock(-1.6, 8.2, -113.6, 2.3, 2.2), rock(-5.6, 8, -119, 2.4, 2.4),
  rock(-4, 8, -130, 8.4, 7.4),
  wall(-12.9, 8, -126.2, 0.7, 8, 3.6), wall(-12.9, 8, -135, 0.7, 8, 2.6), box([-12.9, 13.6, -131.2], [0.7, 2.4, 1.6], 'roca'),
  rock(-16.4, 8, -131.2, 3, 3), wall(-19.8, 8, -131.2, 0.6, 5, 3.4), wall(-16.4, 8, -127.6, 3.4, 5, 0.6), wall(-16.4, 8, -134.8, 3.4, 5, 0.6),
  rock(-4, 8, -153.4, 5, 4.4),
  // La huida.
  rock(-4, 8, -171.6, 5, 13.8), rock(-4, 8.9, -168, 5, 0.9, 1), rock(-4, 9, -177, 5, 1, 1),
  rock(-4, 7.6, -193.4, 5, 5.2), rock(-4, 7.6, -210.6, 5, 9.2), rock(-4, 8.6, -206, 5, 0.9, 1),
  wall(-9.8, 7, -186, 0.8, 11, 34), wall(1.8, 7, -186, 0.8, 11, 34),
  ...front(8, -181.6, 5.2, 2, 10, 4.2).map((s) => ({ ...s, c: [s.c[0] - 4, s.c[1], s.c[2]] as const })),
  ...front(7.6, -220.4, 7, 2, 10, 4).map((s) => ({ ...s, c: [s.c[0] - 4, s.c[1], s.c[2]] as const })),
  // El refugio.
  rock(-2, 7, -229, 9, 8.2),
  wall(-11.8, 7, -229, 0.8, 9, 8.2), wall(7.8, 7, -229, 0.8, 9, 8.2),
  ...front(7, -237.6, 13, 2.4, 9, 4.4),
  rock(0, 5.6, -242.2, 4, 4.2),
  // La cantera: el centro no se hunde nunca.
  ...front(4, -247, 19, 2.6, 15, 5),
  rock(ARENA.x, ARENA.y, ARENA.z, 8, 8, 2.4),
  wall(-18, 4, -264, 0.9, 15, 17.6), wall(18, 4, -264, 0.9, 15, 17.6), wall(0, 4, -282, 19, 15, 0.9),
  // Los balcones desde donde ayudan.
  rock(-20.6, 10.4, -262, 3, 3), rock(20.6, 10.4, -262, 3, 3), rock(0, 11, -284, 3, 3),
  // Puntales y vagonetas donde estorban poco.
  ...([[-5.6, 9, -66], [5.6, 9, -74], [-5.6, 9, -84], [5.6, 9, -91]] as const).map(([x, y, z]) => wall(x, y, z, 0.35, 6, 0.35)),
];

export const SLABS = ['losaN', 'losaS', 'losaE', 'losaO', 'losaNE', 'losaNO', 'losaSE', 'losaSO'] as const;
const movers: Mover[] = [
  plug('tabique1', [0, 26, -30.6], [2, 2, 0.6]),
  gate('compuerta', [0, 11, -59.6], [2.2, 2, 0.35], true),
  plug('nicho1', [13.6, 11.2, -42.2], [0.7, 2.2, 1.8]),
  gate('traviesa', [0, 11, -60.6], [2.2, 2, 0.3], false),
  plug('tabique2', [4.9, 10.9, -98.6], [1.6, 1.9, 0.6]),
  plug('nicho2', [-12.9, 9.6, -131.2], [0.6, 1.6, 1.6]),
  { id: 'pasarela', solid: box([-4, 7.86, -143.2], [1.7, 0.14, 6], 'madera'), away: [0, 9.5, 0], ms: 1700, look: 'tablon' },
  plug('tabique3', [-4, 10.1, -181.6], [2, 2.1, 0.6]),
  plug('tabique4', [-4, 9.6, -220.4], [2, 2, 0.6]),
  gate('puerta', [0, 9.2, -237.6], [2.4, 2.2, 0.35], true),
  gate('rastrillo', [0, 6.5, -246.6], [2.6, 2.5, 0.3], false),
  slab('losaN', 0, -12.5, 8, 4.5), slab('losaS', 0, 12.5, 8, 4.5), slab('losaE', 12.5, 0, 4.5, 8), slab('losaO', -12.5, 0, 4.5, 8),
  slab('losaNE', 12.5, -12.5, 4.5, 4.5), slab('losaNO', -12.5, -12.5, 4.5, 4.5), slab('losaSE', 12.5, 12.5, 4.5, 4.5), slab('losaSO', -12.5, 12.5, 4.5, 4.5),
];

const GAS_REST = 11_000;
export const MINA_DEF: MineDef = {
  veins: [
    { id: 'primera', ...spot(0, 24, -29.5, 0), moves: ['tabique1'] },
    { id: 'telmo', ...spot(12.4, 9, -42.2, W), moves: ['nicho1', 'compuerta'], frees: 'telmo' },
    { id: 'gas1', ...spot(-5.4, 9, -72, E), gas: true, rest: GAS_REST },
    { id: 'gas2', ...spot(5.4, 9, -80, W), gas: true, rest: GAS_REST },
    { id: 'gas3', ...spot(-5.4, 9, -89, E), gas: true, rest: GAS_REST },
    { id: 'gas4', ...spot(-3.6, 9, -97.2, 0), gas: true, rest: 6000 },
    { id: 'vias', ...spot(4.9, 9, -97.4, 0), moves: ['tabique2'] },
    { id: 'bruna', ...spot(-11.8, 8, -131.2, E), moves: ['nicho2', 'pasarela'], frees: 'bruna' },
    { id: 'huida', ...spot(-4, 8, -180.4, 0), need: 2, moves: ['tabique3'] },
    { id: 'nico', ...spot(-4, 7.6, -219.2, 0), moves: ['tabique4', 'puerta'], frees: 'nico' },
    { id: 'barril1', ...spot(-5.4, 4, -258.6, 0), gas: true, keg: true, rest: 1 },
    { id: 'barril2', ...spot(5.4, 4, -258.6, 0), gas: true, keg: true, rest: 1 },
    { id: 'barril3', ...spot(5.4, 4, -269.4, 0), gas: true, keg: true, rest: 1 },
    { id: 'barril4', ...spot(-5.4, 4, -269.4, 0), gas: true, keg: true, rest: 1 },
  ],
  mates: [
    { id: 'telmo', name: 'Telmo', trapped: spot(17, 9, -42.2, W), camp: spot(-6.4, 7, -229.6, E), post: spot(-20.4, 10.4, -262, E) },
    { id: 'bruna', name: 'Bruna', trapped: spot(-16.2, 8, -131.2, E), camp: spot(-4.6, 7, -232, 0.6), post: spot(20.4, 10.4, -262, W) },
    { id: 'nico', name: 'Nico', trapped: spot(-1.6, 7, -223.4, 0.8), camp: spot(-3.4, 7, -227, -2.2), post: spot(0, 11, -283.6, 0) },
  ],
  foul: [-103, -150],
  flight: { id: 'carrera', from: -157, to: -215, speed: 5, lead: 12, start: spot(-4, 8, -155.4) },
  slabs: SLABS,
};
const opened = (...ids: string[]) => (p: Progress): boolean => has('rung', ...ids)(p);

export const MINA: LevelDef = {
  name: PANO_TEXT.title,
  solids,
  spawn: spot(0, 24, 1),
  roamRadius: 400,
  voidY: -7,
  residents: [],
  region: {
    id: 'mina', title: PANO_TEXT.title, intro: PANO_TEXT.intro, ending,
    checkpoints: [
      { id: 'bocamina', name: places['bocamina']!, ...spot(0, 24, 1) },
      { id: 'pozo', name: places['pozo']!, ...spot(0, 24, -34) },
      { id: 'vias', name: places['vias']!, ...spot(0, 9, -63) },
      { id: 'lago', name: places['lago']!, ...spot(3.4, 9, -101.6) },
      { id: 'huida', name: places['huida']!, ...spot(-4, 8, -152.6) },
      { id: 'refugio', name: places['refugio']!, ...spot(0, 7, -231) },
    ],
    movers,
    encounters: [
      { id: 'entrada', zone: zone(0, 24, -21, 7), wake: 7, gates: [], moves: [], entry: spot(0, 24, -14.5), waves: [{ tiznado: 3 }] },
      { id: 'pozo', zone: zone(0, 9, -45, 11.5), wake: 11.5, gates: [], moves: [], entry: spot(0, 9, -36), waves: [{ tiznado: 4 }, { tiznado: 5 }] },
      { id: 'vias', zone: zone(0, 9, -80, 14), wake: 9, gates: ['traviesa'], moves: [], entry: spot(0, 9, -66), waves: [{ cascajo: 1, tiznado: 2 }, { tiznado: 6 }, { cascajo: 2, tiznado: 3 }] },
      { id: 'lago', zone: zone(-4, 8, -130, 7.6), wake: 6, gates: [], moves: [], entry: spot(-4, 8, -124.4), waves: [{ tiznado: 5 }, { cascajo: 1, tiznado: 4 }] },
    ],
    chimes: [],
    own: (run) => new MineRun(run, MINA_DEF),
    talks: [
      { id: 'inicio', ...pt(0, 24, 1), r: 4 },
      { id: 'pozo', ...pt(0, 24, -34.6), r: 3 },
      { id: 'lago', ...pt(3.4, 9, -102), r: 3 },
      { id: 'huida', ...pt(-4, 8, -153), r: 3.4 },
      { id: 'refugio', ...pt(-1, 7, -230.5), r: 4 },
    ],
    says: ['telmo', 'bruna', 'nico'],
    echoes: [
      { id: 'placa', ...pt(6.4, 24, -7), text: finds['placa']! },
      { id: 'casco', ...pt(8.6, 21, -41.5), text: finds['casco']! },
      { id: 'tiza', ...pt(5.6, 9, -86), text: finds['tiza']! },
      { id: 'canario', ...pt(1.6, 8, -134.6), text: finds['canario']! },
      { id: 'carta', ...pt(5.6, 7, -224.6), text: finds['carta']! },
    ],
    lessons: [
      { id: 'lampara', ...pt(0, 24, -19), r: 7, text: tips['lampara']!, during: 'entrada', until: (e) => e.type === 'spotted' },
      { id: 'pared', ...pt(0, 24, -29), r: 6, text: tips['pared']!, until: (e) => e.type === 'vein' && e.what === 'abre' },
      { id: 'telmo', ...pt(7, 9, -43), r: 11, text: tips['telmo']!, until: (e) => e.type === 'freed' },
      { id: 'grisu', ...pt(0, 9, -80), r: 15, text: tips['grisu']!, during: 'vias', until: (e) => e.type === 'vein' && e.what === 'estalla' },
      { id: 'tres', ...pt(1.5, 9, -95.5), r: 6, text: tips['tres']!, until: (e) => e.type === 'vein' && e.id === 'vias' && e.what === 'abre' },
      { id: 'lago', ...pt(3.4, 9, -102), r: 6, text: tips['lago']!, until: (e) => e.type === 'jump' },
      { id: 'huida', ...pt(-4, 8, -166), r: 14, text: tips['huida']!, until: (e) => e.type === 'vein' && e.id === 'huida' && e.what === 'abre' },
      { id: 'jefe', ...pt(0, 4, -264), r: 26, text: tips['jefe']!, during: 'jefe', until: (e) => e.type === 'spotted' && e.big },
    ],
    goals: [
      { text: goals['bajar']!, done: opened('primera'), path: [pt(0, 24, -29)] },
      { text: goals['telmo']!, done: opened('telmo'), path: [pt(0, 24, -34), pt(12, 9, -42.2)] },
      { text: goals['vias']!, done: opened('vias'), path: [pt(0, 9, -62), pt(4.9, 9, -97)] },
      { text: goals['bruna']!, done: opened('bruna'), path: [pt(3, 8.6, -108.4), pt(-5.6, 8, -119), pt(-11, 8, -131.2)] },
      { text: goals['nico']!, done: opened('nico'), path: [pt(-4, 8, -150), pt(-4, 8, -180), pt(-4, 7.6, -219)] },
      { text: goals['derrumbe']!, done: (p) => p.done, path: [pt(0, 7, -236), pt(0, 4, -264)] },
    ],
    clues: [],
    boss: {
      id: 'derrumbe', name: boss.name, title: boss.title, mercy: boss.mercy,
      zones: [zone(0, 4, -264, 15), zone(0, 4, -264, 13)], entries: [spot(0, 4, -251), spot(0, 4, -260)],
      gates: ['rastrillo'], moves: [], floor: [], crown: 2.2,
      floors: [0.5], tender: { ms: 4600, attack: 'pcorazon', falls: true },
      talks: { enter: 'entrada', rite: 'hundimiento', kneel: 'rendido', end: 'final' },
    },
    props: [],
  },
};
