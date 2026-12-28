import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  type BufferGeometry,
  type Material,
  type Matrix4,
  type Object3D,
} from 'three';
import type { Sway } from './anim/slack';

/** Destello aditivo rgb + multiplicador extra del brillo propio. Negativo, en materiales con `dissolve`: la parte que ya se ha deshecho. */
export interface Flash {
  r: number;
  g: number;
  b: number;
  boost: number;
}
export const NO_FLASH: Flash = { r: 0, g: 0, b: 0, boost: 0 };

/** Una pieza de personaje dibujada por lotes: 20 enemigos cuestan lo mismo en llamadas que uno. */
class Part {
  private readonly mesh: InstancedMesh;
  private readonly flash: InstancedBufferAttribute;
  /** Solo las piezas con tela suelta (`soft`). */
  private readonly sway: InstancedBufferAttribute | null;
  private n = 0;

  constructor(scene: Object3D, geo: BufferGeometry, mat: Material, private readonly cap: number, shadow: boolean, cast: Material | null) {
    this.mesh = new InstancedMesh(geo, mat, cap);
    if (cast) this.mesh.customDepthMaterial = cast;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.flash = new InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.flash.setUsage(DynamicDrawUsage);
    geo.setAttribute('iFlash', this.flash);
    this.sway = geo.hasAttribute('soft') ? new InstancedBufferAttribute(new Float32Array(cap * 4), 4) : null;
    if (this.sway) geo.setAttribute('iSway', this.sway.setUsage(DynamicDrawUsage));
    this.mesh.castShadow = shadow;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  push(m: Matrix4, f: Flash, s?: Sway): void {
    if (this.n >= this.cap) return;
    this.mesh.setMatrixAt(this.n, m);
    this.flash.setXYZW(this.n, f.r, f.g, f.b, f.boost);
    this.sway?.setXYZW(this.n, s?.x ?? 0, s?.y ?? 0, s?.z ?? 0, s?.puff ?? 0);
    this.n++;
  }

  flush(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n > 0) {
      this.mesh.instanceMatrix.clearUpdateRanges();
      this.mesh.instanceMatrix.addUpdateRange(0, this.n * 16);
      this.mesh.instanceMatrix.needsUpdate = true;
      this.flash.clearUpdateRanges();
      this.flash.addUpdateRange(0, this.n * 4);
      this.flash.needsUpdate = true;
      if (this.sway) this.sway.needsUpdate = true;
    }
    this.n = 0;
  }
}

/** Modo inmediato: cada frame se empujan matrices y al final se vuelcan. */
export class Batches<K extends string> {
  private readonly parts = {} as Record<K, Part>;
  constructor(scene: Object3D, geos: Record<K, BufferGeometry>, mat: Material, cap: number, shadow = true, cast: Material | null = null) {
    for (const k in geos) this.parts[k] = new Part(scene, geos[k], mat, cap, shadow, cast);
  }
  push(k: K, m: Matrix4, f: Flash = NO_FLASH, s?: Sway): void {
    this.parts[k].push(m, f, s);
  }
  flush(): void {
    for (const k in this.parts) this.parts[k].flush();
  }
}
