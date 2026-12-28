import { PANO_BUILD } from '../characters';
import { MERIDIANA } from './meridiana';
import type { AttackDef, HitShape, HitWindow } from './types';

/** Alcances a talla 1: si cambia el tamaño de Pano, sus golpes llegan hasta donde llegue él. */
const K = PANO_BUILD.size;
export const arc = (radius: number, halfAngle: number, y0 = -0.5, y1 = 2.5): HitShape => ({ kind: 'arc', radius: radius * K, halfAngle, y0, y1 });
export const ahead = (radius: number, z: number, y = 0.7): HitShape => ({ kind: 'sphere', radius: radius * K, offset: [0, y, z * K] });
export const front = (wide: number, long: number, y0 = 0, y1 = 2.1): HitShape => ({ kind: 'box', half: [wide * K, (y1 - y0) / 2, (long * K) / 2], offset: [0, (y0 + y1) / 2, (long * K) / 2] });

type Needs = Pick<HitWindow, 'shape' | 'damage'> & Partial<HitWindow>;
const STOP = { normal: 85, heavy: 145, finale: 185 } as const;
const light = (h: Needs): HitWindow => ({ hitstop: STOP.normal, power: 'ligero', guardDamage: h.damage * 0.8, push: 5, lift: 0, heft: 0, ...h });
const heavy = (h: Needs): HitWindow => ({ hitstop: STOP.heavy, power: 'pesado', guardDamage: h.damage * 1.5, push: 9, lift: 0, heft: 0, ...h });

/** Lo que tarda de más respecto a Meridiana. */
export const SLOWER = 1.1;
/** Lo que aguanta enterrado quien se lleva un remate. */
export const BURIED_MS = 3000;

type Own = Pick<AttackDef, 'id' | 'name' | 'step' | 'hits' | 'next'> & Partial<AttackDef>;
/** El golpe de Meridiana que le corresponde, con cada tiempo un 10 % más largo y lo propio encima. */
function after(id: string, own: Own): AttackDef {
  const { charge: _c, hold: _h, onHit, ...m } = { onHit: MERIDIANA[id]!.cancel.onHit, ...MERIDIANA[id]! };
  const t = (ms: number): number => (ms >= 9999 ? ms : Math.round(ms * SLOWER));
  const span = <S extends { from: number; to: number }>(s: S): S => ({ ...s, from: t(s.from), to: t(s.to) });
  return {
    // Macizo: lo que le dé un Pábilo mientras cava no lo descoloca.
    poise: 14, ...m, weapon: 'pala', startup: t(m.startup), active: m.plunge ? m.active : t(m.active), recovery: t(m.recovery),
    cancel: {
      attack: t(m.cancel.attack), jump: t(m.cancel.jump), parry: 0, move: t(m.cancel.move),
      ...(onHit && { onHit: Object.fromEntries(Object.entries(onHit).map(([k, v]) => [k, t(v)])) }),
    },
    ...(m.lunge && { lunge: span(m.lunge) }), ...(m.carry && { carry: span(m.carry) }), ...(m.stall && { stall: t(m.stall) }),
    ...own,
  };
}

/**
 * La Pala: pocos golpes y muy fuertes, de cerca. Es Meridiana con un 10 % más de espera y bastante menos alcance;
 * a cambio, cada golpe duele más y el que cierra la serie deja a los ligeros y medianos enterrados hasta la cintura.
 * Tierra: L L L L · H (pedrada) H · L·H y LL·H (zanja) · LLL·H (sepultura) · Lanzador. Aire: L L · H (clavada) · Lanzador.
 */
