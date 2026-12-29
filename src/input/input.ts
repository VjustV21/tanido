import { clamp } from '../core/math';
import type { Settings } from '../core/settings';
import { Act, type ActionName, type InputFrame } from './actions';
import type { Control } from './bindings';

export type Device = 'teclado' | 'mando';
const ACTIONS = Object.keys(Act) as ActionName[];
const DEAD = 0.18;

export interface MenuInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  ok: boolean;
  back: boolean;
  start: boolean;
  /** LB, RB, Y y R3: solo los usa el selector. */
  prev: boolean;
  next: boolean;
  look: boolean;
  reset: boolean;
}
const noMenu = (): MenuInput => ({
  up: false, down: false, left: false, right: false, ok: false, back: false, start: false, prev: false, next: false, look: false, reset: false,
});

/** Zona muerta radial con reescalado: el stick arranca suave y llega a 1. */
function stick(x: number, y: number): [number, number] {
  const m = Math.hypot(x, y);
  if (m < DEAD) return [0, 0];
  const k = clamp((m - DEAD) / (0.95 - DEAD), 0, 1) / m;
  return [x * k, y * k];
}

/** Une teclado, ratón y mando en fotogramas de entrada para la simulación. */
export class InputManager {
  device: Device = 'teclado';
  private readonly down = new Set<string>();
  /** Flancos acumulados hasta que un tick los recoja: ninguna pulsación breve se pierde. */
  private pressed = 0;
  private padHeld = 0;
  private padPrev: boolean[] = [];
  private move: [number, number] = [0, 0];
  private lookX = 0;
  private lookY = 0;
  private padLook: [number, number] = [0, 0];
  /** Gatillos, de -1 (izquierdo, alejar) a 1 (derecho, acercar). */
  zoom = 0;
  /** Los botones frontales llevan formas (✕ ○ □ △) en vez de letras. */
  shapes = false;
  private flick = false;
  private menuPrev = noMenu();
  private menuRepeat = 0;
  /** Si hay captura pendiente, la próxima entrada va aquí en vez de al juego. */
  private capture: { device: 'key' | 'pad'; done: (v: string | number | null) => void } | null = null;
  /** El juego recibe pulsaciones solo mientras se juega. */
  enabled = false;
  locked = false;
  private lockFailed = false;
  /** Teclas pulsadas ahora, también con un menú delante. */
  private readonly keys = new Set<string>();
  /** Hacia dónde tiran ahora mismo la cruceta o el stick izquierdo: 1, abajo. */
  padDir: -1 | 0 | 1 = 0;
  onDevice: (d: Device) => void = () => {};
  /** Teclas que no pertenecen a la simulación (Escape, H, F1...). */
  onKey: (code: string, e: KeyboardEvent) => void = () => {};

