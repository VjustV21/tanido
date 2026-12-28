import { PerspectiveCamera, PointLight, Scene, Vector3 } from 'three';
import type { AudioEngine } from '../../audio/audio';
import type { Character } from '../../characters';
import { clamp, damp, dampAngle, wrapAngle } from '../../core/math';
import type { Settings } from '../../core/settings';
import { DT } from '../../core/time';
import { NO_INPUT, type InputFrame } from '../../input/actions';
import type { CharacterId } from '../../sim/characters';
import { Simulation } from '../../sim/sim';
import { disposeScene } from '../dispose';
import { Performer } from '../performer';
import { BELL_FLOOR, BellRoom } from './bellRoom';
import type { Stage } from './showroom';

const FOV = 30;
/** Separación entre personajes, según cuántos sean, y pasos que da el elegido hacia la luz. */
const gap = (n: number): number => (n > 2 ? 1.55 : 1.9);
const FRONT = 0.95;
const BACK = -0.75;
/** Luz que recibe quien espera su turno. */
const DIM = 0.42;

interface Actor {
  who: Character;
  sim: Simulation;
  performer: Performer;
  x: number;
  light: number;
}

/** `portada`: solo el elegido, junto al menú. `elenco`: todos, para elegir. */
export type FoyerMode = 'portada' | 'elenco';

/**
 * Los personajes en la campana rota, detrás del menú de inicio. Cada uno lleva su propia simulación:
 * andan hasta su sitio con el mismo cuerpo que en la partida.
 */
