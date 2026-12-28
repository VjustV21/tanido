import type { BoxSolid, Encounter, LevelDef, Mover, Progress, Prop, Solid, Spot, Surface, Zone } from './types';

/**
 * La Caída: el barrio de los campaneros, detenido en el instante en que se venía abajo.
 * Se entra por el sur y se sube hacia el norte: calle, patio, plaza con dos alas en cualquier orden,
 * atrio, y el campanario por fuera hasta la cima.
 */
type V = readonly [number, number, number];
const N = Math.PI;
const E = Math.PI / 2;
const W = -Math.PI / 2;

const box = (c: V, h: V, surface: Surface, extra: Partial<BoxSolid> = {}): BoxSolid => ({ kind: 'box', c, h, surface, ...extra });
/** Plataforma por su cara de arriba. */
const deck = (x: number, top: number, z: number, hx: number, hz: number, surface: Surface = 'losa', hy = 1.5): BoxSolid => box([x, top - hy, z], [hx, hy, hz], surface);
/** Pared por su base. */
const wall = (x: number, y: number, z: number, hx: number, height: number, hz: number, extra: Partial<BoxSolid> = {}): BoxSolid => box([x, y + height / 2, z], [hx, height / 2, hz], 'muro', extra);
const post = (x: number, y: number, z: number, r: number, height: number): Solid => ({ kind: 'cyl', c: [x, y + height / 2, z], r, hh: height / 2, surface: 'columna' });
const spot = (x: number, y: number, z: number, yaw = N): Spot => ({ x, y: y + 0.05, z, yaw });
const zone = (x: number, y: number, z: number, r: number): Zone => ({ x, y, z, r });

const PLAZA = { x: 0, y: 8, z: -116, r: 24 } as const;
const TOWER = { x: 0, z: -212, top: 34, low: 20 } as const;

