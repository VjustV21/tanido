import { BADAJO, ROOTS } from './badajo';
import { CUERDAS } from './cuerdas';
import type { AttackDef, WeaponId } from './types';

type Roots = Record<keyof typeof ROOTS, string>;
export interface WeaponDef {
  id: WeaponId;
  name: string;
  /** Para qué sirve, en dos verbos, y qué es. Lo muestran la lista de golpes y la pantalla de Equipo. */
  style: string;
  about: string;
  attacks: Readonly<Record<string, AttackDef>>;
  roots: Roots;
  /** Cadena ligera de tierra, cadena aérea y remate pesado según cuántos ligeros van. */
  ground: readonly string[];
  air: readonly string[];
  finish: readonly string[];
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  badajo: {
    id: 'badajo', name: 'Badajo', style: 'rompe y derriba',
    about: 'Martillo hecho del badajo de la campana partida. Pega de cerca y revienta guardias.',
    attacks: BADAJO, roots: ROOTS,
    ground: ['l1', 'l2', 'l3', 'l4'], air: ['a1', 'a2', 'a3', 'a4'], finish: ['h1', 'lh', 'llh', 'lllh'],
  },
  cuerdas: {
    id: 'cuerdas', name: 'Cuerdas', style: 'juntan y elevan',
    about: 'Dos cuerdas de campana, una en cada cadera. Llegan lejos, atrapan y suben al grupo.',
    attacks: CUERDAS,
    roots: {
      light: 'c1', heavy: 'ch1', launcher: 'claunch', airLight: 'ca1', airHeavy: 'pesca', airLauncher: 'crelift',
      dodgeLight: 'cestela', counter: 'ccontra',
    },
    ground: ['c1', 'c2', 'c3', 'c4'], air: ['ca1', 'ca2', 'ca3', 'ca4'], finish: ['ch1', 'clh', 'cllh', 'ch3'],
  },
};
export const otherWeapon = (w: WeaponId): WeaponId => (w === 'badajo' ? 'cuerdas' : 'badajo');

export const ATTACKS: Readonly<Record<string, AttackDef>> = { ...BADAJO, ...CUERDAS };
export const attackById = (id: string): AttackDef => {
  const a = ATTACKS[id];
  if (!a) throw new Error(`Ataque desconocido: ${id}`);
  return a;
};
