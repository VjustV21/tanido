import { StateMachine, type StateDef } from '../../core/fsm';
import {
  DEG,
  clamp,
  copy,
  dampAngle,
  distXZ,
  lerp,
  lerpAngle,
  moveToward,
  v3,
  wrapAngle,
  yawTo,
  type Vec3,
} from '../../core/math';
import { DT, ticks } from '../../core/time';
import { Act, NO_INPUT, type ActionName, type InputFrame } from '../../input/actions';
import { InputBuffer } from '../../input/buffer';
import { handlingOf, otherWeapon, type Handling } from '../characters';
import { WEAPONS, attackById } from '../combat/arsenal';
import { canCancel, nextAttackId, type AttackButton } from '../combat/cancel';
import { healFor } from '../combat/damage';
import {
  COUNTER_MS,
  PARRY_MS,
  PARRY_RECOVERY_MS,
  SLOW_MS,
  parryActive,
  resolveIncoming,
  type Incoming,
} from '../combat/defense';
import { ERUCTO } from '../combat/eructo';
import { OSO } from '../combat/oso';
import { FRENETISMO } from '../combat/frenetismo';
import { LLUVIA } from '../combat/lluvia';
import { overlaps, type Hurtbox } from '../combat/shapes';
import { TAMBOR, VAINA } from '../combat/tambor';
import { attackLength, type AttackDef, type HitWindow, type WeaponId } from '../combat/types';
import type { Enemy } from '../enemies/enemy';
import type { CharacterBody } from '../physics';
import type { Simulation } from '../sim';
import { LOCK_BREAK, cycleTarget, hookCandidate, lockCandidate, softTarget } from './targeting';

export type PlayerState = 'suelo' | 'aire' | 'esquiva' | 'ataque' | 'parada' | 'herida' | 'pared' | 'gancho' | 'eructo' | 'rugido' | 'frenetismo' | 'final' | 'solo' | 'muerta';

/** Sensación de movimiento. Metros y segundos. El peso de cada personaje, en `characters.ts`, lo modula. */
export const MOVE = {
  run: 8.8,
  sprint: 12,
  accel: 95,
  brake: 75,
  airAccel: 46,
  gravity: 33,
  fallGravity: 41,
  maxFall: 34,
  jump: 12,
  doubleJump: 11.2,
  stomp: 11.5,
  coyote: ticks(110),
  wallSpeed: 11,
  wallTime: ticks(950),
  wallJumpUp: 11.5,
  wallJumpOut: 8,
} as const;

const MAX_HP = 100;
const RESPAWN = ticks(1700);
const HURT = ticks(330);
const HURT_ESCAPE = ticks(120);
const COMBO_MEMORY = ticks(320);
/** Distancia que deja al objetivo al terminar un avance: el martillo pega con la cabeza. */
const STANDOFF = 1.25;
/** Arrancado del suelo, el lanzamiento duele más: a él y a quien se lo lleve por delante. */
export const DUG_BONUS = 1.7;

/** Gancho: tiempo que tarda la cuerda en llegar. Al morder decide si atrae o si vuelas. */
const HOOK_CAST = ticks(150);
const HOOK_FAIL = ticks(300);
const HOOK_SPEED = 34;
/** Quien aparece en vez de volar cruza todo el camino en unos pocos ticks. */
const HOOK_BLINK = 240;
const BLINK_JUMP = 10.6;
const HOOK_MAX = ticks(800);
const HOOK_REST = ticks(260);
const HOOK_HIT: HitWindow = {
  shape: { kind: 'sphere', radius: 0, offset: [0, 0, 0] }, damage: 6, guardDamage: 0, hitstop: 40, power: 'ligero', push: 0, lift: 0, pull: 1.6,
};

export interface Hook {
  enemy: Enemy | null;
  /** Argolla del escenario, si no es un enemigo. */
  anchor: Vec3 | null;
  mode: 'lanzar' | 'ir' | 'fallo';
}

export class Player implements Hurtbox {
  readonly pos: Vec3;
  readonly prevPos: Vec3;
  readonly vel = v3();
  readonly maxHp = MAX_HP;
  yaw: number;
  prevYaw: number;
  hp = MAX_HP;
  grounded = true;
  freeze = 0;
  invuln = 0;
  /** Ticks restantes para lanzar la Contracampana tras una parada. */
  counter = 0;
  sprint = false;
  input: InputFrame = NO_INPUT;
  readonly buffer = new InputBuffer();
  readonly fsm: StateMachine<Player, PlayerState>;

  weapon: WeaponId;
  /** Ha cambiado de arma durante el ataque en curso: la recuperación se puede cortar. */
  private swapped = false;
  hook: Hook | null = null;
  /** A quién lleva en las manos, y si lo ha arrancado del suelo. */
  carried: Enemy | null = null;
  private dug = false;
  /** Argolla de la que acaba de salir despedida: no vuelve a morder hasta pisar suelo o pared. */
  spent: Vec3 | null = null;
  private hookRest = 0;
  attack: AttackDef | null = null;
  attackButton: AttackButton = 'light';
  /** Número de ataque: cambia en cada arranque para que el dibujo sepa que empieza otro. */
  attackSerial = 0;
  connected = false;
  charge = 0;
  private chargeT = 0;
  /** Está frenando el ataque en la pose de carga en este tick. */
  private charging = false;
  /** Ticks que lleva sosteniendo el ataque, y largo del rayo hasta lo que lo tape. */
  sustained = 0;
  beam = 0;
  /** Objetivo del último ataque. La cámara lo encuadra en los combos aéreos. */
  target: Enemy | null = null;
  private readonly hitSets: Set<number>[] = [];
  private lungeSpeed = 0;
  private aimYaw = 0;
  private memory: { def: AttackDef; ttl: number } | null = null;
  private dodgeAge = 9999;
  dodgeYaw = 0;
  private readonly dodgeOrigin = v3();
  private airJumps = 1;
  private airDodged = false;
  private airLauncher = false;
  private airT = 0;
  private fallSpeed = 0;
  /** Metros recorridos de verdad en el último tick. */
  private moved = 0;
  wallSide: 1 | -1 = 1;
  private readonly wallN = v3();
  private wallCooldown = 0;
  lock: Enemy | null = null;
  /** Último atacante parado: objetivo natural del contraataque. */
  private parriedBy: Enemy | null = null;
  /** Balas en el tambor, ticks que faltan para recargarlo y ticks desde el último tiro. */
  ammo: number = TAMBOR.size;
  reloading = 0;
  sinceShot = 9999;
  /** Tiene la hoja de Penúltima fuera de la vaina, y ticks de calma con ella fuera. */
  blade = false;
  private calm = 0;
  /** Ha soltado la carga en el momento justo. */
  just = false;
  private readonly hookFrom = v3();

  constructor(
    readonly sim: Simulation,
    readonly body: CharacterBody,
    readonly radius: number,
    readonly height: number,
  ) {
    const s = sim.level.spawn;
    this.weapon = sim.character.weapons[0];
    this.pos = v3(s.x, s.y, s.z);
    this.prevPos = v3(s.x, s.y, s.z);
    this.yaw = this.prevYaw = s.yaw;
    this.fsm = new StateMachine<Player, PlayerState>(this, STATES, 'suelo');
  }

  get state(): PlayerState {
    return this.fsm.current;
  }
  get alive(): boolean {
    return this.fsm.current !== 'muerta';
  }
  get stick(): number {
    return Math.hypot(this.input.mx, this.input.mz);
  }
  get speed(): number {
    return Math.hypot(this.vel.x, this.vel.z);
  }

  get handling(): Handling {
    const h = handlingOf(this.sim.character, this.weapon);
    const k = this.drag;
    return k === 1 ? h : { ...h, speed: h.speed * k };
  }
  /** Lo que le frenan el oso, en el suelo y en el aire, y la cera que pisa. */
  get drag(): number {
    return (this.sim.bear.on ? OSO.speed : 1) * (this.grounded ? this.sim.wax.grip(this.pos) : 1);
  }

