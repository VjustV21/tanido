import type { AttackDef, HitShape, HitWindow } from './types';

const arc = (radius: number, halfAngle: number, y0 = -0.5, y1 = 2.4): HitShape => ({
  kind: 'arc',
  radius,
  halfAngle,
  y0,
  y1,
});

/** Hitstop del encargo: 50 ms ligero, 110 ms pesado. El contraataque se permite más. */
const LIGHT = { hitstop: 50, power: 'ligero' } as const;
const HEAVY = { hitstop: 110, power: 'pesado' } as const;

const light = (h: Partial<HitWindow> & Pick<HitWindow, 'shape' | 'damage'>): HitWindow => ({
  ...LIGHT,
  guardDamage: h.damage * 0.6,
  push: 3.5,
  lift: 0,
  ...h,
});
const heavy = (h: Partial<HitWindow> & Pick<HitWindow, 'shape' | 'damage'>): HitWindow => ({
  ...HEAVY,
  guardDamage: h.damage * 1.4,
  push: 8,
  lift: 0,
  ...h,
});

/**
 * Badajo: martillo pesado de área. Arranca rápido y pesa al conectar, no al empezar.
 * Tierra:  L L L L · H H H · L·H · LL·H · LLL·H · Lanzador · H cargado
 * Aire:    L L L L · H (picado) · Lanzador (relanza) · Esquiva→L (Estela) · Parada→L/H (Contracampana)
 */
