import type { WeaponId } from './combat/types';

export type CharacterId = 'tanedora' | 'yugen' | 'mario';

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
const AGILE: Handling = { speed: 1, start: 1, stop: 1, turn: 1, load: 0 };

/**
 * Reglas de un personaje. Todos comparten cuerpo y defensa, y saltan igual de alto y de lejos: lo que
 * los distingue son sus armas y estos datos. Modelo, textos y colores están en `src/characters/`.
 */
export interface CharacterDef {
  id: CharacterId;
  name: string;
  weapons: readonly [WeaponId, WeaponId];
  /** Durante el Repique cada golpe se repite: ticks de retardo y parte del daño. */
  echo: { delay: number; share: number };
  handling: Readonly<Partial<Record<WeaponId, Handling>>>;
  dodge: DodgeDef;
  /** Tramo final del hitstop, en ms, que la esquiva puede cortar. Con `parry`, la parada también. */
  thaw: { ms: number; parry: boolean };
}

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  tanedora: {
    id: 'tanedora', name: 'La Tañedora', weapons: ['badajo', 'cuerdas'], echo: { delay: 7, share: 0.4 },
    handling: {}, dodge: { ms: 280, dist: 5.2, burst: 1.1 }, thaw: { ms: 60, parry: false },
  },
  yugen: {
    id: 'yugen', name: 'Yugen', weapons: ['meridiana', 'vigilia'], echo: { delay: 14, share: 0.4 },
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
    // El Trigo aún no existe: de momento solo tiene la Barra.
    id: 'mario', name: 'Mario', weapons: ['barra', 'barra'], echo: { delay: 9, share: 0.4 },
    // Arranca y frena con pereza; esquivar es otra cosa.
    handling: { barra: { speed: 1, start: 0.8, stop: 0.85, turn: 0.95, load: 0 } },
    dodge: { ms: 250, dist: 5.1, burst: 1.4 }, thaw: { ms: 60, parry: false },
  },
};
/** Los que se pueden elegir. A Mario le falta su segunda arma. */
export const CHARACTER_IDS: readonly CharacterId[] = (Object.keys(CHARACTERS) as CharacterId[]).filter((id) => id !== 'mario');
/** Con quien se empieza y a quien pertenecen las partidas de antes de que hubiera más. */
export const MAIN: CharacterId = 'tanedora';

export const handlingOf = (c: CharacterDef, w: WeaponId): Handling => c.handling[w] ?? AGILE;
export const ownerOf = (w: WeaponId): CharacterDef => Object.values(CHARACTERS).find((c) => c.weapons.includes(w))!;
export function otherWeapon(w: WeaponId): WeaponId {
  const [a, b] = ownerOf(w).weapons;
  return w === a ? b : a;
}
