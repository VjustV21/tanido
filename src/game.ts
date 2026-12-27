import { Vector3 } from 'three';
import { AudioEngine } from './audio/audio';
import { clamp, distXZ } from './core/math';
import { loadGame, saveGame, type SaveGame } from './core/save';
import { loadSettings, saveSettings } from './core/settings';
import { DT } from './core/time';
import { InputManager } from './input/input';
import { Rumble } from './input/rumble';
import { FollowCamera } from './render/camera';
import { DebugDraw } from './render/debugDraw';
import { EnemyRigs } from './render/enemyRig';
import type { Effects } from './render/fx/effects';
import { focus } from './render/materials';
import { Performer } from './render/performer';
import type { PlayerRig } from './render/playerRig';
import { Scenery } from './render/scenery';
import { Showroom } from './render/showroom/showroom';
import { View } from './render/view';
import { RANKS } from './sim/combat/resonance';
import type { WeaponId } from './sim/combat/types';
import { TEST_ROOM } from './sim/level/testRoom';
import type { SimEvent } from './sim/events';
import { Simulation } from './sim/sim';
import { DebugPanel } from './ui/debugPanel';
import { Equipment } from './ui/equipment';
import { Hud } from './ui/hud';
import { Menu } from './ui/menu';

const MAX_STEPS = 5;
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
  private readonly performer: Performer;
  private readonly rig: PlayerRig;
  private readonly fx: Effects;
  private readonly enemies: EnemyRigs;
  private readonly scenery: Scenery;
  private readonly debugDraw: DebugDraw;
  private acc = 0;
  private last = 0;
  private perf = { fps: 60, simMs: 0, frameMs: 16, draws: 0, tris: 0, ratio: 1 };
  /** Partida guardada: aparece al entrar por primera vez en la sala. */
  save: SaveGame | null = loadGame();
  /** Pantalla de Equipo. Mientras está abierta, la partida ni avanza ni se dibuja. */
  readonly equipment: Equipment;
  showroom: Showroom | null = null;
  /** En modo manual el bucle no avanza solo: lo conducen las pruebas. */
  manual = false;

  static async create(host: HTMLElement): Promise<Game> {
    return new Game(host, await Simulation.create(TEST_ROOM));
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
    this.performer = new Performer(scene, {
      shake: (n) => this.camera.shake(n),
      kick: (n) => this.camera.kick(n),
      screenFlash: (k, n) => this.hud.flash(k, n),
    });
    this.rig = this.performer.rig;
    this.fx = this.performer.fx;
    this.rig.whip.onStow = () => this.audio.play('whip', { gain: 0.4, rate: 1.5 });
    this.performer.onStep = (sprint) => this.audio.play('step', { gain: sprint ? 1.4 : 1 });
    this.enemies = new EnemyRigs(scene);
    this.debugDraw = new DebugDraw(scene);
    this.menu = new Menu(host, this.settings, this.input);
    this.equipment = new Equipment(host, this.settings, this.input);
    this.wireEquipment();
    if (this.save) sim.player.weapon = this.save.weapon;
    this.debug = new DebugPanel(host, () => this.sim);

    this.menu.onPlay = () => {
      if (!this.save) this.keep(this.sim.player.weapon);
      this.audio.start();
      this.applySettings();
      this.input.release();
      this.input.enabled = true;
      this.input.lock();
      if (this.sim.tick < 60) this.hud.say('Golpea las campanas para llamar a los Mudos', 6);
    };
    this.menu.onRestart = () => void this.restart();
    this.menu.onChange = () => this.applySettings();
    this.menu.onSound = () => this.audio.play('ui');
    this.input.onDevice = (d) => {
      this.hud.drawHints(d);
      if (this.equipment.open) this.equipment.redraw();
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
    if (this.menu.open) {
      if (/^(Arrow|Space|Enter)/.test(code)) e.preventDefault();
      this.audio.start();
      if (this.equipment.open) this.equipment.key(code);
      else this.menu.key(code);
      return;
    }
    if (code === 'Escape') this.pause();
    else if (code === 'KeyH') {
      this.settings.hints = !this.settings.hints;
      saveSettings(this.settings);
      this.applySettings();
    } else this.debug.key(code);
  }

  pause(): void {
    if (this.menu.open || this.manual) return;
    this.rumble.stop();
    this.input.enabled = false;
    this.input.release();
    this.input.unlock();
    this.menu.show('pausa');
  }

  /** Vuelve a montar la sala desde cero. */
  private async restart(): Promise<void> {
    const invincible = this.sim.debug.invincible;
    const old = this.sim;
    this.sim = await Simulation.create(TEST_ROOM, (Date.now() & 0xffff) + 1);
    old.physics.dispose();
    if (this.save) this.sim.player.weapon = this.save.weapon;
    this.sim.debug.invincible = invincible;
    this.acc = 0;
    this.enemies.reset();
    this.applySettings();
    this.camera.snap(new Vector3(this.sim.player.pos.x, 0, this.sim.player.pos.z), this.sim.level.spawn.yaw);
  }

  // --- Pantalla de Equipo ---------------------------------------------------

  private keep(weapon: WeaponId): void {
    this.save = { weapon };
    this.menu.saved = true;
    saveGame(this.save);
  }

  private wireEquipment(): void {
    const { equipment, menu, audio } = this;
    menu.saved = this.save !== null;
    menu.onEquipment = () => {
      this.input.release();
      this.audio.setSlow(false);
      equipment.show(this.sim.player.weapon);
      this.hud.setVisible(false);
      const room = Showroom.create(this.settings, this.sim.player.weapon, audio);
      void room.then((r) => {
        // Se cerró antes de terminar de montarse.
        if (!equipment.open || this.showroom) return r.dispose();
        this.showroom = r;
        this.resize();
        equipment.attach(r);
      });
    };
    equipment.onSound = (kind) => {
      if (kind === 'equipar') {
        audio.play('toll', { gain: 0.32, rate: 1.7 });
        audio.play('hookBite', { gain: 0.5 });
      } else audio.play('ui', { gain: kind === 'elegir' ? 1 : 0.6 });
    };
    equipment.onEquip = (w) => {
      // Solo cambia el arma: el ataque en curso acaba y la siguiente pulsación sigue desde su paso.
      this.sim.player.weapon = w;
      this.keep(w);
    };
    equipment.onLayout = () => this.showroom?.frameTo(equipment.stage());
    equipment.onClose = () => {
      this.showroom?.dispose();
      this.showroom = null;
      audio.setWeapon(this.sim.player.attack?.weapon ?? this.sim.player.weapon);
      menu.show(menu.home, 'Equipo');
    };
  }

  private applySettings(): void {
    const s = this.settings;
    this.sim.setDifficulty(s.difficulty);
    this.camera.shakeScale = s.shake;
    this.camera.baseFov = s.fov;
    this.fx.flashScale = this.enemies.flashScale = s.flash;
    this.audio.setVolume(s.fx, s.music);
    this.view.configure(this.camera);
    this.hud.drawHints(this.input.device);
  }

  private resize(): void {
    const w = this.host.clientWidth || innerWidth;
    const h = this.host.clientHeight || innerHeight;
    this.camera.cam.aspect = w / h;
    this.camera.cam.updateProjectionMatrix();
    this.view.resize(w, h);
    this.hud.resize(w, h);
    this.showroom?.resize(w, h);
    this.showroom?.frameTo(this.equipment.stage());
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
    if (this.equipment.open) {
      this.equipment.pad(nav, dt);
      this.showroom?.update(dt);
      return;
    }
    if (this.menu.open) this.menu.pad(nav);
    else if (nav.start) this.pause();
    const playing = !this.menu.open;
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
        for (const e of this.sim.events) this.dispatch(e);
      }
      if (n > 0) this.perf.simMs += ((performance.now() - t0) / n - this.perf.simMs) * 0.05;
    }
    this.animate(dt, dt * speed, d.paused ? 1 : clamp(this.acc / DT, 0, 1));
  }

  private dispatch(e: SimEvent): void {
    // Hacia dónde barre el golpe: las chispas y la víctima salen por ahí.
    if (e.type === 'hit' || e.type === 'hookGrab') this.fx.lash = this.enemies.lash = Performer.lashOf(e, this.sim.player);
    this.performer.onEvent(e);
    this.enemies.onEvent(e);
    this.audio.onEvent(e);
    this.rumble.onEvent(e);
    if (e.type === 'respawn') this.camera.snap(new Vector3(e.pos.x, e.pos.y, e.pos.z), this.sim.level.spawn.yaw);
    if (e.type === 'guardBreak') this.hud.say('Guardia rota', 1.1);
    if (e.type === 'wave') this.hud.say(e.index === 0 ? 'Primera oleada' : e.index === e.total - 1 ? 'Última oleada' : `Oleada ${e.index + 1}`, 2);
    if (e.type === 'wavesClear') {
      const s = Math.round(e.seconds);
      const t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      this.hud.say(`Los Mudos callan. Tiempo ${t}, golpes recibidos ${e.hits}, mejor Resonancia: ${RANKS[e.peak]}`, 10);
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
    this.performer.update(p, { alpha, dt, sdt, rank, ringing, enemies: sim.enemies, drawn: this.enemies.drawn });
    const { clock } = this.performer;
    this.enemies.update(sim.enemies, sim.debris, sim.projectiles.items, alpha, sdt, slowed, clock);
    if (sdt > 0) for (const d of sim.projectiles.items) this.fx.dropTrail(this.tmp.set(d.pos.x, d.pos.y, d.pos.z), d.friendly);
    const lock = p.lock ? (this.enemies.drawn.get(p.lock.id) ?? null) : null;
    const foe = p.target;
    const air = foe?.alive && !p.grounded && foe.sinceHit < 45 ? (this.enemies.drawn.get(foe.id) ?? null) : null;
    let crowd = 0;
    for (const e of sim.enemies) if (e.def.brain === 'acoso' && distXZ(e.pos, p.pos) < 10) crowd++;
    // En pausa la cámara se queda donde está: al volver, el encuadre es el mismo.
    this.camera.update(this.menu.open ? 0 : dt, rig.root, p.vel, lock, p.state === 'pared' ? p.wallSide : 0, sim.physics, air, crowd);
    this.performer.updateFx(sdt, this.camera.cam);
    this.scenery.update(rig.root, clock);
    this.audio.setListener(rig.root.x, rig.root.z, this.camera.yaw);
    this.audio.setSlow(slowed);
    this.debugDraw.visible = this.debug.state.hitboxes;
    this.debugDraw.update(sim);
    this.hud.setVisible(!this.menu.open);
    this.hud.update(sim, this.camera.cam, this.enemies.drawn, dt);
    this.perf.ratio = this.view.ratio;
    this.debug.update(this.perf);
  }
  private readonly tmp = new Vector3();

  draw(): void {
    if (this.showroom) this.view.render(this.showroom.camera, this.showroom.scene);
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
