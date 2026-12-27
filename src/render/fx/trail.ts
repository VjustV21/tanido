import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, ShaderMaterial, Vector3, type Object3D } from 'three';

const SAMPLES = 26;
const SUB = 5;
const ROWS = (SAMPLES - 1) * SUB + 1;

const da = new Vector3();
const db = new Vector3();

/**
 * Interpola girando alrededor del cuerpo. A 60 fps un mazazo recorre más de 60° entre dos cuadros:
 * unir muestras con rectas (o con splines) recorta el arco.
 */
function orbit(a: Vector3, pa: Vector3, b: Vector3, pb: Vector3, t: number, out: Vector3): void {
  da.subVectors(a, pa);
  db.subVectors(b, pb);
  const la = da.length() || 1e-4;
  const lb = db.length() || 1e-4;
  da.divideScalar(la);
  db.divideScalar(lb);
  const w = Math.acos(Math.max(-1, Math.min(1, da.dot(db))));
  if (w > 0.02 && w < 3.05) {
    const s = Math.sin(w);
    da.multiplyScalar(Math.sin((1 - t) * w) / s).addScaledVector(db, Math.sin(t * w) / s);
  } else da.lerp(db, t);
  out.lerpVectors(pa, pb, t).addScaledVector(da, la + (lb - la) * t);
}

/** Estela del martillo: cinta entre cabeza y cuello, interpolada en arco. */
export class Trail {
  private readonly tip: Vector3[] = [];
  private readonly base: Vector3[] = [];
  private readonly pivot: Vector3[] = [];
  private readonly heat: number[] = [];
  private readonly p = new Vector3();
  private readonly geo = new BufferGeometry();
  private readonly pos = new Float32Array(ROWS * 6);
  private readonly uv = new Float32Array(ROWS * 6);
  readonly color = new Color(1, 0.42, 0.33);

  constructor(scene: Object3D) {
    const idx: number[] = [];
    for (let i = 0; i < ROWS - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    this.geo.setAttribute('info', new BufferAttribute(this.uv, 3).setUsage(DynamicDrawUsage));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { uColor: { value: this.color } },
      vertexShader: `attribute vec3 info; varying vec3 vI; void main(){ vI = info; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 uColor; varying vec3 vI;
void main(){
  float age = vI.x, side = vI.y, heat = vI.z;
  float edge = smoothstep(0.0, 1.0, side);
  float core = smoothstep(0.72, 0.98, side);
  float a = heat * pow(1.0 - age, 1.6);
  vec3 c = uColor * edge * edge * 0.9 + vec3(1.0, 0.86, 0.74) * core * (1.0 - age);
  gl_FragColor = vec4(c * a, 1.0);
}`,
    });
    const mesh = new Mesh(this.geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    scene.add(mesh);
  }

  /** `heat` 0 = sin estela. Con hitstop (`frozen`) la cinta se queda clavada. */
  update(tip: Vector3, base: Vector3, pivot: Vector3, heat: number, frozen: boolean): void {
    if (!frozen) {
      this.tip.unshift(tip.clone());
      this.base.unshift(base.clone());
      this.pivot.unshift(pivot.clone());
      this.heat.unshift(heat);
      if (this.tip.length > SAMPLES) {
        this.tip.pop();
        this.base.pop();
        this.pivot.pop();
        this.heat.pop();
      }
    }
    const n = this.tip.length;
    const at = (list: Vector3[], i: number): Vector3 => list[Math.max(0, Math.min(n - 1, i))]!;
    for (let r = 0; r < ROWS; r++) {
      const f = r / SUB;
      const i = Math.floor(f);
      const t = f - i;
      const h = (this.heat[Math.min(n - 1, i)] ?? 0) * (1 - t) + (this.heat[Math.min(n - 1, i + 1)] ?? 0) * t;
      const age = Math.min(1, f / (SAMPLES - 1));
      [this.tip, this.base].forEach((l, k) => {
        const o = (r * 2 + k) * 3;
        orbit(at(l, i), at(this.pivot, i), at(l, i + 1), at(this.pivot, i + 1), t, this.p);
        this.pos[o] = this.p.x;
        this.pos[o + 1] = this.p.y;
        this.pos[o + 2] = this.p.z;
        this.uv[o] = age;
        this.uv[o + 1] = 1 - k;
        this.uv[o + 2] = i >= n - 1 ? 0 : h;
      });
    }
    this.geo.getAttribute('position').needsUpdate = true;
    this.geo.getAttribute('info').needsUpdate = true;
  }
}
