import { distXZ, v3, wrapAngle, yawTo, type Vec3 } from '../core/math';
import { Rng } from '../core/rng';
import { Bear } from './bear';
import { fierce } from './combat/frenetismo';
import { Oni } from './oni';
import { Rain } from './rain';
import { Burp } from './burp';
import { CatField } from './cats';
import { ticks } from '../core/time';
import type { InputFrame } from '../input/actions';
import { CHARACTERS, MAIN, measured, type CharacterDef, type CharacterId } from './characters';
import { DIFFICULTY, type Difficulty, type DifficultyDef, type HitModifiers } from './combat/damage';
import { Repique, Resonance } from './combat/resonance';
import { SLOW_SCALE } from './combat/defense';
import { WEAPONS, attackById } from './combat/arsenal';
import { clawed } from './combat/oso';
import { ECO, echoCut } from './combat/tambor';
import type { HitWindow } from './combat/types';
import { DebrisField } from './debris';
import { ENEMIES, type EnemyId, type HostileId, type Squad } from './enemies/defs';
import { AttackDirector } from './enemies/director';
import { Enemy, MAX_SEALS } from './enemies/enemy';
import { EndlessRun, type EndlessState } from './endless/run';
import type { SimEvent } from './events';
import type { LevelDef, Progress, Zone } from './level/types';
import { Physics } from './physics';
import { Player } from './player/player';
import { NoteField } from './notes';
import { ProjectileField } from './projectiles';
import { RegionRun } from './region';
import { YarnField } from './yarn';
import type { SkillId } from './combat/premios';
import { WaxField } from './wax';
import { RingField } from './rings';
import { WaveRunner } from './waves';

export const MAX_ENEMIES = 24;

/** Durante el Repique cada golpe suena dos veces: este es el segundo. */
const echoHit = (damage: number): HitWindow => ({
  shape: { kind: 'sphere', radius: 0, offset: [0, 0, 0] }, damage, guardDamage: damage * 0.6, hitstop: 0, power: 'ligero', push: 2.5, lift: 3,
});
/** Onda al abrir el Repique: despeja sitio. */
const OPENING: HitWindow = {
  shape: { kind: 'sphere', radius: 0, offset: [0, 0, 0] }, damage: 22, guardDamage: 40, hitstop: 90, power: 'pesado', push: 9, lift: 8,
};
const OPENING_RADIUS = 6.5;

/** Choque de quien sale despedido contra otro. */
const crashHit = (damage: number): HitWindow => ({
  shape: { kind: 'sphere', radius: 0, offset: [0, 0, 0] }, damage, guardDamage: damage * 1.5, hitstop: 60, power: 'pesado', push: 9, lift: 3, heft: 4.5,
});
/** Más despacio que esto ya no derriba a nadie. */
const BOWL_SPEED = 5;
/** Lo que se desvía un batazo para buscar a otro (rad) y desde qué distancia. */
const BOWL_AIM = 0.7;
const BOWL_RANGE = 9;

/** Acorde final según los sellos que hubiera: más daño, más radio y, con tres, todo por los aires. */
export const DETONATION: readonly { radius: number; hit: HitWindow }[] = (
  [
    [0, 14, 18, 40, 4, 0, 'ligero'],
    [2.6, 31, 40, 70, 7, 5.5, 'pesado'],
    [4, 54, 75, 110, 9, 10, 'pesado'],
  ] as const
).map(([radius, damage, guardDamage, hitstop, push, lift, power]) => ({
  radius, hit: { shape: { kind: 'sphere', radius: 0, offset: [0, 0, 0] }, damage, guardDamage, hitstop, push, lift, power },
}));

/** Lo que suma la Barra según los arañazos: daño y empuje. Con tres, el ligero sale rodando. */
export const CLAW_BONUS: readonly { damage: number; push: number; bowl?: number }[] = [
  { damage: 15, push: 3 }, { damage: 36, push: 6 }, { damage: 64, push: 10, bowl: 24 },
];