  /** Mientras dispara y un poco después, no baja el arma. */
  get aiming(): boolean {
    return this.sinceShot < ticks(TAMBOR.aim);
  }
  /** Cuánto lleva de envainar: 0 con la hoja fuera, 1 con la vaina cerrada. */
  get sheathing(): number {
    if (!this.blade) return 1;
    if (this.state === 'final') return clamp((this.fsm.t - ticks(FRENETISMO.finale.strike - VAINA.slide)) / ticks(VAINA.slide), 0, 1);
    const at = this.state === 'ataque' ? this.attack?.sheathe : VAINA.idle;
    if (at === undefined) return 0;
    return clamp(((this.state === 'ataque' ? this.fsm.t : this.calm) - ticks(at - VAINA.slide)) / ticks(VAINA.slide), 0, 1);
  }

  /** Mientras dura la ventana perfecta también cuenta el sitio desde el que se esquivó. */
  hurtboxes(): Hurtbox[] {
    if (this.state !== 'esquiva' || this.fsm.t >= ticks(150)) return [this];
    return [this, { pos: this.dodgeOrigin, radius: this.radius, height: this.height }];
  }

  /** Ticks en los que está a lo suyo y no atiende a los mandos: solo en el remate de un capítulo. */
  rapt = 0;

  step(input: InputFrame): void {
    if (this.rapt > 0 && this.rapt--) input = { ...input, mx: 0, mz: 0, pressed: 0, held: 0 };
    this.input = input;
    copy(this.prevPos, this.pos);
    this.prevYaw = this.yaw;
    this.buffer.press(input.pressed);
    this.updateLock(input);
    // Ni el arma ni el Repique esperan turno: salen incluso en pleno hitstop.
    if (this.alive && !CEREMONY.has(this.state) && input.pressed & Act.swap) this.swapWeapon();
    if (this.alive && input.pressed & Act.burst) this.sim.toggleRepique();
    if (this.freeze > 0) {
      // La esquiva manda incluso sobre el hitstop: se nota el golpe, pero no roba el control.
      const { thaw } = this.sim.character;
      const out = this.buffer.has('dodge') || (thaw.parry && this.buffer.has('parry'));
      if (out && this.freeze <= ticks(thaw.ms)) this.freeze = 0;
      else this.freeze--;
      if (this.freeze > 0) return;
    }
    if (this.invuln > 0) this.invuln--;
    if (this.counter > 0 && this.state !== 'ataque') this.counter--;
    if (this.wallCooldown > 0) this.wallCooldown--;
    if (this.hookRest > 0) this.hookRest--;
    if (this.memory && this.state !== 'ataque' && --this.memory.ttl <= 0) this.memory = null;
    this.dodgeAge++;
    this.fsm.update(1);
    const haste = (this.sim.oni.on ? FRENETISMO.haste - 1 : 0) + (this.sim.endless?.kit.haste ?? 0);
    if (haste > 0 && this.state === 'ataque') this.hurry(haste);
    this.tend();
    this.integrate();
    this.buffer.tick();
    if (this.pos.y < this.sim.level.voidY && this.alive) this.sim.respawnPlayer(false);
  }

  /** Ataca más deprisa, con el Oni o con ciertas mejoras: de vez en cuando, un tick de más. */
  private hurry(more: number): void {
    this.rush += more;
    if (this.rush < 1 - 1e-9) return;
    this.rush -= 1;
    if (this.freeze === 0) this.fsm.update(1);
  }
  private rush = 0;

  /** El tambor se llena solo y la hoja vuelve a su vaina cuando no hay prisa. */
  private tend(): void {
    this.sinceShot++;
    if (this.reloading > 0) {
      if (this.state === 'esquiva' || --this.reloading > 0) return;
      this.ammo = TAMBOR.size;
      this.sim.emit({ type: 'reload', on: false });
    } else if (this.ammo === 0 || (this.ammo < TAMBOR.size && this.sinceShot >= ticks(TAMBOR.idle))) {
      this.reloading = ticks(TAMBOR.reload);
      this.sim.emit({ type: 'reload', on: true });
    }
    if (this.blade && this.state !== 'ataque' && this.state !== 'final' && ++this.calm >= ticks(VAINA.idle)) this.sheathe();
  }

  /** Cierra la vaina: todos los ecos estallan. */
  sheathe(): void {
    if (!this.blade) return;
    this.blade = false;
    this.sim.emit({ type: 'sheathe', echoes: this.sim.burstEchoes() });
  }

  /** Gasta una bala. Devuelve si era la última. */
  private spend(def: AttackDef): boolean {
    const last = def.ammo !== undefined && this.ammo === 1;
    if (def.ammo) this.ammo -= def.ammo;
    this.sinceShot = this.reloading = 0;
    this.sim.emit({ type: 'gunshot', pos: v3(this.pos.x, this.pos.y + 1.35, this.pos.z), yaw: this.yaw, attack: def.id, left: this.ammo, last });
    return last;
  }

  private integrate(): void {
    const snap = this.grounded && this.vel.y <= 0;
    this.fallSpeed = -this.vel.y;
    const m = this.body.move(this.pos, this.vel.x * DT, this.vel.y * DT, this.vel.z * DT, snap);
    this.pos.x += m.dx;
    this.pos.y += m.dy;
    this.pos.z += m.dz;
    this.moved = Math.hypot(m.dx, m.dy, m.dz);
    // Techo: sin esto se queda pegada hasta que la gravedad vence al impulso.
    if (this.vel.y > 1 && m.dy < this.vel.y * DT * 0.2) this.vel.y = 0;
    const was = this.grounded;
    this.grounded = m.grounded && this.vel.y <= 0.01;
    if (this.grounded) {
      this.vel.y = 0;
      this.airT = 0;
      if (!was) this.touchDown();
    } else {
      this.airT++;
    }
  }

  private touchDown(): void {
    this.spent = null;
    this.refreshAir();
    this.sim.emit({ type: 'land', pos: v3(this.pos.x, this.pos.y, this.pos.z), speed: this.fallSpeed, load: this.handling.load });
  }

  /** Recupera saltos y recursos aéreos: al tocar suelo, pared o cabeza enemiga. */
  refreshAir(): void {
    this.airJumps = 1 + (this.sim.endless?.kit.jumps ?? 0);
    this.airDodged = false;
    this.airLauncher = false;
  }

  // --- Fijado -------------------------------------------------------------

  private updateLock(input: InputFrame): void {
    const { enemies } = this.sim;
    if (input.pressed & Act.lock) {
      this.lock = this.lock ? null : lockCandidate(this.pos, input.camYaw, enemies);
    }
    if (!this.lock) return;
    if (!this.lock.alive) {
      // Muere el objetivo: salta al siguiente enemigo de verdad, no a un muñeco.
      this.lock = lockCandidate(this.pos, input.camYaw, enemies.filter((e) => e.foe));
    } else if (distXZ(this.pos, this.lock.pos) > LOCK_BREAK) {
      this.lock = null;
    } else if (input.pressed & Act.targetNext) {
      this.lock = cycleTarget(this.pos, this.lock, 1, enemies);
    } else if (input.pressed & Act.targetPrev) {
      this.lock = cycleTarget(this.pos, this.lock, -1, enemies);
    }
  }

  // --- Movimiento ---------------------------------------------------------

  /** Carrera por el suelo, con el peso de lo que lleve en las manos. */
  run(): void {
    const h = this.handling;
    this.runMove((this.sprint ? MOVE.sprint : MOVE.run) * h.speed, MOVE.accel * h.start, 20 * h.turn, MOVE.brake * h.stop);
  }

