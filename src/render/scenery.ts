import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  DirectionalLight,
  Euler,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  PointLight,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Object3D,
} from 'three';
import { Rng } from '../core/rng';
import type { BoxSolid, CylinderSolid, LevelDef, Surface } from '../sim/level/types';
import type { SimEvent } from '../sim/events';
import type { Simulation } from '../sim/sim';
import { Batches } from './batch';
import { disposeScene } from './dispose';
import { Geo } from './geo';
import { ATMOSPHERE_GLSL, fogUniforms, stylized } from './materials';
import { PAL } from './palette';

export const SURFACE = { losa: PAL.stoneDark, muro: PAL.stone, columna: PAL.stoneLight, bronce: PAL.bronze, roca: PAL.indigoMid, madera: PAL.wood, teja: PAL.clothLight } satisfies Record<Surface, unknown>;

/** El decorado de un nivel. La partida solo conoce esto: hay uno para la sala y otro para la región. */
export interface Stage {
  readonly sun: DirectionalLight;
  onEvent(e: SimEvent): void;
  update(focus: Vector3, now: number, sim: Simulation, alpha: number, dt: number): void;
  dispose(): void;
}

/** Bloque de sillares: hiladas y cornisa; las paredes corribles llevan una banda coral que las delata. */
export function masonry(g: Geo, s: BoxSolid): void {
  const col = SURFACE[s.surface];
  const [hx, hy, hz] = s.h;
  const ry = s.ry ?? 0;
  g.box(hx * 2, hy * 2, hz * 2, col, { at: [...s.c], rot: [0, ry, 0], vary: 0.12 });
  if (hy <= 1) return;
  const put = (x: number, y: number, z: number): [number, number, number] => [
    s.c[0] + x * Math.cos(ry) + z * Math.sin(ry), s.c[1] + y, s.c[2] - x * Math.sin(ry) + z * Math.cos(ry),
  ];
  g.box(hx * 2 + 0.22, 0.24, hz * 2 + 0.22, PAL.stoneLight, { at: put(0, hy - 0.12, 0), rot: [0, ry, 0], vary: 0.1 });
  for (let y = -hy + 1.1; y < hy - 0.6; y += 1.25) {
    g.box(hx * 2 + 0.07, 0.07, hz * 2 + 0.07, PAL.stoneDark, { at: put(0, y, 0), rot: [0, ry, 0] });
  }
  if (s.runnable) {
    for (const y of [-hy * 0.1, hy * 0.18]) {
      g.box(hx * 2 + 0.1, 0.09, hz * 2 + 0.1, PAL.coral, { at: put(0, y, 0), rot: [0, ry, 0], glow: 0.75 });
    }
  }
}

/** Columna con remate quebrado y anillos de bronce. */
export function pillar(g: Geo, s: CylinderSolid): void {
  const col = SURFACE[s.surface];
  g.cyl(s.r * 0.94, s.r, s.hh * 2, 9, col, { at: [...s.c], vary: 0.18 });
  if (s.hh <= 1) return;
  g.cone(s.r * 0.8, 0.9, 5, col, { at: [s.c[0] + 0.15, s.c[1] + s.hh + 0.25, s.c[2]], rot: [0.25, 1, 0.2], vary: 0.2 });
  g.torus(s.r * 0.99, 0.09, 9, PAL.bronzeDark, { at: [s.c[0], s.c[1] + s.hh * 0.62, s.c[2]], rot: [Math.PI / 2, 0, 0], vary: 0.25 });
}

/** Argolla de bronce colgada de una cadena que se pierde en la niebla. */
export function hookRing(g: Geo, a: { x: number; y: number; z: number }): void {
  g.torus(0.55, 0.09, 12, PAL.bronze, { at: [a.x, a.y, a.z], vary: 0.2 });
  g.torus(0.55, 0.09, 12, PAL.bronze, { at: [a.x, a.y, a.z], rot: [0, Math.PI / 2, 0], vary: 0.2 });
  g.ico(0.17, 0, PAL.coral, { at: [a.x, a.y, a.z], glow: 2.8 });
  for (let i = 0; i < 26; i++) g.torus(0.12, 0.035, 6, PAL.bronzeDark, { at: [a.x, a.y + 0.72 + i * 0.26, a.z], rot: [0, i % 2 ? Math.PI / 2 : 0, 0], scale: [1, 1.4, 1], vary: 0.2 });
}

