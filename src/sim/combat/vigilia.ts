import type { AttackDef, HitShape, HitWindow, WaveDef } from './types';

const arc = (radius: number, halfAngle: number, y0 = -0.6, y1 = 3.2): HitShape => ({ kind: 'arc', radius, halfAngle, y0, y1 });
/** Volumen que ocupa una onda; dónde golpea lo decide su vuelo. */
const NOTE: HitShape = { kind: 'sphere', radius: 0.7, offset: [0, 1.15, 1] };
type Needs = Pick<HitWindow, 'shape' | 'damage'> & Partial<HitWindow>;
const light = (h: Needs): HitWindow => ({ hitstop: 50, power: 'ligero', guardDamage: h.damage * 0.5, push: 1.5, lift: 0, ...h });
const heavy = (h: Needs): HitWindow => ({ hitstop: 110, power: 'pesado', guardDamage: h.damage * 0.8, push: 6, lift: 0, ...h });
const wave = (damage: number, w: Partial<WaveDef> = {}, h: Partial<HitWindow> = {}): HitWindow =>
  light({ shape: NOTE, damage, wave: { speed: 26, range: 12, turn: 150, radius: 0.75, fan: [0], ...w }, ...h });

/**
 * Vigilia: saxofón. Contiene y prepara desde media distancia; sus notas dejan sellos que Meridiana
 * detona. Sola hace menos daño que un arma de cuerpo a cuerpo: a cambio, elige cuándo entrar.
 * Tierra: L L L L · H (H) · H mantenido (rayo) · L·H · LL·H · Lanzador · L pegado al rival (Soplo). Aire: L L L · H · Lanzador.
 */