const solids: Solid[] = [
  // Descansillo y calle.
  deck(0, 0, 0, 6, 7),
  wall(0, 0, 7.3, 6, 5, 0.4),
  deck(0, 0, -15.75, 4, 5.25),
  deck(0, 3, -25.5, 5, 4.5, 'losa', 3),
  // Patio de los Fundidores.
  deck(0, 2, -49, 15, 15),
  box([-18, 3, -49], [3, 5, 15], 'muro'),
  box([18, 4, -49], [3, 6, 15], 'muro'),
  box([-12.9, 3.3, -60.6], [1.9, 1.3, 1.9], 'madera'),
  ...[-34.5, -63.5].flatMap((z) => [-9, 9].map((x) => wall(x, 2, z, 6, 5, 0.5))),
  deck(0, 2, -68, 4, 4),
  // Plaza de la Media Hora.
  { kind: 'cyl', c: [PLAZA.x, PLAZA.y - 1.5, PLAZA.z], r: PLAZA.r, hh: 1.5, surface: 'losa' },
  { kind: 'cyl', c: [PLAZA.x, PLAZA.y + 0.45, PLAZA.z], r: 3.2, hh: 0.45, surface: 'columna' },
  post(PLAZA.x, PLAZA.y + 0.9, PLAZA.z, 0.9, 4.6),
  ...[-5.7, 5.7].map((x) => post(x, 8, -139.2, 0.9, 9)),
  // Ala oeste: el muro corrido y el taller de cera.
  deck(-28, 8, -116, 4, 4),
  box([-40, 11.5, -120.6], [7.5, 4.5, 0.5], 'muro', { runnable: true }),
  deck(-62, 8, -116, 14, 13),
  { kind: 'cyl', c: [-66, 8.7, -108.5], r: 1.7, hh: 0.7, surface: 'bronce' },
  { kind: 'cyl', c: [-57, 8.7, -124], r: 1.7, hh: 0.7, surface: 'bronce' },
  { kind: 'cyl', c: [-73, 8.15, -116], r: 2.3, hh: 0.15, surface: 'columna' },
  wall(-62, 8, -129.5, 14, 6, 0.5),
  // Ala este: los tendederos, a los que solo se llega con gancho.
  deck(28, 8, -116, 4, 4),
  deck(70, 14, -120, 14, 13),
  { kind: 'cyl', c: [81, 14.15, -120], r: 2.3, hh: 0.15, surface: 'columna' },
  ...([[62, -127], [62, -113], [74, -129], [74, -111]] as const).map(([x, z]) => post(x, 14, z, 0.35, 5)),
  // Corro hundido, al sureste y por debajo de la plaza.
  deck(36, 3, -86, 12, 12),
  // Escalinata y atrio.
  deck(0, 8, -143, 4, 4),
  ...Array.from({ length: 5 }, (_, i) => box([0, 7.4 + i * 0.4, -147.5 - i], [4, 1, 0.5], 'losa')),
  deck(0, 10, -169, 18, 17),
  ...[-11, 11].flatMap((x) => [wall(x, 10, -152.6, 7, 3, 0.5), wall(x, 10, -185.4, 7, 4.5, 0.5)]),
  ...[-17.5, 17.5].map((x) => wall(x, 10, -169, 0.5, 6, 12)),
  // Campanario: la subida por fuera.
  box([TOWER.x, -5.1, TOWER.z], [16, 25, 16], 'muro'),
  deck(TOWER.x, TOWER.low, TOWER.z, 15, 15, 'losa', 0.3),
  deck(3, 11, -189.5, 2.4, 2, 'roca', 0.6),
  deck(9.5, 13.2, -193.3, 3, 2.5, 'roca', 0.6),
  deck(18.5, 15.5, -199, 2.5, 3.5, 'roca', 0.6),
  box([16.3, 20.5, -210], [0.3, 5, 6.5], 'muro', { runnable: true }),
  deck(18.5, 17, -222, 2.5, 4, 'roca', 0.6),
  deck(6.5, 26.5, -230.8, 5.5, 2.6, 'roca', 0.6),
  deck(-7, 28.5, -230.8, 3, 2.6, 'roca', 0.6),
  deck(-18.5, 31, -225, 2.5, 4, 'roca', 0.6),
  deck(-20.5, 34, -211, 4.5, 6, 'losa', 0.7),
  // Caja hueca: abajo pelea la segunda mitad.
  box([0, 27, -227.5], [16, 7, 0.5], 'muro'),
  // El muro sur tiene un vano: cegado durante el duelo, salida después.
  ...[-9.25, 9.25].map((x) => box([x, 27, -196.5], [6.75, 7, 0.5], 'muro')),
  box([0, 29.5, -196.5], [2.5, 4.5, 0.5], 'muro'),
  ...[-15.5, 15.5].map((x) => box([x, 27, TOWER.z], [0.5, 7, 15], 'muro')),
  ...[-15, 15].flatMap((x) => [-15, 15].map((z) => post(x, TOWER.top, TOWER.z + z, 0.95, 10))),
  ...[-196.5, -227.5].map((z) => wall(0, TOWER.top, z, 14, 1.1, 0.3)),
  wall(15.5, TOWER.top, TOWER.z, 0.3, 1.1, 14),
  ...[-219.6, -202.4].map((z) => wall(-15.5, TOWER.top, z, 0.3, 1.1, 6.4)),
];

// Pretil de la plaza, abierto a los cuatro vientos y hacia el corro.
const OPEN = [0, N, E, W, 0.876];
for (let i = 0; i < 32; i++) {
  const a = (i / 32) * Math.PI * 2;
  if (OPEN.some((o) => Math.abs(Math.atan2(Math.sin(a - o), Math.cos(a - o))) < 0.21)) continue;
  solids.push(box([PLAZA.x + Math.sin(a) * 23.5, PLAZA.y + 0.5, PLAZA.z + Math.cos(a) * 23.5], [2.32, 0.5 + (i % 3) * 0.1, 0.35], 'muro', { ry: a }));
}

/** Puerta que se hunde en el suelo. */
const door = (id: string, c: V, h: V, placed: boolean): Mover => ({ id, solid: box(c, h, 'bronce'), away: [0, -h[1] * 2 - 0.4, 0], ms: placed ? 1300 : 320, placed, look: 'puerta' });
/** Trozo de barrio detenido en el aire. */
const chunk = (id: string, x: number, top: number, z: number, hx: number, hz: number, away: V, ms = 1500): Mover => ({ id, solid: deck(x, top, z, hx, hz, 'losa', 0.45), away, ms, look: 'escombro' });