  runMove(max: number, accel: number, turn: number, brake: number = MOVE.brake): void {
    const { mx, mz } = this.input;
    if (this.stick > 0.12) {
      this.vel.x = moveToward(this.vel.x, mx * max, accel * DT * (0.35 + Math.abs(mx)));
      this.vel.z = moveToward(this.vel.z, mz * max, accel * DT * (0.35 + Math.abs(mz)));
      this.yaw = wrapAngle(dampAngle(this.yaw, Math.atan2(mx, mz), turn, DT));
    } else {
      this.brake(brake);
      this.sprint = false;
    }
  }

  brake(rate: number): void {
    const s = this.speed;
    if (s < 1e-4) return;
    const k = Math.max(0, s - rate * DT) / s;
    this.vel.x *= k;
    this.vel.z *= k;
  }

  fall(scale = 1): void {
    const g = this.vel.y < 0 ? MOVE.fallGravity : MOVE.gravity;
    this.vel.y = Math.max(this.vel.y - g * scale * DT, -MOVE.maxFall);
  }

  /** El aire caliente se lo lleva hacia arriba. */
  soar(speed: number): void {
    this.grounded = false;
    this.airT = 999;
    this.vel.y = speed;
    this.refreshAir();
    if (this.state !== 'aire') this.fsm.go('aire');
  }

  private stompTarget(): Enemy | null {
    if (this.grounded) return null;
    for (const e of this.sim.enemies) {
      if (!e.alive) continue;
      const dy = this.pos.y - e.pos.y;
      if (distXZ(this.pos, e.pos) < 1.7 && dy > -1.2 && dy < e.height + 0.9) return e;
    }
    return null;
  }

  private canJump(): boolean {
    return this.grounded || this.airT <= MOVE.coyote || this.airJumps > 0 || this.stompTarget() !== null;
  }

  private jump(): void {
    let kind: 'suelo' | 'doble' | 'pisotón' = 'suelo';
    if (this.grounded || (this.airT <= MOVE.coyote && this.vel.y <= 0)) {
      this.vel.y = MOVE.jump;
      this.springOff();
    } else if (this.stompTarget()) {
      kind = 'pisotón';
      this.vel.y = MOVE.stomp;
      this.refreshAir();
    } else {
      kind = 'doble';
      this.airJumps--;
      this.vel.y = MOVE.doubleJump;
      // El doble salto redirige: no arrastra la inercia contraria.
      if (this.stick > 0.3) {
        const s = Math.max(this.speed, MOVE.run * 0.8 * this.drag);
        this.vel.x = this.input.mx * s;
        this.vel.z = this.input.mz * s;
      }
    }
    this.grounded = false;
    this.airT = 999;
    this.memory = null;
    this.sim.emit({ type: 'jump', pos: v3(this.pos.x, this.pos.y, this.pos.z), kind });
    this.fsm.go('aire');
  }

  /** Quien corre más lento por llevar peso lo compensa al saltar: todos llegan a los mismos sitios. */
  private springOff(): void {
    const { speed } = handlingOf(this.sim.character, this.weapon);
    if (speed >= 1 || this.stick < 0.3) return;
    const k = Math.min(1 / speed, Math.max(1, MOVE.sprint / Math.max(this.speed, 1)));
    this.vel.x *= k;
    this.vel.z *= k;
  }

  // --- Acciones y cancelaciones -------------------------------------------

  /**
   * Punto único de decisión: intenta ejecutar lo que haya en el buffer.
   * `allowed` lo aporta cada estado según sus ventanas de cancelación.
   */
  act(allowed: (a: ActionName) => boolean): boolean {
    const a = this.buffer.take((n) => {
      if (!allowed(n)) return false;
      if (n === 'jump') return this.canJump();
      if (n === 'hook') return this.hookRest <= 0;
      if (n === 'light' || n === 'heavy' || n === 'launcher') return this.chain(n) !== null;
      return true;
    });
    if (!a) return false;
    if (a === 'dodge') this.fsm.go('esquiva');
    else if (a === 'parry') this.fsm.go('parada');
    else if (a === 'hook') this.fsm.go('gancho');
    else if (a === 'jump') this.jump();
    else if (a === 'light' || a === 'heavy' || a === 'launcher') {
      this.attackButton = a;
      this.startAttack(this.chain(a)!);
    }
    return true;
  }

  private chain(button: AttackButton): string | null {
    const id = this.link(button);
    const def = id === null ? null : attackById(id);
    if (!def?.ammo) return id;
    if (this.ammo < def.ammo) return null;
    // La última bala del tambor tiene su propio golpe, y solo sale cuando de verdad es la última.
    if (this.ammo === def.ammo) return def.last ?? id;
    return Object.values(WEAPONS[def.weapon].attacks).find((a) => a.last === id)?.id ?? id;
  }

  private link(button: AttackButton): string | null {
    const current = this.state === 'ataque' ? this.attack : (this.memory?.def ?? null);
    const fromDodge = this.state === 'esquiva' || this.dodgeAge < ticks(130);
    if (button === 'heavy' && fromDodge && this.grounded && this.counter === 0 && this.weapon === 'trigo' && this.sim.learned.has('ovillo')) return 'tovillo';
    if (button === 'heavy' && fromDodge && this.grounded && this.counter === 0 && this.weapon === 'pala' && this.sim.learned.has('barreno')) return 'pbarreno';
    if (button === 'heavy' && fromDodge && this.grounded && this.counter === 0 && this.weapon === 'meridiana' && this.sim.learned.has('coda')) return 'mcoda';
    if (button === 'heavy' && fromDodge && this.grounded && this.counter === 0 && this.weapon === 'penultima' && this.sim.learned.has('cuatro')) return 'kcuatro';
    if (button === 'heavy' && fromDodge && this.grounded && this.counter === 0 && this.weapon === 'badajo' && this.sim.learned.has('instante')) return 'binstante';
    return nextAttackId(button, {
      airborne: !this.grounded,
      weapon: this.weapon,
      current,
      late: current?.pause !== undefined && (this.state !== 'ataque' || this.fsm.t >= ticks(current.pause.at)),
      counterReady: this.counter > 0,
      fromDodge,
      airLauncherUsed: this.airLauncher,
      ...(WEAPONS[this.weapon].close && { gap: this.nearest() }),
    });
  }

  /** Metros libres hasta el Mudo más próximo que no quede a la espalda. */
  private nearest(): number {
    const aim = this.stick > 0.25 ? Math.atan2(this.input.mx, this.input.mz) : this.yaw;
    let best = Infinity;
    for (const e of this.sim.enemies) {
      if (!e.alive || e.def.brain === 'campana' || Math.abs(e.pos.y - this.pos.y) > 1.6) continue;
      if (Math.abs(wrapAngle(yawTo(this.pos, e.pos) - aim)) < 1.5) best = Math.min(best, distXZ(this.pos, e.pos) - e.radius);
    }
    return best;
  }

  startAttack(id: string): void {
    const def = attackById(id);
    this.carried = null;
    this.attack = def;
    this.attackSerial++;
    this.memory = null;
    this.connected = false;
    this.swapped = false;
    this.charge = this.chargeT = this.sustained = this.beam = 0;
    this.charging = this.just = false;
    this.calm = 0;
    if (def.weapon === 'penultima') this.blade = true;
    this.sprint = false;
    this.hitSets.length = 0;
    for (let i = 0; i < def.hits.length; i++) this.hitSets.push(new Set());
    if (def.selfLift) this.airLauncher = true;

    const steering = this.stick > 0.25;
    const aim = steering ? Math.atan2(this.input.mx, this.input.mz) : this.yaw;
    if (this.counter > 0 && this.parriedBy?.alive) this.target = this.parriedBy;
    else if (this.lock && distXZ(this.pos, this.lock.pos) < Math.max(14, def.sight ?? 0)) this.target = this.lock;
    else this.target = softTarget(this.pos, aim, steering, !this.grounded, this.sim.enemies, this.target, def.sight);
    this.aimYaw = this.target ? yawTo(this.pos, this.target.pos) : aim;
    this.counter = 0;
    this.fsm.go('ataque');
    this.sim.emit({ type: 'swing', attack: id, weapon: def.weapon, power: def.hits[0]!.power });
    // Un tiro no espera: sale en este mismo tick, ya mirando al objetivo.
    if (def.startup === 0 && def.hits[0]!.wave) {
      this.yaw = this.aimYaw;
      this.fire(def, 0);
    }
  }

