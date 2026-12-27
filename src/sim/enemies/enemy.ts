import { StateMachine, type StateDef } from '../../core/fsm';
import { clamp, copy, dampAngle, distXZ, moveToward, v3, wrapAngle, yawTo, type Vec3 } from '../../core/math';
import { DT, ticks } from '../../core/time';
import { resolveHit, type HitModifiers, type HitResult } from '../combat/damage';
import { overlaps, type Hurtbox } from '../combat/shapes';
import type { HitWindow } from '../combat/types';
import type { CharacterBody } from '../physics';
import type { Simulation } from '../sim';
import { ENEMIES, enemyAttackLength, glintAt, type EnemyAttackDef, type EnemyDef, type EnemyId } from './defs';

export type EnemyState =
  | 'aparecer'
  | 'acoso'
  | 'ataque'
  | 'retroceso'
  | 'aire'
  | 'caido'
  | 'levanta'
  | 'aturdido'
  | 'muerto';

const GRAVITY = 27;
const FLOAT_GRAVITY = 0.32;
const STUN_PARRIED = ticks(1500);
const STUN_BROKEN = ticks(3600);
const HURT_LIGHT = ticks(420);
const HURT_HEAVY = ticks(620);

export class Enemy implements Hurtbox {
  readonly def: EnemyDef;
  readonly pos: Vec3;
  readonly prevPos: Vec3;
  readonly home: Vec3;
  readonly homeYaw: number;
  readonly vel = v3();
  readonly radius: number;
  readonly height: number;
  yaw: number;
  prevYaw: number;
  hp: number;
  guard: number;
  grounded = true;
  /** Ticks congelado por hitstop. */
  freeze = 0;
  /** Ticks con gravedad reducida: mantiene a la víctima a mano en el aire. */
  float = 0;
  /** Ticks desde el último golpe recibido. */
  sinceHit = 9999;
  attack: EnemyAttackDef | null = null;
  /** Índice del golpe del ataque en curso que aún no ha impactado. */
  private strikeDone = 0;
  private glinted = 0;
  private stun = 0;
  private slammed = false;
  private cooldown: number;
  private engage = 0;
  /** Turno concedido fuera de plano, tras un rato sin que nadie ataque. */
  private ambush = false;
  private drift: 1 | -1;
  private ring: number;
  readonly fsm: StateMachine<Enemy, EnemyState>;
  /** Desfase propio para que el grupo no respire al unísono. */
  readonly seed: number;

  constructor(
    readonly sim: Simulation,
    readonly id: number,
    kind: EnemyId,
    p: Vec3,
    yaw: number,
    readonly body: CharacterBody,
    readonly calls = 0,
  ) {
    this.def = ENEMIES[kind];
    this.radius = this.def.radius;
    this.height = this.def.height;
    this.pos = v3(p.x, p.y, p.z);
    this.prevPos = v3(p.x, p.y, p.z);
    this.home = v3(p.x, p.y, p.z);
    this.homeYaw = yaw;
    this.yaw = this.prevYaw = yaw;
    this.hp = this.def.hp;
    this.guard = this.def.guard;
    this.seed = sim.rng.next();
    this.cooldown = this.def.brain === 'campana' ? 0 : sim.rng.range(10, 70);
    this.drift = sim.rng.sign();
    this.ring = sim.rng.range(4.2, 7.5);
    this.fsm = new StateMachine<Enemy, EnemyState>(this, STATES, kind === 'pabilo' ? 'aparecer' : 'acoso');
  }

  get state(): EnemyState {
    return this.fsm.current;
  }
  get alive(): boolean {
    return this.fsm.current !== 'muerto';
  }
  get airborne(): boolean {
    return this.fsm.current === 'aire';
  }
  get broken(): boolean {
    return this.fsm.current === 'aturdido' || (this.def.guard > 0 && this.guard <= 0);
  }

