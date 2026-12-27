import { ticks } from '../../core/time';
import type { DifficultyDef } from '../combat/damage';

/**
 * Reparte turnos de ataque: como mucho `maxAttackers` a la vez y nunca dos arranques pegados.
 * Quien no tiene turno rodea y presiona.
 */
export class AttackDirector {
  private readonly holders = new Set<number>();
  private gap = 0;

  constructor(public rules: DifficultyDef) {}

  get active(): number {
    return this.holders.size;
  }

  has(id: number): boolean {
    return this.holders.has(id);
  }

  request(id: number): boolean {
    if (this.holders.has(id)) return true;
    if (this.gap > 0 || this.holders.size >= this.rules.maxAttackers) return false;
    this.holders.add(id);
    this.gap = ticks(this.rules.attackGap);
    return true;
  }

  release(id: number): void {
    this.holders.delete(id);
  }

  tick(): void {
    if (this.gap > 0) this.gap--;
  }

  reset(): void {
    this.holders.clear();
    this.gap = 0;
  }
}