  /** Lanza la onda o la bala de esta ventana, una sola vez. */
  private fire(def: AttackDef, i: number): void {
    const h = def.hits[i]!;
    const done = this.hitSets[i]!;
    if (done.has(-1)) return;
    done.add(-1);
    if (!h.wave!.bullet) return this.sim.notes.launch(this, def, h);
    if (def.ammo && this.ammo < def.ammo) return;
    this.sim.notes.launch(this, def, this.spend(def) ? { ...h, damage: h.damage * TAMBOR.last } : h);
    // Tambor vacío a media ráfaga: no queda más que dar.
    if (def.ammo && this.ammo === 0 && i < def.hits.length - 1) this.fsm.t = Math.max(this.fsm.t, ticks(def.startup + def.active));
  }

  updateAttack(): void {
    const def = this.attack!;
    const t0 = ticks(def.startup);
    this.updateCharge(def);
    const t = this.fsm.t;
    if (def.sheathe && t === ticks(def.sheathe)) this.sheathe();
    if (def.hold && t === ticks(def.hold.at) && (!def.ammo || this.ammo > 0) && this.input.held & Act[this.attackButton]) return this.startAttack(def.hold.into);

    // Orientación: rápida durante el arranque, fija después.
    if (t <= t0 + 1 && !this.sustained) {
      if (this.target?.alive) this.aimYaw = yawTo(this.pos, this.target.pos);
      else if (this.stick > 0.25) this.aimYaw = Math.atan2(this.input.mx, this.input.mz);
      this.yaw = wrapAngle(lerpAngle(this.yaw, this.aimYaw, 0.45));
    }

    if (def.sustain && t > t0) this.sweep(def.sustain.turn);
    this.moveAttack(def, t, t0);

    if (t === t0 + 1) {
      if (def.selfLift) this.vel.y = def.selfLift;
      if (def.follow && this.input.held & Act[this.attackButton]) {
        this.vel.y = def.follow;
        this.grounded = false;
        this.airT = 999;
      }
    }

    if (this.carried) this.lift(def, t);
    this.checkHits(def, t);
    if (this.fsm.current !== 'ataque' || this.attack !== def) return;

    if (def.sustain && this.sustain(def, def.sustain.max, t, t0)) return;
    if (def.plunge && this.grounded && t > t0) return this.startAttack(def.plunge.onLand);
    if (def.aerial && !def.plunge && this.grounded && t > 2) return this.endAttack();

    // Cambiar de arma corta la recuperación: el relevo entra en cuanto termina el golpe.
    const relay = this.swapped && !def.plunge && t >= ticks(def.startup + def.active);
    const allowed = (a: ActionName): boolean => {
      if (a === 'dodge' || a === 'jump' || a === 'parry') return canCancel(def, t, a, this.connected);
      return relay || canCancel(def, t, 'attack', this.connected);
    };
    if (this.act(allowed)) return;
    if (this.stick > 0.5 && this.grounded && canCancel(def, t, 'move', this.connected)) return this.endAttack();
    if (t >= ticks(attackLength(def))) this.endAttack();
  }

  /** Al sostener, el rumbo gira despacio: hacia el objetivo fijado, el stick o el objetivo del ataque. */
  private sweep(turn: number): void {
    const to = this.lock ?? (this.stick > 0.25 ? null : this.target);
    const want = to?.alive ? yawTo(this.pos, to.pos) : this.stick > 0.25 ? Math.atan2(this.input.mx, this.input.mz) : this.yaw;
    const max = turn * DEG * DT;
    this.yaw = this.aimYaw = wrapAngle(this.yaw + clamp(wrapAngle(want - this.yaw), -max, max));
  }

  /** Al final de la fase activa vuelve a empezarla si se sigue pulsando. */
  private sustain(def: AttackDef, max: number, t: number, t0: number): boolean {
    if (t > t0) this.sustained++;
    if (t !== ticks(def.startup + def.active)) return false;
    if (!(this.input.held & Act[this.attackButton]) || this.sustained >= ticks(max)) {
      this.sim.emit({ type: 'release', attack: def.id });
      return false;
    }
    this.fsm.t = t0;
    for (const s of this.hitSets) s.clear();
    this.act((a) => a === 'dodge' || a === 'parry' || a === 'jump');
    return true;
  }

  private updateCharge(def: AttackDef): void {
    this.charging = false;
    const c = def.charge;
    if (!c || this.fsm.t !== ticks(c.at)) return;
    if (!(this.input.held & Act[this.attackButton])) {
      const since = this.chargeT - ticks(c.max);
      this.just = c.just !== undefined && since >= 0 && since <= ticks(c.just.window);
      if (this.just) this.sim.emit({ type: 'just', pos: v3(this.pos.x, this.pos.y + 0.9, this.pos.z) });
      return;
    }
    if (this.chargeT >= ticks(c.max + (c.keep ?? 0))) return;
    // Congela el ataque en la pose de carga mientras se mantenga el botón.
    this.fsm.t -= 1;
    this.chargeT++;
    this.charging = true;
    const before = this.power(def);
    this.charge = Math.min(1, this.chargeT / ticks(c.max));
    if (c.levels) {
      const now = this.power(def);
      if (now > before) this.sim.emit({ type: 'charge', full: now >= 1, level: Math.round(now * c.levels) });
      return;
    }
    if (this.chargeT === ticks(140)) this.sim.emit({ type: 'charge', full: false });
    if (this.charge >= 1) {
      this.sim.emit({ type: 'charge', full: true });
      this.fsm.t += 1;
    }
  }

  /** Carga que cuenta para el golpe: toda, o la del último nivel completo. */
  private power(def: AttackDef): number {
    const n = def.charge?.levels;
    return n ? Math.floor(this.charge * n + 1e-6) / n : this.charge;
  }

  private moveAttack(def: AttackDef, t: number, t0: number): void {
    const tgt = this.target?.alive ? this.target : null;
    const l = def.lunge;
    if (l && t === ticks(l.from) + 1) {
      const span = Math.max(1, ticks(l.to) - ticks(l.from)) * DT;
      let dist = l.dist;
      if (tgt) {
        const gap = distXZ(this.pos, tgt.pos) - STANDOFF - tgt.radius;
        dist = gap <= l.magnet + 2.5 ? clamp(gap, 0, l.magnet) : l.dist;
      }
      this.lungeSpeed = dist / span;
    }
    if (l && t > ticks(l.from) && t <= ticks(l.to)) {
      this.vel.x = Math.sin(this.aimYaw) * this.lungeSpeed;
      this.vel.z = Math.cos(this.aimYaw) * this.lungeSpeed;
    } else if (def.carry && this.grounded && t > ticks(def.carry.from) && t <= ticks(def.carry.to)) {
      // El último paso se va apagando y nunca se mete dentro del objetivo.
      const c = def.carry;
      const n = ticks(c.to) - ticks(c.from);
      const room = tgt ? distXZ(this.pos, tgt.pos) - tgt.radius - 0.95 : Infinity;
      const s = room > 0 ? (c.dist / (n * DT)) * 2 * (1 - (t - ticks(c.from) - 0.5) / n) : 0;
      this.vel.x = Math.sin(this.yaw) * s;
      this.vel.z = Math.cos(this.yaw) * s;
    } else if (def.walk && this.grounded && this.stick > 0.12) {
      this.vel.x = moveToward(this.vel.x, this.input.mx * def.walk, 60 * DT);
      this.vel.z = moveToward(this.vel.z, this.input.mz * def.walk, 60 * DT);
    } else {
      this.brake(def.aerial ? 30 : 60);
    }

    if (this.grounded) return;
    if (def.plunge && t > t0) {
      this.vel.y = -def.plunge.speed;
    } else if (def.stall && t < ticks(def.stall)) {
      // Se cuelga del aire y busca la altura del objetivo.
      const want = tgt && !tgt.grounded ? clamp((tgt.pos.y - this.pos.y) * 9, -9, 9) : 0;
      this.vel.y += (want - this.vel.y) * 0.3;
    } else {
      this.fall(def.aerial ? 0.8 : 1);
    }
  }

