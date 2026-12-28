import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  NormalBlending,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  Vector3,
  type BufferGeometry,
  type Camera,
  type Object3D,
} from 'three';

/** `k` = vida restante 1→0; `c.a` = intensidad. */
const VERT = `
attribute vec4 iColor; varying vec4 vC; varying vec2 vUv;
void main(){ vC = iColor; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;

export const FRAG = {
  spark: `varying vec4 vC; varying vec2 vUv; void main(){ gl_FragColor = vec4(vC.rgb * vC.a, 1.0); }`,
  puff: `varying vec4 vC; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; float a = smoothstep(1.0, 0.15, d) * vC.a; gl_FragColor = vec4(vC.rgb, a); }`,
  // Estrella de impacto: cuatro puntas finas y núcleo.
  star: `varying vec4 vC; varying vec2 vUv; void main(){
    vec2 p = abs(vUv - 0.5) * 2.0; float d = length(p);
    float s = pow(max(0.0, 1.0 - p.x), 3.0) * smoothstep(0.09, 0.0, p.y) + pow(max(0.0, 1.0 - p.y), 3.0) * smoothstep(0.09, 0.0, p.x);
    float c = pow(max(0.0, 1.0 - d), 4.0) * 1.6;
    gl_FragColor = vec4((vC.rgb * (s + c) + vec3(1.0) * c * c * 0.5) * vC.a, 1.0); }`,
  ring: `varying vec4 vC; varying vec2 vUv; void main(){
    float r = length(vUv - 0.5) * 2.0; float w = pow(smoothstep(0.62, 0.975, r), 2.2) * smoothstep(1.0, 0.975, r);
    gl_FragColor = vec4(vC.rgb * w * vC.a, 1.0); }`,
} as const;

/** Lote de planos o piezas con color propio y mezcla aditiva. */
export class Pool {
  readonly mesh: InstancedMesh;
  private readonly col: InstancedBufferAttribute;
  n = 0;
  constructor(scene: Object3D, geo: BufferGeometry, frag: string, private readonly cap: number, additive: boolean) {
    const mat = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: additive ? AdditiveBlending : NormalBlending,
    });
    this.mesh = new InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.col = new InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.col.setUsage(DynamicDrawUsage);
    geo.setAttribute('iColor', this.col);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 6 : 4;
    scene.add(this.mesh);
  }
  push(m: Matrix4, c: Color, a: number): void {
    if (this.n >= this.cap) return;
    this.mesh.setMatrixAt(this.n, m);
    this.col.setXYZW(this.n++, c.r, c.g, c.b, a);
  }
  flush(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.col.needsUpdate = true;
    this.n = 0;
  }
}

type Kind = 'spark' | 'puff' | 'star' | 'ring';
interface Particle {
  kind: Kind;
  p: Vector3;
  v: Vector3;
  color: Color;
  life: number;
  max: number;
  size: number;
  grow: number;
  gravity: number;
  drag: number;
  rot: number;
  alpha: number;
  floor: number;
  /** Los anillos van tumbados; con `face` se ponen de pie mirando a ese rumbo. */
  face: number | null;
}
const MAX = 700;

export class Particles {
  private readonly pools: Record<Kind, Pool>;
  private readonly live: Particle[] = [];
  /** Las que ya se han apagado, listas para volver a salir: nunca hay más de `MAX` en memoria. */
  private readonly spare: Particle[] = [];
  /** Para dar velocidad sin crear un vector por partícula: `add` la copia. */
  readonly vel = new Vector3();
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly q2 = new Quaternion();
  private readonly s = new Vector3();
  private readonly d = new Vector3();
  private readonly at = new Vector3();
  private readonly up = new Vector3(0, 1, 0);
  private readonly fwd = new Vector3(0, 0, 1);
  private readonly flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

  constructor(scene: Object3D) {
    this.pools = {
      spark: new Pool(scene, new BoxGeometry(1, 1, 1), FRAG.spark, 420, true),
      puff: new Pool(scene, new PlaneGeometry(1, 1), FRAG.puff, 160, false),
      star: new Pool(scene, new PlaneGeometry(1, 1), FRAG.star, 60, true),
      ring: new Pool(scene, new RingGeometry(0.28, 0.5, 40, 1), FRAG.ring, 24, true),
    };
  }

  add(kind: Kind, p: Vector3, o: Partial<Omit<Particle, 'kind' | 'p' | 'life'>> & { color: Color; max: number; size: number }): void {
    let n = this.spare.pop();
    if (!n && this.live.length >= MAX) {
      this.drop(0);
      n = this.spare.pop();
    }
    n ??= { kind, p: new Vector3(), v: new Vector3(), color: o.color, life: 0, max: 0, size: 0, grow: 0, gravity: 0, drag: 0, rot: 0, alpha: 1, floor: -99, face: null };
    n.kind = kind;
    n.p.copy(p);
    if (o.v) n.v.copy(o.v);
    else n.v.set(0, 0, 0);
    n.color = o.color;
    n.life = n.max = o.max;
    n.size = o.size;
    n.grow = o.grow ?? 0;
    n.gravity = o.gravity ?? 0;
    n.drag = o.drag ?? 0;
    n.rot = o.rot ?? 0;
    n.alpha = o.alpha ?? 1;
    n.floor = o.floor ?? -99;
    n.face = o.face ?? null;
    this.live.push(n);
  }
  private drop(i: number): void {
    this.spare.push(this.live[i]!);
    this.live[i] = this.live[this.live.length - 1]!;
    this.live.pop();
  }

  /** Chispas en cono alrededor de una dirección. */
  sparks(p: Vector3, yaw: number, n: number, speed: number, spread: number, color: Color, size = 0.045, up = 0.35, lead = 0): void {
    for (let i = 0; i < n; i++) {
      const a = yaw + (Math.random() - 0.5) * spread;
      const s = speed * (0.35 + Math.random() * 0.8);
      const el = up + (Math.random() - 0.4) * 0.9;
      const v = this.vel.set(Math.sin(a) * Math.cos(el) * s, Math.sin(el) * s, Math.cos(a) * Math.cos(el) * s);
      // Con `lead` nacen ya separadas: juntas en un punto suman un fogonazo blanco.
      this.add('spark', this.at.copy(p).addScaledVector(v, lead * (0.4 + Math.random())), {
        v,
        color, size: size * (0.6 + Math.random() * 0.8), max: 0.18 + Math.random() * 0.34, gravity: 20, drag: 3.2, floor: p.y - 2.2,
      });
    }
  }

  puffs(p: Vector3, n: number, radius: number, speed: number, color: Color, size: number, alpha = 0.32): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random();
      this.d.set(p.x + Math.sin(a) * radius, p.y + 0.1 + Math.random() * 0.2, p.z + Math.cos(a) * radius);
      this.add('puff', this.d, {
        v: this.vel.set(Math.sin(a) * speed, 0.5 + Math.random(), Math.cos(a) * speed),
        color, size: size * (0.6 + Math.random() * 0.7), grow: size * 1.8, max: 0.4 + Math.random() * 0.4, drag: 4, alpha, rot: Math.random() * 6,
      });
    }
  }

  update(dt: number, camera: Camera): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const o = this.live[i]!;
      o.life -= dt;
      if (o.life <= 0) {
        this.drop(i);
        continue;
      }
      const drag = Math.exp(-o.drag * dt);
      o.v.multiplyScalar(drag);
      o.v.y -= o.gravity * dt;
      o.p.addScaledVector(o.v, dt);
      if (o.p.y < o.floor) {
        o.p.y = o.floor;
        o.v.y *= -0.4;
      }
      const k = o.life / o.max;
      const size = o.size + o.grow * (1 - k * k);
      if (o.kind === 'spark') {
        const sp = o.v.length();
        this.d.copy(o.v).divideScalar(sp || 1);
        this.q.setFromUnitVectors(this.fwd, this.d);
        const w = o.size * k;
        this.m.compose(o.p, this.q, this.s.set(w, w, w + sp * 0.026));
      } else if (o.kind === 'ring') {
        // Expansión rápida que frena: se lee como onda, no como globo.
        const r = o.size * (1 - k ** 3 * 0.85);
        if (o.face !== null) this.q.setFromAxisAngle(this.up, o.face);
        this.m.compose(o.p, o.face === null ? this.flat : this.q, this.s.setScalar(r * 2));
      } else {
        this.q.copy(camera.quaternion).multiply(this.q2.setFromAxisAngle(this.fwd, o.rot));
        this.m.compose(o.p, this.q, this.s.setScalar(size));
      }
      this.pools[o.kind].push(this.m, o.color, o.alpha * (o.kind === 'puff' ? k : k * k));
    }
    for (const k of ['spark', 'puff', 'star', 'ring'] as const) this.pools[k].flush();
  }
}
