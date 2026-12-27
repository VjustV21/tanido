import { Act, type ActionName, type InputFrame } from '../src/input/actions';
import { v3 } from '../src/core/math';
import type { Enemy } from '../src/sim/enemies/enemy';
import type { EnemyId } from '../src/sim/enemies/defs';
import type { SimEvent } from '../src/sim/events';
import type { LevelDef } from '../src/sim/level/types';
import { MAIN, type CharacterId } from '../src/sim/characters';
import { Simulation } from '../src/sim/sim';

/** Suelo plano infinito a efectos prácticos y una pared corrible. */
export const FLAT: LevelDef = {
  name: 'plano',
  solids: [
    { kind: 'box', c: [0, -1, 0], h: [60, 1, 60], surface: 'losa' },
    { kind: 'box', c: [-10, 5, 0], h: [0.5, 5, 20], surface: 'muro', runnable: true },
  ],
  spawn: { x: 0, y: 0.05, z: 0, yaw: 0 },
  roamRadius: 40,
  voidY: -10,
  residents: [],
};

/** Conduce la simulación tick a tick con pulsaciones, igual que lo haría una persona. */
export class Driver {
  readonly log: (SimEvent & { tick: number })[] = [];
  private held = 0;
  move = { x: 0, z: 0 };
  camYaw = 0;
  constructor(readonly sim: Simulation) {}

  static async create(level = FLAT, seed = 7, who: CharacterId = MAIN): Promise<Driver> {
    const d = new Driver(await Simulation.create(level, seed, who));
    d.run(5);
    return d;
  }

  hold(...a: ActionName[]): void {
    for (const n of a) this.held |= Act[n];
  }
  release(...a: ActionName[]): void {
    for (const n of a) this.held &= ~Act[n];
  }

  tick(...press: ActionName[]): void {
    let pressed = 0;
    for (const n of press) pressed |= Act[n];
    const frame: InputFrame = { mx: this.move.x, mz: this.move.z, pressed, held: this.held | pressed, camYaw: this.camYaw };
    this.advance(frame);
    for (const e of this.sim.events) this.log.push({ ...e, tick: this.sim.tick });
  }
  protected advance(frame: InputFrame): void {
    this.sim.step(frame);
  }
  run(n: number): void {
    for (let i = 0; i < n; i++) this.tick();
  }
  until(cond: () => boolean, max = 600): number {
    let n = 0;
    while (!cond()) {
      if (n++ > max) throw new Error('La condición no se cumplió a tiempo');
      this.tick();
    }
    return n;
  }
  enemy(id: EnemyId, x: number, z: number, yaw = Math.PI): Enemy {
    const e = this.sim.spawn(id, v3(x, 0.05, z), yaw)!;
    this.run(2);
    return e;
  }
  count(type: SimEvent['type']): number {
    return this.log.filter((e) => e.type === type).length;
  }
}
