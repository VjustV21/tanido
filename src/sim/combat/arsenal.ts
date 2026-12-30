import { BADAJO, ROOTS } from './badajo';
import { BARRA } from './barra';
import { CUERDAS } from './cuerdas';
import { MERIDIANA } from './meridiana';
import { MANOS } from './manos';
import { PALA } from './pala';
import { PENULTIMA } from './penultima';
import { PREMIOS } from './premios';
import type { AttackDef, WeaponId } from './types';
import { TRIGO } from './trigo';
import { ULTIMA } from './ultima';
import { VIGILIA } from './vigilia';

type Roots = Record<keyof typeof ROOTS, string>;
export interface WeaponDef {
  id: WeaponId;
  name: string;
  /** Para qué sirve, en dos verbos, y qué es. Lo muestran la lista de golpes y el selector. */
  style: string;
  about: string;
  attacks: Readonly<Record<string, AttackDef>>;
  roots: Roots;
  /** Cadena ligera de tierra, cadena aérea y remate pesado según cuántos ligeros van. */
  ground: readonly string[];
  air: readonly string[];
  finish: readonly string[];
  /** Ligero cuando ya tienes a alguien encima, a menos de `range` metros. */
  close?: { id: string; range: number };
  /** Ligero que enlaza al llegar desde la otra arma en mitad de un combo. Sin él, sigue la cadena. */
  relay?: { ground: string; air: string };
  /** Marcas en el enemigo: sellos que esta arma deja o detona, o arañazos que deja (`araña`) o cobra.
   * `eco`: hasta seis, y no los detona un golpe sino la vaina al cerrarse. */
  seals?: 'deja' | 'detona' | 'araña' | 'cobra' | 'eco';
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
  meridiana: {
    id: 'meridiana', name: 'Meridiana', style: 'aplasta y detona',
    about: 'Espadón forjado con la aguja de un reloj monumental. Un péndulo de jade oscila dentro de la hoja.',
    attacks: MERIDIANA,
    roots: {
      light: 'm1', heavy: 'mh1', launcher: 'mlaunch', airLight: 'ma1', airHeavy: 'mplunge', airLauncher: 'mrelift',
      dodgeLight: 'mdodge', counter: 'mcontra',
    },
    ground: ['m1', 'm2', 'm3', 'm4'], air: ['ma1', 'ma2', 'ma3', 'ma3'], finish: ['mh1', 'mlh', 'mllh', 'mh3'],
    relay: { ground: 'mrel', air: 'marel' }, seals: 'detona',
  },
  vigilia: {
    id: 'vigilia', name: 'Vigilia', style: 'sella y contiene',
    about: 'Saxofón de bronce viejo y llaves de porcelana. Cada nota que acierta deja un sello, hasta tres.',
    attacks: VIGILIA,
    roots: {
      light: 'v1', heavy: 'vh1', launcher: 'vlaunch', airLight: 'va1', airHeavy: 'vpica', airLauncher: 'vrelift',
      dodgeLight: 'vdodge', counter: 'vcontra',
    },
    ground: ['v1', 'v2', 'v3', 'v4'], air: ['va1', 'va2', 'va3', 'va3'], finish: ['vh1', 'vlh', 'vllh', 'vh2'],
    close: { id: 'vsoplo', range: 1.9 }, relay: { ground: 'vrel', air: 'varel' }, seals: 'deja',
  },
  barra: {
    id: 'barra', name: 'Diavlo', style: 'atiza y despeja',
    about: 'Un tubo de metal. Recto, abollado y con óxido. Quien se lleva el batazo sale volando contra los demás.',
    attacks: BARRA,
    roots: {
      light: 'b1', heavy: 'bh1', launcher: 'blaunch', airLight: 'ba1', airHeavy: 'bplunge', airLauncher: 'brelift',
      dodgeLight: 'bdodge', counter: 'bcontra',
    },
    ground: ['b1', 'b2', 'b3', 'b4'], air: ['ba1', 'ba2', 'ba3', 'ba4'], finish: ['bh1', 'blh', 'bllh', 'bh3'], seals: 'cobra',
  },
  trigo: {
    id: 'trigo', name: 'Habladurías', style: 'señala y araña',
    about: 'Una espiga larga y flexible. Al agitarla acuden gatos, nunca más de seis, y van a por lo que señala.',
    attacks: TRIGO,
    roots: {
      light: 't1', heavy: 'th1', launcher: 'tlaunch', airLight: 'ta1', airHeavy: 'tllueve', airLauncher: 'trelift',
      dodgeLight: 'tdodge', counter: 'tcontra',
    },
    ground: ['t1', 't2', 't3', 't4'], air: ['ta1', 'ta2', 'ta3', 'ta3'], finish: ['th1', 'tlh', 'tllh', 'th2'], seals: 'araña',
  },
  pala: {
    id: 'pala', name: 'La Pala', style: 'aplasta y entierra',
    about: 'Hierro y madera, y un jirón de toga atado al palo. Cada golpe cuenta, y el último deja al rival plantado hasta la cintura.',
    attacks: PALA,
    roots: {
      light: 'p1', heavy: 'ph1', launcher: 'plaunch', airLight: 'pa1', airHeavy: 'pplunge', airLauncher: 'prelift',
      dodgeLight: 'pdodge', counter: 'pcontra',
    },
    ground: ['p1', 'p2', 'p3', 'p4'], air: ['pa1', 'pa2', 'pa2', 'pa2'], finish: ['ph1', 'plh', 'plh', 'ph3'],
  },
  manos: {
    id: 'manos', name: 'Las manos', style: 'agarran y lanzan',
    about: 'Descubiertas, como los argumentos. Rápidas y de cerca: lo que agarran acaba encima de otro.',
    attacks: MANOS,
    roots: {
      light: 'n1', heavy: 'nh1', launcher: 'nlaunch', airLight: 'na1', airHeavy: 'nplunge', airLauncher: 'nrelift',
      dodgeLight: 'ndodge', counter: 'ncontra',
    },
    ground: ['n1', 'n2', 'n3', 'n4'], air: ['na1', 'na2', 'na3', 'na3'], finish: ['nh1', 'nh1', 'nh1', 'nh1'],
  },
  penultima: {
    id: 'penultima', name: 'Penúltima', style: 'corta y envaina',
    about: 'Katana de vaina blanca con ondas grabadas. Al cerrarla estallan en cortes todos los ecos que haya dejado Última.',
    attacks: PENULTIMA,
    roots: {
      light: 'k1', heavy: 'kh1', launcher: 'klaunch', airLight: 'ka1', airHeavy: 'kplunge', airLauncher: 'krelift',
      dodgeLight: 'kdodge', counter: 'kcontra',
    },
    ground: ['k1', 'k2', 'k3', 'k3'], air: ['ka1', 'ka2', 'ka3', 'ka3'], finish: ['kh1', 'klh', 'klh', 'klh'],
  },
  ultima: {
    id: 'ultima', name: 'Última', style: 'marca y sostiene',
    about: 'Revólver de cañón largo y tambor en forma de campanilla. Seis balas: cada una deja un eco y la sexta pega el doble.',
    attacks: ULTIMA,
    roots: {
      light: 'r1', heavy: 'rh1', launcher: 'rlaunch', airLight: 'ra1', airHeavy: 'rah', airLauncher: 'rrelift',
      dodgeLight: 'r1', counter: 'rcontra',
    },
    ground: ['r1', 'r2', 'r1', 'r6'], air: ['ra1', 'ra2', 'ra1', 'ra6'], finish: ['rh1', 'rh1', 'rh1', 'rh1'], seals: 'eco',
  },
};

export const ATTACKS: Readonly<Record<string, AttackDef>> = Object.assign({}, ...Object.values(WEAPONS).map((w) => w.attacks));
export const attackById = (id: string): AttackDef => {
  const a = ATTACKS[id] ?? PREMIOS[id];
  if (!a) throw new Error(`Ataque desconocido: ${id}`);
  return a;
};

/** Remates: lo que cierra una cadena (la ligera, la aérea y las pesadas que siguen a algún ligero) y todo lo devastador. */
const FINISHERS = new Set(
  Object.values(WEAPONS).flatMap((w) => [
    w.ground.at(-1)!, w.air.at(-1)!, ...w.finish.slice(1).filter((id) => !w.attacks[id]!.ammo), ...Object.values(w.attacks).filter((a) => a.hits.some((h) => h.power === 'devastador')).map((a) => a.id),
  ]),
);
export const isFinisher = (attack: string | undefined): boolean => attack !== undefined && FINISHERS.has(attack);
