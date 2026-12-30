import type { AttackDef, HitWindow } from './types';

/**
 * Movimientos que no trae el arma: se ganan en los capítulos de personaje, o solo salen en ellos.
 * Van aparte para que las armas, su ficha y su equilibrio sigan siendo los de siempre.
 */
export type SkillId = 'ovillo';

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
];
export const PREMIOS: Readonly<Record<string, AttackDef>> = Object.fromEntries(list.map((a) => [a.id, a]));