/** El hito: la campana partida, del tamaño de una montaña. */
export function greatBell(g: Geo, rng: Rng): void {
  const profile: [number, number][] = [[2, 74], [16, 72], [26, 62], [31, 40], [38, 18], [52, -2], [58, -14], [54, -18]];
  g.lathe(profile, 22, PAL.bronzeDark, { at: [0, -8, -175], rot: [0.1, 0.3, -0.13], vary: 0.3 });
  for (const [r, y] of [[31.5, 41], [39, 17], [57, -11]] as const) {
    g.torus(r, 1.3, 22, PAL.patina, { at: [y * 0.13, y - 8, -175 + y * 0.1], rot: [Math.PI / 2 + 0.1, 0.13, 0], vary: 0.3 });
  }
  // Grieta de luz.
  let x = 4;
  let y = 56;
  while (y > -16) {
    const nx = x + rng.range(-5.5, 4.5);
    const ny = y - rng.range(5, 9);
    const len = Math.hypot(nx - x, ny - y);
    const r = 30 + Math.max(0, 40 - y) * 0.55;
    g.box(1.4 + rng.next() * 2.4, len + 1.2, 2, PAL.coral, {
      at: [(x + nx) / 2, (y + ny) / 2, -175 + r], rot: [0, 0, Math.atan2(nx - x, -(ny - y))], glow: 3.4,
    });
    x = nx;
    y = ny;
  }
}

/** Una aguja del horizonte. */
export function spire(g: Geo, rng: Rng, px: number, pz: number): void {
  const h = rng.range(24, 78);
  const w = rng.range(3, 8);
  const top = rng.range(-6, 40);
  g.cyl(w * 0.5, w, h, 6, PAL.indigoMid, { at: [px, top - h / 2, pz], rot: [rng.range(-0.1, 0.1), rng.range(0, 3), rng.range(-0.1, 0.1)], vary: 0.2 });
  g.cone(w * 0.8, w * 2.4, 6, PAL.indigo, { at: [px, top + w, pz], rot: [rng.range(-0.2, 0.2), 0, rng.range(-0.2, 0.2)], vary: 0.2 });
  if (rng.next() < 0.5) g.box(0.8, 2.4, 0.8, PAL.coral, { at: [px, top - 5, pz], scale: [w * 1.25, 1, w * 1.25], glow: 1.1 });
}

