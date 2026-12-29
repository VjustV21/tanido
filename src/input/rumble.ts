import type { Settings } from '../core/settings';
import type { SimEvent } from '../sim/events';

/** Motor grave, motor agudo (0..1) y duración en ms. */
type Buzz = readonly [strong: number, weak: number, ms: number];

/** Qué se siente en la mano. El grave es peso; el agudo, filo. `null` = nada. */
export function buzzFor(e: SimEvent): Buzz | null {
  switch (e.type) {
    case 'hit': {
      if (e.reaction === 'guardia') return [0.1, 0.7, 70];
      const [strong, weak, ms]: Buzz = e.power === 'ligero' ? [0.12, 0.42, 55] : e.power === 'pesado' ? [0.75, 0.45, 130] : [1, 1, 240];
      // Lo que detiene el tiempo más de la cuenta también pesa más en la mano.
      const extra = Math.max(0, e.hitstop - (e.power === 'ligero' ? 50 : e.power === 'pesado' ? 110 : 170));
      return [Math.min(1, strong + extra * 0.008), weak, ms + extra * 1.6];
    }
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
    case 'burpStart':
      return [0.6, 0.2, 110];
    case 'burp':
      return [1, 0.7, 650];
    case 'bearStart':
      return [0.9, 0.5, 900];
    case 'bear':
      return e.on ? [1, 0.6, 300] : null;
    case 'oniStart':
      return [0.7, 0.3, 900];
    case 'oni':
      return e.on ? [1, 0.6, 300] : null;
    case 'rainStart':
      return [0.4, 0.5, 900];
    case 'rain':
      return e.on ? [1, 0.6, 300] : null;
    case 'meteorHit':
      return e.big ? [1, 1, 520] : [0.3, 0.25, 60];
    case 'oniShot':
      return [0, 0.22, 35];
    case 'oniStrike':
      return [1, 1, 480];
    case 'grab':
      return [0.5, 0.3, 100];
    case 'shield':
      return [0.6, 0.9, 170];
    case 'revive':
    case 'hour':
      return [0.9, 0.5, 300];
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
    case 'chime':
      return [0.8, 0.5, 260];
    case 'checkpoint':
      return [0, 0.4, 90];
    case 'bossEnter':
      return [1, 0.4, 380];
    case 'bossPhase':
      return [1, 0.8, 320];
    case 'gunshot':
      return e.last ? [0.6, 0.5, 110] : [0.22, 0.4, 55];
    case 'just':
      return [0, 0.9, 90];
    case 'echoBurst':
      return [Math.min(0.9, 0.2 + e.count * 0.1), 0.5, 80 + e.count * 15];
    case 'crumble':
      return [1, 0.7, 900];
    case 'finale':
      return [1, 1, 700];
    case 'land':
      if (e.load > 0 && e.speed > 8) return [Math.min(0.7, 0.2 + e.speed * 0.02) * e.load, 0, 90];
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
