import type { HitWindow } from './types';

const BODY = { kind: 'sphere', radius: 0, offset: [0, 0, 0] } as const;

/** Frenetismo, la definitiva de Ina. Metros y ms: todo lo que hay que tocar para ajustarla está aquí. */
export const FRENETISMO = {
  /** Baja la cabeza y aparece el Oni: no se corta ni recibe daño. */
  wake: 1000,
  /** Con el medidor lleno; con menos, en proporción. */
  ms: 10000,
  /** Cuánto más deprisa ataca Ina y por cuánto se multiplica lo que desgasta las guardias. */
  haste: 1.2,
  guard: 4,
  /** Brazos de arriba: repiten cada corte con este retardo y esta parte del daño. */
  blades: { delay: 150, share: 0.4 },
  /** Brazos de abajo: un tiro cada tanto al más cercano, por turnos. `side` y `up`, de dónde sale. */
  guns: { every: 400, range: 15, height: 7, damage: 9, side: 1, up: 2.05, speed: 62 },
  /** Ina envaina y los cuatro brazos atacan a la vez. Con el medidor a medias, el daño baja en proporción, hasta `least`. */
  finale: { ms: 900, strike: 520, radius: 8, height: 6, damage: 70, least: 0.4 },
  /** Recién salido, el botón no lo despide: una pulsación doble no lo gasta. */
  hold: 800,
} as const;

/** El mismo golpe de Ina, que además abre guardias. */
export const fierce = (h: HitWindow): HitWindow => ({ ...h, guardDamage: h.guardDamage * FRENETISMO.guard });

/** Lo que repite la katana del Oni. Sin parada: no frena a Ina. */
export const oniCut = (damage: number): HitWindow => ({
  shape: BODY, damage, guardDamage: damage * FRENETISMO.guard, hitstop: 0, power: 'ligero', push: 2, lift: 3,
});
export const ONI_BULLET: HitWindow = {
  shape: BODY, damage: FRENETISMO.guns.damage, guardDamage: FRENETISMO.guns.damage, hitstop: 0, power: 'ligero', push: 1, lift: 2,
  wave: { fan: [0], speed: FRENETISMO.guns.speed, turn: 900, range: FRENETISMO.guns.range + 3, radius: 0.32, bullet: true },
};
export const oniFinale = (k: number): HitWindow => {
  const damage = Math.round(FRENETISMO.finale.damage * Math.max(FRENETISMO.finale.least, k));
  return { shape: BODY, damage, guardDamage: 999, hitstop: 130, power: 'pesado', push: 8, lift: 9, heft: 6 };
};
