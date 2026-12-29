import { Matrix4, Vector3, type Color, type Object3D } from 'three';
import { clamp, lerp, wrapAngle } from '../../core/math';
import type { Player } from '../../sim/player/player';
import { boneMatrix } from '../anim/ik';
import { CLIPS as HAMMER_CLIPS, type Pose } from '../anim/pose';
import { BodyRig, Carried, type ArmFrame, type Rest } from '../bodyRig';
import type { Effects } from '../fx/effects';
import type { Skin } from '../clay';
import { Geo, WROUGHT, cached } from '../geo';
import { PAL } from '../palette';
import { WHIP_CLIPS } from '../whips/clips';
import { WhipRig, type WhipFrame } from '../whips/whipRig';
import { FACE, LOOSE, SKELETON, SOLE, TEMPER, buildSkin, panel } from './tanedoraBody';

const RAD = Math.PI / 180;
/** El Badajo: asta de madera que engorda donde se agarra y, por cabeza, la lágrima de una campana. */
function badajo(): Geo {
  const g = new Geo({ ...WROUGHT, seed: 5 });
  g.shell([[0.012, 1.1], [0.025, 1.06], [0.022, 0.7], [0.026, 0.42], [0.031, 0.2], [0.026, 0.03], [0.031, -0.14], [0.029, -0.34], [0.034, -0.5], [0.02, -0.52]], 10, PAL.wood, { dent: 0.05 }, { vary: 0.08 });
  // Cuero en los dos agarres, vuelta a vuelta.
  for (const y0 of [-0.42, -0.06]) for (let i = 0; i < 9; i++) g.torus(0.03, 0.0065, 8, i % 4 ? PAL.waxDark : PAL.straw, { at: [0, y0 + i * 0.024, 0], rot: [Math.PI / 2 + (i % 2 ? 0.1 : -0.06), 0, 0], vary: 0.14 });
  for (const y of [-0.14, 0.2, 0.52]) g.shell([[0.028, 0.03], [0.044, 0.018], [0.047, 0], [0.044, -0.018], [0.028, -0.03]], 10, PAL.bronze, { dent: 0.04 }, { at: [0, y, 0], vary: 0.12 });
  g.shell([[0.03, 0.04], [0.052, 0.01], [0.042, -0.04], [0.016, -0.09], [0, -0.12]], 9, PAL.bronze, { dent: 0.05 }, { at: [0, -0.5, 0], vary: 0.14 });
  // Cabeza abollada, con dos cordones en relieve como los de una campana y remaches entre ellos.
  g.shell([[0, 1.64], [0.1, 1.6], [0.13, 1.52], [0.2, 1.47], [0.25, 1.42], [0.27, 1.29], [0.21, 1.15], [0.1, 1.03], [0.05, 0.94], [0.026, 0.9]], 18, PAL.bronze, { dent: 0.045 }, { vary: 0.14 });
  for (const [y, r, t] of [[1.29, 0.262, 0.026], [1.35, 0.262, 0.011], [1.225, 0.243, 0.011], [1.5, 0.155, 0.014], [1.04, 0.108, 0.013]] as const) g.torus(r, t, 14, t > 0.02 ? PAL.patina : PAL.bronzeDark, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], vary: 0.16 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.ico(0.015, 1, PAL.gold, { at: [Math.sin(a) * 0.287, 1.29, Math.cos(a) * 0.287], vary: 0.2 });
    if (i % 2) g.box(0.012, 0.1, 0.016, PAL.bronzeDark, { at: [Math.sin(a) * 0.236, 1.43, Math.cos(a) * 0.236], rot: [-0.45, a, 0], vary: 0.2 });
  }
  // Grietas encendidas: quebradas, no rectas.
  for (const [x, y, z, ry, rz, l] of [[0, 1.32, 0.255, 0, 0.45, 0.27], [0.215, 1.36, -0.15, 2.18, -0.3, 0.2], [-0.215, 1.28, -0.15, -2.18, 0.5, 0.24]] as const) {
    for (const [k, turn] of [[-0.32, 0.35], [0, -0.3], [0.32, 0.28]] as const) {
      const [u, v] = [-Math.sin(rz) * l * k, Math.cos(rz) * l * k];
      g.box(0.026 - Math.abs(k) * 0.03, l * 0.42, 0.026, PAL.coral, { at: [x + Math.cos(ry) * u, y + v, z - Math.sin(ry) * u], rot: [0, ry, rz + turn], glow: 3 });
    }
  }
  return g;
}

const buildParts = () => ({ panel: panel().build(true), hammer: badajo().build(true) });
let skin: Skin | null = null;

