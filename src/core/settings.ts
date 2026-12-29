import { DEFAULT_BINDINGS, mergeBindings, type Bindings } from '../input/bindings';
import type { Difficulty } from '../sim/combat/damage';

export type Quality = 'alta' | 'media' | 'baja';

export interface Settings {
  bindings: Bindings;
  mouse: number;
  pad: number;
  invertY: boolean;
  shake: number;
  rumble: number;
  flash: number;
  /** Volúmenes: general, efectos, música y ambiente. */
  volume: number;
  fx: number;
  music: number;
  ambient: number;
  fov: number;
  difficulty: Difficulty;
  quality: Quality;
  adaptive: boolean;
  hints: boolean;
}

const KEY = 'tanido.opciones.v1';

export const defaults = (): Settings => ({
  bindings: structuredClone(DEFAULT_BINDINGS),
  mouse: 1, pad: 1, invertY: false, shake: 1, rumble: 1, flash: 1, volume: 1, fx: 0.8, music: 0.6, ambient: 0.6, fov: 62,
  difficulty: 'normal', quality: 'alta', adaptive: true, hints: true,
});

/** El guardado puede faltar, estar vacío o venir de otra versión: siempre se rellena con lo normal. */
export function loadSettings(): Settings {
  const base = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    // El fondo iba con la música: quien la hubiera bajado no quiere oírlo de golpe.
    raw.ambient ??= raw.music;
    const out = { ...base, ...raw, bindings: mergeBindings(raw.bindings ?? {}) };
    for (const k of Object.keys(base) as (keyof Settings)[]) {
      if (typeof out[k] !== typeof base[k]) (out as Record<string, unknown>)[k] = base[k];
    }
    return out;
  } catch {
    return base;
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Almacenamiento bloqueado (modo privado, marco aislado): las opciones duran lo que la sesión.
  }
}
