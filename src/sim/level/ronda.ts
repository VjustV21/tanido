import { INA_TEXT } from '../../textos/capitulos';
import type { ChapterFoe } from '../enemies/defs';
import { RondaRun } from '../chapters/ronda';
import { E, W, box, deck, has, post, pt, spot, wall, zone, type V } from './build';
import type { BoxSolid, Encounter, LevelDef, Mover, Progress, Solid, Zone } from './types';

/**
 * «La última ronda». Una calle que sube y una plaza con un reloj parado; de la plaza salen cuatro caminos, en el orden que se quiera:
 * al oeste el canal y su puente, al este el casino, al noreste la escalinata del hotel y al noroeste los tejados. A las doce, otra vez la plaza.
 */
const { goals, tips, finds, places, boss, ending } = INA_TEXT;

/** Pared que no se ve: que nadie acabe un duelo de cabeza en el canal. */
const air = (x: number, y: number, z: number, hx: number, h: number, hz: number): BoxSolid => ({ ...wall(x, y, z, hx, h, hz), bare: true });
const gate = (id: string, c: V, h: V, look: 'verja' | 'persiana' | 'niebla' = 'verja', placed = false): Mover => ({ id, solid: box(c, h, 'bronce'), away: [0, look === 'persiana' ? h[1] * 2 + 0.2 : -h[1] * 2 - 0.3, 0], ms: placed ? 1300 : 420, placed, look });
const kerb = (x: number, top: number, z: number, hx: number, hz: number, hy = 1.5): Solid => deck(x, top, z, hx, hz, 'losa', hy);

export const PLAZA = { x: 0, y: 4, z: -62, h: 17 } as const;
export const PUENTE = { x: -47, y: 4.6, z: -62, hx: 9, hz: 3.4 } as const;
export const CASINO = { x: 37, y: 4, z: -62, hx: 11, hz: 9.4 } as const;
export const HOTEL = { x: 15, y: 9, z: -109, hx: 9, hz: 8 } as const;
export const TEJADO = { x: -15, y: 13, z: -124, hx: 9, hz: 8.6 } as const;

