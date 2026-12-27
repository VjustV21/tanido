import { Color, Vector3 } from 'three';
import { AudioEngine } from './audio/audio';
import { DEG, clamp, damp, distXZ } from './core/math';
import { loadSettings, saveSettings } from './core/settings';
import { DT, ticks } from './core/time';
import { InputManager } from './input/input';
import { Rumble } from './input/rumble';
import { FollowCamera } from './render/camera';
import { DebugDraw } from './render/debugDraw';
import { EnemyRigs } from './render/enemyRig';
import { Effects } from './render/fx/effects';
import { Scarf } from './render/fx/scarf';
import { Trail } from './render/fx/trail';
import { focus, stylized } from './render/materials';
import { PlayerRig } from './render/playerRig';
import { Scenery } from './render/scenery';
import { View } from './render/view';
import { WHIP_FEEL } from './render/whips/clips';
import { RANKS } from './sim/combat/resonance';
import { TEST_ROOM } from './sim/level/testRoom';
import type { SimEvent } from './sim/events';
import { Simulation } from './sim/sim';
import { DebugPanel } from './ui/debugPanel';
import { Hud } from './ui/hud';
import { Menu } from './ui/menu';

const MAX_STEPS = 5;
/** La estela se calienta con la Resonancia: del coral al blanco. */
const TRAIL = [[1, 0.42, 0.33], [1, 0.42, 0.33], [1.1, 0.5, 0.3], [1.2, 0.62, 0.3], [1.25, 0.78, 0.36], [1.3, 1.05, 0.8]].map(([r, g, b]) => new Color(r, g, b));
const TRAIL_GOLD = new Color(1.5, 0.95, 0.35);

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
  private readonly rig: PlayerRig;
  private readonly enemies: EnemyRigs;
  private readonly fx: Effects;
  private readonly trail: Trail;
  private readonly scarves: Scarf[];
  private readonly scenery: Scenery;
  private readonly debugDraw: DebugDraw;
  private acc = 0;
  private last = 0;
  private clock = 0;
  private stepClock = 0;
  private perf = { fps: 60, simMs: 0, frameMs: 16, draws: 0, tris: 0, ratio: 1 };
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
    this.rig = new PlayerRig(scene);
    this.enemies = new EnemyRigs(scene);
    this.rig.whip.onStow = () => this.audio.play('whip', { gain: 0.4, rate: 1.5 });
    this.rig.whip.onSlam = (at, yaw) => this.fx.lashGround(at, yaw);
    this.fx = new Effects(scene, {
      shake: (n) => this.camera.shake(n),
      kick: (n) => this.camera.kick(n),
      screenFlash: (k, n) => this.hud.flash(k, n),
    });
    this.trail = new Trail(scene);
    const cloth = stylized({ instanced: false, rim: 0.4 });
    this.scarves = [new Scarf(scene, cloth, 0), new Scarf(scene, cloth, 2.4)];
    this.debugDraw = new DebugDraw(scene);
    this.menu = new Menu(host, this.settings, this.input);
    this.debug = new DebugPanel(host, () => this.sim);

    this.menu.onPlay = () => {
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
    this.input.onDevice = (d) => this.hud.drawHints(d);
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
      this.menu.key(code);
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
    old.physics.world.free();
    this.sim.debug.invincible = invincible;
    this.acc = 0;
    this.enemies.reset();
    this.applySettings();
    this.camera.snap(new Vector3(this.sim.player.pos.x, 0, this.sim.player.pos.z), this.sim.level.spawn.yaw);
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
    if (e.type === 'hit' || e.type === 'hookGrab') {
      const { attack, hook } = this.sim.player;
      this.fx.lash = this.enemies.lash = attack?.weapon === 'cuerdas' ? WHIP_FEEL[attack.id]!.side * DEG : hook || e.type === 'hookGrab' ? 0 : null;
    }
    this.rig.onEvent(e);
    this.enemies.onEvent(e);
    this.fx.onEvent(e);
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
    this.clock += sdt;
    const slowed = sim.enemySlow > 0;
    const { rank } = sim.style;
    const ringing = sim.repique.active;
    rig.heat = damp(rig.heat, rank * 0.22 + (ringing ? 1.8 : 0), 5, dt);
    focus.value.copy(rig.root).setY(rig.root.y + 1.2);
    this.fx.rank = rank;
    this.fx.repique = ringing;
    this.audio.setCombat(rank, sim.hostiles > 0, ringing);
    rig.update(p, alpha, sdt, sim.enemies, this.enemies.drawn);
    this.enemies.update(sim.enemies, sim.debris, sim.projectiles.items, alpha, sdt, slowed, this.clock);

    const def = p.attack;
    const t = p.fsm.t;
    const live = def && t >= ticks(def.startup) * 0.45 && t <= ticks(def.startup + def.active) + 4;
    // Entra y sale con rampa: sin ella la cinta empieza con un corte recto.
    this.heat = damp(this.heat, !live ? 0 : def.hits[0]!.power === 'ligero' ? 0.6 : 0.95, 26, sdt);
    if (sdt > 0) {
      const frozen = p.freeze > 0;
      this.trail.color.copy(ringing ? TRAIL_GOLD : TRAIL[rank]!);
      for (const t of rig.whip.trails) t.edge.copy(this.trail.color).multiplyScalar(0.7 + rank * 0.12 + (ringing ? 0.3 : 0));
      this.trail.update(rig.hammerHead, rig.hammerNeck, rig.shoulders, rig.weapon === 'badajo' ? this.heat : 0, frozen);
      for (const d of sim.projectiles.items) this.fx.dropTrail(this.tmp.set(d.pos.x, d.pos.y, d.pos.z), d.friendly);
    }
    this.scarves.forEach((s, i) => {
      const side = i === 0 ? 0.06 : -0.06;
      this.tmp.set(rig.nape.x + Math.cos(rig.yaw) * side, rig.nape.y, rig.nape.z - Math.sin(rig.yaw) * side);
      s.update(this.tmp, rig.yaw, p.grounded ? rig.root.y : -99, sdt, this.clock);
    });

    if (sdt > 0) {
      if (p.state === 'suelo' && p.speed > 6 && rig.weapon === 'badajo' && rig.hammerHead.y < rig.root.y + 0.36) this.fx.drag(rig.hammerHead, rig.yaw);
      if (p.charge > 0.12) this.fx.chargeUp(rig.hammerHead, p.charge);
      this.footsteps(sdt);
    }
    const lock = p.lock ? (this.enemies.drawn.get(p.lock.id) ?? null) : null;
    const foe = p.target;
    const air = foe?.alive && !p.grounded && foe.sinceHit < 45 ? (this.enemies.drawn.get(foe.id) ?? null) : null;
    let crowd = 0;
    for (const e of sim.enemies) if (e.def.brain === 'acoso' && distXZ(e.pos, p.pos) < 10) crowd++;
    this.camera.update(dt, rig.root, p.vel, lock, p.state === 'pared' ? p.wallSide : 0, sim.physics, air, crowd);
    this.fx.update(sdt, this.camera.cam, rig.root);
    this.scenery.update(rig.root, this.clock);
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
  private heat = 0;

  private footsteps(dt: number): void {
    const p = this.sim.player;
    if (!(p.state === 'suelo' && p.speed > 3) && p.state !== 'pared') return;
    this.stepClock += dt * Math.max(p.speed, 5);
    if (this.stepClock > 2.2) {
      this.stepClock = 0;
      this.audio.play('step', { gain: p.sprint ? 1.4 : 1 });
    }
  }

  draw(): void {
    this.view.render(this.camera);
    this.perf.draws = this.view.renderer.info.render.calls;
    this.perf.tris = this.view.renderer.info.render.triangles;
  }

  /** Pruebas: avanza `n` ticks exactos y dibuja el último. */
  advance(n: number): void {
    for (let i = 0; i < n; i++) this.frame(DT + 1e-9);
    this.draw();
  }
}
