import { Color, Light, Matrix4, PerspectiveCamera, PointLight, Scene, Vector3 } from 'three';
import type { AudioEngine } from '../../audio/audio';
import type { Character } from '../../characters';
import { clamp, damp, dampAngle, wrapAngle } from '../../core/math';
import type { Settings } from '../../core/settings';
import type { Worn } from '../../extras/catalog';
import { DT } from '../../core/time';
import { Act, NO_INPUT } from '../../input/actions';
import type { CharacterId } from '../../sim/characters';
import { reachOf, type WeaponId } from '../../sim/combat/types';
import type { SimEvent } from '../../sim/events';
import { SKIN } from '../../sim/physics';
import { Simulation } from '../../sim/sim';
import type { Combo } from '../../ui/moves';
import { FACE_BONES } from '../anim/face';
import type { Pose } from '../anim/pose';
import type { Skin } from '../clay';
import { disposeScene } from '../dispose';
import { Performer } from '../performer';
import type { View } from '../view';
import { Backdrop } from './backdrop';
import { BELL_FLOOR, BellRoom } from './bellRoom';
import { Demo } from './demo';
import { FACE_OVER, FACE_PX, type Portrait } from './portraits';

/** Segundos que tarda en guardar un arma y sacar la otra. */
const DRAW = 0.28;
const FACE = 0.22;
const FOV = 30;
const NEAREST = 2;
const FARTHEST = 8.5;
const PITCH = 0.06;
/** Lo que se sigue moviendo, sin verse ni oírse, quien deja la pantalla a medias de algo. */
const WIND_DOWN = 4;
/** Contorno de las figuras: el coral de la grieta en la portada, luz neutra en los retratos. */
const CORAL = new Color(1.25, 0.42, 0.3);
const PLAIN = new Color(1, 0.95, 0.9);

/** Zona de la pantalla que dejan libre los paneles, en píxeles. */
export interface Stage {
  x: number;
  y: number;
}
/** `portada`: junto al menú. `elegir`: grande, en el centro. `equipo`: a un lado, con sitio para moverse. */
export type FoyerMode = 'portada' | 'elegir' | 'equipo';
const DIST: Record<FoyerMode, number> = { portada: 5.2, elegir: 4.7, equipo: 5.7 };

interface Actor {
  who: Character;
  sim: Simulation;
  performer: Performer;
  demo: Demo | null;
  worn?: Worn;
  /** Segundos que le quedan por moverse después de haberse ido. */
  rest: number;
}

/**
 * Los personajes detrás del menú de inicio y en el selector. Están todos montados desde el principio, cada uno con su
 * simulación, y solo se ve al señalado: cambiar es inmediato y nada de lo que pase aquí toca la partida.
 */
