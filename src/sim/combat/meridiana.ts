import type { AttackDef, HitShape, HitWindow } from './types';

const arc = (radius: number, halfAngle: number, y0 = -0.5, y1 = 2.7): HitShape => ({ kind: 'arc', radius, halfAngle, y0, y1 });
const ahead = (radius: number, z: number, y = 0.7): HitShape => ({ kind: 'sphere', radius, offset: [0, y, z] });
type Needs = Pick<HitWindow, 'shape' | 'damage'> & Partial<HitWindow>;
/** Cuánto se detiene el tiempo, en ms: golpe normal, pesado y remate de combo. */
const STOP = { normal: 80, heavy: 140, finale: 180 } as const;
const light = (h: Needs): HitWindow => ({ hitstop: STOP.normal, power: 'ligero', guardDamage: h.damage * 0.8, push: 4.5, lift: 0, heft: 0, ...h });
const heavy = (h: Needs): HitWindow => ({ hitstop: STOP.heavy, power: 'pesado', guardDamage: h.damage * 1.5, push: 9, lift: 0, heft: 0, ...h });
/** Golpes enemigos de hasta este daño no interrumpen un ataque con `poise`. */
const LIGHT_BLOW = 12;

/**
 * Meridiana: espadón colosal. Pega menos veces y mucho más fuerte. El peso está en la anticipación, en la
 * recuperación y en el golpe, nunca en la respuesta: el cuerpo se mueve desde el primer tick y esquiva y
 * parada lo cortan en cualquier momento. El tajo (`active`) es tan rápido como el de un arma ligera.
 * Tierra: L L L L · H (tres niveles) H H · L·H · LL·H · LLL·H · Lanzador. Aire: L L L · H (picado) · Lanzador.
 */
