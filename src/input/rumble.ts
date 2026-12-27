import type { Settings } from '../core/settings';
import type { SimEvent } from '../sim/events';

/** Motor grave, motor agudo (0..1) y duración en ms. */
type Buzz = readonly [strong: number, weak: number, ms: number];

/** Qué se siente en la mano. El grave es peso; el agudo, filo. `null` = nada. */
export function buzzFor(e: SimEvent): Buzz | null {
  switch (e.type) {
    case 'hit':
      if (e.reaction === 'guardia') return [0.1, 0.7, 70];
      return e.power === 'ligero' ? [0.12, 0.42, 55] : e.power === 'pesado' ? [0.75, 0.45, 130] : [1, 1, 240];
    case 'shock':
      return [Math.min(0.8, 0.25 + e.radius * 0.1), 0.1, 110];
    case 'guardBreak':
      return [0.9, 0.9, 200];
    case 'parry':
      return [0.55, 1, 160];
    case 'perfect':
      return [0, 0.6, 140];
    case 'playerHit':
      return [0.85, 0.3, 190];
    case 'playerDeath':
      return [1, 0.4, 420];
    case 'repique':
      return e.on ? [1, 1, 420] : null;
    case 'enemyShock':
      return [0.5, 0.1, 150];
    case 'reflect':
      return [0.2, 0.8, 80];
    case 'hookGrab':
      return [0.3, 0.6, 80];
    case 'swap':
      return [0, 0.35, 35];
    case 'charge':
      return e.full ? [0.3, 0.8, 90] : null;
    case 'land':
      return e.speed > 16 ? [0.3, 0, 70] : null;
    default:
      return null;
  }
}

/** Vibración del mando. Un golpe flojo nunca corta la cola de uno fuerte. */
export class Rumble {
  private until = 0;
  private level = 0;

  constructor(private readonly s: Settings, private readonly active: () => boolean) {}

  onEvent(e: SimEvent): void {
    const b = buzzFor(e);
    if (!b || this.s.rumble <= 0 || !this.active()) return;
    const [strong, weak, ms] = b;
    const now = performance.now();
    const level = strong + weak * 0.5;
    if (now < this.until && level < this.level) return;
    this.level = level;
    this.until = now + ms;
    const k = this.s.rumble;
    this.each((m) => m.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong * k, weakMagnitude: weak * k }));
  }

  stop(): void {
    this.until = 0;
    this.each((m) => m.reset());
  }

  private each(f: (m: GamepadHapticActuator) => Promise<unknown>): void {
    try {
      for (const g of navigator.getGamepads()) {
        const m = g?.connected ? g.vibrationActuator : null;
        // Mandos sin motores o navegadores sin soporte: se juega igual, sin vibración.
        if (m) f(m).catch(() => {});
      }
    } catch {
      // Marco sin permiso de mando.
    }
  }
}
