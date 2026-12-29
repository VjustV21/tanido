import { CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type Color, type Object3D } from 'three';
import { clamp, type Vec3 } from '../../core/math';
import { Batches } from '../batch';
import { Geo } from '../geo';
import { stylized } from '../materials';
import { PAL } from '../palette';

const MAX_ROCKS = 90;
const MAX_SLABS = 48;
/** Marcas a la vez: las nuevas borran las más viejas. */
export const MAX_MARKS = 320;
/** Segundos que tarda el suelo en olvidar un golpe, y los últimos en los que todo se cierra. */
export const SCAR_LIFE = 4.5;
const SCRATCH_LIFE = 3;
const FADE = 0.9;
const STEPS = 5;

/** Forma de una marca: tramo de grieta, raya de filo, tres garras, gota de cera, paja suelta o polvo de tela. */
const KIND = { grieta: 0, filo: 1, garra: 2, gota: 3, paja: 4, polvo: 5 } as const;
type Kind = keyof typeof KIND;
/** De qué está hecho quien recibe el golpe, y de qué el suelo. */
export type Matter = 'cera' | 'bronce' | 'paja' | 'tela';
export type Ground = 'piedra' | 'madera' | 'bronce' | 'cera';

interface Mark {
  life: number;
  max: number;
  /** Segundos que faltan para que asome: las grietas corren desde el centro. */
  wait: number;
  heat: number;
}
interface Rock {
  readonly p: Vector3;
  readonly v: Vector3;
  readonly q: Quaternion;
  readonly axis: Vector3;
  spin: number;
  size: number;
  life: number;
  floor: number;
}

/** Marcas planas en el suelo. Se escriben una vez y luego solo cambia cuánto se ven. */
class Marks {
  private readonly mesh: InstancedMesh;
  private readonly look: InstancedBufferAttribute;
  private readonly list: Mark[] = Array.from({ length: MAX_MARKS }, () => ({ life: 0, max: 1, wait: 0, heat: 0 }));
  private next = 0;
  private live = 0;

