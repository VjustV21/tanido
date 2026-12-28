import { E, N, W, box, bulk, chunk, deck, door, has, post, pt, spot, wall, zone } from './build';
import type { Encounter, Goal, LevelDef, Mover, Progress, Prop, Solid, Vent } from './types';

/**
 * La Colmena: el barrio de los cereros, islas en un lago de cera que dejó de subir.
 * En medio, el Cirio Mayor, que se ve desde todas partes. Del muelle salen dos orillas, y las dos llegan al obrador del
 * norte: se da la vuelta en el sentido que se quiera. Cada campana quita un sello del Cirio y tiende un atajo hasta su pie.
 */
const CIRIO = { x: 0, y: 2, z: -92, r: 17 } as const;

const solids: Solid[] = [
  // El postigo, alto: desde aquí se ve la región entera.
  deck(0, 6, 2, 6, 6),
  wall(0, 6, 8.3, 6, 5, 0.4),
  deck(0, 4, -8, 3.5, 4),
  // Muelle de los Cereros.
  deck(0, 2, -28, 17, 16),
  box([13.2, 4.4, -16.4], [3.6, 2.4, 3.6], 'muro'),
  box([7.4, 3.3, -14.8], [1.9, 1.3, 1.9], 'madera'),
  ...[-16.2, 16.2].map((x) => post(x, 2, -43, 0.7, 5)),
  // Calzada y pie del Cirio.
  deck(0, 2, -56, 4, 12),
  { kind: 'cyl', c: [CIRIO.x, CIRIO.y - 1.5, CIRIO.z], r: 25, hh: 1.5, surface: 'losa' },
  // Orilla oeste: las velerías.
  deck(-21.5, 3.2, -36, 2.6, 2.4, 'roca', 0.6),
  deck(-28, 4.8, -43, 2.7, 2.7, 'roca', 0.6),
  deck(-46, 6, -62, 14, 14),
  { kind: 'cyl', c: [-57, 6.15, -62], r: 2.3, hh: 0.15, surface: 'columna' },
  deck(-42, 6, -80, 3.5, 4),
  deck(-54, 6, -80, 3, 4),
  box([-45.9, 9.5, -91], [0.5, 4.5, 8.5], 'muro', { runnable: true }),
  deck(-40.6, 6, -103.5, 6, 7.5),
  deck(-34, 5.4, -115, 2.8, 2.6, 'roca', 0.6),
  deck(-25.2, 4.8, -122, 3, 3, 'roca', 0.6),
  // Escondida bajo las velerías.
  deck(-64.2, 1, -66, 3.6, 3.6, 'roca', 0.8),
  // La Celda, muy por encima: solo sube el aire caliente.
  deck(-60, 14, -98, 10, 10),
  // Orilla este: el pozo de las mechas y, arriba, el panal.
  deck(22, 1, -26, 2.5, 2.5, 'roca', 0.6),
  deck(38, 0, -26, 11, 11),
  deck(40, 0, -42, 4, 5),
  deck(46, 10, -68, 14, 14),
  { kind: 'cyl', c: [57, 10.15, -68], r: 2.3, hh: 0.15, surface: 'columna' },
  ...([[36, -80], [56, -80], [56, -56]] as const).map(([x, z]) => post(x, 10, z, 0.6, 7)),
  deck(32, 8, -110, 4.5, 5),
  deck(26.5, 6.6, -118.6, 2.7, 2.7, 'roca', 0.6),
  deck(21.5, 5.2, -124.5, 2.6, 2.6, 'roca', 0.6),
  // Obrador, al norte.
  deck(0, 4, -142, 19, 16),
  { kind: 'cyl', c: [0, 4.15, -154.5], r: 2.3, hh: 0.15, surface: 'columna' },
  wall(-11, 4, -157.4, 8, 5, 0.5),
  wall(11, 4, -157.4, 8, 5, 0.5),
];

