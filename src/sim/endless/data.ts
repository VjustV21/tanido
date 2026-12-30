import type { CharacterId } from '../characters';
import type { HostileId, Squad, ChapterFoe } from '../enemies/defs';

/**
 * «Sin Campana», el modo sin fin. Todos sus valores están aquí y en `boons.ts`, `modifiers.ts` y `score.ts`:
 * ajustar el modo es cambiar números, no código. Tiempos en ms; distancias en metros.
 */
export const RUN = {
  /** Un jefe cada tantas oleadas, y otra arena cada tantas. */
  bossEvery: 5,
  arenaEvery: 10,
  /** Respiro al empezar, tras vencer una oleada y tras elegir mejora. */
  intro: 2200,
  rest: 1100,
  ready: 1300,
  /** La tanda siguiente entra cuando quedan estos o menos. */
  overlap: 3,
  /** Enemigos por tanda, como mucho. */
  batch: 12,
  /** Vida que devuelve vencer una oleada y vencer a un jefe. */
  mend: { wave: 14, boss: 40 },
  /** Mejoras entre las que se elige. */
  offers: 3,
} as const;

/** Lo que cuesta cada Mudo del presupuesto de la oleada, y desde cuál aparece. */
export const COST: Record<Exclude<HostileId, 'campanero' | 'madre' | ChapterFoe>, { cost: number; from: number }> = {
  pabilo: { cost: 1, from: 1 },
  goteron: { cost: 1.5, from: 2 },
  polilla: { cost: 1.3, from: 3 },
  celador: { cost: 2.2, from: 4 },
  sacristan: { cost: 6, from: 8 },
};
/** Presupuesto de la oleada `w`: lo que crece es la mezcla, no la vida. */
export const budget = (w: number): number => 9 + 2.3 * w + 0.035 * w * w;

/** Formaciones: quién viene con quién. `mix`, en proporción. Cada oleada lleva una; con más número, varias a la vez (`LAYERS`). */
export interface Formation {
  id: string;
  name: string;
  from: number;
  mix: Squad;
}
export const FORMATIONS: readonly Formation[] = [
  { id: 'corro', name: 'Corro de cera', from: 1, mix: { pabilo: 1 } },
  { id: 'gotera', name: 'Gotera', from: 2, mix: { pabilo: 3, goteron: 2 } },
  { id: 'farol', name: 'Al calor del farol', from: 3, mix: { polilla: 4, pabilo: 2 } },
  { id: 'porton', name: 'Portón cerrado', from: 4, mix: { celador: 2, pabilo: 3 } },
  { id: 'almena', name: 'Almena', from: 6, mix: { celador: 2, goteron: 3 } },
  { id: 'enjambre', name: 'Enjambre', from: 7, mix: { polilla: 6, goteron: 2 } },
  { id: 'oficio', name: 'Oficio de tinieblas', from: 8, mix: { sacristan: 1, pabilo: 5 } },
  { id: 'cortejo', name: 'Cortejo', from: 11, mix: { sacristan: 1, celador: 2, pabilo: 2 } },
  { id: 'tormenta', name: 'Tormenta seca', from: 12, mix: { polilla: 3, goteron: 3, celador: 1 } },
  { id: 'cabildo', name: 'Cabildo', from: 16, mix: { sacristan: 2, goteron: 2, polilla: 2 } },
];
/** Desde aquí llegan dos formaciones por oleada, y desde aquí tres. */
export const LAYERS = [1, 6, 13] as const;

/** Cuánto aprieta la oleada `w` sobre la dificultad elegida. */
export const PRESSURE = {
  /** Daño recibido: se multiplica por `1 + (w - 1) * hurt`. */
  hurt: 0.068,
  /** Pasada la oleada `from`, se le suma `(w - from)² * grow`: ninguna combinación de mejoras aguanta para siempre. */
  late: { from: 14, grow: 0.014 },
  /** Vida enemiga: poca, y con techo. */
  hp: 0.022,
  hpMax: 1.6,
  /** Un atacante más a la vez cada tantas oleadas, hasta `attackersMax`. */
  attackersEvery: 7,
  attackersMax: 6,
  /** La pausa entre ataques encoge hasta `patienceMin`. */
  patience: 0.02,
  patienceMin: 0.5,
  /** Hueco mínimo entre golpes de enemigos distintos, en ms: nunca baja de `landingMin`, para que siempre se pueda responder. */
  landingMin: 240,
  /** Los golpes curan cada vez menos: `1 / (1 + (w - 1) * heal)`. */
  heal: 0.1,
} as const;

/** Jefes del modo: por turnos. `hp`, parte de su vida; crece `grow` cada vez que toca jefe, hasta `max`. */
export const BOSS = {
  order: ['campanero', 'madre'] as const,
  hp: 0.5,
  grow: 0.1,
  max: 1,
  /** Parte del daño de su oleada que hacen el primero, el segundo... y a partir del último, todo. */
  hurt: [0.5, 0.55, 0.6, 0.7, 0.8, 0.9, 1],
  /** A partir del tercer jefe, escolta. */
  escort: [{}, {}, { pabilo: 3 }, { polilla: 3 }, { goteron: 3, pabilo: 2 }, { celador: 2, polilla: 3 }] as readonly Squad[],
} as const;

/** Contrarreloj: todos los jefes seguidos, con esta parte de su vida, y lo que cura entre uno y otro. */
export const TRIAL = { hp: 0.6, mend: 45 } as const;

export type ArenaId = 'brocal' | 'aljibe' | 'cereria' | 'corona';
/** Cada diez oleadas, la siguiente; tras la última, vuelta a empezar. */
export const ARENA_IDS: readonly ArenaId[] = ['brocal', 'aljibe', 'cereria', 'corona'];
export const arenaOf = (wave: number): ArenaId => ARENA_IDS[Math.floor((Math.max(1, wave) - 1) / RUN.arenaEvery) % ARENA_IDS.length]!;

/** Variante de la definitiva con la maestría al máximo. Solo existe en este modo. Tiempos en ms. */
export const ENCORE: Record<CharacterId, { name: string; text: string; wait: number; radius: number; damage: number }> = {
  tanedora: { name: 'Doble toque', text: 'El Repique también se cierra a campanadas: una onda aturde a los que estén cerca.', wait: 0, radius: 9, damage: 42 },
  yugen: { name: 'Fuga a dos voces', text: 'Cada nota que cae deja un sello más en todos los que toca.', wait: 0, radius: 3, damage: 0 },
  mario: { name: 'Repetir plato', text: 'Al poco de eructar, repite: otra nube desde donde esté, con media dosis.', wait: 1500, radius: 0, damage: 0 },
  pano: { name: 'Bajo tierra', text: 'Al irse, el oso hunde el suelo y entierra a los que tenga cerca.', wait: 0, radius: 7, damage: 38 },
  ina: { name: 'El corte de después', text: 'Tras el final, el mismo corte llega otra vez, más flojo.', wait: 520, radius: 9, damage: 70 },
};
