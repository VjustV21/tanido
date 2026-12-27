/** La simulación avanza a paso fijo. Todos los contadores internos son ticks de 1/60 s. */
export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;

/** Los datos se escriben en milisegundos; la lógica compara en ticks. */
export const ticks = (ms: number): number => Math.round((ms * TICK_RATE) / 1000);
