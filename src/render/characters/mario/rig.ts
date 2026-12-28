import { Matrix4, Vector3, type Object3D } from 'three';
import { clamp } from '../../../core/math';
import type { WeaponId } from '../../../sim/combat/types';
import { boneMatrix } from '../../anim/ik';
import { BodyRig, Carried, type ArmFrame } from '../../bodyRig';
import type { Skin } from '../../clay';
import { cached } from '../../geo';
import { LOOSE, SKELETON, SOLE, backAt, buildSkin } from './body';
import { BAR, SPIKE, buildParts } from './parts';

/** Sus armas entran en `WeaponId` con sus ataques: hasta entonces solo existen para el dibujo. */
export const [BARRA, TRIGO] = ['barra', 'trigo'] as unknown as readonly [WeaponId, WeaponId];

let skin: Skin | null = null;
/** Cuánto se cruza la Barra en la espalda. */
const TILT = 0.66;

/** Sitio de la Barra en el pecho: apoyada en la chepa y en los riñones, sin hundirse en ninguna. */
export function sling(): Matrix4 {
  const mid = (BAR.top + BAR.end) / 2;
  const [s, c] = [Math.sin(TILT), Math.cos(TILT)];
  const at = (u: number): readonly [number, number] => [-s * u, 0.26 + c * u];
  // La recta más pegada a la espalda que la libra entera.
  let best = { z: -1, k: 0 };
  for (let k = -0.3; k <= 0.3; k += 0.01) {
    let z = 1;
    for (let u = -0.4; u <= 0.3; u += 0.02) {
      const [x, y] = at(u);
      if (Math.abs(x) < 0.17 && y > -0.17 && y < 0.5) z = Math.min(z, backAt(x, y) - BAR.r - 0.011 - k * u);
    }
    if (z > best.z) best = { z, k };
  }
  const dir = new Vector3(-s, c, best.k).normalize();
  const out = new Vector3(0, 0, -1).addScaledVector(dir, dir.z).normalize();
  return new Matrix4().makeBasis(new Vector3().crossVectors(dir, out), dir, out).setPosition(new Vector3(0, 0.26, best.z).addScaledVector(dir, -mid));
}

/** Mario: encorvado, con la Barra a la espalda y el Trigo en la boca. */
export class MarioRig extends BodyRig {
  protected readonly shaft = BAR.top;
  /** Nada en las manos: la Barra a la espalda y el Trigo entre los dientes. */
  stowed = false;
  private readonly bar = new Carried();
  private readonly spike = new Carried();
  private readonly m = new Matrix4();
  private readonly back = sling();
  private readonly bite = MarioRig.teeth();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly wrist = new Vector3();

  constructor(scene: Object3D) {
    super(
      scene,
      {
        skeleton: SKELETON, parts: () => cached('mario', buildParts), skin: () => (skin ??= buildSkin()), clips: {}, panels: [], sole: SOLE, loose: LOOSE,
        ghost: [0.5, 0.36, 0.1], ghostly: [],
      },
      [BARRA, TRIGO],
    );
  }

  /** El tallo entre los dientes: sale hacia un lado y la espiga se vence. */
  private static teeth(): Matrix4 {
    const dir = new Vector3(0.62, -0.02, 0.78).normalize();
    const down = new Vector3(0, -1, 0).addScaledVector(dir, dir.y).normalize();
    const k = 0.5;
    return new Matrix4().makeBasis(new Vector3().crossVectors(dir, down), dir, down).scale(new Vector3(k, k, k)).setPosition(new Vector3(0.012, 0.0145, 0.104).addScaledVector(dir, 0.03));
  }

  get edged(): boolean {
    return this.weapon === BARRA && !this.stowed;
  }
  protected get free(): boolean {
    return this.weapon !== BARRA || this.stowed;
  }
  protected override get clearance(): number {
    return this.restK > 0 ? BAR.r : 0.2;
  }

  /** Lleva algo en esa mano. */
  private grips(side: 0 | 1): boolean {
    return !this.stowed && (side === 0 || (this.weapon === BARRA && this.pose.two > 0.5));
  }
  /** Las manos giran para que lo que agarran pase entre los dedos y la palma. */
  private fists(dir: Vector3): void {
    for (const side of [0, 1] as const) {
      const arm = this.forearms[side];
      const held = this.free ? 0 : side ? clamp(this.pose.two, 0, 1) : 1;
      const front = this.a.setFromMatrixColumn(arm, 2).lerp(dir, held);
      boneMatrix(this.b.setFromMatrixPosition(arm), this.wrist.set(0, -SKELETON.fore, 0).applyMatrix4(arm), front, this.m);
      this.emit(side ? 'palmL' : 'palmR', this.m);
      if (this.grips(side)) this.emit(side ? 'fistL' : 'fistR', this.m);
      else this.emit(side ? 'manoL' : 'manoR', this.m);
    }
  }
  protected override onDraw(): void {
    this.bar.lift();
    this.spike.lift();
  }
  protected emitWeapons({ hand, dir }: ArmFrame): void {
    this.fists(dir);
    if (this.free) this.m.multiplyMatrices(this.mChest, this.back);
    else {
      // Al apoyarse, la Barra resbala en la mano hasta dar con el suelo.
      const slip = dir.y < -0.5 ? clamp((hand.y - BAR.r * 0.5) / -dir.y - BAR.top, 0, 0.32) * this.restK : 0;
      this.a.copy(hand).addScaledVector(dir, slip);
      boneMatrix(this.a, this.b.copy(this.a).addScaledVector(dir, -1), this.wrist.set(0, 0.3, 1), this.m);
    }
    this.bar.settle(this.m, this.armBlend, this.mix);
    this.emit('barra', this.m);
    if (this.weapon === TRIGO && !this.stowed) {
      // En la mano derecha, hacia arriba y hacia delante.
      const up = this.a.set(0.1, 0.8, 0.6).normalize();
      boneMatrix(hand, this.b.copy(hand).addScaledVector(up, -1), this.wrist.set(0, -0.4, 1), this.m);
    } else this.m.multiplyMatrices(this.mHead, this.bite);
    this.spike.settle(this.m, this.armBlend, this.mix);
    this.emit('trigo', this.m);
  }

  closeUp(out: Vector3): number {
    if (this.edged) {
      out.copy(this.tip).lerp(this.hands[0], 0.45);
      return 2.3;
    }
    out.copy(this.hands[0]);
    out.y += SPIKE * 0.4;
    return 2;
  }
}
