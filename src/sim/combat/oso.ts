import type { HitWindow } from './types';

/** El aura de Oso, la definitiva de Pano. Metros y ms: todo lo que hay que tocar para ajustarla está aquí. */
export const OSO = {
  /** Rugido: no se corta ni recibe daño. */
  roar: 1000,
  /** Con el medidor lleno; con menos, en proporción. */
  ms: 10000,
  /** A quién arrastra el rugido, a qué velocidad y a qué distancia los deja. */
  pull: { radius: 9, height: 4, speed: 13, stop: 1.9 },
  /** Paso, parte del daño que recibe y cuánto más lejos llegan las zarpas. */
  speed: 0.5,
  hurt: 0.5,
  reach: 1.4,
  /** Cada golpe: a qué velocidad salen despedidos, cuánto suben y lo que duele el choque con otro. */
  push: 18,
  lift: 7,
  bowl: 26,
} as const;

/** Un golpe cualquiera, dado con las zarpas. */
export const clawed = (h: HitWindow): HitWindow => {
  const { pull: _p, bury: _b, stun: _s, slam: _l, ...rest } = h;
  return { ...rest, push: Math.max(h.push, OSO.push), lift: Math.max(h.lift, OSO.lift), heft: Math.max(h.heft ?? 0, OSO.lift), bowl: Math.max(h.bowl ?? 0, OSO.bowl), hurl: true };
};
