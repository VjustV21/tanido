import type { AttackDef, HitShape, HitWindow } from './types';

const arc = (radius: number, halfAngle: number, y0 = -0.5, y1 = 2.5): HitShape => ({ kind: 'arc', radius, halfAngle, y0, y1 });
const ahead = (radius: number, z: number, y = 0.7): HitShape => ({ kind: 'sphere', radius, offset: [0, y, z] });
type Needs = Pick<HitWindow, 'shape' | 'damage'> & Partial<HitWindow>;
const light = (h: Needs): HitWindow => ({ hitstop: 50, power: 'ligero', guardDamage: h.damage * 0.7, push: 3, lift: 0, ...h });
const heavy = (h: Needs): HitWindow => ({ hitstop: 100, power: 'pesado', guardDamage: h.damage * 1.5, push: 8, lift: 0, ...h });
/** Golpes repartidos a lo largo de un molinete: `n` toques desde `from`, uno cada `every` ms. */
const whirl = (n: number, from: number, every: number, h: Needs): HitWindow[] =>
  Array.from({ length: n }, (_, i) => light({ from: from + i * every, to: from + i * every + 50, hitstop: 25, ...h }));

/**
 * La Barra: un tubo de metal, sin más. Pega poco cada vez, pero no para. El remate no busca hacer daño a uno:
 * lo convierte en bola y lo estrella contra los demás (`bowl`).
 * Tierra: L L L L · H (cargado) H H · L·H · LL·H · LLL·H · Lanzador. Aire: L L L L · H (picado) · Lanzador.
 */
