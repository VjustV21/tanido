import { clamp } from '../../core/math';
import { DT, ticks } from '../../core/time';
import type { Power } from './types';

/** Rango 0 = silencio; del 1 al 5, cada uno añade daño, efectos y una capa de música. */
export const RANKS = ['Silencio', 'Murmullo', 'Eco', 'Canto', 'Clamor', 'Gloria'] as const;
export const RANK_STEP = 100;
export const MAX_RANK = 5;
const TOP = RANK_STEP * MAX_RANK + 60;
/** Daño extra por rango. */
export const RANK_DAMAGE = 0.08;

const BASE: Record<Power, number> = { ligero: 10, pesado: 17, devastador: 42 };
/** Cuánto vale un movimiento según cuántas veces está ya entre los últimos ocho. */
const FRESH = [1, 0.5, 0.12] as const;
const MEMORY = 8;
const REPEAT_COST = 16;
const GRACE = ticks(2200);
/** Lo que se escapa por segundo en cada rango: arriba no basta con seguir pegando, hay que lucirse. */
const DRAIN = [0, 2, 6, 14, 26, 42] as const;

/**
 * Medidor de estilo. Premia variar: lo que cuenta no es golpear mucho, sino no repetirse.
 * Regla pura, sin dependencias de la simulación.
 */
export class Resonance {
  value = 0;
  /** Mejor rango desde el último `resetPeak`. */
  peak = 0;
  private recent: string[] = [];
  private idle = 0;
  private use = -1;
  private credit = 0;
  private fresh = 1;

  get rank(): number {
    return Math.min(MAX_RANK, Math.floor(this.value / RANK_STEP));
  }
  /** 0..1 dentro del rango actual. */
  get progress(): number {
    return this.rank >= MAX_RANK ? clamp((this.value - MAX_RANK * RANK_STEP) / (TOP - MAX_RANK * RANK_STEP), 0, 1) : (this.value % RANK_STEP) / RANK_STEP;
  }
  get damage(): number {
    return 1 + this.rank * RANK_DAMAGE;
  }

  /** Frescura de un movimiento si se usara ahora: 1 nuevo, 0 agotado. */
  freshness(id: string): number {
    return FRESH[this.recent.filter((r) => r === id).length] ?? 0;
  }

  /** Un ataque conecta. `use` identifica cada ejecución: golpear a cinco no son cinco estilos. */
  hit(id: string, use: number, power: Power): void {
    if (use !== this.use) {
      this.use = use;
      this.credit = 0;
      this.fresh = this.note(id);
      if (this.fresh === 0) this.add(-REPEAT_COST);
    }
    const share = this.credit === 0 ? 1 : this.credit < 5 ? 0.2 : 0;
    this.credit++;
    this.add(BASE[power] * this.fresh * share);
  }

  /** Acciones de mérito que no son golpes: parada, esquiva perfecta, cambio en combo, gancho. */
  feat(id: string, amount: number): void {
    this.add(amount * this.note(id));
  }

  /** Premio por un resultado, no por una acción: no ocupa sitio en la memoria. */
  bonus(amount: number): void {
    this.add(amount);
  }

  /** Recibir daño cuesta más de un rango. */
  hurt(): void {
    this.value = Math.max(0, this.value - 120);
  }

  /** `held`: durante el Repique no baja. */
  tick(held = false): void {
    if (held) return;
    this.idle++;
    const drain = DRAIN[this.rank]! + (this.idle > GRACE ? 16 + this.rank * 12 : 0);
    this.value = Math.max(0, this.value - drain * DT);
  }

  resetPeak(): void {
    this.peak = this.rank;
  }

  private note(id: string): number {
    const f = this.freshness(id);
    this.recent.push(id);
    if (this.recent.length > MEMORY) this.recent.shift();
    return f;
  }
  private add(n: number): void {
    // Repetirse no sostiene el medidor: solo lo fresco reinicia la cuenta atrás.
    if (n > 2) this.idle = 0;
    this.value = clamp(this.value + n, 0, TOP);
    this.peak = Math.max(this.peak, this.rank);
  }
}

export const REPIQUE_MS = 8000;
/** Carga mínima para abrirlo. Dura en proporción: ocho segundos solo con el medidor lleno. */
export const REPIQUE_MIN = 0.35;

/** Medidor de Repique, de 0 a 1. */
export class Repique {
  charge = 0;
  active = false;

  /** Por cuánto se multiplica lo que se gana: solo lo tocan las mejoras de «Sin Campana». */
  gift = 1;
  gain(n: number): void {
    if (!this.active) this.charge = Math.min(1, this.charge + n * this.gift);
  }
  get ready(): boolean {
    return !this.active && this.charge >= REPIQUE_MIN;
  }
  start(): boolean {
    if (!this.ready) return false;
    this.active = true;
    return true;
  }
  /** Devuelve `true` en el tick en que se agota. */
  tick(): boolean {
    if (!this.active) return false;
    this.charge = Math.max(0, this.charge - 1 / ticks(REPIQUE_MS));
    if (this.charge > 1e-9) return false;
    this.charge = 0;
    this.active = false;
    return true;
  }
  stop(): void {
    this.active = false;
  }
}
