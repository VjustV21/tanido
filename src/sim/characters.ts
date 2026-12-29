import type { WeaponId } from './combat/types';

export type CharacterId = 'tanedora' | 'yugen' | 'mario' | 'pano' | 'ina';

/** Cómo se corre con un arma en las manos. Factores sobre `MOVE`: 1 es la referencia, la Tañedora. */
export interface Handling {
  /** Velocidad de carrera y de esprint. */
  speed: number;
  /** Fuerza al arrancar, al frenar y al girar: menos es más pesado. */
  start: number;
  stop: number;
  turn: number;
  /** Cuánto pesa lo que lleva, de 0 a 1: caídas y pisadas. */
  load: number;
}
/** `burst`: cuánto se concentra el empuje al salir. Con 0 iría a velocidad constante. */
export interface DodgeDef {
  ms: number;
  dist: number;
  burst: number;
}
/** Talla y cápsula de un cuerpo. `size` multiplica todo lo demás, y también lo que se dibuja: esqueleto, ropa y armas. */
export interface Build {
  size: number;
  radius: number;
  height: number;
  /** Altura a la que mira la cámara. */
  eye: number;
}
/** El de los tres primeros. */
export const BUILD: Build = { size: 1, radius: 0.4, height: 1.75, eye: 1.35 };
/** Las medidas de verdad, ya con la talla. */
export const measured = ({ size, radius, height, eye }: Build = BUILD): Omit<Build, 'size'> => ({ radius: radius * size, height: height * size, eye: eye * size });

/** Ancho y macizo. Para cambiarlo de tamaño basta `size`: lo siguen el cuerpo, la Pala, la cápsula y la cámara. */
export const PANO_BUILD: Build = { size: 0.85, radius: 0.5, height: 2.06, eye: 1.56 };
const AGILE: Handling = { speed: 1, start: 1, stop: 1, turn: 1, load: 0 };

/**
 * Reglas de un personaje. Todos comparten cuerpo y defensa, y saltan igual de alto y de lejos: lo que
 * los distingue son sus armas y estos datos. Modelo, textos y colores están en `src/characters/`.
 */
export interface CharacterDef {
  id: CharacterId;
  name: string;
  weapons: readonly [WeaponId, WeaponId];
  /** Durante el Repique cada golpe se repite: ticks de retardo y parte del daño. Sin él, su Repique es el eructo (`burp.ts`). */
  echo: { delay: number; share: number } | null;
  /** Su Repique es el aura de Oso (`bear.ts`). */
  bear?: boolean;
  /** Y el suyo, Frenetismo (`oni.ts`). */
  oni?: boolean;
  /** Y el suyo, Lluvia de Notas (`rain.ts`). */
  rain?: boolean;
  /** Su gancho no trae a nadie: siempre va él. */
  hauls?: boolean;
  /** No recorre el camino: aparece. En la esquiva, `share` de la distancia en los primeros `ms`; el gancho, de un tirón. */
  blink?: { ms: number; share: number };
  /** Por cuánto se multiplica el daño que recibe. */
  frail?: number;
  handling: Readonly<Partial<Record<WeaponId, Handling>>>;
  dodge: DodgeDef;
  /** Sin él, el cuerpo de siempre. */
  build?: Build;
  /** Tramo final del hitstop, en ms, que la esquiva puede cortar. Con `parry`, la parada también. */
  thaw: { ms: number; parry: boolean };
}

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  tanedora: {
    id: 'tanedora', name: 'La Tañedora', weapons: ['badajo', 'cuerdas'], echo: { delay: 7, share: 0.4 },
    handling: {}, dodge: { ms: 280, dist: 5.2, burst: 1.1 }, thaw: { ms: 60, parry: false },
  },
  yugen: {
    id: 'yugen', name: 'Yugen', weapons: ['meridiana', 'vigilia'], echo: null, rain: true,
    handling: {
      meridiana: { speed: 0.85, start: 0.55, stop: 0.5, turn: 0.55, load: 1 },
      // Aún lleva la espada a la espalda.
      vigilia: { speed: 0.93, start: 0.85, stop: 0.85, turn: 0.85, load: 0.5 },
    },
    dodge: { ms: 340, dist: 4.4, burst: 1.7 },
    // Sus golpes detienen más: sin esto, pulsar esquiva o parada en pleno impacto llegaría tarde.
    thaw: { ms: 130, parry: true },
  },
  mario: {
    id: 'mario', name: 'Mario', weapons: ['barra', 'trigo'], echo: null,
    // Arranca y frena con pereza; esquivar es otra cosa.
    handling: { barra: { speed: 1, start: 0.8, stop: 0.85, turn: 0.95, load: 0 }, trigo: { speed: 1, start: 0.85, stop: 0.9, turn: 1, load: 0 } },
    dodge: { ms: 250, dist: 5.1, burst: 1.4 }, thaw: { ms: 60, parry: false },
  },
  pano: {
    id: 'pano', name: 'Pano', weapons: ['pala', 'manos'], echo: null, bear: true, hauls: true, build: PANO_BUILD,
    // Un 10 % más lento que Yugen con Meridiana, pero arranca, frena y gira casi al instante: pesa, no patina.
    handling: { pala: { speed: 0.765, start: 0.9, stop: 1, turn: 0.9, load: 1 }, manos: { speed: 0.765, start: 1, stop: 1, turn: 1, load: 0.85 } },
    // Carga de hombro: corta y con todo el empuje al salir.
    dodge: { ms: 380, dist: 3.9, burst: 1.5 }, thaw: { ms: 130, parry: true },
  },
  ina: {
    id: 'ina', name: 'Ina', weapons: ['penultima', 'ultima'], echo: null, oni: true, hauls: true,
    handling: {}, dodge: { ms: 280, dist: 5.2, burst: 1.1 }, blink: { ms: 67, share: 0.7 }, frail: 1.3, thaw: { ms: 60, parry: false },
  },
};
/** Los que se pueden elegir, en el orden del selector. */
export const CHARACTER_IDS: readonly CharacterId[] = Object.keys(CHARACTERS) as CharacterId[];
/** Con quien se empieza y a quien pertenecen las partidas de antes de que hubiera más. */
export const MAIN: CharacterId = 'tanedora';

export const handlingOf = (c: CharacterDef, w: WeaponId): Handling => c.handling[w] ?? AGILE;
export const ownerOf = (w: WeaponId): CharacterDef => Object.values(CHARACTERS).find((c) => c.weapons.includes(w))!;
export function otherWeapon(w: WeaponId): WeaponId {
  const [a, b] = ownerOf(w).weapons;
  return w === a ? b : a;
}