  private checkHits(def: AttackDef, t: number): void {
    for (let i = 0; i < def.hits.length; i++) {
      const h = def.hits[i]!;
      const from = ticks(h.from ?? def.startup);
      const to = ticks(h.to ?? def.startup + def.active);
      if (t <= from || t > to) continue;
      if (h.grab) {
        if (this.seize(h)) return;
        continue;
      }
      if (h.toss) {
        if (t === from + 1) this.toss(h);
        continue;
      }
      if (h.cats) {
        if (t === from + 1) this.sim.cats.launch(this, def, h);
        continue;
      }
      if (h.wave) {
        if (t === from + 1) this.fire(def, i);
        continue;
      }
      if (h.yarn) {
        if (t === from + 1) this.sim.yarn.bowl(this, h);
        continue;
      }
      if (def.ammo && t === from + 1) this.spend(def);
      if (h.remote) {
        this.cutAt(def, h, this.hitSets[i]!, t === from + 1);
        continue;
      }
      if (def.sustain) this.beam = this.clearAhead(h);
      const reach = (1 + ((def.charge?.radiusMul ?? 1) - 1) * this.power(def)) * (h.grow ? lerp(0.34, 1, (t - from) / (to - from)) : 1) * this.claws;
      if (t === from + 1 && h.shock) {
        const off = h.shape.kind === 'sphere' ? h.shape.offset[2] : 0;
        this.sim.emit({
          type: 'shock',
          pos: v3(this.pos.x + Math.sin(this.yaw) * off, this.pos.y, this.pos.z + Math.cos(this.yaw) * off),
          radius: h.shock * reach,
          power: h.power,
        });
      }
      this.strike(def, h, this.hitSets[i]!, reach);
    }
  }

  private readonly far = v3();
  /** El corte aparece sobre el objetivo; sin él, a media distancia por delante. */
  private cutAt(def: AttackDef, h: HitWindow, done: Set<number>, opens: boolean): void {
    const charge = this.power(def);
    const reach = 1 + ((def.charge?.radiusMul ?? 1) - 1) * charge;
    if (opens) {
      const t = this.target?.alive && distXZ(this.pos, this.target.pos) <= h.remote!.range ? this.target : null;
      const d = h.remote!.range * 0.35;
      this.far.x = t ? t.pos.x : this.pos.x + Math.sin(this.yaw) * d;
      this.far.y = t ? t.pos.y : this.pos.y;
      this.far.z = t ? t.pos.z : this.pos.z + Math.cos(this.yaw) * d;
      const r = h.shape.kind === 'sphere' ? h.shape.radius * reach : 2;
      this.sim.emit({ type: 'farCut', pos: v3(this.far.x, this.far.y + 1, this.far.z), yaw: this.yaw, radius: r, just: this.just });
    }
    const first = done.size === 0;
    for (const e of this.sim.enemies) {
      if (!e.alive || e.immune || done.has(e.id) || !overlaps(h.shape, this.far, this.yaw, e, reach)) continue;
      if (e.def.brain !== 'campana') this.heal(healFor(h.power, done.size));
      done.add(e.id);
      this.connected = true;
      this.sim.hitEnemy(e, h, this.yaw, { charge, chargeMul: def.charge?.damageMul, source: 'ataque', mul: this.just ? def.charge!.just!.mul : 1 });
    }
    if (first && done.size > 0) this.freeze = Math.max(this.freeze, ticks(h.hitstop));
  }

  /** Con el oso, las zarpas llegan más lejos. */
  private get claws(): number {
    return this.sim.bear.on ? OSO.reach : 1;
  }

  /** Echa mano al que tenga delante: al objetivo o, si no llega, al más cercano. */
  private seize(h: HitWindow): boolean {
    let best: Enemy | null = null;
    let near = Infinity;
    for (const e of this.sim.enemies) {
      if (!e.alive || e.immune || e.def.brain === 'campana' || !overlaps(h.shape, this.pos, this.yaw, e, this.claws)) continue;
      const d = e === this.target ? -1 : distXZ(this.pos, e.pos);
      if (d < near) [near, best] = [d, e];
    }
    if (!best) return false;
    const { into, heavy } = h.grab!;
    if (best.def.anchored || best.def.rank === 'élite' || best.def.rank === 'jefe') {
      this.startAttack(heavy);
      this.target = best;
      this.aimYaw = yawTo(this.pos, best.pos);
      return true;
    }
    const dug = best.state === 'enterrado';
    this.startAttack(into);
    best.seize();
    this.carried = best;
    this.dug = dug;
    this.connected = true;
    // Mira a quién se lo va a tirar: al fijado, al que señale o al que tenga más de frente.
    const steering = this.stick > 0.25;
    const aim = steering ? Math.atan2(this.input.mx, this.input.mz) : this.yaw;
    const others = this.sim.enemies.filter((e) => e !== best && e.alive && e.foe && distXZ(e.pos, this.pos) < 12 && Math.abs(e.pos.y - this.pos.y) < 2.5);
    this.target = this.lock && this.lock !== best && others.includes(this.lock) ? this.lock : (others.map((e) => ({ e, s: Math.abs(wrapAngle(yawTo(this.pos, e.pos) - aim)) * 4 + distXZ(e.pos, this.pos) * 0.5 })).sort((a, b) => a.s - b.s)[0]?.e ?? null);
    this.aimYaw = this.target ? yawTo(this.pos, this.target.pos) : aim;
    this.freeze = ticks(50);
    this.sim.emit({ type: 'grab', targetId: best.id, pos: v3(best.pos.x, best.pos.y + best.height * 0.5, best.pos.z), dug });
    return true;
  }

  /** Se lo sube a la cabeza mientras se gira. */
  private lift(def: AttackDef, t: number): void {
    const e = this.carried!;
    if (!e.alive) {
      this.carried = null;
      return;
    }
    const k = clamp(t / (ticks(def.startup) * 0.6), 0, 1);
    const up = k * k * (3 - 2 * k);
    const out = lerp(this.radius + e.radius, 0.1, up);
    e.carryTo(v3(this.pos.x + Math.sin(this.yaw) * out, this.pos.y + lerp(0.1, this.height * 0.92, up), this.pos.z + Math.cos(this.yaw) * out));
  }

  private toss(h: HitWindow): void {
    const e = this.carried;
    this.carried = null;
    if (!e?.alive) return;
    this.sim.hitEnemy(e, this.dug ? { ...h, damage: h.damage * DUG_BONUS, bowl: h.bowl! * DUG_BONUS } : h, this.yaw, { source: 'ataque' });
    this.sim.style.feat(this.dug ? 'arrancar' : 'lanzar', 16);
    this.heal(healFor(h.power, 0));
    this.freeze = Math.max(this.freeze, ticks(h.hitstop));
  }

  /** Hasta dónde llega un rayo antes de dar con una pared. */
  private clearAhead(h: HitWindow): number {
    const max = h.shape.kind === 'box' ? h.shape.offset[2] + h.shape.half[2] : 0;
    return this.sim.physics.raycast(this.pos.x, this.pos.y + 1.2, this.pos.z, Math.sin(this.yaw), 0, Math.cos(this.yaw), max)?.dist ?? max;
  }

