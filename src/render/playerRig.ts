import { Euler, Matrix4, MeshBasicMaterial, AdditiveBlending, Quaternion, Vector3, type Scene } from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import { ticks } from '../core/time';
import { reachOf, type WeaponId } from '../sim/combat/types';
import type { Enemy } from '../sim/enemies/enemy';
import type { SimEvent } from '../sim/events';
import type { Player } from '../sim/player/player';
import { boneMatrix, solveTwoBone } from './anim/ik';
import { CLIPS as HAMMER_CLIPS, STANCE, attackPhase, blendFrom, sampleClip, type Pose } from './anim/pose';
import { WHIP_CLIPS } from './anim/whipClips';
import { Batches, type Flash } from './batch';
import { Geo } from './geo';
import { stylized } from './materials';
import { PAL } from './palette';
import { ROPE_POINTS, Ropes, Whip } from './ropes';

const HIP_Y = 0.94;
const SHOULDER_Y = 0.5;
const UPPER = 0.31;
const FORE = 0.33;
const THIGH = 0.47;
const SHIN = 0.48;
export const HAMMER_REACH = 1.3;
const RAD = Math.PI / 180;
const CLIPS = { ...HAMMER_CLIPS, ...WHIP_CLIPS };

function buildParts() {
  const g = () => new Geo();
  const pelvis = g()
    .cyl(0.135, 0.19, 0.2, 8, PAL.coat, { at: [0, 0.04, 0], scale: [1, 1, 0.8] })
    .cyl(0.155, 0.155, 0.05, 8, PAL.bronze, { at: [0, 0.13, 0], scale: [1, 1, 0.82] })
    .box(0.07, 0.08, 0.03, PAL.bronze, { at: [0, 0.13, 0.13], rot: [0, 0, Math.PI / 4] });
  const chest = g()
    .cyl(0.2, 0.135, 0.42, 8, PAL.coat, { at: [0, 0.3, 0], scale: [1, 1, 0.68] })
    .cyl(0.11, 0.19, 0.1, 8, PAL.coatLight, { at: [0, 0.54, 0], scale: [1, 1, 0.8] })
    .box(0.05, 0.4, 0.02, PAL.bronze, { at: [0.03, 0.3, 0.125], rot: [-0.1, 0, 0.35] })
    // Esquirla de campana fundida en el hombro derecho.
    .lathe([[0.03, 0.14], [0.1, 0.12], [0.15, 0], [0.19, -0.1]], 7, PAL.bronze, { at: [-0.24, 0.5, 0], rot: [0.1, 0, 0.5], vary: 0.2 })
    .box(0.02, 0.2, 0.02, PAL.coral, { at: [-0.31, 0.47, 0.1], rot: [0.3, 0, 0.7], glow: 2.6 })
    .box(0.02, 0.13, 0.02, PAL.coral, { at: [-0.24, 0.52, 0.13], rot: [0.1, 0, -0.3], glow: 2.6 });
  // Sombrero en forma de campana: la silueta que la identifica de lejos.
  const head = g()
    .ico(0.115, 1, PAL.skin, { at: [0, 0.08, 0.01], scale: [0.9, 1.1, 0.95], vary: 0.03 })
    .box(0.17, 0.05, 0.03, PAL.stoneDark, { at: [0, 0.09, 0.1] })
    .cyl(0.13, 0.1, 0.26, 7, PAL.hair, { at: [0, 0.03, -0.05], vary: 0.06 })
    .lathe([[0.012, 0.44], [0.05, 0.42], [0.1, 0.33], [0.13, 0.22], [0.17, 0.15], [0.29, 0.1], [0.285, 0.085], [0.13, 0.13]], 10, PAL.coat, { vary: 0.12 })
    .torus(0.288, 0.013, 14, PAL.bronze, { at: [0, 0.095, 0], rot: [Math.PI / 2, 0, 0] })
    .torus(0.13, 0.016, 12, PAL.coral, { at: [0, 0.225, 0], rot: [Math.PI / 2, 0, 0], glow: 0.7 })
    .ico(0.03, 0, PAL.bronze, { at: [0, 0.46, 0] });
  const uarmL = g().cyl(0.062, 0.05, UPPER, 6, PAL.coatLight, { at: [0, -UPPER / 2, 0] });
  const farmL = g()
    .cyl(0.052, 0.062, FORE * 0.8, 6, PAL.coat, { at: [0, -FORE * 0.4, 0] })
    .ico(0.05, 0, PAL.skin, { at: [0, -FORE, 0] });
  const uarmR = g()
    .cyl(0.078, 0.07, UPPER, 6, PAL.bronzeDark, { at: [0, -UPPER / 2, 0], vary: 0.2 })
    .box(0.018, 0.2, 0.018, PAL.coral, { at: [0, -0.16, 0.072], rot: [0, 0, 0.25], glow: 2.4 });
  const farmR = g()
    .cyl(0.074, 0.112, FORE * 0.85, 7, PAL.bronze, { at: [0, -FORE * 0.45, 0], vary: 0.2 })
    .torus(0.112, 0.016, 8, PAL.patina, { at: [0, -FORE * 0.86, 0], rot: [Math.PI / 2, 0, 0] })
    .box(0.02, 0.22, 0.02, PAL.coral, { at: [-0.05, -0.14, 0.078], rot: [-0.12, 0, 0.3], glow: 2.8 })
    .box(0.02, 0.15, 0.02, PAL.coral, { at: [0.05, -0.2, 0.082], rot: [-0.12, 0, -0.5], glow: 2.8 })
    .ico(0.066, 0, PAL.bronzeDark, { at: [0, -FORE, 0] });
  const thigh = g().cyl(0.088, 0.062, THIGH, 6, PAL.stoneDark, { at: [0, -THIGH / 2, 0] });
  const shin = g()
    .cyl(0.074, 0.05, SHIN * 0.86, 6, PAL.abyss, { at: [0, -SHIN * 0.42, 0] })
    .torus(0.076, 0.014, 7, PAL.bronze, { at: [0, -0.05, 0], rot: [Math.PI / 2, 0, 0] })
    .box(0.1, 0.075, 0.24, PAL.abyss, { at: [0, -SHIN + 0.02, 0.055] });
  const panel = g()
    .box(0.2, 0.62, 0.022, PAL.coat, { at: [0, -0.31, 0], vary: 0.05 })
    .box(0.215, 0.045, 0.028, PAL.bronze, { at: [0, -0.6, 0] })
    .box(0.14, 0.03, 0.028, PAL.coatLight, { at: [0, -0.5, 0] });
  const hammer = g()
    .cyl(0.024, 0.03, 1.62, 6, PAL.wood, { at: [0, 0.3, 0] })
    .torus(0.036, 0.013, 6, PAL.bronze, { at: [0, -0.14, 0], rot: [Math.PI / 2, 0, 0] })
    .torus(0.036, 0.013, 6, PAL.bronze, { at: [0, 0.2, 0], rot: [Math.PI / 2, 0, 0] })
    .cone(0.05, 0.12, 6, PAL.bronze, { at: [0, -0.55, 0], rot: [Math.PI, 0, 0] })
    // Cabeza: la lágrima de un badajo de campana.
    .lathe([[0, 0.92], [0.05, 0.94], [0.1, 1.03], [0.21, 1.15], [0.27, 1.29], [0.245, 1.43], [0.13, 1.52], [0.1, 1.6], [0, 1.64]], 9, PAL.bronze, { vary: 0.22 })
    .torus(0.262, 0.024, 10, PAL.patina, { at: [0, 1.29, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 })
    .box(0.03, 0.27, 0.03, PAL.coral, { at: [0, 1.32, 0.245], rot: [0.05, 0, 0.45], glow: 3 })
    .box(0.03, 0.2, 0.03, PAL.coral, { at: [0.2, 1.36, -0.14], rot: [0, 0.6, -0.3], glow: 3 })
    .box(0.03, 0.24, 0.03, PAL.coral, { at: [-0.2, 1.28, -0.14], rot: [0, -0.6, 0.5], glow: 3 });
  // Mango y rollo de las Cuerdas: colgado al cinto o en la mano.
  const coil = g()
    .torus(0.1, 0.022, 9, PAL.straw, { vary: 0.25 })
    .torus(0.082, 0.02, 9, PAL.straw, { at: [0, 0, 0.03], vary: 0.25 })
    .ico(0.035, 0, PAL.coral, { at: [0, -0.11, 0.015], glow: 2 });
  const grip = g()
    .cyl(0.026, 0.032, 0.24, 6, PAL.bronze, { at: [0, 0.02, 0], vary: 0.2 })
    .torus(0.036, 0.012, 6, PAL.coral, { at: [0, 0.13, 0], rot: [Math.PI / 2, 0, 0], glow: 2 });
  const parts = { coil, grip, pelvis, chest, head, uarmL, farmL, uarmR, farmR, thigh, shin, panel, hammer };
  return Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.build()])) as Record<keyof typeof parts, ReturnType<Geo['build']>>;
}
type PartKey = keyof ReturnType<typeof buildParts>;