  step(scale: number): void {
    copy(this.prevPos, this.pos);
    this.prevYaw = this.yaw;
    if (this.freeze > 0) {
      this.freeze--;
      return;
    }
    this.sinceHit += scale;
    if (this.float > 0) this.float -= scale;
    this.fsm.update(scale);
    if (this.alive && !this.def.anchored) this.integrate(scale);
    if (this.alive && this.pos.y < this.sim.level.voidY) {
      if (this.def.immortal) this.returnHome();
      else this.die(this.yaw);
    }
  }

  private integrate(scale: number): void {
    const dt = DT * scale;
    if (this.state === 'aire') this.vel.y -= GRAVITY * (this.float > 0 ? FLOAT_GRAVITY : 1) * dt;
    else this.vel.y -= GRAVITY * dt;
    this.vel.y = Math.max(this.vel.y, -45);
    const snap = this.state !== 'aire' && this.vel.y <= 0;
    const m = this.body.move(this.pos, this.vel.x * dt, this.vel.y * dt, this.vel.z * dt, snap);
    this.pos.x += m.dx;
    this.pos.y += m.dy;
    this.pos.z += m.dz;
    this.grounded = m.grounded;
    if (m.grounded && this.vel.y < 0 && this.state !== 'aire') this.vel.y = 0;
  }

  brake(rate: number, scale: number): void {
    const s = Math.hypot(this.vel.x, this.vel.z);
    if (s < 1e-4) return;
    const k = Math.max(0, s - rate * DT * scale) / s;
    this.vel.x *= k;
    this.vel.z *= k;
  }

  face(yaw: number, lambda: number, scale: number): void {
    this.yaw = wrapAngle(dampAngle(this.yaw, yaw, lambda, DT * scale));
  }

  /** Recibe un golpe de la Tañedora. `yaw` es la dirección del empuje. */
  takeHit(hit: HitWindow, yaw: number, mod: HitModifiers): HitResult {
    const airborne = this.airborne || !this.grounded;
    const res = resolveHit(
      hit,
      { guard: this.guard, broken: this.broken, airborne, anchored: this.def.anchored },
      mod,
    );
    this.sinceHit = 0;
    this.guard = res.guardAfter;
    this.hp -= res.damage;
    if (this.def.immortal) this.hp = Math.max(1, this.hp);
    this.freeze = ticks(hit.hitstop) + 1;

    if (this.def.brain === 'campana') return res;
    if (this.hp <= 0) return res;

    if (res.reaction === 'rotura') {
      this.sim.emit({ type: 'guardBreak', pos: v3(this.pos.x, this.pos.y + this.height * 0.6, this.pos.z) });
      this.push(yaw, hit.push * 0.5);
      this.stunFor(STUN_BROKEN);
    } else if (res.reaction === 'guardia' || res.reaction === 'nada') {
      if (res.reaction === 'guardia') this.push(yaw, hit.push * 0.25);
    } else if (res.reaction === 'lanzado' || res.reaction === 'estrellado') {
      this.push(yaw, hit.push);
      // Los golpes aéreos sostienen a la víctima; los lanzadores la despegan con su arco completo.
      this.vel.y = hit.lift;
      this.float = airborne && hit.lift > 0 && hit.lift < 8 ? ticks(560) : 0;
      this.slammed = res.reaction === 'estrellado';
      this.grounded = false;
      this.interrupt();
      this.fsm.go('aire');
    } else {
      this.push(yaw, hit.push);
      if (airborne) {
        this.vel.y = Math.max(this.vel.y, 2);
        this.interrupt();
        this.fsm.go('aire');
      } else if (this.state === 'caido') {
        this.fsm.t = 0;
      } else if (this.state === 'aturdido') {
        // Sigue aturdido: el castigo no se acorta por castigar.
      } else {
        this.stun = hit.power === 'ligero' ? HURT_LIGHT : HURT_HEAVY;
        this.interrupt();
        this.fsm.go('retroceso');
      }
    }
    return res;
  }

