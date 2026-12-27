import type { WeaponId } from './combat/types';

export type CharacterId = 'tanedora' | 'yugen';

/**
 * Reglas de un personaje. Todos comparten cuerpo, movilidad y defensa: lo que los distingue son sus
 * armas y estos datos. Modelo, textos y colores están en `src/characters/`.
 */
export interface CharacterDef {
  id: CharacterId;
  name: string;
  weapons: readonly [WeaponId, WeaponId];
  /** Durante el Repique cada golpe se repite: ticks de retardo y parte del daño. */
  echo: { delay: number; share: number };
}

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  tanedora: { id: 'tanedora', name: 'La Tañedora', weapons: ['badajo', 'cuerdas'], echo: { delay: 7, share: 0.4 } },
  yugen: { id: 'yugen', name: 'Yugen', weapons: ['meridiana', 'vigilia'], echo: { delay: 14, share: 0.4 } },
};
export const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[];
/** Con quien se empieza y a quien pertenecen las partidas de antes de que hubiera más. */
export const MAIN: CharacterId = 'tanedora';

export const ownerOf = (w: WeaponId): CharacterDef => Object.values(CHARACTERS).find((c) => c.weapons.includes(w))!;
export function otherWeapon(w: WeaponId): WeaponId {
  const [a, b] = ownerOf(w).weapons;
  return w === a ? b : a;
}
