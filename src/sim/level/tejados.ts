import { MARIO_TEXT } from '../../textos/capitulos';
import { W, N, E, box, deck, has, pt, spot, wall, zone, type V } from './build';
import type { BoxSolid, LevelDef, Mover, Progress, Prop, Solid } from './types';

/**
 * «¿Dónde está el gato?». Un pueblo de tejados a la hora de la siesta, de sur a norte (hacia -Z):
 * azotea → gateras → palomar → tejados con ecos falsos → contrapesos → toldos → mercado → palacio.
 */
const { talks, goals, tips, finds, places, boss, ending } = MARIO_TEXT;

/** Tejado de una casa: se pisa por arriba y debajo tiene cuatro paredes. */
const roof = (x: number, top: number, z: number, hx: number, hz: number): BoxSolid => deck(x, top, z, hx, hz, 'teja');
/** Pasarela de tablas que sale de la casa de enfrente. */
const plank = (id: string, x: number, top: number, z: number, hx: number, hz: number, away: V): Mover => ({ id, solid: box([x, top - 0.14, z], [hx, 0.14, hz], 'madera'), away, ms: 750, look: 'tablon' });
const awning = (id: string, x: number, top: number, z: number): Mover => ({ id, solid: box([x, top - 0.12, z], [1.7, 0.12, 1.7], 'madera'), away: [3.9, 0, 0], ms: 520, look: 'toldo' });
/** Hoja de madera azul que se abre hacia abajo. */
const hatch = (id: string, c: V, h: V, placed: boolean): Mover => ({ id, solid: box(c, h, 'madera'), away: [0, -h[1] * 2 - 0.4, 0], ms: placed ? 700 : 320, placed, look: 'portillo' });
/** Fachada que cruza el camino con un hueco de `gap` metros de medio ancho en medio. */
const front = (y: number, z: number, wide: number, gap: number, height: number, lintel: number): BoxSolid[] => {
  const side = (wide - gap) / 2;
  return [
    ...[-1, 1].map((s) => wall(s * (gap + side), y, z, side, height, 0.8)),
    box([0, y + lintel + (height - lintel) / 2, z], [gap, (height - lintel) / 2, 0.8], 'muro'),
  ];
};

/** Puestos del mercado: x, z y hacia dónde dan la espalda. */
export const STALLS = [[-12.7, -177.5, -1], [-12.7, -182.4, -1], [12.7, -168.6, 1], [12.7, -174.6, 1]] as const;

const solids: Solid[] = [
  ...STALLS.map(([x, z]) => ({ ...wall(x, 12.6, z, 0.75, 1, 1.6), bare: true })),
  // La azotea de la siesta.
  deck(0, 0, -4, 7, 7),
  roof(0, 0.6, -20.5, 6, 7),
  ...front(0.6, -26.2, 12, 1.7, 8, 3.4),
  roof(0, 0.6, -33, 6, 6),
  // Una torre sola en medio de la calle, con su gatera: ahí solo llega un gato.
  wall(3.8, -7, -46.6, 0.9, 8.2, 0.9),
  // El palomar: la primera pelea.
  deck(0, 1.2, -60, 11, 10.5),
  ...front(1.2, -69.7, 15, 2, 7, 3.6),
  // Tres tejados y tres maullidos: a la derecha está el bueno.
  roof(0, 1.2, -74.5, 5, 4),
  roof(-13.5, 1.8, -80, 5, 5),
  roof(13.5, 1.8, -80, 5, 5),
  roof(14, 3.4, -93, 5, 5),
  roof(27.5, 3.8, -96, 4.5, 4.5),
  // La calle de los contrapesos.
  roof(2, 5, -104, 6, 5),
  // El lavadero: la segunda, con el primer ovillo.
  deck(2, 5, -129.5, 10, 8.5),
  roof(2, 5.6, -151.5, 3.4, 3),
  // La casa de los toldos.
  wall(11.4, -6, -158, 2.2, 23, 9),
  // El mercado de la sardina.
  deck(0, 12.6, -176, 14, 10.5),
  ...front(12.6, -185.7, 17, 2, 8, 3.6),
  roof(0, 12.6, -191, 5, 5),
  // La puerta del palacio.
  roof(0, 16, -215.5, 6, 6),
  ...front(16, -222.3, 20, 2.4, 10, 5),
  // El tejado de la Marquesa.
  deck(0, 16, -240, 17, 17.5),
  // Las cuatro torres de la lana, con su gatera.
  ...([[-14.6, -228], [14.6, -228], [-14.6, -252], [14.6, -252]] as const).map(([x, z]) => wall(x, 16, z, 1.5, 5, 1.5)),
  // La del lavadero y las dos del mercado.
  wall(-6.6, 5, -134.6, 1.3, 5, 1.3),
  ...([[-12.4, -169.5], [12.4, -181.5]] as const).map(([x, z]) => wall(x, 12.6, z, 1.4, 5, 1.4)),
  // Chimeneas donde se estorba poco.
  ...([[-8.5, 1.2, -55], [8.5, 1.2, -64], [-6, 12.6, -181], [6, 12.6, -170.5]] as const).map(([x, y, z]) => wall(x, y, z, 0.7, 2.6, 0.7)),
];