  private push(yaw: number, speed: number): void {
    this.vel.x = Math.sin(yaw) * speed;
    this.vel.z = Math.cos(yaw) * speed;
  }

  /** Suelta el turno de ataque y olvida el golpe en curso. */
  interrupt(): void {
    // Quien ha llegado a atacar descansa más que quien ha sido interrumpido: el grupo no se apaga.
    const rested = this.state === 'ataque' && this.attack !== null && this.fsm.t > ticks(this.attack.windup);
    this.attack = null;
    this.engage = 0;
    this.sim.director.release(this.id);
    this.cooldown = (rested ? this.sim.rng.range(45, 100) : this.sim.rng.range(8, 34)) * this.sim.director.rules.patience;
  }

  parried(yaw: number): void {
    this.interrupt();
    if (!this.def.anchored) this.push(yaw, 5);
    this.guard = 0;
    this.stunFor(STUN_PARRIED);
  }

  private stunFor(n: number): void {
    this.interrupt();
    this.stun = n;
    this.fsm.go('aturdido');
  }

  die(yaw: number): void {
    this.interrupt();
    this.fsm.go('muerto');
    this.sim.onEnemyDeath(this, yaw);
  }

  returnHome(): void {
    copy(this.pos, this.home);
    copy(this.prevPos, this.home);
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.yaw = this.prevYaw = this.homeYaw;
    this.grounded = true;
    this.fsm.go('acoso');
  }

  // --- Cerebros -----------------------------------------------------------

  think(scale: number): void {
    if (this.def.brain === 'muneco') return this.thinkDummy(scale);
    if (this.def.brain === 'metronomo') return this.thinkMetronome(scale);
    if (this.def.brain === 'campana') {
      this.cooldown -= scale;
      return;
    }
    this.thinkHarass(scale);
  }

  /** La campana llama a los Mudos si no acaba de hacerlo. */
  toll(): void {
    if (this.cooldown > 0 || !this.calls) return;
    this.cooldown = ticks(1500);
    this.sim.callEnemies(this.calls);
    this.sim.emit({ type: 'bell', pos: v3(this.pos.x, this.pos.y + 1.4, this.pos.z), calls: this.calls });
  }

  private thinkDummy(scale: number): void {
    this.restore();
    const d = distXZ(this.pos, this.home);
    if (this.sinceHit > ticks(2200) && d > 0.15) {
      const y = yawTo(this.pos, this.home);
      const s = Math.min(this.def.walk, d * 6);
      this.vel.x = Math.sin(y) * s;
      this.vel.z = Math.cos(y) * s;
      this.face(y, 8, scale);
      if (this.sinceHit > ticks(8000)) this.returnHome();
    } else {
      this.brake(30, scale);
      if (this.sinceHit > ticks(2200)) this.face(this.homeYaw, 6, scale);
    }
  }

  private restore(): void {
    if (this.sinceHit > ticks(1600)) {
      this.hp = this.def.hp;
      this.guard = this.def.guard;
    }
  }

  private thinkMetronome(scale: number): void {
    this.restore();
    const p = this.sim.player;
    const near = p.alive && distXZ(this.pos, p.pos) < 5 && Math.abs(p.pos.y - this.pos.y) < 2;
    this.face(near ? yawTo(this.pos, p.pos) : this.homeYaw, 7, scale);
    if (this.cooldown > 0) this.cooldown -= scale;
    else if (near && distXZ(this.pos, p.pos) < this.def.attacks[0]!.range && !this.sim.debug.freezeAi) {
      this.beginAttack(this.def.attacks[0]!);
    }
  }