const movers: Mover[] = [
  door('patio_sur', [0, 4.5, -34.5], [3, 2.5, 0.35], false),
  door('patio_norte', [0, 4.5, -63.5], [3, 2.5, 0.35], true),
  chunk('grada1', 0, 3.6, -76, 2.8, 2, [-7, 11, 3], 1100),
  chunk('grada2', 1, 5.2, -82, 2.8, 2, [9, 14, -2], 1500),
  chunk('grada3', -0.4, 6.8, -88, 2.8, 2, [-6, 19, -4], 1900),
  door('plaza_oeste', [-23.6, 10, -116], [0.35, 2, 5], true),
  door('plaza_este', [23.6, 10, -116], [0.35, 2, 5], true),
  door('torre_a', [-2.45, 11.5, -139.4], [2.45, 3.5, 0.35], true),
  door('torre_b', [2.45, 11.5, -139.4], [2.45, 3.5, 0.35], true),
  chunk('puente_oeste', -40, 8, -113.6, 8.2, 1.7, [3, 20, 9], 1800),
  chunk('puente_este_a', 51, 12, -116, 3.5, 1.9, [4, 17, 8], 1400),
  chunk('puente_este_b', 39.5, 10, -116, 4, 1.9, [-5, 21, 7], 1900),
  door('atrio_sur', [0, 12.5, -152.6], [4, 2.5, 0.35], false),
  door('atrio_norte', [0, 12.5, -185.4], [4, 2.5, 0.35], true),
  door('salida', [0, 22.5, -196.5], [2.5, 2.5, 0.4], true),
  door('cima', [-15.5, 36.4, -211], [0.35, 2.4, 2.4], false),
];

const encounters: Encounter[] = [
  { id: 'patio', zone: zone(0, 2, -49, 13), wake: 12, waves: [{ pabilo: 3 }, { pabilo: 6 }], gates: ['patio_sur', 'patio_norte'], moves: ['patio_norte'], entry: spot(0, 2, -38) },
  { id: 'plaza', zone: zone(0, 8, -116, 20), wake: 17, waves: [{ pabilo: 5, celador: 1 }, { pabilo: 5, celador: 2 }], gates: [], moves: ['plaza_oeste', 'plaza_este'], entry: spot(0, 8, -98) },
  { id: 'cera', zone: zone(-62, 8, -116, 11.5), wake: 11.5, waves: [{ pabilo: 4, goteron: 2 }, { pabilo: 4, goteron: 2, celador: 1 }], gates: [], moves: [], entry: spot(-50.5, 8, -116, W) },
  { id: 'telas', zone: zone(70, 14, -120, 11.5), wake: 11.5, waves: [{ polilla: 4, pabilo: 2 }, { polilla: 4, celador: 1, pabilo: 3 }], gates: [], moves: [], entry: spot(58.5, 14, -118, E) },
  { id: 'corro', zone: zone(36, 3, -86, 10.5), waves: [{ sacristan: 1, pabilo: 5 }, { sacristan: 2, polilla: 3, goteron: 2 }], gates: [], moves: [], entry: spot(29, 3, -92, 0.7) },
  {
    id: 'atrio', zone: zone(0, 10, -169, 14.5), wake: 13,
    waves: [{ pabilo: 6, goteron: 2 }, { pabilo: 4, celador: 2, polilla: 3 }, { sacristan: 1, pabilo: 9, celador: 2, goteron: 2, polilla: 2 }],
    gates: ['atrio_sur', 'atrio_norte'], moves: ['atrio_norte'], entry: spot(0, 10, -157),
  },
];

