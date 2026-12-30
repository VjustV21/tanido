import type { AttackDef, HitWindow } from './types';

/**
 * Movimientos que no trae el arma: se ganan en los capítulos de personaje, o solo salen en ellos.
 * Van aparte para que las armas, su ficha y su equilibrio sigan siendo los de siempre.
 */
export type SkillId = 'ovillo' | 'barreno' | 'coda' | 'cuatro' | 'instante';

/** Lo que hace el ovillo a cada Mudo que arrolla. */
export const OVILLO: HitWindow = {
  shape: { kind: 'sphere', radius: 0.95, offset: [0, 0.9, 1.4] }, damage: 58, guardDamage: 30, hitstop: 70, power: 'pesado', push: 9, lift: 5.5, stun: 900,
};

const list: readonly AttackDef[] = [
  {
    id: 'tovillo', name: 'El ovillo de la Marquesa', weapon: 'trigo', step: 2,
    startup: 240, active: 80, recovery: 330,
    hits: [{ ...OVILLO, yarn: true }],
    cancel: { attack: 380, jump: 320, parry: 0, move: 470 },
    next: { heavy: 'th2', light: 't3' },
  },
  {
    // El remate de la Marquesa: no pega a nadie.
    id: 'tmimo', name: 'Rascar detrás de la oreja', weapon: 'trigo', step: 0,
    startup: 700, active: 4600, recovery: 700,
    hits: [{ shape: { kind: 'sphere', radius: 0, offset: [0, 1, 1] }, damage: 0, guardDamage: 0, hitstop: 0, power: 'ligero', push: 0, lift: 0, from: 99_999, to: 99_999 }],
    cancel: { attack: 6000, jump: 6000, parry: 6000, move: 6000 },
    next: {},
    lunge: { from: 0, to: 520, dist: 1.5, magnet: 6 },
    armor: true,
  },
  {
    // Tres golpes en línea: la grieta corre por el suelo.
    id: 'pbarreno', name: 'Barreno', weapon: 'pala', step: 2,
    startup: 330, active: 420, recovery: 420,
    hits: [2.2, 4.6, 7].map((z, i) => ({
      shape: { kind: 'box', half: [1.3, 1.2, 1.4], offset: [0, 0.6, z] }, damage: 48 + i * 12, guardDamage: 60, hitstop: i ? 40 : 80, power: 'pesado', push: 4, lift: 7.5 + i, shock: 1.6,
      from: 330 + i * 140, to: 330 + i * 140 + 90,
    })),
    cancel: { attack: 760, jump: 700, parry: 0, move: 900 },
    next: { heavy: 'ph3', light: 'p3' },
  },
  {
    // El remate del Derrumbe: un solo golpe, donde toca.
    id: 'pcorazon', name: 'El corazón de la piedra', weapon: 'pala', step: 0,
    startup: 2300, active: 2000, recovery: 800,
    hits: [{ shape: { kind: 'sphere', radius: 0, offset: [0, 1, 1] }, damage: 0, guardDamage: 0, hitstop: 0, power: 'ligero', push: 0, lift: 0, from: 99_999, to: 99_999 }],
    cancel: { attack: 6000, jump: 6000, parry: 6000, move: 6000 },
    next: {},
    lunge: { from: 0, to: 620, dist: 1.6, magnet: 6 },
    armor: true,
  },
  {
    // Un corte al salir de la esquiva; el segundo llega solo, cuando ya nadie lo espera.
    id: 'mcoda', name: 'Coda', weapon: 'meridiana', step: 2,
    startup: 260, active: 620, recovery: 300,
    hits: [
      { shape: { kind: 'arc', radius: 4.2, halfAngle: 85, y0: -0.6, y1: 3 }, damage: 52, guardDamage: 46, hitstop: 120, power: 'pesado', push: 2, lift: 0, stun: 900, from: 260, to: 350 },
      { shape: { kind: 'arc', radius: 5.4, halfAngle: 180, y0: -0.6, y1: 3.2 }, damage: 78, guardDamage: 70, hitstop: 90, power: 'pesado', push: 9, lift: 7, shock: 5, from: 800, to: 880 },
    ],
    cancel: { attack: 900, jump: 860, parry: 0, move: 980 },
    next: { heavy: 'mh3', light: 'm3' },
    lunge: { from: 60, to: 300, dist: 2.6, magnet: 5 },
  },
  {
    // El remate del Director: la última nota, para una sola persona.
    id: 'vultimo', name: 'El último compás', weapon: 'vigilia', step: 0,
    startup: 900, active: 5200, recovery: 900,
    hits: [{ shape: { kind: 'sphere', radius: 0, offset: [0, 1, 1] }, damage: 0, guardDamage: 0, hitstop: 0, power: 'ligero', push: 0, lift: 0, from: 99_999, to: 99_999 }],
    cancel: { attack: 7000, jump: 7000, parry: 7000, move: 7000 },
    next: {},
    armor: true,
  },
  {
    // Una línea con la katana; las otras dos las ponen los brazos de él.
    id: 'kcuatro', name: 'A cuatro manos', weapon: 'penultima', step: 2,
    startup: 210, active: 420, recovery: 360,
    hits: [
      { shape: { kind: 'box', half: [0.7, 1.3, 3], offset: [0, 1.2, 3] }, damage: 42, guardDamage: 40, hitstop: 90, power: 'pesado', push: 1, lift: 0, stun: 800, from: 210, to: 280 },
      { shape: { kind: 'arc', radius: 4.6, halfAngle: 100, y0: -0.6, y1: 3 }, damage: 40, guardDamage: 40, hitstop: 60, power: 'pesado', push: 1, lift: 0, stun: 800, from: 400, to: 460 },
      { shape: { kind: 'arc', radius: 5, halfAngle: 120, y0: -0.6, y1: 3.2 }, damage: 48, guardDamage: 60, hitstop: 100, power: 'pesado', push: 9, lift: 7, from: 560, to: 630 },
    ],
    cancel: { attack: 720, jump: 660, parry: 0, move: 800 },
    next: { light: 'k3' },
    lunge: { from: 60, to: 210, dist: 2, magnet: 4.5 },
    sheathe: 840,
  },
  {
    // El remate del Oni: envainar a la vez.
    id: 'kpacto', name: 'El pacto', weapon: 'penultima', step: 0,
    startup: 1400, active: 4400, recovery: 700,
    hits: [{ shape: { kind: 'sphere', radius: 0, offset: [0, 1, 1] }, damage: 0, guardDamage: 0, hitstop: 0, power: 'ligero', push: 0, lift: 0, from: 99_999, to: 99_999 }],
    cancel: { attack: 7000, jump: 7000, parry: 7000, move: 7000 },
    next: {},
    armor: true,
    sheathe: 5150,
  },
  {
    // Un golpe al suelo y todo se para un momento; luego, la grieta.
    id: 'binstante', name: 'El instante', weapon: 'badajo', step: 2,
    startup: 280, active: 560, recovery: 380,
    hits: [
      { shape: { kind: 'arc', radius: 4.6, halfAngle: 180, y0: -0.6, y1: 3 }, damage: 26, guardDamage: 40, hitstop: 130, power: 'pesado', push: 0, lift: 0, stun: 1000, from: 280, to: 350 },
      { shape: { kind: 'arc', radius: 5.6, halfAngle: 180, y0: -0.6, y1: 3.4 }, damage: 92, guardDamage: 90, hitstop: 110, power: 'pesado', push: 9, lift: 8, shock: 5.4, from: 760, to: 840 },
    ],
    cancel: { attack: 900, jump: 860, parry: 0, move: 1000 },
    next: { heavy: 'h3', light: 'l3' },
  },
  {
    // El remate de la Mano: el brazo, dentro de la grieta.
    id: 'bbrazo', name: 'Con la grieta dentro', weapon: 'badajo', step: 0,
    startup: 1600, active: 5400, recovery: 600,
    hits: [{ shape: { kind: 'sphere', radius: 0, offset: [0, 1, 1] }, damage: 0, guardDamage: 0, hitstop: 0, power: 'ligero', push: 0, lift: 0, from: 99_999, to: 99_999 }],
    cancel: { attack: 8000, jump: 8000, parry: 8000, move: 8000 },
    next: {},
    armor: true,
  },
];
export const PREMIOS: Readonly<Record<string, AttackDef>> = Object.fromEntries(list.map((a) => [a.id, a]));
