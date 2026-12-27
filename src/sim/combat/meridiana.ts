import type { AttackDef, HitShape, HitWindow } from './types';

const arc = (radius: number, halfAngle: number, y0 = -0.5, y1 = 2.7): HitShape => ({ kind: 'arc', radius, halfAngle, y0, y1 });
const ahead = (radius: number, z: number, y = 0.7): HitShape => ({ kind: 'sphere', radius, offset: [0, y, z] });
type Needs = Pick<HitWindow, 'shape' | 'damage'> & Partial<HitWindow>;
const light = (h: Needs): HitWindow => ({ hitstop: 50, power: 'ligero', guardDamage: h.damage * 0.6, push: 3.5, lift: 0, ...h });
const heavy = (h: Needs): HitWindow => ({ hitstop: 110, power: 'pesado', guardDamage: h.damage * 1.3, push: 8, lift: 0, ...h });

/**
 * Meridiana: espadón colosal. Llega más lejos que el Badajo y pega algo más despacio; el peso está en el
 * cuerpo y en el golpe, nunca en la respuesta: esquiva y parada lo cortan en cualquier momento.
 * Tierra: L L L L · H (tres niveles) H H · L·H · LL·H · LLL·H · Lanzador. Aire: L L L · H (picado) · Lanzador.
 */
