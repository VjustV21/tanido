import { Vector3 } from 'three';
import { AudioEngine } from './audio/audio';
import type { Floor } from './audio/blows';
import { CAST, type Character } from './characters';
import { clamp, distXZ } from './core/math';
import { bestTime, chapterOpen, loadSave, record, writeSave, type SaveGame } from './core/save';
import { loadSettings, saveSettings } from './core/settings';
import { DT } from './core/time';
import { InputManager } from './input/input';
import { Rumble } from './input/rumble';
import { FollowCamera } from './render/camera';
import { DebugDraw } from './render/debugDraw';
import { EnemyRigs } from './render/enemyRig';
import { focus } from './render/materials';
import { Performer } from './render/performer';
import { GroundRings } from './render/fx/groundRings';
import { EndlessFx } from './render/fx/endlessFx';
import { WaxPools } from './render/fx/waxPools';
import { chapterStage } from './render/chapters';
import { RegionScenery } from './render/regionScenery';
import { Scenery, type Stage } from './render/scenery';
import { Foyer } from './render/showroom/foyer';
import { facesOf } from './render/showroom/portraits';
import { View } from './render/view';
import { ARENA_LOOKS } from './render/world/looks';
import { CHARACTER_IDS, measured, type CharacterId } from './sim/characters';
import { RANKS } from './sim/combat/resonance';
import type { WeaponId } from './sim/combat/types';
import type { BoonId } from './sim/endless/boons';
import { arenaOf } from './sim/endless/data';
import { newRun, type EndlessMode, type EndlessState } from './sim/endless/run';
import { CHAPTERS, CHAPTER_IDS, CHAPTER_SKILL, LEVELS, REGION_IDS, chapterOf, isArena, isChapter, isOpen, isRegion, regionOf, type ChapterId, type LevelId, type RegionId } from './sim/level';
import { opensUltimate, type SimEvent } from './sim/events';
import { floorAt } from './sim/level/floor';
import type { Progress, RegionDef } from './sim/level/types';
import { newProgress, type RegionRun } from './sim/region';
import { SCORE, Tally, newSheet } from './sim/score';
import { Simulation } from './sim/sim';
import { DebugPanel } from './ui/debugPanel';
import { SoundRoom } from './ui/soundRoom';
import { Hud } from './ui/hud';
import { Menu, status, type Journey, type Tale } from './ui/menu';
import { BoonCards } from './ui/cards';
import { TalkBox } from './ui/talk';
import { learnt } from './ui/moves';
import { CHAPTER_TEXT } from './textos';
import { Selector } from './ui/selector';
import { CHAPTER_ITEMS, KIND_NAME, LEVELS_AT, MASTERY, boonsOf, levelAt, wornOf, type Item } from './extras/catalog';
import { bank, buy, dismiss, forget, wear, loadLedger, worthTelling, writeLedger, type Receipt, type Session } from './extras/ledger';
import { RESULT_POSE } from './extras/poses';
import { Summary } from './ui/summary';