  private strike(def: AttackDef, h: HitWindow, done: Set<number>, reach: number): void {
    const first = done.size === 0;
    this.batProjectiles(h, reach);
    for (const e of this.sim.enemies) {
      if (!e.alive || e.immune || done.has(e.id) || !overlaps(h.shape, this.pos, this.yaw, e, reach)) continue;
      if (def.sustain && distXZ(this.pos, e.pos) - e.radius > this.beam) continue;
      const out = distXZ(this.pos, e.pos) > 0.3 ? yawTo(this.pos, e.pos) : this.yaw;
      const round = h.pull !== undefined || (h.shape.kind === 'arc' && h.shape.halfAngle >= 180);
      const yaw = lerpAngle(this.yaw, out, round ? 1 : 0.5);
      if (e.def.brain !== 'campana') this.heal(healFor(h.power, done.size));
      done.add(e.id);
      this.connected = true;
      this.sim.hitEnemy(e, h, yaw, {
        charge: this.power(def),
        chargeMul: def.charge?.damageMul,
        source: 'ataque',
        ...(h.pull !== undefined && { pullTo: this.pullPoint(e, out, h.pull) }),
      });
    }
    // Quien sostiene no se frena con cada pulso: solo lo nota la víctima.
    if (first && done.size > 0 && !def.sustain) this.freeze = Math.max(this.freeze, ticks(h.hitstop));
  }

  /** Dónde acaba lo que arrastras: delante, y a tu altura si estás en el aire. */
  private pullPoint(e: Enemy, yaw: number, dist: number): Vec3 {
    const d = Math.min(dist + e.radius, distXZ(this.pos, e.pos));
    const y = this.grounded && !e.airborne && !e.flying ? e.pos.y : this.pos.y + 0.15;
    return v3(this.pos.x + Math.sin(yaw) * d, y, this.pos.z + Math.cos(yaw) * d);
  }

  /** Un proyectil golpeado vuelve a quien lo lanzó. */
  private batProjectiles(h: HitWindow, reach: number): void {
    for (const p of this.sim.projectiles.items) {
      if (p.friendly || !overlaps(h.shape, this.pos, this.yaw, { pos: { x: p.pos.x, y: p.pos.y - p.radius, z: p.pos.z }, radius: p.radius + 0.25, height: p.radius * 2 }, reach)) continue;
      this.sim.projectiles.reflect(p);
      this.sim.style.feat('devolver', 22);
      this.freeze = Math.max(this.freeze, ticks(50));
    }
  }

  heal(n: number): void {
    this.hp = Math.min(this.maxHp, this.hp + n * (this.sim.repique.active ? 2 : 1) * (this.sim.endless?.healing ?? 1));
  }
  /** Cura que no viene de un golpe. */
  mend(n: number): void {
    if (this.alive && !this.sim.endless?.fasting) this.hp = Math.min(this.maxHp, this.hp + n);
  }

  endAttack(): void {
    this.memory = this.attack ? { def: this.attack, ttl: COMBO_MEMORY } : null;
    this.fsm.go(this.grounded ? 'suelo' : 'aire');
  }

  // --- Armas y gancho -----------------------------------------------------

  private swapWeapon(): void {
    // Nunca lleva las dos en la mano: para sacar una, guarda la otra.
    this.sheathe();
    this.weapon = otherWeapon(this.weapon);
    const combo = this.state === 'ataque' && this.connected && !this.swapped;
    if (this.state === 'ataque') this.swapped = true;
    if (combo) this.sim.style.feat('relevo', 14);
    this.sim.emit({ type: 'swap', weapon: this.weapon, combo });
  }

  startHook(): void {
    // El gancho de Mario son sus gatos: hacen falta los seis.
    this.sim.cats.dismiss();
    this.sheathe();
    this.hook = { ...hookCandidate(this.sim, this), mode: 'lanzar' };
    this.memory = null;
    const at = this.hookPoint();
    if (at && distXZ(this.pos, at) > 0.4) this.yaw = yawTo(this.pos, at);
    this.sim.emit({ type: 'hookCast', target: at });
  }

  /** Punto donde muerde la cuerda, o `null` si no hay a qué. */
  hookPoint(): Vec3 | null {
    const h = this.hook;
    if (h?.anchor) return h.anchor;
    if (h?.enemy?.alive) return v3(h.enemy.pos.x, h.enemy.pos.y + h.enemy.height * 0.55, h.enemy.pos.z);
    return null;
  }

  updateHook(): void {
    const h = this.hook!;
    const t = this.fsm.t;
    const at = this.hookPoint();
    if (h.mode !== 'ir') {
      this.brake(this.grounded ? 40 : 6);
      if (!this.grounded) this.fall(0.25);
      if (this.act((a) => a === 'dodge' || a === 'jump')) return;
      if (t < HOOK_CAST) return;
      if (h.mode === 'lanzar') {
        if (!at) h.mode = 'fallo';
        else this.bite(at);
        return;
      }
      if (this.act((a) => a !== 'hook') || t >= HOOK_FAIL) this.endHook();
      return;
    }

    // En vuelo hacia el blanco. Todo lo puede cortar; un ataque, ya a tiro.
    const d = at ? Math.hypot(at.x - this.pos.x, at.y - this.pos.y - 0.9, at.z - this.pos.z) : 0;
    const near = 1.5 + (h.enemy?.radius ?? 0);
    const { blink } = this.sim.character;
    const pace = blink ? Math.min(HOOK_BLINK, Math.max(1, (d - near + 0.1) / DT)) : HOOK_SPEED;
    if (at && d > 0.01) {
      this.vel.x = ((at.x - this.pos.x) / d) * pace;
      this.vel.y = ((at.y - this.pos.y - 0.9) / d) * pace;
      this.vel.z = ((at.z - this.pos.z) / d) * pace;
      this.yaw = yawTo(this.pos, at);
    }
    this.grounded = false;
    if (this.act((a) => a === 'dodge' || a === 'jump' || (a !== 'hook' && d < 4.2))) return;
    // Sin avanzar pese a la velocidad: hay un muro de por medio.
    const stuck = t > HOOK_CAST + 3 && this.moved < pace * DT * 0.2;
    if (at && d > near && !stuck && t < HOOK_CAST + HOOK_MAX) return;
    // Quien aparece sale con el mismo impulso que quien vuela: llega a los mismos sitios.
    const k = (h.anchor ? 0.32 : 0.1) * (HOOK_SPEED / pace);
    if (blink) this.sim.emit({ type: 'blink', from: v3(this.hookFrom.x, this.hookFrom.y, this.hookFrom.z), to: v3(this.pos.x, this.pos.y, this.pos.z) });
    this.vel.x *= k;
    this.vel.z *= k;
    // La argolla te catapulta; el enemigo te deja encima, lista para golpear.
    this.vel.y = h.anchor ? 14.5 : 5.5;
    this.spent = h.anchor;
    this.airT = 999;
    this.refreshAir();
    this.endHook();
  }

  private bite(at: Vec3): void {
    const h = this.hook!;
    const e = h.enemy;
    this.hookRest = HOOK_REST;
    const heavy = !e || e.def.anchored || e.guard > 0 || (e.def.mass ?? 1) >= 3;
    if (heavy || this.sim.character.hauls || this.input.held & Act.hook) {
      h.mode = 'ir';
      copy(this.hookFrom, this.pos);
      this.grounded = false;
      this.sim.emit({ type: 'hookGrab', pos: v3(at.x, at.y, at.z), mode: 'ir' });
      return;
    }
    const out = yawTo(this.pos, e.pos);
    this.sim.emit({ type: 'hookGrab', pos: v3(at.x, at.y, at.z), mode: 'traer' });
    this.sim.hitEnemy(e, HOOK_HIT, out, { source: 'gancho', pullTo: this.pullPoint(e, out, HOOK_HIT.pull!) });
    if (!this.grounded) this.vel.y = 4.5;
    this.target = e;
    this.endHook();
  }

