import type { Vec3 } from '../../core/math';
import type { HitWindow } from './types';

export type Difficulty = 'historia' | 'normal' | 'frenesi';

export interface DifficultyDef {
  name: string;
  hint: string;
  /** Multiplica el daño que recibe la Tañedora. */
  enemyDamage: number;
  maxAttackers: number;
  /** Separación mínima entre arranques de ataque enemigos, en ms. */
  attackGap: number;
  /** Separación mínima entre golpes que llegan de enemigos distintos, en ms. */
  landingGap: number;
  /** Multiplica la pausa entre ataques de cada enemigo. */
  patience: number;
}

export const DIFFICULTY: Record<Difficulty, DifficultyDef> = {
  historia: { name: 'Historia', hint: 'Dos atacantes, golpes suaves.', enemyDamage: 0.4, maxAttackers: 2, attackGap: 900, landingGap: 700, patience: 1.6 },
  normal: { name: 'Normal', hint: 'Tres atacantes a la vez.', enemyDamage: 1, maxAttackers: 3, attackGap: 140, landingGap: 360, patience: 1 },
  frenesi: { name: 'Frenesí', hint: 'Tres atacantes, sin respiro.', enemyDamage: 2.2, maxAttackers: 3, attackGap: 50, landingGap: 220, patience: 0.45 },
};

/** Con la guardia en pie solo pasa una parte del daño. */
export const GUARD_LEAK = 0.3;
/** Un enemigo aturdido o con la guardia rota recibe más. */
export const BROKEN_BONUS = 1.3;

/** Por masa: a quién levanta un golpe con peso, a quién hace retroceder y a quién solo tambalea. */
export type Weight = 'ligero' | 'mediano' | 'pesado';
export const weightOf = (mass = 1): Weight => (mass < 1.5 ? 'ligero' : mass < 3 ? 'mediano' : 'pesado');

export interface Defense {
  /** Guardia restante; 0 = sin guardia o rota. */
  guard: number;
  /** `true` si tuvo guardia y ahora está rota, o si fue parado. */
  broken: boolean;
  airborne: boolean;
  /** Los enemigos anclados (campanas, metrónomo) no se mueven. */
  anchored: boolean;
  weight?: Weight;
  /** Acaba de tambalearse: hasta que pase un rato encaja los golpes sin moverse. */
  steady?: boolean;
}

export type Reaction = 'nada' | 'guardia' | 'rotura' | 'retroceso' | 'lanzado' | 'estrellado' | 'arrastrado' | 'tambaleo';

export interface HitResult {
  damage: number;
  guardAfter: number;
  reaction: Reaction;
}

export interface HitModifiers {
  /** 0..1 de carga y multiplicador a carga completa. */
  charge?: number;
  chargeMul?: number;
  /** Resonancia, Repique y demás multiplicadores de daño. */
  mul?: number;
  /** Qué lo ha causado, para el estilo: ataque del jugador, eco, proyectil devuelto... */
  /** Se dio con el tiempo parado y suena ahora. */
  held?: boolean;
  source?: 'ataque' | 'eco' | 'devuelto' | 'gancho' | 'repique' | 'sello' | 'choque';
  /** Ataque del que viene, si ya no es el que está en curso: una onda llega más tarde. */
  by?: { id: string; serial: number };
  /** Punto al que arrastra un golpe con `pull`. */
  pullTo?: Vec3;
}

/** Resolución pura de un golpe de la Tañedora: daño, guardia y reacción. */
export function resolveHit(hit: HitWindow, def: Defense, mod: HitModifiers = {}): HitResult {
  const charge = 1 + ((mod.chargeMul ?? 1) - 1) * (mod.charge ?? 0);
  const raw = hit.damage * charge * (mod.mul ?? 1);

  if (def.guard > 0) {
    const guardAfter = Math.max(0, def.guard - hit.guardDamage * charge);
    if (guardAfter > 0) {
      const shaken = hit.heft !== undefined && hit.power !== 'ligero' && def.weight === 'pesado' && !def.steady && !def.anchored;
      return { damage: Math.max(1, Math.round(raw * GUARD_LEAK)), guardAfter, reaction: shaken ? 'tambaleo' : 'guardia' };
    }
    return { damage: Math.round(raw), guardAfter: 0, reaction: 'rotura' };
  }

  const damage = Math.max(1, Math.round(raw * (def.broken ? BROKEN_BONUS : 1)));
  let reaction: Reaction = 'retroceso';
  if (def.anchored) reaction = 'nada';
  else if (hit.pull !== undefined) reaction = 'arrastrado';
  else if (hit.slam && def.airborne) reaction = 'estrellado';
  else if (hit.heft && !def.airborne && (def.weight ?? 'ligero') === 'ligero') reaction = 'lanzado';
  else if (hit.lift > 0 && (def.airborne || hit.lift >= LAUNCH_THRESHOLD)) reaction = 'lanzado';
  return { damage, guardAfter: 0, reaction };
}

/** Por debajo de este impulso, un enemigo en el suelo se tambalea pero no despega. */
export const LAUNCH_THRESHOLD = 5;

/** Vida que recupera un golpe: poca por impacto, y con techo al golpear grupos. */
export function healFor(power: HitWindow['power'], targetsAlreadyHit: number): number {
  const base = power === 'ligero' ? 0.9 : power === 'pesado' ? 1.8 : 10;
  return base / (1 + targetsAlreadyHit * 0.6);
}