// Pared del Cirio: hueco por dentro, con la puerta mirando al muelle. La dibuja su adorno.
const SIDES = 20;
for (let i = 0; i < SIDES; i++) {
  const a = (i / SIDES) * Math.PI * 2;
  const low = i ? 0 : 5.6;
  solids.push(box([CIRIO.x + Math.sin(a) * (CIRIO.r + 0.25), CIRIO.y + (30 + low) / 2, CIRIO.z + Math.cos(a) * (CIRIO.r + 0.25)], [2.8, (30 - low) / 2, 1.15], 'muro', { ry: a, bare: true }));
}

/** Uno de los tres cierres de la puerta: se esconde de lado, dentro de la cera. */
const seal = (id: string, y: number, side: number): Mover => ({ id, solid: box([0, CIRIO.y + y, CIRIO.z + CIRIO.r], [2.7, 0.92, 0.5], 'bronce'), away: [side * 5.6, 0, 0], ms: 1500, placed: true, look: 'puerta' });
const movers: Mover[] = [
  seal('sello_velas', 0.94, -1),
  seal('sello_panal', 2.8, 1),
  seal('sello_obrador', 4.66, -1),
  door('cirio', [0, 4.8, CIRIO.z + CIRIO.r - 0.9], [2.7, 2.8, 0.3], false),
  chunk('puente_oeste_a', -28.5, 4.7, -74, 3, 2.2, [-4, 15, 5], 1400),
  chunk('puente_oeste_b', -24, 3.2, -78.5, 3, 2.2, [6, 19, 3], 1800),
  chunk('escalera_a', 28.3, 8.2, -75.6, 2.9, 2.3, [5, 14, 4], 1300),
  chunk('escalera_b', 28.2, 6.1, -81, 2.6, 2.3, [-6, 17, 3], 1600),
  chunk('escalera_c', 26.4, 4, -86.2, 2.4, 2.4, [4, 20, -3], 1900),
  chunk('puente_norte', 0, 3, -121.5, 2.8, 3.9, [5, 18, 2], 1600),
];

const encounters: Encounter[] = [
  { id: 'muelle', zone: zone(0, 2, -29, 13), wake: 11, waves: [{ pabilo: 5 }, { pabilo: 5, goteron: 2 }], gates: [], moves: [], entry: spot(0, 2, -16) },
  { id: 'velas', zone: zone(-46, 6, -62, 12), wake: 11.5, waves: [{ goteron: 2, pabilo: 4 }, { celador: 2, goteron: 2, pabilo: 3 }], gates: [], moves: [], entry: spot(-35.5, 6, -52, -2.4) },
  { id: 'panal', zone: zone(46, 10, -68, 12), wake: 11.5, waves: [{ polilla: 4, pabilo: 3 }, { sacristan: 1, polilla: 3, pabilo: 3 }], gates: [], moves: [], entry: spot(37, 10, -58, 2.4) },
  { id: 'obrador', zone: zone(0, 4, -142, 14), wake: 12.5, waves: [{ pabilo: 6, goteron: 2 }, { celador: 2, polilla: 3, pabilo: 4 }, { sacristan: 1, celador: 1, pabilo: 9, goteron: 3 }], gates: [], moves: [], entry: spot(0, 4, -128.4) },
  // Opcionales: las llama su campana.
  { id: 'mechas', zone: zone(38, 0, -26, 10), waves: [{ pabilo: 9 }, { pabilo: 10, polilla: 2 }, { sacristan: 1, pabilo: 12 }], gates: [], moves: [], entry: spot(30, 0, -26, E) },
  { id: 'celda', zone: zone(-60, 14, -98, 9), waves: [{ celador: 3, polilla: 2 }, { sacristan: 2, celador: 2, goteron: 2 }], gates: [], moves: [], entry: spot(-56, 14, -91, 3.4) },
];

const vents: Vent[] = [
  { id: 'panal', ...pt(40, 0, -44.4), r: 1.8, top: 12.5 },
  { id: 'celda', ...pt(-54, 6, -81.6), r: 1.7, top: 15.5, chime: 'velas' },
  { id: 'cornisa', ...pt(-65.6, 1, -64), r: 1.5, top: 5.6 },
];

