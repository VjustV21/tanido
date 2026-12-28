import { ahead, arc, front } from './pala';
import type { AttackDef, HitWindow } from './types';

type Needs = Pick<HitWindow, 'shape' | 'damage'> & Partial<HitWindow>;
const light = (h: Needs): HitWindow => ({ hitstop: 60, power: 'ligero', guardDamage: h.damage * 0.8, push: 3.5, lift: 0, heft: 0, ...h });
const heavy = (h: Needs): HitWindow => ({ hitstop: 110, power: 'pesado', guardDamage: h.damage * 1.5, push: 8, lift: 0, heft: 0, ...h });

/**
 * Las manos descubiertas: más rápidas que la Pala y más cortas. El pesado no pega: agarra (`grab`). Al ligero o
 * mediano lo levanta y lo estrella contra los demás; a un élite o a un jefe le da con el casco.
 * Tierra: L L L L · H en cualquier momento (agarrón) · Lanzador. Aire: L L L · H (martillazo) · Lanzador.
 */
const list: AttackDef[] = [
  {
    id: 'n1', name: 'Directo', weapon: 'manos', step: 1, startup: 95, active: 60, recovery: 215,
    hits: [light({ shape: front(0.7, 2.1), damage: 25 })],
    cancel: { attack: 190, jump: 165, parry: 0, move: 300 }, next: { light: 'n2', heavy: 'nh1' },
    lunge: { from: 10, to: 100, dist: 0.9, magnet: 2.8 },
  },
  {
    id: 'n2', name: 'Cruzado', weapon: 'manos', step: 2, startup: 100, active: 60, recovery: 220,
    hits: [light({ shape: front(0.8, 2.1), damage: 26 })],
    cancel: { attack: 195, jump: 170, parry: 0, move: 305 }, next: { light: 'n3', heavy: 'nh1' },
    lunge: { from: 10, to: 105, dist: 0.8, magnet: 2.8 },
  },
  {
    id: 'n3', name: 'Gancho', weapon: 'manos', step: 3, startup: 135, active: 70, recovery: 260,
    hits: [light({ shape: front(0.8, 2.1, 0, 2.5), damage: 35, push: 4, hitstop: 80 })],
    cancel: { attack: 260, jump: 220, parry: 0, move: 380 }, next: { light: 'n4', heavy: 'nh1' },
    lunge: { from: 20, to: 140, dist: 0.9, magnet: 2.8 },
  },
  {
    id: 'n4', name: 'Palmada', weapon: 'manos', step: 0, startup: 215, active: 80, recovery: 350,
    hits: [heavy({ shape: arc(3.2, 100), damage: 57, push: 14, lift: 4, heft: 5.5, shock: 3, hitstop: 140 })],
    cancel: { attack: 430, jump: 320, parry: 0, move: 540 }, next: {},
    lunge: { from: 60, to: 215, dist: 0.8, magnet: 3 }, armor: true,
  },

  {
    id: 'nh1', name: 'Agarrón', weapon: 'manos', step: 2, startup: 165, active: 90, recovery: 330,
    hits: [heavy({ shape: front(0.9, 2.2, -0.3, 2.4), damage: 0, push: 0, hitstop: 0, grab: { into: 'nlanza', heavy: 'ncabeza' } })],
    cancel: { attack: 420, jump: 300, parry: 0, move: 500 }, next: { light: 'n3' },
    lunge: { from: 20, to: 165, dist: 1.4, magnet: 3.4 },
  },
  {
    id: 'nlanza', name: 'Lanzamiento', weapon: 'manos', step: 3, startup: 360, active: 60, recovery: 330,
    hits: [heavy({ shape: ahead(1, 0.6, 1.2), damage: 82, guardDamage: 90, push: 24, lift: 1.5, bowl: 60, hurl: true, toss: true, hitstop: 60 })],
    cancel: { attack: 500, jump: 440, parry: 0, move: 600 }, next: { light: 'n4', heavy: 'nh1' }, armor: true,
  },
  {
    id: 'ncabeza', name: 'Cabezazo', weapon: 'manos', step: 3, startup: 120, active: 70, recovery: 360,
    hits: [heavy({ shape: front(1, 2.4, 0, 2.7), damage: 81, guardDamage: 92, push: 5, heft: 3, hitstop: 150 })],
    cancel: { attack: 360, jump: 270, parry: 0, move: 480 }, next: { light: 'n4', heavy: 'nh1' }, armor: true,
  },

  {
    id: 'nlaunch', name: 'Ascendente', weapon: 'manos', step: 0, startup: 135, active: 90, recovery: 300,
    hits: [heavy({ shape: front(1, 2.1, -0.3, 3.3), damage: 36, push: 0.6, lift: 13, hitstop: 80 })],
    cancel: { attack: 310, jump: 240, parry: 0, move: 420, onHit: { jump: 165, attack: 280 } }, next: {},
    lunge: { from: 10, to: 135, dist: 0.9, magnet: 3.2 }, follow: 13,
  },
  {
    id: 'ndodge', name: 'Hombrazo', weapon: 'manos', step: 1, startup: 80, active: 110, recovery: 250,
    hits: [light({ shape: front(1, 1.95), damage: 35, push: 9, hitstop: 80 })],
    cancel: { attack: 230, jump: 205, parry: 0, move: 340 }, next: { light: 'n2', heavy: 'nh1' },
    lunge: { from: 0, to: 150, dist: 2.8, magnet: 4.6 },
  },
  {
    id: 'ncontra', name: 'Conclusión', weapon: 'manos', step: 1, startup: 135, active: 100, recovery: 360,
    hits: [{ shape: arc(3, 110, -0.5, 3), damage: 152, guardDamage: 999, hitstop: 170, power: 'devastador', push: 20, lift: 4, heft: 7, shock: 3 }],
    cancel: { attack: 340, jump: 260, parry: 0, move: 480 }, next: { light: 'n2', heavy: 'nh1' },
    lunge: { from: 10, to: 135, dist: 1.4, magnet: 4 }, armor: true,
  },

  {
    id: 'na1', name: 'Directo en vuelo', weapon: 'manos', aerial: true, step: 1, startup: 90, active: 70, recovery: 220,
    hits: [light({ shape: front(0.9, 1.9, -1.4, 2.7), damage: 22, push: 1, lift: 4.6 })],
    cancel: { attack: 190, jump: 165, parry: 0, move: 330 }, next: { light: 'na2', heavy: 'nplunge' },
    lunge: { from: 0, to: 95, dist: 0.7, magnet: 2.8 }, stall: 340,
  },
  {
    id: 'na2', name: 'Cruzado en vuelo', weapon: 'manos', aerial: true, step: 2, startup: 95, active: 70, recovery: 225,
    hits: [light({ shape: front(0.9, 1.9, -1.4, 2.7), damage: 23, push: 0.5, lift: 5 })],
    cancel: { attack: 200, jump: 175, parry: 0, move: 340 }, next: { light: 'na3', heavy: 'nplunge' },
    lunge: { from: 0, to: 100, dist: 0.7, magnet: 2.8 }, stall: 360,
  },
  {
    id: 'na3', name: 'Tenaza', weapon: 'manos', aerial: true, step: 0, startup: 170, active: 90, recovery: 300,
    hits: [heavy({ shape: arc(2.3, 100, -2.4, 2.8), damage: 54, push: 4, lift: -24, slam: true, hitstop: 140 })],
    cancel: { attack: 350, jump: 280, parry: 0, move: 460 }, next: { heavy: 'nplunge' },
    lunge: { from: 10, to: 170, dist: 0.6, magnet: 3.2 }, stall: 320,
  },
  {
    id: 'nrelift', name: 'Aldabonazo', weapon: 'manos', aerial: true, step: 0, startup: 110, active: 90, recovery: 250,
    hits: [light({ shape: front(1.1, 1.85, -1, 3), damage: 28, push: 0.5, lift: 11 })],
    cancel: { attack: 230, jump: 205, parry: 0, move: 380 }, next: { light: 'na1', heavy: 'nplunge' },
    lunge: { from: 0, to: 110, dist: 0.4, magnet: 2.8 }, selfLift: 10.5,
  },
  {
    id: 'nplunge', name: 'Martillazo', weapon: 'manos', aerial: true, step: 0, startup: 140, active: 4000, recovery: 0,
    hits: [heavy({ shape: ahead(1.1, 0.5, 0.35), damage: 24, push: 1, lift: -34, slam: true, hitstop: 30 })],
    cancel: { attack: 9999, jump: 180, parry: 0, move: 9999 }, next: {}, stall: 140, plunge: { speed: 40, onLand: 'nland' }, armor: true,
  },
  {
    id: 'nland', name: 'Ambos puños', weapon: 'manos', step: 0, startup: 0, active: 70, recovery: 390,
    hits: [heavy({ shape: arc(2.9, 180, -0.8, 1.9), damage: 57, guardDamage: 70, push: 7, lift: 4, heft: 7, shock: 2.8 })],
    cancel: { attack: 270, jump: 160, parry: 0, move: 380 }, next: { light: 'n3', heavy: 'nh1' }, armor: true,
  },
];

export const MANOS: Readonly<Record<string, AttackDef>> = Object.fromEntries(list.map((a) => [a.id, a]));
