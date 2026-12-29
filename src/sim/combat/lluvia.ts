import type { HitWindow } from './types';

const BODY = { kind: 'sphere', radius: 0, offset: [0, 0, 0] } as const;

/** Lluvia de Notas, la definitiva de Yugen. Metros y ms: todo lo que hay que tocar para ajustarla está aquí. */
export const LLUVIA = {
  /** Toca la frase entera: no se corta ni recibe daño. */
  solo: 1200,
  /** Con el medidor lleno; con menos, menos meteoritos en menos tiempo. */
  ms: 6000,
  count: 24,
  /** Hasta dónde caen, alrededor de donde esté Yugen en cada momento. */
  range: 14,
  /** De cada tres, los que buscan a alguien. `lead`, cuánto se adelantan a quien corre. */
  seek: 2,
  lead: 0.6,
  /** La marca del suelo, antes del golpe. */
  warn: 500,
  /** Desde dónde caen a cielo abierto y cuánto se tuercen: vienen del fondo, a la vista. Bajo techo, desde él y a plomo. */
  sky: 16,
  slant: 10,
  radius: 2.5,
  /** El más cercano se lleva el golpe entero; cada uno de los demás, menos: `1 / (1 + share * n)`. */
  share: 0.8,
  /** Lo que alcanza por encima del suelo: quien esté en el aire también lo nota. */
  height: 4,
  finale: { warn: 750, radius: 5, height: 6 },
} as const;

/** Empuja sin despegar a nadie. Sin parada: Yugen sigue a lo suyo. */
export const METEOR: HitWindow = { shape: BODY, damage: 17, guardDamage: 14, hitstop: 0, power: 'ligero', push: 3.5, lift: 3 };
export const LAST_METEOR: HitWindow = { shape: BODY, damage: 34, guardDamage: 40, hitstop: 90, power: 'pesado', push: 8, lift: 8, heft: 6 };
/** El acorde final según los sellos de cada uno. Más flojo que el de Meridiana: aquí suenan todos a la vez. */
export const LAST_CHORD: readonly HitWindow[] = [8, 18, 32].map((damage) => ({
  shape: BODY, damage, guardDamage: damage, hitstop: 90, power: 'pesado', push: 5, lift: 4,
}));
