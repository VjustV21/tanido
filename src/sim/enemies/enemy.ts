import { StateMachine, type StateDef } from '../../core/fsm';
import { clamp, copy, dampAngle, distXZ, moveToward, v3, wrapAngle, yawTo, type Vec3 } from '../../core/math';
import { DT, ticks } from '../../core/time';
import { ERUCTO, poisonFor, type Poison } from '../combat/eructo';
import { LAUNCH_THRESHOLD, resolveHit, weightOf, type HitModifiers, type HitResult, type Reaction } from '../combat/damage';
import { overlaps, type Hurtbox } from '../combat/shapes';
import type { HitWindow } from '../combat/types';
import type { CharacterBody } from '../physics';
import type { Simulation } from '../sim';
import type { Zone } from '../level/types';
import { DuelMind, HOP } from './duel';
import { ENEMIES, GLINT_MS, enemyAttackLength, glintAt, type EnemyAttackDef, type EnemyDef, type EnemyId, type Squad } from './defs';

export type EnemyState =
  | 'aparecer'
  | 'acoso'
  | 'ataque'
  | 'retroceso'
  | 'aire'
  | 'arrastrado'
  | 'caido'
  | 'levanta'
  | 'aturdido'
  /** Pano: metido en el suelo hasta la cintura, y en vilo entre sus manos. */
  | 'enterrado'
  | 'agarrado'
  /** Solo jefes: salto para quitarse de encima, cambio de fase y de rodillas a la espera del remate. */
  | 'zafarse'
  | 'rito'
  | 'rendido'
  | 'muerto';

