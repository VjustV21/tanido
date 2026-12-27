import type { ActionName } from './actions';

export type Control = ActionName | 'up' | 'down' | 'left' | 'right';
/** `key`: KeyboardEvent.code o `Mouse0..4`. `pad`: índice de botón estándar, o -1. */
export interface Binding {
  key: string;
  pad: number;
}
export type Bindings = Record<Control, Binding>;

export const DEFAULT_BINDINGS: Bindings = {
  up: { key: 'KeyW', pad: -1 },
  down: { key: 'KeyS', pad: -1 },
  left: { key: 'KeyA', pad: -1 },
  right: { key: 'KeyD', pad: -1 },
  light: { key: 'Mouse0', pad: 2 },
  heavy: { key: 'Mouse2', pad: 3 },
  launcher: { key: 'KeyE', pad: 5 },
  jump: { key: 'Space', pad: 0 },
  dodge: { key: 'ShiftLeft', pad: 1 },
  parry: { key: 'KeyQ', pad: 4 },
  swap: { key: 'KeyR', pad: 7 },
  hook: { key: 'KeyC', pad: 6 },
  burst: { key: 'KeyV', pad: 10 },
  lock: { key: 'KeyF', pad: 11 },
  targetPrev: { key: 'KeyZ', pad: 14 },
  targetNext: { key: 'KeyX', pad: 15 },
};

export const CONTROL_NAMES: Record<Control, string> = {
  up: 'Avanzar', down: 'Retroceder', left: 'Izquierda', right: 'Derecha',
  light: 'Ataque ligero', heavy: 'Ataque pesado', launcher: 'Lanzador', jump: 'Saltar', dodge: 'Esquivar',
  parry: 'Parar', swap: 'Cambiar de arma', hook: 'Gancho', burst: 'Repique', lock: 'Fijar objetivo', targetPrev: 'Objetivo anterior', targetNext: 'Objetivo siguiente',
};

const KEY_NAMES: Record<string, string> = {
  Mouse0: 'Clic izq.', Mouse1: 'Clic central', Mouse2: 'Clic der.', Mouse3: 'Ratón 4', Mouse4: 'Ratón 5',
  Space: 'Espacio', ShiftLeft: 'Mayús', ShiftRight: 'Mayús der.', ControlLeft: 'Ctrl', ControlRight: 'Ctrl der.',
  AltLeft: 'Alt', AltRight: 'Alt Gr', Tab: 'Tab', Enter: 'Intro', Backspace: 'Retroceso', CapsLock: 'Bloq Mayús',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Semicolon: 'Ñ',
};
export const keyName = (code: string): string =>
  code === '' ? '—' : (KEY_NAMES[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num '));

/** Nombres por posición: sirven igual con cualquier marca de mando. */
const PAD_NAMES = ['A / ✕', 'B / ○', 'X / □', 'Y / △', 'LB / L1', 'RB / R1', 'LT / L2', 'RT / R2', 'Select', 'Start', 'L3', 'R3', 'Cruceta ↑', 'Cruceta ↓', 'Cruceta ←', 'Cruceta →'];
export const padName = (i: number): string => (i < 0 ? '—' : (PAD_NAMES[i] ?? `Botón ${i}`));

/** Asigna sin duplicar: si otra acción usaba esa entrada, se intercambian. */
export function rebind(b: Bindings, control: Control, device: 'key' | 'pad', value: string | number): void {
  const old = b[control][device];
  for (const c of Object.keys(b) as Control[]) {
    if (c !== control && b[c][device] === value) (b[c] as unknown as Record<string, string | number>)[device] = old;
  }
  (b[control] as unknown as Record<string, string | number>)[device] = value;
}