const solids: Solid[] = [
  // La calle de los Faroles.
  kerb(0, 4, -16, 6, 31),
  wall(-6.8, 4, -15, 0.8, 16, 30), wall(6.8, 4, -15, 0.8, 16, 30), wall(0, 4, 15.8, 7.6, 16, 0.8),
  ...([[-4.6, 6], [4.6, -1], [-4.6, -33], [4.6, -38]] as const).map(([x, z]) => post(x, 4, z, 0.16, 5)),
  // La plaza: un cuadro con cinco bocas.
  kerb(0, 4, -62, 17.4, 17.4),
  wall(-11.8, 4, -44.4, 5.8, 18, 0.8), wall(11.8, 4, -44.4, 5.8, 18, 0.8),
  wall(-17.8, 4, -53.4, 0.8, 18, 8.4), wall(-17.8, 4, -72, 0.8, 18, 7.6), wall(17.8, 4, -53.4, 0.8, 18, 8.4), wall(17.8, 4, -72, 0.8, 18, 7.6),
  wall(0, 4, -80.6, 6.8, 30, 1.6), wall(-15.6, 4, -79.8, 2.6, 18, 0.8), wall(15.6, 4, -79.8, 2.6, 18, 0.8),
  // El canal: muelle, barcas y puente.
  kerb(-22.4, 4, -62, 5, 6), wall(-22.4, 4, -55.2, 5, 14, 0.8), wall(-22.4, 4, -68.8, 5, 14, 0.8),
  deck(-31, 3.4, -58.4, 1.9, 1.9, 'madera', 0.8), deck(-35.4, 3.6, -64.6, 1.9, 1.9, 'madera', 0.8),
  kerb(PUENTE.x, PUENTE.y, PUENTE.z, PUENTE.hx, PUENTE.hz, 0.6),
  air(PUENTE.x, PUENTE.y, PUENTE.z - PUENTE.hz + 0.1, PUENTE.hx, 7, 0.2), air(PUENTE.x, PUENTE.y, PUENTE.z + PUENTE.hz - 0.1, PUENTE.hx, 7, 0.2),
  kerb(-61, 4.6, -62, 5, 5), wall(-66.8, 4.6, -62, 0.8, 14, 5.8), wall(-61, 4.6, -56.2, 5, 14, 0.8), wall(-61, 4.6, -67.8, 5, 14, 0.8),
  // El casino: un pasillo y una sala con cuatro mesas.
  kerb(21.4, 4, -62, 4.6, 2.6), wall(22, 4, -58.8, 3.4, 5, 0.6), wall(22, 4, -65.2, 3.4, 5, 0.6), box([22, 9.4, -62], [3.6, 0.4, 3.8], 'madera'),
  kerb(CASINO.x, 4, CASINO.z, CASINO.hx, CASINO.hz),
  wall(26.2, 4, -55.4, 0.8, 9, 3.6), wall(26.2, 4, -68.6, 0.8, 9, 3.6), wall(48.6, 4, -62, 0.8, 9, 10), wall(37, 4, -52, 11, 9, 0.8), wall(37, 4, -72, 11, 9, 0.8),
  ...([[31.4, -56.6], [43, -56.4], [31.4, -67.6], [43, -67.4]] as const).map(([x, z]): Solid => ({ kind: 'cyl', c: [x, 4.5, z], r: 1.35, hh: 0.5, surface: 'madera' })),
  // La escalinata del hotel.
  kerb(9.8, 4, -84.4, 3.6, 4.6, 1.2),
  ...Array.from({ length: 12 }, (_, i) => deck(11.6 + Math.min(3.4, i * 0.4), 4.4 + i * 0.4, -90.2 - i * 0.92, 4.6, 0.5, 'losa', 0.9)),
  kerb(HOTEL.x, HOTEL.y, HOTEL.z, HOTEL.hx, HOTEL.hz),
  wall(5.6, 4, -84.4, 0.6, 16, 4.6), wall(14, 4, -84.4, 0.6, 16, 4.6), wall(6, 4, -96, 0.8, 18, 6.4), wall(20.4, 4, -96, 0.8, 18, 6.4),
  wall(5.2, 9, -109, 0.8, 16, 8.4), wall(24.8, 9, -109, 0.8, 16, 8.4),
  wall(9, 9, -117.8, 3.4, 16, 0.8), wall(21, 9, -117.8, 3.4, 16, 0.8), box([15, 19, -117.8], [2.8, 6, 0.8], 'muro'),
  kerb(15, 9, -122, 5, 4.6), wall(9.4, 9, -122, 0.6, 7, 4.6), wall(20.6, 9, -122, 0.6, 7, 4.6), wall(15, 9, -127, 6, 7, 0.6), box([15, 16.2, -122], [6, 0.4, 5], 'madera'),
  // Los tejados: un patio de luces por el que se trepa, y arriba, dos azoteas.
  kerb(-9.8, 4, -84.4, 3.6, 4.6, 1.2), kerb(-10.6, 4, -93, 5.4, 4.4, 1.2),
  wall(-5.4, 4, -92, 0.8, 9.6, 6), wall(-13.8, 4, -84.6, 0.6, 13, 3.8), wall(-16.8, 4, -93, 0.8, 9.4, 5.2),
  deck(-14.4, 6.2, -90.6, 1.5, 1.7, 'madera', 1.1), deck(-8, 8.4, -92.4, 1.7, 1.5, 'madera', 0.4), deck(-13.6, 10.6, -95.4, 1.7, 1.5, 'madera', 0.4),
  kerb(-10.4, 12.6, -103.4, 6, 5.4, 4),
  kerb(TEJADO.x, TEJADO.y, TEJADO.z, TEJADO.hx, TEJADO.hz, 4),
  ...([[-9.2, 0], [9.2, 0]] as const).map(([dx]) => air(TEJADO.x + dx, 13, TEJADO.z, 0.2, 8, TEJADO.hz)),
  air(TEJADO.x, 13, TEJADO.z - TEJADO.hz - 0.2, TEJADO.hx, 8, 0.2), air(TEJADO.x - 6.2, 13, TEJADO.z + TEJADO.hz + 0.2, 3, 8, 0.2), air(TEJADO.x + 7.6, 13, TEJADO.z + TEJADO.hz + 0.2, 1.6, 8, 0.2),
];