const list: AttackDef[] = [
  {
    id: 'm1', name: 'Alba', weapon: 'meridiana', step: 1,
    startup: 120, active: 90, recovery: 240,
    hits: [light({ shape: arc(3.5, 65), damage: 15 })],
    cancel: { attack: 220, jump: 200, parry: 0, move: 350 },
    next: { light: 'm2', heavy: 'mlh' },
    lunge: { from: 10, to: 130, dist: 1.1, magnet: 3.2 },
  },
  {
    id: 'm2', name: 'Horizonte', weapon: 'meridiana', step: 2,
    startup: 115, active: 100, recovery: 240,
    hits: [light({ shape: arc(3.8, 100), damage: 15 })],
    cancel: { attack: 225, jump: 210, parry: 0, move: 350 },
    next: { light: 'm3', heavy: 'mllh' },
    lunge: { from: 0, to: 120, dist: 1, magnet: 3.2 },
  },
  {
    id: 'm3', name: 'Vuelta de esfera', weapon: 'meridiana', step: 3,
    startup: 130, active: 170, recovery: 250,
    hits: [light({ shape: arc(3.8, 180), damage: 21, push: 4 })],
    cancel: { attack: 310, jump: 290, parry: 0, move: 420 },
    next: { light: 'm4', heavy: 'mh3' },
    lunge: { from: 0, to: 140, dist: 1.2, magnet: 3.4 },
  },
  {
    id: 'm4', name: 'Medianoche', weapon: 'meridiana', step: 0,
    startup: 220, active: 90, recovery: 360,
    hits: [heavy({ shape: ahead(2.6, 2.3), damage: 40, push: 10, lift: 5.5, shock: 3.6 })],
    cancel: { attack: 430, jump: 320, parry: 0, move: 540 },
    next: {},
    lunge: { from: 40, to: 220, dist: 1.4, magnet: 4 },
    armor: true,
  },

  {
    id: 'mh1', name: 'Hora en punto', weapon: 'meridiana', step: 2,
    startup: 240, active: 90, recovery: 330,
    hits: [heavy({ shape: ahead(2.4, 2.3), damage: 34, guardDamage: 48, push: 6, shock: 2.6 })],
    cancel: { attack: 390, jump: 340, parry: 0, move: 520 },
    next: { heavy: 'mh2', light: 'm3' },
    lunge: { from: 130, to: 240, dist: 1.6, magnet: 3.6 },
    charge: { at: 120, max: 1150, damageMul: 3, radiusMul: 1.7, levels: 3, keep: 900, poise: 12 },
    armor: true,
  },
  {
    id: 'mh2', name: 'Segundero', weapon: 'meridiana', step: 3,
    startup: 200, active: 150, recovery: 310,
    hits: [heavy({ shape: arc(4.1, 180), damage: 38, guardDamage: 52, push: 6 })],
    cancel: { attack: 400, jump: 360, parry: 0, move: 520 },
    next: { heavy: 'mh3', light: 'm4' },
    lunge: { from: 40, to: 220, dist: 1.4, magnet: 4.4 },
    armor: true,
  },
  {
    id: 'mh3', name: 'Doce campanadas', weapon: 'meridiana', step: 0,
    startup: 300, active: 100, recovery: 420,
    hits: [heavy({ shape: arc(5.2, 180, -0.5, 1.8), damage: 58, guardDamage: 85, push: 10, lift: 9, shock: 5.2 })],
    cancel: { attack: 580, jump: 420, parry: 0, move: 680 },
    next: {},
    lunge: { from: 60, to: 300, dist: 1.8, magnet: 5 },
    armor: true,
  },
  {
    id: 'mlh', name: 'Minutero', weapon: 'meridiana', step: 2,
    startup: 160, active: 130, recovery: 270,
    hits: [heavy({ shape: { kind: 'box', half: [0.8, 1.1, 2], offset: [0, 1, 1.9] }, damage: 29, push: 14, lift: 2.5 })],
    cancel: { attack: 350, jump: 300, parry: 0, move: 460 },
    next: { heavy: 'mh2', light: 'm3' },
    lunge: { from: 110, to: 290, dist: 4.6, magnet: 6 },
  },
  {
    id: 'mllh', name: 'Rueda de escape', weapon: 'meridiana', step: 3,
    startup: 160, active: 440, recovery: 280,
    hits: [
      light({ from: 160, to: 270, shape: arc(4, 180), damage: 12, guardDamage: 14, push: -5 }),
      light({ from: 310, to: 420, shape: arc(4, 180), damage: 12, guardDamage: 14, push: -5 }),
      heavy({ from: 460, to: 600, shape: arc(4.2, 180), damage: 27, push: 11, lift: 5 }),
    ],
    cancel: { attack: 650, jump: 590, parry: 0, move: 750 },
    next: { heavy: 'mh3', light: 'm4' },
    lunge: { from: 80, to: 540, dist: 2.2, magnet: 3 },
    armor: true,
  },

  {
    id: 'mlaunch', name: 'Amanecer', weapon: 'meridiana', step: 0,
    startup: 130, active: 100, recovery: 270,
    hits: [heavy({ shape: { kind: 'box', half: [1.5, 1.8, 1.8], offset: [0, 1.5, 1.6] }, damage: 20, push: 0.6, lift: 13, hitstop: 70 })],
    cancel: { attack: 310, jump: 230, parry: 0, move: 390, onHit: { jump: 150, attack: 270 } },
    next: {},
    lunge: { from: 0, to: 130, dist: 1, magnet: 3.6 },
    follow: 13,
  },
  {
    id: 'mdodge', name: 'Sombra', weapon: 'meridiana', step: 1,
    startup: 80, active: 120, recovery: 230,
    hits: [light({ shape: arc(3.6, 110), damage: 20, push: 5, hitstop: 60 })],
    cancel: { attack: 220, jump: 200, parry: 0, move: 340 },
    next: { light: 'm2', heavy: 'mlh' },
    lunge: { from: 0, to: 160, dist: 3.2, magnet: 5.2 },
  },
  {
    id: 'mcontra', name: 'Contratiempo', weapon: 'meridiana', step: 1,
    startup: 120, active: 110, recovery: 310,
    hits: [{ shape: arc(5, 120, -0.5, 3), damage: 115, guardDamage: 999, hitstop: 170, power: 'devastador', push: 16, lift: 6, shock: 5 }],
    cancel: { attack: 320, jump: 240, parry: 0, move: 440 },
    next: { light: 'm2', heavy: 'mh2' },
    lunge: { from: 0, to: 130, dist: 1.4, magnet: 4 },
    armor: true,
  },
  {
    // Relevo desde Vigilia: entra desde donde esté tocando y hace sonar lo que las notas han sellado.
    id: 'mrel', name: 'Cadencia', weapon: 'meridiana', step: 2,
    startup: 170, active: 120, recovery: 250,
    hits: [heavy({ shape: arc(4, 120), damage: 30, push: 7, hitstop: 90 })],
    cancel: { attack: 320, jump: 290, parry: 0, move: 440 },
    next: { light: 'm3', heavy: 'mh3' },
    lunge: { from: 0, to: 180, dist: 2.4, magnet: 6.2 },
    armor: true,
  },

  {
    id: 'ma1', name: 'Cuarto', weapon: 'meridiana', aerial: true, step: 1,
    startup: 90, active: 90, recovery: 220,
    hits: [light({ shape: arc(3.5, 100, -1.6, 2.8), damage: 14, push: 1, lift: 4.2 })],
    cancel: { attack: 200, jump: 180, parry: 0, move: 350 },
    next: { light: 'ma2', heavy: 'mplunge' },
    lunge: { from: 0, to: 120, dist: 0.8, magnet: 3 },
    stall: 350,
  },
  {
    id: 'ma2', name: 'Media', weapon: 'meridiana', aerial: true, step: 2,
    startup: 100, active: 180, recovery: 220,
    hits: [light({ shape: arc(3.7, 180, -1.6, 2.8), damage: 18, push: 0.5, lift: 5 })],
    cancel: { attack: 290, jump: 250, parry: 0, move: 420 },
    next: { light: 'ma3', heavy: 'mplunge' },
    lunge: { from: 0, to: 140, dist: 0.8, magnet: 3.2 },
    stall: 430,
  },
  {
    id: 'ma3', name: 'Tres cuartos', weapon: 'meridiana', aerial: true, step: 0,
    startup: 160, active: 100, recovery: 270,
    hits: [heavy({ shape: arc(3.7, 110, -2.4, 2.8), damage: 36, push: 5, lift: -24, slam: true })],
    cancel: { attack: 350, jump: 270, parry: 0, move: 440 },
    next: { heavy: 'mplunge' },
    lunge: { from: 0, to: 160, dist: 0.6, magnet: 3.6 },
    stall: 320,
  },
  {
    id: 'mrelift', name: 'Contraluz', weapon: 'meridiana', aerial: true, step: 0,
    startup: 100, active: 100, recovery: 230,
    hits: [light({ shape: { kind: 'box', half: [1.6, 2.1, 1.8], offset: [0, 1, 1.4] }, damage: 16, push: 0.5, lift: 11, hitstop: 60 })],
    cancel: { attack: 220, jump: 200, parry: 0, move: 350 },
    next: { light: 'ma1', heavy: 'mplunge' },
    lunge: { from: 0, to: 100, dist: 0.4, magnet: 3 },
    selfLift: 10.5,
  },
  {
    id: 'marel', name: 'Cadencia en vuelo', weapon: 'meridiana', aerial: true, step: 2,
    startup: 130, active: 110, recovery: 220,
    hits: [heavy({ shape: arc(3.9, 140, -2.2, 3), damage: 24, push: 1, lift: 6, hitstop: 80 })],
    cancel: { attack: 250, jump: 230, parry: 0, move: 390 },
    next: { light: 'ma3', heavy: 'mplunge' },
    lunge: { from: 0, to: 140, dist: 1.4, magnet: 4.8 },
    stall: 420,
  },
  {
    id: 'mplunge', name: 'Caída de la aguja', weapon: 'meridiana', aerial: true, step: 0,
    startup: 120, active: 4000, recovery: 0,
    hits: [heavy({ shape: ahead(1.8, 0.8, 0), damage: 14, push: 1, lift: -34, slam: true, hitstop: 35 })],
    cancel: { attack: 9999, jump: 170, parry: 0, move: 9999 },
    next: {},
    stall: 120,
    plunge: { speed: 40, onLand: 'mland' },
    armor: true,
  },
  {
    id: 'mland', name: 'Hora cero', weapon: 'meridiana', step: 0,
    startup: 0, active: 70, recovery: 340,
    hits: [heavy({ shape: arc(4.4, 180, -0.8, 1.9), damage: 34, guardDamage: 55, push: 6, lift: 8, shock: 4.6 })],
    cancel: { attack: 240, jump: 140, parry: 0, move: 330 },
    next: { light: 'm3', heavy: 'mh2' },
    armor: true,
  },
];

export const MERIDIANA: Readonly<Record<string, AttackDef>> = Object.fromEntries(list.map((a) => [a.id, a]));