const has = (list: keyof Pick<Progress, 'cleared' | 'rung'>, ...ids: string[]) => (p: Progress): boolean => ids.every((i) => p[list].includes(i));
const pt = (x: number, y: number, z: number) => ({ x, y, z });
const WEST = [pt(-20, 8, -116), pt(-29, 8, -117), pt(-50, 8, -116), pt(-73, 8.3, -116)];
const EAST = [pt(20, 8, -116), pt(29, 8, -116), pt(58, 14, -118), pt(81, 14.3, -120)];

const props: Prop[] = [
  { kind: 'arco', x: 0, y: 0, z: 5.8, yaw: 0 },
  { kind: 'farol', x: -4.6, y: 0, z: -5.4, yaw: 0 },
  { kind: 'farol', x: 3.2, y: 0, z: -19.4, yaw: 0 },
  { kind: 'casa', x: -11, y: -1, z: -14, yaw: E, s: 1.1 },
  { kind: 'casa', x: 12.5, y: 1, z: -20, yaw: W, s: 1.25 },
  { kind: 'casa', x: 11, y: -3, z: -3, yaw: W },
  { kind: 'casa', x: -13, y: 3, z: 2, yaw: E, s: 0.9 },
  { kind: 'farol', x: -4, y: 3, z: -28.6, yaw: 0 },
  { kind: 'arco', x: 0, y: 2, z: -34.5, yaw: 0, s: 1.05 },
  { kind: 'arco', x: 0, y: 2, z: -63.5, yaw: 0, s: 1.05 },
  { kind: 'cuba', x: 12.6, y: 2, z: -55, yaw: 0 },
  { kind: 'cuba', x: 12.4, y: 2, z: -44, yaw: 1 },
  { kind: 'estandarte', x: -14.9, y: 7.4, z: -44, yaw: E },
  { kind: 'estandarte', x: -14.9, y: 7.4, z: -53, yaw: E },
  { kind: 'estandarte', x: 14.9, y: 8.6, z: -50, yaw: W },
  { kind: 'farol', x: -8, y: 2, z: -36.2, yaw: 0 },
  { kind: 'farol', x: 8, y: 2, z: -61.8, yaw: 0 },
  { kind: 'farol', x: 3.2, y: 2, z: -71, yaw: 0 },
  { kind: 'casa', x: -14, y: -4, z: -79, yaw: 0.7, s: 1.2 },
  { kind: 'casa', x: 16, y: 3, z: -78, yaw: -0.9, s: 0.9 },
  { kind: 'reloj', x: 0, y: 8.9, z: -116, yaw: 0 },
  ...[0.45, -0.5, 2.2, -2.2, 2.75, -2.75].map((a): Prop => ({ kind: 'farol', x: Math.sin(a) * 21.6, y: 8, z: -116 + Math.cos(a) * 21.6, yaw: 0 })),
  { kind: 'arco', x: 0, y: 8, z: -139.2, yaw: 0, s: 1.75 },
  { kind: 'casa', x: -20, y: 4, z: -146, yaw: 0.8, s: 1.5 },
  { kind: 'casa', x: 21, y: 5, z: -147, yaw: -0.8, s: 1.5 },
  { kind: 'casa', x: -27, y: 1, z: -92, yaw: 2.3, s: 1.3 },
  { kind: 'velas', x: -70, y: 8, z: -126.5, yaw: 0, s: 1.2 },
  { kind: 'velas', x: -54, y: 8, z: -127.6, yaw: 1 },
  { kind: 'velas', x: -74.4, y: 8, z: -106, yaw: 2, s: 1.4 },
  { kind: 'velas', x: -50.5, y: 8, z: -105, yaw: 3 },
  { kind: 'estandarte', x: -56, y: 13.4, z: -128.9, yaw: 0 },
  { kind: 'estandarte', x: -68, y: 13.4, z: -128.9, yaw: 0 },
  { kind: 'casa', x: -66, y: 4, z: -138, yaw: 0, s: 1.5 },
  { kind: 'tendedero', x: 62, y: 18.4, z: -120, yaw: 0, s: 7 },
  { kind: 'tendedero', x: 74, y: 18.4, z: -120, yaw: 0, s: 9 },
  { kind: 'farol', x: 57.4, y: 14, z: -109, yaw: 0 },
  { kind: 'farol', x: 83, y: 14, z: -131, yaw: 0 },
  { kind: 'casa', x: 73, y: 8, z: -141, yaw: 0, s: 1.4 },
  { kind: 'casa', x: 91, y: 10, z: -121, yaw: W, s: 1.4 },
  { kind: 'farol', x: 25.4, y: 3, z: -75.4, yaw: 0 },
  { kind: 'farol', x: 46.6, y: 3, z: -96.6, yaw: 0 },
  { kind: 'casa', x: 55, y: 0, z: -84, yaw: W, s: 1.2 },
  { kind: 'farol', x: -3.4, y: 8, z: -146, yaw: 0 },
  { kind: 'farol', x: 3.4, y: 8, z: -146, yaw: 0 },
  { kind: 'estandarte', x: -16.9, y: 15.6, z: -162, yaw: E },
  { kind: 'estandarte', x: -16.9, y: 15.6, z: -176, yaw: E },
  { kind: 'estandarte', x: 16.9, y: 15.6, z: -162, yaw: W },
  { kind: 'estandarte', x: 16.9, y: 15.6, z: -176, yaw: W },
  { kind: 'arco', x: 0, y: 10, z: -152.6, yaw: 0, s: 1.35 },
  { kind: 'arco', x: 0, y: 10, z: -185.4, yaw: 0, s: 1.35 },
  // Fachada de la torre: el reloj que mira al barrio.
  { kind: 'reloj', x: 0, y: 14.4, z: -195.7, yaw: 0, s: 2 },
  ...[-10, 10].map((x): Prop => ({ kind: 'estandarte', x, y: 31, z: -195.9, yaw: 0, s: 2.6 })),
  { kind: 'velas', x: -15.6, y: 10, z: -154.6, yaw: 0 },
  { kind: 'velas', x: 15.6, y: 10, z: -183.4, yaw: 2 },
  { kind: 'farol', x: 11.8, y: 13.2, z: -191.6, yaw: 0 },
  { kind: 'farol', x: 20.4, y: 17, z: -225.2, yaw: 0 },
  { kind: 'farol', x: -9.4, y: 28.5, z: -232.6, yaw: 0 },
  { kind: 'farol', x: -24, y: 34, z: -206, yaw: 0 },
  { kind: 'cuerdas', x: 0, y: 20, z: -212, yaw: 0 },
  { kind: 'campana', x: 0, y: 45, z: -212, yaw: 0, s: 5 },
  { kind: 'velas', x: -12.6, y: 20, z: -224.4, yaw: 0, s: 1.3 },
  { kind: 'velas', x: 12.6, y: 20, z: -199.6, yaw: 1, s: 1.3 },
];

