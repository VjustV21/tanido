import type { HitWindow } from './types';

/** Todo lo propio de Ina que no es un ataque: tambor, ecos, vaina y paso. Metros y ms. Aquí se ajusta. */
export const TAMBOR = {
  size: 6,
  /** Se recarga sola al vaciarse o si pasa este rato sin disparar. Una esquiva la corta, y sigue por donde iba. */
  reload: 700,
  idle: 1500,
  /** Por cuánto se multiplica la última bala. */
  last: 2,
  /** Sin disparar durante este rato, deja de apuntar. */
  aim: 600,
} as const;

export const VAINA = {
  /** Calma tras un golpe antes de envainar sola, y lo que tarda el gesto. El chasquido es el final. */
  idle: 520,
  slide: 230,
} as const;

/** Lo que estallan los ecos de uno al envainar, según cuántos lleve. */
export const ECO = {
  max: 6,
  /** Cada eco vale más cuantos más haya. */
  each: 14,
  more: 1.5,
  guard: 1.2,
  /** Desde cuántos levanta a los ligeros y para el tiempo un instante. */
  full: 6,
  /** A quien no lleva ecos y está pegado a uno que estalla: metros y parte del daño, una sola vez. */
  near: 3.2,
  splash: 0.6,
} as const;
export const echoCut = (n: number): HitWindow => {
  const damage = Math.round(n * (ECO.each + ECO.more * (n - 1)));
  const full = n >= ECO.full;
  return {
    shape: { kind: 'sphere', radius: 0, offset: [0, 0, 0] }, damage, guardDamage: damage * ECO.guard,
    hitstop: 40 + n * 12, power: n >= 3 ? 'pesado' : 'ligero', push: 2 + n * 0.6, lift: full ? 9 : 3,
  };
};
