import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, ShaderMaterial, type Color, type Object3D, type Vector3 } from 'three';

/** Cintas de luz en modo inmediato: cada cuadro se vuelven a escribir. Siempre miran a la cámara. */
export class Strips {
  private readonly pos: Float32Array;
  private readonly dir: Float32Array;
  private readonly col: Float32Array;
  private readonly idx: Uint32Array;
  private readonly geo = new BufferGeometry();
  private readonly mesh: Mesh;
  /** Vértices e índices escritos en este cuadro. */
  private n = 0;
  private k = 0;
  private open = false;

  constructor(scene: Object3D, private readonly cap: number, order = 5) {
    this.pos = new Float32Array(cap * 3);
    this.dir = new Float32Array(cap * 4);
    this.col = new Float32Array(cap * 3);
    this.idx = new Uint32Array(cap * 3);
    const { geo } = this;
    geo.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    geo.setAttribute('dir', new BufferAttribute(this.dir, 4).setUsage(DynamicDrawUsage));
    geo.setAttribute('col', new BufferAttribute(this.col, 3).setUsage(DynamicDrawUsage));
    geo.setIndex(new BufferAttribute(this.idx, 1).setUsage(DynamicDrawUsage));
    const mat = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
      // `dir.w` es medio ancho con signo: de él salen el lado y lo cerca que está del borde.
      vertexShader: `attribute vec4 dir; attribute vec3 col; varying vec3 vC; varying float vS;
void main(){ vC = col; vS = sign(dir.w); vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 t = mat3(modelViewMatrix) * dir.xyz;
  vec2 n = vec2(-t.y, t.x); float l = length(n); p.xy += (l > 1e-5 ? n / l : vec2(0.0, 1.0)) * dir.w; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec3 vC; varying float vS;
void main(){ float e = 1.0 - abs(vS); gl_FragColor = vec4(vC * (e * e * 0.75 + smoothstep(0.7, 1.0, e) * 0.7), 1.0); }`,
    });
    this.mesh = new Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    scene.add(this.mesh);
  }

  /** Empieza una cinta nueva. */
  begin(): void {
    this.open = false;
  }
  /** Añade un punto a la cinta. `t` es la dirección en que avanza. */
  to(p: Vector3, t: Vector3, width: number, c: Color, a: number): void {
    if (this.n + 2 > this.cap) return;
    for (let s = 0; s < 2; s++) {
      const i = this.n + s;
      p.toArray(this.pos, i * 3);
      t.toArray(this.dir, i * 4);
      this.dir[i * 4 + 3] = s ? -width : width;
      this.col[i * 3] = c.r * a;
      this.col[i * 3 + 1] = c.g * a;
      this.col[i * 3 + 2] = c.b * a;
    }
    if (this.open) {
      const v = this.n;
      for (const i of [v - 2, v - 1, v, v - 1, v + 1, v]) this.idx[this.k++] = i;
    }
    this.open = true;
    this.n += 2;
  }
  flush(): void {
    this.geo.setDrawRange(0, this.k);
    this.mesh.visible = this.k > 0;
    for (const a of ['position', 'dir', 'col']) this.geo.getAttribute(a).needsUpdate = true;
    this.geo.getIndex()!.needsUpdate = true;
    this.n = this.k = 0;
    this.open = false;
  }
}
