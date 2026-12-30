import { distXZ, v3, yawTo, type Vec3 } from '../../core/math';
import { Rng } from '../../core/rng';
import { ticks } from '../../core/time';
import type { CharacterId } from '../characters';
import { DIFFICULTY, type Difficulty, type DifficultyDef } from '../combat/damage';
import { ENEMIES, GLINT_MS, type EnemyDef, type HostileId, type Squad } from '../enemies/defs';
import type { Enemy } from '../enemies/enemy';
import type { SimEvent } from '../events';
import type { Simulation } from '../sim';
import { boonOf, poolFor, topOf, type BoonId } from './boons';
import { BOSS, COST, FORMATIONS, LAYERS, PRESSURE, RUN, TRIAL, arenaOf, budget } from './data';
import { BoonKit } from './kit';
import { MODIFIERS, TRABA, worthOf, type ModifierId } from './modifiers';
import { SCORE, Tally, newSheet, type Sheet } from '../score';

export type EndlessMode = 'oleadas' | 'jefes';
/** Una partida del modo, entera y en datos: pasa de una arena a la siguiente y se puede guardar. */
export interface EndlessState {
  mode: EndlessMode;
  seed: number;
  /** Fijada al empezar: los récords de una partida son de una sola dificultad. */
  difficulty: Difficulty;
  /** Oleada en curso, o la última vencida. */
  wave: number;
  boons: Partial<Record<BoonId, number>>;
  bought: readonly BoonId[];
  /** Trabas con que se entró. */
  mods: readonly ModifierId[];
  /** Ticks de pelea. Ni los respiros ni las cartas cuentan. */
  time: number;
  hp: number | null;
  charge: number;
  style: number;
  /** Ya ha gastado Última vuelta. */
  saved: boolean;
  sheet: Sheet;
  /** Maestría al máximo: la definitiva trae su variante. */
  encore?: boolean;
}
export const newRun = (mode: EndlessMode, seed: number, difficulty: Difficulty, bought: readonly BoonId[] = [], mods: readonly ModifierId[] = []): EndlessState => ({
  mode, seed, difficulty, wave: 0, boons: {}, bought, mods, time: 0, hp: null, charge: 0, style: 0, saved: false, sheet: newSheet(),
});

/** Todos los jefes de la historia: añadir uno a `ENEMIES` lo suma al contrarreloj. Los de los capítulos se quedan en ellos. */
export const ALL_BOSSES = (Object.keys(ENEMIES) as HostileId[]).filter((id) => ENEMIES[id].rank === 'jefe' && !ENEMIES[id].chapter);

/** Reparte un presupuesto según la mezcla de una formación, con lo que ya haya aparecido. */
function fill(mix: Squad, points: number, wave: number): Squad {
  const kinds = (Object.keys(mix) as (keyof typeof COST)[]).filter((k) => wave >= COST[k].from);
  const unit = kinds.reduce((n, k) => n + mix[k]! * COST[k].cost, 0);
  const out: Squad = {};
  for (const k of kinds) out[k] = Math.max(1, Math.round((mix[k]! * points) / unit));
  if (out.sacristan) out.sacristan = Math.min(out.sacristan, 1 + Math.floor(wave / 10));
  return out;
}
const size = (s: Squad): number => Object.values(s).reduce((a, n) => a + n, 0);

export interface WavePlan {
  names: string[];
  boss: HostileId | null;
  /** Tandas, en orden. */
  squads: Squad[];
}
/** Lo que trae la oleada `w` de una partida: con la misma semilla, siempre lo mismo. `crowded`: con Aforo completo. */
export function planWave(seed: number, w: number, crowded = false): WavePlan {
  const rng = new Rng(seed * 7919 + w * 104729);
  if (w % RUN.bossEvery === 0) {
    const n = w / RUN.bossEvery - 1;
    const boss = BOSS.order[n % BOSS.order.length]!;
    return { names: [ENEMIES[boss].name], boss, squads: [{ [boss]: 1, ...(crowded && TRABA.aforo.escort), ...BOSS.escort[Math.min(n, BOSS.escort.length - 1)] }] };
  }
  const layers = LAYERS.filter((from) => w >= from).length;
  const known = FORMATIONS.filter((f) => w >= f.from);
  // Las de siempre se van quedando atrás: manda lo último que se ha aprendido.
  const late = known.slice(-6);
  const squads: Squad[] = [];
  const names: string[] = [];
  for (let i = 0; i < layers; i++) {
    const fresh = late.filter((f) => !names.includes(f.name));
    const f = i === 0 && known.at(-1)!.from === w ? known.at(-1)! : rng.pick(fresh.length ? fresh : late);
    names.push(f.name);
    // Una tanda demasiado grande se reparte en varias iguales.
    const whole = fill(f.mix, (budget(w) * (crowded ? TRABA.aforo.crowd : 1)) / layers, w);
    const parts = Math.ceil(size(whole) / RUN.batch);
    const first = squads.length;
    for (let k = 0; k < parts; k++) squads.push({});
    let at = 0;
    for (const [kind, n] of Object.entries(whole) as [HostileId, number][]) {
      for (let k = 0; k < n; k++) {
        const into = squads[first + (at++ % parts)]!;
        into[kind] = (into[kind] ?? 0) + 1;
      }
    }
  }
  return { names, boss: null, squads };
}

