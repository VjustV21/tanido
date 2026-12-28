import { PerspectiveCamera, Scene, Vector3 } from 'three';
import type { AudioEngine } from '../../audio/audio';
import { clamp, damp, dampAngle, wrapAngle } from '../../core/math';
import type { Settings } from '../../core/settings';
import { DT } from '../../core/time';
import type { Character } from '../../characters';
import { Act, NO_INPUT, type InputFrame } from '../../input/actions';
import { reachOf, type WeaponId } from '../../sim/combat/types';
import type { SimEvent } from '../../sim/events';
import { Simulation } from '../../sim/sim';
import type { Combo } from '../../ui/moves';
import { disposeScene } from '../dispose';
import { Performer } from '../performer';
import { BELL_FLOOR, BellRoom } from './bellRoom';
import { Demo } from './demo';

/** Segundos que tarda en guardar un arma y sacar la otra. */
const DRAW = 0.28;
const FACE = 0.3;
const FOV = 30;
const DIST = 5.7;
const NEAREST = 2;
const FARTHEST = 8.5;
const PITCH = 0.06;

/** Zona de la pantalla que dejan libre los paneles, en píxeles. */
export interface Stage {
  x: number;
  y: number;
}

/**
 * El personaje de la partida, solo en su propia escena. Lleva una simulación aparte, sin enemigos: nada de lo que
 * pase aquí —demostraciones incluidas— toca la partida.
 */
