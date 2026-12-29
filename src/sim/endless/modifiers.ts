import type { BoonId } from './boons';

/** Trabas de «Sin Campana»: se combinan como se quiera antes de entrar, y cada una sube lo que valen los puntos. */
export interface ModifierDef {
  name: string;
  text: string;
  /** Parte de más que valen los puntos. Se suman entre ellas. */
  worth: number;
  /** Mejoras que con ella no servirían de nada: no salen. */
  voids?: readonly BoonId[];
}
export type ModifierId = 'prisa' | 'ayuno' | 'traca' | 'vidrio' | 'aforo' | 'cera' | 'remate' | 'oido' | 'tibio' | 'baraja';

export const MODIFIERS: Record<ModifierId, ModifierDef> = {
  prisa: { name: 'Con prisa', text: 'Los Mudos andan más rápido y esperan menos entre golpes. El aviso no cambia.', worth: 0.25 },
  ayuno: { name: 'En ayunas', text: 'Nada cura: ni los golpes, ni las oleadas, ni las mejoras.', worth: 0.4, voids: ['sed', 'abono'] },
  traca: { name: 'Traca', text: 'Cada Mudo revienta poco después de caer. El suelo marca hasta dónde.', worth: 0.25 },
  vidrio: { name: 'De vidrio', text: 'Pegas más fuerte, y te duele bastante más.', worth: 0.3 },
  aforo: { name: 'Aforo completo', text: 'Vienen muchos más, y los jefes no vienen solos.', worth: 0.3 },
  cera: { name: 'Cera vieja', text: 'Más vida y más guardia para todos.', worth: 0.2 },
  remate: { name: 'Sin remate', text: 'La definitiva no se carga.', worth: 0.25, voids: ['obertura'] },
  oido: { name: 'Oído corto', text: 'Parar y esquivar a tiempo pide más puntería.', worth: 0.25 },
  tibio: { name: 'Suelo tibio', text: 'Al caer dejan un charco de cera que agarra los pies.', worth: 0.15 },
  baraja: { name: 'Baraja corta', text: 'Una mejora cada dos oleadas.', worth: 0.35 },
};
export const MODIFIER_IDS = Object.keys(MODIFIERS) as ModifierId[];
export const isModifier = (x: unknown): x is ModifierId => typeof x === 'string' && Object.hasOwn(MODIFIERS, x);

/** Lo que cambia cada una. Tiempos en ms, distancias en metros. */
export const TRABA = {
  prisa: { pace: 1.25, patience: 0.7 },
  traca: { delay: 850, radius: 2.7, height: 2.4, damage: 11, push: 8 },
  vidrio: { deals: 1.3, hurts: 1.5 },
  aforo: { crowd: 1.45, escort: { pabilo: 3 } },
  cera: { hp: 1.35, guard: 1.4 },
  /** Parte que queda de la parada y de la esquiva perfecta. */
  oido: { window: 0.67 },
  tibio: { radius: 1.9, life: 6000 },
  baraja: { every: 2 },
} as const;

/** Por cuánto multiplican los puntos, todas juntas. */
export const worthOf = (mods: readonly ModifierId[]): number => 1 + mods.reduce((n, id) => n + MODIFIERS[id].worth, 0);
