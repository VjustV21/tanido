import { ticks } from '../../core/time';

/** Clase de enemigo ante el veneno. */
export type Rank = 'ligero' | 'élite' | 'jefe';

/** El eructo de Mario y su veneno. Metros y ms: todo lo que hay que tocar para ajustarlo está aquí. */
export const ERUCTO = {
  /** Lo que dura entero, sin poder cortarse ni recibir daño, y cuándo sale por la boca. */
  ms: 1200,
  out: 550,
  /** La nube: hasta dónde llega, a qué altura por encima o por debajo y cuánto tarda en llegar. */
  radius: 10,
  height: 7,
  spread: 400,
  /** Lo que tarda en aclararse después. Ya no contagia: solo se ve. */
  fade: 1500,
  push: 10,
  stun: 500,
  /** Con el medidor a medias el veneno dura en proporción, como el Repique de los demás. */
  poison: {
    ms: 8000,
    every: 500,
    /** Parte de la vida máxima que quita entero. */
    share: { ligero: 0.6, élite: 0.35, jefe: 0.08 } satisfies Record<Rank, number>,
    /** Paso de los envenenados. Los jefes no lo notan. */
    pace: 0.8,
    /** Lo que suma cada arañazo que se gasta, y el tope. */
    claw: 0.1,
    clawMax: 0.3,
  },
  /** Lo que corren los gatos con la nariz tapada. */
  flee: 1100,
} as const;

/** Hasta dónde ha llegado la nube a los `t` ticks de salir. */
export const cloudRadius = (t: number): number => ERUCTO.radius * Math.min(1, Math.max(0, t / ticks(ERUCTO.spread)));

/** Veneno que lleva alguien encima. */
export interface Poison {
  /** Ticks que le quedan, y los que tenía al empezar. */
  left: number;
  total: number;
  /** Daño de cada toque, con los arañazos ya contados. */
  each: number;
  bonus: number;
}

/** No se acumula: el nuevo empieza de cero y se queda con lo mejor de los dos. */
export function poisonFor(hp: number, rank: Rank, claws: number, charge: number, old: Poison | null): Poison {
  const { ms, every, share, claw, clawMax } = ERUCTO.poison;
  const all = ms / every;
  const bonus = Math.max(old?.bonus ?? 0, Math.min(clawMax, claw * claws));
  const left = Math.max(old?.left ?? 0, Math.max(1, Math.round(all * charge)) * ticks(every));
  return { left, total: left, each: (hp * share[rank] * (1 + bonus)) / all, bonus };
}
