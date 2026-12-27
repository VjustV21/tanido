import type { AttackDef, HitShape, HitWindow } from './types';

const arc = (radius: number, halfAngle: number, y0 = -0.6, y1 = 3.4): HitShape => ({ kind: 'arc', radius, halfAngle, y0, y1 });
/** Restallido recto: estrecho y muy largo. */
const lash = (length: number, half = 0.9, up = 1.5): HitShape => ({ kind: 'box', half: [half, up, length / 2], offset: [0, 1.2, length / 2] });

const light = (h: Partial<HitWindow> & Pick<HitWindow, 'shape' | 'damage'>): HitWindow => ({
  hitstop: 50, power: 'ligero', guardDamage: h.damage * 0.35, push: 1.5, lift: 0, ...h,
});
const heavy = (h: Partial<HitWindow> & Pick<HitWindow, 'shape' | 'damage'>): HitWindow => ({
  hitstop: 110, power: 'pesado', guardDamage: h.damage * 0.8, push: 5, lift: 0, ...h,
});

/**
 * Cuerdas: dos látigos de cuerda de campana. Alcance y control, poco desgaste de guardia: juntan al
 * grupo o lo suben al aire para que el Badajo remate. Mismas entradas que el Badajo, otra función.
 */
const list: AttackDef[] = [
  {
    id: 'c1', name: 'Silbo', weapon: 'cuerdas', step: 1,
    startup: 90, active: 90, recovery: 210,
    hits: [light({ shape: arc(4.7, 65), damage: 10 })],
    cancel: { attack: 190, jump: 170, parry: 0, move: 310 },
    next: { light: 'c2', heavy: 'clh' },
    lunge: { from: 0, to: 100, dist: 0.6, magnet: 2.6 },
  },
  {
    id: 'c2', name: 'Contrasilbo', weapon: 'cuerdas', step: 2,
    startup: 80, active: 90, recovery: 210,
    hits: [light({ shape: arc(4.7, 65), damage: 10 })],
    cancel: { attack: 180, jump: 160, parry: 0, move: 300 },
    next: { light: 'c3', heavy: 'cllh' },
    lunge: { from: 0, to: 100, dist: 0.6, magnet: 2.6 },
  },
  {
    id: 'c3', name: 'Bandeo', weapon: 'cuerdas', step: 3,
    startup: 90, active: 280, recovery: 210,
    hits: [
      light({ from: 90, to: 190, shape: arc(5, 180), damage: 8 }),
      light({ from: 250, to: 360, shape: arc(5, 180), damage: 9 }),
    ],
    cancel: { attack: 370, jump: 300, parry: 0, move: 480 },
    next: { light: 'c4', heavy: 'ch3' },
    lunge: { from: 0, to: 160, dist: 0.8, magnet: 2.6 },
  },
  {
    id: 'c4', name: 'Restallido', weapon: 'cuerdas', step: 0,
    startup: 170, active: 80, recovery: 300,
    hits: [heavy({ shape: lash(6.6, 1.1), damage: 30, push: 9, lift: 5 })],
    cancel: { attack: 350, jump: 270, parry: 260, move: 460 },
    next: {},
    lunge: { from: 0, to: 160, dist: 0.4, magnet: 2 },
    armor: true,
  },

  {
    id: 'ch1', name: 'Recogida', weapon: 'cuerdas', step: 2,
    startup: 190, active: 90, recovery: 280,
    hits: [heavy({ shape: lash(8.4, 1.2), damage: 20, guardDamage: 26, pull: 1.7 })],
    cancel: { attack: 320, jump: 290, parry: 280, move: 440 },
    next: { heavy: 'ch2', light: 'c3' },
    armor: true,
  },
  {
    id: 'ch2', name: 'Corro', weapon: 'cuerdas', step: 3,
    startup: 190, active: 150, recovery: 280,
    hits: [heavy({ shape: arc(6.4, 180), damage: 24, guardDamage: 26, pull: 2.1 })],
    cancel: { attack: 370, jump: 340, parry: 340, move: 490 },
    next: { heavy: 'ch3', light: 'c4' },
    armor: true,
  },
  {
    id: 'ch3', name: 'Suelta', weapon: 'cuerdas', step: 0,
    startup: 230, active: 150, recovery: 340,
    hits: [heavy({ shape: arc(5.4, 180), damage: 42, push: 15, lift: 7 })],
    cancel: { attack: 480, jump: 380, parry: 380, move: 580 },
    next: {},
    armor: true,
  },
  {
    id: 'clh', name: 'Lazada', weapon: 'cuerdas', step: 2,
    startup: 140, active: 90, recovery: 250,
    hits: [heavy({ shape: lash(6.6, 1), damage: 18, pull: 1.6, hitstop: 80 })],
    cancel: { attack: 260, jump: 230, parry: 230, move: 380 },
    next: { heavy: 'ch2', light: 'c3' },
  },
  {
    id: 'cllh', name: 'Molinillo', weapon: 'cuerdas', step: 3,
    startup: 120, active: 480, recovery: 250,
    hits: [
      light({ from: 120, to: 200, shape: arc(4.8, 180), damage: 8, push: -2 }),
      light({ from: 240, to: 320, shape: arc(4.8, 180), damage: 8, push: -2 }),
      light({ from: 360, to: 440, shape: arc(4.8, 180), damage: 8, push: -2 }),
      heavy({ from: 490, to: 600, shape: arc(5, 180), damage: 22, push: 4, lift: 9 }),
    ],
    cancel: { attack: 620, jump: 560, parry: 570, move: 730 },
    next: { heavy: 'ch3', light: 'c4' },
    lunge: { from: 0, to: 480, dist: 1.4, magnet: 2.6 },
    armor: true,
  },

  {
    id: 'claunch', name: 'Izada', weapon: 'cuerdas', step: 0,
    startup: 130, active: 100, recovery: 260,
    hits: [heavy({ shape: lash(5.6, 1.3, 1.8), damage: 16, push: -4, lift: 13, hitstop: 70 })],
    cancel: { attack: 300, jump: 230, parry: 230, move: 380, onHit: { jump: 150, attack: 270 } },
    next: {},
    lunge: { from: 0, to: 130, dist: 0.8, magnet: 3.6 },
    follow: 13,
  },
  {
    id: 'cestela', name: 'Fleco', weapon: 'cuerdas', step: 1,
    startup: 70, active: 90, recovery: 220,
    hits: [light({ shape: lash(6.8, 0.9), damage: 16, pull: 1.9, hitstop: 60 })],
    cancel: { attack: 190, jump: 170, parry: 0, move: 320 },
    next: { light: 'c2', heavy: 'clh' },
    lunge: { from: 0, to: 110, dist: 1.6, magnet: 2.4 },
  },
  {
    id: 'ccontra', name: 'Réplica', weapon: 'cuerdas', step: 1,
    startup: 120, active: 110, recovery: 300,
    hits: [{
      shape: arc(6.6, 180, -0.6, 4), damage: 90, guardDamage: 999, hitstop: 170, power: 'devastador', push: 3, lift: 10, shock: 6,
    }],
    cancel: { attack: 310, jump: 230, parry: 220, move: 430 },
    next: { light: 'c2', heavy: 'ch2' },
    armor: true,
  },

  {
    id: 'ca1', name: 'Vuelo', weapon: 'cuerdas', aerial: true, step: 1,
    startup: 80, active: 90, recovery: 200,
    hits: [light({ shape: arc(4.6, 80, -2, 3.4), damage: 9, push: 0.5, lift: 4 })],
    cancel: { attack: 180, jump: 160, parry: 0, move: 320 },
    next: { light: 'ca2', heavy: 'pesca' },
    lunge: { from: 0, to: 110, dist: 0.6, magnet: 2.6 },
    stall: 340,
  },
  {
    id: 'ca2', name: 'Contravuelo', weapon: 'cuerdas', aerial: true, step: 2,
    startup: 80, active: 90, recovery: 200,
    hits: [light({ shape: arc(4.6, 80, -2, 3.4), damage: 9, push: 0.5, lift: 4 })],
    cancel: { attack: 180, jump: 160, parry: 0, move: 320 },
    next: { light: 'ca3', heavy: 'pesca' },
    lunge: { from: 0, to: 110, dist: 0.6, magnet: 2.6 },
    stall: 340,
  },
  {
    id: 'ca3', name: 'Girándula', weapon: 'cuerdas', aerial: true, step: 3,
    startup: 80, active: 340, recovery: 200,
    hits: [
      light({ from: 80, to: 160, shape: arc(4.8, 180, -2.2, 3.4), damage: 7, push: -1, lift: 4 }),
      light({ from: 200, to: 280, shape: arc(4.8, 180, -2.2, 3.4), damage: 7, push: -1, lift: 4 }),
      light({ from: 320, to: 420, shape: arc(4.8, 180, -2.2, 3.4), damage: 9, push: -1, lift: 5 }),
    ],
    cancel: { attack: 430, jump: 350, parry: 0, move: 540 },
    next: { light: 'ca4', heavy: 'pesca' },
    stall: 540,
  },
  {
    id: 'ca4', name: 'Plomada', weapon: 'cuerdas', aerial: true, step: 0,
    startup: 140, active: 90, recovery: 250,
    hits: [heavy({ shape: arc(5, 100, -3, 3), damage: 26, push: 3, lift: -24, slam: true })],
    cancel: { attack: 320, jump: 240, parry: 230, move: 410 },
    next: { heavy: 'pesca' },
    stall: 300,
  },
  {
    id: 'crelift', name: 'Tirabuzón', weapon: 'cuerdas', aerial: true, step: 0,
    startup: 90, active: 110, recovery: 210,
    hits: [light({ shape: arc(4.6, 180, -2, 3), damage: 14, push: -1, lift: 11, hitstop: 60 })],
    cancel: { attack: 220, jump: 200, parry: 0, move: 340 },
    next: { light: 'ca1', heavy: 'pesca' },
    selfLift: 10.5,
  },
  {
    // El «picado» de las Cuerdas va al revés: en vez de bajar, sube a quien está debajo.
    id: 'pesca', name: 'Pesca', weapon: 'cuerdas', aerial: true, step: 1,
    startup: 130, active: 110, recovery: 240,
    hits: [heavy({ shape: arc(5.6, 180, -9, 2.5), damage: 18, pull: 1.6, hitstop: 80 })],
    cancel: { attack: 270, jump: 230, parry: 230, move: 400 },
    next: { light: 'ca2' },
    stall: 460,
  },
];

export const CUERDAS: Readonly<Record<string, AttackDef>> = Object.fromEntries(list.map((a) => [a.id, a]));