/** Estado completo del juego. Determinista: misma semilla y mismas entradas, mismo resultado. */
export class Simulation {
  tick = 0;
  readonly rng: Rng;
  readonly player: Player;
  enemies: Enemy[] = [];
  readonly director: AttackDirector;
  readonly debris: DebrisField;
  events: SimEvent[] = [];
  readonly style = new Resonance();
  readonly repique = new Repique();
  readonly projectiles: ProjectileField;
  readonly notes: NoteField;
  readonly cats: CatField;
  readonly yarn: YarnField;
  readonly burp: Burp;
  readonly bear: Bear;
  readonly oni: Oni;
  readonly rain: Rain;
  readonly waves: WaveRunner;
  readonly rings: RingField;
  /** Por dónde rondan los enemigos si nadie dice otra cosa. */
  readonly home: Zone;
  /** Encuentros, puertas, campanas y jefe, si el nivel es una región. */
  readonly wax: WaxField;
  readonly region: RegionRun | null;
  /** La partida de «Sin Campana», si se está jugando. */
  readonly endless: EndlessRun | null = null;
  /** Movimientos ganados en los capítulos. */
  readonly learned = new Set<SkillId>();
  private lastRank = 0;
  private readonly echoes: { at: number; target: Enemy; damage: number; yaw: number }[] = [];
  readonly debug = { invincible: false, freezeAi: false };
  difficulty: DifficultyDef = DIFFICULTY.normal;
  /** Ticks restantes de la ralentización por esquiva perfecta. */
  enemySlow = 0;
  /** Cámara lenta dramática: la aplica el bucle principal, no altera la lógica. */
  slowmo = { scale: 1, left: 0 };
  /** Rumbo de la cámara: el grupo lo usa para no pegar desde donde no se le ve. */
  viewYaw = 0;
  private nextId = 1;

  static async create(level: LevelDef, seed = 7, character: CharacterId = MAIN, progress?: Progress, endless?: EndlessState): Promise<Simulation> {
    return new Simulation(level, await Physics.create(level), seed, CHARACTERS[character], progress, endless);
  }

  private constructor(
    readonly level: LevelDef,
    readonly physics: Physics,
    seed: number,
    readonly character: CharacterDef,
    progress?: Progress,
    endless?: EndlessState,
  ) {
    this.home = { x: 0, y: 0, z: 0, r: level.roamRadius };
    this.rng = new Rng(seed);
    this.director = new AttackDirector(this.difficulty);
    this.debris = new DebrisField(physics, this.rng);
    this.projectiles = new ProjectileField(this);
    this.notes = new NoteField(this);
    this.cats = new CatField(this);
    this.yarn = new YarnField(this);
    this.burp = new Burp(this);
    this.bear = new Bear(this);
    this.oni = new Oni(this);
    this.rain = new Rain(this);
    this.waves = new WaveRunner(this);
    this.rings = new RingField(this);
    this.wax = new WaxField(this);
    const { radius, height } = measured(character.build);
    this.player = new Player(this, physics.addCharacter(radius, height), radius, height);
    for (const r of level.residents) this.spawn(r.id, v3(r.x, r.y, r.z), r.yaw, r.calls, r.waves);
    this.region = level.region ? new RegionRun(this, level.region, progress) : null;
    if (endless) this.endless = new EndlessRun(this, endless);
  }

  setDifficulty(d: Difficulty): void {
    // Allí manda la oleada, sobre la dificultad con que se empezó.
    if (this.endless) return;
    this.difficulty = DIFFICULTY[d];
    this.director.rules = this.difficulty;
  }

  emit(e: SimEvent): void {
    this.events.push(e);
    this.endless?.hear(e);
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
    const own = this.region?.own;
    const world = own?.halted ? 0 : scale;
    for (const e of [...this.enemies]) own?.frozen?.(e) ? e.halt() : e.step(scale);
    this.rollBowls();
    this.projectiles.step(world, own?.hang);
    if (world) this.rings.step(world);
    if (world) this.wax.step(world);
    this.notes.step();
    this.cats.step();
    this.yarn.step();
    this.burp.step();
    this.bear.step();
    this.oni.step();
    this.rain.step();
    this.ringEchoes();
    this.separate();
    this.waves.tick();
    this.region?.tick();
    this.endless?.tick();
    this.tickStyle();
    this.director.tick(world);
    this.debris.tick();
    this.physics.step();
    if (this.enemies.some((e) => !e.alive)) {
      this.enemies = this.enemies.filter((e) => {
        if (!e.alive) e.body.dispose();
        return e.alive;
      });
    }
  }