  private endHook(): void {
    if (this.hook?.enemy && this.hook.mode !== 'fallo') this.sim.style.feat('gancho', 12);
    this.fsm.go(this.grounded ? 'suelo' : 'aire');
  }

  // --- Defensa ------------------------------------------------------------

  startDodge(): void {
    const steering = this.stick > 0.25;
    this.dodgeYaw = steering ? Math.atan2(this.input.mx, this.input.mz) : wrapAngle(this.yaw + Math.PI);
    if (steering) this.yaw = this.dodgeYaw;
    copy(this.dodgeOrigin, this.pos);
    if (!this.grounded) {
      // La primera esquiva aérea sostiene; las siguientes siguen siendo gratis, pero caen.
      if (!this.airDodged) this.vel.y = 0;
      this.airDodged = true;
    }
    this.memory = null;
    this.sim.emit({ type: 'dodge', pos: v3(this.pos.x, this.pos.y, this.pos.z), yaw: this.dodgeYaw, air: !this.grounded });
  }

  updateDodge(): void {
    const { ms, dist, burst } = this.sim.character.dodge;
    const n = ticks(ms);
    const t = this.fsm.t;
    const { blink } = this.sim.character;
    const m = blink ? ticks(blink.ms) : n;
    const k = blink ? (t <= m ? blink.share / (m / n) : (1 - blink.share) / (1 - m / n)) : 1 + burst / 2 - (burst * t) / n;
    const s = (dist / (n * DT)) * k * (this.sim.bear.on ? 0.65 : 1);
    this.vel.x = Math.sin(this.dodgeYaw) * s;
    this.vel.z = Math.cos(this.dodgeYaw) * s;
    if (!this.grounded && (t > n * 0.6 || this.vel.y < 0)) this.fall();
    if (blink && t > m && this.buffer.has('jump') && this.speed > 1) {
      // Ya no lleva la inercia de quien viene corriendo: el salto se la devuelve, y llega igual de lejos.
      const boost = BLINK_JUMP / this.speed;
      this.vel.x *= boost;
      this.vel.z *= boost;
    }
    if (
      this.act((a) => {
        if (a === 'jump') return t >= ticks(80);
        if (a === 'parry') return t >= ticks(120);
        return a !== 'dodge' && t >= ticks(a === 'hook' ? 60 : 130);
      })
    ) {
      return;
    }
    if (t < n) return;
    this.dodgeAge = 0;
    this.sprint = this.stick > 0.5;
    this.fsm.go(this.grounded ? 'suelo' : 'aire');
  }

  updateParry(): void {
    this.brake(70);
    if (!this.grounded) this.fall(0.35);
    if (this.lock) this.yaw = wrapAngle(lerpAngle(this.yaw, yawTo(this.pos, this.lock.pos), 0.4));
    const t = this.fsm.t;
    if (this.act((a) => a === 'dodge' || !parryActive(t))) return;
    if (t >= ticks(PARRY_MS + PARRY_RECOVERY_MS)) this.fsm.go(this.grounded ? 'suelo' : 'aire');
  }

  /** Alguien está a merced: el próximo golpe es el contraataque, y va a por él. */
  openCounter(e: Enemy): void {
    this.counter = Math.max(this.counter, 4);
    this.parriedBy = e;
  }

  /** Un ataque enemigo alcanza a la Tañedora. */
  receive(from: Enemy, damage: number, push: number, parryable: boolean, dir = yawTo(from.pos, this.pos)): Incoming {
    if (!this.alive) return 'evitado';
    const outcome = resolveIncoming(
      {
        dodgeT: this.state === 'esquiva' ? this.fsm.t : null,
        parryT: this.state === 'parada' ? this.fsm.t : null,
        invuln: this.invuln,
      },
      parryable,
      this.sim.endless?.ear,
    );
    const mid = v3(this.pos.x, this.pos.y + 1.1, this.pos.z);

    if (outcome === 'parada') {
      this.yaw = wrapAngle(dir + Math.PI);
      this.sim.style.feat('parada', 45);
      this.sim.repique.gain(0.08);
      this.freeze = ticks(110);
      this.counter = ticks(COUNTER_MS);
      this.invuln = ticks(350);
      this.parriedBy = from;
      this.sim.slow(0.45, 8);
      this.sim.emit({ type: 'parry', pos: v3(mid.x + Math.sin(this.yaw) * 0.8, mid.y + 0.2, mid.z + Math.cos(this.yaw) * 0.8) });
      this.fsm.go(this.grounded ? 'suelo' : 'aire');
      return outcome;
    }
    if (outcome === 'perfecta') {
      if (this.sim.enemySlow < ticks(SLOW_MS) - 12) {
        this.sim.style.feat('perfecta', 45);
        this.sim.repique.gain(0.06);
      }
      this.sim.slowEnemies(ticks(SLOW_MS));
      this.sim.emit({ type: 'perfect', pos: mid });
      return outcome;
    }
    if (outcome === 'evitado' || this.sim.debug.invincible) return 'evitado';

    const eased = this.sim.endless?.kit.incoming(from) ?? 1;
    if (eased === 0) {
      this.invuln = ticks(500);
      this.sim.emit({ type: 'shield', pos: mid });
      return 'evitado';
    }
    const bear = this.sim.bear.on;
    const taken = eased * damage * this.sim.difficulty.enemyDamage * (bear ? OSO.hurt : 1) * (this.sim.character.frail ?? 1);
    this.hp -= taken;
    this.invuln = ticks(500);
    this.sim.style.hurt();
    this.sim.waves.noteHurt();
    const yaw = dir;
    // Los golpes pesados aguantan: el daño entra, pero el arma no se detiene.
    const poise = (this.charging ? this.attack?.charge?.poise : undefined) ?? this.attack?.poise;
    const firm = poise === undefined ? this.attack?.armor === true : damage <= poise;
    const armored = bear || this.sim.endless?.kit.edgy || (this.state === 'ataque' && (firm || this.sim.repique.active));
    this.sim.emit({ type: 'playerHit', pos: mid, yaw, damage: taken, staggered: !armored });
    if (this.hp <= 0 && !this.sim.endless?.rescue()) {
      this.hp = 0;
      this.fsm.go('muerta');
      return outcome;
    }
    if (armored) return outcome;
    this.freeze = ticks(60);
    this.vel.x = Math.sin(yaw) * push;
    this.vel.z = Math.cos(yaw) * push;
    if (!this.grounded) this.vel.y = 4;
    this.yaw = wrapAngle(yaw + Math.PI);
    this.memory = null;
    this.fsm.go('herida');
    return outcome;
  }

  respawnAt(x: number, y: number, z: number, yaw: number): void {
    this.pos.x = x;
    this.pos.y = y;
    this.pos.z = z;
    copy(this.prevPos, this.pos);
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.yaw = this.prevYaw = yaw;
    this.grounded = true;
    this.freeze = 0;
    this.memory = null;
    this.lock = null;
    this.counter = 0;
    this.buffer.clear();
    this.refreshAir();
    this.blade = false;
    this.ammo = TAMBOR.size;
    this.reloading = 0;
    this.sinceShot = 9999;
    this.fsm.go('suelo');
    this.sim.burp.clear();
    this.sim.bear.clear();
    this.sim.oni.clear();
    this.sim.rain.clear();
  }

  // --- Carrera por paredes ------------------------------------------------