export class Showroom {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 16 / 9, 0.05, 420);
  private readonly room: BellRoom;
  private readonly performer: Performer;
  private acc = 0;
  private clock = 0;
  private demo: Demo | null = null;
  private weapon: WeaponId;
  private yaw = FACE;
  private pitch = PITCH;
  private dist = DIST;
  private readonly look = new Vector3(0, 1.02, 0);
  private readonly want = new Vector3();
  private zoomed = DIST;
  private tilt = PITCH;
  private inspectK = 0;
  private reachK = 0;
  /** Distancia al inspeccionar: la marca el tamaño del arma. */
  private close = 2.7;
  private trauma = 0;
  private size = { w: 16, h: 9 };
  inspecting = false;

  static async create(settings: Settings, who: Character, weapon: WeaponId, audio: AudioEngine): Promise<Showroom> {
    return new Showroom(settings, who, weapon, audio, await Simulation.create(BELL_FLOOR, 7, who.def.id));
  }

  private constructor(private readonly settings: Settings, who: Character, weapon: WeaponId, private readonly audio: AudioEngine, private readonly sim: Simulation) {
    this.weapon = sim.player.weapon = weapon;
    sim.player.yaw = sim.player.prevYaw = FACE;
    this.room = new BellRoom(this.scene);
    this.performer = new Performer(this.scene, who.look, {
      shake: (n) => (this.trauma = Math.min(0.5, Math.max(this.trauma, n * 0.7))),
      kick: () => {},
      jolt: (_yaw, _down, n) => (this.trauma = Math.min(0.5, Math.max(this.trauma, n * 1.6))),
      screenFlash: () => {},
    });
    this.performer.fx.flashScale = settings.flash * 0.3;
    this.performer.glare = 0.55;
    this.performer.present(DRAW);
    this.performer.onCue = (cue) => audio.cue(cue, 0.75);
    this.performer.onStep = (_, load = 0) => audio.step(false, load, 0.7);
    audio.setListener(0, 0, Math.PI);
    // Un segundo de adelanto: telas y cuerdas ya cuelgan quietas en el primer cuadro.
    for (let i = 0; i < 60; i++) this.tick(NO_INPUT, false);
    this.update(0);
  }

  get busy(): boolean {
    return this.demo !== null;
  }
  /** Está tocando un movimiento ahora mismo. */
  get acting(): boolean {
    return this.demo?.acting ?? false;
  }

  /** Guarda un arma y saca la otra. */
  select(weapon: WeaponId): void {
    if (weapon === this.weapon) return;
    this.weapon = weapon;
    // Un movimiento a medias se abandona: acaba el golpe en curso y vuelve a su sitio.
    if (this.demo) this.demo = this.makeDemo(null);
  }

  /** `from`: arma con la que empieza, si no es la elegida. */
  play(combo: Combo, from: WeaponId = this.weapon): void {
    this.inspecting = false;
    this.demo = this.makeDemo(combo, from);
  }
  private makeDemo(combo: Combo | null, from = this.weapon): Demo {
    return new Demo(this.sim.player, combo, from, (pos) => this.dispatch({ type: 'parry', pos }));
  }

  turn(dx: number, dy: number): void {
    this.yaw = wrapAngle(this.yaw + dx);
    this.pitch = clamp(this.pitch + dy, -0.06, 0.5);
  }
  zoom(k: number): void {
    this.dist = clamp(this.dist * Math.exp(-k), NEAREST, FARTHEST);
  }
  reset(): void {
    this.yaw = FACE;
    this.pitch = PITCH;
    this.dist = DIST;
    this.inspecting = false;
  }

  resize(w: number, h: number): void {
    this.size = { w, h };
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  /** Centra la figura en el hueco que dejan los paneles. */
  frameTo(s: Stage): void {
    const { w, h } = this.size;
    this.camera.setViewOffset(w, h, w / 2 - s.x, h / 2 - s.y, w, h);
  }

  private dispatch(e: SimEvent): void {
    this.performer.onEvent(e, this.sim.player);
    this.audio.onEvent(e);
  }

  private tick(input: InputFrame, loud = true): void {
    const p = this.sim.player;
    // Un relevo trae su propia arma: mientras lo toca, manda él.
    if (p.weapon !== this.weapon && !this.demo?.acting) input = { ...input, pressed: input.pressed | Act.swap };
    if (!this.demo && p.state === 'suelo') p.yaw = wrapAngle(dampAngle(p.yaw, this.yaw, 16, DT));
    this.sim.step(input);
    if (loud) for (const e of this.sim.events) this.dispatch(e);
  }

  update(dt: number): void {
    const p = this.sim.player;
    this.acc += dt;
    let n = 0;
    while (this.acc >= DT) {
      this.acc -= DT;
      if (++n > 5) {
        this.acc = 0;
        break;
      }
      const input = this.demo?.next() ?? NO_INPUT;
      if (this.demo?.done) this.demo = null;
      this.tick(input);
    }
    this.clock += dt;
    this.performer.idle = !this.demo && !this.inspecting;
    this.performer.update(p, { alpha: clamp(this.acc / DT, 0, 1), dt, sdt: dt });
    this.frameCamera(dt);
    this.performer.updateFx(dt, this.camera);
    this.room.update(this.clock);
  }

  private frameCamera(dt: number): void {
    const { rig } = this.performer;
    const { want, look, camera } = this;
    const acting = this.acting;
    const first = dt === 0;
    const go = (a: number, b: number, k: number): number => (first ? b : damp(a, b, k, dt));
    this.inspectK = go(this.inspectK, this.inspecting ? 1 : 0, 11);
    // En los movimientos se abre el plano según lo que alcanza el golpe.
    const reach = this.sim.player.attack ? reachOf(this.sim.player.attack) : 0;
    this.reachK = go(this.reachK, acting ? Math.max(2, reach * 0.5) : 0, acting ? 7 : 3);
    this.zoomed = go(this.zoomed, this.inspecting ? Math.min(this.dist, this.close) : Math.max(this.dist, acting ? 5 : 0), 11);
    this.tilt = go(this.tilt, this.pitch, 14);
    const dist = this.zoomed + this.reachK;

    // Cuanto más cerca, más arriba mira: del cuerpo entero al rostro.
    const near = clamp((DIST - this.zoomed) / (DIST - NEAREST), 0, 1) * (1 - this.inspectK);
    want.set(rig.root.x, rig.root.y + 0.99 + near * 0.52, rig.root.z);
    // Deja sitio delante, que es adonde van los golpes.
    want.x += Math.sin(rig.yaw) * this.reachK * 0.26;
    if (this.inspectK > 0.001) {
      this.close = rig.closeUp(this.tmp);
      want.lerp(this.tmp, this.inspectK);
    }
    if (first) look.copy(want);
    // En pleno golpe la sigue de cerca; el resto del tiempo, con calma.
    const follow = acting ? 16 : 9;
    look.x = damp(look.x, want.x, follow, dt);
    look.y = damp(look.y, want.y, follow, dt);
    look.z = damp(look.z, want.z, follow, dt);
    camera.position.set(look.x, look.y + Math.sin(this.tilt) * dist, look.z + Math.cos(this.tilt) * dist);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const s = this.trauma ** 2 * this.settings.shake * 0.05;
    camera.rotateX(Math.sin(this.clock * 83) * s);
    camera.rotateY(Math.sin(this.clock * 71 + 2) * s);
  }
  private readonly tmp = new Vector3();

  dispose(): void {
    disposeScene(this.scene);
    this.sim.physics.dispose();
  }
}