export class Foyer {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 16 / 9, 0.05, 420);
  private readonly room: BellRoom;
  private readonly lamp = new PointLight(0xffe8d2, 0, 7, 1.5);
  private readonly actors: Actor[];
  private mode: FoyerMode = 'portada';
  private chosen: CharacterId;
  private acc = 0;
  private clock = 0;
  private size = { w: 16, h: 9 };
  private stage: Stage = { x: 8, y: 4.5 };
  private readonly shift = { x: 0, y: 0 };
  private readonly look = new Vector3();
  private readonly want = new Vector3();
  private dist = 6;

  static async create(settings: Settings, cast: readonly Character[], chosen: CharacterId, audio: AudioEngine): Promise<Foyer> {
    const sims = await Promise.all(cast.map((c) => Simulation.create(BELL_FLOOR, 7, c.def.id)));
    return new Foyer(settings, cast, sims, chosen, audio);
  }

  private constructor(settings: Settings, cast: readonly Character[], sims: readonly Simulation[], chosen: CharacterId, audio: AudioEngine) {
    this.chosen = chosen;
    this.room = new BellRoom(this.scene, 0.3);
    this.scene.add(this.lamp);
    this.actors = cast.map((who, i) => {
      const sim = sims[i]!;
      const performer = new Performer(this.scene, who.look, { shake: () => {}, kick: () => {}, jolt: () => {}, screenFlash: () => {} });
      performer.fx.flashScale = settings.flash * 0.3;
      performer.present(0.28);
      performer.onCue = (cue) => audio.cue(cue);
      performer.onStep = () => audio.play('step', { gain: 0.5 });
      sim.player.weapon = who.look.shows;
      const x = (i - (cast.length - 1) / 2) * gap(cast.length);
      sim.player.respawnAt(x, 0.02, who.def.id === chosen ? FRONT : BACK, 0);
      return { who, sim, performer, x, light: who.def.id === chosen ? 1 : DIM };
    });
    for (const a of this.actors) a.performer.shade(a.light);
    this.resize(16, 9);
    // Las telas ya cuelgan quietas en el primer cuadro.
    for (let i = 0; i < 60; i++) for (const a of this.actors) this.walk(a);
    this.update(0);
  }

  pick(id: CharacterId): void {
    this.chosen = id;
  }
  setMode(mode: FoyerMode): void {
    this.mode = mode;
  }
  /** Gesto de presentación del elegido. */
  greet(seconds: number): void {
    for (const a of this.actors) if (a.who.def.id === this.chosen) a.performer.rig.greet(seconds);
  }
  /** A quién se señala en esa horizontal de la pantalla, en píxeles. */
  at(px: number): CharacterId | null {
    let best: CharacterId | null = null;
    let near = this.size.w * 0.12;
    for (const { who, performer } of this.actors) {
      const v = this.want.copy(performer.rig.root).setY(1).project(this.camera);
      const d = Math.abs((v.x * 0.5 + 0.5) * this.size.w - px);
      if (d < near) {
        near = d;
        best = who.def.id;
      }
    }
    return best;
  }

  resize(w: number, h: number): void {
    this.size = { w, h };
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  frameTo(s: Stage): void {
    this.stage = s;
  }

  /** Cada uno va a su sitio y mira al frente. El elegido, un paso por delante. */
  private walk({ who, sim, x }: Actor): void {
    const p = sim.player;
    const z = who.def.id === this.chosen ? FRONT : BACK;
    const [dx, dz] = [x - p.pos.x, z - p.pos.z];
    const d = Math.hypot(dx, dz);
    let input: InputFrame = NO_INPUT;
    if (d > 0.12) {
      const k = clamp(d / 1.2, 0.2, 0.42) / d;
      input = { ...NO_INPUT, mx: dx * k, mz: dz * k };
    } else {
      const face = Math.atan2(-p.pos.x * 0.35, 6);
      p.yaw = wrapAngle(dampAngle(p.yaw, face, 7, DT));
    }
    sim.step(input);
  }

  update(dt: number): void {
    this.acc += dt;
    for (let n = 0; this.acc >= DT; this.acc -= DT) {
      if (++n > 5) {
        this.acc = 0;
        break;
      }
      for (const a of this.actors) this.walk(a);
    }
    this.clock += dt;
    const alpha = clamp(this.acc / DT, 0, 1);
    const cast = this.mode === 'elenco';
    let lead = this.actors[0]!;
    for (const a of this.actors) {
      const mine = a.who.def.id === this.chosen;
      if (mine) lead = a;
      a.performer.group.visible = a.performer.idle = mine || cast;
      const light = damp(a.light, mine ? 1 : DIM, 6, dt);
      if (Math.abs(light - a.light) > 1e-4) a.performer.shade((a.light = light));
      a.performer.update(a.sim.player, { alpha, dt, sdt: dt });
    }
    const first = dt === 0;
    const go = (a: number, b: number, k: number): number => (first ? b : damp(a, b, k, dt));
    const { root } = lead.performer.rig;
    // La luz camina con el elegido; quien se queda atrás está en penumbra.
    const { lamp, want, look, camera } = this;
    lamp.intensity = go(lamp.intensity, lead.who.look.lamp, 6);
    lamp.position.set(go(lamp.position.x, root.x - 0.75, 6), 2.7, go(lamp.position.z, root.z + 1.5, 6));

    // Con tres se abre el plano y se deja sitio a la derecha: al último lo acompaña un gato.
    const n = this.actors.length;
    want.set(cast ? (n > 3 ? 0.32 : n > 2 ? 0.2 : 0) : root.x, cast ? 0.98 : 1.02, cast ? 0 : root.z);
    look.set(go(look.x, want.x, 5), go(look.y, want.y, 5), go(look.z, want.z, 5));
    this.dist = go(this.dist, cast ? 5.6 + n * 0.75 + Math.max(0, n - 2) * 0.75 + Math.max(0, n - 3) * 0.9 : 5.2, 5);
    camera.position.set(look.x, look.y + this.dist * 0.05, look.z + this.dist);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    const { w, h } = this.size;
    this.shift.x = go(this.shift.x, w / 2 - this.stage.x, 6);
    this.shift.y = go(this.shift.y, h / 2 - this.stage.y, 6);
    camera.setViewOffset(w, h, this.shift.x, this.shift.y, w, h);
    camera.updateMatrixWorld();
    for (const a of this.actors) if (a.performer.group.visible) a.performer.updateFx(dt, camera);
    this.room.update(this.clock);
  }

  dispose(): void {
    disposeScene(this.scene);
    for (const { sim } of this.actors) sim.physics.dispose();
  }
}
