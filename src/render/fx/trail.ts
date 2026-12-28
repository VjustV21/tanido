import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, ShaderMaterial, Vector3, type Object3D } from 'three';

const SAMPLES = 26;
const SUB = 5;
const ROWS = (SAMPLES - 1) * SUB + 1;

/** Un punto del arma visto desde los hombros: hacia dónde queda y a qué distancia. */
interface Ray {
  readonly d: Vector3;
  l: number;
}
const ray = (): Ray => ({ d: new Vector3(), l: 0 });
const [a1, a2, a3, b1, b2, c0] = [ray(), ray(), ray(), ray(), ray(), ray()] as const;

/** Giro de una dirección a otra; fuera de 0..1 sigue girando igual. */
function turn(a: Ray, b: Ray, t: number, out: Ray): Ray {
  const dot = Math.max(-1, Math.min(1, a.d.dot(b.d)));
  const w = Math.acos(dot);
  let [ka, kb] = [1 - t, t];
  if (w > 0.02 && w < 3.05) {
    const s = Math.sin(w);
    ka = Math.sin((1 - t) * w) / s;
    kb = Math.sin(t * w) / s;
  }
  const { x, y, z } = a.d;
  out.d.set(x * ka + b.d.x * kb, y * ka + b.d.y * kb, z * ka + b.d.z * kb).normalize();
  out.l = a.l + (b.l - a.l) * t;
  return out;
}
/** Tiempo entre dos muestras según lo que gira: así la curva no se pasa cuando el arma frena en seco. */
const knot = (a: Ray, b: Ray): number => Math.sqrt(Math.acos(Math.max(-1, Math.min(1, a.d.dot(b.d)))) + Math.abs(a.l - b.l) * 0.5 + 1e-3);

/**
 * Curva por cuatro muestras, girando alrededor del cuerpo. A 60 fps un mazazo recorre más de 60° entre
 * dos cuadros: unirlas con rectas recorta el arco, y girar de una en una deja esquinas en cada cuadro.
 */
export function sweep(p0: Ray, p1: Ray, p2: Ray, p3: Ray, t: number, out: Ray): Ray {
  const [k0, k1, k2] = [knot(p0, p1), knot(p1, p2), knot(p2, p3)];
  const s = t * k1;
  turn(p0, p1, 1 + s / k0, a1);
  turn(p1, p2, t, a2);
  turn(p2, p3, (s - k1) / k2, a3);
  turn(a1, a2, (s + k0) / (k0 + k1), b1);
  turn(a2, a3, s / (k1 + k2), b2);
  return turn(b1, b2, t, out);
}

interface Sample {
  readonly pivot: Vector3;
  /** Punta y mitad del filo. */
  readonly rays: readonly [Ray, Ray];
  heat: number;
}

/** Estela del arma: cinta entre la punta y la mitad del filo, por donde de verdad ha pasado. */
export class Trail {
  /** Siempre las mismas muestras: la más nueva pisa a la más vieja. */
  private readonly ring: Sample[] = Array.from({ length: SAMPLES }, () => ({ pivot: new Vector3(), rays: [ray(), ray()] as const, heat: 0 }));
  private head = 0;
  private count = 0;
  private readonly p = new Vector3();
  private readonly geo = new BufferGeometry();
  private readonly mesh: Mesh;
  /** Filas de dos puntos: posición, y edad, lado y calor. */
  readonly pos = new Float32Array(ROWS * 6);
  private readonly info = new Float32Array(ROWS * 6);
  readonly color = new Color(1, 0.42, 0.33);

  constructor(scene: Object3D) {
    const idx: number[] = [];
    for (let i = 0; i < ROWS - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    this.geo.setAttribute('info', new BufferAttribute(this.info, 3).setUsage(DynamicDrawUsage));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { uColor: { value: this.color } },
      vertexShader: `attribute vec3 info; varying vec3 vI; void main(){ vI = info; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      // El filo es el color de cada personaje subido de luz, no un blanco común.
      fragmentShader: `uniform vec3 uColor; varying vec3 vI;
void main(){
  float age = vI.x, side = vI.y, heat = vI.z;
  float edge = smoothstep(0.0, 1.0, side);
  float core = smoothstep(0.87, 0.985, side);
  float a = heat * pow(1.0 - age, 1.6);
  vec3 lit = mix(uColor / max(uColor.r, max(uColor.g, uColor.b)), vec3(1.0), 0.12);
  vec3 c = uColor * edge * edge * 0.6 + lit * core * 0.75 * (1.0 - age);
  gl_FragColor = vec4(c * a, 1.0);
}`,
    });
    this.mesh = new Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** La muestra de hace `i` cuadros. */
  private at(i: number): Sample {
    return this.ring[(this.head + Math.max(0, Math.min(this.count - 1, i))) % SAMPLES]!;
  }

  /** `heat` 0 = sin estela. Con hitstop (`frozen`) la cinta se queda clavada. */
  update(tip: Vector3, base: Vector3, pivot: Vector3, heat: number, frozen: boolean): void {
    if (frozen) return;
    this.head = (this.head + SAMPLES - 1) % SAMPLES;
    this.count = Math.min(SAMPLES, this.count + 1);
    const now = this.ring[this.head]!;
    now.pivot.copy(pivot);
    now.heat = heat;
    [tip, base].forEach((p, k) => {
      const r = now.rays[k as 0 | 1];
      r.l = r.d.subVectors(p, pivot).length();
      r.d.divideScalar(r.l || 1);
    });
    let last = 0;
    for (let i = 0; i < this.count; i++) if (this.at(i).heat > 0.004) last = i + 1;
    this.mesh.visible = last > 0 && this.count > 1;
    if (!this.mesh.visible) return;
    const rows = Math.min(this.count - 1, last) * SUB + 1;
    for (let r = 0; r < rows; r++) {
      const i = Math.floor(r / SUB);
      const t = r / SUB - i;
      const [s0, s1, s2, s3] = [this.at(i - 1), this.at(i), this.at(i + 1), this.at(i + 2)];
      const h = i >= this.count - 1 ? 0 : s1.heat + (s2.heat - s1.heat) * t;
      for (const k of [0, 1] as const) {
        const o = (r * 2 + k) * 3;
        if (t === 0) this.p.copy(s1.pivot).addScaledVector(s1.rays[k].d, s1.rays[k].l);
        else {
          const c = sweep(s0.rays[k], s1.rays[k], s2.rays[k], s3.rays[k], t, c0);
          this.p.lerpVectors(s1.pivot, s2.pivot, t).addScaledVector(c.d, c.l);
        }
        this.p.toArray(this.pos, o);
        this.info[o] = r / (ROWS - 1);
        this.info[o + 1] = 1 - k;
        this.info[o + 2] = h;
      }
    }
    this.geo.setDrawRange(0, (rows - 1) * 6);
    this.geo.getAttribute('position').needsUpdate = true;
    this.geo.getAttribute('info').needsUpdate = true;
  }
}