  get hostiles(): number {
    let n = 0;
    for (const e of this.enemies) if (e.alive && e.foe) n++;
    return n;
  }

  // --- Resonancia y Repique ------------------------------------------------

  private tickStyle(): void {
    this.style.tick(this.repique.active);
    const { rank } = this.style;
    if (rank !== this.lastRank) this.emit({ type: 'rank', rank, up: rank > this.lastRank });
    this.lastRank = rank;
    if (this.repique.tick()) this.emit({ type: 'repique', on: false, pos: this.player.pos });
  }

  toggleRepique(): void {
    const p = this.player;
    if (this.region?.own?.burst?.()) return;
    if (this.character.bear) return this.bear.start();
    if (this.character.oni) return this.oni.start();
    if (this.character.rain) return this.rain.start();
    if (!this.character.echo) return this.burp.start();
    if (this.repique.active) {
      // Cerrarlo a tiempo guarda lo que quede.
      this.repique.stop();
      this.emit({ type: 'repique', on: false, pos: v3(p.pos.x, p.pos.y, p.pos.z) });
      return;
    }
    if (!this.repique.start()) return;
    this.emit({ type: 'repique', on: true, pos: v3(p.pos.x, p.pos.y, p.pos.z) });
    p.invuln = Math.max(p.invuln, ticks(500));
    this.slow(0.35, 8);
    for (const e of [...this.enemies]) {
      if (e.alive && e.def.brain !== 'campana' && distXZ(e.pos, p.pos) < OPENING_RADIUS && Math.abs(e.pos.y - p.pos.y) < 5) {
        this.hitEnemy(e, OPENING, yawTo(p.pos, e.pos), { source: 'repique' });
      }
    }
  }

  private ringEchoes(): void {
    while (this.echoes.length && this.echoes[0]!.at <= this.tick) {
      const { target, damage, yaw } = this.echoes.shift()!;
      if (!target.alive) continue;
      this.emit({ type: 'echo', pos: v3(target.pos.x, target.pos.y + target.height * 0.55, target.pos.z) });
      this.hitEnemy(target, echoHit(damage), yaw, { source: 'eco' });
    }
  }

  // --- Combate --------------------------------------------------------------