/** Luz del juego: principal fría desde atrás y contra coral desde la campana. Siempre la misma cantidad de luces. */
export function lighting(root: Object3D): { sun: DirectionalLight; back: DirectionalLight; glow: PointLight } {
  root.add(new HemisphereLight(0x9ba2ff, 0x3a2440, 1.35));
  const sun = new DirectionalLight(0xc9d2ff, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -20;
  cam.right = cam.top = 20;
  cam.near = 1;
  cam.far = 70;
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.07;
  root.add(sun, sun.target);
  const back = new DirectionalLight(0xff7d5e, 1.7);
  back.position.set(4, 9, -30);
  root.add(back);
  const glow = new PointLight(0xff6b55, 60, 26, 1.7);
  root.add(glow);
  return { sun, back, glow };
}
/** La sombra sigue al jugador en pasos de texel para que no hierva. */
export function followSun(sun: DirectionalLight, focus: Vector3): void {
  const step = 40 / 2048;
  const x = Math.round(focus.x / step) * step;
  const z = Math.round(focus.z / step) * step;
  sun.position.set(x - 13, focus.y + 28, z + 9);
  sun.target.position.set(x, focus.y, z);
}

/** Cascotes detenidos en el aire. */
export const rockGeos = () => ({
  a: new Geo().ico(0.6, 0, PAL.stone, { scale: [1, 0.7, 1.2], vary: 0.2 }).build(),
  b: new Geo().cyl(0.7, 0.75, 1.5, 8, PAL.stoneLight, { vary: 0.2 }).build(),
  c: new Geo().lathe([[1.3, 0], [1.5, -0.8], [1.9, -1.4]], 5, PAL.bronze, { vary: 0.25 }).build(),
});

/** La Sala de pruebas: geometría estática fundida en pocas mallas, cielo, luces y el hito del horizonte. */
export class Scenery implements Stage {
  readonly sun: DirectionalLight;
  private readonly floaters: { m: Matrix4; k: 'a' | 'b' | 'c' }[] = [];
  private readonly rocks: Batches<'a' | 'b' | 'c'>;
  private readonly glowLight: PointLight;

  private readonly scene = new Group();

  constructor(parent: Object3D, level: LevelDef) {
    const { scene } = this;
    parent.add(scene);
    const rng = new Rng(42);
    const mat = stylized({ instanced: false, rim: 0.12, roughness: 0.88 });
    const g = new Geo();

    for (const s of level.solids) {
      if (s.kind === 'box') masonry(g, s);
      else if (s.r > 10) this.plaza(g, s.r, rng);
      else pillar(g, s);
    }
    for (const a of level.anchors ?? []) hookRing(g, a);
    const ground = new Mesh(g.build(), mat);
    ground.receiveShadow = true;
    ground.castShadow = true;
    scene.add(ground);

    const far = new Mesh(this.horizon(rng), stylized({ instanced: false, rim: 0.05, roughness: 0.95, haze: 0.34 }));
    far.frustumCulled = false;
    scene.add(far);
    scene.add(skyDome());

    // Cascotes detenidos en plena caída: el instante congelado de esta región.
    this.rocks = new Batches(scene, rockGeos(), stylized({ instanced: true, rim: 0.3 }), 60);
    for (let i = 0; i < 46; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(17, 44);
      const p = new Vector3(Math.sin(a) * r, r < 27 ? rng.range(7, 16) : rng.range(-7, 15), Math.cos(a) * r);
      const s = rng.range(0.5, 1.7);
      const q = new Quaternion().setFromEuler(new Euler(rng.range(0, 6), rng.range(0, 6), rng.range(0, 6)));
      this.floaters.push({ m: new Matrix4().compose(p, q, new Vector3(s, s, s)), k: rng.pick(['a', 'a', 'b', 'c'] as const) });
    }

    const { sun, glow } = lighting(scene);
    this.sun = sun;
    this.glowLight = glow;
    // Alta: a la altura del cuerpo quemaba la silueta de quien peleara en el centro.
    glow.position.set(0, 5, 0);
  }

  dispose(): void {
    disposeScene(this.scene);
    this.scene.removeFromParent();
  }
  onEvent(): void {}

  /** Suelo de losas en anillos, como la esfera de un reloj partido. */
  private plaza(g: Geo, R: number, rng: Rng): void {
    const rings = [0, 3.2, 7, 11.5, 16, 20.5, 24, R];
    for (let k = 0; k < rings.length - 1; k++) {
      const r0 = rings[k]!;
      const r1 = rings[k + 1]!;
      const n = k === 0 ? 1 : 6 + k * 6;
      for (let i = 0; i < n; i++) {
        const gap = 0.05 / Math.max(r0, 1);
        const a0 = (i / n) * Math.PI * 2 + gap + k * 0.13;
        const a1 = ((i + 1) / n) * Math.PI * 2 - gap + k * 0.13;
        const seg = k === 0 ? 24 : 3;
        const shade = PAL.stoneDark.clone().lerp(PAL.stone, rng.range(0.05, 0.6));
        this.slab(g, r0 + 0.05, r1 - 0.05, a0, a1, seg, shade, -rng.range(0, 0.035));
      }
    }
    g.cyl(R, R * 0.86, 3, 48, PAL.indigo, { at: [0, -1.62, 0], vary: 0.2 });
    g.cone(R * 0.86, 22, 11, PAL.indigo, { at: [0, -14, 0], rot: [Math.PI, 0, 0], vary: 0.3 });
    // Horas marcadas en bronce y grieta coral que apunta a la campana.
    for (let h = 0; h < 12; h++) {
      const a = (h / 12) * Math.PI * 2;
      const big = h % 3 === 0;
      g.box(big ? 0.5 : 0.24, 0.03, big ? 2 : 1.2, PAL.bronze, { at: [Math.sin(a) * 13.7, 0.012, Math.cos(a) * 13.7], rot: [0, a, 0], vary: 0.2 });
    }
    let x = 0.4;
    let z = 2.6;
    while (z > -26) {
      const nx = x + rng.range(-0.9, 0.9) - x * 0.12;
      const nz = z - rng.range(0.8, 1.7);
      const len = Math.hypot(nx - x, nz - z);
      const w = 0.05 + 0.1 * rng.next() + Math.max(0, -z) * 0.004;
      g.box(w, 0.025, len + 0.04, PAL.coral, { at: [(x + nx) / 2, 0.012, (z + nz) / 2], rot: [0, Math.atan2(nx - x, nz - z), 0], glow: 1.5 });
      x = nx;
      z = nz;
    }
  }

  private slab(g: Geo, r0: number, r1: number, a0: number, a1: number, seg: number, c: typeof PAL.stone, y: number): void {
    for (let i = 0; i < seg; i++) {
      const t0 = a0 + ((a1 - a0) * i) / seg;
      const t1 = a0 + ((a1 - a0) * (i + 1)) / seg;
      const mid = (t0 + t1) / 2;
      const depth = r1 - r0;
      const w0 = 2 * r0 * Math.tan((t1 - t0) / 2);
      const w1 = 2 * r1 * Math.tan((t1 - t0) / 2);
      // Trapecio plano: caja de 4 lados con distinto ancho por dentro y por fuera.
      g.add(trapezoid(w0, w1, depth), c, { at: [Math.sin(mid) * r0, y, Math.cos(mid) * r0], rot: [0, mid, 0], vary: 0.02 });
    }
  }

  /** Hito: la campana partida, visible desde cualquier punto. Detrás, agujas del campanario. */
  private horizon(rng: Rng) {
    const g = new Geo();
    greatBell(g, rng);
    for (let i = 0; i < 34; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(60, 150);
      const px = Math.sin(a) * r;
      const pz = Math.cos(a) * r;
      if (pz < -30 && Math.abs(px) < 46) continue;
      spire(g, rng, px, pz);
    }
    return g.build();
  }

  update(focus: Vector3, now: number): void {
    followSun(this.sun, focus);
    this.glowLight.intensity = 46 + Math.sin(now * 1.3) * 9;
    for (const f of this.floaters) this.rocks.push(f.k, f.m);
    this.rocks.flush();
  }
}

export function trapezoid(w0: number, w1: number, d: number): BufferGeometry {
  const a = w0 / 2;
  const b = w1 / 2;
  const h = -0.3;
  const v = [
    [-a, 0, 0], [-b, 0, d], [b, 0, d], [-a, 0, 0], [b, 0, d], [a, 0, 0],
    [-b, 0, d], [-b, h, d], [b, h, d], [-b, 0, d], [b, h, d], [b, 0, d],
    [-a, 0, 0], [-a, h, 0], [-b, h, d], [-a, 0, 0], [-b, h, d], [-b, 0, d],
    [b, 0, d], [b, h, d], [a, h, 0], [b, 0, d], [a, h, 0], [a, 0, 0],
  ].flat();
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(v.length), 3));
  return g;
}

/** Bóveda del cielo con la atmósfera común. */
export function skyDome(): Mesh {
  const m = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: fogUniforms,
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `${ATMOSPHERE_GLSL}
varying vec3 vD;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void main(){
  vec3 d = normalize(vD);
  vec3 c = atmosphere(d);
  vec2 g = vec2(atan(d.x, d.z) * 46.0, d.y * 62.0);
  vec2 id = floor(g); vec2 f = fract(g) - 0.5;
  float s = step(0.965, h(id)) * smoothstep(0.16, 0.0, length(f - (vec2(h(id + 3.0), h(id + 7.0)) - 0.5) * 0.6)) * smoothstep(0.12, 0.5, d.y);
  gl_FragColor = vec4(c + vec3(0.7, 0.75, 1.0) * s * 0.7, 1.0);
}`,
  });
  const sky = new Mesh(new SphereGeometry(1, 32, 20), m);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}