const rung = (p: Progress): number => ['velas', 'panal', 'obrador'].filter((i) => p.rung.includes(i)).length;
const WEST = [pt(-14, 2, -34), pt(-21.5, 3.2, -36), pt(-28, 4.8, -43), pt(-46, 6, -62), pt(-57, 6.3, -62)];
const EAST = [pt(14, 2, -26), pt(28, 0, -26), pt(40, 0, -44.4), pt(46, 10, -68), pt(57, 10.3, -68)];
const NORTH_W = [pt(-42, 6, -80), pt(-42, 6, -105), pt(-34, 5.4, -115), pt(-25.2, 4.8, -122), pt(0, 4, -142), pt(0, 4.3, -154.5)];
const NORTH_E = [pt(40, 10, -79), pt(32, 8, -110), pt(26.5, 6.6, -118.6), pt(21.5, 5.2, -124.5), pt(0, 4, -142), pt(0, 4.3, -154.5)];
const roads: Goal['roads'] = [
  { done: has('rung', 'velas'), path: WEST },
  { done: has('rung', 'panal'), path: EAST },
  // Al obrador se llega desde las dos orillas: se propone la que ya se conoce.
  { done: (p) => p.rung.includes('obrador') || !p.rung.includes('velas'), path: NORTH_W },
  { done: (p) => p.rung.includes('obrador') || !p.rung.includes('panal'), path: NORTH_E },
];

const ring = (n: number, r: number, f: (x: number, z: number, a: number) => Prop, skip: (i: number) => boolean = () => false): Prop[] =>
  Array.from({ length: n }, (_, i) => i).filter((i) => !skip(i)).map((i) => f(CIRIO.x + Math.sin((i / n) * Math.PI * 2) * r, CIRIO.z + Math.cos((i / n) * Math.PI * 2) * r, (i / n) * Math.PI * 2));

