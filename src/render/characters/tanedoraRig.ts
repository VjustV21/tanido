import { Matrix4, Vector3, type Color, type Object3D } from 'three';
import { clamp, lerp, wrapAngle } from '../../core/math';
import type { Player } from '../../sim/player/player';
import { boneMatrix } from '../anim/ik';
import { CLIPS as HAMMER_CLIPS, type Pose } from '../anim/pose';
import { BodyRig, Carried, type ArmFrame, type Rest, type Skeleton } from '../bodyRig';
import type { Effects } from '../fx/effects';
import { Geo, PLAIN, WROUGHT, cached } from '../geo';
import { PAL } from '../palette';
import { WHIP_CLIPS } from '../whips/clips';
import { WhipRig, type WhipFrame } from '../whips/whipRig';

const RAD = Math.PI / 180;
const SKELETON: Skeleton = { hip: 0.94, shoulder: 0.5, shoulderR: 0.215, shoulderL: 0.2, upper: 0.31, fore: 0.33, thigh: 0.47, shin: 0.48 };
const { upper: UPPER, fore: FORE, thigh: THIGH, shin: SHIN } = SKELETON;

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

function buildParts() {
  const g = () => new Geo(PLAIN);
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
    .torus(0.076, 0.014, 7, PAL.bronze, { at: [0, -0.05, 0], rot: [Math.PI / 2, 0, 0] });
  // Con el tobillo en el origen: sigue a la espinilla, salvo cuando descansa plana en el suelo.
  const boot = g().box(0.1, 0.075, 0.24, PAL.abyss, { at: [0, 0.02, 0.055] });
  const panel = g()
    .box(0.2, 0.62, 0.022, PAL.coat, { at: [0, -0.31, 0], vary: 0.05 })
    .box(0.215, 0.045, 0.028, PAL.bronze, { at: [0, -0.6, 0] })
    .box(0.14, 0.03, 0.028, PAL.coatLight, { at: [0, -0.5, 0] });
  const hammer = badajo();
  const parts = { pelvis, chest, head, uarmL, farmL, uarmR, farmR, thigh, shin, boot, panel, hammer };
  return Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.build(true)])) as Record<keyof typeof parts, ReturnType<Geo['build']>>;
}

/** La Tañedora: el Badajo a la espalda o en las manos y una Cuerda en cada cadera. */
export class TanedoraRig extends BodyRig {
  readonly whip: WhipRig;
  protected readonly shaft = 1.3;
  private readonly hammer = new Carried();
  private readonly whipFrame = { hip: new Matrix4(), coat: [0, 0] as [number, number] } as unknown as WhipFrame & { coat: [number, number] };
  private readonly m = new Matrix4();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly one = new Vector3(1, 1, 1);

  constructor(scene: Object3D) {
    super(
      scene,
      {
        skeleton: SKELETON, parts: () => cached('tanedora', buildParts), clips: { ...HAMMER_CLIPS, ...WHIP_CLIPS },
        panels: [-2.5, -1.35, 1.35, 2.5, 3.14159].map((phi) => ({ phi })),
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
    this.whip.onSlam = (at, yaw) => fx.lashGround(at, yaw);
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

  protected emitWeapons({ hand, dir }: ArmFrame): void {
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