/** Un Mudo caído que va a reventar. */
export interface Fuse {
  pos: Vec3;
  left: number;
  owner: Enemy;
  warned: boolean;
}
const FUSE = ticks(TRABA.traca.delay);

type Phase = 'calma' | 'pelea' | 'respiro' | 'elige' | 'mudanza' | 'fin';

/** La partida de «Sin Campana» o del contrarreloj, dentro de una simulación. */
export class EndlessRun {
  phase: Phase = 'calma';
  /** Cartas entre las que se elige ahora. */
  offer: BoonId[] = [];
  readonly kit: BoonKit;
  readonly tally: Tally;
  /** Contrarreloj terminado. */
  won = false;
  private over: number | null = null;
  private wait = ticks(RUN.intro);
  private plan: WavePlan | null = null;
  private pending: Squad[] = [];
  private clean = true;
  private readonly scaled = new Map<string, EnemyDef>();
  /** Trabas en juego. */
  private readonly mods: ReadonlySet<ModifierId>;
  readonly fuses: Fuse[] = [];

  constructor(private readonly sim: Simulation, readonly state: EndlessState) {
    this.kit = new BoonKit(sim, state.boons, state.encore);
    this.mods = new Set(state.mods);
    if (this.has('vidrio')) this.kit.force = TRABA.vidrio.deals;
    this.tally = new Tally(state.sheet, () => sim.style.rank);
    this.weigh();
    const p = sim.player;
    if (state.hp !== null) p.hp = state.hp;
    sim.repique.charge = state.charge;
    this.tune();
    sim.style.value = state.style;
    this.press();
  }

  get who(): CharacterId {
    return this.sim.character.id;
  }
  /** Jefe en pie. */
  get boss(): Enemy | null {
    return this.sim.enemies.find((e) => e.alive && e.def.rank === 'jefe') ?? null;
  }
  /** Oleadas ya vencidas. */
  get cleared(): number {
    return this.over ?? (this.phase === 'pelea' ? this.state.wave - 1 : this.state.wave);
  }
  get left(): number {
    return this.sim.hostiles + this.pending.reduce((n, s) => n + size(s), 0);
  }

  has(id: ModifierId): boolean {
    return this.mods.has(id);
  }
  /** Parte de su paso que llevan los Mudos. */
  get hurry(): number {
    return this.has('prisa') ? TRABA.prisa.pace : 1;
  }
  /** Parte que queda de la parada y de la esquiva perfecta. */
  get ear(): number {
    return this.has('oido') ? TRABA.oido.window : 1;
  }
  /** Lo que tarda en cargarse la definitiva. */
  private tune(): void {
    this.sim.repique.gift = this.has('remate') ? 0 : this.kit.charge;
  }

  // --- Lo que aprieta ---------------------------------------------------------