const list: AttackDef[] = [
  {
    id: 'm1', name: 'Alba', weapon: 'meridiana', step: 1,
    startup: 160, active: 90, recovery: 300,
    hits: [light({ shape: arc(3.5, 65), damage: 20 })],
    cancel: { attack: 270, jump: 245, parry: 0, move: 430 },
    next: { light: 'm2', heavy: 'mlh' },
    lunge: { from: 40, to: 170, dist: 1.1, magnet: 3.2 },
    carry: { from: 250, to: 400, dist: 0.35 },
  },
  {
    id: 'm2', name: 'Horizonte', weapon: 'meridiana', step: 2,
    startup: 155, active: 100, recovery: 300,
    hits: [light({ shape: arc(3.8, 100), damage: 20 })],
    cancel: { attack: 275, jump: 255, parry: 0, move: 430 },
    next: { light: 'm3', heavy: 'mllh' },
    lunge: { from: 30, to: 160, dist: 1, magnet: 3.2 },
    carry: { from: 255, to: 405, dist: 0.35 },
  },
  {
    id: 'm3', name: 'Vuelta de esfera', weapon: 'meridiana', step: 3,
    startup: 185, active: 170, recovery: 320,
    hits: [light({ shape: arc(3.8, 180), damage: 27, push: 5 })],
    cancel: { attack: 385, jump: 360, parry: 0, move: 520 },
    next: { light: 'm4', heavy: 'mh3' },
    lunge: { from: 50, to: 190, dist: 1.2, magnet: 3.4 },
    carry: { from: 355, to: 510, dist: 0.3 },
    poise: LIGHT_BLOW,
  },
  {
    id: 'm4', name: 'Medianoche', weapon: 'meridiana', step: 0,
    startup: 290, active: 90, recovery: 440,
    hits: [heavy({ shape: ahead(2.6, 2.3), damage: 52, push: 12, lift: 4, heft: 6, shock: 3.6, hitstop: STOP.finale })],
    cancel: { attack: 525, jump: 395, parry: 0, move: 660 },
    next: {},
    lunge: { from: 100, to: 290, dist: 1.4, magnet: 4 },
    carry: { from: 440, to: 620, dist: 0.3 },
    armor: true,
  },

  {
    id: 'mh1', name: 'Hora en punto', weapon: 'meridiana', step: 2,
    startup: 310, active: 90, recovery: 405,
    hits: [heavy({ shape: ahead(2.4, 2.3), damage: 44, guardDamage: 72, push: 7, lift: 3, heft: 4.5, shock: 2.6 })],
    cancel: { attack: 475, jump: 415, parry: 0, move: 635 },
    next: { heavy: 'mh2', light: 'm3' },
    lunge: { from: 190, to: 310, dist: 1.6, magnet: 3.6 },
    carry: { from: 430, to: 600, dist: 0.3 },
    charge: { at: 155, max: 1150, damageMul: 3, radiusMul: 1.7, levels: 3, keep: 900, poise: LIGHT_BLOW },
    armor: true,
  },
  {
    id: 'mh2', name: 'Segundero', weapon: 'meridiana', step: 3,
    startup: 265, active: 150, recovery: 385,
    hits: [heavy({ shape: arc(4.1, 180), damage: 49, guardDamage: 78, push: 7, lift: 3, heft: 4.5 })],
    cancel: { attack: 485, jump: 440, parry: 0, move: 640 },
    next: { heavy: 'mh3', light: 'm4' },
    lunge: { from: 90, to: 280, dist: 1.4, magnet: 4.4 },
    carry: { from: 415, to: 590, dist: 0.3 },
    armor: true,
  },
  {
    id: 'mh3', name: 'Doce campanadas', weapon: 'meridiana', step: 0,
    startup: 390, active: 100, recovery: 510,
    hits: [heavy({ shape: arc(5.2, 180, -0.5, 1.8), damage: 75, guardDamage: 125, push: 12, lift: 4.5, heft: 9, shock: 5.2, hitstop: STOP.finale })],
    cancel: { attack: 705, jump: 510, parry: 0, move: 830 },
    next: {},
    lunge: { from: 140, to: 390, dist: 1.8, magnet: 5 },
    armor: true,
  },
  {
    id: 'mlh', name: 'Minutero', weapon: 'meridiana', step: 2,
    startup: 215, active: 130, recovery: 340,
    hits: [heavy({ shape: { kind: 'box', half: [0.8, 1.1, 2], offset: [0, 1, 1.9] }, damage: 38, push: 15, lift: 2.5, heft: 4 })],
    cancel: { attack: 430, jump: 370, parry: 0, move: 560 },
    next: { heavy: 'mh2', light: 'm3' },
    lunge: { from: 160, to: 345, dist: 4.6, magnet: 6 },
    carry: { from: 345, to: 480, dist: 0.4 },
  },
  {
    id: 'mllh', name: 'Rueda de escape', weapon: 'meridiana', step: 3,
    startup: 235, active: 450, recovery: 390,
    hits: [
      light({ from: 235, to: 345, shape: arc(4, 180), damage: 16, guardDamage: 22, push: -5 }),
      light({ from: 385, to: 495, shape: arc(4, 180), damage: 16, guardDamage: 22, push: -5 }),
      heavy({ from: 545, to: 685, shape: arc(4.2, 180), damage: 35, push: 12, lift: 4, heft: 5.5 }),
    ],
    cancel: { attack: 790, jump: 700, parry: 0, move: 900 },
    next: { heavy: 'mh3', light: 'm4' },
    lunge: { from: 120, to: 620, dist: 2.2, magnet: 3 },
    carry: { from: 690, to: 850, dist: 0.35 },
    armor: true,
  },

  {
    id: 'mlaunch', name: 'Amanecer', weapon: 'meridiana', step: 0,
    startup: 170, active: 100, recovery: 340,
    hits: [heavy({ shape: { kind: 'box', half: [1.5, 1.8, 1.8], offset: [0, 1.5, 1.6] }, damage: 26, push: 0.6, lift: 13, hitstop: STOP.normal })],
    cancel: { attack: 380, jump: 280, parry: 0, move: 480, onHit: { jump: 190, attack: 330 } },
    next: {},
    lunge: { from: 30, to: 170, dist: 1, magnet: 3.6 },
    follow: 13,
  },
  {
    id: 'mdodge', name: 'Sombra', weapon: 'meridiana', step: 1,
    startup: 110, active: 120, recovery: 295,
    hits: [light({ shape: arc(3.6, 110), damage: 26, push: 6 })],
    cancel: { attack: 270, jump: 245, parry: 0, move: 420 },
    next: { light: 'm2', heavy: 'mlh' },
    lunge: { from: 10, to: 190, dist: 3.2, magnet: 5.2 },
    carry: { from: 230, to: 380, dist: 0.35 },
  },
  {
    id: 'mcontra', name: 'Contratiempo', weapon: 'meridiana', step: 1,
    startup: 155, active: 110, recovery: 390,
    hits: [{ shape: arc(5, 120, -0.5, 3), damage: 150, guardDamage: 999, hitstop: STOP.finale, power: 'devastador', push: 18, lift: 4, heft: 7, shock: 5 }],
    cancel: { attack: 390, jump: 295, parry: 0, move: 540 },
    next: { light: 'm2', heavy: 'mh2' },
    lunge: { from: 20, to: 165, dist: 1.4, magnet: 4 },
    carry: { from: 290, to: 460, dist: 0.4 },
    armor: true,
  },
  {
    // Relevo desde Vigilia: entra desde donde esté tocando y hace sonar lo que las notas han sellado.
    id: 'mrel', name: 'Cadencia', weapon: 'meridiana', step: 2,
    startup: 220, active: 120, recovery: 315,
    hits: [heavy({ shape: arc(4, 120), damage: 39, push: 8 })],
    cancel: { attack: 395, jump: 355, parry: 0, move: 540 },
    next: { light: 'm3', heavy: 'mh3' },
    lunge: { from: 30, to: 230, dist: 2.4, magnet: 6.2 },
    carry: { from: 340, to: 500, dist: 0.35 },
    armor: true,
  },

  {
    id: 'ma1', name: 'Cuarto', weapon: 'meridiana', aerial: true, step: 1,
    startup: 125, active: 90, recovery: 275,
    hits: [light({ shape: arc(3.5, 100, -1.6, 2.8), damage: 18, push: 1, lift: 4.6 })],
    cancel: { attack: 250, jump: 220, parry: 0, move: 430 },
    next: { light: 'ma2', heavy: 'mplunge' },
    lunge: { from: 0, to: 140, dist: 0.8, magnet: 3 },
    stall: 430,
  },
  {
    id: 'ma2', name: 'Media', weapon: 'meridiana', aerial: true, step: 2,
    startup: 145, active: 180, recovery: 285,
    hits: [light({ shape: arc(3.7, 180, -1.6, 2.8), damage: 23, push: 0.5, lift: 5.2 })],
    cancel: { attack: 355, jump: 305, parry: 0, move: 515 },
    next: { light: 'ma3', heavy: 'mplunge' },
    lunge: { from: 0, to: 170, dist: 0.8, magnet: 3.2 },
    stall: 520,
  },
  {
    id: 'ma3', name: 'Tres cuartos', weapon: 'meridiana', aerial: true, step: 0,
    startup: 210, active: 100, recovery: 340,
    hits: [heavy({ shape: arc(3.7, 110, -2.4, 2.8), damage: 47, push: 5, lift: -24, slam: true, hitstop: STOP.finale })],
    cancel: { attack: 430, jump: 335, parry: 0, move: 540 },
    next: { heavy: 'mplunge' },
    lunge: { from: 20, to: 210, dist: 0.6, magnet: 3.6 },
    stall: 390,
  },
  {
    id: 'mrelift', name: 'Contraluz', weapon: 'meridiana', aerial: true, step: 0,
    startup: 135, active: 100, recovery: 290,
    hits: [light({ shape: { kind: 'box', half: [1.6, 2.1, 1.8], offset: [0, 1, 1.4] }, damage: 21, push: 0.5, lift: 11 })],
    cancel: { attack: 270, jump: 245, parry: 0, move: 430 },
    next: { light: 'ma1', heavy: 'mplunge' },
    lunge: { from: 0, to: 130, dist: 0.4, magnet: 3 },
    selfLift: 10.5,
  },
  {
    id: 'marel', name: 'Cadencia en vuelo', weapon: 'meridiana', aerial: true, step: 2,
    startup: 170, active: 110, recovery: 280,
    hits: [heavy({ shape: arc(3.9, 140, -2.2, 3), damage: 31, push: 1, lift: 6 })],
    cancel: { attack: 305, jump: 280, parry: 0, move: 475 },
    next: { light: 'ma3', heavy: 'mplunge' },
    lunge: { from: 0, to: 180, dist: 1.4, magnet: 4.8 },
    stall: 510,
  },
  {
    id: 'mplunge', name: 'Caída de la aguja', weapon: 'meridiana', aerial: true, step: 0,
    startup: 150, active: 4000, recovery: 0,
    // Atraviesa en plena caída: detenerla aquí le quitaría la violencia. El peso llega con el suelo.
    hits: [heavy({ shape: ahead(1.8, 0.8, 0), damage: 18, push: 1, lift: -34, slam: true, hitstop: 35 })],
    cancel: { attack: 9999, jump: 200, parry: 0, move: 9999 },
    next: {},
    stall: 150,
    plunge: { speed: 40, onLand: 'mland' },
    armor: true,
  },
  {
    id: 'mland', name: 'Hora cero', weapon: 'meridiana', step: 0,
    startup: 0, active: 70, recovery: 430,
    hits: [heavy({ shape: arc(4.4, 180, -0.8, 1.9), damage: 44, guardDamage: 82, push: 7, lift: 4, heft: 8, shock: 4.6 })],
    cancel: { attack: 295, jump: 170, parry: 0, move: 405 },
    next: { light: 'm3', heavy: 'mh2' },
    armor: true,
  },
];

export const MERIDIANA: Readonly<Record<string, AttackDef>> = Object.fromEntries(list.map((a) => [a.id, a]));
