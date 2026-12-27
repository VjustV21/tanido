/**
 * Los ataques son datos. Tiempos en ms, distancias en m, velocidades en m/s, ángulos en grados.
 * Ajustar el combate no debería exigir tocar lógica: si hace falta, falta un campo aquí.
 */
export type HitShape =
  /** Sector horizontal alrededor del atacante. halfAngle 180 = círculo completo. */
  | { kind: 'arc'; radius: number; halfAngle: number; y0: number; y1: number }
  /** Offset local: x = izquierda, y = arriba, z = delante. */
  | { kind: 'sphere'; radius: number; offset: readonly [number, number, number] }
  | {
      kind: 'box';
      half: readonly [number, number, number];
      offset: readonly [number, number, number];
    };

export type WeaponId = 'badajo' | 'cuerdas';
export type Power = 'ligero' | 'pesado' | 'devastador';

export interface HitWindow {
  /** Por defecto, toda la fase activa. */
  from?: number;
  to?: number;
  shape: HitShape;
  damage: number;
  /** Desgaste sobre la guardia de enemigos blindados. */
  guardDamage: number;
  hitstop: number;
  power: Power;
  /** Empuje horizontal; negativo atrae. */
  push: number;
  /** Arrastra a la víctima hasta esta distancia, a la altura de la Tañedora. Sustituye a `push` y `lift`. */
  pull?: number;
  /** Impulso vertical. Solo despega a quien pueda ser lanzado. */
  lift: number;
  /** Estrella contra el suelo a quien esté en el aire. */
  slam?: boolean;
  /** Onda visible y audible en el suelo, con este radio. */
  shock?: number;
}

export type CancelKind = 'attack' | 'jump' | 'dodge' | 'parry' | 'move';

export interface AttackDef {
  id: string;
  name: string;
  weapon: WeaponId;
  /** Cuántos golpes de cadena equivalen a este: al cambiar de arma, la otra sigue desde ahí. */
  step: number;
  startup: number;
  active: number;
  recovery: number;
  hits: readonly HitWindow[];
  /**
   * Momento desde el que cada acción puede cortar el ataque. La esquiva siempre puede (0).
   * `onHit` adelanta la ventana si el golpe ha conectado: premia acertar.
   */
  cancel: Record<Exclude<CancelKind, 'dodge'>, number> & {
    onHit?: Partial<Record<Exclude<CancelKind, 'dodge'>, number>>;
  };
  next: { light?: string; heavy?: string };
  /**
   * Avance: `dist` sin objetivo; hasta `magnet` si hay uno cerca. Por encima de ~35 m/s deja de
   * leerse como un paso y parece un teletransporte (lo vigila un test).
   */
  lunge?: { from: number; to: number; dist: number; magnet: number };
  aerial?: boolean;
  /** Suspende la caída durante estos ms. */
  stall?: number;
  /** Ignora el retroceso de golpes ligeros enemigos (recibe el daño igual). */
  armor?: boolean;
  /** Mantener el botón en `at` congela el ataque y acumula carga. */
  charge?: { at: number; max: number; damageMul: number; radiusMul: number };
  /** Mantener el botón lleva a la Tañedora al aire con el enemigo. */
  follow?: number;
  /** Impulso vertical propio al entrar en fase activa. */
  selfLift?: number;
  /** Cae a esta velocidad hasta tocar suelo y encadena `onLand`. */
  plunge?: { speed: number; onLand: string };
}

/** Alcance horizontal máximo de un ataque: hasta dónde se dibujan las cuerdas. */
export const reachOf = (d: AttackDef): number =>
  Math.max(...d.hits.map(({ shape: s }) => (s.kind === 'arc' ? s.radius : s.offset[2] + (s.kind === 'sphere' ? s.radius : s.half[2]))));

export const attackLength = (d: AttackDef): number => d.startup + d.active + d.recovery;
