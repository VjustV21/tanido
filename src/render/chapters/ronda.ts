import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, LineSegments, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3, Vector4, type Object3D } from 'three';
import { clamp, damp, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import type { RondaRun } from '../../sim/chapters/ronda';
import type { SimEvent } from '../../sim/events';
import { CASINO, HOTEL, TEJADO } from '../../sim/level/ronda';
import type { BoxSolid, LevelDef, Mover, RegionDef } from '../../sim/level/types';
import type { Simulation } from '../../sim/sim';
import { Geo, builtOf, flatOf } from '../geo';
import { fogUniforms } from '../materials';
import { NIGHT } from '../world/looks';
import { ChapterStage, c, type Air } from './stage';

/** Pizarra, adoquín y revoque frío; lo único caliente son los faroles y las ventanas. */
const CITY = {
  paving: c('#5c6480'), kerb: c('#7b829c'), wallA: c('#4c4a6e'), wallB: c('#3d4c6c'), wallC: c('#5a4260'), wallD: c('#38506a'), trim: c('#8a8caa'), trimDark: c('#33344e'), slate: c('#333a56'), slateDark: c('#242a42'),
  iron: c('#2b2d3c'), brass: c('#c09a5a'), pane: c('#121726'), shutter: c('#3a4460'), lit: c('#ffc27a'), white: c('#fff0d8'), violet: c('#9a78ff'), red: c('#ff4d5e'), teal: c('#58e0d0'),
  carpet: c('#6a1f3a'), felt: c('#1f6a50'), wood: c('#6a4634'), woodDark: c('#432e2a'), panel: c('#4a2434'), sheet: c('#c9cfe6'), sheetB: c('#8f9cc8'), rope: c('#8a8070'), card: c('#f4eee0'), hull: c('#3f3a4c'), dial: c('#ffe9c0'),
};
builtOf('stone', CITY.paving, CITY.kerb, CITY.trim);
builtOf('wood', CITY.wood, CITY.woodDark, CITY.hull);
builtOf('bronze', CITY.iron, CITY.brass);
flatOf(...(['wallA', 'wallB', 'wallC', 'wallD', 'trimDark', 'slate', 'slateDark', 'pane', 'shutter', 'lit', 'white', 'violet', 'red', 'teal', 'carpet', 'felt', 'panel', 'sheet', 'sheetB', 'rope', 'card', 'dial'] as const).map((k) => CITY[k]));

const RAIN: Air = { far: c('#232a4c'), low: c('#10142a'), glow: c('#6a5cc0').multiplyScalar(0.18) };
const ROOFS: Air = { far: c('#2c3158'), low: c('#141830'), glow: c('#8f7ae0').multiplyScalar(0.22) };
const INSIDE: Air = { far: c('#3a1a2c'), low: c('#180a16'), glow: c('#ff9a5a').multiplyScalar(0.18) };
const TWELVE: Air = { far: c('#2a1f55'), low: c('#120d2b'), glow: c('#8f6bff').multiplyScalar(0.36) };
const CLEAR: Air = { far: c('#33457a'), low: c('#1a2448'), glow: c('#ffd9a0').multiplyScalar(0.3) };

type Bit = 'farol' | 'llama' | 'ventana' | 'onda' | 'gota' | 'chispa' | 'candil' | 'aqui' | 'carta' | 'paraguas' | 'hora' | 'minuto' | 'veleta' | 'rayo' | 'corro';
const fine = { bevel: 0.012, crease: 0.7, wear: 0.15 };

function bits(): Record<Bit, BufferGeometry> {
  const lantern = (g: Geo, y: number, k = 1): Geo => {
    g.lathe([[0.03, 0], [0.13 * k, 0.05], [0.05, 0.08]], 6, CITY.iron, { at: [0, y, 0] }).cone(0.24 * k, 0.2 * k, 6, CITY.iron, { at: [0, y + 0.62 * k, 0] }).ico(0.045, 1, CITY.brass, { at: [0, y + 0.76 * k, 0] });
    for (let i = 0; i < 6; i++) g.cyl(0.012, 0.012, 0.46 * k, 4, CITY.iron, { at: [Math.sin((i / 6) * 6.283) * 0.16 * k, y + 0.3 * k, Math.cos((i / 6) * 6.283) * 0.16 * k] });
    return g;
  };
  const post = new Geo(fine).lathe([[0, 0.3], [0.13, 0.28], [0.2, 0.1], [0.24, 0]], 12, CITY.iron).cyl(0.05, 0.085, 3.7, 10, CITY.iron, { at: [0, 2, 0] });
  for (const y of [0.9, 2.4, 3.7]) post.torus(0.075, 0.022, 12, CITY.iron, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
  post.box(0.9, 0.035, 0.035, CITY.iron, { at: [0, 3.35, 0] });
  lantern(post, 3.85, 1.15);
  const stand = (on: boolean): BufferGeometry => {
    const g = lantern(new Geo(fine).lathe([[0, 0.14], [0.14, 0.12], [0.2, 0]], 10, CITY.iron).cyl(0.03, 0.04, 0.9, 8, CITY.iron, { at: [0, 0.5, 0] }), 0.95, 0.9);
    g.ico(0.11, 1, on ? CITY.violet : CITY.lit, { at: [0, 1.22, 0], scale: [1, 1.4, 1], glow: on ? 2.2 : 0.4 });
    if (on) g.torus(0.55, 0.016, 30, CITY.violet, { at: [0, 0.07, 0], rot: [Math.PI / 2, 0, 0], glow: 1.2 });
    return g.build(true);
  };
  const brolly = new Geo(fine).cyl(0.018, 0.018, 1.15, 6, CITY.iron, { at: [0, 0.5, 0] });
  for (let i = 0; i < 8; i++) brolly.cone(0.9, 0.42, 8, i % 2 ? CITY.trimDark : CITY.wallC, { at: [0, 0.98 - i * 0.001, 0], rot: [0, i * 0.001, 0] });
  const hand = (l: number, w: number): BufferGeometry => new Geo().box(w, l, 0.08, CITY.slateDark, { at: [0, l / 2 - 0.3, 0] }).cone(w * 1.1, 0.5, 4, CITY.slateDark, { at: [0, l - 0.1, 0], scale: [1, 1, 0.4] }).build(true);
  return {
    farol: post.build(true), llama: new Geo().ico(0.14, 1, CITY.lit, { at: [0, 4.2, 0], scale: [1, 1.5, 1], glow: 2.6 }).build(true),
    ventana: new Geo().box(1, 1, 0.03, CITY.lit, { glow: 0.95 }).box(0.06, 1, 0.05, CITY.iron).box(1, 0.05, 0.05, CITY.iron, { at: [0, 0.12, 0] }).build(true),
    onda: new Geo().torus(0.2, 0.008, 14, CITY.sheetB, { rot: [Math.PI / 2, 0, 0] }).build(true), gota: new Geo().ico(0.03, 0, CITY.sheet, { glow: 0.4 }).build(true),
    chispa: new Geo().ico(0.05, 0, CITY.violet, { scale: [0.6, 2.4, 0.6], glow: 2 }).build(true),
    candil: stand(false), aqui: stand(true),
    carta: new Geo().box(0.3, 0.44, 0.008, CITY.card).box(0.09, 0.09, 0.012, CITY.red, { rot: [0, 0, Math.PI / 4] }).build(true),
    paraguas: brolly.build(true), hora: hand(1.75, 0.3), minuto: hand(2.6, 0.2),
    veleta: new Geo(fine).cyl(0.03, 0.04, 1.8, 6, CITY.iron, { at: [0, 0.9, 0] }).box(1.3, 0.04, 0.04, CITY.iron, { at: [0, 1.5, 0] }).cone(0.12, 0.32, 4, CITY.brass, { at: [0.75, 1.5, 0], rot: [0, 0, -Math.PI / 2] }).box(0.34, 0.3, 0.02, CITY.brass, { at: [-0.6, 1.5, 0] }).build(true),
    rayo: new Geo().box(1, 0.012, 0.05, CITY.violet, { glow: 1.8 }).build(true),
    corro: new Geo().torus(1, 0.02, 44, CITY.white, { rot: [Math.PI / 2, 0, 0], glow: 0.75 }).build(true),
  };
}

const LIGHTS = 10;
/** Suelo mojado: devuelve cada luz alargada y rota por el adoquín; en los charcos, casi entera. */
function wetness(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { uL: { value: Array.from({ length: LIGHTS }, () => new Vector4()) }, uC: { value: Array.from({ length: LIGHTS }, () => new Color(0, 0, 0)) }, uT: { value: 0 }, uWet: { value: 1 }, uSky: { value: c('#5a62a0') } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW; uniform vec4 uL[${LIGHTS}]; uniform vec3 uC[${LIGHTS}]; uniform float uT; uniform float uWet; uniform vec3 uSky;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec3 v = vW - cameraPosition; float far = length(v); v /= far;
  float pool = smoothstep(0.52, 0.66, n(vW.xz * 0.33) * 0.7 + n(vW.xz * 0.9) * 0.3);
  vec2 bump = vec2(n(vW.xz * 5.0) - 0.5, n(vW.zx * 5.0 + 9.0) - 0.5) * 0.24 + vec2(n(vW.xz * 17.0) - 0.5, n(vW.zx * 17.0) - 0.5) * 0.1;
  vec2 rip = vec2(sin(vW.x * 9.0 + uT * 7.0) , sin(vW.z * 8.0 - uT * 6.0)) * 0.012 * uWet;
  vec3 N = normalize(vec3(mix(bump, rip, pool), 1.0).xzy);
  vec3 r = reflect(v, N);
  float sharp = mix(26.0, 160.0, pool);
  vec3 o = uSky * pow(1.0 - abs(v.y), 3.0) * mix(0.03, 0.16, pool);
  for (int i = 0; i < ${LIGHTS}; i++) {
    if (uL[i].w <= 0.0) continue;
    vec3 d = uL[i].xyz - vW; float l = length(d);
    o += uC[i] * uL[i].w * pow(max(0.0, dot(r, d / l)), sharp) * mix(0.3, 1.5, pool) / (1.0 + l * 0.12);
  }
  gl_FragColor = vec4(o * exp(-far * 0.028), 1.0);
}`,
  });
}
const DROPS = 1500;
const COVER = [new Vector4(26, 48, -71.4, -52.6), new Vector4(18.2, 26, -65.6, -58.4), new Vector4(9.6, 20.4, -126.6, -117.4)];
/** Lluvia alrededor de la cámara. No cae bajo techo. */
function rain(): LineSegments<BufferGeometry, ShaderMaterial> {
  const at = new Float32Array(DROPS * 6);
  const end = new Float32Array(DROPS * 2);
  const rng = new Rng(77);
  for (let i = 0; i < DROPS; i++) {
    const [x, y, z] = [rng.next(), rng.next(), rng.next()];
    at.set([x, y, z, x, y, z], i * 6);
    end.set([0, 1], i * 2);
  }
  const g = new BufferGeometry().setAttribute('position', new BufferAttribute(at, 3)).setAttribute('end', new BufferAttribute(end, 1));
  const mat = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uT: { value: 0 }, uK: { value: 1 }, uAt: { value: new Vector3() }, uBox: { value: COVER } },
    vertexShader: `attribute float end; uniform float uT; uniform float uK; uniform vec3 uAt; uniform vec4 uBox[3]; varying float vA;
void main(){
  vec3 size = vec3(26.0, 15.0, 26.0);
  vec3 p = position * size; p.y -= uT * (17.0 + position.x * 6.0);
  p = mod(p - uAt, size) + uAt - size * vec3(0.5, 0.36, 0.5);
  float under = 0.0;
  for (int i = 0; i < 3; i++) if (p.x > uBox[i].x && p.x < uBox[i].y && p.z > uBox[i].z && p.z < uBox[i].w) under = 1.0;
  p += vec3(0.03, 0.62, 0.05) * end;
  vA = (1.0 - under) * uK * step(position.z, uK) * mix(0.34, 0.05, end);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(vec3(0.6, 0.68, 1.0) * vA, 1.0); }',
  });
  const l = new LineSegments(g, mat);
  l.frustumCulled = false;
  return l;
}
/** El temple: un círculo a los pies que se va cerrando. */
function calm(): Mesh<PlaneGeometry, ShaderMaterial> {
  const m = new Mesh(new PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uK: { value: 0 }, uFull: { value: 0 }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vP; uniform float uK; uniform float uFull; uniform float uT;
void main(){
  float r = length(vP); float a = abs(atan(vP.x, vP.y)) / 3.14159;
  float line = smoothstep(0.045, 0.0, abs(r - 1.0)); float thin = smoothstep(0.018, 0.0, abs(r - 0.86));
  float on = step(1.0 - uK, a);
  float halo = smoothstep(0.35, 0.0, abs(r - 1.0)) * 0.25;
  vec3 tone = mix(vec3(0.56, 0.42, 1.0), vec3(1.0, 0.93, 1.2), uFull);
  gl_FragColor = vec4(tone * ((line * 1.05 + halo) * on * (0.55 + 0.6 * uFull + 0.25 * uFull * sin(uT * 5.0)) + thin * 0.4 * uFull + line * 0.1 * step(0.01, uK)), 1.0);
}`,
  }));
  m.frustumCulled = false;
  return m;
}

interface Pane { x: number; y: number; z: number; yaw: number; w: number; h: number; at: number }
/** Una ciudad sin nadie. Cada hora ganada enciende algo; a la una, todo. */
export class RondaScenery extends ChapterStage<Bit> {
  private readonly wet = wetness();
  private readonly rain = rain();
  private readonly sky = new Mesh(new SphereGeometry(170, 20, 12), new MeshBasicMaterial({ side: BackSide, fog: false, depthWrite: false }));
  private readonly ring = calm();
  private readonly panes: Pane[] = [];
  private readonly posts: readonly (readonly [number, number, number])[] = [
    [-4.6, 4, 6], [4.6, 4, -1], [-4.6, 4, -33], [4.6, 4, -38], [-5.3, 4, -12], [5.3, 4, -26],
    [-12, 4, -50], [12, 4, -50], [-12, 4, -74.6], [12, 4, -74.6], [-25.8, 4, -57], [-25.8, 4, -67], [-57.4, 4.6, -57.8], [-57.4, 4.6, -66.2], [6.9, 9, -102.4], [23.1, 9, -102.4],
  ];
  private readonly wetTops: { x: number; y: number; z: number; w: number; d: number }[] = [];
  private hour = 7;
  private dry = 0;
  private roof = 0;
  private full = 0;
  private shown = 0;
  private flashK = 0;
  private done = false;
  private lights = 0;

  constructor(parent: Object3D, level: LevelDef, def: RegionDef, sim: Simulation) {
    super(parent, level, def, {
      look: NIGHT, density: 0.017, rim: c('#6a62b8'), edge: 0.1, lamps: 6,
      hemi: [0x8f9ce0, 0x2a2840, 0.95], sun: [0xa9b8ff, 0.95], fill: [0x8f6bff, 0.4],
    });
    const rng = new Rng(1207);
    for (const s of level.solids) if (s.kind === 'box') this.solid(s, rng);
    this.tower();
    this.canal(rng);
    this.casino(rng);
    this.hotel();
    this.roofs(rng);
    this.skyline(rng);
    for (const [x, y, z] of this.posts) this.glows.push({ x, y: y + 4.1, z, tone: CITY.lit, power: 26, dist: 15, flick: 0.08 });
    this.finish(bits(), (d, g) => this.mover(d, g), 420);
    for (const o of this.wetTops) {
      const m = new Mesh(new PlaneGeometry(o.w, o.d).rotateX(-Math.PI / 2), this.wet);
      m.position.set(o.x, o.y + 0.012, o.z);
      m.renderOrder = 2;
      this.root.add(m);
    }
    this.sky.renderOrder = -1;
    this.root.add(this.rain, this.ring, this.sky);
    this.ring.renderOrder = 3;
    this.panes.forEach((p, i) => (p.at = i % 11 < 5 ? (i % 11) + 1 : 6));
    this.hour = 7 + (sim.region!.own as RondaRun).hours;
    if (sim.region!.progress.done) (this.done = true, this.dry = 1, this.hour = 13);
  }

  // --- Obra -------------------------------------------------------------------

  private solid(s: BoxSolid, rng: Rng): void {
    if (s.bare) return;
    const [x, y, z] = s.c;
    const [hx, hy, hz] = s.h;
    const g = this.cell(x, z);
    const top = y + hy;
    if (s.surface === 'madera') return this.planks(g, x, top, z, hx, hz, hy);
    if (s.surface === 'losa') return this.ground(g, s, rng);
    if (x > 25.5 || z < -118.5) return this.panel(g, s);
    this.facade(g, s, rng);
  }
  private ground(g: Geo, s: BoxSolid, rng: Rng): void {
    const [x, y, z] = s.c;
    const [hx, hy, hz] = s.h;
    const top = y + hy;
    const inside = x > 26 || z < -118.5;
    const high = top > 12;
    if (high) return this.building(g, x, top, z, hx, hz, rng);
    g.box(hx * 2, hy * 2, hz * 2, inside ? CITY.woodDark : CITY.paving, { at: [x, y, z], vary: 0.05 });
    if (inside) {
      g.box(hx * 2 - 1.4, 0.02, hz * 2 - 1.4, CITY.carpet, { at: [x, top + 0.005, z] });
      return;
    }
    this.wetTops.push({ x, y: top, z, w: hx * 2, d: hz * 2 });
    // Adoquín: hiladas a rompejunta, solo donde se pisa de cerca.
    if (hx > 2 && hz > 2) for (let i = 0; i < Math.min(260, hx * hz * 0.7); i++) {
      const [w, d] = [rng.range(0.4, 0.8), rng.range(0.3, 0.5)];
      g.box(w, 0.03, d, i % 4 ? CITY.paving : CITY.kerb, { at: [x + rng.range(-hx + 0.5, hx - 0.5), top - 0.004, z + rng.range(-hz + 0.4, hz - 0.4)], vary: 0.16 });
    }
    // Bordillo.
    for (const e of [-1, 1]) g.box(hx * 2 + 0.04, 0.16, 0.24, CITY.kerb, { at: [x, top - 0.06, z + e * (hz - 0.1)], vary: 0.08 }).box(0.24, 0.16, hz * 2 + 0.04, CITY.kerb, { at: [x + e * (hx - 0.1), top - 0.06, z], vary: 0.08 });
  }
  /** Una manzana entera por debajo de una azotea. */
  private building(g: Geo, x: number, top: number, z: number, hx: number, hz: number, rng: Rng): void {
    g.box(hx * 2, top - 0.2, hz * 2, CITY.wallB, { at: [x, (top - 0.2) / 2, z] }).box(hx * 2 + 0.5, 0.3, hz * 2 + 0.5, CITY.trim, { at: [x, top - 0.35, z] });
    g.box(hx * 2 - 0.1, 0.22, hz * 2 - 0.1, CITY.slate, { at: [x, top - 0.11, z] });
    for (let i = -Math.floor(hx / 1.1); i <= hx / 1.1; i++) g.box(0.05, 0.02, hz * 2 - 0.4, CITY.slateDark, { at: [x + i * 1.1, top + 0.004, z] });
    for (let i = -Math.floor(hz / 1.6); i <= hz / 1.6; i++) g.box(hx * 2 - 0.4, 0.018, 0.05, CITY.slateDark, { at: [x, top + 0.004, z + i * 1.6] });
    this.wetTops.push({ x, y: top, z, w: hx * 2, d: hz * 2 });
    for (const e of [-1, 1]) this.windows(g, x, 2, z + e * hz, hx, top - 3, e > 0 ? 0 : Math.PI, rng);
  }
  private facade(g: Geo, s: BoxSolid, rng: Rng): void {
    const [x, y, z] = s.c;
    const [hx, hy, hz] = s.h;
    const tower = Math.abs(x) < 1 && z < -78 && z > -84;
    const tone = tower ? CITY.wallB : [CITY.wallA, CITY.wallB, CITY.wallC, CITY.wallD][Math.abs(Math.round(x * 3 + z)) % 4]!;
    const base = y - hy;
    const long = hx > hz;
    const len = Math.max(hx, hz);
    // Las casas tienen fondo y no acaban todas a la misma altura.
    const n = Math.max(1, Math.round(len / 5.5));
    for (let i = 0; i < n; i++) {
      const k = -len + ((i + 0.5) * len * 2) / n;
      const h = hy * 2 - (n > 1 ? (i * 7 % 3) * 1.2 : 0);
      const w = (len * 2) / n;
      const t = n > 1 ? [CITY.wallA, CITY.wallD, CITY.wallC, CITY.wallB][(i + Math.abs(Math.round(x))) % 4]! : tone;
      const [px, pz] = long ? [x + k, z] : [x, z + k];
      g.box(long ? w : hx * 2, h, long ? hz * 2 : w, t, { at: [px, base + h / 2, pz], vary: 0.03 });
      if (tower || len < 2) continue;
      g.box(long ? w + 0.1 : hx * 2 + 0.7, 0.3, long ? hz * 2 + 0.7 : w + 0.1, CITY.trim, { at: [px, base + h - 0.2, pz], vary: 0.05 });
      g.box(long ? w - 0.2 : hx * 2 - 0.1, 1.1, long ? hz * 2 - 0.1 : w - 0.2, CITY.slate, { at: [px, base + h + 0.4, pz] });
      if (i % 2 === 0) g.box(0.7, 1.9, 0.7, CITY.wallC, { at: [px + 0.2, base + h + 1.4, pz + 0.3] }).box(0.86, 0.16, 0.86, CITY.trimDark, { at: [px + 0.2, base + h + 2.4, pz + 0.3] });
      for (const e of [-1, 1]) {
        const [fx, fz] = long ? [px, z + e * hz] : [x + e * hx, pz];
        const yaw = long ? (e > 0 ? 0 : Math.PI) : e > 0 ? Math.PI / 2 : -Math.PI / 2;
        // Solo la cara que da a donde se anda.
        const inward = long ? (z > -50 ? e < 0 : z > -60 ? e < 0 : e > 0) : x < 0 ? e > 0 : e < 0;
        if (!inward && !(Math.abs(x) > 5 && Math.abs(x) < 7 && z < -84)) continue;
        this.shop(g, fx, base, fz, w, yaw, rng);
        this.windows(g, fx, base + 3.6, fz, w / 2, h - 5, yaw, rng);
      }
    }
  }
  /** Bajo cerrado: escaparate con la persiana echada y su portal. */
  private shop(g: Geo, x: number, y: number, z: number, w: number, yaw: number, rng: Rng): void {
    const [sn, cs] = [Math.sin(yaw), Math.cos(yaw)];
    const at = (k: number, h: number, out: number): [number, number, number] => [x + k * cs + out * sn, y + h, z - k * sn + out * cs];
    const rot: [number, number, number] = [0, yaw, 0];
    g.box(w - 0.1, 0.5, 0.12, CITY.trimDark, { at: at(0, 0.25, 0.05), rot }).box(w, 0.2, 0.26, CITY.trim, { at: at(0, 3.25, 0.06), rot });
    if (w < 3) return;
    const door = rng.next() < 0.5 ? -1 : 1;
    const dk = door * (w / 2 - 1);
    g.box(1.3, 2.7, 0.1, CITY.trim, { at: at(dk, 1.35, 0.04), rot }).box(1, 2.45, 0.12, rng.next() < 0.5 ? CITY.woodDark : CITY.shutter, { at: at(dk, 1.23, 0.06), rot }).ico(0.05, 1, CITY.brass, { at: at(dk + 0.35, 1.15, 0.14) });
    const sw = w - 2.6;
    if (sw < 1) return;
    const sk = -door * 0.85;
    g.box(sw + 0.24, 2.5, 0.08, CITY.trim, { at: at(sk, 1.6, 0.03), rot });
    for (let i = 0; i < 9; i++) g.box(sw, 0.2, 0.1, CITY.shutter, { at: at(sk, 0.62 + i * 0.235, 0.05), rot: [0.18, yaw, 0], vary: 0.1 });
    if (rng.next() < 0.6) for (let i = 0; i < 6; i++) g.box(sw / 6, 0.05, 1.1, i % 2 ? CITY.wallC : CITY.sheetB, { at: at(sk + (i - 2.5) * (sw / 6), 2.85, 0.5), rot: [0.42, yaw, 0] });
  }
  private windows(g: Geo, x: number, y: number, z: number, half: number, tall: number, yaw: number, rng: Rng): void {
    const [sn, cs] = [Math.sin(yaw), Math.cos(yaw)];
    const cols = Math.max(1, Math.floor((half * 2) / 1.9));
    const rows = Math.floor(tall / 2.9);
    const rot: [number, number, number] = [0, yaw, 0];
    for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
      const k = (i - (cols - 1) / 2) * ((half * 2) / cols);
      const at = (o: number, h: number, out: number): [number, number, number] => [x + (k + o) * cs + out * sn, y + r * 2.9 + 1.15 + h, z - (k + o) * sn + out * cs];
      g.box(1.02, 1.78, 0.09, CITY.trim, { at: at(0, 0, 0.02), rot, vary: 0.05 }).box(0.8, 1.55, 0.1, CITY.pane, { at: at(0, 0, 0.03), rot }).box(1.2, 0.1, 0.26, CITY.trim, { at: at(0, -0.93, 0.1), rot });
      const p = at(0, 0, 0.09);
      if (rng.next() < 0.42) for (const e of [-1, 1]) g.box(0.4, 1.6, 0.07, CITY.shutter, { at: at(e * 0.72, 0, 0.06), rot, vary: 0.1 });
      if (r === 0 && rng.next() < 0.3) for (let b = -3; b <= 3; b++) g.box(0.03, 0.7, 0.03, CITY.iron, { at: at(b * 0.18, -0.6, 0.42), rot }).box(0.2, 0.05, 0.05, CITY.iron, { at: at(b * 0.18, -0.26, 0.42), rot });
      this.panes.push({ x: p[0], y: p[1], z: p[2], yaw, w: 0.78, h: 1.5, at: 6 });
    }
  }
  /** Pared de dentro: friso, tapiz y molduras. */
  private panel(g: Geo, s: BoxSolid): void {
    const [x, y, z] = s.c;
    const [hx, hy, hz] = s.h;
    const base = y - hy;
    const long = hx > hz;
    const len = Math.max(hx, hz);
    g.box(hx * 2, hy * 2, hz * 2, CITY.panel, { at: [x, y, z] });
    for (const e of [-1, 1]) {
      const at = (k: number, h: number, out: number): [number, number, number] => (long ? [x + k, base + h, z + e * (hz + out)] : [x + e * (hx + out), base + h, z + k]);
      const size = (w: number, h: number, t: number): [number, number, number] => (long ? [w, h, t] : [t, h, w]);
      g.box(...size(len * 2, 1.3, 0.1), CITY.wood, { at: at(0, 0.65, 0.03) }).box(...size(len * 2, 0.08, 0.18), CITY.brass, { at: at(0, 1.34, 0.05) }).box(...size(len * 2, 0.12, 0.16), CITY.brass, { at: at(0, 5.4, 0.05) });
      for (let k = -len + 1.4; k < len - 0.6; k += 2.8) g.box(...size(0.3, 4, 0.12), CITY.woodDark, { at: at(k, 3.35, 0.04) });
    }
  }
  private planks(g: Geo, x: number, top: number, z: number, hx: number, hz: number, hy: number): void {
    // Las del agua son barcas; las del patio, toldos; las altas, techos.
    if (x < -28) {
      g.box(hx * 2, 0.12, hz * 2, CITY.wood, { at: [x, top - 0.06, z] }).lathe([[0, -1.3], [1.3, -1.2], [1.9, -0.5], [2.15, 0]], 14, CITY.hull, { at: [x, top - 0.05, z], scale: [1, 1, 1.35] }).torus(2.12, 0.09, 24, CITY.trim, { at: [x, top - 0.02, z], rot: [Math.PI / 2, 0, 0], scale: [1, 1.35, 1] });
      for (let i = -3; i <= 3; i++) g.box(hx * 2 - 0.1, 0.03, 0.05, CITY.woodDark, { at: [x, top + 0.005, z + i * 0.5] });
      g.cyl(0.04, 0.05, 2.6, 7, CITY.wood, { at: [x - 1.6, top + 1.1, z + 1.7] }).ico(0.12, 1, CITY.lit, { at: [x - 1.6, top + 2.45, z + 1.7], glow: 1.8 });
      this.glows.push({ x: x - 1.6, y: top + 2.4, z: z + 1.7, tone: CITY.lit, power: 9, dist: 9, flick: 0.2 });
      return;
    }
    if (x < -6) {
      for (let i = 0; i < 7; i++) g.box((hx * 2) / 7, 0.1, hz * 2, i % 2 ? CITY.sheetB : CITY.wallC, { at: [x + (i - 3) * ((hx * 2) / 7), top - 0.05, z] }).box((hx * 2) / 7 - 0.02, 0.3, 0.05, i % 2 ? CITY.sheetB : CITY.wallC, { at: [x + (i - 3) * ((hx * 2) / 7), top - 0.24, z + hz] });
      for (const e of [-1, 1]) g.box(0.07, 0.07, hz * 2, CITY.iron, { at: [x + e * hx * 0.9, top - 0.16, z] }).cyl(0.03, 0.03, 1.4, 5, CITY.iron, { at: [x + e * hx * 0.9, top - 0.7, z - hz + 0.3], rot: [0.7, 0, 0] });
      return;
    }
    g.box(hx * 2, hy * 2, hz * 2, CITY.woodDark, { at: [x, top - hy, z] });
  }

  private tower(): void {
    const g = this.cell(0, -80);
    const z = -79;
    for (const e of [-1, 1]) g.box(1, 30, 0.7, CITY.trim, { at: [e * 6.2, 19, z + 0.15], vary: 0.05 });
    for (const y of [10.4, 15, 24.6, 33.6]) g.box(14.4, 0.5, 1.1, CITY.trim, { at: [0, y, z + 0.2] });
    g.box(5, 5.4, 0.5, CITY.trim, { at: [0, 6.7, z] }).box(3.8, 4.8, 0.6, CITY.woodDark, { at: [0, 6.4, z + 0.05] }).box(0.1, 4.8, 0.7, CITY.iron, { at: [0, 6.4, z + 0.05] });
    for (const y of [5, 6.4, 7.8]) g.box(3.8, 0.12, 0.68, CITY.brass, { at: [0, y, z + 0.05] });
    // La esfera.
    g.cyl(3.9, 3.9, 0.5, 40, CITY.trimDark, { at: [0, 19.8, z + 0.2], rot: [Math.PI / 2, 0, 0] }).torus(3.7, 0.24, 44, CITY.brass, { at: [0, 19.8, z + 0.5] }).cyl(3.45, 3.45, 0.1, 40, CITY.dial, { at: [0, 19.8, z + 0.48], rot: [Math.PI / 2, 0, 0], glow: 0.62 });
    for (let i = 0; i < 12; i++) g.box(i % 3 ? 0.14 : 0.26, i % 3 ? 0.5 : 0.85, 0.08, CITY.slateDark, { at: [Math.sin((i / 12) * 6.283) * 2.9, 19.8 + Math.cos((i / 12) * 6.283) * 2.9, z + 0.58], rot: [0, 0, (-i / 12) * 6.283] });
    this.glows.push({ x: 0, y: 19.8, z: z + 2, tone: CITY.dial, power: 60, dist: 26 });
    for (const e of [-1, 1]) for (let i = 0; i < 4; i++) g.box(1.1, 3.4, 0.2, CITY.pane, { at: [e * (3.2 + (i % 2) * 1.6), i < 2 ? 12.6 : 28.6, z - 0.02] }).box(1.4, 0.2, 0.4, CITY.trim, { at: [e * (3.2 + (i % 2) * 1.6), i < 2 ? 10.8 : 26.8, z + 0.05] });
    g.cone(8.4, 9, 4, CITY.slate, { at: [0, 38.4, -81.6], rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.5] }).cyl(0.06, 0.1, 4, 6, CITY.brass, { at: [0, 44, -81.6] });
    // Rosa de los vientos en el suelo de la plaza.
    for (let i = 0; i < 8; i++) g.box(i % 2 ? 0.5 : 0.9, 0.02, i % 2 ? 3 : 5, i % 2 ? CITY.trimDark : CITY.kerb, { at: [Math.sin((i * Math.PI) / 4) * 2.6, 4.012, -62 + Math.cos((i * Math.PI) / 4) * 2.6], rot: [0, (i * Math.PI) / 4, 0] });
    for (const r of [6, 6.5, 13]) g.torus(r, 0.05, 60, CITY.brass, { at: [0, 4.0, -62], rot: [Math.PI / 2, 0, 0] });
  }
  private canal(rng: Rng): void {
    const g = this.cell(-44, -62);
    // Agua negra, quieta.
    g.box(44, 0.4, 110, CITY.pane, { at: [-44, 1.5, -62] });
    this.wetTops.push({ x: -44, y: 1.72, z: -62, w: 44, d: 110 });
    // El puente: pretiles de hierro y dos arcos.
    for (const e of [-1, 1]) {
      const z = -62 + e * 3.25;
      g.box(18, 0.12, 0.16, CITY.iron, { at: [-47, 5.7, z] }).box(18, 0.1, 0.1, CITY.iron, { at: [-47, 4.8, z] });
      for (let i = -14; i <= 14; i++) g.box(0.04, 0.9, 0.04, CITY.iron, { at: [-47 + i * 0.63, 5.2, z] });
      for (let i = -2; i <= 2; i++) g.box(0.4, 1.3, 0.4, CITY.trim, { at: [-47 + i * 4.4, 5.15, z] }).ico(0.24, 1, CITY.trim, { at: [-47 + i * 4.4, 5.95, z] });
      for (const s of [-1, 1]) g.torus(3.8, 0.4, 26, CITY.trim, { at: [-47 + s * 4.4, 1.6, z - e * 0.2], scale: [1, 0.62, 1] });
    }
    for (const x of [-55.6, -47, -38.6]) g.box(1.3, 4, 6, CITY.wallB, { at: [x, 2.2, -62] });
    // Casas al otro lado del agua, y amarres.
    for (const e of [-1, 1]) for (let i = 0; i < 5; i++) {
      const [w, h, x, z] = [8, rng.range(9, 15), -30 - i * 7.6, -62 + e * rng.range(25, 28)];
      g.box(w, h, 8, [CITY.wallA, CITY.wallD, CITY.wallC][i % 3]!, { at: [x, 1.6 + h / 2, z + e * 4] }).box(w + 0.4, 0.3, 8.6, CITY.trim, { at: [x, 1.6 + h, z + e * 4] }).box(w - 0.4, 1.6, 7.4, CITY.slate, { at: [x, 2.4 + h, z + e * 4] });
      this.windows(g, x, 3.4, z, w / 2, h - 3, e > 0 ? Math.PI : 0, rng);
    }
    for (let i = 0; i < 8; i++) g.cyl(0.13, 0.16, 3.4, 7, CITY.wood, { at: [-28.4 - i * 0.3, 2.6, i % 2 ? -54 + i * 0.7 : -71 - i * 0.5], rot: [0.05, 0, 0.04] });
  }
  private casino(rng: Rng): void {
    const g = this.cell(CASINO.x, CASINO.z);
    g.box(CASINO.hx * 2 + 2, 0.4, CASINO.hz * 2 + 2, CITY.woodDark, { at: [CASINO.x, 12.6, CASINO.z] });
    for (let i = -2; i <= 2; i++) g.box(0.4, 0.5, 20, CITY.wood, { at: [CASINO.x + i * 4.4, 12.2, CASINO.z] });
    for (const [x, z] of [[31.4, -56.6], [43, -56.4], [31.4, -67.6], [43, -67.4]] as const) {
      g.lathe([[0, 0], [0.7, 0.02], [0.3, 0.18], [0.24, 0.7], [0.5, 0.82]], 14, CITY.wood, { at: [x, 4, z] }).cyl(1.42, 1.36, 0.16, 30, CITY.wood, { at: [x, 4.92, z] }).cyl(1.24, 1.24, 0.03, 30, CITY.felt, { at: [x, 5.01, z] }).torus(1.38, 0.05, 32, CITY.brass, { at: [x, 4.98, z], rot: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 6; i++) g.box(0.2, 0.012, 0.29, CITY.card, { at: [x + rng.range(-0.8, 0.8), 5.035, z + rng.range(-0.8, 0.8)], rot: [0, rng.range(0, 3), 0] });
      for (let i = 0; i < 4; i++) g.cyl(0.08, 0.08, rng.range(0.06, 0.26), 12, i % 2 ? CITY.red : CITY.brass, { at: [x + rng.range(-0.7, 0.7), 5.1, z + rng.range(-0.7, 0.7)] });
      // La lámpara, baja, sobre el tapete.
      g.cyl(0.02, 0.02, 4.4, 5, CITY.iron, { at: [x, 10.4, z] }).lathe([[0.1, 0.5], [0.24, 0.42], [0.72, 0.06], [0.74, 0]], 22, CITY.felt, { at: [x, 7.8, z] }).torus(0.74, 0.025, 24, CITY.brass, { at: [x, 7.8, z], rot: [Math.PI / 2, 0, 0] }).ico(0.15, 1, CITY.lit, { at: [x, 7.9, z], glow: 2.4 });
      this.glows.push({ x, y: 7.5, z, tone: CITY.lit, power: 24, dist: 12 });
    }
    // Tragaperras contra la pared del fondo.
    for (let i = 0; i < 7; i++) {
      const z = -69.4 + i * 2.5;
      g.box(0.8, 1.9, 1.1, i % 2 ? CITY.carpet : CITY.wallC, { at: [47.4, 4.95, z] }).box(0.1, 0.5, 0.8, CITY.dial, { at: [46.96, 5.3, z], glow: 0.7 }).box(0.12, 0.14, 0.9, CITY.red, { at: [46.96, 5.75, z], glow: 1.3 }).cyl(0.03, 0.03, 0.7, 6, CITY.brass, { at: [47.2, 5.3, z + 0.64] }).ico(0.08, 1, CITY.red, { at: [47.2, 5.7, z + 0.64] });
      for (let k = -1; k <= 1; k++) g.box(0.04, 0.24, 0.05, CITY.carpet, { at: [46.9, 5.3, z + k * 0.25] });
    }
    this.glows.push({ x: 46, y: 6, z: -62, tone: CITY.red, power: 5, dist: 9 });
    // El rótulo: un as de copas de neón sobre la boca de la plaza.
    const s = this.cell(17, -63);
    s.box(0.3, 3.8, 3.2, CITY.trimDark, { at: [16.9, 11.2, -63] }).torus(0.8, 0.07, 22, CITY.red, { at: [16.66, 12, -63], rot: [0, Math.PI / 2, 0], scale: [1, 0.8, 1], glow: 2 }).box(0.09, 1.1, 0.09, CITY.red, { at: [16.66, 10.8, -63], glow: 2 }).box(0.09, 0.1, 1.2, CITY.red, { at: [16.66, 10.2, -63], glow: 2 }).ico(0.16, 1, CITY.lit, { at: [16.62, 12, -63], glow: 2.4 });
    this.glows.push({ x: 16, y: 11, z: -63, tone: CITY.red, power: 22, dist: 13, flick: 0.3 });
  }
  private hotel(): void {
    const g = this.cell(HOTEL.x, HOTEL.z);
    // Letras de neón: H O T E L.
    const y = 20.4;
    const z = -116.6;
    const bar = (x: number, dy: number, w: number, h: number): unknown => g.box(w, h, 0.1, CITY.teal, { at: [HOTEL.x + x, y + dy, z], glow: 1.7 });
    g.box(10.6, 2.9, 0.3, CITY.trimDark, { at: [HOTEL.x, y, z - 0.3] });
    for (const k of [-4.4, -3.4]) bar(k, 0, 0.14, 2);
    bar(-3.9, 0, 1, 0.14);
    for (const k of [-2.4, -1.4]) bar(k, 0, 0.14, 2);
    for (const k of [-1, 1]) bar(-1.9, k * 0.95, 1, 0.14);
    bar(0, 0.95, 1.2, 0.14), bar(0, 0, 0.14, 2);
    bar(1.4, 0, 0.14, 2), bar(1.9, 0.95, 1, 0.14), bar(1.8, 0, 0.8, 0.14), bar(1.9, -0.95, 1, 0.14);
    bar(3.4, 0, 0.14, 2), bar(3.9, -0.95, 1, 0.14);
    this.glows.push({ x: HOTEL.x, y: 19, z: -114.5, tone: CITY.teal, power: 40, dist: 18, flick: 0.14 });
    g.box(7.4, 0.3, 3, CITY.trimDark, { at: [HOTEL.x, 14, -115.8] }).box(7.6, 0.14, 0.1, CITY.lit, { at: [HOTEL.x, 13.9, -114.3], glow: 1.6 });
    g.box(3.4, 0.03, 16, CITY.carpet, { at: [HOTEL.x, 9.02, HOTEL.z] });
    for (const e of [-1, 1]) {
      g.cyl(0.05, 0.05, 1, 8, CITY.brass, { at: [HOTEL.x + e * 1.9, 9.5, -103] }).ico(0.09, 1, CITY.brass, { at: [HOTEL.x + e * 1.9, 10.05, -103] });
      g.lathe([[0, 0], [0.5, 0.02], [0.62, 0.6], [0.7, 0.9]], 12, CITY.trim, { at: [HOTEL.x + e * 7.4, 9, -115.6] });
      for (let i = 0; i < 5; i++) g.ico(0.55 - i * 0.07, 1, CITY.wallD, { at: [HOTEL.x + e * 7.4, 10.2 + i * 0.5, -115.6] });
    }
    // La recepción: mostrador, campanilla y quinientas llaves colgadas.
    g.box(6, 1.1, 0.9, CITY.wood, { at: [HOTEL.x, 9.55, -125] }).box(6.2, 0.08, 1.1, CITY.brass, { at: [HOTEL.x, 10.12, -125] }).box(7, 3, 0.2, CITY.woodDark, { at: [HOTEL.x, 11.9, -126.3] });
    for (let i = 0; i < 48; i++) g.box(0.06, 0.2, 0.05, CITY.brass, { at: [HOTEL.x - 3 + (i % 12) * 0.545, 13 - Math.floor(i / 12) * 0.68, -126.15] });
    g.cyl(0.02, 0.02, 1.6, 5, CITY.brass, { at: [HOTEL.x, 15.2, -122] }).ico(0.3, 1, CITY.lit, { at: [HOTEL.x, 14.3, -122], glow: 1.9 });
    this.glows.push({ x: HOTEL.x, y: 13.6, z: -122, tone: CITY.lit, power: 24, dist: 13 });
  }
  private roofs(rng: Rng): void {
    const g = this.cell(TEJADO.x, TEJADO.z);
    const [x, y, z] = [TEJADO.x, TEJADO.y, TEJADO.z];
    // Pretil, chimeneas, antenas y un depósito: todo por fuera de donde se pelea.
    for (const e of [-1, 1]) g.box(0.4, 0.9, 17.4, CITY.wallC, { at: [x + e * 9.1, y + 0.4, z] });
    g.box(18.4, 0.9, 0.4, CITY.wallC, { at: [x, y + 0.4, z - 8.8] });
    for (const [dx, dz, h] of [[-10.6, 4, 3], [-10.8, -4, 4.2], [10.8, -2, 3.4], [3, -10.6, 3.6]] as const) {
      g.box(1.5, 14 + h, 1.5, CITY.wallC, { at: [x + dx, y - 7 + h / 2, z + dz] }).box(1.8, 0.24, 1.8, CITY.trim, { at: [x + dx, y + h, z + dz] });
      for (const s of [-1, 1]) g.cyl(0.17, 0.2, 0.7, 9, CITY.trimDark, { at: [x + dx + s * 0.35, y + h + 0.4, z + dz] });
    }
    for (let i = 0; i < 7; i++) {
      const [ax, az] = [x - 12 + i * 4 + rng.range(-1, 1), z - 12 - rng.range(0, 5)];
      g.cyl(0.03, 0.04, 6, 5, CITY.iron, { at: [ax, y + 2, az] });
      for (let k = 0; k < 3; k++) g.box(1.6 - k * 0.4, 0.03, 0.03, CITY.iron, { at: [ax, y + 4.8 - k * 0.4, az] });
    }
    g.cyl(2.2, 2.2, 3.4, 18, CITY.wood, { at: [x + 14, y + 4.6, z - 8] }).cone(2.5, 1.5, 18, CITY.slate, { at: [x + 14, y + 7.1, z - 8] });
    for (let i = 0; i < 4; i++) g.cyl(0.1, 0.1, 16, 6, CITY.iron, { at: [x + 14 + (i % 2 ? 1.5 : -1.5), y - 5, z - 8 + (i < 2 ? 1.5 : -1.5)] });
    this.glows.push({ x: x - 8, y: y + 2.6, z: z - 7.6, tone: CITY.violet, power: 30, dist: 17 }, { x: x + 8, y: y + 2.6, z: z + 5, tone: CITY.lit, power: 14, dist: 11 }, { x: -13, y: 14.4, z: -100, tone: CITY.lit, power: 14, dist: 10 });
    for (const [gx, gy, gz, t] of [[x - 8.6, y + 1.2, z - 8.2, CITY.violet], [x + 8.6, y + 1.2, z + 5, CITY.lit], [-14.6, 13.4, -100, CITY.lit]] as const) g.box(0.1, 1, 0.1, CITY.iron, { at: [gx, gy - 0.3, gz] }).ico(0.2, 1, t, { at: [gx, gy + 0.3, gz], glow: 2 });
    // Claraboya encendida en la primera azotea.
    g.box(1.4, 0.7, 2.2, CITY.iron, { at: [-15, 12.9, -105] }).box(1.2, 0.72, 2, CITY.lit, { at: [-15, 12.93, -105], glow: 0.7 });
  }
  /** Manzanas de fondo: bultos con ventanas dibujadas. */
  private skyline(rng: Rng): void {
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2;
      const r = rng.range(74, 96);
      const [x, z] = [-6 + Math.sin(a) * r, -66 + Math.cos(a) * r];
      const [w, h, d] = [rng.range(8, 15), rng.range(16, 42), rng.range(8, 13)];
      const g = this.cell(x, z);
      g.box(w, h, d, [CITY.wallA, CITY.wallB, CITY.slate][i % 3]!, { at: [x, h / 2, z] });
      if (i % 3 === 0) g.cone(w * 0.6, 6, 4, CITY.slate, { at: [x, h + 3, z], rot: [0, Math.PI / 4, 0] });
      else g.box(w * 0.4, 3, d * 0.4, CITY.slateDark, { at: [x, h + 1.4, z] });
      const yaw = Math.atan2(-6 - x, -66 - z);
      for (let k = 0; k < 5; k++) this.panes.push({ x: x + Math.sin(yaw) * (Math.max(w, d) * 0.72) + Math.cos(yaw) * rng.range(-3, 3), y: rng.range(8, h - 2), z: z + Math.cos(yaw) * (Math.max(w, d) * 0.72) - Math.sin(yaw) * rng.range(-3, 3), yaw, w: 1.1, h: 1.5, at: 6 });
    }
  }
  private mover(d: Mover, g: Geo): void {
    const [hx, hy, hz] = (d.solid as BoxSolid).h;
    const along = hx > hz;
    const len = Math.max(hx, hz);
    const size = (w: number, h: number, t: number): [number, number, number] => (along ? [w, h, t] : [t, h, w]);
    const at = (k: number, y: number): [number, number, number] => (along ? [k, y, 0] : [0, y, k]);
    if (d.look === 'persiana') {
      for (let y = -hy + 0.12; y < hy; y += 0.24) g.box(...size(len * 2, 0.2, 0.14), CITY.shutter, { at: at(0, y), vary: 0.12 });
      g.box(...size(len * 2, 0.16, 0.3), CITY.brass, { at: at(0, -hy + 0.08) });
      return;
    }
    if (d.look === 'niebla') {
      // Un tendedero con la ropa puesta.
      const y = -hy + 2.9;
      g.box(...size(len * 2, 0.03, 0.03), CITY.rope, { at: at(0, y) });
      for (let i = 0; i < 6; i++) g.box(...size(1.36, 2.3 - (i % 3) * 0.3, 0.05), i % 2 ? CITY.sheet : CITY.sheetB, { at: at(-len + 0.8 + i * 1.52, y - 1.15 + (i % 3) * 0.15), rot: along ? [(i % 2 ? 1 : -1) * 0.05, 0, 0] : [0, 0, 0.05] });
      return;
    }
    for (let k = -len + 0.2; k < len; k += 0.34) g.cyl(0.035, 0.035, hy * 2 - 0.3, 6, CITY.iron, { at: at(k, -0.1) }).cone(0.075, 0.3, 4, CITY.brass, { at: at(k, hy - 0.12) });
    for (const y of [-hy + 0.35, hy - 0.7, hy - 0.95]) g.box(...size(len * 2, 0.09, 0.1), CITY.iron, { at: at(0, y) });
    for (let k = -len + 0.9; k < len; k += 1.36) g.torus(0.3, 0.03, 16, CITY.iron, { at: at(k, 0), rot: [0, along ? 0 : Math.PI / 2, 0] });
  }

  // --- En marcha --------------------------------------------------------------

  override onEvent(e: SimEvent): void {
    if (e.type === 'regionDone') this.done = true;
    if (e.type !== 'temple') return;
    const n = { lleno: 6, hueco: 8, respuesta: 26, prisa: 3, amago: 5, nadie: 14, hora: 0 }[e.what];
    for (let i = 0; i < n; i++) this.puff('chispa', e.pos, e.what === 'respuesta' ? 6 : 1.8, { g: e.what === 'nadie' ? -2 : 3, up: 1.1, life: 0.7, s: 1, spread: 0.5 });
    if (e.what === 'respuesta') this.flashK = 1;
  }

  protected draw(focus: Vector3, now: number, sim: Simulation, _alpha: number, dt: number): void {
    const run = sim.region!;
    const own = run.own as RondaRun;
    const { player: p } = sim;
    this.dry = damp(this.dry, this.done ? 1 : 0, 0.5, dt);
    this.flashK = damp(this.flashK, 0, 5, dt);
    const inside = clamp((focus.x - 25.4) / 2.4, 0, 1) || clamp((-117.4 - focus.z) / 1.6, 0, 1) * Number(focus.x > 5);
    this.roof = damp(this.roof, inside, 4, dt);
    const late = run.boss.stage !== 'dormido' && !this.done ? 1 : 0;
    if (this.roof > 0.02) this.air(focus.y > 11 ? ROOFS : RAIN, INSIDE, this.roof);
    else if (this.dry > 0.01) this.air(TWELVE, CLEAR, this.dry);
    else this.air(focus.y > 11 ? ROOFS : RAIN, TWELVE, late);
    this.sky.position.copy(focus);
    this.sky.material.color.copy(fogUniforms.uFogFar.value).multiplyScalar(0.8);
    fogUniforms.uDensity.value = lerp(lerp(0.017, 0.012, this.dry), 0.008, this.roof);
    this.sun.intensity = lerp(lerp(0.95, 1.5, this.dry), 0.5, this.roof);
    this.sun.color.setHex(this.roof > 0.5 ? 0xffc890 : 0xa9b8ff);
    this.hemi.intensity = 0.95 + this.dry * 0.25 + this.flashK * 0.4;
    this.fill.intensity = (0.4 + late * 0.5) * (1 - this.dry * 0.6);
    // Lluvia, charcos y salpicaduras.
    const u = this.rain.material.uniforms;
    u['uT']!.value = now;
    u['uK']!.value = 1 - this.dry;
    (u['uAt']!.value as Vector3).copy(focus);
    this.rain.visible = this.dry < 0.98;
    this.wetten(focus, now);
    if (!this.roof && dt > 0) for (let i = 0; i < 2; i++) if (Math.random() < 0.8 * (1 - this.dry)) {
      const [x, z] = [focus.x + (Math.random() - 0.5) * 14, focus.z - Math.random() * 13 + 4];
      const hit = sim.physics.raycast(x, focus.y + 3, z, 0, -1, 0, 7);
      if (hit) this.puff('onda', { x, y: focus.y + 3 - hit.dist + 0.03, z }, 0, { g: 0, up: 0, life: 0.45, s: 1, spread: 0, dir: { x: 0, y: 0, z: 0 } });
    }

    for (const [x, y, z] of this.posts) if (Math.abs(z - focus.z) < 60) {
      this.put('farol', x, y, z);
      this.put('llama', x, y, z, 0, now, 0, 1, Math.sin(now * 11 + x * 3) * 0.12);
    }
    // Las ventanas se van encendiendo con las horas; a la una, todas.
    const hours = this.done ? 1 + this.dry * 6 : own.hours;
    for (const [i, o] of this.panes.entries()) {
      if (o.at > hours + (this.done ? (i % 9) * 0.02 : 0) || (o.at <= 5 && i % 3)) if (!this.done || this.dry * 60 < i % 53) continue;
      if (Math.hypot(o.x - focus.x, o.z - focus.z) > 100) continue;
      this.put('ventana', o.x, o.y, o.z, 0, o.yaw, 0, [o.w, o.h, 1]);
    }
    this.clock(own, now, dt);
    this.temple(own, sim, now, dt);
    this.put('paraguas', 12, 4.35, -50, 0.5, 0.6, 0.35);
    this.put('veleta', -21, 13, -129, 0, 0.4 + Math.sin(now * 0.3) * 0.02);
    if (focus.x > 20) for (let i = 0; i < 9; i++) this.put('carta', CASINO.x + Math.sin(i * 2.4 + now * 0.05) * 7, 8.6 + Math.sin(now * 0.7 + i) * 0.4, CASINO.z + Math.cos(i * 1.7 + now * 0.04) * 6, now * 0.4 + i, i, 0.4);
    for (const q of this.def.checkpoints) if (Math.abs(q.z - focus.z) < 50) this.put(q.id === run.progress.checkpoint ? 'aqui' : 'candil', q.x - 1.7 * Math.cos(q.yaw), q.y - 0.05, q.z + 1.7 * Math.sin(q.yaw));
    if (p.alive && late && Math.random() < dt * 16) this.puff('chispa', { x: Math.random() * 26 - 13, y: 4.1, z: -62 + Math.random() * 26 - 13 }, 1.1, { g: -1.4, up: 1, life: 1.6, s: 0.6 });
  }
  private clock(own: RondaRun, now: number, dt: number): void {
    const to = this.done ? 13 : 7 + own.hours;
    this.hour = damp(this.hour, to, 1.6, dt);
    const tick = Math.abs(to - this.hour) < 0.01 ? 0 : Math.sin(now * 30) * 0.01;
    this.put('hora', 0, 19.8, -78.32, 0, 0, -(this.hour / 12) * Math.PI * 2 + tick);
    this.put('minuto', 0, 19.8, -78.24, 0, 0, -this.hour * Math.PI * 2 + tick);
  }
  private temple(own: RondaRun, sim: Simulation, now: number, dt: number): void {
    const { player: p } = sim;
    this.shown = damp(this.shown, own.temple, 14, dt);
    this.full = damp(this.full, own.temple >= 1 ? 1 : 0, 12, dt);
    this.ring.visible = this.shown > 0.02 && p.alive;
    this.ring.position.set(p.pos.x, p.pos.y + 0.03, p.pos.z);
    this.ring.rotation.y = p.yaw;
    const u = this.ring.material.uniforms;
    u['uK']!.value = this.shown;
    u['uFull']!.value = this.full;
    u['uT']!.value = now;
    // El hueco: un aro que se le cierra encima al rival. Mientras dure, toca responder.
    const r = own.rival;
    if (r && own.ready) {
      const k = clamp((own.chance - sim.tick) / 114, 0, 1);
      this.put('corro', r.pos.x, r.pos.y + 0.05, r.pos.z, 0, 0, 0, r.radius + 0.35 + k * 1.2);
    }
  }
  /** Las luces que se ven en el suelo: las diez más cercanas. */
  private wetten(focus: Vector3, now: number): void {
    const u = this.wet.uniforms;
    u['uT']!.value = now;
    u['uWet']!.value = 1 - this.dry;
    if (this.lights-- > 0) return;
    this.lights = 12;
    const near = this.glows.map((g) => ({ g, d: Math.hypot(g.x - focus.x, (g.y - focus.y) * 0.5, g.z - focus.z) })).sort((a, b) => a.d - b.d);
    for (let i = 0; i < LIGHTS; i++) {
      const g = near[i]!.g;
      (u['uL']!.value as Vector4[])[i]!.set(g.x, g.y, g.z, Math.min(2.2, g.power / 14));
      (u['uC']!.value as Color[])[i]!.copy(g.tone);
    }
  }
}