export class Foyer {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 16 / 9, 0.05, 420);
  private readonly room: BellRoom;
  private readonly backdrop = new Backdrop();
  private readonly lamp = new PointLight(0xffe8d2, 0, 7, 1.5);
  private readonly actors: Actor[];
  private lead: Actor;
  private mode: FoyerMode = 'portada';
  /** Arma que se enseña en `equipo`. */
  private weapon: WeaponId;
  /** Mientras saluda no cambia de arma. */
  private hold = 0;
  private acc = 0;
  private clock = 0;
  private size = { w: 16, h: 9 };
  private stage: Stage = { x: 8, y: 4.5 };
  private readonly shift = { x: 0, y: 0 };
  private readonly look = new Vector3(0, 1.02, 0);
  private readonly want = new Vector3();
  private readonly tmp = new Vector3();
  private yaw = FACE;
  private pitch = PITCH;
  private dist = DIST.portada;
  private zoomed = DIST.portada;
  private tilt = PITCH;
  private bright = 0.3;
  private inspectK = 0;
  private reachK = 0;
  /** Distancia al inspeccionar: la marca el tamaño del arma. */
  private close = 2.7;
  private trauma = 0;
  /** Tirón del plano al cambiar de personaje, hacia donde corren las caras. */
  private jerk = 0;
  inspecting = false;
  /** En la portada, con el fondo del color de quien se ve en vez de la campana. */
  private vivid = false;

  static async create(settings: Settings, cast: readonly Character[], chosen: CharacterId, audio: AudioEngine): Promise<Foyer> {
    const sims = await Promise.all(cast.map((c) => Simulation.create(BELL_FLOOR, 7, c.def.id)));
    return new Foyer(settings, cast, sims, chosen, audio);
  }

  private constructor(private readonly settings: Settings, cast: readonly Character[], sims: readonly Simulation[], chosen: CharacterId, private readonly audio: AudioEngine) {
    this.room = new BellRoom(this.scene);
    this.scene.add(this.lamp, this.backdrop.mesh);
    const hit = (n: number): void => void (this.trauma = Math.min(0.5, Math.max(this.trauma, n)));
    this.actors = cast.map((who, i) => {
      const sim = sims[i]!;
      const performer = new Performer(this.scene, who.look, { shake: (n) => hit(n * 0.7), kick: () => {}, jolt: (_yaw, _down, n) => hit(n * 1.6), screenFlash: () => {} });
      performer.fx.flashScale = settings.flash * 0.3;
      performer.glare = 0.55;
      performer.present(DRAW);
      const actor: Actor = { who, sim, performer, demo: null, rest: 0 };
      // Solo se oye a quien se ve.
      performer.onCue = (cue) => actor === this.lead && audio.cue(cue, 0.9);
      performer.onStep = (_, load = 0) => actor === this.lead && audio.step(false, load, 0.7);
      sim.player.weapon = who.look.shows;
      sim.player.respawnAt(0, 0.02, 0, FACE);
      return actor;
    });
    this.lead = this.actors.find((a) => a.who.def.id === chosen)!;
    this.weapon = this.lead.who.look.shows;
    this.backdrop.paint(this.lead.who.accent.wall, false);
    this.resize(16, 9);
    // Las telas ya cuelgan quietas en el primer cuadro.
    for (const a of this.actors) this.settle(a, 60);
    this.update(0);
  }
  /** Deja pasar unos ticks sin que se vea ni se oiga. */
  private settle({ sim, performer }: Actor, n: number): void {
    for (let i = 0; i < n; i++) {
      sim.step(NO_INPUT);
      performer.update(sim.player, { alpha: 1, dt: DT, sdt: DT });
    }
  }

  // --- Quién y dónde ----------------------------------------------------------

  get shown(): CharacterId {
    return this.lead.who.def.id;
  }
  /** Cambia al momento. `from`: hacia dónde corren las caras. */
  pick(id: CharacterId, from: 1 | 0 | -1 = 0): void {
    const next = this.actors.find((a) => a.who.def.id === id)!;
    if (next === this.lead) return;
    this.leave(this.lead);
    this.lead = next;
    // Si aún estaba recogiendo, se planta ya.
    this.plant(next);
    this.hold = 0;
    this.weapon = next.who.look.shows;
    this.jerk = from;
    this.reset();
    const p = next.sim.player;
    p.yaw = p.prevYaw = this.yaw - 0.4 * (from || 1);
    this.backdrop.paint(next.who.accent.wall);
  }
  /** Viste a alguien. */
  dress(id: CharacterId, w: Worn): void {
    const a = this.actors.find((x) => x.who.def.id === id)!;
    a.worn = w;
    a.performer.wear(w);
  }
  /** La partida de muestra de alguien. */
  simOf(id: CharacterId): Simulation {
    return this.actors.find((x) => x.who.def.id === id)!.sim;
  }
  /** Cómo está plantado el señalado, además de su reposo; `null`, como elija su ropa. */
  strike(pose: Partial<Pose> | null): void {
    for (const a of this.actors) a.performer.rig.flourish = a === this.lead && pose ? pose : (a.worn?.gesture ?? null);
  }
  setMode(mode: FoyerMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    if (mode !== 'equipo') this.plant(this.lead);
    this.backdrop.show(mode !== 'portada' || this.vivid);
    this.reset();
  }
  /** Portada: baña el fondo en el color de quien se ve, o devuelve la campana. */
  flood(on: boolean): void {
    this.vivid = on;
    this.backdrop.show(this.mode !== 'portada' || on);
  }
  /** Sale de escena: lo que dejara a medias acaba sin verse. */
  private leave(a: Actor): void {
    const busy = a.demo !== null;
    this.plant(a);
    a.rest = busy ? WIND_DOWN : 0.4;
  }
  /** Suelta lo que tenga entre manos y vuelve a su sitio. */
  private plant(a: Actor): void {
    const { sim, performer } = a;
    const p = sim.player;
    if (sim.repique.active) {
      sim.repique.stop();
      performer.onEvent({ type: 'repique', on: false, pos: p.pos }, p);
    }
    if (a.demo) p.respawnAt(0, SKIN, 0, p.yaw);
    a.demo = null;
    performer.rig.hush();
  }

  /** Gesto de presentación del señalado. */
  greet(seconds: number): void {
    this.hold = seconds;
    this.lead.performer.rig.greet(seconds);
  }

  // --- Equipo -------------------------------------------------------------------

  get busy(): boolean {
    return this.lead.demo !== null;
  }
  /** Está tocando un movimiento ahora mismo. */
  get acting(): boolean {
    return this.lead.demo?.acting ?? false;
  }
  /** Guarda un arma y saca la otra. `after`: cuando acabe de saludar. */
  select(weapon: WeaponId, after = false): void {
    if (!after) this.hold = 0;
    if (weapon === this.weapon) return;
    this.weapon = weapon;
    // Un movimiento a medias se abandona: acaba el golpe en curso y vuelve a su sitio.
    if (this.lead.demo) this.lead.demo = this.makeDemo(null);
  }
  /** `from`: arma con la que empieza, si no es la elegida. */
  play(combo: Combo, from: WeaponId = this.weapon): void {
    this.hold = 0;
    this.inspecting = false;
    this.lead.performer.rig.hush();
    this.lead.demo = this.makeDemo(combo, from);
  }
  private makeDemo(combo: Combo | null, from = this.weapon): Demo {
    const actor = this.lead;
    return new Demo(actor.sim.player, combo, from, (pos) => this.dispatch(actor, { type: 'parry', pos }));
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
    this.dist = DIST[this.mode];
    this.inspecting = false;
  }

  resize(w: number, h: number): void {
    this.size = { w, h };
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  /** Centra la figura en el hueco que dejan los paneles. */
  frameTo(s: Stage): void {
    this.stage = s;
  }

  // --- Cada cuadro ----------------------------------------------------------------

  private dispatch(a: Actor, e: SimEvent): void {
    a.performer.onEvent(e, a.sim.player);
    if (a === this.lead) this.audio.onEvent(e);
  }

  private tick(a: Actor): void {
    const { sim } = a;
    const p = sim.player;
    let input = a.demo?.next() ?? NO_INPUT;
    if (a.demo?.done) a.demo = null;
    const weapon = a === this.lead && this.mode === 'equipo' && this.hold <= 0 ? this.weapon : a.who.look.shows;
    // Un relevo trae su propia arma: mientras lo toca, manda él.
    if (p.weapon !== weapon && !a.demo?.acting) input = { ...input, pressed: input.pressed | Act.swap };
    if (!a.demo && p.state === 'suelo') p.yaw = wrapAngle(dampAngle(p.yaw, this.yaw, 16, DT));
    sim.step(input);
    for (const e of sim.events) this.dispatch(a, e);
    if (a === this.lead) this.audio.flush(sim.bear.on);
  }

  update(dt: number): void {
    this.acc += dt;
    for (let n = 0; this.acc >= DT; this.acc -= DT) {
      if (++n > 5) {
        this.acc = 0;
        break;
      }
      for (const a of this.actors) if (a === this.lead || a.rest > 0) this.tick(a);
    }
    this.clock += dt;
    this.hold = Math.max(0, this.hold - dt);
    const alpha = clamp(this.acc / DT, 0, 1);
    for (const a of this.actors) {
      const mine = a === this.lead;
      a.performer.group.visible = mine;
      a.performer.idle = mine && !a.demo && !this.inspecting;
      if (mine) a.rest = 0;
      else if (a.rest <= 0) continue;
      else a.rest -= dt;
      a.performer.update(a.sim.player, { alpha, dt, sdt: dt, ringing: a.sim.repique.active });
    }
    this.frameCamera(dt);
    for (const a of this.actors) if (a === this.lead || a.rest > 0) a.performer.updateFx(dt, this.camera);
  }

  private frameCamera(dt: number): void {
    const { rig } = this.lead.performer;
    const { player } = this.lead.sim;
    const { want, look, camera, lamp, mode } = this;
    const acting = this.acting;
    const first = dt === 0;
    const go = (a: number, b: number, k: number): number => (first ? b : damp(a, b, k, dt));
    const front = mode === 'portada' && !this.vivid;
    this.bright = go(this.bright, front ? 0.3 : 1, 14);
    // En la portada lo saca de la penumbra un foco propio.
    lamp.intensity = go(lamp.intensity, front ? this.lead.who.look.lamp : 0, 14);
    lamp.position.set(rig.root.x - 0.75, 2.7, rig.root.z + 1.5);
    const [r, g, b] = this.lead.who.accent.wall;
    this.room.rim.lerp(front ? CORAL : this.tint.setRGB(0.55 + r * 0.8, 0.55 + g * 0.8, 0.55 + b * 0.8), first ? 1 : 1 - Math.exp(-14 * dt));

    this.inspectK = go(this.inspectK, this.inspecting ? 1 : 0, 11);
    // En los movimientos se abre el plano según lo que alcanza el golpe.
    const reach = player.attack ? reachOf(player.attack) : 0;
    this.reachK = go(this.reachK, acting ? Math.max(2, reach * 0.5) : 0, acting ? 7 : 3);
    this.zoomed = go(this.zoomed, this.inspecting ? Math.min(this.dist, this.close) : Math.max(this.dist, acting ? 5 : 0), 12);
    this.tilt = go(this.tilt, this.pitch, 14);
    this.jerk = first ? 0 : damp(this.jerk, 0, 15, dt);
    const dist = (this.zoomed + this.reachK) * (1 + Math.abs(this.jerk) * 0.06);

    // Cuanto más cerca, más arriba mira: del cuerpo entero al rostro.
    const near = clamp((DIST.elegir - this.zoomed) / (DIST.elegir - NEAREST), 0, 1) * (1 - this.inspectK);
    want.set(rig.root.x, rig.root.y + 1.01 + near * 0.5, rig.root.z);
    // Deja sitio delante, que es adonde van los golpes.
    want.x += Math.sin(rig.yaw) * this.reachK * 0.26;
    if (this.inspectK > 0.001) {
      this.close = rig.closeUp(this.tmp);
      want.lerp(this.tmp, this.inspectK);
    }
    // En pleno golpe la sigue de cerca; el resto del tiempo, con calma.
    const follow = acting ? 16 : 9;
    look.set(go(look.x, want.x, follow), go(look.y, want.y, follow), go(look.z, want.z, follow));
    camera.position.set(look.x, look.y + Math.sin(this.tilt) * dist, look.z + Math.cos(this.tilt) * dist);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const s = this.trauma ** 2 * this.settings.shake * 0.05;
    camera.rotateX(Math.sin(this.clock * 83) * s);
    camera.rotateY(Math.sin(this.clock * 71 + 2) * s);

    const { w, h } = this.size;
    this.shift.x = go(this.shift.x, w / 2 - this.stage.x, 14);
    this.shift.y = go(this.shift.y, h / 2 - this.stage.y, 14);
    camera.setViewOffset(w, h, this.shift.x, this.shift.y + this.jerk * h * 0.07, w, h);
    camera.updateMatrixWorld();
    // El fondo va con la figura, algo más despacio: se nota que está detrás.
    this.backdrop.update(dt, w / h, (this.shift.x / h) * 0.9 - 0.02, -(this.jerk * 0.03));
    this.room.update(this.clock, this.bright, this.backdrop.full);
  }
  private readonly tint = new Color();

  // --- Retratos -------------------------------------------------------------------

  /** Le saca el retrato a un personaje: misma luz, misma distancia y su propio gesto. Todo queda como estaba. */
  shoot(id: CharacterId, view: Pick<View, 'snapshot'>): HTMLCanvasElement {
    const a = this.actors.find((x) => x.who.def.id === id)!;
    const { sim, performer, who } = a;
    const { rig } = performer;
    const { rest } = who.look;
    // En la foto nadie parpadea.
    if (rig.face) rig.face.posing = true;
    const shows = who.portrait.weapon ?? who.look.shows;
    const p = sim.player;
    p.weapon = shows;
    const seen = this.scene.children.filter((o) => o.visible && !(o instanceof Light));
    for (const o of seen) o.visible = false;
    performer.group.visible = true;
    performer.idle = false;
    this.room.update(0, 1, true);
    this.room.sharpen(true);
    this.room.rim.copy(PLAIN);
    const lit = this.lamp.intensity;
    this.lamp.intensity = 0;
    rig.present({ ...rest, [shows]: { ...rest[shows], ...who.portrait.pose } }, 0.01);
    p.yaw = p.prevYaw = 0;
    this.settle(a, 70);
    const undo = rig.hide ? pull(rig.hide, who.portrait) : () => {};
    const size = who.def.build?.size ?? 1;
    const lens = new PerspectiveCamera(13, 1, 0.1, 60);
    const at = this.tmp.set(0, 0.115, 0.02).applyMatrix4(rig.headTo(new Matrix4()));
    lens.position.set(at.x, at.y + 0.12, at.z + (0.31 * size) / Math.tan((6.5 * Math.PI) / 180));
    lens.lookAt(at);
    lens.updateMatrixWorld();
    const out = view.snapshot(this.scene, lens, FACE_PX * FACE_OVER);
    undo();
    if (rig.face) rig.face.posing = false;
    this.room.sharpen(false);
    rig.present(rest, DRAW);
    p.weapon = who.look.shows;
    p.yaw = p.prevYaw = FACE;
    this.settle(a, 70);
    for (const o of seen) o.visible = true;
    performer.group.visible = a === this.lead;
    this.lamp.intensity = lit;
    this.update(0);
    return out;
  }

  dispose(): void {
    disposeScene(this.scene);
    for (const { sim } of this.actors) sim.physics.dispose();
  }
}