  /** Las reglas de la oleada, sobre la dificultad con que se empezó. */
  private press(): void {
    const base = DIFFICULTY[this.state.difficulty];
    const w = this.state.mode === 'jefes' ? 1 : Math.max(1, this.state.wave);
    const n = w / RUN.bossEvery - 1;
    const calm = this.state.mode === 'oleadas' && Number.isInteger(n) ? BOSS.hurt[Math.min(Math.max(0, n), BOSS.hurt.length - 1)]! : 1;
    const rules: DifficultyDef = {
      ...base,
      enemyDamage: calm * base.enemyDamage * (1 + (w - 1) * PRESSURE.hurt + Math.max(0, w - PRESSURE.late.from) ** 2 * PRESSURE.late.grow) * (this.has('vidrio') ? TRABA.vidrio.hurts : 1),
      maxAttackers: Math.min(PRESSURE.attackersMax, base.maxAttackers + Math.floor((w - 1) / PRESSURE.attackersEvery)),
      landingGap: Math.max(Math.min(PRESSURE.landingMin, base.landingGap), base.landingGap * (1 - (w - 1) * 0.02)),
      patience: base.patience * Math.max(PRESSURE.patienceMin, 1 - (w - 1) * PRESSURE.patience) * (this.has('prisa') ? TRABA.prisa.patience : 1),
    };
    this.sim.difficulty = this.sim.director.rules = rules;
  }
  /** Lo que vale cada punto en esta partida. */
  private weigh(): void {
    this.tally.factor = SCORE.difficulty[this.state.difficulty] * worthOf(this.state.mods) * (1 + (this.kit.lvl('avaricia') ? this.kit.v('avaricia', 'puntos') : 0));
  }
  /** La ficha de un enemigo, con lo que le toca en esta oleada. */
  toughen(def: EnemyDef): EnemyDef {
    const { mode, wave } = this.state;
    const key = `${def.id}${wave}`;
    let out = this.scaled.get(key);
    if (!out) {
      const n = Math.max(0, wave / RUN.bossEvery - 1);
      const k = def.rank === 'jefe' ? (mode === 'jefes' ? TRIAL.hp : Math.min(BOSS.max, BOSS.hp + BOSS.grow * n)) : Math.min(PRESSURE.hpMax, 1 + (wave - 1) * PRESSURE.hp);
      const old = this.has('cera');
      this.scaled.set(key, (out = { ...def, hp: Math.round(def.hp * k * (old ? TRABA.cera.hp : 1)), guard: Math.round(def.guard * (old ? TRABA.cera.guard : 1)) }));
    }
    return out;
  }

  // --- Lo que consulta la simulación -------------------------------------------

  /** Cuánto cura un golpe, de lo que curaría en la historia. */
  get healing(): number {
    return this.fasting || this.kit.lvl('sed') ? 0 : 1 / (1 + Math.max(0, this.state.wave - 1) * PRESSURE.heal);
  }
  /** Nada cura. */
  get fasting(): boolean {
    return this.has('ayuno');
  }
  /** El golpe la tumbaría: ¿se queda en pie? */
  rescue(): boolean {
    if (!this.kit.lvl('vuelta') || this.state.saved) return false;
    this.state.saved = true;
    const p = this.sim.player;
    p.hp = this.kit.v('vuelta', 'vida');
    p.invuln = ticks(1500);
    this.sim.emit({ type: 'revive', pos: v3(p.pos.x, p.pos.y, p.pos.z) });
    this.kit.burst(p.pos, 6, 40, 'pesado');
    return true;
  }
  hear(e: SimEvent): void {
    if (e.type === 'playerHit') this.clean = false;
    if (e.type === 'death') this.remains(e.enemyId);
    this.tally.hear(e);
    this.kit.hear(e);
  }
  /** Lo que deja un Mudo al caer, según las trabas. */
  private remains(id: number): void {
    const owner = this.sim.enemies.find((e) => e.id === id);
    if (!owner) return;
    const at = v3(owner.pos.x, owner.pos.y, owner.pos.z);
    if (this.has('tibio')) this.kit.later(1, () => this.sim.wax.pour(at, TRABA.tibio.radius, ticks(TRABA.tibio.life)));
    if (this.has('traca')) this.fuses.push({ pos: at, left: FUSE, owner, warned: false });
  }
  /** Revientan donde cayeron, con la antelación de cualquier otro golpe. */
  private burn(): void {
    const { player: p } = this.sim;
    const { radius, height, damage, push } = TRABA.traca;
    for (let i = this.fuses.length - 1; i >= 0; i--) {
      const f = this.fuses[i]!;
      f.left--;
      const under = p.alive && distXZ(f.pos, p.pos) < radius + p.radius && Math.abs(p.pos.y - f.pos.y) < height;
      if (!f.warned && under && f.left <= ticks(GLINT_MS) && f.left > ticks(GLINT_MS) - 3) {
        f.warned = true;
        this.sim.emit({ type: 'glint', enemyId: -1, pos: v3(p.pos.x, p.pos.y + 1.9, p.pos.z), parryable: false });
      }
      if (f.left > 0) continue;
      this.fuses.splice(i, 1);
      this.sim.emit({ type: 'shock', pos: f.pos, radius, power: 'pesado' });
      // A quien se mete cuando ya era tarde para avisar, no le da.
      if (under && f.warned) p.receive(f.owner, damage, push, false, yawTo(f.pos, p.pos));
    }
  }
  /** Ha caído: aquí no se reaparece. */
  fall(): void {
    this.end(false);
  }
  /** La partida se deja a medias: cuenta lo hecho. */
  quit(): void {
    this.end(false);
  }
  private end(won: boolean): void {
    if (this.phase === 'fin') return;
    const wave = this.cleared;
    this.phase = 'fin';
    this.over = wave;
    this.won = won;
    this.sim.emit({ type: 'endlessOver', won, wave });
  }

