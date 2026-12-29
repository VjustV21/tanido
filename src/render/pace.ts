/** Un cuadro más largo que esto (ms) ya no llega a 60 por segundo. */
const LATE = 19;
/** Milisegundos seguidos yendo mal antes de bajar un escalón. */
const PATIENCE = 1500;
/** Lo que tiene que ir bien antes de probar a subirlo: la primera vez y como mucho. */
const RETRY = [20_000, 320_000] as const;
/** Si vuelve a ir mal antes de esto, subir fue un error. */
const TRIAL = 12_000;

/**
 * Ajuste automático de la calidad: baja un escalón si el equipo se queda corto de forma sostenida y lo
 * recupera si luego va sobrado. Cada intento fallido dobla la espera del siguiente, para no andar subiendo
 * y bajando a la vista.
 */
export class Pace {
  /** Escalones bajados. */
  level = 0;
  private slow = 0;
  private good = 0;
  private wait: number = RETRY[0];
  private trial = 0;

  /** `ms`: lo que tardó el cuadro; `most`: escalones que hay. Dice si `level` ha cambiado. */
  tick(ms: number, most: number): boolean {
    // Volver de otra pestaña es un solo cuadro larguísimo: cuenta como uno malo, no como un minuto.
    const t = Math.min(ms, 100);
    const late = ms > LATE;
    this.trial = Math.max(0, this.trial - t);
    this.slow = late ? this.slow + t : Math.max(0, this.slow - 2 * t);
    this.good = late ? Math.max(0, this.good - 10 * t) : this.good + t;
    if (this.slow > PATIENCE) {
      this.slow = this.good = 0;
      if (this.level >= most) return false;
      if (this.trial > 0) this.wait = Math.min(RETRY[1], this.wait * 2);
      this.trial = 0;
      this.level++;
      return true;
    }
    if (this.level === 0 || this.good < this.wait) return false;
    this.good = 0;
    this.trial = TRIAL;
    this.level--;
    return true;
  }
  reset(): void {
    this.level = this.slow = this.good = this.trial = 0;
    this.wait = RETRY[0];
  }
}