// Los adornos con los que se puede chocar son sólidos; el dibujo es suyo.
const BULK: Partial<Record<Prop['kind'], readonly [r: number, height: number]>> = { farol: [0.2, 3], cuba: [1.5, 1.7] };
for (const p of props) {
  const b = BULK[p.kind];
  if (b) solids.push({ kind: 'cyl', c: [p.x, p.y + b[1] / 2, p.z], r: b[0] * (p.s ?? 1), hh: b[1] / 2, surface: 'bronce', bare: true });
}

export const CAIDA: LevelDef = {
  name: 'La Caída',
  solids,
  spawn: spot(0, 0, 3),
  roamRadius: 20,
  voidY: -24,
  residents: [],
  anchors: [
    { x: 40, y: 15.5, z: -116 },
    { x: 51, y: 20, z: -119 },
    // Quien no quiera correr por la pared tiene otra manera de cruzar.
    { x: -40, y: 16.5, z: -112 },
    { x: 22, y: 13.5, z: -100 },
    { x: 21.5, y: 24, z: -210 },
    { x: 17.6, y: 27.5, z: -231.4 },
    { x: -12, y: 36, z: -205.5 },
  ],
  region: {
    id: 'caida',
    title: 'La Caída',
    checkpoints: [
      { id: 'descansillo', name: 'El descansillo', ...spot(0, 0, 3) },
      { id: 'calle', name: 'Calle de los Fundidores', ...spot(0, 3, -26) },
      { id: 'plaza', name: 'Plaza de la Media Hora', ...spot(0, 8, -96.5) },
      { id: 'escalinata', name: 'La escalinata', ...spot(0, 8, -143) },
      { id: 'cima', name: 'Bajo la última campana', ...spot(-21, 34, -207.5, E) },
    ],
    movers,
    encounters,
    chimes: [
      { id: 'gradas', ...spot(-2.4, 2, -69.6, 0.4), moves: ['grada1', 'grada2', 'grada3'] },
      { id: 'oeste', ...spot(-73.4, 8.3, -116, E), moves: ['torre_a', 'puente_oeste'] },
      { id: 'este', ...spot(81.4, 14.3, -120, W), moves: ['torre_b', 'puente_este_a', 'puente_este_b'] },
      { id: 'corro', ...spot(36, 3, -77, N), moves: [], wakes: 'corro' },
    ],
    echoes: [
      { id: 'silencio', ...pt(3.6, 0, -2), text: 'Cuando la Campana se partió, nadie la oyó romperse. Oímos el silencio, y el barrio se quedó a medio caer.' },
      { id: 'fundidores', ...pt(2.6, 2, -66.4), text: 'Fundíamos campanas pequeñas para las casas. Si tañes una, lo que la rodea recuerda cómo moverse.' },
      { id: 'badajo', ...pt(-18, 8, -49), text: 'Al Campanero le quitaron el badajo para que no volviera a tocar. Siguió subiendo cada noche, a golpear con lo que tuviera.' },
      { id: 'cereros', ...pt(-73.6, 8, -123), text: 'Los cereros se taparon los oídos para dejar de esperar la hora. La cera siguió subiendo.' },
      { id: 'telas', ...pt(80.4, 14, -128), text: 'Tendimos la ropa la víspera. Sigue mojada.' },
      { id: 'corro', ...pt(36, 3, -86), after: 'corro', text: 'Dijo que la última campanada era suya y que la bajaría a hombros. Lo dejamos subir solo.' },
      { id: 'cima', ...pt(-22.6, 34, -214.6), text: 'No guarda la torre: guarda el último sonido. Si él calla, habrá que admitir que terminó.' },
    ],
    lessons: [
      { id: 'andar', ...pt(0, 0, 1), r: 6, text: '{move} para moverte. {look} para mirar.', until: (e) => e.type === 'jump' || e.type === 'echoHeard' || e.type === 'dodge' },
      { id: 'saltar', ...pt(0, 0, -13), r: 14, text: '{jump} salta. Otra vez en el aire: doble salto.', until: (e) => e.type === 'jump' && e.kind === 'doble' },
      { id: 'golpear', ...pt(0, 2, -49), r: 15, during: 'patio', text: '{light} golpe ligero, {heavy} golpe pesado. Golpear te cura.', until: (e) => e.type === 'hit' && !e.bell, times: 8 },
      { id: 'destello', ...pt(0, 2, -49), r: 15, during: 'patio', text: 'Un destello avisa del golpe. Al verlo, {dodge} esquiva o {parry} lo para.', until: (e) => e.type === 'perfect' || e.type === 'parry', times: 2 },
      { id: 'tañer', ...pt(-1, 2, -68), r: 6, text: 'Golpea la campana muda: lo detenido recuerda cómo moverse.', until: (e) => e.type === 'chime' },
      { id: 'relevo', ...pt(0, 8, -116), r: 22, during: 'plaza', text: '{swap} cambia de arma sin cortar el combo.', until: (e) => e.type === 'swap', times: 2 },
      { id: 'lanzar', ...pt(0, 8, -116), r: 22, during: 'plaza', text: '{launcher} lanza por los aires a los ligeros: mantenlo y subes con ellos.', until: (e) => e.type === 'swing' && /launch/.test(e.attack), times: 2 },
      { id: 'escudo', ...pt(0, 8, -116), r: 22, during: 'plaza', text: 'El Celador solo cubre el frente. Rodéalo, o rompe su escudo con {heavy}.', until: (e) => e.type === 'guardBreak' || (e.type === 'death' && e.kind === 'celador') },
      { id: 'pared', ...pt(-28, 8, -116), r: 6, text: 'Salta en diagonal contra la banda coral para correr por la pared. {jump} despega.', until: (e) => e.type === 'wallrun' },
      { id: 'cera', ...pt(-62, 8, -116), r: 14, during: 'cera', text: 'La cera lanzada vuelve a su dueño si la golpeas o la paras.', until: (e) => e.type === 'reflect' },
      { id: 'gancho', ...pt(28, 8, -116), r: 6, text: 'Mira a la argolla y usa {hook}: te lleva hasta ella y te lanza hacia arriba.', until: (e) => e.type === 'hookGrab' && e.mode === 'ir' },
      { id: 'volar', ...pt(70, 14, -120), r: 14, during: 'telas', text: 'Las Polillas bajan al picar. {hook} las trae antes.', until: (e) => e.type === 'hookGrab' },
      { id: 'repique', ...pt(0, 10, -169), r: 18, during: 'atrio', text: 'Con la barra de Repique llena, {burst}: cada golpe suena dos veces.', own: { mario: 'Con la barra de Repique llena, {burst}: un eructo que envenena a todos los que tengas cerca.' }, until: (e) => e.type === 'burpStart' || (e.type === 'repique' && e.on) },
      { id: 'fijar', ...pt(-20.5, 34, -211), r: 7, text: '{lock} fija al rival: la cámara no lo pierde.', until: (e) => e.type === 'bossEnter' },
      { id: 'abrir', ...pt(0, 34, -212), r: 16, during: 'jefe', text: 'Su guardia no cede a golpes. Páralo con {parry} y contraataca con {light}: se abrirá.', until: (e) => e.type === 'guardBreak' },
    ],
    goals: [
      { text: 'Sigue la calle hacia la Campana', done: has('cleared', 'patio'), path: [pt(0, 0, -14), pt(0, 3, -26), pt(0, 2, -49)] },
      { text: 'Tañe la campana muda', done: has('rung', 'gradas'), path: [pt(0, 2, -62), pt(-2.4, 2, -69.6)] },
      { text: 'Sube a la plaza', done: has('cleared', 'plaza'), path: [pt(0, 3.6, -76), pt(-0.4, 6.8, -88), pt(0, 8, -110)] },
      { text: 'Dos campanas cierran el campanario. Tañe la del oeste, y la del este', done: (p) => p.rung.includes('oeste') || p.rung.includes('este'), path: WEST, alt: EAST },
      { text: 'Falta la campana del este', done: has('rung', 'este'), path: EAST },
      { text: 'Falta la campana del oeste', done: has('rung', 'oeste'), path: WEST },
      { text: 'El campanario está abierto. Cruza el atrio', done: has('cleared', 'atrio'), path: [pt(0, 8, -130), pt(0, 8, -143), pt(0, 10, -169)] },
      {
        text: 'Sube por fuera del campanario', done: (p) => p.boss > 0,
        path: [pt(0, 10, -183), pt(3, 11, -189.5), pt(9.5, 13.2, -193.3), pt(18.5, 15.5, -199), pt(18.5, 17, -222), pt(4.5, 26.5, -230.8), pt(-7, 28.5, -230.8), pt(-18.5, 31, -225), pt(-20.5, 34, -211), pt(0, 34, -212)],
      },
      { text: 'Haz callar al Campanero Hueco', done: (p) => p.done, path: [pt(-20.5, 34, -211), pt(0, 34, -212)] },
    ],
    boss: {
      id: 'campanero',
      name: 'El Campanero Hueco',
      title: 'guarda la última campanada',
      zones: [zone(TOWER.x, TOWER.top, TOWER.z, 13), zone(TOWER.x, TOWER.low, TOWER.z, 13)],
      entries: [spot(-12.4, TOWER.top, -211, E), spot(-11, TOWER.low, -211, E)],
      gates: ['cima'],
      moves: ['salida'],
      floor: [box([TOWER.x, TOWER.top - 0.5, TOWER.z], [15, 0.5, 15], 'losa')],
    },
    props,
  },
};