const movers: Mover[] = [
  hatch('postigo', [0, 2.3, -26.2], [1.7, 1.7, 0.25], true),
  plank('tabla', 0, 1, -44.3, 1.5, 5.6, [0, -0.5, -11.4]),
  hatch('cancela', [0, 3, -69.7], [2, 1.8, 0.25], false),
  hatch('cancela2', [0, 3, -69.7], [2, 1.8, 0.25], true),
  plank('contrapeso1', 2, 5, -115, 1.5, 6.2, [0, -0.5, -11.6]),
  plank('contrapeso2', 2, 5.4, -143.3, 1.5, 5.6, [0, -0.6, 11.2]),
  awning('toldo1', 7.4, 7.5, -155.6),
  awning('toldo2', 7.4, 9.3, -159.8),
  awning('toldo3', 7.4, 11.1, -163.8),
  hatch('verja', [0, 14.4, -185.7], [2, 1.8, 0.25], false),
  hatch('verja2', [0, 14.4, -185.7], [2, 1.8, 0.25], true),
  hatch('porton', [0, 18.5, -222.3], [2.4, 2.5, 0.35], true),
  hatch('rastrillo', [0, 18.5, -221.7], [2.4, 2.5, 0.2], false),
];

const props: Prop[] = [
  { kind: 'tendedero', x: -3.4, y: 0, z: -8.6, yaw: 0 },
  { kind: 'tendedero', x: 4, y: 1.2, z: -53, yaw: 0.2 },
  { kind: 'tendedero', x: -8.5, y: 12.6, z: -176, yaw: E },
];

/** Donde estuvo el chasquido de una puerta. */
const learned = (id: string) => (p: Progress): boolean => p.learned.includes(id);

