/** Máquina de estados mínima, compartida por jugador y enemigos. */
export interface StateDef<C, S extends string> {
  enter?(ctx: C, from: S): void;
  /** `dt` va en ticks: 1 a velocidad normal, menos cuando el dueño está ralentizado. */
  update(ctx: C, dt: number): void;
  exit?(ctx: C, to: S): void;
}

export class StateMachine<C, S extends string> {
  /** Ticks transcurridos en el estado actual (puede ser fraccionario con ralentización). */
  t = 0;
  constructor(
    private readonly ctx: C,
    private readonly states: Record<S, StateDef<C, S>>,
    public current: S,
  ) {}

  /** Reentrar en el mismo estado es válido y reinicia el contador. */
  go(next: S): void {
    const from = this.current;
    this.states[from].exit?.(this.ctx, next);
    this.current = next;
    this.t = 0;
    this.states[next].enter?.(this.ctx, from);
  }

  update(dt: number): void {
    this.t += dt;
    this.states[this.current].update(this.ctx, dt);
  }
}