/** La Tañedora: el Badajo a la espalda o en las manos y una Cuerda en cada cadera. */
export class TanedoraRig extends BodyRig {
  readonly whip: WhipRig;
  protected readonly shaft = 1.3;
  private readonly hammer = new Carried();
  private readonly whipFrame = { hip: new Matrix4(), coat: [0, 0] as [number, number] } as unknown as WhipFrame & { coat: [number, number] };
  private readonly m = new Matrix4();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly wrist = new Vector3();
  private readonly one = new Vector3(1, 1, 1);

  constructor(scene: Object3D) {
    super(
      scene,
      {
        skeleton: SKELETON, parts: () => cached('tanedora', buildParts), skin: () => (skin ??= buildSkin()), clips: { ...HAMMER_CLIPS, ...WHIP_CLIPS },
        panels: [-2.5, -1.35, 1.35, 2.5, 3.14159].map((phi) => ({ phi })),
        sole: SOLE, loose: LOOSE, temper: TEMPER, face: FACE,
        // Paso vivo y ligero: la misma cadencia de siempre, ahora con los pies en su sitio.
        gait: { cycle: [0.94, 0.54], full: 8.5, reach: 0.92, bob: 0.045, hush: true },
        ghost: [1, 0.36, 0.34], ghostly: ['plunge', 'lh'],
      },
      ['badajo', 'cuerdas'],
    );
    this.whip = new WhipRig(scene);
  }

  override present(rest: Rest, drawTime: number): void {
    super.present(rest, drawTime);
    this.whip.show = drawTime;
  }
  override connect(fx: Effects, cue: (cue: string) => void): void {
    this.whip.onSlam = (at, yaw) => fx.lashGround(at, yaw, this.root.y);
    this.whip.onStow = () => cue('recoger');
  }
  override tint(edge: Color, k: number): void {
    for (const w of this.whip.trails) w.edge.copy(edge).multiplyScalar(k);
  }

  get edged(): boolean {
    return this.weapon === 'badajo';
  }
  protected get free(): boolean {
    return this.weapon === 'cuerdas';
  }
  /** El tirón del gancho es una postura propia aunque la simulación ya esté en «suelo». */
  protected override stance(p: Player): string {
    return this.whip.hauling > 0.05 ? `${p.state}!` : '';
  }
  protected override adorn(p: Player, t: number, _dt: number, o: Pose): void {
    if (this.weapon === 'cuerdas') this.bareHands(p, t, o);
  }

  /**
   * Cuerpo cuando lleva las Cuerdas y no está atacando: manos libres, siempre cerca de los rollos.
   * El ataque sale de aquí, así que sacarlas no cuesta ni un tick.
   */
  private bareHands(p: Player, t: number, o: Pose): void {
    const both = (x: number, y: number, z: number): void => {
      o.rhx = -x;
      o.lhx = x;
      o.rhy = o.lhy = y;
      o.rhz = o.lhz = z;
    };
    o.two = 0;
    switch (p.state) {
      case 'suelo': {
        const run = clamp(p.speed / 8.5, 0, 1);
        const s = Math.sin(this.stride);
        both(lerp(0.2, 0.19, run), lerp(-0.41, -0.33, run), lerp(0.09, 0.04, run));
        // El brazo va contra la pierna de su lado; el que sube se dobla más.
        o.rhz -= s * 0.33 * run;
        o.lhz += s * 0.33 * run;
        o.rhy += Math.max(0, -s) * 0.13 * run;
        o.lhy += Math.max(0, s) * 0.13 * run;
        o.hy -= 0.05 * (1 - run);
        if (this.whip.hauling > 0.05) this.haul(p, o);
        return;
      }
      case 'aire': {
        const up = clamp(p.vel.y / 10, -1, 1);
        both(0.4, 0.02 - up * 0.26, -0.04 - up * 0.1);
        o.rhy += 0.1;
        if (this.whip.hauling > 0.05) this.haul(p, o);
        return;
      }
      case 'esquiva': {
        const back = Math.abs(wrapAngle(p.dodgeYaw - p.yaw)) > 1.6 ? -1 : 1;
        both(0.26, -0.24, -0.36 * back);
        o.rhy += 0.12;
        return;
      }
      case 'parada': {
        // Un cabo tenso en diagonal delante del cuerpo.
        const k = clamp(t / 3, 0, 1);
        const out = clamp((t - 9) / 13, 0, 1);
        Object.assign(o, { rhx: -0.12, rhy: lerp(0.05, 0.3, k) - out * 0.3, rhz: 0.46, lhx: 0.16, lhy: -0.26, lhz: 0.44 - out * 0.14, cw: -8, hw: -12 });
        return;
      }
      case 'gancho': {
        const fly = p.hook?.mode === 'ir';
        const k = clamp(t / 5, 0, 1);
        const e = k * k * (3 - 2 * k);
        if (fly) {
          // Tendida detrás de la cuerda, colgada de las dos manos.
          Object.assign(o, { rhx: 0.1, rhy: 0.3, rhz: 0.52, lhx: -0.18, lhy: 0.16, lhz: 0.44, cw: 14, hw: 6 });
          return;
        }
        Object.assign(o, {
          rhx: lerp(-0.2, 0.06, e), rhy: lerp(0.4, 0.14, e), rhz: lerp(-0.34, 0.6, e),
          lhx: lerp(0, 0.3, e), lhy: -0.1, lhz: lerp(0.5, -0.1, e),
          cw: lerp(-44, 24, e), hw: lerp(-28, 20, e), kw: lerp(44, -20, e), hz: lerp(-0.12, 0.14, e), hy: lerp(-0.1, -0.24, e),
          rx: -0.26, rz: -0.44, fx: 0.22, fz: lerp(0.2, 0.52, e), fy: p.grounded ? Math.sin(k * Math.PI) * 0.14 : 0.4, ry: p.grounded ? 0 : 0.3,
        });
        return;
      }
      case 'herida':
        both(0.42, 0.12, 0.28);
        return;
      case 'muerta':
        both(0.12, -0.52, 0.18);
        return;
      case 'pared':
        both(0.42, 0.02, -0.1);
        return;
      case 'ataque':
        return;
    }
  }