  private thinkHarass(scale: number): void {
    const { player: p, director, rng, level } = this.sim;
    const d = distXZ(this.pos, p.pos);
    this.face(yawTo(this.pos, p.pos), 9, scale);
    if (this.sim.debug.freezeAi || !p.alive) {
      director.release(this.id);
      this.brake(30, scale);
      return;
    }

    if (director.has(this.id)) {
      this.engage += scale;
      const atk = this.attack ?? this.chooseAttack(d);
      this.attack = atk;
      const level_ = Math.abs(p.pos.y - this.pos.y) < 2.6;
      if (d <= atk.range && level_) {
        const fair = this.ambush || this.sim.inView(this.pos);
        if (fair && director.reserve(this.id, atk.strikes)) return this.beginAttack(atk);
        // Se ha salido de plano o ya hay un golpe previsto para ese instante: aguanta y entra después.
        if (this.engage > ticks(1700)) return this.interrupt();
        this.brake(30, scale);
        return;
      }
      if (this.engage > ticks(1700)) return this.interrupt();
      this.steer(yawTo(this.pos, p.pos), this.def.run, scale);
      return;
    }

    const seen = this.sim.inView(this.pos);
    this.cooldown -= scale;
    if (this.cooldown <= 0 && d < 15) {
      if (director.request(this.id, seen)) {
        this.engage = 0;
        this.ambush = !seen;
        this.attack = null;
        return;
      }
      // Sin turno: amaga cambiando de sitio en vez de quedarse mirando.
      this.cooldown = rng.range(8, 26);
      if (rng.next() < 0.4) this.drift = -this.drift as 1 | -1;
      this.ring = rng.range(3.8, 7.5);
    }

    const around = yawTo(p.pos, this.pos);
    // Fuera de plano rodea deprisa hacia el lado visible: presiona, pero no a traición.
    if (!seen) this.drift = wrapAngle(this.sim.viewYaw - around) > 0 ? 1 : -1;
    const a = around + this.drift * (seen ? 0.35 : 0.6);
    let tx = p.pos.x + Math.sin(a) * this.ring;
    let tz = p.pos.z + Math.cos(a) * this.ring;
    const r = Math.hypot(tx, tz);
    if (r > level.roamRadius) {
      tx *= level.roamRadius / r;
      tz *= level.roamRadius / r;
    }
    const gap = Math.hypot(tx - this.pos.x, tz - this.pos.z);
    const speed = d > this.ring + 3 ? this.def.run : seen ? this.def.walk : this.def.run * 0.75;
    this.steer(Math.atan2(tx - this.pos.x, tz - this.pos.z), Math.min(speed, gap * 2.5), scale);
  }

  private chooseAttack(d: number): EnemyAttackDef {
    const [quick, double, leap] = this.def.attacks as [EnemyAttackDef, EnemyAttackDef, EnemyAttackDef];
    const r = this.sim.rng.next();
    // Desde fuera del alcance del martillo, sobre todo salta: es la respuesta a quien solo machaca.
    if (d > 3.6 && r < 0.8) return leap;
    return r < 0.35 ? double : quick;
  }

  private steer(yaw: number, speed: number, scale: number): void {
    const acc = 38 * DT * scale;
    this.vel.x = moveToward(this.vel.x, Math.sin(yaw) * speed, acc);
    this.vel.z = moveToward(this.vel.z, Math.cos(yaw) * speed, acc);
  }

  private beginAttack(atk: EnemyAttackDef): void {
    this.attack = atk;
    this.strikeDone = 0;
    this.glinted = 0;
    this.fsm.go('ataque');
    this.sim.emit({ type: 'telegraph', enemyId: this.id, pos: v3(this.pos.x, this.pos.y + this.height, this.pos.z) });
  }

