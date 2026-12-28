import { Bone, DetachedBindMode, Matrix4, Skeleton, SkinnedMesh, Vector4, type Material, type Object3D } from 'three';
import type { Sway } from './anim/slack';
import type { Flash } from './batch';
import type { Skin } from './clay';
import { wornMaterial } from './world/material';

const HIDDEN = new Matrix4().makeScale(0, 0, 0);

/** Cuerpo de una sola malla: cada cuadro recibe las mismas matrices que las piezas sueltas y dobla entre ellas. */
export class SkinnedBody {
  readonly mesh: SkinnedMesh;
  private readonly bones: Bone[];
  /** Huesos con el mismo nombre, por orden de llegada. */
  private readonly slots = new Map<string, number[]>();
  private readonly seen = new Map<string, number>();
  private readonly placed: boolean[];
  private readonly flash = { value: new Vector4() };
  private readonly sway: { value: Vector4[] };

  constructor(scene: Object3D, private readonly skin: Skin, rim: number, look?: Material) {
    this.bones = skin.bones.map(() => {
      const b = new Bone();
      b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false;
      return b;
    });
    skin.bones.forEach((n, i) => {
      const part = n.split(':')[0]!;
      this.slots.set(part, [...(this.slots.get(part) ?? []), i]);
    });
    this.placed = skin.bones.map(() => false);
    this.sway = { value: skin.bones.map(() => new Vector4()) };
    this.mesh = new SkinnedMesh(skin.geometry, look ?? wornMaterial({ instanced: false, rim, near: [1.1, 3.4], skin: { bones: skin.bones.length, flash: this.flash, sway: this.sway } }));
    this.mesh.bindMode = DetachedBindMode;
    this.mesh.bind(new Skeleton(this.bones, skin.inverse as Matrix4[]), new Matrix4());
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    scene.add(this.mesh);
  }

  /** Nombre propio de la pieza (`thigh:1`) si es de este cuerpo; si no, `null`. */
  place(part: string, m: Matrix4, s?: Sway): string | null {
    const slots = this.slots.get(part);
    if (!slots) return null;
    const n = this.seen.get(part) ?? 0;
    this.seen.set(part, n + 1);
    const i = slots[Math.min(n, slots.length - 1)]!;
    this.bones[i]!.matrixWorld.copy(m);
    this.placed[i] = true;
    if (s) {
      const e = m.elements;
      this.sway.value[i]!.set(e[0]! * s.x + e[4]! * s.y + e[8]! * s.z, e[1]! * s.x + e[5]! * s.y + e[9]! * s.z, e[2]! * s.x + e[6]! * s.y + e[10]! * s.z, s.puff);
    }
    return this.skin.bones[i]!;
  }
  has(part: string): boolean {
    return this.slots.has(part);
  }
  flush(f: Flash): void {
    this.placed.forEach((on, i) => {
      if (!on) this.bones[i]!.matrixWorld.copy(HIDDEN);
      this.placed[i] = false;
    });
    this.seen.clear();
    this.flash.value.set(f.r, f.g, f.b, f.boost);
  }
}