function journeyOf(r: RegionDef, p: Progress | undefined): Journey | null {
  if (!p) return null;
  return {
    place: r.checkpoints.find((c) => c.id === p.checkpoint)!.name, seconds: p.time, deaths: p.deaths, done: p.done,
    echoes: [r.echoes.filter((e) => p.echoes.includes(e.id)).length, r.echoes.length],
    fights: [r.encounters.filter((e) => p.cleared.includes(e.id)).length, r.encounters.length],
  };
}
const MAX_STEPS = 5;
/** La región que cuenta en una partida: la última en la que se ha jugado, si sigue abierta. */
/** Lo ganado, en frases: Ecos y lo que trae cada nivel nuevo. */
function gainsOf({ ecos, level: [from, to], session }: Receipt): string[] {
  const out = ecos ? [`+${ecos} ${ecos === 1 ? 'Eco' : 'Ecos'}`] : [];
  if (to > from) {
    out.push(`Maestría: nivel ${to}`);
    out.push(...MASTERY[session.who].filter((i) => i.level! > from && i.level! <= to).slice(-2).map((i) => `${KIND_NAME[i.kind]}: ${i.name}`));
  }
  return out;
}
/** Lo que queda por encontrar en una región ya terminada. Cuánto, nunca dónde. */
function missingIn(def: RegionDef, p: Progress): string[] {
  const left = (all: readonly { id: string }[], had: readonly string[]): number => all.filter((x) => !had.includes(x.id)).length;
  const n = [left(def.echoes, p.echoes), left(def.encounters, p.cleared), left(def.chimes, p.rung)] as const;
  const out = [
    n[0] && `${n[0]} ${n[0] === 1 ? 'secreto' : 'secretos'}`,
    n[1] && `${n[1]} ${n[1] === 1 ? 'encuentro' : 'encuentros'}`,
    n[2] && `${n[2]} ${n[2] === 1 ? 'campana' : 'campanas'}`,
  ].filter(Boolean);
  return [out.length ? `Te queda por encontrar: ${out.join(', ')}.` : 'No queda nada por encontrar.'];
}
/** Un nombre que no se repite. */
const newId = (): string => `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
const hereOf = (save?: SaveGame | null): RegionId => REGION_IDS.find((id) => id === save?.last && isOpen(id, save.regions ?? {})) ?? REGION_IDS[0]!;

/** Une simulación (60 Hz fijos) y presentación (a la frecuencia de la pantalla). */
export class Game {
  readonly settings = loadSettings();
  readonly view: View;
  readonly input: InputManager;
  readonly camera: FollowCamera;
  readonly audio = new AudioEngine();
  readonly hud: Hud;
  readonly menu: Menu;
  readonly debug: DebugPanel;
  private readonly rumble: Rumble;
  private performer: Performer;
  private readonly enemies: EnemyRigs;
  private scenery: Stage;
  private readonly rings: GroundRings;
  private readonly wax: WaxPools;
  private readonly perks: EndlessFx;
  readonly cards: BoonCards;
  /** Conversaciones de los capítulos. */
  readonly talk: TalkBox;
  /** La partida de «Sin Campana» en curso: la próxima arena se monta con ella. */
  private run: EndlessState | null = null;
  /** Marcas y sesión abierta. Aparte de las partidas de la historia. */
  readonly ledger = loadLedger();
  readonly summary: Summary;
  /** Identifica la sesión en curso. */
  private session = '';
  /** Apunta lo que se hace en una región. En «Sin Campana» lo lleva su partida. */
  private tally: Tally | null = null;
  private sinceNoted = 0;
  /** Se está montando la arena siguiente: nada avanza. */
  private moving = false;
  private readonly curtain = document.createElement('div');
  /** Dónde se juega. */
  level: LevelId = 'sala';
  private readonly debugDraw: DebugDraw;
  private acc = 0;
  private last = 0;
  private perf = { fps: 60, simMs: 0, frameMs: 16, draws: 0, tris: 0, ratio: 1 };
  /** Personaje elegido y una partida por personaje. */
  readonly saves = loadSave();
  /** Quién estaba elegido antes de entrar en el capítulo de otro. Al salir se le devuelve el sitio, y en lo guardado nunca lo pierde. */
  private owner: CharacterId | null = null;
  /** Personajes tras el menú de inicio. Se desmonta al entrar a jugar. */
  foyer: Foyer | null = null;
  readonly selector: Selector;
  private builds = 0;
  /** Se cumple cuando la sala y los personajes pedidos ya están montados. */
  ready: Promise<void> = Promise.resolve();
  /** En modo manual el bucle no avanza solo: lo conducen las pruebas. */
  manual = false;

  static async create(host: HTMLElement): Promise<Game> {
    const { chosen } = loadSave();
    const game = new Game(host, await Simulation.create(LEVELS.sala, 7, chosen));
    await game.openFoyer();
    game.recover();
    return game;
  }

  /** Quién juega. */
  get who(): Character {
    return CAST[this.saves.chosen];
  }
  /** Su partida, si la ha empezado. */
  get save(): SaveGame | null {
    return this.saves.games[this.saves.chosen] ?? null;
  }
  private get rig(): Performer['rig'] {
    return this.performer.rig;
  }
  private get fx(): Performer['fx'] {
    return this.performer.fx;
  }

  private constructor(private readonly host: HTMLElement, public sim: Simulation) {
    const canvas = document.createElement('canvas');
    canvas.id = 'lienzo';
    host.append(canvas);
    this.view = new View(canvas, this.settings);
    const { scene } = this.view;
    this.camera = new FollowCamera(1, sim.level.spawn.yaw);
    this.input = new InputManager(canvas, this.settings);
    this.rumble = new Rumble(this.settings, () => this.input.device === 'mando');
    this.hud = new Hud(host, this.settings);
    this.scenery = new Scenery(scene, sim.level);
    this.rings = new GroundRings(scene);
    this.wax = new WaxPools(scene);
    this.perks = new EndlessFx(scene);
    this.performer = this.stageCharacter();
    this.enemies = new EnemyRigs(scene);
    this.debugDraw = new DebugDraw(scene);
    this.menu = new Menu(host, this.settings, this.input, this.who);
    this.selector = new Selector(host, CHARACTER_IDS.map((id) => CAST[id]), this.settings, this.input);
    this.cards = new BoonCards(host, this.input);
    this.summary = new Summary(host);
    this.talk = new TalkBox(host, this.input);
    this.talk.onLine = (who) => this.audio.say(who);
    this.talk.onClose = () => {
      // Lo que se estuviera pulsando era para la conversación.
      this.input.release();
      this.input.lock();
    };
    this.wireSelector();
    this.wireEndless();
    if (this.save) sim.player.weapon = this.save.weapon;
    this.debug = new DebugPanel(host, () => this.sim, new SoundRoom(host, this.audio));

    this.curtain.id = 'carga';
    host.append(this.curtain);
    this.menu.onEnter = (where) => (this.ready = this.go(where));
    this.menu.onRetreat = () => this.sim.region?.retreat();
    this.menu.onAgain = (id) => this.again(id);
    this.menu.onTale = (id) => this.openTale(id);
    this.menu.onHome = () => this.handBack();
    this.menu.onSpot = (id) => this.spot(id);
    this.menu.onPage = () => this.frameFigure();
    this.menu.onRematch = () => {
      const here = this.sim.region?.def.id as RegionId | ChapterId | undefined ?? this.here;
      const p = this.sim.region?.progress ?? this.progress;
      if (!p) return;
      this.store({ ...p, boss: 0, done: false, checkpoint: regionOf(here).checkpoints.at(-1)!.id }, here);
    };
    this.menu.onErase = () => {
      const { save } = this;
      if (!save?.regions) return;
      const { [this.here]: _, ...regions } = save.regions;
      this.write({ ...save, regions });
      forget(this.ledger, this.saves.chosen, this.here);
      writeLedger(this.ledger);
    };
    this.menu.onDepart = (to) => this.depart(to);
    addEventListener('pagehide', () => this.note());
    addEventListener('pagehide', () => this.sim.region && this.foyer === null && this.store(this.sim.region.progress));
    this.menu.onPlay = () => {
      this.audio.start();
      this.audio.hushSax();
      this.who.tune?.(this.audio);
      this.applySettings();
      this.input.release();
      this.input.enabled = true;
      this.input.lock();
    };
    this.menu.onRestart = () => {
      this.audio.reset();
      void this.restart();
    };
    this.menu.onLeave = () => this.home();
    this.audio.floor = () => this.tread();
    this.menu.onChange = () => {
      this.applySettings();
      if (this.tally) this.tally.factor = SCORE.difficulty[this.settings.difficulty];
    };
    this.menu.onSound = () => this.audio.play('ui');
    this.input.onDevice = (d) => {
      this.hud.drawHints(d);
      if (this.selector.open) this.selector.redraw();
      this.menu.retool();
    };
    this.input.onKey = (code, e) => this.onKey(code, e);
    document.addEventListener('pointerlockchange', () => {
      // Escape suelta el puntero antes de llegar como tecla: es la señal de pausa.
      if (!document.pointerLockElement && this.input.enabled && !this.debug.state.on) this.pause();
    });
    addEventListener('blur', () => this.pause());
    addEventListener('gamepaddisconnected', () => this.pause());
    addEventListener('resize', () => this.resize());
    this.applySettings();
    this.resize();
    this.camera.snap(new Vector3(sim.player.pos.x, sim.player.pos.y, sim.player.pos.z), sim.level.spawn.yaw);
  }

  private onKey(code: string, e: KeyboardEvent): void {
    if (code === 'F1') {
      e.preventDefault();
      this.debug.toggle();
      this.hud.debugLabels = this.debug.state.on;
      if (this.debug.state.on) this.input.unlock();
      return;
    }
    if (this.talk.open) {
      e.preventDefault();
      if (!e.repeat) this.talk.key(code);
      return;
    }
    if (this.cards.open) {
      if (/^(Arrow|Space|Enter)/.test(code)) e.preventDefault();
      if (!e.repeat) this.cards.key(code);
      return;
    }
    if (this.summary.open) {
      if (/^(Arrow|Space|Enter)/.test(code)) e.preventDefault();
      this.audio.start();
      if (!e.repeat) this.summary.key(code);
      return;
    }
    if (this.menu.open) {
      if (/^(Arrow|Space|Enter)/.test(code)) e.preventDefault();
      this.audio.start();
      // Dejar una tecla pulsada recorre listas, pero no confirma dos veces.
      if (e.repeat && !/^(Arrow|Key[WASD]$)/.test(code)) return;
      if (this.selector.open) this.selector.key(code);
      else this.menu.key(code);
      return;
    }
    if (code === 'Escape') this.pause();
    else if (code === 'KeyH') {
      if (this.sim.region) this.hud.regionHelp = !this.hud.regionHelp;
      else {
        this.settings.hints = !this.settings.hints;
        saveSettings(this.settings);
        this.applySettings();
      }
    } else this.debug.key(code);
  }

  /** `quiet`: corta lo que esté sonando. Al terminar una región, la última campana se deja. */
  pause(quiet = true): void {
    if (this.menu.open || this.cards.open || this.talk.open || this.moving || this.manual) return;
    this.rumble.stop();
    if (quiet) this.audio.hush();
    this.input.enabled = false;
    this.input.release();
    this.input.unlock();
    if (this.sim.region) this.store(this.sim.region.progress);
    this.chart();
    this.note();
    this.menu.show('pausa');
  }

  /** Vuelve a la portada. `quiet`: corta lo que esté sonando. */
  private home(quiet = true): void {
    this.talk.hide();
    if (quiet) this.audio.reset();
    this.audio.setScene('sala');
    this.audio.setCombat(0, false, false);
    this.audio.setSlow(false);
    this.chart();
    this.ready = this.restart('sala').then(() => this.openFoyer());
  }

  /** Lo que se pisa: cera si hay un charco; si no, lo que diga el nivel. */
  private tread(): Floor {
    const { sim } = this;
    if (this.foyer) return 'losa';
    const { x, y, z } = sim.player.pos;
    return sim.wax.grip(sim.player.pos) < 1 ? 'cera' : (floorAt(sim.level.solids, x, y, z) ?? 'losa');
  }

  /** Monta en la escena al personaje elegido. */
  private stageCharacter(): Performer {
    const p = new Performer(this.view.scene, this.who.look, {
      shake: (n) => this.camera.shake(n),
      kick: (n) => this.camera.kick(n),
      jolt: (yaw, down, n) => this.camera.jolt(yaw, down, n),
      screenFlash: (k, n) => this.hud.flash(k, n),
    });
    p.onCue = (cue) => this.audio.cue(cue);
    p.onStep = (sprint, load = 0) => this.audio.step(sprint, load);
    this.audio.prepare(this.who.def.weapons);
    this.hud.setCharacter(this.who);
    p.wear(wornOf(this.ledger.worn[this.saves.chosen]));
    this.camera.eye = measured(this.who.def.build).eye;
    return p;
  }

  /** Entra a jugar en un nivel, desde el inicio o a media partida. */
  async go(where: LevelId): Promise<void> {
    if (this.menu.open) return this.menu.enter(where);
    if (!this.foyer) this.audio.reset();
    this.foyer?.dispose();
    this.foyer = null;
    // «Sin Campana» no empieza partida de historia a nadie.
    if (!this.save && !isArena(where)) this.keep(this.who.def.weapons[0]);
    this.sim.player.weapon = this.save?.weapon ?? this.who.def.weapons[0];
    this.menu.level = where;
    // Seguir con otra cosa desde un capítulo es quedarse con ese personaje.
    if (this.owner && !isChapter(where)) {
      this.owner = null;
      this.persist();
    }
    this.dress();
    // El sonido y el puntero solo se conceden dentro del gesto: van antes de montar nada.
    this.menu.onPlay();
    // Repetir el duelo vuelve a montar la región, pero es la misma sesión.
    if (!isRegion(where)) this.tally = null;
    else if (!this.tally || !this.session || where !== this.level) {
      this.session = newId();
      this.tally = new Tally(newSheet(), () => this.sim.style.rank, SCORE.difficulty[this.settings.difficulty]);
    }
    if (isRegion(where)) {
      this.keep(this.save!.weapon, where);
      if (!this.progress) this.store(newProgress(regionOf(where)), where);
    }
    if (isChapter(where)) {
      this.keep(this.save!.weapon);
      if (!this.save!.chapters?.[where]) this.store(newProgress(regionOf(where)), where);
      // Los puntos de un capítulo dan su nota, no Ecos: no es una sesión que se cobre.
      this.session = '';
      this.tally = new Tally(structuredClone((this.save!.chapters![where]!.time > 0 && this.save!.marks?.[where]?.sheet) || newSheet()), () => this.sim.style.rank, SCORE.difficulty[this.settings.difficulty]);
    }
    if (where !== this.level || this.sim.tick > 0 || this.performer.look !== this.who.look) {
      this.curtain.classList.add('puesta');
      await this.restart(where);
    }
    this.hud.region.clear();
    this.hud.endless.clear();
    this.audio.setScene(isRegion(where) || isChapter(where) ? 'paseo' : 'sala', where);
    if (isArena(where)) this.hud.endless.announce(LEVELS[where].name, this.run?.mode === 'jefes' ? 'Todos los jefes, uno detrás de otro.' : (wornOf(this.ledger.worn[this.saves.chosen]).phrase ?? 'Hasta que caigas.'), 2.4);
    else if (where === 'sala') this.hud.say('Golpea las campanas para llamar a los Mudos', 6);
    else if (isChapter(where)) {
      if (this.save!.chapters![where]!.time < 1) this.hud.region.present(LEVELS[where].name, regionOf(where).intro, 5);
    } else if (isRegion(where) && this.progress!.time < 1) this.hud.region.present(LEVELS[where].name, regionOf(where).intro, 5);
    this.curtain.classList.remove('puesta');
  }

  /** Vuelve a montar el nivel desde cero, con quien esté elegido. */
  private async restart(where: LevelId = this.level): Promise<void> {
    const invincible = this.sim.debug.invincible;
    const build = ++this.builds;
    const sim = await Simulation.create(LEVELS[where], (Date.now() & 0xffff) + 1, this.saves.chosen, isRegion(where) ? this.save?.regions?.[where] : isChapter(where) ? this.save?.chapters?.[where] : undefined, isArena(where) ? this.run! : undefined);
    // Se ha pedido otra mientras se montaba: esta ya no hace falta.
    if (build !== this.builds) return sim.physics.dispose();
    this.sim.physics.dispose();
    this.sim = sim;
    this.teach(sim, this.saves.chosen);
    // La sala no cambia nunca; la región se vuelve a montar tal como esté guardada.
    if (where !== this.level || sim.region) {
      this.scenery.dispose();
      this.scenery = sim.region && isChapter(where) ? chapterStage(where, this.view.scene, sim) : sim.region ? new RegionScenery(this.view.scene, sim.level, sim.region.def, sim) : new Scenery(this.view.scene, sim.level, isArena(where) ? ARENA_LOOKS[where] : undefined);
    }
    this.level = where;
    if (this.performer.look !== this.who.look) {
      this.performer.dispose();
      this.performer = this.stageCharacter();
    }
    if (this.save) this.sim.player.weapon = this.save.weapon;
    this.sim.debug.invincible = invincible;
    this.acc = 0;
    this.enemies.reset();
    this.applySettings();
    const { pos, yaw } = this.sim.player;
    this.camera.snap(new Vector3(pos.x, where === 'sala' ? 0 : pos.y, pos.z), where === 'sala' ? this.sim.level.spawn.yaw : yaw);
  }

  // --- «Sin Campana» ----------------------------------------------------------

  private wireEndless(): void {
    const { menu, cards, summary } = this;
    summary.onSound = () => this.audio.play('ui');
    summary.onBell = (step) => {
      if (step === null) this.audio.play('bigToll', { gain: 0.5, rate: 1.4 });
      else this.audio.play('toll', { gain: 0.32, rate: 1.1 * 2 ** ([0, 2, 4, 7, 9, 12, 14][step]! / 12) });
    };
    cards.onSound = () => this.audio.play('ui');
    cards.onPick = (i) => {
      this.sim.endless?.choose(i);
      this.input.release();
      this.input.enabled = true;
      this.input.lock();
    };
    menu.desk = {
      note: () => 'Oleadas sin fin, a ver hasta dónde.',
      start: (mode) => this.enlist(mode),
      state: () => {
        const run = this.sim.endless!;
        return run.state.mode === 'jefes' ? 'Contrarreloj. El reloj está parado.' : `Oleada ${Math.max(1, run.state.wave)} en ${LEVELS[this.level].name}.`;
      },
      boons: () => Object.entries(this.sim.endless!.state.boons) as [BoonId, number][],
      quit: () => this.sim.endless && this.finish(),
      ledger: () => this.ledger,
      hinder: (id) => {
        const { mods } = this.ledger;
        this.ledger.mods = id === null ? [] : mods.includes(id) ? mods.filter((x) => x !== id) : [...mods, id];
        writeLedger(this.ledger);
      },
      who: () => this.saves.chosen,
      buy: (item) => {
        const done = buy(this.ledger, item);
        if (done) {
          // Comprado es puesto: nadie compra un color para guardarlo.
          wear(this.ledger, this.saves.chosen, item);
          this.audio.play('toll', { gain: 0.45, rate: 1.5 });
          this.audio.play('hookBite', { gain: 0.4 });
          writeLedger(this.ledger);
        }
        return done;
      },
      wear: (item, who = this.saves.chosen) => {
        wear(this.ledger, who, item);
        writeLedger(this.ledger);
      },
      try: (item, who) => this.tryOn(item, who),
      bare: () => {
        this.foyer?.pick(this.saves.chosen);
        this.dress();
      },
    };
  }
  /** Lo ganado en los capítulos vale en cualquier sitio. */
  private teach(sim: Simulation, who: CharacterId): void {
    for (const id of this.saves.games[who]?.won ?? []) if (id in CHAPTER_SKILL) sim.learned.add(CHAPTER_SKILL[id as ChapterId]);
  }
  /** Viste a quien esté elegido con lo suyo, en la portada y en la partida. */
  private dress(): void {
    const w = wornOf(this.ledger.worn[this.saves.chosen]);
    this.foyer?.dress(this.saves.chosen, w);
    if (this.foyer) this.teach(this.foyer.simOf(this.saves.chosen), this.saves.chosen);
    this.performer.wear(w);
  }
  /** Se prueba una cosa por encima de lo que lleva. */
  private tryOn(item: Item | null, who = this.saves.chosen): void {
    if (item?.kind === 'mejora') return;
    const { gala, ...plain } = this.ledger.worn[who] ?? {};
    this.foyer?.pick(who);
    // Bajo la gala no se vería el color que se prueba.
    const base = item ? plain : { ...plain, gala };
    this.foyer?.dress(who, wornOf(item ? { ...base, [item.kind]: item.id } : base));
  }
  /** Empieza una partida del modo. */
  private enlist(mode: EndlessMode): void {
    this.run = newRun(mode, (Date.now() & 0xffffff) + 1, this.settings.difficulty, boonsOf(this.ledger.owned), mode === 'oleadas' ? this.ledger.mods : []);
    this.run.encore = levelAt(this.ledger.xp[this.saves.chosen] ?? 0) >= LEVELS_AT.length;
    this.session = newId();
    this.menu.enter(arenaOf(1));
  }
  private endlessEvent(e: SimEvent): void {
    const { hud } = this;
    if (e.type === 'endlessWave') hud.endless.announce(e.boss ? e.names[0]! : `Oleada ${e.wave}`, e.boss ? `Oleada ${e.wave}` : e.names.join(', '), e.boss ? 3 : 2.2);
    else if (e.type === 'endlessClear') hud.say(e.clean ? 'Sin un rasguño' : 'Los Mudos callan', 1.4);
    else if (e.type === 'boonOffer') {
      this.input.enabled = false;
      this.input.release();
      this.input.unlock();
      this.cards.show(this.sim.endless!, this.who);
    } else if (e.type === 'arenaChange') this.ready = this.moveOn();
    else if (e.type === 'endlessOver') this.finish();
  }
  /** Diez oleadas después, otra arena: la misma partida, montada en otro sitio. */
  private async moveOn(): Promise<void> {
    this.run = this.sim.endless!.carry();
    const to = arenaOf(this.run.wave + 1);
    this.moving = true;
    this.curtain.classList.add('puesta');
    await this.restart(to);
    this.menu.level = to;
    this.hud.endless.announce(LEVELS[to].name, 'La torre gira.', 2.4);
    this.moving = false;
    this.curtain.classList.remove('puesta');
  }
  /** Se acabó: por caer, por terminar o por dejarlo. Primero se cobra; enseñarlo viene después. */
  private finish(): void {
    const receipt = this.settle(this.current()!);
    this.run = null;
    this.rumble.stop();
    this.input.enabled = false;
    this.input.release();
    this.input.unlock();
    this.menu.settle();
    this.menu.onLeave();
    this.menu.show('campana');
    if (receipt) this.ready = this.ready.then(() => this.tell(receipt));
  }

  // --- Sesiones y resumen -----------------------------------------------------

  /** La sesión en curso, tal como va. */
  private current(): Session | null {
    const run = this.sim.endless;
    if (!this.session) return null;
    if (this.tally && this.sim.region) return { id: this.session, mode: 'mundo', who: this.saves.chosen, where: this.level, difficulty: this.settings.difficulty, mods: [], sheet: structuredClone(this.tally.sheet), wave: 0, won: false };
    if (!run) return null;
    const { mode, difficulty, mods, sheet } = run.state;
    return { id: this.session, mode, who: this.saves.chosen, where: this.level, difficulty, mods: [...mods], sheet: structuredClone(sheet), wave: run.cleared, won: run.won };
  }
  /** La deja apuntada: si el juego se cierra de golpe, se cobra al volver. */
  private note(): void {
    const session = this.current();
    if (!session || this.foyer) return;
    this.ledger.open = { session };
    writeLedger(this.ledger);
  }
  /** Cobra una sesión, una sola vez, y lo guarda. */
  private settle(session: Session): Receipt | null {
    this.session = '';
    this.tally = null;
    const told = worthTelling(session);
    const receipt = told ? bank(this.ledger, session) : null;
    if (!receipt) dismiss(this.ledger);
    writeLedger(this.ledger);
    return receipt;
  }
  /** Se deja la región: al inicio o a otra. Lo hecho se cobra antes de enseñarlo; si no hay nada que contar, no se enseña. */
  private depart(to: RegionId | ChapterId | null, won = false): void {
    const session = this.current();
    const { region } = this.sim;
    if (region) this.store(region.progress);
    if (session && won && region) Object.assign(session, { won, missing: missingIn(region.def, region.progress), played: region.progress.time });
    const receipt = session && this.settle(session);
    if (!receipt && to) return this.menu.enter(to);
    this.rumble.stop();
    this.input.enabled = false;
    this.input.release();
    this.input.unlock();
    this.menu.settle();
    if (receipt) this.curtain.classList.add('puesta');
    // La última campana de una región se deja sonar.
    const from = isChapter(this.level) ? this.level : undefined;
    // Al terminarlo, su última página aún es de quien lo ha jugado.
    if (!won) this.handBack();
    this.home(!won);
    this.menu.show(from && won ? 'capitulo' : 'inicio', from);
    if (receipt) {
      this.menu.aside();
      this.ready = this.ready.then(() => {
        this.curtain.classList.remove('puesta');
        this.tell(receipt, to);
      });
    }
  }
  /** Al abrir el juego: lo que quedó a medias, o cobrado y sin enseñar. */
  private recover(): void {
    const { open } = this.ledger;
    if (!open) return;
    const receipt = open.receipt ?? this.settle(open.session);
    if (receipt) this.tell(receipt);
  }
  private tell(receipt: Receipt, to: RegionId | ChapterId | null = null): void {
    const { session } = receipt;
    const { foyer, menu } = this;
    menu.aside();
    foyer?.pick(session.who);
    foyer?.strike(RESULT_POSE[receipt.record || session.won ? 'gloria' : receipt.grade >= 3 ? 'firme' : 'rendida']);
    const done = (then: () => void) => () => {
      dismiss(this.ledger);
      writeLedger(this.ledger);
      foyer?.strike(null);
      foyer?.pick(this.saves.chosen);
      then();
      this.resize();
    };
    if (session.mode === 'mundo') {
      this.summary.show({
        gains: gainsOf(receipt),
        title: session.won ? 'Mundo completado' : 'Resumen de la partida',
        receipt,
        overall: receipt.overall,
        missing: [...(session.missing ?? []), ...(receipt.partial ? ['El total no cuenta lo que jugaste antes de que hubiera puntos.'] : [])],
        choices: session.won
          ? [{ label: 'Continuar', ok: done(() => menu.show('final')) }, { label: 'Repetir mundo', ok: done(() => menu.show('borrar')) }]
          : [...(to ? [{ label: `Ir a ${regionOf(to).title}`, ok: done(() => menu.enter(to)) }] : []), { label: 'Volver al menú', ok: done(() => menu.show('inicio')) }],
      }, CAST[session.who]);
      return this.resize();
    }
    this.summary.show({
      gains: gainsOf(receipt),
      words: wornOf(this.ledger.worn[session.who]).phrase ?? undefined,
      title: session.won ? 'Todos en silencio' : 'Fin de la partida',
      receipt,
      choices: [
        { label: 'Otra vez', ok: done(() => this.enlist(session.mode === 'jefes' ? 'jefes' : 'oleadas')) },
        { label: 'Volver al menú', ok: done(() => menu.show('campana')) },
      ],
    }, CAST[session.who]);
    this.resize();
  }

  // --- Partidas guardadas ---------------------------------------------------

  /** Guarda en la partida del elegido. Las demás no se tocan. */
  private keep(weapon: WeaponId, last = this.save?.last): void {
    this.write({ ...this.save, weapon, ...(last === undefined ? {} : { last }) });
  }
  private write(game: SaveGame, who = this.saves.chosen): void {
    this.saves.games[who] = game;
    this.persist();
    this.chart();
  }
  private persist(): void {
    writeSave(this.owner ? { ...this.saves, chosen: this.owner } : this.saves);
  }
  /** La región que cuenta ahora: la última en la que ha jugado quien está elegido, si sigue abierta. */
  private get here(): RegionId {
    return hereOf(this.save);
  }
  /** Lo hecho en ella. */
  private get progress(): Progress | undefined {
    return this.save?.regions?.[this.here];
  }
  private store(p: Progress, id: string = this.sim.region!.def.id): void {
    // Los capítulos van en su cajón: la historia ni se entera.
    if (id in CHAPTERS) {
      const who = CHAPTERS[id as ChapterId];
      const save = this.saves.games[who]!;
      const { sheet: _, ...mark } = save.marks?.[id] ?? {};
      const live = p === this.sim.region?.progress && this.tally ? { sheet: structuredClone(this.tally.sheet) } : {};
      return this.write({ ...save, chapters: { ...save.chapters, [id]: structuredClone(p) }, marks: { ...save.marks, [id]: { ...mark, ...live } } }, who);
    }
    this.write({ ...this.save!, regions: { ...this.save!.regions, [id]: structuredClone(p) } });
  }
  /** Le cuenta al menú qué regiones hay abiertas y cómo van. */
  private chart(): void {
    const done = this.save?.regions ?? {};
    this.menu.travel(this.here, REGION_IDS.filter((id) => isOpen(id, done)).map((id) => ({ id, def: regionOf(id), journey: journeyOf(regionOf(id), done[id]) })), this.tale());
    learnt.won = this.save?.won ?? [];
    this.menu.shelve(CHAPTER_IDS.map((id) => {
      const save = this.saves.games[CHAPTERS[id]];
      return { id, who: CAST[CHAPTERS[id]], def: regionOf(id), open: chapterOpen(save, id), won: save?.won?.includes(id) ?? false, journey: journeyOf(regionOf(id), save?.chapters?.[id]), best: bestTime(save, id), grade: save?.marks?.[id]?.grade ?? null };
    }));
  }

  /** El capítulo de quien está elegido. Se abre al vencer al primer jefe con él. */
  private tale(): Tale | null {
    const id = chapterOf(this.saves.chosen);
    const { save } = this;
    if (!id || !save || !chapterOpen(save, id)) return null;
    return { id, def: regionOf(id), journey: journeyOf(regionOf(id), save.chapters?.[id]), won: save.won?.includes(id) ?? false };
  }
  /** Se ha terminado un capítulo: el movimiento y el aspecto se quedan para siempre. */
  private reward(id: ChapterId): void {
    const save = this.save!;
    const { progress } = this.sim.region!;
    const marks = { ...save.marks, [id]: record(save.marks?.[id], progress.time, this.tally?.sheet ?? null) };
    this.write({ ...save, marks, won: save.won?.includes(id) ? save.won : [...(save.won ?? []), id] });
    const fresh = CHAPTER_ITEMS.filter((i) => i.won === id && !this.ledger.owned.includes(i.id)).map((i) => i.id);
    if (!fresh.length) return;
    this.ledger.owned = [...this.ledger.owned, ...fresh];
    writeLedger(this.ledger);
  }

  /** De cero, sin perder la mejor vuelta. */
  private again(id: ChapterId): void {
    const who = CHAPTERS[id];
    const save = this.saves.games[who]!;
    const best = bestTime(save, id);
    if (best !== null) this.saves.games[who] = { ...save, marks: { ...save.marks, [id]: { ...save.marks?.[id], best } } };
    this.store(newProgress(regionOf(id)), id);
  }
  /** Del menú a un capítulo, con su personaje. Quien estuviera elegido sigue siéndolo: solo presta el sitio. */
  private openTale(id: ChapterId): void {
    const who = CHAPTERS[id];
    if (!chapterOpen(this.saves.games[who], id)) return;
    if (who !== this.saves.chosen) {
      this.owner ??= this.saves.chosen;
      this.saves.chosen = who;
      this.menu.character = this.who;
      this.chart();
    }
    if (this.save!.chapters?.[id]?.done) this.again(id);
    this.menu.enter(id);
  }
  /** Devuelve el sitio a quien estaba elegido. */
  private handBack(): void {
    if (!this.owner) return;
    this.saves.chosen = this.owner;
    this.owner = null;
    this.menu.character = this.who;
    this.chart();
  }

  // --- Inicio y selector ----------------------------------------------------

  private async openFoyer(): Promise<void> {
    const f = await Foyer.create(this.settings, CHARACTER_IDS.map((id) => CAST[id]), this.saves.chosen, this.audio);
    // Se ha entrado a jugar antes de terminar de montarse.
    if (this.foyer || !this.menu.open || this.menu.home !== 'inicio') return f.dispose();
    const faces = facesOf(CHARACTER_IDS, (id) => f.shoot(id, this.view));
    this.selector.setFaces(faces);
    this.menu.faces = faces;
    this.foyer = f;
    for (const id of CHARACTER_IDS) f.dress(id, wornOf(this.ledger.worn[id]));
    this.spot(this.menu.spotted);
    this.resize();
  }

  private wireSelector(): void {
    const { selector, menu, audio } = this;
    this.chart();
    selector.game = (id) => {
      const save = this.saves.games[id];
      const done = save?.regions ?? {};
      const begun = REGION_IDS.filter((r) => done[r]);
      if (!begun.length) return null;
      const def = regionOf(hereOf(save));
      const journey = journeyOf(def, done[hereOf(save)]);
      return { status: `${def.title}${journey ? `, ${status(journey)}` : ''}`, regions: begun.map((r) => regionOf(r).title).join(' y ') };
    };
    selector.weaponOf = (id) => this.saves.games[id]?.weapon ?? CAST[id].def.weapons[0];
    selector.onSound = (kind, delay = 0) => {
      if (kind === 'equipar') {
        audio.play('toll', { gain: 0.32, rate: 1.7 });
        audio.play('hookBite', { gain: 0.5 });
      } else audio.play('ui', { gain: kind === 'elegir' ? 1 : 0.6, delay });
    };
    selector.onHush = () => audio.reset();
    selector.onFocus = (id) => {
      // Primero se calla el anterior: por deprisa que se pase, solo se oye al que se ve.
      audio.reset();
      audio.prepare(CAST[id].def.weapons);
      CAST[id].call(audio);
    };
    selector.onChoose = (id) => this.choose(id);
    selector.onEquip = (w) => this.keep(w);
    selector.onLayout = () => this.foyer?.frameTo(selector.stage());
    selector.onContinue = () => menu.enter(this.here);
    selector.onNew = () => {
      const { regions: _, last: __, ...rest } = this.save ?? { weapon: this.who.def.weapons[0] };
      this.write(rest);
      menu.enter(REGION_IDS[0]!);
    };
    selector.onClose = () => {
      menu.show('inicio', 'Personajes');
      this.resize();
    };
    menu.onCharacters = () => {
      // Aún se está montando: se vuelve al menú en vez de dejar la pantalla vacía.
      if (!this.foyer) return menu.show('inicio', 'Personajes');
      for (const c of Object.values(CAST)) c.tune?.(audio);
      selector.show(this.foyer, this.saves.chosen);
    };
  }

  /** Confirma a quién se juega. La partida no se monta hasta entrar: aquí nada puede hacer esperar. */
  private choose(id: CharacterId): void {
    this.audio.reset();
    this.foyer?.greet(CAST[id].greet(this.audio));
    if (id === this.saves.chosen) return;
    this.saves.chosen = id;
    this.persist();
    this.menu.character = this.who;
    this.chart();
  }

  /** El capítulo señalado en el menú: su personaje, sobre su color. Con `null`, quien esté elegido y la campana. */
  private spot(id: ChapterId | null): void {
    this.foyer?.pick(id ? CHAPTERS[id] : this.saves.chosen);
    this.foyer?.flood(id !== null);
  }
  /** Pone a la figura en el hueco que dejan los paneles. */
  private frameFigure(): void {
    const [w, h] = [this.host.clientWidth || innerWidth, this.host.clientHeight || innerHeight];
    const x = this.summary.open ? 0.79 : this.menu.front && w > 900 ? 0.465 : 0.7;
    this.foyer?.frameTo(this.selector.open ? this.selector.stage() : { x: w * x, y: h * 0.5 });
  }

  private applySettings(): void {
    const s = this.settings;
    this.sim.setDifficulty(s.difficulty);
    this.camera.shakeScale = s.shake;
    this.camera.baseFov = s.fov;
    this.fx.flashScale = this.enemies.flashScale = s.flash;
    this.audio.setVolume({ general: s.volume, music: s.music, fx: s.fx, ambient: s.ambient });
    this.view.configure(this.camera);
    this.enemies.heavy = { alta: 10, media: 5, baja: 0 }[s.quality];
    this.hud.drawHints(this.input.device);
  }

  private resize(): void {
    const w = this.host.clientWidth || innerWidth;
    const h = this.host.clientHeight || innerHeight;
    this.camera.cam.aspect = w / h;
    this.camera.cam.updateProjectionMatrix();
    this.view.resize(w, h);
    this.hud.resize(w, h);
    this.foyer?.resize(w, h);
    this.frameFigure();
  }

  start(): void {
    const loop = (now: number): void => {
      requestAnimationFrame(loop);
      const real = (now - this.last) / 1000;
      this.last = now;
      if (this.manual || real <= 0) return;
      this.perf.fps += (1 / Math.max(real, 1e-3) - this.perf.fps) * 0.06;
      this.perf.frameMs += (real * 1000 - this.perf.frameMs) * 0.06;
      if (!this.menu.open) this.view.watch(real * 1000);
      this.frame(Math.min(real, 0.1));
      this.draw();
    };
    requestAnimationFrame((t) => {
      this.last = t;
      requestAnimationFrame(loop);
    });
  }

  /** Avanza `dt` segundos reales: entrada, ticks que toquen y animación interpolada. */
  frame(dt: number): void {
    const nav = this.input.poll(dt);
    if (this.summary.open) {
      this.summary.update(dt);
      this.summary.pad(nav);
    } else if (this.selector.open) this.selector.pad(nav, dt);
    else if (this.menu.open) this.menu.pad(nav);
    else if (this.talk.open) {
      this.talk.update(dt);
      this.talk.pad(nav);
    } else if (nav.start && !this.cards.open && !this.moving) this.pause();
    if (this.foyer) {
      this.hud.setVisible(false);
      this.foyer.update(dt);
      return;
    }
    if (this.cards.open) {
      this.cards.update(dt);
      this.cards.pad(nav);
    }
    // Al hablar se para la partida, pero nadie se queda de piedra.
    const chatting = this.talk.open;
    const playing = !this.menu.open && !this.cards.open && !chatting && !this.moving;
    const d = this.debug.state;

    let speed = 0;
    if (playing) {
      const [lx, ly] = this.input.look(dt, this.sim.player.lock !== null);
      this.camera.look(lx, ly);
      speed = d.paused ? 0 : d.timeScale * this.sim.slowmo.scale;
      this.acc += dt * speed;
      if (d.stepOnce) {
        this.acc = DT;
        d.stepOnce = false;
      }
      let n = 0;
      const t0 = performance.now();
      while (this.acc >= DT) {
        this.acc -= DT;
        // Si el equipo no da abasto el juego se ralentiza; nunca entra en espiral.
        if (++n > MAX_STEPS) {
          this.acc = 0;
          break;
        }
        this.sim.step(this.input.frame(this.camera.yaw));
        this.tally?.tick();
        for (const e of this.sim.events) {
          this.tally?.hear(e);
          this.dispatch(e);
        }
        this.audio.flush(this.sim.bear.on);
        // Una carta, otra arena o el final: lo que quede de este cuadro ya no toca.
        if (this.cards.open || this.talk.open || this.moving || this.menu.open) {
          this.acc = 0;
          break;
        }
      }
      // Cada pocos segundos queda apuntado lo hecho.
      this.sinceNoted += dt;
      if (this.sinceNoted > 5) {
        this.sinceNoted = 0;
        this.note();
      }
      if (n > 0) this.perf.simMs += ((performance.now() - t0) / n - this.perf.simMs) * 0.05;
    }
    this.animate(dt, chatting ? dt : dt * speed, d.paused ? 1 : clamp(this.acc / DT, 0, 1));
  }

  private dispatch(e: SimEvent): void {
    // Hacia dónde barre el golpe: las chispas y la víctima salen por ahí.
    if (e.type === 'hit' || e.type === 'hookGrab') this.fx.lash = this.enemies.lash = (this.who.look.sweep?.(e, this.sim.player) ?? null);
    this.enemies.tip = this.rig.edged ? this.rig.tip : null;
    this.performer.onEvent(e, this.sim.player);
    this.enemies.onEvent(e);
    this.audio.onEvent(e);
    this.rumble.onEvent(e);
    if (e.type === 'respawn') this.camera.snap(new Vector3(e.pos.x, e.pos.y, e.pos.z), e.yaw);
    this.scenery.onEvent(e);
    if (this.sim.region) this.regionEvent(e, this.sim.region);
    if (this.sim.endless) this.endlessEvent(e);
    if (opensUltimate(e)) this.hud.shoutUltimate();
    if (e.type === 'guardBreak') this.hud.say('Guardia rota', 1.1);
    if (e.type === 'wave') this.hud.say(e.index === 0 ? 'Primera oleada' : e.index === e.total - 1 ? 'Última oleada' : `Oleada ${e.index + 1}`, 2);
    if (e.type === 'wavesClear') {
      const s = Math.round(e.seconds);
      const t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      this.hud.say(`Los Mudos callan. Tiempo ${t}, golpes recibidos ${e.hits}, mejor Resonancia: ${RANKS[e.peak]}`, 10);
    }
  }

  private regionEvent(e: SimEvent, run: RegionRun): void {
    const { hud } = this;
    if (e.type === 'talk') {
      const lines = CHAPTER_TEXT[run.def.id as ChapterId]?.talks[e.id];
      if (lines) this.talk.show(lines, this.who);
    } else if (e.type === 'progress') this.store(run.progress);
    else if (e.type === 'checkpoint') hud.say(e.first ? `Punto de reunión: ${e.name}` : e.name, 2.6);
    else if (e.type === 'echoHeard') hud.region.hear(e.text);
    else if (e.type === 'encounter' && !e.on) hud.say('Los Mudos callan', 2);
    else if (e.type === 'bossEnter') hud.region.present(run.boss.def.name, run.boss.def.title, 3.4);
    else if (e.type === 'regionDone') {
      if (isChapter(this.level)) this.reward(this.level);
      // Guardar lo hecho pone al día el camino: terminar esta puede abrir la siguiente.
      this.depart(null, true);
    }
  }

  /** `dt` real para cámara e interfaz; `sdt` escalado para cuerpos y partículas. */
  private animate(dt: number, sdt: number, alpha: number): void {
    const { sim, rig } = this;
    const p = sim.player;
    const slowed = sim.enemySlow > 0;
    const { rank } = sim.style;
    const ringing = sim.repique.active;
    focus.value.copy(rig.root).setY(rig.root.y + 1.2);
    this.audio.setCombat(rank, sim.hostiles > 0, ringing);
    const boss = sim.region?.boss;
    this.audio.dry = !!sim.region?.progress.done;
    if (sim.region) this.audio.setScene(boss?.active && boss.stage !== 'remate' ? 'jefe' : 'paseo', sim.region.def.id);
    this.performer.update(p, { alpha, dt, sdt, rank, ringing, enemies: sim.enemies, drawn: this.enemies.drawn });
    const { clock } = this.performer;
    this.enemies.update(sim.enemies, sim.debris, sim.projectiles.items, alpha, sdt, slowed, clock, rig.root);
    if (sdt > 0) for (const d of sim.projectiles.items) this.fx.dropTrail(this.tmp.set(d.pos.x, d.pos.y, d.pos.z), d.friendly);
    this.rings.update(sim.rings.items, alpha, clock);
    this.wax.update(sim.wax, alpha);
    this.perks.update(sim.endless, rig.root, dt);
    // Cada jefe trae su música; entre jefe y jefe, la de combate.
    if (sim.endless) this.audio.setScene(sim.endless.boss ? 'jefe' : 'sala', sim.endless.boss?.def.id === 'madre' ? 'colmena' : 'caida');
    // Al entrar y al caer el jefe, la cámara lo encuadra sin que haya que fijarlo.
    const star = p.lock ?? (boss?.stage === 'entrada' || boss?.stage === 'remate' ? boss.enemy : null);
    let lock = star ? (this.enemies.drawn.get(star.id) ?? null) : null;
    // En el remate se mira también a lo que tiene encima.
    if (lock && boss?.stage === 'remate') lock = this.high.copy(lock).setY(lock.y + boss.def.crown);
    const foe = p.target;
    const air = foe?.alive && !p.grounded && foe.sinceHit < 45 ? (this.enemies.drawn.get(foe.id) ?? null) : null;
    let crowd = 0;
    for (const e of sim.enemies) if (e.foe && distXZ(e.pos, p.pos) < 10) crowd++;
    // En pausa la cámara se queda donde está: al volver, el encuadre es el mismo.
    this.camera.update(this.menu.open || this.cards.open ? 0 : dt, rig.root, p.vel, lock, p.state === 'pared' ? p.wallSide : 0, sim.physics, air, crowd);
    this.performer.updateFx(sdt, this.camera.cam);
    this.scenery.update(rig.root, clock, sim, alpha, sdt);
    this.audio.setListener(rig.root.x, rig.root.z, this.camera.yaw, rig.root.y);
    this.audio.setSlow(slowed);
    this.debugDraw.visible = this.debug.state.hitboxes;
    this.debugDraw.update(sim);
    this.hud.setVisible(!this.menu.open);
    this.hud.update(sim, this.camera.cam, this.enemies.drawn, dt);
    this.perf.ratio = this.view.ratio;
    this.debug.update(this.perf);
  }
  private readonly tmp = new Vector3();
  private readonly high = new Vector3();

  draw(): void {
    if (this.foyer) this.view.render(this.foyer.camera, this.foyer.scene);
    else this.view.render(this.camera.cam);
    this.perf.draws = this.view.renderer.info.render.calls;
    this.perf.tris = this.view.renderer.info.render.triangles;
  }

  /** Pruebas: avanza `n` ticks exactos y dibuja el último. */
  advance(n: number): void {
    for (let i = 0; i < n; i++) this.frame(DT + 1e-9);
    this.draw();
  }
}
