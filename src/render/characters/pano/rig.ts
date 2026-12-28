import { Matrix4, Vector3, type Object3D } from 'three';
import { PANO_BUILD } from '../../../sim/characters';
import type { WeaponId } from '../../../sim/combat/types';
import { boneMatrix } from '../../anim/ik';
import { BodyRig, type ArmFrame } from '../../bodyRig';
import type { Skin } from '../../clay';
import { cached } from '../../geo';
import { HEM, LOOSE, SKELETON, SOLE, WAIST, backAt, buildSkin } from './body';
import { PALA, bladeAt, buildParts } from './parts';

let skin: Skin | null = null;
/** Cuánto se cruza la Pala en la espalda: la hoja asoma tras el hombro derecho. */
const TILT = 0.42;

/** Sitio de la Pala en el pecho: tan pegada a la espalda como deja la toga, sin hundirse en ella. */
export function sling(): Matrix4 {
  const [s, c] = [Math.sin(TILT), Math.cos(TILT)];
  const mid = (PALA.top + PALA.blade) / 2;
  const at = (u: number, w: number): readonly [number, number] => [-0.12 - s * (u - mid) + c * w, 0.45 + c * (u - mid) + s * w];
  let best = { z: -9, k: 0, snug: -9 };
  for (let k = -0.25; k <= 0.25; k += 0.01) {
    let z = 9;
    for (let u = PALA.end; u <= PALA.top; u += 0.03) {
      const v = (u - PALA.blade) / (PALA.top - PALA.blade);
      const wide = v > 0 ? bladeAt(v) : PALA.r;
      for (const w of [-wide, 0, wide]) {
        const [x, y] = at(u, w);
        if (Math.abs(x) < 0.3) z = Math.min(z, backAt(x, y) - 0.012 - k * (u - mid));
      }
    }
    // La que deja más pegado el conjunto, no solo la hoja.
    const snug = z - k * (mid - (PALA.top + PALA.end) / 2);
    if (snug > best.snug) best = { z, k, snug };
  }
  const dir = new Vector3(-s, c, best.k).normalize();
  const front = new Vector3(0, 0, 1).addScaledVector(dir, -dir.z).normalize();
  const [x, y] = at(mid, 0);
  return new Matrix4().makeBasis(new Vector3().crossVectors(dir, front), dir, front).setPosition(new Vector3(x, y, best.z).addScaledVector(dir, -mid));
}

/** Pano, quieto: la Pala a la espalda o en la mano derecha. Moverse y pelear llega en el paso siguiente. */
export class PanoRig extends BodyRig {
  /** La Pala va a la espalda. */
  keep = false;
  protected readonly shaft = PALA.top;
  private readonly m = new Matrix4();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly wrist = new Vector3();
  readonly back = sling();

  constructor(scene: Object3D) {
    super(
      scene,
      {
        skeleton: SKELETON, size: PANO_BUILD.size, parts: () => cached('pano', buildParts), skin: () => (skin ??= buildSkin()), clips: {}, panels: HEM.map(({ phi }, i) => ({ phi: (phi * Math.PI) / 180, part: `bajo${i}` })),
        sole: SOLE, foot: [-0.1, 0.236], loose: LOOSE, gait: { cycle: [1.2, 0.7], full: 7, reach: 0.98, bob: 0.05, lift: 0.14 },
        drape: { spring: 80, damp: 9.5, wind: 0.05, rest: 0.05, hang: 0.8, waist: WAIST, legs: 0.158 }, ghost: [0.1, 0.24, 0.6], ghostly: [],
      },
      ['pala' as WeaponId],
    );
  }

  get edged(): boolean {
    return !this.keep;
  }
  protected get free(): boolean {
    return this.keep;
  }
  protected override get clearance(): number {
    return 0.004;
  }
  protected emitWeapons({ hand, dir }: ArmFrame): void {
    for (const side of [0, 1] as const) {
      const arm = this.forearms[side];
      const grips = side === 0 && !this.keep;
      const front = this.a.setFromMatrixColumn(arm, 2).lerp(dir, grips ? 1 : 0);
      boneMatrix(this.b.setFromMatrixPosition(arm), this.wrist.set(0, -SKELETON.fore, 0).applyMatrix4(arm), front, this.m);
      this.emit(side ? 'palmL' : 'palmR', this.m);
      this.emit(grips ? 'fistR' : side ? 'manoL' : 'manoR', this.m);
    }
    if (this.keep) this.m.multiplyMatrices(this.mChest, this.back);
    else boneMatrix(hand, this.b.copy(hand).addScaledVector(dir, -1), this.wrist.set(-0.25, 0.3, 1), this.m);
    this.emit('pala', this.m);
  }
  closeUp(out: Vector3): number {
    out.copy(this.tip).lerp(this.hands[0], 0.45);
    return 2.4;
  }
}