const list: AttackDef[] = [
  after('m1', { id: 'p1', name: 'Palazo', step: 1, hits: [light({ shape: arc(3.15, 80), damage: 32 })], next: { light: 'p2', heavy: 'plh' } }),
  after('m2', { id: 'p2', name: 'Revés', step: 2, hits: [light({ shape: arc(3.2, 105), damage: 32 })], next: { light: 'p3', heavy: 'plh' } }),
  after('m3', {
    id: 'p3', name: 'Estocada', step: 3, active: 100, recovery: 439,
    hits: [light({ shape: front(0.8, 3.4), damage: 46, push: 8 })], next: { light: 'p4', heavy: 'ph3' },
    lunge: { from: 60, to: 205, dist: 1.5, magnet: 3.6 },
  }),
  after('m4', {
    id: 'p4', name: 'Hasta la cintura', step: 0,
    hits: [heavy({ shape: ahead(2.2, 2), damage: 86, push: 2, shock: 2.9, hitstop: STOP.finale, bury: BURIED_MS })], next: {},
  }),
  after('mh1', {
    id: 'ph1', name: 'Pedrada', step: 2,
    hits: [heavy({
      shape: ahead(0.7, 1.2, 1.1), damage: 74, guardDamage: 89, push: 10, lift: 3, heft: 5, hitstop: 70,
      wave: { speed: 25, range: 15, turn: 70, radius: 0.62, fan: [0], rock: true },
    })],
    next: { heavy: 'ph3', light: 'p3' }, lunge: undefined, carry: undefined,
  }),
  after('mh2', {
    id: 'plh', name: 'Zanja', step: 3,
    hits: [heavy({ shape: arc(3.4, 180), damage: 73, guardDamage: 101, push: 10, lift: 3, heft: 5 })], next: { heavy: 'ph3', light: 'p4' },
  }),
  after('mh3', {
    id: 'ph3', name: 'Sepultura', step: 0,
    hits: [heavy({ shape: arc(3.9, 180, -0.5, 1.8), damage: 120, guardDamage: 162, push: 2, shock: 3.9, hitstop: STOP.finale, bury: BURIED_MS })], next: {},
  }),
  after('mlaunch', { id: 'plaunch', name: 'Palada', step: 0, hits: [heavy({ shape: front(1.3, 3, -0.3, 3.3), damage: 45, push: 0.6, lift: 13, hitstop: STOP.normal })], next: {} }),
  after('mdodge', { id: 'pdodge', name: 'De paso', step: 1, hits: [light({ shape: arc(2.8, 105), damage: 45, push: 7 })], next: { light: 'p2', heavy: 'plh' } }),
  after('mcontra', {
    id: 'pcontra', name: 'Refutación', step: 1,
    hits: [{ shape: arc(3.9, 120, -0.5, 3), damage: 188, guardDamage: 999, hitstop: STOP.finale, power: 'devastador', push: 18, lift: 4, heft: 7, shock: 3.8 }],
    next: { light: 'p2', heavy: 'plh' },
  }),
  after('ma1', { id: 'pa1', name: 'Palazo en vuelo', step: 1, hits: [light({ shape: arc(3.1, 100, -1.6, 2.8), damage: 35, push: 1, lift: 4.6 })], next: { light: 'pa2', heavy: 'pplunge' } }),
  after('ma3', { id: 'pa2', name: 'Tapa', step: 0, hits: [heavy({ shape: arc(3.2, 110, -2.4, 2.8), damage: 78, push: 5, lift: -24, slam: true, hitstop: STOP.finale })], next: { heavy: 'pplunge' } }),
  after('mrelift', { id: 'prelift', name: 'Contrapalada', step: 0, hits: [light({ shape: front(1.4, 3, -1.1, 3.1), damage: 38, push: 0.5, lift: 11 })], next: { light: 'pa1', heavy: 'pplunge' } }),
  after('mplunge', {
    id: 'pplunge', name: 'Clavada', step: 0, hits: [heavy({ shape: ahead(1.7, 0.6, 0), damage: 31, push: 1, lift: -34, slam: true, hitstop: 35 })], next: {},
    plunge: { speed: 40, onLand: 'pland' },
  }),
  after('mland', { id: 'pland', name: 'Estaca', step: 0, startup: 0, hits: [heavy({ shape: arc(3.3, 180, -0.8, 1.9), damage: 76, guardDamage: 108, push: 7, lift: 4, heft: 8, shock: 3.3 })], next: { light: 'p3', heavy: 'plh' } }),
];

export const PALA: Readonly<Record<string, AttackDef>> = Object.fromEntries(list.map((a) => [a.id, a]));