const PANELS = [-2.5, -1.35, 1.35, 2.5, 3.14159] as const;

/** Convierte el estado de la simulación en matrices de piezas. */
export class PlayerRig {
  private readonly solid: Batches<PartKey>;
  private readonly ghost: Batches<PartKey>;
  private readonly pose: Pose = { ...STANCE };
  private readonly from: Pose = { ...STANCE };
  private blend = 1;
  private blendTime = 0.1;
  private key = '';
  private stride = 0;
  private lean = 0;
  private flipT = 1;
  private landT = 1;
  private readonly swing = PANELS.map(() => ({ a: 0.12, v: 0 }));
  private readonly frame: { part: PartKey; m: Matrix4 }[] = [];
  private readonly ghosts: { parts: { part: PartKey; m: Matrix4 }[]; life: number; cold: boolean }[] = [];
  private ghostClock = 0;
  private coldGhosts = 0;
  readonly ropes: Ropes;
  readonly whips = [new Whip(), new Whip()] as const;
  /** Arma que se ve en las manos: durante un golpe, la de ese golpe. */
  weapon: WeaponId = 'badajo';
  /** Extremo derecho e izquierdo en el mundo. */
  readonly hands = [new Vector3(), new Vector3()] as const;
  /** Brillo de las esquirlas: sube con la Resonancia y arde en el Repique. */
  heat = 0;
  private swapFlash = 0;
  /** Cuánto de cada cuerda está soltado, para la estela. */
  readonly reach: [number, number] = [0, 0];
  readonly hammerHead = new Vector3();
  readonly hammerNeck = new Vector3();
  readonly nape = new Vector3();
  /** Centro de los hombros en el mundo: eje de los arcos del martillo. */
  readonly shoulders = new Vector3();
  readonly root = new Vector3();
  yaw = 0;
  flash = 0;
  private readonly flashColor: Flash = { r: 0, g: 0, b: 0, boost: 0 };