const movers: Mover[] = [
  // Tras el Sereno se abre la calle.
  gate('verja', [0, 6, -30.6], [6, 2.2, 0.25], 'verja', true),
  gate('muelleE', [-38.6, 6.6, -62], [0.25, 2.2, 3.4]), gate('muelleO', [-55.6, 6.6, -62], [0.25, 2.2, 3.4]),
  gate('persiana', [26.2, 6.2, -62], [0.3, 2.3, 3], 'persiana'),
  gate('cadena', [15, 10.8, -100.8], [9, 2, 0.25]), gate('hotel', [15, 11, -117.8], [2.8, 2.2, 0.5], 'persiana', true),
  gate('alero', [TEJADO.x + 1.4, 16.8, TEJADO.z + TEJADO.hz + 0.2], [4.6, 4, 0.2], 'niebla'),
  // A las doce se cierra la plaza.
  gate('calle', [0, 6.4, -44.6], [6, 2.6, 0.25]), gate('oeste', [-17.6, 6.4, -63], [0.25, 2.6, 1.7]), gate('este', [17.6, 6.4, -63], [0.25, 2.6, 1.7]),
  gate('noroeste', [-9.8, 6.4, -79.8], [3.4, 2.6, 0.25]), gate('noreste', [9.8, 6.4, -79.8], [3.4, 2.6, 0.25]),
];

const duel = (id: string, who: ChapterFoe, z: Zone, wake: number, gates: string[], entry: Encounter['entry'], at: Encounter['entry'], moves: string[] = []): Encounter => ({ id, at, zone: z, wake, gates, moves, entry, waves: [{ [who]: 1 }] });
export const DUELS = ['sereno', 'canal', 'casino', 'hotel', 'azotea'] as const;
const road = (id: string, ...path: ReturnType<typeof pt>[]) => ({ done: (p: Progress) => p.cleared.includes(id), path });