const list: AttackDef[] = [
  {
    id: 'v1', name: 'Primera voz', weapon: 'vigilia', step: 1,
    startup: 90, active: 60, recovery: 230,
    hits: [wave(9)],
    cancel: { attack: 190, jump: 160, parry: 0, move: 300 },
    next: { light: 'v2', heavy: 'vlh' },
    walk: 3,
  },
  {
    id: 'v2', name: 'Segunda voz', weapon: 'vigilia', step: 2,
    startup: 80, active: 60, recovery: 230,
    hits: [wave(9)],
    cancel: { attack: 180, jump: 150, parry: 0, move: 290 },
    next: { light: 'v3', heavy: 'vllh' },
    walk: 3,
  },
  {
    id: 'v3', name: 'Tercera voz', weapon: 'vigilia', step: 3,
    startup: 80, active: 60, recovery: 240,
    hits: [wave(10)],
    cancel: { attack: 190, jump: 160, parry: 0, move: 310 },
    next: { light: 'v4', heavy: 'vh2' },
    walk: 3,
  },
  {
    id: 'v4', name: 'Voz grave', weapon: 'vigilia', step: 0,
    startup: 170, active: 110, recovery: 300,
    hits: [heavy({ shape: arc(6.4, 48), damage: 26, push: 9, lift: 3, grow: true })],
    cancel: { attack: 370, jump: 290, parry: 0, move: 470 },
    next: {},
  },
  {
    // Con alguien encima: sopla de golpe. Aparta y deja un respiro.
    id: 'vsoplo', name: 'Soplo', weapon: 'vigilia', step: 1,
    startup: 70, active: 80, recovery: 240,
    hits: [light({ shape: arc(2.8, 75), damage: 10, push: 13, stun: 850, hitstop: 60 })],
    cancel: { attack: 210, jump: 170, parry: 0, move: 330 },
    next: { light: 'v2', heavy: 'vlh' },
  },

  {
    id: 'vh1', name: 'Pedal', weapon: 'vigilia', step: 2,
    startup: 210, active: 130, recovery: 300,
    hits: [heavy({ shape: arc(5.2, 180, -0.6, 2.6), damage: 28, guardDamage: 34, push: 9, grow: true, shock: 4.4 })],
    cancel: { attack: 380, jump: 340, parry: 0, move: 490 },
    next: { heavy: 'vh2', light: 'v3' },
    hold: { at: 195, into: 'vlarga' },
  },
  {
    id: 'vh2', name: 'Pedal abierto', weapon: 'vigilia', step: 0,
    startup: 270, active: 160, recovery: 360,
    hits: [heavy({ shape: arc(6.6, 180, -0.6, 2.8), damage: 44, guardDamage: 50, push: 12, lift: 7, grow: true, shock: 5.6 })],
    cancel: { attack: 520, jump: 430, parry: 0, move: 640 },
    next: {},
    hold: { at: 250, into: 'vlarga' },
  },
  {
    id: 'vlarga', name: 'Nota larga', weapon: 'vigilia', step: 0,
    startup: 90, active: 130, recovery: 260,
    hits: [light({ shape: { kind: 'box', half: [0.6, 1.3, 5.5], offset: [0, 1.2, 5.5] }, damage: 7, guardDamage: 5, push: 1.2, hitstop: 20 })],
    cancel: { attack: 330, jump: 0, parry: 0, move: 440 },
    next: {},
    sustain: { max: 2600, turn: 110 },
    walk: 2.2,
  },
  {
    id: 'vlh', name: 'Glosa', weapon: 'vigilia', step: 2,
    startup: 150, active: 80, recovery: 280,
    hits: [wave(24, { speed: 32, range: 14, radius: 1.05, turn: 60, pierce: true }, { hitstop: 80, power: 'pesado', guardDamage: 20, push: 7 })],
    cancel: { attack: 300, jump: 260, parry: 0, move: 420 },
    next: { heavy: 'vh2', light: 'v3' },
    walk: 2,
  },
  {
    id: 'vllh', name: 'Trémolo', weapon: 'vigilia', step: 3,
    startup: 120, active: 380, recovery: 270,
    hits: [
      wave(8, { fan: [-24, 0, 24] }, { from: 120, to: 180 }),
      wave(8, { fan: [-12, 12] }, { from: 250, to: 310 }),
      wave(12, { fan: [-30, -10, 10, 30], radius: 0.85 }, { from: 400, to: 460, power: 'pesado', hitstop: 70, push: 5 }),
    ],
    cancel: { attack: 540, jump: 480, parry: 0, move: 640 },
    next: { heavy: 'vh2', light: 'v4' },
    walk: 1.6,
  },

  {
    id: 'vlaunch', name: 'Escala', weapon: 'vigilia', step: 0,
    startup: 140, active: 130, recovery: 260,
    hits: [heavy({ shape: { kind: 'box', half: [1.7, 2, 2.4], offset: [0, 1.6, 2.4] }, damage: 16, push: -2, lift: 13, hitstop: 70 })],
    cancel: { attack: 330, jump: 260, parry: 0, move: 410, onHit: { jump: 170, attack: 290 } },
    next: {},
    lunge: { from: 0, to: 140, dist: 0.6, magnet: 2.6 },
    follow: 13,
  },
  {
    id: 'vdodge', name: 'Fuga', weapon: 'vigilia', step: 1,
    startup: 80, active: 60, recovery: 230,
    hits: [wave(9, { fan: [-16, 0, 16], turn: 190 }, { hitstop: 60 })],
    cancel: { attack: 200, jump: 170, parry: 0, move: 320 },
    next: { light: 'v2', heavy: 'vlh' },
    walk: 3,
  },
  {
    id: 'vcontra', name: 'Contravoz', weapon: 'vigilia', step: 1,
    startup: 120, active: 120, recovery: 310,
    hits: [{ shape: arc(6.6, 180, -0.6, 4), damage: 85, guardDamage: 999, hitstop: 170, power: 'devastador', push: 8, lift: 9, shock: 6 }],
    cancel: { attack: 330, jump: 250, parry: 0, move: 450 },
    next: { light: 'v2', heavy: 'vh2' },
    armor: true,
  },
  {
    // Relevo desde Meridiana: se aparta de un paso y contesta con cinco voces.
    id: 'vrel', name: 'Respuesta', weapon: 'vigilia', step: 2,
    startup: 130, active: 80, recovery: 250,
    hits: [wave(12, { fan: [-34, -17, 0, 17, 34], speed: 28, radius: 0.85, turn: 190 }, { hitstop: 70, power: 'pesado', guardDamage: 12, push: 3 })],
    cancel: { attack: 260, jump: 230, parry: 0, move: 390 },
    next: { light: 'v3', heavy: 'vh2' },
    walk: 3,
  },

  {
    id: 'va1', name: 'Llovizna', weapon: 'vigilia', aerial: true, step: 1,
    startup: 90, active: 100, recovery: 210,
    hits: [light({ shape: arc(5, 70, -7, 3.2), damage: 9, push: -0.5, lift: 4.2 })],
    cancel: { attack: 200, jump: 170, parry: 0, move: 340 },
    next: { light: 'va2', heavy: 'vpica' },
    lunge: { from: 0, to: 110, dist: 0.3, magnet: 1.6 },
    stall: 350,
  },
  {
    id: 'va2', name: 'Aguacero', weapon: 'vigilia', aerial: true, step: 2,
    startup: 80, active: 260, recovery: 210,
    hits: [
      light({ from: 80, to: 170, shape: arc(5, 80, -7, 3.2), damage: 7, push: -0.5, lift: 4 }),
      light({ from: 220, to: 330, shape: arc(5, 80, -7, 3.2), damage: 8, push: -0.5, lift: 4.6 }),
    ],
    cancel: { attack: 340, jump: 270, parry: 0, move: 460 },
    next: { light: 'va3', heavy: 'vpica' },
    stall: 480,
  },
  {
    id: 'va3', name: 'Granizo', weapon: 'vigilia', aerial: true, step: 0,
    startup: 150, active: 110, recovery: 260,
    hits: [heavy({ shape: arc(5.4, 110, -8, 3.2), damage: 26, push: 2, lift: -24, slam: true })],
    cancel: { attack: 350, jump: 260, parry: 0, move: 440 },
    next: { heavy: 'vpica' },
    stall: 330,
  },
  {
    id: 'vrelift', name: 'Arpegio', weapon: 'vigilia', aerial: true, step: 0,
    startup: 100, active: 110, recovery: 220,
    hits: [light({ shape: arc(4.4, 180, -2.4, 3), damage: 13, push: -1, lift: 11, hitstop: 60 })],
    cancel: { attack: 230, jump: 210, parry: 0, move: 350 },
    next: { light: 'va1', heavy: 'vpica' },
    selfLift: 10.5,
  },
  {
    id: 'vpica', name: 'Octava baja', weapon: 'vigilia', aerial: true, step: 1,
    startup: 150, active: 120, recovery: 260,
    hits: [heavy({ shape: arc(4.6, 180, -9, 2.4), damage: 28, push: 4, lift: -26, slam: true, shock: 4 })],
    cancel: { attack: 330, jump: 250, parry: 0, move: 440 },
    next: { light: 'va2' },
    stall: 440,
  },
  {
    id: 'varel', name: 'Respuesta en vuelo', weapon: 'vigilia', aerial: true, step: 2,
    startup: 110, active: 120, recovery: 220,
    hits: [light({ shape: arc(5.4, 180, -5, 3.4), damage: 14, push: -1, lift: 6, hitstop: 70 })],
    cancel: { attack: 240, jump: 210, parry: 0, move: 370 },
    next: { light: 'va3', heavy: 'vpica' },
    stall: 430,
  },
];

export const VIGILIA: Readonly<Record<string, AttackDef>> = Object.fromEntries(list.map((a) => [a.id, a]));
