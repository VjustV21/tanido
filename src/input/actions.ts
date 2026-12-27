/** Acciones que entiende la simulación, como máscara de bits. */
export const Act = {
  light: 1,
  heavy: 2,
  launcher: 4,
  jump: 8,
  dodge: 16,
  parry: 32,
  lock: 64,
  targetPrev: 128,
  targetNext: 256,
  swap: 512,
  hook: 1024,
  burst: 2048,
} as const;
export type ActionName = keyof typeof Act;

/** Todo lo que la simulación sabe del exterior en un tick. */
export interface InputFrame {
  /** Dirección deseada en el plano del mundo, módulo 0..1. */
  mx: number;
  mz: number;
  pressed: number;
  held: number;
  /** Rumbo de la cámara: decide el objetivo y qué enemigos están a la vista. */
  camYaw: number;
}

export const NO_INPUT: InputFrame = { mx: 0, mz: 0, pressed: 0, held: 0, camYaw: 0 };