const list: AttackDef[] = [
  {
    id: 'b1', name: 'Clonc', weapon: 'barra', step: 1,
    startup: 75, active: 70, recovery: 200,
    hits: [light({ shape: arc(2.9, 75), damage: 12 })],
    cancel: { attack: 155, jump: 145, parry: 0, move: 275 },
    next: { light: 'b2', heavy: 'blh' },
    lunge: { from: 0, to: 90, dist: 1, magnet: 2.8 },
  },
  {
    id: 'b2', name: 'Revés', weapon: 'barra', step: 2,
    startup: 70, active: 70, recovery: 200,
    hits: [light({ shape: arc(2.9, 85), damage: 12 })],
    cancel: { attack: 150, jump: 140, parry: 0, move: 270 },
    next: { light: 'b3', heavy: 'bllh' },
    lunge: { from: 0, to: 85, dist: 0.9, magnet: 2.8 },
  },
  {
    id: 'b3', name: 'Molinete', weapon: 'barra', step: 3,
    startup: 85, active: 200, recovery: 200,
    hits: whirl(3, 85, 65, { shape: arc(2.8, 80), damage: 7, push: 1.5 }),
    cancel: { attack: 275, jump: 240, parry: 0, move: 380 },
    next: { light: 'b4', heavy: 'bh3' },
    lunge: { from: 0, to: 95, dist: 0.9, magnet: 3 },
  },
  {
    id: 'b4', name: 'Batazo', weapon: 'barra', step: 0,
    startup: 150, active: 80, recovery: 290,
    hits: [heavy({ shape: arc(3.1, 85), damage: 28, push: 21, lift: 4, heft: 6, hitstop: 110, bowl: 16 })],
    cancel: { attack: 340, jump: 250, parry: 0, move: 440 },
    next: {},
    lunge: { from: 40, to: 150, dist: 1.2, magnet: 3.4 },
    armor: true,
  },

  {
    // La punta araña el suelo durante todo el arranque: cuanto más se carga, más chispas.
    id: 'bh1', name: 'A rastras', weapon: 'barra', step: 2,
    startup: 190, active: 90, recovery: 270,
    hits: [heavy({ shape: { kind: 'box', half: [1.1, 1.5, 1.5], offset: [0, 1.2, 1.4] }, damage: 26, guardDamage: 38, push: 3, lift: 7.5 })],
    cancel: { attack: 320, jump: 270, parry: 0, move: 440, onHit: { jump: 230 } },
    next: { heavy: 'bh2', light: 'b3' },
    lunge: { from: 100, to: 195, dist: 2, magnet: 3.2 },
    charge: { at: 95, max: 550, damageMul: 2.2, radiusMul: 1.35 },
    armor: true,
  },
  {
    id: 'bh2', name: 'Barrido de bar', weapon: 'barra', step: 3,
    startup: 160, active: 130, recovery: 260,
    hits: [heavy({ shape: arc(3.3, 180), damage: 28, guardDamage: 38, push: 6 })],
    cancel: { attack: 330, jump: 300, parry: 0, move: 440 },
    next: { heavy: 'bh3', light: 'b4' },
    lunge: { from: 30, to: 170, dist: 1.4, magnet: 4 },
    armor: true,
  },
  {
    id: 'bh3', name: 'Cloncazo', weapon: 'barra', step: 0,
    startup: 240, active: 90, recovery: 340,
    hits: [heavy({ shape: ahead(2.9, 1.6), damage: 47, guardDamage: 70, push: 17, lift: 6, heft: 7, shock: 3.6, hitstop: 130, bowl: 20 })],
    cancel: { attack: 470, jump: 350, parry: 0, move: 580 },
    next: {},
    lunge: { from: 60, to: 240, dist: 1.8, magnet: 4.6 },
    armor: true,
  },
  {
    id: 'blh', name: 'Quita de ahí', weapon: 'barra', step: 2,
    startup: 120, active: 110, recovery: 230,
    hits: [heavy({ shape: { kind: 'box', half: [0.8, 1.1, 1.6], offset: [0, 1, 1.5] }, damage: 22, push: 16, lift: 2.5, heft: 3.5, bowl: 12 })],
    cancel: { attack: 270, jump: 240, parry: 0, move: 380 },
    next: { heavy: 'bh2', light: 'b3' },
    lunge: { from: 60, to: 200, dist: 4, magnet: 4.8 },
  },
  {
    id: 'bllh', name: 'Ventilador', weapon: 'barra', step: 3,
    startup: 120, active: 400, recovery: 240,
    hits: [
      // Un toque por vuelta: el clip gira una cada 100 ms.
      ...whirl(3, 120, 100, { shape: arc(3.1, 180), damage: 9, push: -4 }),
      heavy({ from: 420, to: 500, shape: arc(3.2, 180), damage: 21, push: 11, lift: 5 }),
    ],
    cancel: { attack: 560, jump: 500, parry: 0, move: 660 },
    next: { heavy: 'bh3', light: 'b4' },
    lunge: { from: 30, to: 180, dist: 1.4, magnet: 4 },
    armor: true,
  },

  {
    id: 'blaunch', name: 'Aúpa', weapon: 'barra', step: 0,
    startup: 100, active: 100, recovery: 260,
    hits: [heavy({ shape: { kind: 'box', half: [1.4, 1.6, 1.5], offset: [0, 1.4, 1.4] }, damage: 18, push: 0.6, lift: 13, hitstop: 65 })],
    cancel: { attack: 270, jump: 200, parry: 0, move: 360, onHit: { jump: 125, attack: 230 } },
    next: {},
    lunge: { from: 0, to: 105, dist: 1, magnet: 3.2 },
    follow: 13,
  },
  {
    id: 'bdodge', name: 'Despiste', weapon: 'barra', step: 1,
    startup: 60, active: 100, recovery: 210,
    hits: [light({ shape: arc(3, 110), damage: 17, push: 4.5, hitstop: 55 })],
    cancel: { attack: 180, jump: 165, parry: 0, move: 300 },
    next: { light: 'b2', heavy: 'blh' },
    lunge: { from: 0, to: 140, dist: 3.4, magnet: 4.8 },
  },
  {
    id: 'bcontra', name: 'Ya me has despertado', weapon: 'barra', step: 1,
    startup: 100, active: 90, recovery: 310,
    hits: [{ shape: arc(4.4, 115, -0.5, 3), damage: 100, guardDamage: 999, hitstop: 170, power: 'devastador', push: 20, lift: 5, heft: 7, shock: 4.6, bowl: 26 }],
    cancel: { attack: 290, jump: 210, parry: 0, move: 420 },
    next: { light: 'b2', heavy: 'bh2' },
    lunge: { from: 0, to: 110, dist: 1.4, magnet: 3.8 },
    armor: true,
  },

  {
    id: 'ba1', name: 'Clonc en alto', weapon: 'barra', aerial: true, step: 1,
    startup: 65, active: 70, recovery: 190,
    hits: [light({ shape: arc(2.9, 100, -1.4, 2.6), damage: 11, push: 1, lift: 4 })],
    cancel: { attack: 145, jump: 135, parry: 0, move: 300 },
    next: { light: 'ba2', heavy: 'bplunge' },
    lunge: { from: 0, to: 90, dist: 0.8, magnet: 2.6 },
    stall: 290,
  },
  {
    id: 'ba2', name: 'Revés en alto', weapon: 'barra', aerial: true, step: 2,
    startup: 65, active: 70, recovery: 190,
    hits: [light({ shape: arc(2.9, 100, -1.4, 2.6), damage: 11, push: 1, lift: 4 })],
    cancel: { attack: 145, jump: 135, parry: 0, move: 300 },
    next: { light: 'ba3', heavy: 'bplunge' },
    lunge: { from: 0, to: 90, dist: 0.8, magnet: 2.6 },
    stall: 290,
  },
  {
    id: 'ba3', name: 'Hélice', weapon: 'barra', aerial: true, step: 3,
    startup: 80, active: 250, recovery: 190,
    hits: whirl(4, 80, 62, { shape: arc(2.8, 120, -1.5, 2.8), damage: 6, push: 0.5, lift: 4 }),
    cancel: { attack: 320, jump: 270, parry: 0, move: 450 },
    next: { light: 'ba4', heavy: 'bplunge' },
    lunge: { from: 0, to: 140, dist: 0.6, magnet: 3.2 },
    stall: 440,
  },
  {
    id: 'ba4', name: 'Mate', weapon: 'barra', aerial: true, step: 0,
    startup: 130, active: 80, recovery: 250,
    hits: [heavy({ shape: arc(3, 110, -2.2, 2.6), damage: 30, push: 5, lift: -24, slam: true, hitstop: 120 })],
    cancel: { attack: 300, jump: 225, parry: 0, move: 400 },
    next: { heavy: 'bplunge' },
    lunge: { from: 0, to: 130, dist: 0.6, magnet: 3.2 },
    stall: 270,
  },
  {
    id: 'brelift', name: 'Otra vez', weapon: 'barra', aerial: true, step: 0,
    startup: 80, active: 90, recovery: 210,
    hits: [light({ shape: { kind: 'box', half: [1.5, 2, 1.6], offset: [0, 1, 1.2] }, damage: 14, push: 0.5, lift: 11, hitstop: 55 })],
    cancel: { attack: 190, jump: 170, parry: 0, move: 320 },
    next: { light: 'ba1', heavy: 'bplunge' },
    lunge: { from: 0, to: 85, dist: 0.4, magnet: 2.6 },
    selfLift: 10.5,
  },
  {
    id: 'bplunge', name: 'De golpe', weapon: 'barra', aerial: true, step: 0,
    startup: 100, active: 4000, recovery: 0,
    hits: [heavy({ shape: ahead(1.5, 0.8, 0.9), damage: 13, push: 1, lift: -34, slam: true, hitstop: 35 })],
    cancel: { attack: 9999, jump: 150, parry: 0, move: 9999 },
    next: {},
    stall: 100,
    plunge: { speed: 40, onLand: 'bland' },
    armor: true,
  },
  {
    id: 'bland', name: 'Socavón', weapon: 'barra', step: 0,
    startup: 0, active: 70, recovery: 300,
    hits: [heavy({ shape: arc(3.9, 180, -0.8, 1.9), damage: 31, guardDamage: 46, push: 6, lift: 8, shock: 4 })],
    cancel: { attack: 210, jump: 120, parry: 0, move: 300 },
    next: { light: 'b3', heavy: 'bh2' },
    armor: true,
  },
];

export const BARRA: Readonly<Record<string, AttackDef>> = Object.fromEntries(list.map((a) => [a.id, a]));
