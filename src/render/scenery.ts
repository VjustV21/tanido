import {
  BackSide,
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
import type { LevelDef } from '../sim/level/types';
import type { SimEvent } from '../sim/events';
import type { Simulation } from '../sim/sim';
import { Batches } from './batch';
import { disposeScene } from './dispose';
import { Geo, type Finish } from './geo';
import { ATMOSPHERE_GLSL, fogUniforms } from './materials';
import { rock } from './world/generators';
import { WorldKit } from './world/kit';
import { FINISH, HORIZON, LOOSE, ROOM, type StageLook } from './world/looks';
import { worldMaterial } from './world/material';
import { PAL } from './palette';

/** El decorado de un nivel. La partida solo conoce esto: hay uno para la sala y otro para la región. */
export interface Stage {
  readonly sun: DirectionalLight;
  onEvent(e: SimEvent): void;
  update(focus: Vector3, now: number, sim: Simulation, alpha: number, dt: number): void;
  dispose(): void;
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

/** Luz del juego: principal cálida desde atrás, relleno frío del cielo y contra coral desde la campana. Siempre la misma cantidad de luces. */
export function lighting(root: Object3D): { sun: DirectionalLight; back: DirectionalLight; glow: PointLight } {
  root.add(new HemisphereLight(0x8499ff, 0x33254a, 1.2));
  const sun = new DirectionalLight(0xffe3c2, 2.45);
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
export const rockGeos = (f: Finish) => ({
  a: new Geo(f).add(rock(new Rng(9), 0.09), PAL.stone, { scale: [0.62, 0.55, 0.75], vary: 0.1 }).build(true),
  b: new Geo(f).cyl(0.7, 0.75, 1.5, 8, PAL.stoneLight, { vary: 0.2 }).build(true),
  c: new Geo(f).lathe([[1.3, 0], [1.5, -0.8], [1.9, -1.4]], 5, PAL.bronze, { vary: 0.25 }).build(true),
});

/** La Sala de pruebas y las arenas de «Sin Campana»: geometría fundida en pocas mallas, cielo, luces y el hito del horizonte. */
export class Scenery implements Stage {
  readonly sun: DirectionalLight;
  private readonly floaters: { m: Matrix4; k: 'a' | 'b' | 'c' }[] = [];
  private readonly rocks: Batches<'a' | 'b' | 'c'>;
  private readonly glowLight: PointLight;

  private readonly kit: WorldKit;
  private readonly scene = new Group();

  /** La niebla que había antes de entrar: se devuelve al salir. */
  private readonly prior = { far: fogUniforms.uFogFar.value.clone(), low: fogUniforms.uFogLow.value.clone(), glow: fogUniforms.uFogGlow.value.clone() };

  constructor(parent: Object3D, level: LevelDef, look: StageLook = { world: ROOM }) {
    const { scene } = this;
    if (look.air) (fogUniforms.uFogFar.value.copy(look.air.far), fogUniforms.uFogLow.value.copy(look.air.low), fogUniforms.uFogGlow.value.copy(look.air.glow));
    parent.add(scene);
    const rng = new Rng(42);
    const mat = worldMaterial(look.world);
    const kit = (this.kit = new WorldKit(look.world));
    const g = new Geo(FINISH);

    for (const s of level.solids) {
      if (s.kind === 'box') kit.wall(g, s);
      else if (s.r > 10) this.plaza(g, s.r, rng, kit);
      else kit.pillar(g, s);
    }
    for (const a of level.anchors ?? []) hookRing(g, a);
    const ground = new Mesh(g.build(true), mat);
    kit.mount(scene, mat);
    ground.receiveShadow = true;
    ground.castShadow = true;
    scene.add(ground);

    const far = new Mesh(this.horizon(rng), worldMaterial(HORIZON, { rim: 0.05, haze: 0.34 }));
    far.frustumCulled = false;
    scene.add(far);
    scene.add(skyDome());

    // Cascotes detenidos en plena caída: el instante congelado de esta región.
    this.rocks = new Batches(scene, rockGeos(FINISH), worldMaterial(LOOSE, { instanced: true, rim: 0.3, local: true }), 60);
    for (let i = 0; i < 46; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(17, 44);
      const p = new Vector3(Math.sin(a) * r, r < 27 ? rng.range(7, 16) : rng.range(-7, 15), Math.cos(a) * r);
      const s = rng.range(0.5, 1.7);
      const q = new Quaternion().setFromEuler(new Euler(rng.range(0, 6), rng.range(0, 6), rng.range(0, 6)));
      this.floaters.push({ m: new Matrix4().compose(p, q, new Vector3(s, s, s)), k: rng.pick(['a', 'a', 'b', 'c'] as const) });
    }

    const { sun, glow } = lighting(scene);
    if (look.sun) sun.color.copy(look.sun);
    this.sun = sun;
    this.glowLight = glow;
    // Alta: a la altura del cuerpo quemaba la silueta de quien peleara en el centro.
    glow.position.set(0, 5, 0);
  }

  dispose(): void {
    fogUniforms.uFogFar.value.copy(this.prior.far);
    fogUniforms.uFogLow.value.copy(this.prior.low);
    fogUniforms.uFogGlow.value.copy(this.prior.glow);
    this.kit.dispose();
    disposeScene(this.scene);
    this.scene.removeFromParent();
  }
  onEvent(): void {}

  /** Suelo de losas en anillos, como la esfera de un reloj partido. */
  private plaza(g: Geo, R: number, rng: Rng, kit: WorldKit): void {
    const rings = [0, 3.2, 7, 11.5, 16, 20.5, 24, R];
    kit.disc(g, 0, 0, 0, rings, (k) => 4 + k * 6);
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
    return g.build(true);
  }

  update(focus: Vector3, now: number): void {
    followSun(this.sun, focus);
    this.glowLight.intensity = 46 + Math.sin(now * 1.3) * 9;
    for (const f of this.floaters) this.rocks.push(f.k, f.m);
    this.rocks.flush();
  }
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