export const RONDA: LevelDef = {
  name: INA_TEXT.title,
  solids,
  spawn: spot(0, 4, 10),
  roamRadius: 400,
  voidY: 0.4,
  residents: [],
  region: {
    id: 'ronda', title: INA_TEXT.title, intro: INA_TEXT.intro, ending,
    loose: true,
    checkpoints: [
      { id: 'parada', name: places['parada']!, ...spot(0, 4, 10) },
      { id: 'canal', name: places['canal']!, ...spot(-22.4, 4, -62, W) },
      { id: 'casino', name: places['casino']!, ...spot(21.6, 4, -62, E), r: 2.4 },
      { id: 'hotel', name: places['hotel']!, ...spot(9.8, 4, -84.6) },
      { id: 'azotea', name: places['azotea']!, ...spot(-10.4, 12.6, -102.4) },
      { id: 'plaza', name: places['plaza']!, ...spot(0, 4, -47.4), r: 4 },
    ],
    movers,
    encounters: [
      duel('sereno', 'sereno', zone(0, 4, -20, 5.4), 8.6, [], spot(0, 4, -10.4), spot(0, 4, -22, 0), ['verja']),
      duel('canal', 'esgrimista', zone(PUENTE.x, PUENTE.y, PUENTE.z, 8), 7.4, ['muelleE', 'muelleO'], spot(-41, 4.6, -62, W), spot(-51, 4.6, -62, E)),
      duel('casino', 'crupier', zone(CASINO.x + 0.6, 4, CASINO.z, 8.6), 9.6, ['persiana'], spot(28.8, 4, -62, E), spot(43, 4, -62, W)),
      duel('hotel', 'portero', zone(HOTEL.x, HOTEL.y, HOTEL.z, 7), 8.2, ['cadena'], spot(15, 9, -103), spot(15, 9, -113, 0), ['hotel']),
      duel('azotea', 'sombra', zone(TEJADO.x, TEJADO.y, TEJADO.z, 7.6), 8.6, ['alero'], spot(-14, 13, -117.4), spot(-17, 13, -128, 0.2)),
    ],
    chimes: [],
    own: (run) => new RondaRun(run),
    says: ['cuerda'],
    talks: [
      { id: 'inicio', ...pt(0, 4, 10), r: 4 },
      { id: 'sereno', ...pt(0, 4, -12), r: 3 }, { id: 'serenoFin', ...pt(0, 4, -20), r: 30, after: 'sereno' },
      { id: 'plaza', ...pt(0, 4, -47.4), r: 5, after: 'sereno' },
      { id: 'canal', ...pt(-40.4, 4.6, -62), r: 2.6 }, { id: 'canalFin', ...pt(-47, 4.6, -62), r: 20, after: 'canal' },
      { id: 'casino', ...pt(28.4, 4, -62), r: 2.4 }, { id: 'casinoFin', ...pt(37, 4, -62), r: 20, after: 'casino' },
      { id: 'hotel', ...pt(15, 9, -102.6), r: 3 }, { id: 'hotelFin', ...pt(15, 9, -109), r: 20, after: 'hotel' },
      { id: 'azotea', ...pt(-13.6, 13, -116.8), r: 3 }, { id: 'azoteaFin', ...pt(-15, 13, -124), r: 20, after: 'azotea' },
    ],
    echoes: [
      { id: 'tranvia', ...pt(-4, 4, 11.6), text: finds['tranvia']! },
      { id: 'paraguas', ...pt(12, 4, -50), text: finds['paraguas']! },
      { id: 'ficha', ...pt(46, 4, -62), text: finds['ficha']!, after: 'casino' },
      { id: 'llave', ...pt(15, 9, -124), text: finds['llave']! },
      { id: 'veleta', ...pt(-21, 13, -129), text: finds['veleta']!, after: 'azotea' },
    ],
    lessons: [
      { id: 'temple', ...pt(0, 4, -20), r: 14, text: tips['temple']!, during: 'sereno', until: (e) => e.type === 'temple' && e.what === 'lleno' },
      { id: 'responder', ...pt(0, 4, -20), r: 14, text: tips['responder']!, during: 'sereno', until: (e) => e.type === 'temple' && e.what === 'respuesta', times: 2 },
      { id: 'esgrimista', ...pt(PUENTE.x, 4.6, -62), r: 12, text: tips['esgrimista']!, during: 'canal', until: (e) => e.type === 'temple' && e.what === 'respuesta', times: 2 },
      { id: 'crupier', ...pt(37, 4, -62), r: 14, text: tips['crupier']!, during: 'casino', until: (e) => e.type === 'parry', times: 2 },
      { id: 'portero', ...pt(15, 9, -109), r: 12, text: tips['portero']!, during: 'hotel', until: (e) => e.type === 'temple' && e.what === 'respuesta', times: 2 },
      { id: 'sombra', ...pt(-15, 13, -124), r: 12, text: tips['sombra']!, during: 'azotea', until: (e) => e.type === 'temple' && e.what === 'respuesta', times: 2 },
      { id: 'copia', ...pt(0, 4, -62), r: 20, text: tips['copia']!, during: 'jefe', until: (e) => e.type === 'temple' && e.what === 'respuesta', times: 2 },
    ],
    goals: [
      { text: goals['calle']!, done: has('cleared', 'sereno'), path: [pt(0, 4, -6), pt(0, 4, -20)] },
      {
        text: goals['ronda']!, done: has('cleared', ...DUELS), path: [pt(-20, 4, -62), pt(-31, 3.4, -58.4), pt(-47, 4.6, -62)],
        roads: [
          road('canal', pt(-20, 4, -62), pt(-31, 3.4, -58.4), pt(-47, 4.6, -62)),
          road('casino', pt(20, 4, -62), pt(37, 4, -62)),
          road('hotel', pt(9.8, 4, -83), pt(13, 6.6, -96), pt(15, 9, -109)),
          road('azotea', pt(-9.8, 4, -83), pt(-10, 4, -92), pt(-10.4, 12.6, -102), pt(-15, 13, -124)),
        ],
      },
      { text: goals['oni']!, done: (p) => p.done, path: [pt(0, 4, -62)] },
    ],
    clues: [],
    boss: {
      id: 'oni', name: boss.name, title: boss.title, mercy: boss.mercy,
      zones: [zone(0, 4, -62, 14)], entries: [spot(0, 4, -51)],
      gates: ['calle', 'oeste', 'este', 'noroeste', 'noreste'], after: DUELS, moves: [], floor: [], crown: 2.4,
      floors: [0.5], tender: { ms: 5900, attack: 'kpacto' },
      talks: { enter: 'entrada', rite: 'cuatro', kneel: 'rendido', end: 'final' },
    },
    props: [],
  },
};