const props: Prop[] = [
  { kind: 'cirio', x: CIRIO.x, y: CIRIO.y, z: CIRIO.z, yaw: 0 },
  { kind: 'arco', x: 0, y: 6, z: 6.6, yaw: 0 },
  { kind: 'farol', x: -4.6, y: 6, z: -2.6, yaw: 0 },
  { kind: 'velon', x: 4.8, y: 6, z: 5, yaw: 0, s: 0.8 },
  // Muelle.
  { kind: 'velon', x: -14.6, y: 2, z: -14.4, yaw: 0 },
  { kind: 'velon', x: -15.2, y: 2, z: -18.2, yaw: 1, s: 0.7 },
  { kind: 'cuba', x: -14.4, y: 2, z: -40.6, yaw: 0 },
  { kind: 'velero', x: 13.4, y: 2, z: -40.4, yaw: 0.5 },
  { kind: 'velas', x: 8.6, y: 2, z: -42.6, yaw: 0 },
  { kind: 'velas', x: -9, y: 2, z: -13.4, yaw: 2 },
  { kind: 'farol', x: -4.8, y: 2, z: -43, yaw: 0 },
  { kind: 'farol', x: 4.8, y: 2, z: -43, yaw: 0 },
  // Casas hundidas en la cera hasta las ventanas.
  { kind: 'casa', x: -29, y: -7.5, z: -14, yaw: 0.9, s: 1.5 },
  { kind: 'casa', x: 25, y: -8, z: -4, yaw: -0.8, s: 1.4 },
  { kind: 'casa', x: -20, y: -8, z: -58, yaw: 0.4, s: 1.3 },
  { kind: 'casa', x: 22, y: -8.4, z: -58, yaw: -0.5, s: 1.4 },
  { kind: 'casa', x: 60, y: -8, z: -34, yaw: -1.2, s: 1.7 },
  { kind: 'casa', x: -72, y: -8, z: -40, yaw: 1.1, s: 1.8 },
  { kind: 'casa', x: 44, y: -8, z: -134, yaw: -2.1, s: 1.7 },
  { kind: 'casa', x: -44, y: -8, z: -140, yaw: 2, s: 1.7 },
  { kind: 'casa', x: -12, y: -8, z: -172, yaw: 0.2, s: 1.6 },
  { kind: 'casa', x: 16, y: -7, z: -174, yaw: -0.2, s: 1.8 },
  // Pie del Cirio.
  ...ring(9, 22.6, (x, z, a) => ({ kind: 'velas', x, y: 2, z, yaw: a, s: 1.1 }), (i) => i === 0 || i === 4 || i === 5),
  { kind: 'farol', x: -5.4, y: 2, z: -69.6, yaw: 0 },
  { kind: 'farol', x: 5.4, y: 2, z: -69.6, yaw: 0 },
  // Velerías: bastidores con velas a medio hacer.
  { kind: 'velero', x: -46, y: 6, z: -49.6, yaw: 0, s: 1.2 },
  { kind: 'velero', x: -54.6, y: 6, z: -51, yaw: 0.6, s: 1.1 },
  { kind: 'velero', x: -48, y: 6, z: -74.4, yaw: 0, s: 1.2 },
  { kind: 'cuba', x: -34.4, y: 6, z: -66, yaw: 0 },
  { kind: 'cuba', x: -57.6, y: 6, z: -73, yaw: 0 },
  { kind: 'velon', x: -58, y: 6, z: -53.4, yaw: 0, s: 1.2 },
  { kind: 'velas', x: -36, y: 6, z: -74, yaw: 1 },
  { kind: 'farol', x: -39.2, y: 6, z: -83, yaw: 0 },
  { kind: 'farol', x: -35.4, y: 6, z: -101.2, yaw: 0 },
  { kind: 'velas', x: -45.4, y: 6, z: -109.6, yaw: 0 },
  // La Celda.
  { kind: 'panal', x: -69.4, y: 14, z: -98, yaw: E, s: 1.2 },
  { kind: 'panal', x: -60, y: 14, z: -107.6, yaw: 0, s: 1.2 },
  { kind: 'velon', x: -68, y: 14, z: -90, yaw: 0, s: 0.9 },
  { kind: 'velon', x: -51.6, y: 14, z: -106.4, yaw: 0, s: 0.9 },
  // Pozo de las mechas.
  { kind: 'velon', x: 47, y: 0, z: -17, yaw: 0, s: 1.3 },
  { kind: 'velon', x: 47.4, y: 0, z: -34.6, yaw: 0 },
  { kind: 'velon', x: 28.8, y: 0, z: -17, yaw: 0, s: 0.9 },
  { kind: 'velas', x: 33, y: 0, z: -35.6, yaw: 0 },
  { kind: 'velas', x: 47.6, y: 0, z: -26, yaw: 1, s: 1.2 },
  { kind: 'farol', x: 37, y: 0, z: -40, yaw: 0 },
  // Panal.
  { kind: 'panal', x: 46, y: 10, z: -81.4, yaw: 0, s: 1.5 },
  { kind: 'panal', x: 59.6, y: 10, z: -75, yaw: W, s: 1.3 },
  { kind: 'panal', x: 59.6, y: 10, z: -61, yaw: W, s: 1.2 },
  { kind: 'panal', x: 50, y: 10, z: -54.4, yaw: N, s: 1.1 },
  { kind: 'velas', x: 34, y: 10, z: -62, yaw: 0 },
  { kind: 'cuba', x: 34.6, y: 10, z: -69.6, yaw: 0 },
  { kind: 'farol', x: 33.4, y: 10, z: -79, yaw: 0 },
  { kind: 'farol', x: 35.4, y: 8, z: -106.4, yaw: 0 },
  // Obrador.
  { kind: 'cuba', x: -15, y: 4, z: -138, yaw: 0, s: 1.3 },
  { kind: 'cuba', x: 15, y: 4, z: -138, yaw: 1, s: 1.3 },
  { kind: 'cuba', x: 15.4, y: 4, z: -146.6, yaw: 2, s: 1.1 },
  { kind: 'velero', x: -14.6, y: 4, z: -148, yaw: E, s: 1.2 },
  { kind: 'panal', x: -11, y: 4, z: -156.6, yaw: 0, s: 1.3 },
  { kind: 'panal', x: 11, y: 4, z: -156.6, yaw: 0, s: 1.3 },
  { kind: 'velon', x: -17, y: 4, z: -130, yaw: 0 },
  { kind: 'velon', x: 17, y: 4, z: -130.4, yaw: 0 },
  { kind: 'farol', x: -6.4, y: 4, z: -127.4, yaw: 0 },
  { kind: 'farol', x: 6.4, y: 4, z: -127.4, yaw: 0 },
  // Dentro del Cirio.
  ...ring(8, 14.6, (x, z, a) => ({ kind: 'velas', x, y: 2, z, yaw: a, s: 1.1 }), (i) => i === 0),
];
solids.push(...bulk(props));