  constructor(scene: Scene) {
    this.solid = new Batches(scene, buildParts(), stylized({ instanced: true, rim: 0.75 }), 6);
    this.ropes = new Ropes(scene);
    const add = new MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: AdditiveBlending, depthWrite: false });
    add.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 iFlash; varying vec3 vG;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = iFlash.rgb;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vG;')
        .replace('#include <opaque_fragment>', 'outgoingLight = vG;\n#include <opaque_fragment>');
    };
    this.ghost = new Batches(scene, buildParts(), add, 40, false);
  }

  onEvent(e: SimEvent): void {
    if (e.type === 'jump' && (e.kind === 'doble' || e.kind === 'pisotón')) this.flipT = 0;
    if (e.type === 'jump' && e.kind !== 'doble') this.landT = 1;
    if (e.type === 'land' && e.speed > 6) this.landT = 0;
    if (e.type === 'perfect') this.coldGhosts = 0.35;
    if (e.type === 'playerHit') this.flash = 1;
    if (e.type === 'swap') this.swapFlash = 1;
  }

  update(p: Player, alpha: number, dt: number, enemies: readonly Enemy[], drawn: ReadonlyMap<number, Vector3>): void {
    this.root.set(lerp(p.prevPos.x, p.pos.x, alpha), lerp(p.prevPos.y, p.pos.y, alpha), lerp(p.prevPos.z, p.pos.z, alpha));
    this.yaw = p.prevYaw + wrapAngle(p.yaw - p.prevYaw) * alpha;
    const t = p.freeze > 0 ? p.fsm.t : p.fsm.t - 1 + alpha;
    this.flipT = Math.min(1, this.flipT + dt / 0.36);
    this.landT = Math.min(1, this.landT + dt / 0.24);
    this.flash = damp(this.flash, 0, 9, dt);
    this.swapFlash = damp(this.swapFlash, 0, 7, dt);
    this.weapon = p.attack?.weapon ?? p.weapon;

    const key = p.state === 'ataque' ? `a${p.attackSerial}` : p.state;
    if (key !== this.key) {
      Object.assign(this.from, this.pose);
      this.blend = 0;
      this.blendTime = p.state === 'ataque' ? 0.05 : p.state === 'esquiva' || p.state === 'parada' ? 0.045 : 0.13;
      this.key = key;
    }
    this.target(p, t, dt, this.pose);
    if (this.weapon === 'cuerdas' && p.state !== 'ataque') this.holdWhips(p, this.pose);
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / this.blendTime);
      blendFrom(this.from, this.blend * (2 - this.blend), this.pose);
    }
    this.emitParts(p, dt);
    this.emitRopes(p, dt, enemies, drawn);
    this.updateGhosts(p, dt);
    this.solid.flush();
    this.ghost.flush();
    this.ropes.flush();
  }

  /** En reposo las Cuerdas cuelgan de las dos manos, listas. */
  private holdWhips(p: Player, o: Pose): void {
    if (p.state === 'gancho') return;
    if (p.state === 'parada') {
      // Tensa la cuerda entre las manos.
      Object.assign(o, { two: 0, az: -40, el: 34, reach: 0.44, gx: -0.12, gy: 0, lx: 0.42, ly: 0.14, lz: 0.5 });
      return;
    }
    Object.assign(o, { two: 0, az: -95, el: -58, reach: 0.42, gx: 0.02, gz: 0 });
    if (p.state === 'suelo' && p.speed < 3) Object.assign(o, { lx: 0.3, ly: -0.42, lz: 0.16 });
  }

  private readonly aim = new Vector3();
  private readonly hang = new Vector3();
  private readonly end = new Vector3();
  private emitRopes(p: Player, dt: number, enemies: readonly Enemy[], drawn: ReadonlyMap<number, Vector3>): void {
    const o = this.pose;
    const { ropes, aim, hang, end } = this;
    ropes.boost = this.heat;
    const floor = p.grounded ? this.root.y + 0.04 : -99;
    const hook = p.hook;
    const armed = this.weapon === 'cuerdas';
    if (hook) {
      // Lanzada: la punta sale recta hacia el blanco; en vuelo la cuerda va tensa.
      const at = p.hookPoint();
      if (at) end.set(at.x, at.y, at.z);
      else end.set(this.root.x + Math.sin(this.yaw) * 9, this.root.y + 1.6, this.root.z + Math.cos(this.yaw) * 9);
      const k = hook.mode === 'lanzar' ? clamp(p.fsm.t / 9, 0, 1) : hook.mode === 'fallo' ? clamp(1 - (p.fsm.t - 9) / 9, 0, 1) : 1;
      end.sub(this.hands[0]).multiplyScalar(k).add(this.hands[0]);
      ropes.taut(this.hands[0], end, hook.mode === 'ir' ? 0 : (1 - k) * 0.5 + 0.06);
    }
    // Quien viene arrastrado viene atado: se ve qué lo trae.
    let n = 0;
    for (const e of enemies) {
      const at = e.state === 'arrastrado' ? drawn.get(e.id) : undefined;
      if (at && n++ < 8) ropes.taut(this.hands[n % 2]!, end.set(at.x, at.y + e.height * 0.5, at.z), 0);
    }
    // Al contacto la cuerda se estira: la punta tiene que estar donde está el golpe.
    const ph = p.attack ? attackPhase(p.attack, p.fsm.t) : 0;
    const straight = p.attack?.hits[0]!.shape.kind === 'box';
    // En los barridos, tras el contacto vuelve a curvarse.
    const snap = straight ? 1 : 1 - 0.45 * clamp((ph - 1.1) / 0.3, 0, 1);
    const lag = 1 - snap * clamp((ph - 0.7) / 0.2, 0, 1) * clamp((2 - ph) / 0.4, 0, 1);
    const reach = p.attack ? reachOf(p.attack) - 0.35 : 1.3;
    this.whips.forEach((w, i) => {
      const az = (i === 0 ? o.az : o.laz) * RAD;
      const el = (i === 0 ? o.el : o.lel) * RAD;
      const ext = armed && p.state === 'ataque' ? (i === 0 ? o.ext : o.lext) : 0;
      aim.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).transformDirection(this.mRoot);
      hang.set(-p.vel.x * 0.11, -1 - Math.max(-6, Math.min(0, p.vel.y)) * -0.12, -p.vel.z * 0.11);
      this.reach[i] = clamp((ext - 0.4) * 1.8, 0, 1);
      const pull = clamp(ext * 2.2, 0, 1);
      aim.multiplyScalar(pull).addScaledVector(hang.normalize(), 1 - pull);
      if (aim.lengthSq() < 1e-4) aim.set(0, -1, 0);
      w.update(this.hands[i]!, aim.normalize(), lerp(1.15, reach, clamp(ext, 0, 1)), floor, p.freeze > 0 ? 0 : dt, lag);
      if (!armed || (hook && i === 0) || n > 0) return;
      if (p.state === 'parada') {
        if (i === 0) ropes.taut(this.hands[0], this.hands[1], 0.02);
        return;
      }
      ropes.push(w.points, ROPE_POINTS, true);
    });
  }

  private target(p: Player, t: number, dt: number, o: Pose): void {
    switch (p.state) {
      case 'ataque': {
        const def = p.attack!;
        sampleClip(CLIPS[def.id]!, attackPhase(def, Math.max(0, t)), o);
        if (p.charge > 0 && p.fsm.t <= ticks(def.charge!.at)) {
          const k = p.charge * 2.5;
          o.az += Math.sin(performance.now() * 0.09) * k;
          o.cr += Math.sin(performance.now() * 0.07) * k * 0.5;
          o.hy -= p.charge * 0.1;
        }
        return;
      }
      case 'esquiva': {
        const back = Math.abs(wrapAngle(p.dodgeYaw - p.yaw)) > 1.6 ? -1 : 1;
        Object.assign(o, STANCE);
        o.hy = -0.36;
        o.hp = 34 * back;
        o.cp = 22 * back;
        o.kp = -30 * back;
        o.az = -165;
        o.el = back > 0 ? 4 : -20;
        o.gz = -0.24;
        o.rz = -0.62 * back;
        o.ry = 0.12;
        o.fz = 0.5 * back;
        o.lx = 0.42;
        o.lz = -0.3 * back;
        o.ly = -0.16;
        o.hr = -10;
        return;
      }
      case 'parada': {
        const k = clamp(t / 3, 0, 1);
        const out = clamp((t - 9) / 13, 0, 1);
        Object.assign(o, STANCE);
        o.two = 1;
        o.az = 96;
        o.el = 24 - out * 40;
        o.reach = 0.34 + 0.12 * k;
        o.gx = -0.16;
        o.gy = 0.02 - out * 0.2;
        o.hy = -0.16;
        o.hp = 6;
        o.cw = 10;
        o.hw = -20;
        o.rz = -0.4;
        o.fz = 0.34;
        return;
      }
      case 'herida': {
        Object.assign(o, STANCE);
        const k = 1 - clamp(t / 20, 0, 1) * 0.6;
        o.hp = -26 * k;
        o.cp = -24 * k;
        o.kp = 30 * k;
        o.hy = -0.16;
        o.hz = -0.1;
        o.lx = 0.5;
        o.ly = 0;
        o.lz = 0.2;
        o.fz = 0.5;
        return;
      }
      case 'muerta': {
        Object.assign(o, STANCE);
        const k = clamp(t / 34, 0, 1);
        const e = k * k * (3 - 2 * k);
        o.hy = -0.52 * e;
        o.hp = 20 * e;
        o.cp = 44 * e;
        o.kp = 34 * e;
        o.rz = -0.56 * e;
        o.fz = 0.3;
        o.el = -30 - 16 * e;
        o.az = -120;
        o.ly = -0.5;
        return;
      }
      case 'pared':
        this.runCycle(p, dt, o, 1);
        o.hr = -26 * p.wallSide;
        o.hp = 10;
        o.lx = 0.44;
        o.ly = -0.1;
        return;
      case 'aire': {
        Object.assign(o, STANCE);
        const up = clamp(p.vel.y / 10, -1, 1);
        o.hy = 0;
        o.hp = 10 + up * 8;
        o.cp = 4 - up * 6;
        o.kp = up * 10;
        o.ry = 0.34 + up * 0.14;
        o.rz = -0.3 - up * 0.1;
        o.fy = 0.2 + up * 0.26;
        o.fz = 0.24;
        o.el = -14 - up * 24;
        o.gy = -0.34 + (up < 0 ? 0.16 : 0);
        o.lx = 0.44;
        o.ly = -0.18 - up * 0.2;
        o.lz = 0;
        if (this.flipT < 1) o.flip = 360 * (1 - (1 - this.flipT) ** 2);
        return;
      }
      case 'gancho': {
        Object.assign(o, STANCE);
        const fly = p.hook?.mode === 'ir';
        const k = clamp(t / 5, 0, 1);
        const at = p.hookPoint();
        const rise = at ? Math.atan2(at.y - this.root.y - 1.4, Math.hypot(at.x - this.root.x, at.z - this.root.z)) / RAD : 4;
        o.two = 0;
        o.az = 0;
        o.el = fly ? rise : lerp(120, rise, k * k);
        o.reach = 0.62;
        o.gx = 0;
        o.gy = 0;
        o.gz = 0;
        o.cw = fly ? 26 : lerp(-40, 24, k);
        o.hw = 12;
        o.hp = fly ? 46 : 14;
        o.cp = fly ? 14 : 8;
        o.kp = fly ? -44 : -14;
        o.lx = 0.46;
        o.ly = -0.3;
        o.lz = fly ? -0.4 : -0.1;
        o.rz = fly ? -0.62 : -0.3;
        o.ry = fly ? 0.3 : 0;
        o.fz = fly ? -0.2 : 0.4;
        o.fy = fly ? 0.44 : 0;
        return;
      }
      case 'suelo':
        this.runCycle(p, dt, o, 0);
    }
  }

  private runCycle(p: Player, dt: number, o: Pose, wall: number): void {
    const speed = wall ? 11 : p.speed;
    const k = clamp(speed / 8.5, 0, 1.3);
    const run = clamp(k, 0, 1);
    this.stride += speed * dt * 1.42;
    this.lean = damp(this.lean, run * (p.sprint ? 26 : 16), 12, dt);
    const s = Math.sin(this.stride);
    const c = Math.cos(this.stride);
    const breathe = Math.sin(performance.now() * 0.0022);
    Object.assign(o, STANCE);
    const land = Math.sin(this.landT * Math.PI) * (this.landT < 1 ? 1 : 0);
    o.hy = lerp(STANCE.hy + breathe * 0.008, -0.06 + Math.abs(s) * 0.07, run) - land * 0.22;
    o.hp = 6 + this.lean;
    o.cp = lerp(6 + breathe, 8, run) + land * 14;
    o.hw = lerp(-14, s * 12, run);
    o.cw = lerp(-10, -s * 20, run);
    o.kw = lerp(22, s * 8, run);
    o.kp = -8 - this.lean * 0.7;
    const st = 0.42 * k;
    o.rx = lerp(STANCE.rx, -0.1, run);
    o.fx = lerp(STANCE.fx, 0.1, run);
    o.rz = lerp(STANCE.rz, s * st, run);
    o.fz = lerp(STANCE.fz, -s * st, run);
    o.ry = Math.max(0, c) * 0.34 * run;
    o.fy = Math.max(0, -c) * 0.34 * run;
    o.az = -156 + s * 5 * run;
    o.el = lerp(-27, -16, run) + Math.abs(c) * 3 * run;
    o.lz = lerp(0.2, s * 0.34, run);
    o.ly = lerp(-0.42, -0.36 + Math.abs(s) * 0.12, run);
    o.lx = 0.26;
  }

  // Vectores de trabajo: nada de basura por frame.
  private readonly v = Array.from({ length: 14 }, () => new Vector3());
  private readonly mRoot = new Matrix4();
  private readonly mHip = new Matrix4();
  private readonly mChest = new Matrix4();
  private readonly mTmp = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();

  private put(part: PartKey, m: Matrix4): void {
    let slot = this.frame[this.frameN];
    if (!slot) this.frame.push((slot = { part, m: new Matrix4() }));
    slot.part = part;
    slot.m.copy(m);
    this.frameN++;
    this.solid.push(part, m, this.flashColor);
  }
  private frameN = 0;

  private rot(rx: number, ry: number, rz: number): Quaternion {
    return this.q.setFromEuler(this.e.set(rx * RAD, ry * RAD, rz * RAD, 'YXZ'));
  }

  private emitParts(p: Player, dt: number): void {
    const o = this.pose;
    const [hip, chestC, shR, shL, handR, handL, elbow, dir, pole, foot, knee, hipJ, tmp, one] = this.v as [
      Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3,
    ];
    one.set(1, 1, 1);
    this.frameN = 0;
    const chargeGlow = p.charge * 1.6 + (p.counter > 0 ? 1.4 : 0) + this.heat + this.swapFlash * 2;
    const cold = p.state === 'parada' && p.fsm.t < 9 ? 0.55 : 0;
    const sw = this.swapFlash * this.swapFlash;
    this.flashColor.r = this.flash * 0.9 + p.charge * 0.12 + cold * 0.5 + sw * 0.3;
    this.flashColor.g = this.flash * 0.18 + p.charge * 0.03 + cold * 0.8 + sw * 0.12;
    this.flashColor.b = this.flash * 0.16 + cold + sw * 0.09;
    this.flashColor.boost = chargeGlow;

    // Raíz: rumbo + giro de ataque; las volteretas pivotan en la cadera.
    this.mRoot.compose(this.root, this.rot(0, this.yaw / RAD + o.spin, 0), one);
    if (Math.abs(o.flip) > 0.01) {
      this.mTmp.makeTranslation(0, HIP_Y, 0);
      this.mRoot.multiply(this.mTmp).multiply(this.mTmp.makeRotationX(o.flip * RAD)).multiply(this.mTmp.makeTranslation(0, -HIP_Y, 0));
    }

    // Todo lo que sigue se calcula en espacio raíz y se transforma al empujar.
    hip.set(o.hx, HIP_Y + o.hy, o.hz);
    this.mHip.compose(hip, this.rot(o.hp, o.hw, o.hr), one);
    this.mChest.compose(tmp.set(0, 0.1, 0), this.rot(o.cp, o.cw, o.cr), one).premultiply(this.mHip);
    this.emit('pelvis', this.mHip);
    this.emit('chest', this.mChest);
    this.mTmp.compose(tmp.set(0, 0.62, 0.01), this.rot(o.kp - (o.hp + o.cp) * 0.55, o.kw, 0), one).premultiply(this.mChest);
    this.emit('head', this.mTmp);

    shR.set(-0.215, SHOULDER_Y, 0).applyMatrix4(this.mChest);
    shL.set(0.2, SHOULDER_Y, 0).applyMatrix4(this.mChest);
    chestC.addVectors(shR, shL).multiplyScalar(0.5);

    // Martillo: dirección por az/el; la mano se coloca entre esa dirección y el frente del cuerpo.
    const az = o.az * RAD;
    const el = o.el * RAD;
    dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    handR.copy(dir).multiplyScalar(0.62);
    handR.z += 0.62;
    handR.normalize().multiplyScalar(o.reach).add(chestC);
    handR.x += o.gx;
    handR.y += o.gy;
    handR.z += o.gz;

    pole.set(-0.7, -0.75, -0.5);
    solveTwoBone(shR, handR, UPPER, FORE, pole, elbow);
    this.emitBone('uarmR', shR, elbow, pole);
    this.emitBone('farmR', elbow, handR, pole);

    // La cabeza del martillo no atraviesa el suelo cuando va arrastrada.
    const whips = this.weapon === 'cuerdas';
    if (!whips && p.grounded && Math.abs(o.flip) < 1) {
      const headY = handR.y + dir.y * HAMMER_REACH;
      if (headY < 0.2) {
        dir.y = clamp((0.2 - handR.y) / HAMMER_REACH, -1, 1);
        const flat = Math.hypot(dir.x, dir.z) || 1;
        const k = Math.sqrt(1 - dir.y * dir.y) / flat;
        dir.x *= k;
        dir.z *= k;
      }
    }

    tmp.copy(chestC).setY(chestC.y);
    handL.set(o.lx, o.ly, o.lz).add(tmp);
    if (whips && p.state === 'ataque') {
      const la = o.laz * RAD;
      const le = o.lel * RAD;
      handL.set(Math.sin(la) * Math.cos(le), Math.sin(le), Math.cos(la) * Math.cos(le)).multiplyScalar(0.62);
      handL.z += 0.62;
      handL.normalize().multiplyScalar(o.reach).add(chestC);
      handL.y += o.gy;
      handL.z += o.gz;
    }
    if (o.two > 0) handL.lerp(tmp.copy(handR).addScaledVector(dir, -0.3), o.two);
    pole.set(0.8, -0.7, -0.4);
    solveTwoBone(shL, handL, UPPER, FORE, pole, elbow);
    this.emitBone('uarmL', shL, elbow, pole);
    this.emitBone('farmL', elbow, handL, pole);

    // El martillo se modela a lo largo de +Y desde el agarre: hueso invertido.
    this.hands[0].copy(handR).applyMatrix4(this.mRoot);
    this.hands[1].copy(handL).applyMatrix4(this.mRoot);
    if (whips) {
      // El Badajo, cruzado a la espalda.
      this.mTmp.compose(tmp.set(-0.3, 0.62, -0.2), this.rot(0, 0, -148), this.v[13]!).premultiply(this.mChest);
      this.emit('hammer', this.mTmp);
      for (const [hand, az, el] of [[handR, o.az, o.el], [handL, o.laz, o.lel]] as const) {
        dir.set(Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), Math.cos(az * RAD) * Math.cos(el * RAD));
        tmp.copy(hand).addScaledVector(dir, -1);
        boneMatrix(hand, tmp, pole.set(0, 0.3, 1), this.mTmp);
        this.emit('grip', this.mTmp);
      }
    } else {
      tmp.copy(handR).addScaledVector(dir, -1);
      boneMatrix(handR, tmp, pole.set(0, 0.3, 1), this.mTmp);
      this.emit('hammer', this.mTmp);
      for (const side of [-1, 1] as const) {
        this.mTmp.compose(tmp.set(side * 0.2, 0.02, 0.02), this.rot(0, 90 * side, 0), this.v[13]!).premultiply(this.mHip);
        this.emit('coil', this.mTmp);
      }
    }
    this.hammerHead.copy(handR).addScaledVector(dir, HAMMER_REACH + 0.2).applyMatrix4(this.mRoot);
    this.hammerNeck.copy(handR).addScaledVector(dir, HAMMER_REACH * 0.55).applyMatrix4(this.mRoot);

    this.shoulders.copy(chestC).applyMatrix4(this.mRoot);

    for (const side of [-1, 1] as const) {
      hipJ.set(side * 0.095, -0.02, 0).applyMatrix4(this.mHip);
      if (side < 0) foot.set(o.rx, 0.06 + o.ry, o.rz);
      else foot.set(o.fx, 0.06 + o.fy, o.fz);
      pole.set(side * 0.18, 0.1, 1);
      solveTwoBone(hipJ, foot, THIGH, SHIN, pole, knee);
      this.emitBone('thigh', hipJ, knee, pole);
      this.emitBone('shin', knee, foot, pole);
    }

    this.nape.set(0, 0.56, -0.12).applyMatrix4(this.mChest).applyMatrix4(this.mRoot);
    this.emitCoat(p, dt);
  }

  /** Faldones: péndulos amortiguados que responden a la velocidad y a los giros. */
  private emitCoat(p: Player, dt: number): void {
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    const lx = p.vel.x * c - p.vel.z * s;
    const lz = p.vel.x * s + p.vel.z * c;
    const whirl = p.state === 'ataque' && this.pose.spin !== 0 ? 0.55 : 0;
    const tmp = this.v[12]!;
    PANELS.forEach((phi, i) => {
      const b = this.swing[i]!;
      const ox = Math.sin(phi);
      const oz = Math.cos(phi);
      const wind = -(ox * lx + oz * lz) * 0.075;
      const goal = clamp(0.14 + wind + whirl - Math.min(0, p.vel.y) * 0.035 - (this.pose.hp * oz * RAD) * 0.6, -0.1, 1.5);
      const h = Math.min(dt, 0.033);
      b.v += ((goal - b.a) * 130 - b.v * 13) * h;
      b.a += b.v * h;
      this.mTmp.compose(tmp.set(ox * 0.15, 0.05, oz * 0.12), this.q.setFromEuler(this.e.set(-b.a, phi, 0, 'YXZ')), this.v[13]!);
      this.mTmp.premultiply(this.mHip);
      this.emit('panel', this.mTmp);
    });
  }

  private readonly mOut = new Matrix4();
  private emit(part: PartKey, local: Matrix4): void {
    this.put(part, this.mOut.multiplyMatrices(this.mRoot, local));
  }
  private emitBone(part: PartKey, a: Vector3, b: Vector3, front: Vector3): void {
    this.emit(part, boneMatrix(a, b, front, this.mTmp));
  }

  private updateGhosts(p: Player, dt: number): void {
    this.coldGhosts = Math.max(0, this.coldGhosts - dt);
    this.ghostClock -= dt;
    const on = p.state === 'esquiva' || (p.state === 'ataque' && (p.attack?.id === 'plunge' || p.attack?.id === 'lh')) || p.hook?.mode === 'ir' || this.coldGhosts > 0;
    if (on && this.ghostClock <= 0) {
      this.ghostClock = 0.042;
      if (this.ghosts.length > 6) this.ghosts.shift();
      this.ghosts.push({
        parts: this.frame.slice(0, this.frameN).map((f) => ({ part: f.part, m: f.m.clone() })),
        life: 1,
        cold: this.coldGhosts > 0,
      });
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i]!;
      g.life -= dt / 0.26;
      if (g.life <= 0) {
        this.ghosts.splice(i, 1);
        continue;
      }
      const k = g.life * g.life * 0.3;
      const f: Flash = g.cold ? { r: 0.35 * k, g: 0.75 * k, b: k * 1.2, boost: 0 } : { r: k, g: 0.36 * k, b: 0.34 * k, boost: 0 };
      for (const q of g.parts) this.ghost.push(q.part, q.m, f);
    }
  }
}