  hitEnemy(e: Enemy, hit: HitWindow, yaw: number, mod: HitModifiers): void {
    if (e.immune) return;
    if (e.def.id === 'gatera') return this.region?.paw(e, mod);
    if (e.def.id === 'diana') return this.region?.own?.struck?.(e, hit, mod);
    const left = this.region?.own?.temper?.(e, hit, yaw, mod);
    if (left === null) return;
    if (left) hit = left;
    const mine = mod.source === 'ataque';
    const bell = e.def.brain === 'campana';
    if (mine && !bell && e.seals > 0) hit = this.collect(e, hit, yaw, mod);
    if (mine && this.bear.on) hit = clawed(hit);
    if (mine && this.oni.on) hit = fierce(hit);
    if (hit.bowl) yaw = this.aimBowl(e, yaw);
    const boost = this.style.damage * (this.repique.active ? 1.2 : 1) * (this.endless?.kit.outgoing(e, mod) ?? 1);
    const res = e.takeHit(hit, yaw, mod.source === 'eco' ? mod : { ...mod, mul: (mod.mul ?? 1) * boost });
    const p = this.player;
    const by = mine ? (mod.by ?? { id: p.attack!.id, serial: p.attackSerial }) : null;
    const weapon = by ? WEAPONS[attackById(by.id).weapon] : null;
    if (by && !bell) {
      this.style.hit(by.id, by.serial, hit.power);
      this.repique.gain((hit.power === 'ligero' ? 0.005 : hit.power === 'pesado' ? 0.01 : 0.04) * (1 + this.style.rank * 0.12));
      const { echo } = this.character;
      if (echo && this.repique.active) this.echoes.push({ at: this.tick + echo.delay + Math.ceil((hit.hitstop * 60) / 1000), target: e, damage: res.damage * echo.share, yaw });
      if (this.oni.on && attackById(by.id).weapon === 'penultima') this.oni.follow(e, res.damage, yaw, hit.hitstop);
    }
    if (res.reaction === 'rotura') this.style.bonus(26);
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
      kind: e.def.id,
      ...(by && { attack: by.id }),
    });
    if (e.def.brain === 'campana') e.toll();
    if (hit.bowl && !lethal && !bell) e.bowl = { damage: hit.bowl, done: new Set([e.id]) };
    if (e.state === 'rendido' && mine) this.region?.boss.finish();
    if (hit.power === 'devastador') this.slow(0.3, 9);
    if (lethal) {
      this.style.bonus(8);
      this.repique.gain(0.012);
      e.die(yaw);
    }
    if (!weapon || bell) return;
    if (weapon.seals === 'eco') {
      // Cada bala cuenta, también las del mismo abanico.
      if (!lethal && e.addSeal(--this.bullets, ECO.max)) this.emit({ type: 'seal', targetId: e.id, pos: v3(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z), count: e.seals, echo: true });
    } else if (weapon.seals === 'detona' && e.seals > 0) this.detonate(e, yaw);
    else if ((weapon.seals === 'deja' || weapon.seals === 'araña') && !lethal && e.addSeal(by!.serial)) {
      this.emit({ type: 'seal', targetId: e.id, pos: v3(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z), count: e.seals, ...(weapon.seals === 'araña' && { claw: true }) });
    }
  }

  /** Un toque de veneno: duele y puede matar, sin mover ni interrumpir a nadie. */
  sicken(e: Enemy, damage: number): void {
    const lethal = e.hp <= 0;
    this.emit({ type: 'poisonTick', targetId: e.id, pos: v3(e.pos.x, e.pos.y + e.height * 0.7, e.pos.z), damage, lethal });
    if (!lethal) return;
    this.style.bonus(8);
    e.die(yawTo(this.player.pos, e.pos));
  }

  /** La Barra cobra los arañazos: el mismo golpe, con más daño y más empuje. Los que elevan no pierden su altura. */
  private collect(e: Enemy, hit: HitWindow, yaw: number, mod: HitModifiers): HitWindow {
    if (WEAPONS[attackById(mod.by?.id ?? this.player.attack!.id).weapon].seals !== 'cobra') return hit;
    const n = e.seals;
    e.seals = 0;
    const extra = CLAW_BONUS[n - 1]!;
    this.emit({ type: 'collect', pos: v3(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z), count: n, yaw });
    this.style.feat(`marcas${n}`, 7 * n);
    this.repique.gain(0.006 * n);
    if (n === MAX_SEALS) this.slow(0.4, 4);
    const carries = this.player.grounded && hit.lift >= 0 && hit.lift < 10;
    return {
      ...hit, damage: hit.damage + extra.damage, guardDamage: hit.guardDamage + extra.damage,
      hitstop: Math.max(hit.hitstop, 50 + n * 20),
      ...(carries && { push: Math.max(0, hit.push) + extra.push }),
      ...(carries && extra.bowl && { lift: Math.max(hit.lift, 4), heft: Math.max(hit.heft ?? 0, 5.5), bowl: Math.max(hit.bowl ?? 0, extra.bowl) }),
    };
  }

  /** El batazo se desvía un poco hacia el Mudo que tenga más a tiro. */
  private aimBowl(e: Enemy, yaw: number): number {
    let best = BOWL_AIM;
    let out = yaw;
    for (const o of this.enemies) {
      if (o === e || !o.alive || !o.foe || distXZ(o.pos, e.pos) > BOWL_RANGE) continue;
      const to = yawTo(e.pos, o.pos);
      const off = Math.abs(wrapAngle(to - yaw));
      if (off < best) [best, out] = [off, to];
    }
    return out;
  }
  /** Los que van despedidos arrollan a quien encuentran. Cada choque los frena. */
  private rollBowls(): void {
    for (const e of [...this.enemies]) {
      const b = e.bowl;
      if (!b || e.freeze > 0) continue;
      if (!e.alive || !(e.state === 'aire' || e.state === 'retroceso') || Math.hypot(e.vel.x, e.vel.z) < BOWL_SPEED) {
        e.bowl = null;
        continue;
      }
      for (const o of [...this.enemies]) {
        if (b.done.has(o.id) || !o.alive || o.immune || o.def.brain === 'campana') continue;
        if (distXZ(e.pos, o.pos) > e.radius + o.radius + 0.35 || e.pos.y > o.pos.y + o.height || o.pos.y > e.pos.y + e.height) continue;
        b.done.add(o.id);
        this.hitEnemy(o, crashHit(b.damage), yawTo(e.pos, o.pos), { source: 'choque' });
        // Quien choca con alguien que no puede salir de la arena, tampoco sale.
        if (e.flung) o.flung = e.flung;
        this.style.feat('bolos', 12);
        e.vel.x *= 0.7;
        e.vel.z *= 0.7;
      }
    }
  }

  /** Meridiana hace sonar los sellos de `e`: le duele a quien los lleva y, si son varios, a quien esté cerca. */
  private detonate(e: Enemy, yaw: number): void {
    const n = e.seals;
    e.seals = 0;
    const { radius, hit } = DETONATION[n - 1]!;
    const at = v3(e.pos.x, e.pos.y + e.height * 0.55, e.pos.z);
    this.emit({ type: 'detonate', pos: at, count: n, radius, yaw });
    this.style.feat(`sellos${n}`, 8 * n);
    this.repique.gain(0.008 * n);
    if (n === MAX_SEALS) this.slow(0.4, 5);
    const near = [...this.enemies].filter((o) => o !== e && o.alive && o.def.brain !== 'campana' && distXZ(o.pos, e.pos) < radius + o.radius && Math.abs(o.pos.y - e.pos.y) < 3);
    if (e.alive) this.hitEnemy(e, hit, yaw, { source: 'sello' });
    for (const o of near) this.hitEnemy(o, hit, yawTo(e.pos, o.pos), { source: 'sello', mul: 0.5 });
  }

  private bullets = 0;
  /** La vaina se cierra: cada eco se convierte en un corte. Devuelve cuántos había. */
  burstEchoes(): number {
    let total = 0;
    const burst: { pos: Vec3; n: number }[] = [];
    const clean = this.enemies.filter((e) => e.alive && !e.immune && e.foe && e.seals === 0);
    for (const e of [...this.enemies]) {
      const n = e.seals;
      if (!e.alive || e.immune || n === 0) continue;
      e.seals = 0;
      total += n;
      burst.push({ pos: v3(e.pos.x, e.pos.y, e.pos.z), n });
      const yaw = yawTo(this.player.pos, e.pos);
      this.emit({ type: 'echoBurst', targetId: e.id, pos: v3(e.pos.x, e.pos.y + e.height * 0.55, e.pos.z), count: n, yaw });
      this.style.feat(`ecos${Math.ceil(n / 2)}`, 4 * n);
      this.repique.gain(0.004 * n);
      if (n >= ECO.full) this.slow(0.4, 5);
      this.hitEnemy(e, echoCut(n), yaw, { source: 'sello' });
    }
    // Los de al lado reciben parte del mayor que tengan cerca.
    for (const e of clean) {
      let best: (typeof burst)[number] | null = null;
      for (const b of burst) if (distXZ(b.pos, e.pos) < ECO.near + e.radius && Math.abs(b.pos.y - e.pos.y) < 2.5 && b.n > (best?.n ?? 0)) best = b;
      if (best && e.alive) this.hitEnemy(e, echoCut(best.n), yawTo(best.pos, e.pos), { source: 'sello', mul: ECO.splash });
    }
    return total;
  }

  onEnemyDeath(e: Enemy, yaw: number): void {
    const last = !this.enemies.some((o) => o !== e && o.alive && o.foe);
    this.debris.burst(e.pos, yaw, 5 + Math.hypot(e.vel.x, e.vel.z) * 0.7);
    this.emit({ type: 'death', enemyId: e.id, kind: e.def.id, pos: v3(e.pos.x, e.pos.y, e.pos.z), yaw, last });
    if (last) this.slow(0.28, 10);
  }

  slow(scale: number, forTicks: number): void {
    this.slowmo = { scale, left: forTicks };
  }

  slowEnemies(forTicks: number): void {
    this.enemySlow = forTicks;
  }

  respawnPlayer(died: boolean): void {
    if (died && this.endless) return this.endless.fall();
    const s = this.region?.respawnSpot(died) ?? this.level.spawn;
    this.player.respawnAt(s.x, s.y, s.z, s.yaw);
    this.player.invuln = ticks(1200);
    if (died) this.player.hp = this.player.maxHp;
    this.projectiles.items.length = 0;
    this.notes.items.length = 0;
    this.cats.dismiss();
    this.rings.items.length = 0;
    this.yarn.items.length = 0;
    this.wax.clear();
    this.emit({ type: 'respawn', pos: v3(s.x, s.y, s.z), yaw: s.yaw });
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

  spawn(id: EnemyId, p: Vec3, yaw: number, squad: Squad | null = null, waves = false, zone: Zone = this.home, chime: string | null = null): Enemy | null {
    if (id !== 'diana' && this.enemies.filter((e) => e.def.id !== 'diana').length >= MAX_ENEMIES + this.level.residents.length + (this.level.region?.chimes.length ?? 0) + (this.level.region?.gateras?.length ?? 0)) return null;
    const { radius, height } = ENEMIES[id];
    const enemy = new Enemy(this, this.nextId++, id, p, yaw, this.physics.addCharacter(radius, height), squad, waves, zone, chime);
    enemy.body.teleport(p);
    this.enemies.push(enemy);
    return enemy;
  }

  callEnemies(n: number): void {
    this.summon({ pabilo: n });
  }

  /** Hace aparecer Mudos alrededor de la Tañedora, siempre sobre el suelo de la arena. */
  summon(squad: Squad, zone: Zone = this.region?.zone ?? this.home): void {
    // Repartidos: que no salgan todos los escudos juntos.
    const kinds: HostileId[] = [];
    const left = { ...squad };
    while (Object.values(left).some((n) => n > 0)) {
      for (const k of Object.keys(left) as HostileId[]) if (left[k]! > 0 && left[k]!--) kinds.push(k);
    }
    const count = Math.min(kinds.length, MAX_ENEMIES - this.hostiles);
    const c = this.player.pos;
    const base = this.rng.range(0, Math.PI * 2);
    for (let i = 0; i < count; i++) {
      const a = base + (i / count) * Math.PI * 2;
      const kind = kinds[i]!;
      const r = ENEMIES[kind].ranged ? this.rng.range(10, 13) : this.rng.range(6, 10);
      let x = c.x + Math.sin(a) * r;
      let z = c.z + Math.cos(a) * r;
      const far = Math.hypot(x - zone.x, z - zone.z);
      const lim = zone.r - 2;
      if (far > lim) {
        x = zone.x + (x - zone.x) * (lim / far);
        z = zone.z + (z - zone.z) * (lim / far);
      }
      const ground = this.physics.raycast(x, zone.y + 3, z, 0, -1, 0, 6);
      const p = v3(x, zone.y + (ground ? 3 - ground.dist + 0.05 : 0.05), z);
      this.spawn(kind, p, yawTo(p, c), null, false, zone);
      this.emit({ type: 'spawn', pos: p });
    }
  }

  /** Quita a los enemigos invocados; los residentes de la sala se quedan. */
  clearHostiles(): void {
    this.waves.stop();
    this.projectiles.items.length = 0;
    for (const e of this.enemies) if (e.foe) e.die(e.yaw);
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
    if (a === this.player.carried || b === this.player.carried) return;
    const fixedA = a.def.anchored || a.freeze > 0 || a.state === 'enterrado';
    const fixedB = b instanceof Enemy ? b.def.anchored || b.freeze > 0 || b.state === 'enterrado' : b.freeze > 0 || a.foe;
    // Con el oso, Pano aparta a todos: a nadie por el borde.
    const brink = this.bear.on && a.grounded && !a.footed(a.pos.x + Math.sin(yaw) * a.radius, a.pos.z + Math.cos(yaw) * a.radius, a.pos.y);
    if (!fixedA && !brink) this.nudge(a, yaw, fixedB ? push * 2 : push);
    if (!fixedB) this.nudge(b, yaw + Math.PI, fixedA ? push * 2 : push);
  }

  private nudge(e: Enemy | Player, yaw: number, dist: number): void {
    const m = e.body.move(e.pos, Math.sin(yaw) * dist, 0, Math.cos(yaw) * dist, false);
    e.pos.x += m.dx;
    e.pos.z += m.dz;
  }
}
