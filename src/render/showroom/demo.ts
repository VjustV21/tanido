import { Act, type ActionName, type InputFrame } from '../../input/actions';
import { ticks } from '../../core/time';
import { clamp, lerpAngle, v3, wrapAngle, type Vec3 } from '../../core/math';
import { COUNTER_MS } from '../../sim/combat/defense';
import type { WeaponId } from '../../sim/combat/types';
import type { Player } from '../../sim/player/player';
import type { Combo } from '../../ui/moves';

/** De tres cuartos y hacia el lado libre de la pantalla: se lee el arco entero. */
export const DEMO_YAW = -0.95;
const TURN = ticks(170);
/** Pasado esto algo ha ido mal: se corta y se vuelve al centro. */
const LIMIT = ticks(7000);

/**
 * Toca un movimiento con las mismas pulsaciones que haría una persona, sobre una simulación aparte.
 * No reproduce animaciones: juega. Así enseña siempre lo que hace el combate de verdad.
 */
export class Demo {
  private phase: 'gira' | 'salta' | 'toca' | 'acaba' | 'vuelve' = 'gira';
  private t = 0;
  private total = 0;
  private i = 0;
  private serial: number;
  private held = 0;
  private still = 0;
  done = false;

  constructor(private readonly p: Player, private readonly combo: Combo | null, private readonly from: WeaponId, private readonly onParry: (pos: Vec3) => void) {
    this.serial = p.attackSerial;
    // Un oso, un Oni o una lluvia de la muestra anterior no se cuela en esta.
    p.sim.bear.clear();
    p.sim.oni.clear();
    p.sim.rain.clear();
    if (!combo) this.phase = 'acaba';
  }

  /** Está ejecutando el movimiento, no volviendo. */
  get acting(): boolean {
    return !this.done && this.phase !== 'vuelve';
  }

  next(): InputFrame {
    const f: InputFrame = { mx: 0, mz: 0, pressed: 0, held: 0, camYaw: Math.PI };
    const { p, combo } = this;
    this.t++;
    if (++this.total > LIMIT) {
      p.respawnAt(0, 0.02, 0, p.yaw);
      this.done = true;
      return f;
    }
    switch (this.phase) {
      case 'gira':
        p.yaw = wrapAngle(lerpAngle(p.yaw, DEMO_YAW, 0.3));
        if (p.weapon !== this.from) f.pressed = Act.swap;
        else this.quiet(f);
        if (this.t >= TURN && p.state === 'suelo') this.go(combo!.air ? 'salta' : 'toca');
        break;
      case 'salta':
        if (this.t === 1) f.pressed = Act.jump;
        f.held = Act.jump;
        if (this.t >= 13) this.go('toca');
        break;
      case 'toca':
        this.play(f, combo!.seq as readonly ActionName[]);
        break;
      case 'acaba':
        this.still = p.state === 'suelo' ? this.still + 1 : 0;
        if (this.still <= (combo ? 9 : 0) || p.sim.rain.out || this.quiet(f)) break;
        p.sim.bear.clear();
        p.sim.oni.clear();
        p.sim.rain.clear();
        this.go('vuelve');
        break;
      case 'vuelve': {
        const d = Math.hypot(p.pos.x, p.pos.z);
        if (d < 0.14 || (d < 0.4 && this.t > 110)) {
          this.done = true;
          break;
        }
        const k = clamp(d / 1.5, 0.16, 1) / d;
        f.mx = -p.pos.x * k;
        f.mz = -p.pos.z * k;
      }
    }
    f.held |= this.held | f.pressed;
    return f;
  }

  /** Un Repique que siga sonando se cierra con su botón: así se enteran el dibujo y el sonido. */
  private quiet(f: InputFrame): boolean {
    const on = this.p.sim.repique.active;
    if (on && this.t % 4 === 0) f.pressed |= Act.burst;
    return on;
  }

  private go(phase: Demo['phase']): void {
    this.phase = phase;
    this.t = 0;
  }

  private play(f: InputFrame, seq: readonly ActionName[]): void {
    const { p } = this;
    if (this.combo!.hold && this.i > 0) {
      // Suelta cuando la carga está llena o la nota ya se ha oído bien.
      if (p.charge >= 1 || p.sustained > ticks(1300) || (!p.attack && this.t > 12)) {
        this.held = 0;
        this.go('acaba');
      }
      return;
    }
    if (this.i > 0 && !this.ready(seq[this.i - 1]!)) return;
    if (this.i === seq.length) return this.go('acaba');
    const a = seq[this.i++]!;
    // Aquí no hay a quién golpear para llenarlo. Con media lluvia cabe entera, hasta el último meteorito.
    if (a === 'burst') p.sim.repique.charge = p.sim.character.rain ? 0.5 : 1;
    this.serial = p.attackSerial;
    f.pressed = Act[a];
    if (this.combo!.hold) this.held = Act[a];
    if (this.i === seq.length && !this.combo!.hold) this.go('acaba');
  }

  /** ¿Toca ya la siguiente pulsación? */
  private ready(last: ActionName): boolean {
    const { p } = this;
    if (last === 'swap') return p.weapon !== this.from;
    if (last === 'burst') return p.state === 'suelo';
    if (last === 'dodge') return p.state === 'esquiva' && p.fsm.t >= ticks(110);
    if (last === 'parry') {
      if (p.state !== 'parada' || p.fsm.t < 5) return false;
      // Aquí no hay quien ataque: se concede la parada para poder enseñar el contraataque.
      p.counter = ticks(COUNTER_MS);
      this.onParry(v3(p.pos.x + Math.sin(p.yaw) * 0.8, p.pos.y + 1.3, p.pos.z + Math.cos(p.yaw) * 0.8));
      p.fsm.go('suelo');
      return true;
    }
    if (p.attackSerial === this.serial) return false;
    const def = p.attack;
    if (this.combo!.pause && def?.pause) return p.fsm.t >= ticks(def.pause.at);
    return !def || p.fsm.t >= ticks(def.cancel.attack) - 3;
  }
}
