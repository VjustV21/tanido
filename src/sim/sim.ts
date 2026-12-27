import { distXZ, v3, yawTo, type Vec3 } from '../core/math';
import { Rng } from '../core/rng';
import { ticks } from '../core/time';
import type { InputFrame } from '../input/actions';
import { DIFFICULTY, type Difficulty, type DifficultyDef, type HitModifiers } from './combat/damage';
import { SLOW_SCALE } from './combat/defense';
import type { HitWindow } from './combat/types';
import { DebrisField } from './debris';
import { ENEMIES, type EnemyId } from './enemies/defs';
import { AttackDirector } from './enemies/director';
import { Enemy } from './enemies/enemy';
import type { SimEvent } from './events';
import type { LevelDef } from './level/types';
import { Physics } from './physics';
import { Player } from './player/player';

export const MAX_ENEMIES = 24;

/** Estado completo del juego. Determinista: misma semilla y mismas entradas, mismo resultado. */
export class Simulation {
  tick = 0;
  readonly rng: Rng;
  readonly player: Player;
  enemies: Enemy[] = [];
  readonly director: AttackDirector;
  readonly debris: DebrisField;
  events: SimEvent[] = [];
  readonly debug = { invincible: false, freezeAi: false };
  difficulty: DifficultyDef = DIFFICULTY.normal;
  /** Ticks restantes de la ralentización por esquiva perfecta. */
  enemySlow = 0;
  /** Cámara lenta dramática: la aplica el bucle principal, no altera la lógica. */
  slowmo = { scale: 1, left: 0 };
  /** Rumbo de la cámara: el grupo lo usa para no pegar desde donde no se le ve. */
  viewYaw = 0;
  private nextId = 1;

  static async create(level: LevelDef, seed = 7): Promise<Simulation> {
    return new Simulation(level, await Physics.create(level), seed);
  }

  private constructor(
    readonly level: LevelDef,
    readonly physics: Physics,
    seed: number,
  ) {
    this.rng = new Rng(seed);
    this.director = new AttackDirector(this.difficulty);
    this.debris = new DebrisField(physics, this.rng);
    this.player = new Player(this, physics.addCharacter(0.4, 1.75));
    for (const r of level.residents) this.spawn(r.id, v3(r.x, r.y, r.z), r.yaw, r.calls);
  }

  setDifficulty(d: Difficulty): void {
    this.difficulty = DIFFICULTY[d];
    this.director.rules = this.difficulty;
  }

  emit(e: SimEvent): void {
    this.events.push(e);
  }

  step(input: InputFrame): void {
    this.tick++;
    this.events = [];
    if (this.slowmo.left > 0 && --this.slowmo.left === 0) this.slowmo.scale = 1;
    this.viewYaw = input.camYaw;
    this.player.step(input);
    if (this.enemySlow > 0) this.enemySlow--;
    const scale = this.enemySlow > 0 ? SLOW_SCALE : 1;
    // Copia: un golpe puede añadir enemigos (campana) mientras se recorre la lista.
    for (const e of [...this.enemies]) e.step(scale);
    this.separate();
    this.director.tick(scale);
    this.debris.tick();
    this.physics.step();
    if (this.enemies.some((e) => !e.alive)) {
      this.enemies = this.enemies.filter((e) => {
        if (!e.alive) e.body.dispose();
        return e.alive;
      });
    }
  }

  // --- Combate --------------------------------------------------------------

  hitEnemy(e: Enemy, hit: HitWindow, yaw: number, mod: HitModifiers): void {
    const res = e.takeHit(hit, yaw, mod);
    const lethal = e.hp <= 0;
    const back = e.radius * 0.7;
    this.emit({
      type: 'hit',
      targetId: e.id,
      pos: v3(e.pos.x - Math.sin(yaw) * back, e.pos.y + e.height * 0.6, e.pos.z - Math.cos(yaw) * back),
      yaw,
      power: hit.power,
      reaction: res.reaction,
      damage: res.damage,
      hitstop: hit.hitstop,
      lethal,
      bell: e.def.brain === 'campana',
    });
    if (e.def.brain === 'campana') e.toll();
    if (hit.power === 'devastador') this.slow(0.3, 9);
    if (lethal) e.die(yaw);
  }

  onEnemyDeath(e: Enemy, yaw: number): void {
    const last = !this.enemies.some((o) => o !== e && o.alive && o.def.brain === 'acoso');
    this.debris.burst(e.pos, yaw, 5 + Math.hypot(e.vel.x, e.vel.z) * 0.7);
    this.emit({ type: 'death', enemyId: e.id, pos: v3(e.pos.x, e.pos.y, e.pos.z), yaw, last });
    if (last) this.slow(0.28, 10);
  }