  constructor(private readonly el: HTMLElement, private readonly settings: Settings) {
    addEventListener('keydown', (e) => {
      if (this.capture) {
        e.preventDefault();
        if (e.code === 'Escape') this.finishCapture(null);
        else if (this.capture.device === 'key' && !/^F\d+$/.test(e.code)) this.finishCapture(e.code);
        return;
      }
      if (e.repeat) {
        if (this.enabled) e.preventDefault();
        return;
      }
      this.keys.add(e.code);
      this.use('teclado');
      this.onKey(e.code, e);
      if (this.enabled) {
        if (!e.metaKey && !/^F\d+$/.test(e.code)) e.preventDefault();
        this.press(e.code);
      }
    });
    addEventListener('keyup', (e) => {
      this.down.delete(e.code);
      this.keys.delete(e.code);
    });
    addEventListener('blur', () => this.release());
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousedown', (e) => {
      if (this.capture) {
        if (this.capture.device === 'key') {
          e.preventDefault();
          e.stopPropagation();
          this.finishCapture(`Mouse${e.button}`);
        }
        return;
      }
      this.use('teclado');
      if (!this.enabled || (e.target !== el && !this.locked)) return;
      e.preventDefault();
      this.lock();
      this.press(`Mouse${e.button}`);
    }, true);
    addEventListener('mouseup', (e) => this.down.delete(`Mouse${e.button}`));
    addEventListener('mousemove', (e) => {
      if (!this.enabled || (!this.locked && !this.lockFailed)) return;
      // Algunos navegadores sueltan un salto enorme al capturar el puntero.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    });
    addEventListener('wheel', (e) => {
      if (this.enabled && Math.abs(e.deltaY) > 4) this.pressed |= e.deltaY > 0 ? Act.targetNext : Act.targetPrev;
    }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === el;
    });
    document.addEventListener('pointerlockerror', () => (this.lockFailed = true));
  }

  lock(): void {
    if (this.locked || this.lockFailed) return;
    if (!this.el.requestPointerLock) {
      this.lockFailed = true;
      return;
    }
    try {
      const r = this.el.requestPointerLock() as unknown as Promise<void> | undefined;
      r?.catch((err: DOMException) => {
        // Tras pulsar Escape el navegador rechaza unos instantes: eso no es un fallo permanente.
        if (err.name === 'SecurityError' || err.name === 'NotSupportedError') this.lockFailed = true;
      });
    } catch {
      this.lockFailed = true;
    }
  }
  unlock(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }
  release(): void {
    this.down.clear();
    this.keys.clear();
    this.pressed = this.padHeld = 0;
    this.lookX = this.lookY = 0;
  }

  startCapture(device: 'key' | 'pad', done: (v: string | number | null) => void): void {
    this.capture = { device, done };
  }
  get capturing(): boolean {
    return this.capture !== null;
  }
  private finishCapture(v: string | number | null): void {
    const c = this.capture;
    this.capture = null;
    c?.done(v);
  }

  private use(d: Device): void {
    if (d === this.device) return;
    this.device = d;
    this.onDevice(d);
  }

  private press(code: string): void {
    this.down.add(code);
    for (const a of ACTIONS) if (this.settings.bindings[a].key === code) this.pressed |= Act[a];
  }
  private isDown(c: Control): boolean {
    return this.down.has(this.settings.bindings[c].key);
  }

  /** Una vez por frame: lee el mando y devuelve lo que interese a los menús. */
  poll(dt: number): MenuInput {
    const menu = noMenu();
    this.zoom = 0;
    let pad: Gamepad | null = null;
    try {
      for (const g of navigator.getGamepads()) if (g?.connected && (!pad || g.mapping === 'standard')) pad = g;
    } catch {
      // Marco sin permiso de mando: se juega con teclado y ratón.
    }
    this.padHeld = 0;
    this.padDir = 0;
    let px = 0;
    let py = 0;
    this.padLook = [0, 0];
    if (pad) {
      const now = pad.buttons.map((b) => b.pressed || b.value > 0.45);
      const edge = (i: number): boolean => !!now[i] && !this.padPrev[i];
      const active = now.some((v, i) => v && !this.padPrev[i]) || Math.hypot(pad.axes[0] ?? 0, pad.axes[1] ?? 0) > 0.4 || Math.hypot(pad.axes[2] ?? 0, pad.axes[3] ?? 0) > 0.4;
      if (active) this.use('mando');
      if (this.capture?.device === 'pad') {
        const i = now.findIndex((_, k) => edge(k));
        if (i === 9) this.finishCapture(null);
        else if (i >= 0) this.finishCapture(i);
        this.padPrev = now;
        return menu;
      }
      [px, py] = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
      this.padLook = stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
      if (this.enabled) {
        for (const a of ACTIONS) {
          const i = this.settings.bindings[a].pad;
          if (now[i]) this.padHeld |= Act[a];
          if (edge(i)) this.pressed |= Act[a];
        }
      }
      menu.up = !!now[12] || py < -0.6;
      menu.down = !!now[13] || py > 0.6;
      this.padDir = menu.up ? -1 : menu.down ? 1 : 0;
      menu.left = !!now[14] || px < -0.6;
      menu.right = !!now[15] || px > 0.6;
      menu.ok = !!now[0];
      menu.back = !!now[1];
      menu.start = !!now[9];
      menu.prev = !!now[4];
      menu.next = !!now[5];
      menu.look = !!now[3];
      menu.reset = !!now[11];
      this.zoom = (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0);
      const shapes = /054c|sony|dualsense|dualshock|playstation/i.test(pad.id);
      if (shapes !== this.shapes) {
        this.shapes = shapes;
        this.onDevice(this.device);
      }
      this.padPrev = now;
    } else {
      this.padPrev = [];
    }

    const kx = (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0);
    const ky = (this.isDown('up') ? 1 : 0) - (this.isDown('down') ? 1 : 0);
    if (kx || ky) {
      const m = Math.hypot(kx, ky);
      this.move = [kx / m, ky / m];
    } else {
      this.move = [px, -py];
    }

    // Menús: flanco, con repetición lenta solo en direcciones.
    const prev = this.menuPrev;
    this.menuPrev = { ...menu };
    const dir = menu.up || menu.down || menu.left || menu.right;
    this.menuRepeat = dir ? this.menuRepeat + dt : 0;
    const rep = this.menuRepeat > 0.42;
    if (rep) this.menuRepeat = 0.32;
    for (const k of Object.keys(menu) as (keyof MenuInput)[]) {
      const isDir = k === 'up' || k === 'down' || k === 'left' || k === 'right';
      menu[k] = menu[k] && (!prev[k] || (isDir && rep));
    }
    return menu;
  }

  /** Lo mismo con las teclas de los menús. */
  get keyDir(): -1 | 0 | 1 {
    const up = this.keys.has('ArrowUp') || this.keys.has('KeyW');
    const down = this.keys.has('ArrowDown') || this.keys.has('KeyS');
    return up === down ? 0 : up ? -1 : 1;
  }

  /** Stick derecho tal cual, para los menús. */
  get stick(): readonly [number, number] {
    return this.padLook;
  }

  /** Giro de cámara de este frame, en radianes. Con objetivo fijado, el stick cambia de objetivo. */
  look(dt: number, lockedOn: boolean): [number, number] {
    const s = this.settings;
    const inv = s.invertY ? -1 : 1;
    let x = this.lookX * 0.0023 * s.mouse;
    let y = this.lookY * 0.0019 * s.mouse * inv;
    this.lookX = this.lookY = 0;
    const [px, py] = this.padLook;
    if (lockedOn) {
      if (Math.abs(px) > 0.72 && !this.flick) {
        this.flick = true;
        this.pressed |= px > 0 ? Act.targetNext : Act.targetPrev;
      } else if (Math.abs(px) < 0.35) {
        this.flick = false;
      }
    } else {
      // Respuesta cuadrática: precisión cerca del centro, giro rápido al fondo.
      x += px * Math.abs(px) * 3.9 * s.pad * dt;
    }
    y += py * Math.abs(py) * 2.4 * s.pad * dt * inv;
    return [x, y];
  }

  /** Fotograma para un tick. Consume los flancos: el siguiente tick del mismo frame no los repite. */
  frame(camYaw: number): InputFrame {
    const [r, f] = this.move;
    const s = Math.sin(camYaw);
    const c = Math.cos(camYaw);
    let held = this.padHeld;
    for (const a of ACTIONS) if (this.isDown(a)) held |= Act[a];
    const out: InputFrame = { mx: s * f - c * r, mz: c * f + s * r, pressed: this.pressed, held: held | this.pressed, camYaw };
    this.pressed = 0;
    return out;
  }
}