/** Tira de la cara para darle gesto. Devuelve cómo deshacerlo: la malla es la misma que se juega. */
function pull({ geometry, bones, inverse }: Skin, { tugs }: Portrait): () => void {
  const head = bones.indexOf('head');
  // Párpados, cejas y mandíbula cuelgan de la cabeza y se atan en su mismo sitio.
  const faces = new Set([head, ...FACE_BONES.map((b) => bones.indexOf(b)).filter((i) => i >= 0)]);
  const { position, skinIndex, skinWeight } = geometry.attributes as Record<'position' | 'skinIndex' | 'skinWeight', import('three').BufferAttribute>;
  const before = position.array.slice();
  const v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    let held = 0;
    for (let k = 0; k < 4; k++) if (faces.has(skinIndex.getComponent(i, k))) held += skinWeight.getComponent(i, k);
    if (held < 0.6) continue;
    // La cabeza se modela sin girar: un tirón vale lo mismo en su espacio que en el de la malla.
    v.fromBufferAttribute(position, i).applyMatrix4(inverse[head]!);
    let [x, y, z] = [0, 0, 0];
    for (const { at, r, move } of tugs) {
      const k = Math.max(0, 1 - ((v.x - at[0]) ** 2 + (v.y - at[1]) ** 2 + (v.z - at[2]) ** 2) / (r * r)) ** 2;
      x += move[0] * k;
      y += move[1] * k;
      z += move[2] * k;
    }
    if (x || y || z) position.setXYZ(i, position.getX(i) + x, position.getY(i) + y, position.getZ(i) + z);
  }
  position.needsUpdate = true;
  return () => {
    position.array.set(before);
    position.needsUpdate = true;
  };
}