  slow(scale: number, forTicks: number): void {
    this.slowmo = { scale, left: forTicks };
  }

  slowEnemies(forTicks: number): void {
    this.enemySlow = forTicks;
  }

  respawnPlayer(died: boolean): void {
    const s = this.level.spawn;
    this.player.respawnAt(s.x, s.y, s.z, s.yaw);
    this.player.invuln = ticks(1200);
    if (died) this.player.hp = this.player.maxHp;
    this.emit({ type: 'respawn', pos: v3(s.x, s.y, s.z) });
  }

  /** Aproximación barata del encuadre: cámara a 6 m por detrás y 80° de ancho. */
  inView(p: Vec3): boolean {
    const s = Math.sin(this.viewYaw);
    const c = Math.cos(this.viewYaw);
    const dx = p.x - this.player.pos.x;
    const dz = p.z - this.player.pos.z;
    const depth = dx * s + dz * c + 6;
    return depth > 1.5 && Math.abs(dx * c - dz * s) < depth * 0.84;
  }

  // --- Población ------------------------------------------------------------

  spawn(id: EnemyId, p: Vec3, yaw: number, calls = 0): Enemy | null {
    if (this.enemies.length >= MAX_ENEMIES + this.level.residents.length) return null;
    const { radius, height } = ENEMIES[id];
    const enemy = new Enemy(this, this.nextId++, id, p, yaw, this.physics.addCharacter(radius, height), calls);
    enemy.body.teleport(p);
    this.enemies.push(enemy);
    return enemy;
  }

  /** Hace aparecer Pábilos alrededor de la Tañedora, siempre sobre el suelo de la arena. */
  callEnemies(n: number): void {
    const hostile = this.enemies.filter((e) => e.def.brain === 'acoso').length;
    const count = Math.min(n, MAX_ENEMIES - hostile);
    const c = this.player.pos;
    const base = this.rng.range(0, Math.PI * 2);
    for (let i = 0; i < count; i++) {
      const a = base + (i / count) * Math.PI * 2;
      const r = this.rng.range(6, 10);
      let x = c.x + Math.sin(a) * r;
      let z = c.z + Math.cos(a) * r;
      const far = Math.hypot(x, z);
      const lim = this.level.roamRadius - 2;
      if (far > lim) {
        x *= lim / far;
        z *= lim / far;
      }
      const ground = this.physics.raycast(x, 3, z, 0, -1, 0, 6);
      const p = v3(x, ground ? 3 - ground.dist + 0.05 : 0.05, z);
      this.spawn('pabilo', p, yawTo(p, c));
      this.emit({ type: 'spawn', pos: p });
    }
  }

  /** Quita a los enemigos invocados; los residentes de la sala se quedan. */
  clearHostiles(): void {
    for (const e of this.enemies) if (e.def.brain === 'acoso') e.die(e.yaw);
  }

  /** Empuje suave entre cuerpos: nadie se apila ni bloquea el paso. */
  private separate(): void {
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!;
      if (!a.alive) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!;
        if (b.alive && Math.abs(a.pos.y - b.pos.y) < 1.5) this.repel(a, b, a.radius + b.radius + 0.35);
      }
      const p = this.player;
      const ghost = p.state === 'esquiva' || !p.alive || Math.abs(a.pos.y - p.pos.y) > 1.5;
      if (!ghost) this.repel(a, p, a.radius + p.radius);
    }
  }

  private repel(a: Enemy, b: Enemy | Player, min: number): void {
    const d = distXZ(a.pos, b.pos);
    if (d >= min) return;
    const yaw = d > 1e-3 ? yawTo(b.pos, a.pos) : a.seed * 6.28;
    const push = (min - d) * 0.25;
    const fixedA = a.def.anchored || a.freeze > 0;
    const fixedB = b instanceof Enemy ? b.def.anchored || b.freeze > 0 : b.freeze > 0 || a.def.brain === 'acoso';
    if (!fixedA) this.nudge(a, yaw, fixedB ? push * 2 : push);
    if (!fixedB) this.nudge(b, yaw + Math.PI, fixedA ? push * 2 : push);
  }

  private nudge(e: Enemy | Player, yaw: number, dist: number): void {
    const m = e.body.move(e.pos, Math.sin(yaw) * dist, 0, Math.cos(yaw) * dist, false);
    e.pos.x += m.dx;
    e.pos.z += m.dz;
  }
}