export const COLMENA: LevelDef = {
  name: 'La Colmena',
  solids,
  spawn: spot(0, 6, 5),
  roamRadius: 20,
  // Justo bajo la superficie del lago: la cera no deja hundirse, devuelve a la orilla.
  voidY: -5.4,
  residents: [],
  anchors: [
    { x: 40, y: 17.5, z: -93 },
    { x: 36, y: 21, z: -101.5 },
    // Quien no quiera correr por la pared tiene otra manera de cruzar.
    { x: -41, y: 14.5, z: -92 },
    { x: -52, y: 23, z: -90 },
  ],
  region: {
    id: 'colmena',
    title: 'La Colmena',
    intro: 'el barrio de los cereros, donde la cera nunca dejó de subir',
    ending: { title: 'La Colmena se ha apagado', text: 'La Madre soltó la última mecha y el lago, por fin, empezó a enfriarse.', rest: 'Seguir por la Colmena', rematch: 'Vuelves a la calzada, con la Madre de Cera otra vez encendida.' },
    loose: true,
    checkpoints: [
      { id: 'postigo', name: 'El postigo', ...spot(0, 6, 5) },
      { id: 'muelle', name: 'Muelle de los Cereros', ...spot(0, 2, -14.6), r: 5 },
      { id: 'velas', name: 'Las velerías', ...spot(-35.4, 6, -51.4, -2.4), r: 7 },
      { id: 'panal', name: 'El panal', ...spot(41, 10, -56.6, 2.6), r: 6 },
      { id: 'obrador', name: 'El obrador', ...spot(0, 4, -128.2), r: 9 },
      { id: 'calzada', name: 'La calzada del Cirio', ...spot(0, 2, -68.5), r: 6 },
    ],
    movers,
    encounters,
    vents,
    chimes: [
      { id: 'velas', ...spot(-57.4, 6.3, -62, E), moves: ['sello_velas', 'puente_oeste_a', 'puente_oeste_b'] },
      { id: 'panal', ...spot(57.4, 10.3, -68, W), moves: ['sello_panal', 'escalera_a', 'escalera_b', 'escalera_c'] },
      { id: 'obrador', ...spot(0, 4.3, -154.9, 0), moves: ['sello_obrador', 'puente_norte'] },
      { id: 'mechas', ...spot(38, 0, -16.6, N), moves: [], wakes: 'mechas' },
      { id: 'celda', ...spot(-66.4, 14, -104.6, 0.8), moves: [], wakes: 'celda' },
    ],
    echoes: [
      { id: 'lago', ...pt(-3.8, 6, 1), text: 'Primero subió hasta los zócalos. Nos hizo gracia. Luego dejamos de abrir las ventanas de abajo.' },
      { id: 'tejado', ...pt(13.6, 6.8, -17), text: 'Desde aquí contábamos las velas encendidas. La noche en que calló la Campana, contamos una más que casas.' },
      { id: 'cornisa', ...pt(-64.6, 1, -67.6), text: 'Aquí abajo escondimos las mechas buenas, las que ella no había tocado. Ninguna quiso arder.' },
      { id: 'espalda', ...pt(9, 2, -113), text: 'Por detrás el Cirio no tiene puerta. Ella dijo que nadie querría salir.' },
      { id: 'panal', ...pt(56.6, 10, -77.4), text: 'Las celdas eran para la miel. Hizo una más grande, luego otra, y en cada una dejó una mecha con un nombre.' },
      { id: 'horno', ...pt(16.6, 4, -154.6), text: 'A los que se quedaron quietos les dio cera para que no pasaran frío. Después les dio cara.' },
      { id: 'mechas', ...pt(38, 0, -26), after: 'mechas', text: 'Los que no salieron bien los bajaba al pozo. No los tiraba: los guardaba juntos, para que se dieran luz.' },
      { id: 'celda', ...pt(-60, 14, -98), after: 'celda', text: 'Esta la hizo para sí. Se midió con el cordel de encender y no cupo. Entonces mandó levantar el Cirio.' },
    ],
    lessons: [
      { id: 'tiro', ...pt(40, 0, -42), r: 7, text: 'El aire caliente sube a quien entra en él. Arriba, {jump} da un salto más.', until: (e) => e.type === 'draft', times: 1 },
      { id: 'pared2', ...pt(-42, 6, -80), r: 6, text: 'Salta en diagonal contra la banda coral para correr por la pared, o usa {hook} en la argolla.', until: (e) => e.type === 'wallrun' || (e.type === 'hookGrab' && e.mode === 'ir') },
      { id: 'devolver', ...pt(0, 2, -92), r: 17, during: 'jefe', text: 'Su cera, devuelta, le vence la guardia: párala con {parry} o golpéala.', until: (e) => e.type === 'reflect', times: 2 },
      { id: 'charco', ...pt(0, 2, -92), r: 17, during: 'jefe', text: 'La cera del suelo agarra los pies. Sal de un salto o con {dodge}.', until: (e) => e.type === 'dodge' || e.type === 'jump', times: 3 },
    ],
    goals: [
      { text: 'Baja al muelle', done: (p) => p.cleared.includes('muelle') || rung(p) > 0, path: [pt(0, 4, -8), pt(0, 2, -29)] },
      { text: 'Tres campanas sellan el Cirio. Empieza por la que quieras', done: (p) => rung(p) > 0, path: WEST, roads },
      { text: 'Faltan dos campanas', done: (p) => rung(p) > 1, path: WEST, roads },
      { text: 'Falta una campana', done: (p) => rung(p) > 2, path: WEST, roads },
      {
        text: 'El Cirio está abierto. Entra', done: (p) => p.boss > 0,
        path: [pt(0, 2, -29), pt(0, 2, -56), pt(0, 2, -70), pt(0, 2, -92)], alt: [pt(0, 3, -121.5), pt(17, 2, -107), pt(21.5, 2, -90), pt(12, 2, -73), pt(0, 2, -70), pt(0, 2, -92)],
      },
      { text: 'Apaga a la Madre de Cera', done: (p) => p.done, path: [pt(0, 2, -70), pt(0, 2, -92)] },
    ],
    clues: [
      [0, 6, 3.4, 0.3, -3.8], [0.2, 4, -4.6, 0, -11.6], [0, 2, -12.6, 0, -43.6], [0, 2, -44.4, 0, -72], [-3, 2, -30, -16.6, -35.4], [3, 2, -27, 16.6, -26], [27.6, 0, -26, 38, -36], [38.4, 0, -37.4, 40, -42.4],
      [-35, 6, -51, -54, -61.6], [38, 10, -58, 54, -67.4], [-44, 6, -74, -42.4, -82], [41, 10, -72, 40, -81.6], [0, 4, -127, 0, -152],
    ],
    boss: {
      id: 'madre',
      name: 'La Madre de Cera',
      title: 'enciende a los que ya no están',
      zones: [zone(CIRIO.x, CIRIO.y, CIRIO.z, 14)],
      entries: [spot(0, CIRIO.y, CIRIO.z + 13)],
      gates: ['cirio'],
      seals: ['velas', 'panal', 'obrador'],
      moves: [],
      floor: [],
      brood: [{ pabilo: 3 }, { pabilo: 4 }],
      mercy: 'Apágala: {light}',
      crown: 3,
    },
    props,
  },
};