  constructor(scene: Object3D, heat: Color) {
    const geo = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.look = new InstancedBufferAttribute(new Float32Array(MAX_MARKS * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    geo.setAttribute('iLook', this.look);
    const mat = new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      // Oscurece lo que hay debajo y suma el ascua, en una sola pasada.
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      uniforms: { uHeat: { value: heat } },
      vertexShader: `attribute vec4 iLook; varying vec4 vL; varying vec2 vUv; varying float vFar;
void main(){ vL = iLook; vUv = uv; vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vFar = -v.z;
  gl_Position = iLook.x > 0.0 ? projectionMatrix * v : vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `uniform vec3 uHeat; varying vec4 vL; varying vec2 vUv; varying float vFar;
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float n1(float x){ float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void main(){
  float x = vUv.x - 0.5, y = vUv.y, seed = vL.w * 57.0, a, deep = 0.0, cover = 0.86;
  vec3 ink = vec3(0.007, 0.0065, 0.011);
  if (vL.z < 0.5) {
    float d = abs(x - (n1(y * 7.0 + seed) - 0.5) * 0.34) * 2.0, w = 0.3 + 0.3 * n1(y * 12.0 + seed * 3.0);
    a = smoothstep(w, w * 0.6, d); deep = smoothstep(w * 0.7, 0.0, d);
  } else if (vL.z < 1.5) {
    float d = abs(x) * 2.0, w = 0.35 + 0.45 * n1(y * 9.0 + seed);
    a = smoothstep(w, w * 0.4, d) * (0.55 + 0.45 * n1(y * 23.0 + seed)); deep = a;
  } else if (vL.z < 2.5) {
    float bend = (y - 0.5) * (y - 0.5) * 0.3, d = 1.0;
    for (int i = -1; i <= 1; i++) d = min(d, abs(x - bend + 0.04 - float(i) * 0.29));
    float w = 0.085 * sin(y * 3.14159) * (0.6 + 0.6 * n1(y * 14.0 + seed));
    a = smoothstep(w, w * 0.3, d) * step(0.004, w); deep = a;
  } else if (vL.z < 3.5) {
    // Gota aplastada: borde redondo con bulto y brillo, y tres salpicaduras.
    vec2 q = vec2(x, y - 0.5);
    float g = atan(q.y, q.x), d = length(q) / (0.27 + 0.045 * sin(g * 3.0 + seed) + 0.03 * sin(g * 5.0 - seed * 2.0));
    vec2 lean = q / 0.3;
    for (int i = 0; i < 3; i++) {
      float n = seed + float(i) * 7.3, t = h1(n) * 6.283, r = 0.03 + 0.035 * h1(n + 2.0);
      vec2 s = q - vec2(cos(t), sin(t)) * (0.33 + 0.1 * h1(n + 1.0));
      if (length(s) / r < d) { d = length(s) / r; lean = s / r; }
    }
    a = smoothstep(1.0, 0.86, d); cover = 0.95; deep = a * 0.35;
    float edge = smoothstep(0.45, 0.95, d);
    ink = vec3(0.33, 0.225, 0.175) * (0.72 + 0.5 * edge * dot(lean, vec2(-0.6, 0.7)));
  } else if (vL.z < 4.5) {
    // Briznas: nueve pajas caídas de cualquier manera.
    vec2 q = vec2(x, y - 0.5); a = 0.0;
    for (int i = 0; i < 9; i++) {
      float n = seed + float(i) * 3.7, t = h1(n) * 6.283, l = 0.05 + 0.07 * h1(n + 3.0);
      vec2 s = q - vec2(h1(n + 1.0) - 0.5, h1(n + 2.0) - 0.5) * 0.74, u = vec2(cos(t), sin(t));
      a = max(a, smoothstep(0.013, 0.006, abs(dot(s, vec2(-u.y, u.x)))) * step(abs(dot(s, u)), l) * (0.7 + 0.3 * h1(n + 4.0)));
    }
    cover = 0.9; ink = vec3(0.31, 0.17, 0.085);
  } else {
    vec2 q = vec2(x, y - 0.5);
    float d = length(q) * 2.0 + (n1(x * 9.0 + seed) + n1(y * 9.0 - seed) - 1.0) * 0.4;
    a = smoothstep(0.95, 0.1, d); cover = 0.32; ink = vec3(0.2, 0.155, 0.215);
  }
  a *= vL.x * exp(-vFar * 0.018);
  gl_FragColor = vec4(ink * a * cover + uHeat * vec3(1.0, 0.4 + 0.5 * vL.y, 0.25 + 0.5 * vL.y) * deep * vL.y * a * 0.8, a * cover);
}`,
    });
    this.mesh = new InstancedMesh(geo, mat, MAX_MARKS);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  add(kind: Kind, m: Matrix4, max: number, heat: number, wait = 0): void {
    const i = this.next;
    this.next = (i + 1) % MAX_MARKS;
    this.mesh.setMatrixAt(i, m);
    this.mesh.instanceMatrix.needsUpdate = true;
    Object.assign(this.list[i]!, { life: max, max, wait, heat });
    this.look.setXYZW(i, 0, 0, KIND[kind], Math.random());
  }
  /** Las que se ven ahora. */
  get count(): number {
    return this.live;
  }

  update(dt: number): void {
    const was = this.live;
    this.live = 0;
    for (let i = 0; i < MAX_MARKS; i++) {
      const o = this.list[i]!;
      if (o.life <= 0) continue;
      if (o.wait > 0) o.wait -= dt;
      else o.life -= dt;
      this.live++;
      const age = 1 - Math.max(0, o.life) / o.max;
      this.look.setX(i, o.wait > 0 ? 0 : clamp(o.life / FADE, 0, 1));
      // Recién abierta aún arde; en menos de un segundo se enfría.
      this.look.setY(i, o.heat * Math.max(0, 1 - age * 5) ** 2);
    }
    this.mesh.visible = this.live > 0;
    if (this.live > 0 || was > 0) this.look.needsUpdate = true;
  }
}

/** Suelo que acusa los golpes: grietas, arañazos, losas levantadas y cascotes. Lo comparten todos los personajes. */
export class Rubble {
  private readonly parts: Batches<'rock' | 'slab'>;
  private readonly marks: Marks;
  private readonly rocks: Rock[] = Array.from({ length: MAX_ROCKS }, () => ({ p: new Vector3(), v: new Vector3(), q: new Quaternion(), axis: new Vector3(), spin: 0, size: 0, life: 0, floor: 0 }));
  private rock = 0;
  private readonly slabs = Array.from({ length: MAX_SLABS }, () => ({ m: new Matrix4(), life: 0 }));
  private slab = 0;
  private readonly m = new Matrix4();
  private readonly m2 = new Matrix4();
  private readonly q = new Quaternion();
  private readonly s = new Vector3();
  private readonly v = new Vector3();

  constructor(scene: Object3D, heat: Color) {
    const rock = new Geo().ico(0.5, 0, PAL.stoneLight, { vary: 0.25 });
    const slab = new Geo().box(1, 0.16, 0.8, PAL.stoneLight, { vary: 0.2 });
    this.parts = new Batches(scene, { rock: rock.build(), slab: slab.build() }, stylized({ instanced: true, rim: 0.2 }), MAX_ROCKS, false);
    this.marks = new Marks(scene, heat);
  }
  get count(): number {
    return this.marks.count;
  }
  /** De qué es el suelo en un punto. Lo pone quien conoce el nivel. */
  under: (at: Vec3) => Ground = () => 'piedra';

  /** Tramo de marca entre dos puntos del suelo. */
  private stroke(kind: Kind, x0: number, z0: number, x1: number, z1: number, y: number, width: number, life: number, heat: number, wait = 0): void {
    const len = Math.hypot(x1 - x0, z1 - z0);
    this.m.makeRotationY(Math.atan2(x1 - x0, z1 - z0)).scale(this.s.set(width, 1, len)).setPosition((x0 + x1) / 2, y + 0.014, (z0 + z1) / 2);
    this.marks.add(kind, this.m, life, heat, wait);
  }

  /**
   * Un golpe contra el suelo: `radius` manda en lo que se abre y en lo que salta. `heavy` levanta losas.
   * `solid` dice si hay suelo en un punto: una grieta no sigue por el aire más allá del borde. Cada suelo se
   * rompe como lo que es: la madera se abre en rajas rectas, el bronce se raya y la cera salpica.
   */
  smash(at: Vec3, radius: number, yaw: number, heavy = true, heat = 1, solid: (x: number, z: number) => boolean = () => true): void {
    const ground = this.under(at);
    const arms = Math.round(4 + radius);
    if (ground === 'cera') {
      for (let i = 0; i < arms + 2; i++) {
        const a = yaw + i * 2.4;
        const r = radius * (0.1 + 0.6 * Math.random());
        const [x, z] = [at.x + Math.sin(a) * r, at.z + Math.cos(a) * r];
        if (solid(x, z)) this.blot(x, at.y, z, a, 0.3 + Math.random() * 0.25 + radius * 0.06, 1.2, SCAR_LIFE, heat * 0.5, 0.05 + Math.random() * 0.12);
      }
      return;
    }
    const straight = ground === 'piedra' ? 1 : ground === 'madera' ? 0.22 : 0.05;
    for (let i = 0; i < arms; i++) {
      let a = yaw + (i / arms) * Math.PI * 2 + (Math.random() - 0.5) * 0.7;
      let { x, z } = at;
      const len = (radius * (0.4 + Math.random() * 0.45)) / STEPS;
      for (let k = 0; k < STEPS; k++) {
        a += (Math.random() - 0.5) * 1.2 * straight;
        const nx = x + Math.sin(a) * len;
        const nz = z + Math.cos(a) * len;
        if (!solid(nx, nz)) break;
        this.stroke(ground === 'bronce' ? 'filo' : 'grieta', x - Math.sin(a) * len * 0.08, z - Math.cos(a) * len * 0.08, nx, nz, at.y, (ground === 'piedra' ? 0.36 : ground === 'madera' ? 0.2 : 0.07) * (1 - k / (STEPS + 0.8)) * (0.7 + radius * 0.12), SCAR_LIFE, heat, (k / STEPS) * 0.07);
        x = nx;
        z = nz;
      }
    }
    if (ground === 'bronce') return;
    if (heavy && ground === 'piedra') {
      for (let i = 0; i < Math.round(radius * 1.6); i++) {
        const a = Math.random() * 6.283;
        const r = radius * (0.16 + Math.random() * 0.22);
        const w = 0.2 + Math.random() * 0.16 + radius * 0.03;
        const o = this.slabs[this.slab]!;
        this.slab = (this.slab + 1) % MAX_SLABS;
        o.life = SCAR_LIFE;
        // Se levantan por el lado de dentro, como si el centro se hubiera hundido.
        this.q.setFromAxisAngle(this.v.set(Math.cos(a), 0, -Math.sin(a)), -0.25 - Math.random() * 0.4);
        o.m.compose(this.v.set(at.x + Math.sin(a) * r, at.y - 0.01, at.z + Math.cos(a) * r), this.q, this.s.set(w, w * 0.8, w)).multiply(this.m2.makeRotationY(a));
      }
    }
    this.toss(at, Math.round((4 + radius * 3) * (heavy && ground === 'piedra' ? 1 : 0.45)), radius * 0.35, 3.4 + radius * 0.7, 0.09 + radius * 0.012);
  }

  /** Mancha redonda, estirada `long` veces a lo largo de `yaw`. */
  private blot(x: number, y: number, z: number, yaw: number, size: number, long: number, life: number, heat: number, wait: number, kind: Kind = 'gota'): void {
    this.m.makeRotationY(yaw).scale(this.s.set(size, 1, size * long)).setPosition(x, y + 0.013, z);
    this.marks.add(kind, this.m, life, heat, wait);
  }
  /**
   * Lo que deja en el suelo quien recibe un golpe hacia `yaw`: la cera gotea y cuaja, el bronce salta en
   * chispas que rayan, la paja se desparrama y la tela suelta polvo. `floor` da la altura del suelo, si lo hay.
   */
  stain(of: Matter, at: Vec3, yaw: number, big: boolean, floor: (x: number, z: number) => number | null): void {
    const n = of === 'cera' ? (big ? 3 : 1) : of === 'bronce' && big ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const a = yaw + (Math.random() - 0.5) * 1.3;
      const r = (of === 'paja' || of === 'tela' ? 0.15 : 0.45) + Math.random() * (big ? 0.9 : 0.4);
      const [x, z] = [at.x + Math.sin(a) * r, at.z + Math.cos(a) * r];
      const y = floor(x, z);
      if (y === null) continue;
      // Tarda en caer lo que tarda en caer.
      const wait = Math.sqrt(Math.max(0, at.y - y) / 10) * 0.8;
      if (of === 'cera') this.blot(x, y, z, a, (big ? 0.3 : 0.2) + Math.random() * 0.16, 1.3 + Math.random() * 0.4, SCAR_LIFE, 0.35, wait);
      else if (of === 'paja') this.blot(x, y, z, a, big ? 1.05 : 0.7, 1, SCAR_LIFE, 0, wait, 'paja');
      else if (of === 'tela') this.blot(x, y, z, a, big ? 1.3 : 0.8, 1.2, SCRATCH_LIFE, 0, wait * 0.5, 'polvo');
      else {
        const l = 0.14 + Math.random() * (big ? 0.3 : 0.14);
        this.stroke('filo', x, z, x + Math.sin(a) * l, z + Math.cos(a) * l, y, 0.045, SCRATCH_LIFE, 1, wait * 0.4);
      }
    }
  }

  /** Raya de un filo que roza el suelo. */
  scrape(from: Vec3, to: Vec3, y: number, width: number, heat: number): void {
    this.stroke('filo', from.x, from.z, to.x, to.z, y, width, SCRATCH_LIFE, heat);
  }
  /** Tres rayas paralelas, a lo largo de `yaw`. */
  claw(at: Vec3, yaw: number, size: number, heat = 0): void {
    const [s, c] = [Math.sin(yaw) * size * 0.5, Math.cos(yaw) * size * 0.5];
    this.stroke('garra', at.x - s, at.z - c, at.x + s, at.z + c, at.y, size * 0.6, SCRATCH_LIFE, heat);
  }

  /** Cascotes sueltos. */
  toss(at: Vec3, n: number, spread: number, speed: number, size: number): void {
    for (let i = 0; i < n; i++) {
      const o = this.rocks[this.rock]!;
      this.rock = (this.rock + 1) % MAX_ROCKS;
      const a = Math.random() * 6.283;
      const r = Math.sqrt(Math.random()) * spread;
      const out = speed * (0.25 + Math.random() * 0.6);
      o.p.set(at.x + Math.sin(a) * r, at.y + 0.08, at.z + Math.cos(a) * r);
      o.v.set(Math.sin(a) * out, speed * (0.6 + Math.random() * 0.75), Math.cos(a) * out);
      o.q.identity();
      o.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      o.spin = 6 + Math.random() * 14;
      o.size = size * (0.5 + Math.random() * 1.1);
      o.life = 1.5 + Math.random() * 1.3;
      o.floor = at.y;
    }
  }

  update(dt: number): void {
    for (const o of this.rocks) {
      if (o.life <= 0) continue;
      o.life -= dt;
      o.v.y -= 24 * dt;
      o.p.addScaledVector(o.v, dt);
      const rest = o.floor + o.size * 0.3;
      if (o.p.y < rest && o.v.y < 0) {
        o.p.y = rest;
        o.v.set(o.v.x * 0.55, o.v.y < -2 ? -o.v.y * 0.34 : 0, o.v.z * 0.55);
        o.spin *= 0.45;
      }
      o.q.premultiply(this.q.setFromAxisAngle(o.axis, o.spin * dt));
      this.parts.push('rock', this.m.compose(o.p, o.q, this.s.setScalar(o.size * clamp(o.life / 0.35, 0, 1))));
    }
    for (const o of this.slabs) {
      if (o.life <= 0) continue;
      o.life -= dt;
      this.parts.push('slab', this.m.copy(o.m).scale(this.s.setScalar(clamp(o.life / FADE, 0, 1) * clamp((SCAR_LIFE - o.life) / 0.07, 0, 1))));
    }
    this.parts.flush();
    this.marks.update(dt);
  }
}
