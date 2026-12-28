import type { AttackDef, HitShape, HitWindow, WaveDef } from './types';

/** Volumen de una bala; dónde da lo decide su vuelo. */
const SLUG: HitShape = { kind: 'sphere', radius: 0.7, offset: [0, 1.35, 1] };
const bullet = (damage: number, w: Partial<WaveDef> = {}, h: Partial<HitWindow> = {}): HitWindow => ({
  shape: SLUG, damage, guardDamage: damage * 0.4, hitstop: 50, power: 'ligero', push: 1.2, lift: 4.6,
  // Los ecos se pagan luego, al envainar: por eso una bala sola duele poco.
  wave: { speed: 72, range: 17, turn: 200, radius: 0.3, fan: [0], bullet: true, ...w }, ...h,
});
/** Rumbos del abanico y separación entre tiros. */
const FAN = [-20, 14, -7, 22, 0] as const;
const FAN_GAP = 75;

/**
 * Última: revólver. Cada bala deja un eco. El tiro sale en el mismo tick en que se pulsa (`startup: 0`) y
 * gasta una del tambor (`ammo`); la sexta pega el doble. Con el tambor vacío no hay ataque: se recarga sola.
 * Tierra y aire: L repetido · H perforante · H mantenido, abanico · Lanzador.
 */
const list: AttackDef[] = [
  ...(['r1', 'r2'] as const).map((id, i): AttackDef => ({
    id, name: i ? 'Otra' : 'Una', weapon: 'ultima', step: i + 1,
    startup: 0, active: 50, recovery: 250,
    hits: [bullet(10)],
    cancel: { attack: 115, jump: 60, parry: 0, move: 200 },
    next: { light: i ? 'r1' : 'r2', heavy: 'rh1' },
    walk: 4.5, ammo: 1, last: 'r6', sight: 16,
  })),
  {
    id: 'r6', name: 'La última', weapon: 'ultima', step: 0,
    startup: 0, active: 60, recovery: 330,
    hits: [bullet(10, { radius: 0.4 }, { power: 'pesado', hitstop: 110, push: 6, guardDamage: 12, lift: 6 })],
    cancel: { attack: 260, jump: 110, parry: 0, move: 300 },
    next: {},
    walk: 2.5, ammo: 1, sight: 16,
  },
  {
    // Sale recto y no se para en nadie. Seguir pulsando vacía el tambor.
    id: 'rh1', name: 'De parte a parte', weapon: 'ultima', step: 2,
    startup: 0, active: 60, recovery: 400,
    hits: [bullet(28, { speed: 84, range: 20, turn: 30, radius: 0.42, pierce: true }, { power: 'pesado', hitstop: 80, guardDamage: 26, push: 6, lift: 3 })],
    cancel: { attack: 330, jump: 200, parry: 0, move: 380 },
    next: { light: 'r1' },
    hold: { at: 190, into: 'rfan' },
    ammo: 1, sight: 17,
  },
  {
    id: 'rfan', name: 'Abanico', weapon: 'ultima', step: 0,
    startup: 40, active: FAN_GAP * FAN.length, recovery: 330,
    hits: FAN.map((off, i) => bullet(10, { fan: [off], turn: 320 }, { from: 40 + i * FAN_GAP, to: 90 + i * FAN_GAP, hitstop: 33 })),
    cancel: { attack: 640, jump: 420, parry: 0, move: 660 },
    next: {},
    ammo: 1, sight: 16,
  },
  {
    id: 'rlaunch', name: 'A quemarropa', weapon: 'ultima', step: 0,
    startup: 90, active: 80, recovery: 280,
    hits: [{ shape: { kind: 'box', half: [1.2, 1.7, 1.7], offset: [0, 1.5, 1.6] }, damage: 16, guardDamage: 18, hitstop: 70, power: 'pesado', push: 0.8, lift: 13 }],
    cancel: { attack: 270, jump: 190, parry: 0, move: 350, onHit: { jump: 120, attack: 230 } },
    next: { light: 'r1' },
    lunge: { from: 0, to: 90, dist: 0.8, magnet: 2.8 },
    follow: 13, ammo: 1,
  },
  {
    id: 'rcontra', name: 'Respuesta', weapon: 'ultima', step: 1,
    startup: 60, active: 60, recovery: 400,
    hits: [bullet(110, { speed: 90, range: 20, radius: 0.7, pierce: true }, { guardDamage: 999, hitstop: 160, power: 'devastador', push: 15, lift: 6 })],
    cancel: { attack: 340, jump: 220, parry: 200, move: 420 },
    next: { light: 'r1', heavy: 'rh1' },
    armor: true, sight: 18,
  },

  ...(['ra1', 'ra2'] as const).map((id, i): AttackDef => ({
    id, name: i ? 'Otra más' : 'Una arriba', weapon: 'ultima', step: i + 1, aerial: true,
    startup: 0, active: 50, recovery: 270,
    hits: [bullet(10)],
    cancel: { attack: 115, jump: 60, parry: 0, move: 260 },
    next: { light: i ? 'ra1' : 'ra2', heavy: 'rah' },
    stall: 290, ammo: 1, last: 'ra6', sight: 16,
  })),
  {
    id: 'ra6', name: 'La última, arriba', weapon: 'ultima', step: 0, aerial: true,
    startup: 0, active: 60, recovery: 330,
    hits: [bullet(10, { radius: 0.4 }, { power: 'pesado', hitstop: 110, push: 5, guardDamage: 12, lift: 6 })],
    cancel: { attack: 260, jump: 110, parry: 0, move: 320 },
    next: {},
    stall: 320, ammo: 1, sight: 16,
  },
  {
    id: 'rah', name: 'De parte a parte, arriba', weapon: 'ultima', step: 0, aerial: true,
    startup: 0, active: 60, recovery: 360,
    hits: [bullet(26, { speed: 84, range: 20, turn: 30, radius: 0.42, pierce: true }, { power: 'pesado', hitstop: 80, guardDamage: 24, push: 5, lift: 5 })],
    cancel: { attack: 300, jump: 160, parry: 0, move: 360 },
    next: { light: 'ra1' },
    stall: 330, ammo: 1, sight: 17,
  },
  {
    // Dispara hacia abajo: el retroceso la sube, y a quien esté cerca también.
    id: 'rrelift', name: 'Retroceso', weapon: 'ultima', step: 0, aerial: true,
    startup: 60, active: 80, recovery: 240,
    hits: [{ shape: { kind: 'box', half: [1.5, 2, 1.7], offset: [0, 0.9, 1.1] }, damage: 14, guardDamage: 12, hitstop: 60, power: 'ligero', push: 0.5, lift: 11 }],
    cancel: { attack: 200, jump: 180, parry: 0, move: 330 },
    next: { light: 'ra1', heavy: 'rah' },
    selfLift: 10.5, ammo: 1,
  },
];

export const ULTIMA: Readonly<Record<string, AttackDef>> = Object.fromEntries(list.map((a) => [a.id, a]));