  // --- La marcha ----------------------------------------------------------------

  tick(): void {
    this.kit.tick();
    if (this.fuses.length) this.burn();
    if (!this.sim.player.alive) return;
    if (this.phase !== 'fin') this.tally.tick();
    switch (this.phase) {
      case 'calma':
        if (--this.wait <= 0) this.launch();
        break;
      case 'pelea': {
        this.state.time++;
        const { hostiles } = this.sim;
        if (this.pending.length && hostiles <= RUN.overlap) this.sim.summon(this.pending.shift()!);
        else if (!this.pending.length && hostiles === 0) this.win();
        break;
      }
      case 'respiro':
        if (--this.wait <= 0) this.after();
        break;
      case 'elige':
        if (this.chosen >= 0) this.take(this.chosen);
        break;
      default:
    }
  }

  private launch(): void {
    const { state, sim } = this;
    state.wave++;
    this.press();
    if (state.mode === 'jefes') {
      const boss = ALL_BOSSES[state.wave - 1]!;
      this.plan = { names: [ENEMIES[boss].name], boss, squads: [{ [boss]: 1 }] };
    } else this.plan = planWave(state.seed, state.wave, this.has('aforo'));
    this.pending = [...this.plan.squads];
    this.clean = true;
    this.phase = 'pelea';
    sim.emit({ type: 'endlessWave', wave: state.wave, names: this.plan.names, boss: this.plan.boss !== null });
    sim.summon(this.pending.shift()!);
  }
  private win(): void {
    const { state, sim } = this;
    const boss = this.plan!.boss !== null;
    this.phase = 'respiro';
    this.wait = ticks(RUN.rest);
    sim.projectiles.items.length = 0;
    sim.player.mend(state.mode === 'jefes' ? TRIAL.mend : boss ? RUN.mend.boss : RUN.mend.wave);
    sim.emit({ type: 'endlessClear', wave: state.wave, clean: this.clean, boss });
  }
  private after(): void {
    const { state } = this;
    if (state.mode === 'jefes') {
      if (state.wave >= ALL_BOSSES.length) return this.end(true);
      return this.settle();
    }
    if (this.has('baraja') && state.wave % TRABA.baraja.every) return this.settle();
    this.offer = this.draw();
    if (!this.offer.length) return this.settle();
    this.phase = 'elige';
    this.sim.emit({ type: 'boonOffer', wave: state.wave });
  }
  /** Tres cartas distintas; las de quien juega salen algo más. */
  private draw(): BoonId[] {
    const { state } = this;
    const rng = new Rng(state.seed * 31 + state.wave * 613);
    const voids = state.mods.flatMap((id) => MODIFIERS[id].voids ?? []);
    const pool = poolFor(this.who, state.bought).filter((id) => !voids.includes(id) && this.kit.lvl(id) < topOf(id) && !(id === 'vuelta' && state.saved));
    const out: BoonId[] = [];
    while (pool.length && out.length < RUN.offers) {
      const weight = (id: BoonId): number => (boonOf(id).who ? 1.7 : 1);
      let r = rng.next() * pool.reduce((n, id) => n + weight(id), 0);
      const i = Math.max(0, pool.findIndex((id) => (r -= weight(id)) <= 0));
      out.push(...pool.splice(i, 1));
    }
    return out;
  }
  /** Se resuelve en el tick siguiente: lo que anuncia no puede perderse entre dos. */
  choose(i: number): void {
    if (this.phase === 'elige' && this.offer[i]) this.chosen = i;
  }
  private chosen = -1;
  private take(i: number): void {
    this.chosen = -1;
    const id = this.offer[i]!;
    const level = (this.state.boons[id] = this.kit.lvl(id) + 1);
    this.offer = [];
    this.tune();
    this.weigh();
    this.sim.emit({ type: 'boon', id, level });
    this.settle();
  }
  /** Siguiente oleada, aquí o en la arena siguiente. */
  private settle(): void {
    const { mode, wave } = this.state;
    if (mode === 'oleadas' && arenaOf(wave + 1) !== arenaOf(wave)) {
      this.phase = 'mudanza';
      this.sim.emit({ type: 'arenaChange', to: arenaOf(wave + 1) });
      return;
    }
    this.phase = 'calma';
    this.wait = ticks(RUN.ready);
  }

  /** Lo que se lleva a la arena siguiente. */
  carry(): EndlessState {
    const { sim } = this;
    return { ...structuredClone(this.state), hp: Math.max(1, sim.player.hp), charge: sim.repique.charge, style: sim.style.value };
  }
}
