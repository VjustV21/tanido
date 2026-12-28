import type { AttackDef, CatOrder, HitShape, HitWindow } from './types';

/** Volumen de un gato; dónde araña lo decide su salto. */
const CAT: HitShape = { kind: 'sphere', radius: 0.6, offset: [0, 0.8, 6] };
const arc = (radius: number, halfAngle: number, y0 = -0.6, y1 = 3.2): HitShape => ({ kind: 'arc', radius, halfAngle, y0, y1 });
/** `damage` es el de cada gato. */
const cats = (n: number, damage: number, o: Partial<CatOrder> = {}, h: Partial<HitWindow> = {}): HitWindow => ({
  shape: CAT, damage, guardDamage: damage * 0.5, hitstop: 50, power: 'ligero', push: 1.5, lift: 0, cats: { mode: 'salta', n, ...o }, ...h,
});

/**
 * El Trigo: una espiga larga que vuelve locos a los gatos. No pega: señala, y van ellos. Cada llamada araña
 * y deja una marca, hasta tres; la Barra las cobra. Solo hace menos daño que con la Barra detrás.
 * Tierra: L L L L · H (H) · H mantenido (agarre) · L·H · LL·H · Lanzador. Aire: L L L · H · Lanzador.
 */
const list: AttackDef[] = [
  {
    id: 't1', name: 'Michi, ve', weapon: 'trigo', step: 1,
    startup: 80, active: 60, recovery: 230,
    hits: [cats(1, 16)],
    cancel: { attack: 185, jump: 150, parry: 0, move: 280 },
    next: { light: 't2', heavy: 'tlh' },
    walk: 3.4,
  },
  {
    id: 't2', name: 'Y tú también', weapon: 'trigo', step: 2,
    startup: 75, active: 60, recovery: 230,
    hits: [cats(1, 16)],
    cancel: { attack: 180, jump: 150, parry: 0, move: 280 },
    next: { light: 't3', heavy: 'tllh' },
    walk: 3.4,
  },
  {
    id: 't3', name: 'De dos en dos', weapon: 'trigo', step: 3,
    startup: 85, active: 60, recovery: 240,
    hits: [cats(2, 10)],
    cancel: { attack: 200, jump: 160, parry: 0, move: 310 },
    next: { light: 't4', heavy: 'th2' },
    walk: 3.4,
  },
  {
    id: 't4', name: 'Pelea de gatos', weapon: 'trigo', step: 0,
    startup: 140, active: 70, recovery: 300,
    hits: [cats(3, 13, {}, { hitstop: 110, power: 'pesado', guardDamage: 12, push: 5, lift: 5.5 })],
    cancel: { attack: 340, jump: 240, parry: 0, move: 430 },
    next: {},
  },

  {
    id: 'th1', name: 'Estampida', weapon: 'trigo', step: 2,
    startup: 200, active: 80, recovery: 280,
    hits: [cats(5, 13, { mode: 'estampida', range: 13 }, { power: 'pesado', hitstop: 60, guardDamage: 12, push: 6 })],
    cancel: { attack: 340, jump: 280, parry: 0, move: 440 },
    next: { heavy: 'th2', light: 't3' },
    hold: { at: 190, into: 'tagarra' },
  },
  {
    id: 'th2', name: 'A cenar', weapon: 'trigo', step: 3,
    startup: 200, active: 80, recovery: 290,
    // Vuelven corriendo hacia el plato, y se traen a quien pillan.
    hits: [cats(5, 14, { mode: 'estampida', back: 9 }, { power: 'pesado', hitstop: 60, guardDamage: 14, push: 8, lift: 3 })],
    cancel: { attack: 380, jump: 300, parry: 0, move: 480 },
    next: { light: 't4' },
  },
  {
    id: 'tagarra', name: 'No lo sueltes', weapon: 'trigo', step: 2,
    startup: 90, active: 80, recovery: 260,
    hits: [cats(4, 12, { mode: 'agarra' }, { guardDamage: 8, push: 0 })],
    cancel: { attack: 260, jump: 220, parry: 0, move: 340 },
    next: { heavy: 'th2', light: 't3' },
    walk: 2,
  },
  {
    id: 'tlh', name: 'Cada uno al suyo', weapon: 'trigo', step: 2,
    startup: 120, active: 60, recovery: 260,
    hits: [cats(4, 20, { spread: true }, { power: 'pesado', hitstop: 70, guardDamage: 14, push: 4 })],
    cancel: { attack: 270, jump: 220, parry: 0, move: 380 },
    next: { heavy: 'th2', light: 't3' },
    walk: 2.5,
  },
  {
    id: 'tllh', name: 'Llueven gatos', weapon: 'trigo', step: 3,
    startup: 150, active: 60, recovery: 280,
    hits: [cats(5, 19, { mode: 'llueve', spread: true }, { power: 'pesado', hitstop: 70, guardDamage: 14, push: 3, lift: 6 })],
    cancel: { attack: 330, jump: 260, parry: 0, move: 440 },
    next: { heavy: 'th2', light: 't4' },
  },

  {
    id: 'tlaunch', name: 'Todos a una', weapon: 'trigo', step: 0,
    startup: 120, active: 80, recovery: 260,
    hits: [cats(4, 7, { mode: 'aupa' }, { power: 'pesado', hitstop: 50, guardDamage: 14, push: 0.4, lift: 13 })],
    cancel: { attack: 300, jump: 230, parry: 0, move: 390, onHit: { jump: 190, attack: 260 } },
    next: {},
    follow: 13,
  },
  {
    id: 'tdodge', name: 'Me voy, os quedáis', weapon: 'trigo', step: 1,
    startup: 70, active: 60, recovery: 220,
    hits: [cats(2, 13, {}, { push: 4 })],
    cancel: { attack: 190, jump: 160, parry: 0, move: 300 },
    next: { light: 't2', heavy: 'tlh' },
    walk: 4,
  },
  {
    id: 'tcontra', name: 'Panza arriba', weapon: 'trigo', step: 1,
    startup: 100, active: 90, recovery: 320,
    // El corro golpea entero de una vez; los gatos que saltan son los que se ven.
    hits: [
      { shape: arc(4.8, 180), damage: 84, guardDamage: 999, hitstop: 170, power: 'devastador', push: 12, lift: 7, shock: 4.8 },
      cats(6, 0, { mode: 'corro' }),
    ],
    cancel: { attack: 300, jump: 220, parry: 0, move: 430 },
    next: { light: 't2', heavy: 'tlh' },
    armor: true,
  },

  {
    id: 'ta1', name: 'Cae uno', weapon: 'trigo', aerial: true, step: 1,
    startup: 70, active: 60, recovery: 210,
    hits: [cats(1, 14, { mode: 'llueve' }, { push: 0.6, lift: 4.2 })],
    cancel: { attack: 180, jump: 150, parry: 0, move: 320 },
    next: { light: 'ta2', heavy: 'tllueve' },
    stall: 330,
  },
  {
    id: 'ta2', name: 'Caen dos', weapon: 'trigo', aerial: true, step: 2,
    startup: 70, active: 60, recovery: 220,
    hits: [cats(2, 9, { mode: 'llueve' }, { push: 0.6, lift: 4.2 })],
    cancel: { attack: 190, jump: 160, parry: 0, move: 330 },
    next: { light: 'ta3', heavy: 'tllueve' },
    stall: 340,
  },
  {
    id: 'ta3', name: 'Siempre de pie', weapon: 'trigo', aerial: true, step: 0,
    startup: 120, active: 60, recovery: 260,
    hits: [cats(3, 13, { mode: 'llueve' }, { power: 'pesado', hitstop: 90, guardDamage: 12, push: 2, lift: -22, slam: true })],
    cancel: { attack: 320, jump: 230, parry: 0, move: 420 },
    next: { heavy: 'tllueve' },
    stall: 320,
  },
  {
    id: 'trelift', name: 'Cama elástica', weapon: 'trigo', aerial: true, step: 0,
    startup: 90, active: 70, recovery: 220,
    hits: [cats(3, 7, { mode: 'aupa' }, { power: 'pesado', hitstop: 50, push: 0.4, lift: 11 })],
    cancel: { attack: 230, jump: 190, parry: 0, move: 340 },
    next: { light: 'ta1', heavy: 'tllueve' },
    selfLift: 10.5,
  },
  {
    id: 'tllueve', name: 'Diluvio', weapon: 'trigo', aerial: true, step: 0,
    startup: 150, active: 70, recovery: 280,
    hits: [cats(6, 16, { mode: 'llueve', spread: true }, { power: 'pesado', hitstop: 80, guardDamage: 16, push: 3, lift: -20, slam: true })],
    cancel: { attack: 420, jump: 260, parry: 0, move: 480 },
    next: {},
    stall: 380,
  },
];

export const TRIGO: Readonly<Record<string, AttackDef>> = Object.fromEntries(list.map((a) => [a.id, a]));