const list: AttackDef[] = [
  {
    id: 'l1',
    name: 'Tañido',
    weapon: 'badajo',
    startup: 100,
    active: 85,
    recovery: 230,
    hits: [light({ shape: arc(2.9, 85), damage: 14 })],
    cancel: { attack: 200, jump: 185, parry: 0, move: 330 },
    next: { light: 'l2', heavy: 'lh' },
    lunge: { from: 15, to: 115, dist: 1.1, magnet: 2.9 },
  },
  {
    id: 'l2',
    name: 'Retañido',
    weapon: 'badajo',
    startup: 85,
    active: 85,
    recovery: 230,
    hits: [light({ shape: arc(2.9, 85), damage: 14 })],
    cancel: { attack: 190, jump: 170, parry: 0, move: 320 },
    next: { light: 'l3', heavy: 'llh' },
    lunge: { from: 0, to: 100, dist: 1, magnet: 2.9 },
  },
  {
    id: 'l3',
    name: 'Redoble',
    weapon: 'badajo',
    startup: 110,
    active: 130,
    recovery: 230,
    hits: [light({ shape: arc(3.1, 180), damage: 18, push: 4 })],
    cancel: { attack: 250, jump: 240, parry: 0, move: 370 },
    next: { light: 'l4', heavy: 'lllh' },
    lunge: { from: 0, to: 120, dist: 1.2, magnet: 3.2 },
  },
  {
    id: 'l4',
    name: 'Mediodía',
    weapon: 'badajo',
    startup: 190,
    active: 85,
    recovery: 330,
    hits: [
      heavy({
        shape: { kind: 'sphere', radius: 2.7, offset: [0, 0.6, 1.9] },
        damage: 36,
        push: 11,
        lift: 5,
        shock: 3.4,
      }),
    ],
    cancel: { attack: 390, jump: 290, parry: 275, move: 500 },
    next: {},
    lunge: { from: 40, to: 190, dist: 1.4, magnet: 3.6 },
    armor: true,
  },

  {
    id: 'h1',
    name: 'Golpe mayor',
    weapon: 'badajo',
    startup: 230,
    active: 85,
    recovery: 320,
    hits: [
      heavy({
        shape: { kind: 'sphere', radius: 2.4, offset: [0, 0.6, 1.9] },
        damage: 34,
        guardDamage: 50,
        push: 5,
        shock: 2.6,
      }),
    ],
    cancel: { attack: 370, jump: 320, parry: 315, move: 500 },
    next: { heavy: 'h2', light: 'l3' },
    // El avance empieza después del punto de carga: cargar es quedarse plantada.
    lunge: { from: 130, to: 230, dist: 1.6, magnet: 3.4 },
    charge: { at: 120, max: 650, damageMul: 2.2, radiusMul: 1.6 },
    armor: true,
  },
  {
    id: 'h2',
    name: 'Ronda',
    weapon: 'badajo',
    startup: 200,
    active: 140,
    recovery: 300,
    hits: [heavy({ shape: arc(3.6, 180), damage: 38, guardDamage: 55, push: 6 })],
    cancel: { attack: 390, jump: 340, parry: 340, move: 500 },
    next: { heavy: 'h3', light: 'l4' },
    lunge: { from: 40, to: 220, dist: 1.6, magnet: 4.5 },
    armor: true,
  },
  {
    id: 'h3',
    name: 'Derrumbe',
    weapon: 'badajo',
    startup: 290,
    active: 100,
    recovery: 410,
    hits: [
      heavy({ shape: arc(4.8, 180, -0.5, 1.8), damage: 58, guardDamage: 90, push: 10, lift: 9, shock: 5 }),
    ],
    cancel: { attack: 560, jump: 400, parry: 390, move: 660 },
    next: {},
    lunge: { from: 60, to: 290, dist: 2, magnet: 5 },
    armor: true,
  },

  {
    id: 'lh',
    name: 'Embate',
    weapon: 'badajo',
    startup: 150,
    active: 130,
    recovery: 260,
    hits: [
      heavy({
        shape: { kind: 'box', half: [0.9, 1.1, 1.5], offset: [0, 1, 1.4] },
        damage: 28,
        push: 15,
        lift: 2.5,
      }),
    ],
    cancel: { attack: 330, jump: 290, parry: 280, move: 440 },
    next: { heavy: 'h2', light: 'l3' },
    lunge: { from: 110, to: 280, dist: 5, magnet: 6 },
  },
  {
    id: 'llh',
    name: 'Vuelta de campana',
    weapon: 'badajo',
    startup: 150,
    active: 420,
    recovery: 260,
    hits: [
      light({ from: 150, to: 250, shape: arc(3.6, 180), damage: 12, guardDamage: 14, push: -5 }),
      light({ from: 290, to: 390, shape: arc(3.6, 180), damage: 12, guardDamage: 14, push: -5 }),
      heavy({ from: 440, to: 570, shape: arc(3.8, 180), damage: 26, push: 11, lift: 5 }),
    ],
    cancel: { attack: 620, jump: 560, parry: 570, move: 720 },
    next: { heavy: 'h3', light: 'l4' },
    lunge: { from: 80, to: 520, dist: 2.4, magnet: 3 },
    armor: true,
  },
  {
    id: 'lllh',
    name: 'Toque de ánimas',
    weapon: 'badajo',
    startup: 250,
    active: 100,
    recovery: 330,
    hits: [
      heavy({ shape: arc(4, 180, -0.5, 1.8), damage: 40, guardDamage: 60, push: -2, lift: 11.5, shock: 4 }),
    ],
    // Deja a todos en el aire: el salto cancela pronto para seguirlos.
    cancel: { attack: 460, jump: 350, parry: 350, move: 560, onHit: { jump: 270 } },
    next: {},
    lunge: { from: 40, to: 250, dist: 1.2, magnet: 3.5 },
    follow: 12.5,
    armor: true,
  },

  {
    id: 'launcher',
    name: 'Alzada',
    weapon: 'badajo',
    startup: 120,
    active: 100,
    recovery: 260,
    hits: [
      heavy({
        shape: { kind: 'box', half: [1.5, 1.6, 1.5], offset: [0, 1.4, 1.4] },
        damage: 20,
        push: 0.6,
        lift: 13,
        hitstop: 70,
      }),
    ],
    cancel: { attack: 300, jump: 220, parry: 220, move: 380, onHit: { jump: 140, attack: 260 } },
    next: {},
    lunge: { from: 0, to: 120, dist: 1, magnet: 3.4 },
    follow: 13,
  },
  {
    id: 'estela',
    name: 'Estela',
    weapon: 'badajo',
    startup: 70,
    active: 120,
    recovery: 220,
    hits: [light({ shape: arc(3.1, 110), damage: 20, push: 5, hitstop: 60 })],
    cancel: { attack: 210, jump: 190, parry: 0, move: 330 },
    next: { light: 'l2', heavy: 'lh' },
    lunge: { from: 0, to: 150, dist: 3.4, magnet: 5.2 },
  },
  {
    id: 'contra',
    name: 'Contracampana',
    weapon: 'badajo',
    startup: 110,
    active: 100,
    recovery: 300,
    hits: [
      {
        shape: arc(4.6, 110, -0.5, 3),
        damage: 120,
        guardDamage: 999,
        hitstop: 170,
        power: 'devastador',
        push: 17,
        lift: 6,
        shock: 5,
      },
    ],
    cancel: { attack: 300, jump: 220, parry: 210, move: 420 },
    next: { light: 'l2', heavy: 'h2' },
    lunge: { from: 0, to: 120, dist: 1.5, magnet: 4 },
    armor: true,
  },

  {
    id: 'a1',
    name: 'Volteo',
    weapon: 'badajo',
    aerial: true,
    startup: 80,
    active: 80,
    recovery: 210,
    hits: [light({ shape: arc(3, 100, -1.3, 2.6), damage: 13, push: 1, lift: 4 })],
    cancel: { attack: 180, jump: 160, parry: 0, move: 330 },
    next: { light: 'a2', heavy: 'plunge' },
    lunge: { from: 0, to: 110, dist: 0.8, magnet: 2.8 },
    stall: 330,
  },
  {
    id: 'a2',
    name: 'Contravolteo',
    weapon: 'badajo',
    aerial: true,
    startup: 80,
    active: 80,
    recovery: 210,
    hits: [light({ shape: arc(3, 100, -1.3, 2.6), damage: 13, push: 1, lift: 4 })],
    cancel: { attack: 180, jump: 160, parry: 0, move: 330 },
    next: { light: 'a3', heavy: 'plunge' },
    lunge: { from: 0, to: 110, dist: 0.8, magnet: 2.8 },
    stall: 330,
  },
  {
    id: 'a3',
    name: 'Molinete',
    weapon: 'badajo',
    aerial: true,
    startup: 90,
    active: 240,
    recovery: 200,
    hits: [
      light({ from: 90, to: 180, shape: arc(3, 120, -1.4, 2.8), damage: 10, push: 0.5, lift: 4 }),
      light({ from: 220, to: 330, shape: arc(3, 120, -1.4, 2.8), damage: 12, push: 0.5, lift: 5 }),
    ],
    cancel: { attack: 340, jump: 280, parry: 0, move: 460 },
    next: { light: 'a4', heavy: 'plunge' },
    lunge: { from: 0, to: 200, dist: 0.6, magnet: 3.5 },
    stall: 470,
  },
  {
    id: 'a4',
    name: 'Fin de la hora',
    weapon: 'badajo',
    aerial: true,
    startup: 150,
    active: 90,
    recovery: 260,
    hits: [
      heavy({ shape: arc(3.2, 110, -2, 2.6), damage: 32, push: 5, lift: -24, slam: true }),
    ],
    cancel: { attack: 330, jump: 250, parry: 240, move: 420 },
    next: { heavy: 'plunge' },
    lunge: { from: 0, to: 150, dist: 0.6, magnet: 3.5 },
    stall: 300,
  },
  {
    id: 'relift',
    name: 'Repunte',
    weapon: 'badajo',
    aerial: true,
    startup: 90,
    active: 100,
    recovery: 220,
    hits: [
      light({
        shape: { kind: 'box', half: [1.6, 2, 1.6], offset: [0, 1, 1.2] },
        damage: 16,
        push: 0.5,
        lift: 11,
        hitstop: 60,
      }),
    ],
    cancel: { attack: 210, jump: 190, parry: 0, move: 340 },
    next: { light: 'a1', heavy: 'plunge' },
    lunge: { from: 0, to: 90, dist: 0.4, magnet: 2.8 },
    selfLift: 10.5,
  },
  {
    id: 'plunge',
    name: 'Caída a plomo',
    weapon: 'badajo',
    aerial: true,
    startup: 110,
    active: 4000,
    recovery: 0,
    hits: [
      heavy({
        shape: { kind: 'sphere', radius: 1.7, offset: [0, 0, 0.8] },
        damage: 14,
        push: 1,
        lift: -34,
        slam: true,
        hitstop: 35,
      }),
    ],
    cancel: { attack: 9999, jump: 160, parry: 9999, move: 9999 },
    next: {},
    stall: 110,
    plunge: { speed: 40, onLand: 'plunge_land' },
    armor: true,
  },
  {
    id: 'plunge_land',
    name: 'Impacto',
    weapon: 'badajo',
    startup: 0,
    active: 70,
    recovery: 330,
    hits: [
      heavy({ shape: arc(4.2, 180, -0.8, 1.9), damage: 34, guardDamage: 55, push: 6, lift: 8, shock: 4.4 }),
    ],
    cancel: { attack: 230, jump: 130, parry: 100, move: 320 },
    next: { light: 'l3', heavy: 'h2' },
    armor: true,
  },
];

export const BADAJO: Readonly<Record<string, AttackDef>> = Object.fromEntries(
  list.map((a) => [a.id, a]),
);

export const attackById = (id: string): AttackDef => {
  const a = BADAJO[id];
  if (!a) throw new Error(`Ataque desconocido: ${id}`);
  return a;
};

/** Raíces de combo según contexto. */
export const ROOTS = {
  light: 'l1',
  heavy: 'h1',
  launcher: 'launcher',
  airLight: 'a1',
  airHeavy: 'plunge',
  airLauncher: 'relift',
  dodgeLight: 'estela',
  counter: 'contra',
} as const;