  /** El tirón: cadera atrás, dos manos al costado y los pies clavados. */
  private haul(p: Player, o: Pose): void {
    const g = p.grounded;
    Object.assign(o, {
      rhx: -0.28, rhy: -0.2, rhz: 0, lhx: -0.3, lhy: -0.08, lhz: 0.28,
      cw: -38, hw: -32, kw: 56, cp: -18, hp: -12, kp: 8, hz: -0.26, hy: g ? -0.36 : 0,
      rx: -0.3, rz: g ? -0.5 : 0.2, fx: 0.22, fz: 0.5, ry: g ? 0 : 0.3, fy: g ? 0 : 0.5,
    });
  }

  protected override beforeArms({ p, t, dt, enemies, drawn }: ArmFrame): void {
    const o = this.pose;
    const wf = this.whipFrame;
    Object.assign(wf, { p, t, dt: p.freeze > 0 && p.state !== 'ataque' ? 0 : dt, root: this.root, yaw: this.yaw, weapon: this.weapon, heat: this.heat, enemies, drawn });
    wf.hip.multiplyMatrices(this.mRoot, this.mHip);
    wf.hipYaw = this.yaw + (o.spin + o.hw * 0.6) * RAD;
    wf.coat[0] = this.swing[1]!.a;
    wf.coat[1] = this.swing[2]!.a;
    this.whip.hang(wf);
  }

  /** Al sacar o guardar una cuerda, la mano pasa por su enganche. */
  protected override guide(hand: Vector3, side: 0 | 1): void {
    if (this.weapon !== 'cuerdas') return;
    const k = this.whip.reachBack(side);
    if (k > 0.001) hand.lerp(this.a.copy(this.whip.sides[side].exit).applyMatrix4(this.inv), k);
  }

  protected override onDraw(): void {
    this.hammer.lift();
  }

  /** Las manos giran para que lo que agarran pase entre los dedos y la palma. */
  private fists(dir: Vector3): void {
    for (const side of [0, 1] as const) {
      const arm = this.forearms[side];
      const held = this.free ? 0 : side ? clamp(this.pose.two, 0, 1) : 1;
      const front = this.a.setFromMatrixColumn(arm, 2).lerp(dir, held);
      boneMatrix(this.b.setFromMatrixPosition(arm), this.wrist.set(0, -SKELETON.fore, 0).applyMatrix4(arm), front, this.m);
      this.emit(side ? 'palmL' : 'palmR', this.m);
      this.emit(side ? 'fistL' : 'fistR', this.clench(this.m, SKELETON.fore, side ? 1 : -1));
    }
  }

  protected emitWeapons({ hand, dir }: ArmFrame): void {
    this.fists(dir);
    // El martillo se modela a lo largo de +Y desde el agarre: hueso invertido.
    if (this.free) this.m.compose(this.a.set(-0.13, 0.56, -0.27), this.rot(10, 0, -170), this.one).premultiply(this.mChest);
    else boneMatrix(hand, this.a.copy(hand).addScaledVector(dir, -1), this.b.set(0, 0.3, 1), this.m);
    this.hammer.settle(this.m, this.armBlend, this.mix);
    this.emit('hammer', this.m);
    this.whip.update(this.whipFrame, this.hands);
  }

  closeUp(out: Vector3): number {
    if (this.edged) {
      out.copy(this.tip).lerp(this.hands[0], 0.32);
      return 2.7;
    }
    const [r, l] = this.whip.sides;
    out.copy(this.hands[0]).add(this.hands[1]).add(r.hook).add(l.hook).multiplyScalar(0.25);
    out.y -= 0.1;
    return 3.1;
  }
}