const GRAVITY = 27;
const FLOAT_GRAVITY = 0.32;
const STUN_PARRIED = ticks(1500);
const STUN_BROKEN = ticks(3600);
/** Una parada a quien conserva guardia: abre hueco, pero corto. */
const STUN_SHAKEN = ticks(1100);
/** Desgaste de guardia de una parada. */
const PARRY_WEAR = 75;
const DRAG = ticks(230);
const GUARD_BACK = ticks(4000);
export const MAX_SEALS = 3;
const SEAL_LIFE = ticks(8000);
const SEAL_AGAIN = ticks(420);
const HURT_LIGHT = ticks(420);
const HURT_HEAVY = ticks(620);
/** Tambaleo de los grandes: pierden lo que estaban haciendo, pero poco rato. */
const STAGGER = ticks(520);
const STEADY = 2500;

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
  /** Disparo (contando desde uno) cuyo destello ya ha salido de quien lo lanza. */
  private early = 0;
  private stun = 0;
  /** Sellos de Vigilia, de 0 a 3. Se borran si nadie los renueva. */
  seals = 0;
  private sealLeft = 0;
  private sealBy = -1;
  /** Veneno de Mario, si lo lleva. */
  poison: Poison | null = null;
  /** Va despedido como una bola: daño que reparte y a quién ha dado ya. */
  bowl: { damage: number; done: Set<number> } | null = null;
  /** Sale despedido y no puede dejar la arena: altura del suelo del que salió y último sitio con suelo debajo. */
  flung: Vec3 | null = null;
  private slammed = false;
  private readonly dragTo = v3();
  /** Ticks que le quedan sin poder volver a tambalearse. */
  private steady = 0;
  /** Ticks sin guardia ya de vuelta en la pelea. */
  private openFor = 0;
  private cooldown: number;
  private engage = 0;
  /** Turno concedido fuera de plano, tras un rato sin que nadie ataque. */
  private ambush = false;
  private drift: 1 | -1;
  private ring: number;
  readonly fsm: StateMachine<Enemy, EnemyState>;
  /** Cuántos Mudos llama, si es una campana. */
  readonly calls: number;
  /** Por dónde ronda. */
  zone: Zone;
  /** Solo los duelistas. */
  readonly duel: DuelMind | null;
  /** Se acabó la pelea y sigue ahí, tan tranquilo. */
  tame = false;
  /** Nada lo toca: entrada y cambios de fase. */
  immune = false;
  /** La vida no baja de aquí: cada fase del jefe se pelea entera. */
  hpFloor = 0;
  /** Campana muda del escenario. */
  readonly chime: string | null;
  /** Desfase propio para que el grupo no respire al unísono. */
  readonly seed: number;

  constructor(
    readonly sim: Simulation,
    readonly id: number,
    kind: EnemyId,
    p: Vec3,
    yaw: number,
    readonly body: CharacterBody,
    readonly squad: Squad | null = null,
    readonly waves = false,
    zone: Zone = sim.home,
    chime: string | null = null,
  ) {
    this.def = sim.endless?.toughen(ENEMIES[kind]) ?? ENEMIES[kind];
    this.calls = Object.values(squad ?? {}).reduce((a, n) => a + n, 0);
    this.radius = this.def.radius;
    this.height = this.def.height;
    this.pos = v3(p.x, p.y, p.z);
    this.prevPos = v3(p.x, p.y, p.z);
    this.home = v3(p.x, p.y, p.z);
    this.homeYaw = yaw;
    this.yaw = this.prevYaw = yaw;
    this.hp = this.def.hp;
    this.guard = this.def.guard;
    this.zone = zone;
    this.chime = chime;
    this.duel = this.def.brain === 'duelo' ? new DuelMind() : null;
    this.seed = sim.rng.next();
    this.cooldown = this.def.brain === 'campana' ? 0 : sim.rng.range(10, 70);
    this.drift = sim.rng.sign();
    this.ring = this.pickRing();
    this.fsm = new StateMachine<Enemy, EnemyState>(this, STATES, this.foe ? 'aparecer' : 'acoso');
  }

  /** Mudo que pelea: ni muñeco ni campana. */
  get foe(): boolean {
    return !this.tame && (this.def.brain === 'acoso' || this.def.brain === 'duelo');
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
  /** En vuelo por sus propios medios (no lanzado). */
  get flying(): boolean {
    const s = this.fsm.current;
    return this.def.fly !== undefined && (s === 'acoso' || s === 'ataque' || s === 'aparecer');
  }
  private pickRing(): number {
    const [a, b] = this.def.ring ?? [3.9, 7.5];
    return this.sim.rng.range(a, b);
  }
  get broken(): boolean {
    return this.fsm.current === 'aturdido' || (this.def.guard > 0 && this.guard <= 0);
  }

  /** El tiempo no pasa por él. */
  halt(): void {
    copy(this.prevPos, this.pos);
    this.prevYaw = this.yaw;
  }

  step(scale: number): void {
    copy(this.prevPos, this.pos);
    this.prevYaw = this.yaw;
    if (this.seals > 0 && --this.sealLeft <= 0) this.seals = 0;
    if (this.poison && !this.fester()) return;
    if (this.freeze > 0) {
      this.freeze--;
      return;
    }
    this.sinceHit += scale;
    if (this.float > 0) this.float -= scale;
    if (this.steady > 0) this.steady -= scale;
    this.fsm.update(scale);
    if (this.alive && !this.def.anchored) this.integrate(scale);
    if (this.alive && this.pos.y < this.sim.level.voidY) {
      if (this.def.immortal) this.returnHome();
      else this.die(this.yaw);
    }
  }

  private integrate(scale: number): void {
    const dt = DT * scale;
    if (this.flying) this.hover(scale);
    else if (this.state === 'aire') this.vel.y -= GRAVITY * (this.float > 0 ? FLOAT_GRAVITY : 1) * dt;
    else if (this.state !== 'arrastrado' && this.state !== 'agarrado') this.vel.y -= GRAVITY * dt;
    this.vel.y = Math.max(this.vel.y, -45);
    const loose = this.state === 'aire' || this.state === 'arrastrado' || this.state === 'agarrado' || this.flying;
    if (this.flung) this.corral(dt);
    const snap = !loose && this.vel.y <= 0;
    const m = this.body.move(this.pos, this.vel.x * dt, this.vel.y * dt, this.vel.z * dt, snap);
    this.pos.x += m.dx;
    this.pos.y += m.dy;
    this.pos.z += m.dz;
    this.grounded = m.grounded;
    if (m.grounded && this.vel.y < 0 && this.state !== 'aire') this.vel.y = 0;
  }

  /** Hay suelo de la misma pelea ahí, a la altura del que pisaba. */
  footed(x: number, z: number, y: number): boolean {
    return this.sim.physics.raycast(x, Math.max(this.pos.y, y) + 0.5, z, 0, -1, 0, Math.max(0, this.pos.y - y) + 2.5) !== null;
  }
  /** Quien sale despedido rebota en el borde de la arena, haya o no pared. */
  private corral(dt: number): void {
    const { pos, vel, zone } = this;
    const s = Math.hypot(vel.x, vel.z);
    if (s < 0.5) {
      // Hasta que no se para en el suelo, aunque ya haya caído, puede acabar resbalando fuera.
      if (this.grounded) this.flung = null;
      return;
    }
    const ahead = s * dt + this.radius;
    const [x, z] = [pos.x + (vel.x / s) * ahead, pos.z + (vel.z / s) * ahead];
    const r = Math.hypot(x - zone.x, z - zone.z);
    const [ox, oz] = [(x - zone.x) / (r || 1), (z - zone.z) / (r || 1)];
    const out = vel.x * ox + vel.z * oz;
    if (r > zone.r && out > 0) {
      vel.x -= ox * out * 1.3;
      vel.z -= oz * out * 1.3;
    }
    const last = this.flung!;
    if (!this.footed(pos.x, pos.z, last.y)) {
      // Ya está fuera, por un golpe en el aire o un empujón: vuelve a donde había suelo.
      const [dx, dz] = [last.x - pos.x, last.z - pos.z];
      const d = Math.hypot(dx, dz) || 1;
      vel.x = (dx / d) * 5;
      vel.z = (dz / d) * 5;
      return;
    }
    last.x = pos.x;
    last.z = pos.z;
    if (!this.footed(x, z, last.y)) {
      vel.x *= -0.3;
      vel.z *= -0.3;
    }
  }

  /** Vuelo: busca su altura sobre el suelo; al picar va a por la Tañedora y tarda en remontar. */
  private hover(scale: number): void {
    const l = this.attack?.lunge;
    const t = this.fsm.t;
    if (l?.dive && this.state === 'ataque' && t > ticks(l.from)) {
      const low = this.sim.player.pos.y + 0.35;
      const left = Math.max(1, ticks(l.to) - t + 1) * DT;
      const want = t <= ticks(l.to) ? clamp((low - this.pos.y) / left, -26, 26) : (low - this.pos.y) * 3;
      this.vel.y = want;
      return;
    }
    const under = this.sim.physics.raycast(this.pos.x, this.pos.y + 0.2, this.pos.z, 0, -1, 0, 24);
    const floor = this.sunk ? this.level : under ? this.pos.y + 0.2 - under.dist : this.sim.player.pos.y;
    const goal = floor + this.def.fly! + Math.sin(this.sim.tick * 0.05 + this.seed * 9) * 0.25;
    this.vel.y += (clamp((goal - this.pos.y) * 3.5, -7, 7) - this.vel.y) * 0.14 * scale;
  }

  /** Suelo de la pelea, o el de la Tañedora si ha bajado más. */
  private get level(): number {
    return Math.min(this.zone.y, this.sim.player.pos.y);
  }
  /** La han tirado por el borde y ha remontado el vuelo por debajo del suelo de la pelea. */
  private get sunk(): boolean {
    const { x, y, z } = this.pos;
    if (!this.flying || this.state === 'ataque' || y > this.level + 0.2) return false;
    return y < this.level - 1 || !this.sim.physics.raycast(x, y + 0.2, z, 0, -1, 0, 1.2);
  }
  /** Primero sube y luego vuelve: en línea recta acabaría debajo del suelo, donde nadie la alcanza. */
  private climb(scale: number): void {
    const { x, y, z } = this.pos;
    const roof = this.sim.physics.raycast(x, y + this.height, z, 0, 1, 0, this.level - y + this.def.fly!);
    if (roof) this.steer(yawTo(this.zone, this.pos), this.def.run, scale);
    else this.brake(30, scale);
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
  takeHit(raw: HitWindow, yaw: number, mod: HitModifiers): HitResult {
    const k = this.def.waxen && mod.source === 'devuelto' ? undefined : this.def.stubborn;
    const hit = k === undefined ? raw : { ...raw, guardDamage: raw.guardDamage * k };
    const held = this.state === 'agarrado';
    const buried = this.state === 'enterrado';
    const airborne = this.airborne || held || this.state === 'arrastrado' || this.flying || !this.grounded;
    // Por la espalda el escudo no cuenta, pero sigue siendo pesado: se tambalea, no despega.
    const flank = held || this.def.frontal === true && this.guard > 0 && Math.abs(wrapAngle(yaw + Math.PI - this.yaw)) > 1.75;
    const kept = this.guard;
    const res = resolveHit(
      hit,
      { guard: flank ? 0 : this.guard, broken: this.broken, airborne, anchored: this.def.anchored, weight: weightOf(this.def.mass), steady: this.steady > 0 },
      mod,
    );
    if (flank) {
      res.guardAfter = kept;
      if (res.reaction !== 'nada' && !held) res.reaction = 'retroceso';
    }
    this.sinceHit = 0;
    this.guard = res.guardAfter;
    this.hp -= res.damage;
    if (this.def.immortal) this.hp = Math.max(1, this.hp);
    if (this.hpFloor > 0) this.hp = Math.max(this.hpFloor, this.hp);
    if (this.def.rooted && /^(lanzado|estrellado|arrastrado)$/.test(res.reaction)) res.reaction = 'retroceso';
    if (hit.hurl) res.reaction = this.hurled(res);
    if (this.duel) this.duel.pressed = res.reaction === 'guardia' ? this.duel.pressed + 1 : 0;
    // El acorde de los sellos suena dentro del golpe que los detona: ni lo alarga ni lo acorta.
    this.freeze = mod.source === 'sello' ? Math.max(this.freeze, ticks(hit.hitstop) + 1) : ticks(hit.hitstop) + 1;

    if (this.def.brain === 'campana' || this.state === 'rendido') return res;
    if (this.hp <= 0) return res;

    if (buried && !(hit.lift >= LAUNCH_THRESHOLD)) {
      // Plantado: encaja el golpe sin moverse. Solo lo saca algo que tire de él hacia arriba.
      if (res.reaction === 'rotura') this.sim.emit({ type: 'guardBreak', pos: v3(this.pos.x, this.pos.y + this.height * 0.6, this.pos.z) });
      return res;
    }
    if (hit.bury && !airborne && res.reaction !== 'guardia' && !this.def.anchored && !this.def.rooted && weightOf(this.def.mass) !== 'pesado') {
      if (res.reaction === 'rotura') this.sim.emit({ type: 'guardBreak', pos: v3(this.pos.x, this.pos.y + this.height * 0.6, this.pos.z) });
      this.bury(ticks(hit.bury));
      return res;
    }
    if (buried) this.sim.emit({ type: 'buried', targetId: this.id, on: false, pos: v3(this.pos.x, this.pos.y, this.pos.z) });

    if (res.reaction === 'rotura') {
      if (this.def.frontal) this.sim.debris.burst(this.pos, yaw, 7, ['bronce', 'bronce', 'bronce', 'bronce', 'bronce']);
      this.sim.emit({ type: 'guardBreak', pos: v3(this.pos.x, this.pos.y + this.height * 0.6, this.pos.z) });
      this.push(yaw, hit.push * 0.5);
      this.stunFor(this.def.opening ? ticks(this.def.opening) : STUN_BROKEN);
    } else if (res.reaction === 'guardia' || res.reaction === 'nada') {
      if (res.reaction === 'guardia') this.push(yaw, hit.push * (hit.heft === undefined ? 0.25 : 0.6));
    } else if (res.reaction === 'tambaleo') {
      this.steady = STAGGER + ticks(this.def.steady ?? STEADY);
      this.push(yaw, hit.push);
      this.stun = STAGGER;
      this.interrupt();
      this.fsm.go('retroceso');
    } else if (res.reaction === 'arrastrado') {
      copy(this.dragTo, mod.pullTo ?? this.pos);
      this.interrupt();
      this.fsm.go('arrastrado');
    } else if (res.reaction === 'lanzado' || res.reaction === 'estrellado') {
      this.push(yaw, hit.hurl ? hit.push * (this.def.mass ?? 1) : hit.push);
      this.flung = hit.hurl ? v3(this.sim.player.pos.x, held || airborne ? this.sim.player.pos.y : this.pos.y, this.sim.player.pos.z) : null;
      // Los golpes aéreos sostienen a la víctima; los lanzadores la despegan con su arco completo.
      this.vel.y = airborne ? hit.lift : Math.max(hit.lift, hit.heft ?? 0);
      this.float = airborne && !hit.hurl && hit.lift > 0 && hit.lift < 8 ? ticks(560) : 0;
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
      } else if (hit.stun) {
        this.stunFor(ticks(hit.stun));
      } else {
        this.stun = hit.power === 'ligero' ? HURT_LIGHT : HURT_HEAVY;
        this.interrupt();
        this.fsm.go('retroceso');
      }
    }
    return res;
  }

  /** Un golpe que despide a cualquiera. Un jefe solo da tumbos, y no dos veces seguidas. */
  private hurled(res: HitResult): Reaction {
    if (this.def.anchored || res.reaction === 'nada') return 'nada';
    if (!this.def.rooted) return 'lanzado';
    if (res.reaction === 'rotura' || this.state === 'aturdido') return res.reaction;
    return this.steady <= 0 ? 'tambaleo' : res.guardAfter > 0 ? 'guardia' : 'nada';
  }
  private bury(n: number): void {
    this.interrupt();
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.stun = n;
    this.fsm.go('enterrado');
    this.sim.emit({ type: 'buried', targetId: this.id, on: true, pos: v3(this.pos.x, this.pos.y, this.pos.z) });
  }
  updateBuried(scale: number): void {
    this.brake(60, scale);
    // Si el suelo se va, no hay nada que lo sujete.
    const out = this.stunOver();
    if (!out && (this.grounded || this.fsm.t < 4)) return;
    this.recoverGuard();
    this.sim.emit({ type: 'buried', targetId: this.id, on: false, pos: v3(this.pos.x, this.pos.y, this.pos.z) });
    this.fsm.go(out ? 'levanta' : 'aire');
  }
  /** Pano se lo lleva en las manos. */
  seize(): void {
    if (this.state === 'enterrado') this.sim.emit({ type: 'buried', targetId: this.id, on: false, pos: v3(this.pos.x, this.pos.y, this.pos.z) });
    this.interrupt();
    this.vel.x = this.vel.y = this.vel.z = 0;
    copy(this.dragTo, this.pos);
    this.fsm.go('agarrado');
  }
  /** Dónde lo sostiene en este tick. */
  carryTo(p: Vec3): void {
    copy(this.dragTo, p);
  }
  updateHeld(scale: number): void {
    // Va por el mismo camino que cualquiera: ni atraviesa muros ni se queda dentro de ellos.
    const k = 1 / (DT * scale);
    this.vel.x = clamp((this.dragTo.x - this.pos.x) * k, -40, 40);
    this.vel.y = clamp((this.dragTo.y - this.pos.y) * k, -40, 40);
    this.vel.z = clamp((this.dragTo.z - this.pos.z) * k, -40, 40);
    if (this.sim.player.carried === this) return;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.slammed = false;
    this.grounded = false;
    this.fsm.go('aire');
  }
  /** El rugido lo arrastra, sin tirarlo por ningún borde. */
  lure(yaw: number, speed: number, stun: number): void {
    if (this.state === 'enterrado' || this.state === 'agarrado' || this.state === 'aire') return;
    if (this.state !== 'aturdido' || this.stun - this.fsm.t < stun) this.stunFor(stun);
    const s = this.footed(this.pos.x + Math.sin(yaw) * (this.radius + 0.4), this.pos.z + Math.cos(yaw) * (this.radius + 0.4), this.sim.player.pos.y) ? speed : 0;
    this.vel.x = Math.sin(yaw) * s;
    this.vel.z = Math.cos(yaw) * s;
  }

  /** Zarpazo de un gato que lleva encima: duele, pero no interrumpe ni remata. */
  scratch(damage: number): void {
    this.sinceHit = 0;
    this.hp = Math.max(Math.min(this.hp, Math.max(1, this.hpFloor)), this.hp - damage);
  }
  /** Lo que pesan los gatos colgados: de 1 (ninguno) a 0,3. No toca los tiempos de sus golpes, para que se lean igual. */
  private get burden(): number {
    return Math.max(0.3, 1 - 0.2 * this.sim.cats.on(this));
  }

  /** Paso que lleva: los gatos y el veneno lo frenan. Tampoco toca los tiempos. */
  private get pace(): number {
    return this.burden * (this.poison && this.def.rank !== 'jefe' ? ERUCTO.poison.pace : 1);
  }

  /** La nube lo alcanza: lo aparta y lo marea. Un jefe aguanta de pie; quien ya está indefenso, sigue estándolo. */
  gas(yaw: number, speed: number, stun: number): void {
    if (!this.def.anchored) this.push(yaw, speed);
    if (this.def.rank === 'jefe' || this.state === 'aire') return;
    if (this.state === 'caido') this.fsm.t = 0;
    else if (this.state !== 'aturdido' || this.stun - this.fsm.t < stun) this.stunFor(stun);
  }
  /** Los arañazos que llevara se los queda el veneno. */
  infect(charge: number): void {
    this.poison = poisonFor(this.def.hp, this.def.rank ?? 'ligero', this.seals, charge, this.poison);
    this.seals = 0;
  }
  /** Un tick de veneno. `false` si lo ha matado. */
  private fester(): boolean {
    const p = this.poison!;
    p.left--;
    if (p.left % ticks(ERUCTO.poison.every) === 0 && !this.immune && this.state !== 'rendido') {
      // El umbral de fase de un jefe y los muñecos inmortales aguantan, como con cualquier golpe.
      const floor = Math.min(this.hp, this.def.immortal ? Math.max(1, this.hpFloor) : this.hpFloor);
      this.hp = Math.max(floor, this.hp - p.each);
      // Los errores de redondeo no dejan a nadie vivo con una milésima.
      if (this.hp < 1e-6) this.hp = 0;
      this.sinceHit = 0;
      this.sim.sicken(this, p.each);
    }
    if (p.left <= 0) this.poison = null;
    return this.alive;
  }

  /** Un ataque deja un sello. Una nota larga vuelve a sellar pasado un rato. */
  addSeal(serial: number, max = MAX_SEALS): boolean {
    if (serial === this.sealBy && SEAL_LIFE - this.sealLeft < SEAL_AGAIN && this.seals > 0) return false;
    this.sealBy = serial;
    this.sealLeft = SEAL_LIFE;
    if (this.seals >= max) return false;
    this.seals++;
    return true;
  }

  private push(yaw: number, speed: number): void {
    const v = speed / (this.def.mass ?? 1);
    this.vel.x = Math.sin(yaw) * v;
    this.vel.z = Math.cos(yaw) * v;
  }

  /** Suelta el turno de ataque y olvida el golpe en curso. */
  interrupt(): void {
    this.early = 0;
    // Quien ha llegado a atacar descansa más que quien ha sido interrumpido: el grupo no se apaga.
    const rested = this.state === 'ataque' && this.attack !== null && this.fsm.t > ticks(this.attack.windup);
    this.attack = null;
    this.engage = 0;
    this.sim.director.release(this.id);
    this.duel?.rest(this);
    this.cooldown = (rested ? this.sim.rng.range(45, 100) : this.sim.rng.range(8, 34)) * this.sim.director.rules.patience;
  }

  parried(yaw: number): void {
    this.interrupt();
    if (!this.def.anchored) this.push(yaw, 5);
    this.guard = Math.max(0, this.guard - PARRY_WEAR);
    if (this.duel && this.guard <= 0) {
      // La última parada le vence la guardia: es la recompensa, así que abre tanto como romperla.
      this.sim.emit({ type: 'guardBreak', pos: v3(this.pos.x, this.pos.y + this.height * 0.6, this.pos.z) });
      return this.stunFor(this.def.opening ? ticks(this.def.opening) : STUN_BROKEN);
    }
    this.stunFor(this.guard > 0 ? STUN_SHAKEN : STUN_PARRIED);
  }

  /** Un ovillo: lo suelta todo y se tumba panza arriba. */
  play(): void {
    if (this.immune || this.state === 'rendido' || this.state === 'aturdido') return;
    this.guard = 0;
    this.sim.emit({ type: 'belly', pos: v3(this.pos.x, this.pos.y + this.height * 0.6, this.pos.z) });
    this.stunFor(ticks(this.def.opening ?? 2500));
  }

  /** Deslumbrado, o con todo abierto: se queda sin hacer nada este rato. */
  daze(n: number): void {
    if (!this.immune && this.alive && this.state !== 'rendido') this.stunFor(n);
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
    if (this.duel) return this.duel.think(this, scale);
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
    if (this.cooldown > 0) return;
    this.cooldown = ticks(1500);
    if (this.waves) this.sim.waves.start();
    if (this.squad) this.sim.summon(this.squad);
    if (this.chime) this.sim.region?.ringChime(this.chime);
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
    const { player: p, director, rng } = this.sim;
    const { zone } = this;
    const d = distXZ(this.pos, p.pos);
    this.face(yawTo(this.pos, p.pos), 9, scale);
    if (this.sim.debug.freezeAi || !p.alive) {
      director.release(this.id);
      this.brake(30, scale);
      return;
    }
    if (this.sunk) {
      director.release(this.id);
      return this.climb(scale);
    }

    if (this.def.guard > 0 && this.guard <= 0 && (this.openFor += scale) > GUARD_BACK) this.recoverGuard();

    if (director.has(this.id)) {
      this.engage += scale;
      const atk = this.attack ?? this.chooseAttack(d);
      this.attack = atk;
      const level_ = this.def.fly !== undefined || Math.abs(p.pos.y - this.pos.y) < (atk.shot ? 9 : 2.6);
      if (d <= atk.range && level_ && (!atk.shot || this.clearShot())) {
        const fair = this.ambush || this.sim.inView(this.pos);
        const travel = atk.shot ? (d / atk.shot.speed) * 1000 : 0;
        if (fair && director.reserve(this.id, atk.strikes.map((s) => ({ from: s.from + travel })))) return this.beginAttack(atk);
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
    this.cooldown -= scale * this.burden;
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
      this.ring = this.pickRing();
    }

    const around = yawTo(p.pos, this.pos);
    // Fuera de plano rodea deprisa hacia el lado visible: presiona, pero no a traición.
    if (!seen) this.drift = wrapAngle(this.sim.viewYaw - around) > 0 ? 1 : -1;
    const a = around + this.drift * (seen ? 0.35 : 0.6);
    let tx = p.pos.x + Math.sin(a) * this.ring;
    let tz = p.pos.z + Math.cos(a) * this.ring;
    const r = Math.hypot(tx - zone.x, tz - zone.z);
    if (r > zone.r) {
      tx = zone.x + (tx - zone.x) * (zone.r / r);
      tz = zone.z + (tz - zone.z) * (zone.r / r);
    }
    const gap = Math.hypot(tx - this.pos.x, tz - this.pos.z);
    const crowded = this.def.ranged === true && d < this.ring - 2.5;
    const speed = crowded || d > this.ring + 3 ? this.def.run : seen ? this.def.walk : this.def.run * 0.75;
    this.steer(Math.atan2(tx - this.pos.x, tz - this.pos.z), Math.min(speed, gap * 2.5), scale);
  }

  private chooseAttack(d: number): EnemyAttackDef {
    const { rng } = this.sim;
    // Desde fuera del alcance del martillo, sobre todo salta: es la respuesta a quien solo machaca.
    const far = this.def.attacks.filter((a) => a.minRange !== undefined && d > a.minRange);
    if (far.length && rng.next() < 0.8) return rng.pick(far);
    const near = this.def.attacks.filter((a) => a.minRange === undefined);
    let r = rng.next() * near.reduce((n, a) => n + (a.weight ?? 1), 0);
    for (const a of near) if ((r -= a.weight ?? 1) <= 0) return a;
    return near[0]!;
  }

  /** De la mano al pecho de la Tañedora sin columnas por medio. */
  private clearShot(): boolean {
    const p = this.sim.player.pos;
    const m = this.muzzle();
    const dx = p.x - m.x;
    const dy = p.y + 1.1 - m.y;
    const dz = p.z - m.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    return this.sim.physics.raycast(m.x, m.y, m.z, dx / len, dy / len, dz / len, len) === null;
  }
  private muzzle(): Vec3 {
    return v3(this.pos.x + Math.sin(this.yaw) * 0.6, this.pos.y + this.height * 0.85, this.pos.z + Math.cos(this.yaw) * 0.6);
  }

  steer(yaw: number, speed: number, scale: number): void {
    speed *= this.pace * (this.sim.endless?.hurry ?? 1);
    const acc = 38 * DT * scale;
    this.vel.x = moveToward(this.vel.x, Math.sin(yaw) * speed, acc);
    this.vel.z = moveToward(this.vel.z, Math.cos(yaw) * speed, acc);
  }

  beginAttack(atk: EnemyAttackDef): void {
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
    if (next && !atk.shot && !atk.rain && t >= ticks(glintAt(atk, this.glinted))) {
      this.glinted++;
      this.sim.emit({
        type: 'glint',
        enemyId: this.id,
        pos: v3(this.pos.x, this.pos.y + this.height * 0.85, this.pos.z),
        parryable: atk.parryable,
      });
    }

    // De cerca, la gota tarda menos en llegar que el aviso: el destello sale de quien la lanza, antes de soltarla.
    if (next && atk.shot && this.duel) {
      const fly = Math.max(0, Math.hypot(distXZ(this.pos, p.pos) - 0.6, this.height * 0.5) - 0.8) / atk.shot.speed;
      if (fly * 1000 < GLINT_MS && t >= ticks(next.from - GLINT_MS + fly * 1000)) {
        this.glinted++;
        this.early = this.glinted;
        this.sim.emit({ type: 'glint', enemyId: this.id, pos: v3(this.pos.x, this.pos.y + this.height * 0.85, this.pos.z), parryable: true });
      } else if (t > ticks(next.from)) this.glinted++;
    }

    const l = atk.lunge;
    if (l && t > ticks(l.from) && t <= ticks(l.to)) {
      // Llega al jugador, no lo atraviesa.
      const reach = clamp(distXZ(this.pos, p.pos) - 1.1, 0, l.dist) * this.pace;
      const speed = Math.min(l.dist / ((l.to - l.from) / 1000), reach / (DT * (l.timed ? Math.max(1, ticks(l.to) - t + 1) : 3)));
      this.vel.x = Math.sin(this.yaw) * speed;
      this.vel.z = Math.cos(this.yaw) * speed;
    } else {
      this.brake(45, scale);
    }

    for (let i = this.strikeDone; i < atk.strikes.length; i++) {
      const s = atk.strikes[i]!;
      if (t <= ticks(s.from)) break;
      if (t - scale <= ticks(s.from)) {
        this.sim.emit({ type: 'enemySwing', pos: v3(this.pos.x, this.pos.y + 1, this.pos.z) });
        if (atk.shock) this.sim.emit({ type: 'enemyShock', pos: v3(this.pos.x, this.pos.y, this.pos.z), radius: atk.shock });
        if (atk.ring) this.sim.rings.cast(this, atk.ring.speed, atk.ring.max, atk.ring.damage);
        if (atk.shot) {
          const at = v3(p.pos.x, p.pos.y + 1.05, p.pos.z);
          const { fan = 1, spread = 0 } = atk.shot;
          for (let k = 0; k < fan; k++) this.sim.projectiles.fire(this, this.muzzle(), at, atk.shot.speed, atk.shot.radius, s.damage, s.push, ((k - (fan - 1) / 2) * spread * Math.PI) / 180, this.early === i + 1);
        }
        if (atk.pool) this.sim.wax.pour(v3(this.pos.x + Math.sin(this.yaw) * atk.pool.ahead, this.pos.y, this.pos.z + Math.cos(this.yaw) * atk.pool.ahead), atk.pool.r);
        if (atk.rain) this.rain(atk.rain);
      }
      if (atk.shot || atk.rain) {
        this.strikeDone = i + 1;
        break;
      }
      if (t - scale > ticks(s.to)) {
        this.strikeDone = i + 1;
        continue;
      }
      if (p.hurtboxes().some((h) => overlaps(s.shape, this.pos, this.yaw, h))) {
        this.strikeDone = i + 1;
        const parry = p.receive(this, s.damage, s.push, atk.parryable) === 'parada';
        if (parry) {
          this.parried(yawTo(p.pos, this.pos));
          this.freeze = ticks(130);
        }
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

  /** El primero, donde está quien juega; los demás, alrededor y sin salirse de la zona. */
  private rain(r: NonNullable<EnemyAttackDef['rain']>): void {
    const { player: p, rng, wax } = this.sim;
    const turn = rng.range(0, Math.PI * 2);
    for (let i = 0; i < r.n; i++) {
      const a = turn + i * 2.4;
      const d = i ? r.spread * Math.sqrt(i / (r.n - 1)) : 0;
      const at = v3(p.pos.x + Math.sin(a) * d, this.zone.y, p.pos.z + Math.cos(a) * d);
      const out = distXZ(at, this.zone);
      if (out > this.zone.r - 0.5) (at.x = this.zone.x + ((at.x - this.zone.x) * (this.zone.r - 0.5)) / out), (at.z = this.zone.z + ((at.z - this.zone.z) * (this.zone.r - 0.5)) / out);
      wax.drop(this, at, r.radius, ticks(r.delay + i * r.every), r.damage);
    }
  }

  updateDrag(scale: number): void {
    const left = (DRAG - this.fsm.t) * DT;
    if (left > 0) {
      const k = 1 / Math.max(left, DT * scale);
      this.vel.x = (this.dragTo.x - this.pos.x) * k;
      this.vel.y = (this.dragTo.y - this.pos.y) * k;
      this.vel.z = (this.dragTo.z - this.pos.z) * k;
      return;
    }
    this.vel.x = this.vel.y = this.vel.z = 0;
    if (this.grounded || this.def.anchored) {
      this.stun = HURT_HEAVY;
      this.fsm.go('retroceso');
      return;
    }
    // Arrastrado por el aire: se queda flotando a mano para seguir el combo.
    this.vel.y = 3;
    this.float = ticks(620);
    this.slammed = false;
    this.fsm.go('aire');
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

  /** Tambaleándose por un golpe de mucho peso: 0..1 de lo que lleva; `null` si no. */
  get reeling(): number | null {
    return this.fsm.current === 'retroceso' && this.stun === STAGGER ? Math.min(1, this.fsm.t / STAGGER) : null;
  }
  stunOver(): boolean {
    return this.fsm.t >= this.stun;
  }
  recoverGuard(): void {
    // Un escudo partido no vuelve; una guardia de cuerpo, sí.
    if (this.guard <= 0 && !this.def.frontal) this.guard = this.def.guard;
    this.openFor = 0;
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
  arrastrado: {
    update: (e, dt) => e.updateDrag(dt),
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
  enterrado: { update: (e, dt) => e.updateBuried(dt) },
  agarrado: { update: (e, dt) => e.updateHeld(dt) },
  zafarse: {
    update(e, dt) {
      const k = e.fsm.t / HOP;
      const s = k < 0.75 ? 13 * (1 - k) : 0;
      e.vel.x = Math.sin(e.duel!.hopYaw) * s;
      e.vel.z = Math.cos(e.duel!.hopYaw) * s;
      e.face(yawTo(e.pos, e.sim.player.pos), 14, dt);
      if (k >= 1) e.fsm.go('acoso');
    },
  },
  // De estos dos sale cuando lo dice el combate del jefe (`boss.ts`).
  rito: { update: (e, dt) => e.brake(40, dt) },
  rendido: { update: (e, dt) => e.brake(40, dt) },
  muerto: { update() {} },
};
