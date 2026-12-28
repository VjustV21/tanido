import type { AttackDef, HitShape, HitWindow } from './types';

const arc = (radius: number, halfAngle: number, y0 = -0.5, y1 = 2.4): HitShape => ({ kind: 'arc', radius, halfAngle, y0, y1 });
/** Una línea recta por delante: estrecha y larga. */
const line = (length: number, half = 0.55, up = 1.3): HitShape => ({ kind: 'box', half: [half, up, length / 2], offset: [0, up - 0.1, length / 2] });
type Needs = Pick<HitWindow, 'shape' | 'damage'> & Partial<HitWindow>;
const light = (h: Needs): HitWindow => ({ hitstop: 50, power: 'ligero', guardDamage: h.damage * 0.5, push: 2.5, lift: 0, ...h });
const heavy = (h: Needs): HitWindow => ({ hitstop: 110, power: 'pesado', guardDamage: h.damage * 1.1, push: 6, lift: 0, ...h });

/** Ráfaga de cinco: cuándo cae cada corte. */
const FLURRY = [90, 160, 230, 300, 400] as const;

/**
 * Penúltima: katana. Corta deprisa y envaina entre combos (`sheathe`): al cerrar la vaina estallan los ecos
 * que hayan dejado las balas. Paga la precisión, no la fuerza: nada de esto aguanta un golpe.
 * Tierra: L L L · L L (pausa) L ráfaga · H línea recta · H cargado, el corte sale sobre el objetivo · L·H. Aire: L L L · H caída.
 */