  updateAttack(scale: number): void {
    const atk = this.attack;
    if (!atk) return this.fsm.go('acoso');
    const p = this.sim.player;
    const t = this.fsm.t;
    if (t < ticks(atk.trackUntil)) this.face(yawTo(this.pos, p.pos), 10, scale);

    const next = atk.strikes[this.glinted];
    if (next && t >= ticks(glintAt(atk, this.glinted))) {
      this.glinted++;
      this.sim.emit({
        type: 'glint',
        enemyId: this.id,
        pos: v3(this.pos.x, this.pos.y + this.height * 0.85, this.pos.z),
        parryable: atk.parryable,
      });
    }

    const l = atk.lunge;
    if (l && t > ticks(l.from) && t <= ticks(l.to)) {
      // Llega al jugador, no lo atraviesa.
      const reach = clamp(distXZ(this.pos, p.pos) - 1.1, 0, l.dist);
      const speed = Math.min(l.dist / ((l.to - l.from) / 1000), reach / (DT * (l.timed ? Math.max(1, ticks(l.to) - t + 1) : 3)));
      this.vel.x = Math.sin(this.yaw) * speed;
      this.vel.z = Math.cos(this.yaw) * speed;
    } else {
      this.brake(45, scale);
    }

    for (let i = this.strikeDone; i < atk.strikes.length; i++) {
      const s = atk.strikes[i]!;
      if (t <= ticks(s.from)) break;
      if (t - scale <= ticks(s.from)) this.sim.emit({ type: 'enemySwing', pos: v3(this.pos.x, this.pos.y + 1, this.pos.z) });
      if (t - scale > ticks(s.to)) {
        this.strikeDone = i + 1;
        continue;
      }
      if (p.hurtboxes().some((h) => overlaps(s.shape, this.pos, this.yaw, h))) {
        this.strikeDone = i + 1;
        p.receive(this, s.damage, s.push, atk.parryable);
        if (this.state !== 'ataque') return;
      }
      break;
    }

    if (t >= ticks(enemyAttackLength(atk))) {
      this.interrupt();
      if (this.def.brain === 'metronomo') this.cooldown = ticks(500);
      this.fsm.go('acoso');
    }
  }

  updateAir(): void {
    if (!this.grounded || this.vel.y > 0) return;
    const speed = -this.vel.y;
    if (this.slammed) {
      // Rebote contra el suelo: abre otra ronda de combo.
      this.slammed = false;
      this.vel.y = 8;
      this.float = 0;
      this.grounded = false;
      this.sim.emit({ type: 'crash', pos: v3(this.pos.x, this.pos.y, this.pos.z) });
      return;
    }
    if (speed > 4) this.sim.emit({ type: 'crash', pos: v3(this.pos.x, this.pos.y, this.pos.z) });
    this.vel.y = 0;
    this.fsm.go('caido');
  }

  stunOver(): boolean {
    return this.fsm.t >= this.stun;
  }
  recoverGuard(): void {
    this.guard = this.def.guard;
  }
}

const STATES: Record<EnemyState, StateDef<Enemy, EnemyState>> = {
  aparecer: {
    update(e, dt) {
      e.brake(40, dt);
      e.face(yawTo(e.pos, e.sim.player.pos), 6, dt);
      if (e.fsm.t >= ticks(700)) e.fsm.go('acoso');
    },
  },
  acoso: {
    update: (e, dt) => e.think(dt),
  },
  ataque: {
    update: (e, dt) => e.updateAttack(dt),
  },
  retroceso: {
    update(e, dt) {
      e.brake(24, dt);
      if (e.stunOver()) e.fsm.go('acoso');
    },
  },
  aire: {
    update(e, dt) {
      e.brake(5, dt);
      e.updateAir();
    },
  },
  caido: {
    update(e, dt) {
      e.brake(30, dt);
      if (e.fsm.t >= ticks(650)) e.fsm.go('levanta');
    },
  },
  levanta: {
    update(e, dt) {
      e.brake(40, dt);
      if (e.fsm.t >= ticks(360)) e.fsm.go('acoso');
    },
  },
  aturdido: {
    update(e, dt) {
      e.brake(26, dt);
      if (e.stunOver()) {
        e.recoverGuard();
        e.fsm.go('acoso');
      }
    },
  },
  muerto: { update() {} },
};