export const TEJADOS: LevelDef = {
  name: MARIO_TEXT.title,
  solids,
  spawn: spot(0, 0, 0),
  roamRadius: 400,
  voidY: -9,
  residents: [],
  // Veletas.
  anchors: [{ x: 0, y: 21.5, z: -205 }],
  region: {
    id: 'tejados', title: MARIO_TEXT.title, intro: MARIO_TEXT.intro, ending,
    checkpoints: [
      { id: 'azotea', name: places['azotea']!, ...spot(0, 0, 0) },
      { id: 'palomar', name: places['palomar']!, ...spot(0, 1.2, -73) },
      { id: 'contrapesos', name: places['contrapesos']!, ...spot(3.5, 5, -101.5) },
      { id: 'toldos', name: places['toldos']!, ...spot(0.6, 5.6, -151) },
      { id: 'mercado', name: places['mercado']!, ...spot(0, 12.6, -190) },
      { id: 'antesala', name: places['antesala']!, ...spot(0, 16, -212.5) },
    ],
    movers,
    encounters: [
      {
        id: 'palomar', zone: zone(0, 1.2, -59.5, 10), wake: 7.5, gates: ['cancela'], moves: ['cancela2'], entry: spot(0, 1.2, -51.5),
        waves: [{ pabilo: 4 }, { pabilo: 4, celador: 1 }],
      },
      {
        id: 'lavadero', zone: zone(2, 5, -129.5, 9.5), wake: 6.5, gates: [], moves: [], entry: spot(2, 5, -123),
        waves: [{ pabilo: 5 }, { pabilo: 4, goteron: 2 }],
      },
      {
        id: 'mercado', zone: zone(0, 12.6, -175.5, 11), wake: 7, gates: ['verja'], moves: ['verja2'], entry: spot(3, 12.6, -168),
        waves: [{ pabilo: 7 }, { pabilo: 5, celador: 2, goteron: 1 }, { sacristan: 1, pabilo: 7, celador: 1 }],
      },
    ],
    chimes: [],
    gateras: [
      { id: 'postigo', ...spot(3.4, 0.6, -25.1, 0), need: 1, moves: ['postigo'] },
      { id: 'tabla', ...spot(3.8, 1.2, -46.6, 0), need: 1, moves: ['tabla'] },
      { id: 'contrapeso1', ...spot(6.6, 5, -108, 0), need: 2, moves: ['contrapeso1'], hold: 6500 },
      { id: 'lana0', ...spot(-4.9, 5, -134.6, E), need: 1, moves: [], drop: pt(-3, 9.6, -133), rest: 9000 },
      { id: 'contrapeso2', ...spot(6, 5, -136.4, 0), need: 2, moves: ['contrapeso2'], hold: 6000 },
      { id: 'toldos', ...spot(4.6, 5.6, -153.4, 0), need: 3, moves: ['toldo1', 'toldo2', 'toldo3'], hold: 9500 },
      { id: 'lana1', ...spot(-10.6, 12.6, -169.5, E), need: 2, moves: [], drop: pt(-8.4, 17.5, -170.5), rest: 11_000 },
      { id: 'lana2', ...spot(10.6, 12.6, -181.5, W), need: 2, moves: [], drop: pt(8.4, 17.5, -180.5), rest: 11_000 },
      { id: 'porton', ...spot(4.6, 16, -221.1, 0), need: 4, moves: ['porton'] },
      { id: 'torre1', ...spot(-12.6, 16, -228, E), need: 2, moves: [], drop: pt(-10.6, 21.5, -230), rest: 17_000 },
      { id: 'torre2', ...spot(12.6, 16, -228, W), need: 2, moves: [], drop: pt(10.6, 21.5, -230), rest: 17_000 },
      { id: 'torre3', ...spot(-12.6, 16, -252, E), need: 2, moves: [], drop: pt(-10.6, 21.5, -250), rest: 17_000 },
      { id: 'torre4', ...spot(12.6, 16, -252, W), need: 2, moves: [], drop: pt(10.6, 21.5, -250), rest: 17_000 },
    ],
    trail: {
      spots: [
        { ...spot(0, 0.6, -16, N), from: 'azotea', flee: 9 },
        { ...spot(-3.6, 0.6, -36.5, N), from: 'azotea', flee: 6.5 },
        { ...spot(-8.5, 3.8, -55, N), from: 'azotea', flee: 7 },
        { ...spot(15, 1.8, -81.5, N), from: 'palomar', flee: 7 },
        { ...spot(15.5, 3.4, -95.5, N), from: 'palomar', flee: 6.5 },
        { ...spot(-1.5, 5, -106.5, N), from: 'contrapesos', flee: 6 },
        { ...spot(-6.6, 10, -134.6, N), from: 'contrapesos', flee: 6.5 },
        { ...spot(0.4, 5.6, -153.4, N), from: 'contrapesos', flee: 5 },
        { ...spot(6, 15.2, -170.5, N), from: 'toldos', flee: 8 },
        { ...spot(3, 12.6, -194, N), from: 'mercado', flee: 6 },
        { ...spot(-3.6, 16, -218.5, N), from: 'antesala', flee: 5.5 },
        // Con ella. No se va.
        { ...spot(0, 16, -254.5, 0), from: 'antesala', flee: 0 },
      ],
      others: [
        { id: 'impostor1', ...pt(-15, 1.8, -82), near: 22 },
        { id: 'impostor2', ...pt(29, 3.8, -97.5), near: 18 },
      ],
    },
    talks: [
      { id: 'inicio', ...pt(0, 0, 0), r: 4 },
      { id: 'bifurcacion', ...pt(0, 1.2, -75), r: 3.4 },
      { id: 'contrapesos', ...pt(2, 5, -104), r: 5 },
      { id: 'mercado', ...pt(3, 12.6, -168.5), r: 4 },
      { id: 'porton', ...pt(0, 16, -216), r: 4 },
    ].filter((t) => t.id in talks),
    echoes: [
      { id: 'impostor1', ...pt(-15, 1.8, -82), text: finds['impostor1']! },
      { id: 'impostor2', ...pt(29, 3.8, -97.5), text: finds['impostor2']! },
      { id: 'cartel1', ...pt(9.4, 1.2, -52), text: finds['cartel1']! },
      { id: 'cartel2', ...pt(-3.6, 5, -101), text: finds['cartel2']! },
      { id: 'cartel3', ...pt(4.4, 16, -212), text: finds['cartel3']! },
    ],
    lessons: [
      { id: 'gatera', ...pt(1.5, 0.6, -22), r: 7, text: tips['gatera']!, until: (e) => e.type === 'gatera' && e.id === 'postigo' && e.what === 'llena' },
      { id: 'puente', ...pt(1.5, 0.6, -36), r: 7, text: tips['puente']!, until: (e) => e.type === 'gatera' && e.id === 'tabla' && e.what === 'llena' },
      { id: 'pesos', ...pt(3, 5, -106), r: 6, text: tips['pesos']!, until: (e) => e.type === 'gatera' && e.id === 'contrapeso1' && e.what === 'llena' },
      { id: 'toldos', ...pt(2, 5.6, -151.5), r: 5, text: tips['toldos']!, until: (e) => e.type === 'gatera' && e.id === 'toldos' && e.what === 'llena' },
      { id: 'ovillo', ...pt(2, 5, -129.5), r: 14, text: tips['ovillo']!, during: 'lavadero', until: (e) => e.type === 'gatera' && e.what === 'llena' },
      { id: 'gancho', ...pt(0, 12.6, -192), r: 5, text: tips['gancho']!, until: (e) => e.type === 'hookGrab' && e.mode === 'ir' },
      { id: 'porton', ...pt(1.5, 16, -218), r: 5, text: tips['porton']!, until: (e) => e.type === 'gatera' && e.id === 'porton' && e.what === 'llena' },
      { id: 'jefa', ...pt(0, 16, -240), r: 24, text: tips['jefa']!, during: 'jefe', until: (e) => e.type === 'belly' },
    ],
    goals: [
      { text: goals['maullido']!, done: has('cleared', 'palomar'), path: [pt(0, 1.2, -60)] },
      { text: goals['maullido']!, done: learned('contrapesos'), path: [pt(2, 5, -104)] },
      { text: goals['contrapesos']!, done: learned('mercado'), path: [pt(0, 12.6, -169)] },
      { text: goals['mercado']!, done: has('cleared', 'mercado'), path: [pt(0, 12.6, -176)] },
      { text: goals['palacio']!, done: has('rung', 'porton'), path: [pt(0, 16, -216)] },
      { text: goals['marquesa']!, done: (p) => p.done, path: [pt(0, 16, -240)] },
    ],
    clues: [],
    boss: {
      id: 'marquesa', name: boss.name, title: boss.title, mercy: boss.mercy,
      zones: [zone(0, 16, -240, 14.5)], entries: [spot(0, 16, -226.5)],
      gates: ['rastrillo'], moves: [], floor: [], crown: 1.6,
      floors: [0.5], tender: { ms: 5200, attack: 'tmimo' },
      talks: { enter: 'entrada', rite: 'enfado', kneel: 'rendida', end: 'final' },
    },
    props,
  },
};