const list: AttackDef[] = [
  {
    id: 'k1', name: 'Primera', weapon: 'penultima', step: 1,
    startup: 80, active: 70, recovery: 270,
    hits: [light({ shape: arc(3, 80), damage: 15 })],
    cancel: { attack: 170, jump: 150, parry: 0, move: 290 },
    next: { light: 'k2', heavy: 'klh' },
    lunge: { from: 0, to: 95, dist: 1.1, magnet: 3 },
  },
  {
    id: 'k2', name: 'Segunda', weapon: 'penultima', step: 2,
    startup: 75, active: 70, recovery: 320,
    hits: [light({ shape: arc(3, 80), damage: 15 })],
    cancel: { attack: 165, jump: 150, parry: 0, move: 300 },
    next: { light: 'k3', heavy: 'klh' },
    pause: { at: 340, into: 'kraf' },
    lunge: { from: 0, to: 90, dist: 0.9, magnet: 2.8 },
  },
  {
    id: 'k3', name: 'Tercera, y la vaina', weapon: 'penultima', step: 0,
    startup: 110, active: 80, recovery: 400,
    hits: [heavy({ shape: arc(3.2, 100), damage: 32, push: 5, hitstop: 110 })],
    cancel: { attack: 470, jump: 260, parry: 0, move: 480 },
    next: {},
    lunge: { from: 0, to: 120, dist: 1.2, magnet: 3.2 },
    sheathe: 460,
  },
  {
    // Tras la segunda, si se espera: cinco cortes en un suspiro.
    id: 'kraf', name: 'Ráfaga', weapon: 'penultima', step: 0,
    startup: 90, active: 390, recovery: 400,
    hits: FLURRY.map((from, i) =>
      i < 4
        ? light({ from, to: from + 50, shape: arc(3.3, 95), damage: 10, hitstop: 33, push: 0.6, lift: 2 })
        : heavy({ from, to: from + 60, shape: arc(3.6, 110), damage: 28, push: 6, lift: 5, hitstop: 110 }),
    ),
    cancel: { attack: 750, jump: 520, parry: 0, move: 760 },
    next: {},
    lunge: { from: 0, to: 110, dist: 1.4, magnet: 4 },
    sheathe: 740,
  },
  {
    // Un paso, una línea. Mantener lo convierte en el corte a distancia.
    id: 'kh1', name: 'Línea recta', weapon: 'penultima', step: 2,
    startup: 170, active: 70, recovery: 380,
    hits: [heavy({ shape: line(5.6), damage: 40, guardDamage: 40, push: 5 })],
    cancel: { attack: 420, jump: 300, parry: 0, move: 470 },
    next: { light: 'k3' },
    hold: { at: 150, into: 'kcarga' },
    lunge: { from: 60, to: 170, dist: 0.7, magnet: 2.4 },
    sheathe: 590,
  },
  {
    id: 'kcarga', name: 'Corte ajeno', weapon: 'penultima', step: 0,
    startup: 60, active: 80, recovery: 380,
    hits: [heavy({ shape: { kind: 'sphere', radius: 1.9, offset: [0, 1, 0] }, damage: 30, guardDamage: 34, push: 3, lift: 6, hitstop: 120, remote: { range: 14 } })],
    cancel: { attack: 390, jump: 260, parry: 0, move: 440 },
    next: {},
    // La vaina brilla al llenarse; soltar en ese momento es lo que paga.
    charge: { at: 40, max: 420, damageMul: 1.9, radiusMul: 1.25, levels: 1, keep: 650, just: { window: 150, mul: 2.4 } },
    sheathe: 370,
    sight: 15,
  },
  {
    id: 'klh', name: 'Cruz', weapon: 'penultima', step: 0,
    startup: 140, active: 150, recovery: 380,
    hits: [
      heavy({ from: 140, to: 190, shape: arc(3.3, 80), damage: 22, push: 1, hitstop: 70 }),
      heavy({ from: 235, to: 290, shape: line(4.6, 0.9), damage: 36, push: 9, lift: 5 }),
    ],
    cancel: { attack: 560, jump: 400, parry: 0, move: 570 },
    next: {},
    lunge: { from: 0, to: 140, dist: 1.2, magnet: 3.4 },
    sheathe: 550,
  },
  {
    id: 'klaunch', name: 'Ascendente', weapon: 'penultima', step: 0,
    startup: 115, active: 90, recovery: 260,
    hits: [heavy({ shape: { kind: 'box', half: [1.2, 1.7, 1.6], offset: [0, 1.5, 1.5] }, damage: 17, push: 0.6, lift: 13, hitstop: 70 })],
    cancel: { attack: 290, jump: 210, parry: 0, move: 370, onHit: { jump: 135, attack: 250 } },
    next: {},
    lunge: { from: 0, to: 115, dist: 1, magnet: 3.4 },
    follow: 13,
  },
  {
    id: 'kdodge', name: 'Al salir', weapon: 'penultima', step: 1,
    startup: 70, active: 90, recovery: 250,
    hits: [light({ shape: arc(3.2, 100), damage: 18, push: 4, hitstop: 60 })],
    cancel: { attack: 190, jump: 170, parry: 0, move: 320 },
    next: { light: 'k2', heavy: 'klh' },
    lunge: { from: 0, to: 140, dist: 3.2, magnet: 5 },
  },
  {
    id: 'kcontra', name: 'Antepenúltima', weapon: 'penultima', step: 1,
    startup: 100, active: 80, recovery: 400,
    hits: [{ shape: arc(4.4, 110, -0.5, 3), damage: 120, guardDamage: 999, hitstop: 170, power: 'devastador', push: 14, lift: 6 }],
    cancel: { attack: 420, jump: 260, parry: 210, move: 460 },
    next: { light: 'k2', heavy: 'klh' },
    lunge: { from: 0, to: 110, dist: 1.5, magnet: 3.9 },
    armor: true,
    sheathe: 410,
  },

  {
    id: 'ka1', name: 'Tajo de subida', weapon: 'penultima', step: 1, aerial: true,
    startup: 70, active: 70, recovery: 220,
    hits: [light({ shape: arc(3.1, 95, -1.3, 2.6), damage: 13, push: 1, lift: 4 })],
    cancel: { attack: 160, jump: 145, parry: 0, move: 320 },
    next: { light: 'ka2', heavy: 'kplunge' },
    lunge: { from: 0, to: 100, dist: 0.8, magnet: 2.8 },
    stall: 320,
  },
  {
    id: 'ka2', name: 'Tajo de vuelta', weapon: 'penultima', step: 2, aerial: true,
    startup: 70, active: 70, recovery: 220,
    hits: [light({ shape: arc(3.1, 95, -1.3, 2.6), damage: 13, push: 1, lift: 4 })],
    cancel: { attack: 160, jump: 145, parry: 0, move: 320 },
    next: { light: 'ka3', heavy: 'kplunge' },
    lunge: { from: 0, to: 100, dist: 0.8, magnet: 2.8 },
    stall: 320,
  },
  {
    id: 'ka3', name: 'Tajo cerrado', weapon: 'penultima', step: 0, aerial: true,
    startup: 100, active: 80, recovery: 280,
    hits: [heavy({ shape: arc(3.3, 180, -1.4, 2.6), damage: 28, push: 4, lift: 5 })],
    cancel: { attack: 330, jump: 240, parry: 0, move: 400 },
    next: { heavy: 'kplunge' },
    lunge: { from: 0, to: 110, dist: 0.6, magnet: 3 },
    stall: 330,
  },
  {
    id: 'krelift', name: 'Otra vez arriba', weapon: 'penultima', step: 0, aerial: true,
    startup: 90, active: 100, recovery: 220,
    hits: [light({ shape: { kind: 'box', half: [1.4, 2, 1.6], offset: [0, 1, 1.2] }, damage: 14, push: 0.5, lift: 11, hitstop: 60 })],
    cancel: { attack: 210, jump: 190, parry: 0, move: 340 },
    next: { light: 'ka1', heavy: 'kplunge' },
    lunge: { from: 0, to: 90, dist: 0.4, magnet: 2.8 },
    selfLift: 10.5,
  },
  {
    id: 'kplunge', name: 'Caída vertical', weapon: 'penultima', step: 0, aerial: true,
    startup: 110, active: 4000, recovery: 0,
    hits: [heavy({ shape: { kind: 'sphere', radius: 1.5, offset: [0, 0, 0.7] }, damage: 14, push: 1, lift: -34, slam: true, hitstop: 35 })],
    cancel: { attack: 9999, jump: 160, parry: 9999, move: 9999 },
    next: {},
    stall: 110,
    plunge: { speed: 42, onLand: 'kplunge_land' },
  },
  {
    id: 'kplunge_land', name: 'A tierra', weapon: 'penultima', step: 0,
    startup: 0, active: 70, recovery: 400,
    hits: [heavy({ shape: line(4.6, 1), damage: 38, guardDamage: 42, push: 5, lift: 6 })],
    cancel: { attack: 390, jump: 130, parry: 100, move: 400 },
    next: { light: 'k3', heavy: 'kh1' },
    sheathe: 380,
  },
];

export const PENULTIMA: Readonly<Record<string, AttackDef>> = Object.fromEntries(list.map((a) => [a.id, a]));