  /** Busca pared corrible a los lados del rumbo de carrera. */
  tryWall(): boolean {
    if (this.wallCooldown > 0 || this.stick < 0.5 || this.speed < 5 || this.vel.y < -14) return false;
    const heading = Math.atan2(this.vel.x, this.vel.z);
    for (const side of [1, -1] as const) {
      for (const spread of [1.35, 0.8]) {
        const a = heading + side * spread;
        const hit = this.sim.physics.raycast(this.pos.x, this.pos.y + 0.9, this.pos.z, Math.sin(a), 0, Math.cos(a), 0.95);
        if (!hit?.runnable || Math.abs(hit.ny) > 0.2) continue;
        // La carrera va por la tangente: de frente contra la pared no hay carrera.
        const along = Math.abs(this.input.mx * hit.nz - this.input.mz * hit.nx);
        if (along < 0.45 * this.stick) continue;
        this.wallN.x = hit.nx;
        this.wallN.z = hit.nz;
        this.wallSide = side;
        this.fsm.go('pared');
        return true;
      }
    }
    return false;
  }

  startWall(): void {
    this.spent = null;
    this.refreshAir();
    this.vel.y = Math.max(this.vel.y * 0.5, 3.2);
    this.sim.emit({ type: 'wallrun', pos: v3(this.pos.x, this.pos.y, this.pos.z) });
  }

  updateWall(): void {
    const { x: nx, z: nz } = this.wallN;
    // Tangente en el sentido de la marcha.
    let tx = nz;
    let tz = -nx;
    if (tx * this.vel.x + tz * this.vel.z < 0) {
      tx = -tx;
      tz = -tz;
    }
    this.vel.x = tx * MOVE.wallSpeed - nx * 1.5;
    this.vel.z = tz * MOVE.wallSpeed - nz * 1.5;
    this.vel.y = Math.max(this.vel.y - 7.5 * DT, -3);
    this.yaw = wrapAngle(lerpAngle(this.yaw, Math.atan2(tx, tz), 0.35));

    if (this.buffer.take((a) => a === 'jump')) {
      this.vel.x = tx * MOVE.run + nx * MOVE.wallJumpOut;
      this.vel.z = tz * MOVE.run + nz * MOVE.wallJumpOut;
      this.vel.y = MOVE.wallJumpUp;
      this.wallCooldown = 16;
      this.sim.emit({ type: 'jump', pos: v3(this.pos.x, this.pos.y, this.pos.z), kind: 'pared' });
      return this.fsm.go('aire');
    }
    if (this.act((a) => a !== 'jump')) return;
    const still = this.sim.physics.raycast(this.pos.x, this.pos.y + 0.6, this.pos.z, -nx, 0, -nz, 1.1);
    if (this.grounded) return this.fsm.go('suelo');
    if (!still?.runnable || this.stick < 0.3 || this.fsm.t > MOVE.wallTime) {
      this.wallCooldown = 20;
      this.fsm.go('aire');
    }
  }
}

const any = (): boolean => true;

/** Aquí no se cambia de arma. */
const CEREMONY: ReadonlySet<PlayerState> = new Set(['eructo', 'rugido', 'frenetismo', 'final', 'solo']);

const STATES: Record<PlayerState, StateDef<Player, PlayerState>> = {
  suelo: {
    update(p) {
      if (!p.grounded) return p.fsm.go('aire');
      p.run();
      p.vel.y = -1;
      p.act(any);
    },
  },
  aire: {
    update(p) {
      // Soltar salto recorta la subida; altura a voluntad.
      const cut = p.vel.y > 4 && !(p.input.held & Act.jump) && p.fsm.t > 3;
      p.fall(cut ? 1.9 : 1);
      const top = Math.max(MOVE.run, Math.min(p.speed, MOVE.sprint)) * p.drag;
      if (p.stick > 0.12) p.runMove(top, MOVE.airAccel, 11);
      else p.brake(8);
      if (p.act(any)) return;
      if (p.grounded) return p.fsm.go('suelo');
      p.tryWall();
    },
  },
  esquiva: {
    enter: (p) => p.startDodge(),
    update: (p) => p.updateDodge(),
  },
  ataque: {
    update: (p) => p.updateAttack(),
    exit(p, to) {
      if (to !== 'ataque') {
        if (p.attack) p.sim.emit({ type: 'attackEnd', attack: p.attack.id, to });
        p.attack = null;
        p.carried = null;
      }
      p.charge = 0;
    },
  },
  parada: {
    enter: (p) => p.sim.emit({ type: 'parryStart' }),
    update: (p) => p.updateParry(),
  },
  herida: {
    update(p) {
      p.brake(22);
      p.fall();
      if (p.fsm.t >= HURT_ESCAPE && p.act((a) => a === 'dodge' || a === 'parry' || a === 'jump')) return;
      if (p.fsm.t >= HURT) p.fsm.go(p.grounded ? 'suelo' : 'aire');
    },
  },
  gancho: {
    enter: (p) => p.startHook(),
    update: (p) => p.updateHook(),
    exit: (p) => (p.hook = null),
  },
  // El Repique de Mario: nada lo corta. En el aire cae a plomo para clavar la Barra antes de soltarlo.
  eructo: {
    update(p) {
      p.brake(60);
      if (p.grounded) p.vel.y = -1;
      else p.fall(1.8);
      if (p.fsm.t === ticks(ERUCTO.out)) p.sim.burp.release();
      if (p.fsm.t < ticks(ERUCTO.ms)) return;
      p.fsm.go(p.grounded ? 'suelo' : 'aire');
      p.act(any);
    },
  },
  // El rugido de Pano: un segundo sin que nada lo toque, y todos vienen.
  rugido: {
    update(p) {
      p.brake(70);
      if (p.grounded) p.vel.y = -1;
      else p.fall(1.8);
      p.sim.bear.roar();
      if (p.fsm.t < ticks(OSO.roar)) return;
      p.sim.bear.wake();
      p.fsm.go(p.grounded ? 'suelo' : 'aire');
      p.act(any);
    },
  },
  // Ina baja la cabeza, y algo se levanta detrás.
  frenetismo: {
    update(p) {
      p.brake(70);
      if (p.grounded) p.vel.y = -1;
      else p.fall(1.8);
      if (p.fsm.t < ticks(FRENETISMO.wake)) return;
      p.sim.oni.wake();
      p.fsm.go(p.grounded ? 'suelo' : 'aire');
      p.act(any);
    },
  },
  // El final: envaina, y cuando la vaina suena atacan los cuatro brazos. En el aire apenas cae.
  final: {
    enter(p) {
      p.blade = true;
      p.vel.y = Math.max(-1.5, p.vel.y * 0.3);
    },
    update(p) {
      p.brake(60);
      if (p.grounded) p.vel.y = -1;
      else p.fall(p.fsm.t < ticks(FRENETISMO.finale.strike) ? 0.12 : 1);
      if (p.fsm.t === ticks(FRENETISMO.finale.strike)) p.sim.oni.strike();
      if (p.fsm.t < ticks(FRENETISMO.finale.ms)) return;
      p.sim.oni.leave();
      p.fsm.go(p.grounded ? 'suelo' : 'aire');
      p.act(any);
    },
  },
  // Yugen toca su frase entera, y el cielo contesta.
  solo: {
    update(p) {
      p.brake(60);
      if (p.grounded) p.vel.y = -1;
      else p.fall(1.8);
      if (p.fsm.t < ticks(LLUVIA.solo)) return;
      p.sim.rain.wake();
      p.fsm.go(p.grounded ? 'suelo' : 'aire');
      p.act(any);
    },
  },
  pared: {
    enter: (p) => p.startWall(),
    update: (p) => p.updateWall(),
  },
  muerta: {
    enter(p) {
      p.lock = null;
      p.sim.director.reset();
      p.sim.burp.clear();
      p.sim.bear.clear();
      p.sim.oni.clear();
      p.sim.rain.clear();
      p.sim.emit({ type: 'playerDeath', pos: v3(p.pos.x, p.pos.y, p.pos.z) });
    },
    update(p) {
      p.brake(30);
      p.fall();
      if (p.fsm.t >= RESPAWN) p.sim.respawnPlayer(true);
    },
  },
};
