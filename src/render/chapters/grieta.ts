import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, LineSegments, Mesh, ShaderMaterial, SphereGeometry, Vector3, type Object3D } from 'three';
import { clamp, damp, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import type { GrietaRun } from '../../sim/chapters/grieta';
import type { SimEvent } from '../../sim/events';
import { CAMPANA, CAMPO, GRIETA_DEF } from '../../sim/level/grieta';
import type { BoxSolid, LevelDef, Mover, RegionDef } from '../../sim/level/types';
import type { Simulation } from '../../sim/sim';
import { Geo, builtOf, flatOf } from '../geo';
import { RUPTURE } from '../world/looks';
import { Folk, type Person } from './folk';
import { ChapterStage, c, crag, type Air } from './stage';

/** Piedra parda, bronce al rojo y un cielo que se abre. Parado el tiempo, plata. */
const TOWER = {
  stone: c('#8c7a80'), stoneDark: c('#5a4c5c'), stoneLight: c('#ab979a'), brick: c('#8a5a52'), wallA: c('#6b4a58'), wallB: c('#57486a'), wallC: c('#7a5650'), beam: c('#4c362f'), tile: c('#9a4a3c'), tileDark: c('#743630'),
  bronze: c('#b98348'), bronzeDark: c('#6e4b34'), bell: c('#98866c'), iron: c('#38303c'), pane: c('#1d1522'), lit: c('#ffb066'), hot: c('#ff7048'), white: c('#fff0dc'), silver: c('#bfe0ff'), blue: c('#5f9cff'), roof: c('#3a2c44'),
};
builtOf('stone', TOWER.stone, TOWER.stoneDark, TOWER.stoneLight, TOWER.brick, TOWER.tile, TOWER.tileDark);
builtOf('wood', TOWER.beam);
builtOf('bronze', TOWER.bronze, TOWER.bronzeDark, TOWER.bell, TOWER.iron);
flatOf(TOWER.wallA, TOWER.wallB, TOWER.wallC, TOWER.pane, TOWER.lit, TOWER.hot, TOWER.white, TOWER.silver, TOWER.blue, TOWER.roof);

const BURN: Air = { far: c('#50364f'), low: c('#2b1430'), glow: c('#ff8a62').multiplyScalar(0.36) };
const HOLD: Air = { far: c('#2c4a86'), low: c('#101c42'), glow: c('#9cc8ff').multiplyScalar(0.34) };
const DAWN: Air = { far: c('#4c4f8a'), low: c('#22244e'), glow: c('#ffc79a').multiplyScalar(0.3) };
const SUN_RUN = c('#ffcaa6');
const SUN_HOLD = c('#b8d6ff');
const SKY_RUN = c('#d6aeb4');
const SKY_HOLD = c('#8db4ff');

type Bit = 'cascote' | 'trozo' | 'badajo' | 'granbadajo' | 'teja' | 'onda' | 'muro' | 'lasca' | 'ascua' | 'chispa' | 'polvo' | 'aro' | 'candil' | 'aqui' | 'tajo' | 'engranaje' | 'marca' | 'pavesa';
const fine = { bevel: 0.012, crease: 0.7, wear: 0.15 };

function bits(): Record<Bit, BufferGeometry> {
  const clapper = (k: number): BufferGeometry => {
    const g = new Geo({ bevel: 0.02, crease: 0.9, wear: 0.2 });
    g.lathe([[0, -1.9 * k], [0.5 * k, -1.82 * k], [0.95 * k, -1.4 * k], [1.36 * k, -0.5 * k], [1.4 * k, 0], [1.16 * k, 0.7 * k], [0.6 * k, 1.3 * k], [0.3 * k, 1.9 * k], [0.24 * k, 2.6 * k]], 26, TOWER.bronze, { vary: 0.05 });
    g.torus(1.38 * k, 0.09 * k, 30, TOWER.bronzeDark, { at: [0, -0.1 * k, 0], rot: [Math.PI / 2, 0, 0] }).torus(1.02 * k, 0.05 * k, 26, TOWER.hot, { at: [0, -1.32 * k, 0], rot: [Math.PI / 2, 0, 0], glow: 1.2 });
    g.cyl(0.17 * k, 0.2 * k, 14.6, 10, TOWER.bronzeDark, { at: [0, 2.2 * k + 7.3, 0] });
    for (let y = 4; y < 17; y += 3) g.torus(0.24 * k, 0.06 * k, 12, TOWER.bronze, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
    return g.torus(0.4 * k, 0.12 * k, 16, TOWER.iron, { at: [0, 17, 0], rot: [0, Math.PI / 2, 0] }).build(true);
  };
  const stand = (on: boolean): BufferGeometry => {
    const g = new Geo(fine).lathe([[0, 0.14], [0.16, 0.12], [0.22, 0]], 10, TOWER.bronzeDark).cyl(0.03, 0.05, 0.9, 8, TOWER.bronze, { at: [0, 0.5, 0] });
    g.shell([[0.02, 0.32], [0.09, 0.28], [0.13, 0.1], [0.2, 0], [0.19, -0.02], [0.11, 0.1]], 18, TOWER.bronze, {}, { at: [0, 1.05, 0] }).ico(on ? 0.1 : 0.06, 1, on ? TOWER.white : TOWER.hot, { at: [0, 1.02, 0], glow: on ? 2.4 : 0.6 });
    if (on) g.torus(0.55, 0.016, 30, TOWER.hot, { at: [0, 0.07, 0], rot: [Math.PI / 2, 0, 0], glow: 1.4 });
    return g.build(true);
  };
  const wave = new Geo();
  // Ondas de una campanada, congeladas: cerca se pisan, lejos se adivinan.
  for (const [r, t, k] of [[1, 0.035, 1.5], [0.78, 0.022, 1.2], [0.56, 0.016, 1], [0.34, 0.012, 0.9]] as const) wave.torus(r, t, 44, TOWER.silver, { rot: [Math.PI / 2, 0, 0], glow: k });
  wave.cyl(1, 1, 0.02, 44, TOWER.blue, { at: [0, -0.05, 0], glow: 0.2 });
  const tooth = new Geo(fine).torus(21, 0.7, 72, TOWER.bronzeDark, { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.7] });
  for (let i = 0; i < 36; i++) tooth.box(1.3, 0.9, 1.6, TOWER.bronze, { at: [Math.sin((i / 36) * 6.283) * 21.9, 0, Math.cos((i / 36) * 6.283) * 21.9], rot: [0, (i / 36) * 6.283, 0], vary: 0.08 });
  const bricks = (g: Geo, w: number, h: number, d: number, seed: number): Geo => {
    const rng = new Rng(seed);
    for (let y = 0, r = 0; y < h; y += 0.62, r++) for (let x = -w / 2 + (r % 2 ? 0.55 : 0); x < w / 2; x += 1.12) if (rng.next() > 0.18 * Math.abs(x) / w + (y > h - 1.2 ? 0.45 : 0.03)) g.box(1.06, 0.57, d * rng.range(0.85, 1.05), [TOWER.stone, TOWER.stoneDark, TOWER.stoneLight][Math.floor(rng.range(0, 2.99))]!, { at: [x + 0.55, y - h / 2, rng.range(-0.05, 0.05)], vary: 0.1 });
    return g;
  };
  return {
    cascote: new Geo().add(crag(9.7, 2.7, 2.2, 3, { step: 0.8, rough: 0.3 }), TOWER.stone, { vary: 0.12 }).box(9.4, 0.12, 1.9, TOWER.hot, { at: [0, -1.27, 0], glow: 0.8 }).build(true),
    trozo: new Geo(fine).add(crag(3.9, 1.9, 3.9, 8, { step: 0.8, rough: 0.5, flat: true }), TOWER.stoneDark, { at: [0, -0.35, 0], vary: 0.1 }).box(3.7, 0.1, 3.7, TOWER.stoneLight, { at: [0, 0.55, 0], vary: 0.08 }).torus(1.2, 0.05, 36, TOWER.bronze, { at: [0, 0.61, 0], rot: [Math.PI / 2, 0, 0] }).build(true),
    badajo: clapper(1), granbadajo: clapper(1.25),
    teja: (() => {
      const g = new Geo(fine).box(4.1, 0.3, 3.7, TOWER.beam, { at: [0, -0.2, 0] });
      for (let r = 0; r < 5; r++) for (let i = 0; i < 7; i++) g.cyl(0.32, 0.36, 0.86, 9, (r + i) % 3 ? TOWER.tile : TOWER.tileDark, { at: [-1.76 + i * 0.585, 0.2, -1.5 + r * 0.75], rot: [Math.PI / 2 - 0.08, 0, 0], scale: [1, 1, 0.55], vary: 0.12 });
      return g.build(true);
    })(),
    onda: wave.build(true),
    muro: bricks(new Geo(), 7, 8, 1.3, 5).build(true),
    lasca: new Geo(fine).add(crag(1.5, 1.1, 1.3, 21, { step: 0.5, rough: 0.35 }), TOWER.stone, { vary: 0.14 }).build(true),
    ascua: new Geo().ico(0.06, 0, TOWER.hot, { glow: 2.4 }).build(true), chispa: new Geo().ico(0.05, 0, TOWER.silver, { scale: [0.5, 2.6, 0.5], glow: 2 }).build(true),
    polvo: new Geo().ico(0.5, 1, TOWER.stoneLight).build(true), aro: new Geo().torus(1, 0.012, 60, TOWER.white, { rot: [Math.PI / 2, 0, 0], glow: 1.5 }).build(true),
    candil: stand(false), aqui: stand(true),
    tajo: new Geo().box(1, 0.05, 1, TOWER.hot, { glow: 1.7 }).box(0.34, 0.06, 1, TOWER.white, { glow: 1.9 }).build(true),
    engranaje: tooth.build(true),
    marca: new Geo().box(0.9, 0.03, 0.03, TOWER.silver, { glow: 2.2 }).box(0.03, 0.5, 0.03, TOWER.silver, { glow: 2.2 }).build(true),
    pavesa: new Geo().box(0.09, 1.7, 0.09, TOWER.hot, { glow: 1.1 }).build(true),
  };
}

/** Cielo roto: una grieta que baja y sus ramas. En marcha arde; parada, escarcha. */
function brokenSky(): Mesh<SphereGeometry, ShaderMaterial> {
  const m = new Mesh(new SphereGeometry(190, 32, 20), new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false, uniforms: { uHold: { value: 0 }, uT: { value: 0 }, uEnd: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform float uHold; uniform float uT; uniform float uEnd;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float path(float v, float s){ return (n(vec2(v * 5.0, s)) - 0.5) * 0.36 + (n(vec2(v * 17.0, s + 4.0)) - 0.5) * 0.1; }
float line(float d, float w){ return w / (abs(d) + 0.0035); }
void main(){
  vec3 d = normalize(vD);
  float a = atan(d.x, -d.z);
  float v = d.y;
  vec3 low = mix(vec3(0.30, 0.085, 0.10), vec3(0.075, 0.15, 0.36), uHold);
  vec3 mid = mix(vec3(0.15, 0.055, 0.13), vec3(0.045, 0.09, 0.25), uHold);
  vec3 top = mix(vec3(0.035, 0.02, 0.07), vec3(0.015, 0.03, 0.10), uHold);
  vec3 o = mix(low, mid, smoothstep(-0.2, 0.22, v)); o = mix(o, top, smoothstep(0.15, 0.8, v));
  float smoke = n(vec2(a * 3.0 + uT * 0.02, v * 7.0 - uT * 0.05)) * 0.6 + n(vec2(a * 9.0, v * 19.0 - uT * 0.09)) * 0.4;
  o *= 0.72 + smoke * 0.6;
  float open = smoothstep(-0.06, 0.1, v) * (1.0 - uEnd * 0.8);
  float g = line(a - path(v, 1.0), 0.0052 * (0.5 + v)) * open;
  for (int i = 0; i < 4; i++){
    float f = float(i); float at = 0.16 + f * 0.17; float side = mod(f, 2.0) * 2.0 - 1.0;
    float reach = abs(a - path(at, 1.0)); float on = smoothstep(-0.02, 0.1, (a - path(at, 1.0)) * side) * smoothstep(0.55 + f * 0.1, 0.0, reach);
    g += line(v - at - reach * (0.28 + f * 0.06) - (n(vec2(a * 9.0, f)) - 0.5) * 0.07, 0.0028) * on * open;
  }
  vec3 tone = mix(vec3(1.5, 0.42, 0.24), vec3(0.6, 0.85, 1.35), uHold);
  o += tone * min(1.9, g) * (0.75 + 0.25 * n(vec2(v * 8.0 - uT * 1.4, a)));
  o += tone * 0.2 * exp(-abs(a) * 2.4) * smoothstep(-0.1, 0.5, v) * (1.0 - uEnd * 0.6);
  vec2 q = vec2(a * 60.0, v * 60.0); float st = h(floor(q));
  o += vec3(0.8, 0.85, 1.0) * step(0.986, st) * smoothstep(0.24, 0.0, length(fract(q) - 0.5)) * smoothstep(0.1, 0.5, v) * 0.8;
  gl_FragColor = vec4(o, 1.0);
}`,
  }));
  m.frustumCulled = false;
  m.renderOrder = -2;
  return m;
}

const SPARKS = 900;
/** Pavesas alrededor de la cámara. Suben mientras corre el tiempo; paradas, cuelgan como estrellas. */
function sparks(): LineSegments<BufferGeometry, ShaderMaterial> {
  const at = new Float32Array(SPARKS * 6);
  const end = new Float32Array(SPARKS * 2);
  const rng = new Rng(12);
  for (let i = 0; i < SPARKS; i++) {
    const [x, y, z] = [rng.next(), rng.next(), rng.next()];
    at.set([x, y, z, x, y, z], i * 6);
    end.set([0, 1], i * 2);
  }
  const g = new BufferGeometry().setAttribute('position', new BufferAttribute(at, 3)).setAttribute('end', new BufferAttribute(end, 1));
  const l = new LineSegments(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uT: { value: 0 }, uHold: { value: 0 }, uAt: { value: new Vector3() } },
    vertexShader: `attribute float end; uniform float uT; uniform float uHold; uniform vec3 uAt; varying vec3 vC;
void main(){
  vec3 size = vec3(34.0, 20.0, 34.0);
  vec3 p = position * size; p.y += uT * (1.6 + position.x * 3.0); p.x += sin(uT * (0.6 + position.z) + position.y * 40.0) * 0.8;
  p = mod(p - uAt, size) + uAt - size * vec3(0.5, 0.42, 0.5);
  p.y += end * mix(0.05 + position.x * 0.22, 0.05, uHold);
  float w = fract(position.x * 7.0 + position.y * 13.0);
  vC = mix(vec3(1.0, 0.36, 0.16), vec3(0.55, 0.8, 1.2), uHold) * (0.25 + 0.75 * w) * mix(1.0, 0.8, end);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.0); }',
  }));
  l.frustumCulled = false;
  return l;
}

const LEATHER = c('#7a4a32');
const GOWN = c('#8d5a4e');
const TOWN: Record<'oria' | 'vecina' | 'mozo' | 'nina', Person> = {
  oria: {
    coat: GOWN, legs: c('#4a3440'), skin: c('#b57f64'), hair: c('#d9d2da'), wide: 1.16, tall: 1.02,
    body: (g) => {
      g.shell([[0.15, 0.34], [0.185, 0.1], [0.2, -0.1], [0.24, -0.46]], 16, LEATHER, { folds: 3, depth: 0.04 }, { at: [0, 1.02, 0.02], scale: [1, 1, 0.86] }).torus(0.19, 0.018, 18, TOWER.bronzeDark, { at: [0, 0.98, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.8, 1] });
      g.box(0.05, 0.22, 0.05, TOWER.iron, { at: [0.2, 0.86, 0.06], rot: [0, 0, 0.2] });
    },
    head: (g) => {
      g.ico(0.07, 1, c('#d9d2da'), { at: [0, 0.27, -0.09] }).torus(0.108, 0.014, 20, LEATHER, { at: [0, 0.215, 0], rot: [Math.PI / 2 - 0.25, 0, 0] });
      for (const s of [-1, 1]) g.torus(0.032, 0.01, 12, TOWER.bronze, { at: [s * 0.042, 0.232, 0.1] }).cyl(0.028, 0.028, 0.01, 12, TOWER.lit, { at: [s * 0.042, 0.232, 0.1], rot: [Math.PI / 2, 0, 0], glow: 0.6 });
    },
    hand: (g) => void g.shell([[0.05, 0.12], [0.058, 0], [0.05, -0.1]], 10, LEATHER, {}, { at: [0, -0.48, 0.12], rot: [-0.5, 0, 0] }),
  },
  vecina: { coat: c('#5f4a7a'), legs: c('#5f4a7a'), skin: c('#c79a80'), hair: c('#3a2a30'), skirt: true },
  mozo: { coat: c('#49566f'), legs: c('#2f2c3c'), skin: c('#a8745a'), hair: c('#241d24'), tall: 1.04 },
  nina: { coat: c('#2c3580'), legs: c('#e0d8d0'), skin: c('#d4ab94'), hair: c('#e8e2ef'), wide: 0.86, tall: 0.78, skirt: true },
};

interface Debris { x: number; y: number; z: number; s: number; v: number; r: number; k: 'muro' | 'lasca' }
/** La torre, la noche en que se rompe la Campana. */
export class GrietaScenery extends ChapterStage<Bit> {
  private readonly sky = brokenSky();
  private readonly sparks = sparks();
  private readonly folk: Folk<keyof typeof TOWN>;
  private readonly debris: Debris[] = [];
  private readonly crack: { x: number; z: number; yaw: number; l: number; w: number; at: number }[] = [];
  /** 0 en marcha, 1 parado; suavizado, y el reloj del recuerdo en segundos. */
  private hold = 0;
  private tau = 0;
  private wave = 9;
  private readonly waveAt = new Vector3();
  private back = false;
  private split = 0;
  private done = false;
  private calm = 0;

  constructor(parent: Object3D, level: LevelDef, def: RegionDef, sim: Simulation) {
    super(parent, level, def, {
      look: RUPTURE, density: 0.0125, rim: c('#ff8a68'), edge: 0.12, lamps: 6,
      hemi: [0xe8a48e, 0x2a1838, 0.95], sun: [0xffb088, 1.35], fill: [0xff6a4a, 0.36],
    });
    const rng = new Rng(612);
    for (const s of level.solids) if (s.kind === 'box') this.solid(s, rng);
    this.street(rng);
    this.tower(rng);
    this.belfry();
    this.bell();
    this.town(rng);
    for (let i = 0; i < 74; i++) {
      const big = i % 3 !== 0;
      const side = i % 2 ? 1 : -1;
      this.debris.push({ x: side * rng.range(14.5, 40), y: rng.range(0, 90), z: rng.range(-236, -30), s: big ? rng.range(0.55, 1.35) : rng.range(0.7, 2.2), v: rng.range(0.9, 2.8), r: rng.range(0, 6), k: big ? 'muro' : 'lasca' });
    }
    this.rip(rng, 0.18, 0, 0, 0, 12.6, 0);
    this.rip(rng, 3.4, 0, 0, 0, 9.4, 0);
    this.finish(bits(), (d, g) => this.mover(d, g), 110);
    this.folk = new Folk(this.root, 'grieta', TOWN, 4);
    this.root.add(this.sky, this.sparks);
    if (sim.region!.progress.done) (this.done = true, this.calm = 1);
  }

  /** Una raja del suelo, a quiebros, desde un punto y hasta esa distancia del centro. De ella salen otras más finas. */
  private rip(rng: Rng, a0: number, x: number, z: number, from: number, to: number, deep: number): void {
    let r = from;
    let side = rng.next() < 0.5 ? 1 : -1;
    while (r < to) {
      const l = rng.range(0.8, 1.5) * (deep ? 0.8 : 1);
      const yaw = a0 + side * rng.range(0.2, 0.62);
      side = -side as 1 | -1;
      this.crack.push({ x: CAMPANA.x + x + Math.sin(yaw) * l * 0.5, z: CAMPANA.z + z + Math.cos(yaw) * l * 0.5, yaw, l: l * 1.14, w: lerp(deep ? 0.2 : 0.44, 0.06, r / to), at: r / 13 });
      x += Math.sin(yaw) * l;
      z += Math.cos(yaw) * l;
      r = Math.hypot(x, z);
      if (deep < 1 && r > 2 && rng.next() < 0.42) this.rip(rng, a0 + side * rng.range(0.6, 1), x, z, r, Math.min(to, r + rng.range(2, 4.4)), deep + 1);
    }
  }

  // --- Obra -------------------------------------------------------------------

  private solid(s: BoxSolid, rng: Rng): void {
    if (s.bare) return;
    const [x, y, z] = s.c;
    const [hx, hy, hz] = s.h;
    const top = y + hy;
    const g = this.cell(x, z);
    if (hy > 4) return this.house(g, s, rng);
    const tall = z > -22 ? 7 : Math.min(9, 2.4 + Math.min(hx, hz) * 0.8);
    // Lo que queda de cada piso: losas por arriba, roca partida por debajo.
    g.add(crag(hx * 2, tall, hz * 2, Math.round(x * 3 + z), { step: 1.3, rough: 0.9, flat: true }), TOWER.stoneDark, { at: [x, top - tall / 2 - 0.1, z], vary: 0.1 });
    g.box(hx * 2, 0.24, hz * 2, TOWER.stone, { at: [x, top - 0.12, z] });
    const step = 1.5;
    for (let i = -hx + step / 2; i < hx; i += step) for (let k = -hz + step / 2; k < hz; k += step) if (rng.next() < 0.6) g.box(step * rng.range(0.84, 0.97), 0.05, step * rng.range(0.84, 0.97), rng.next() < 0.5 ? TOWER.stoneLight : TOWER.stone, { at: [x + i, top - 0.01, z + k], vary: 0.12 });
    // Bronce en el canto, para ver dónde se acaba.
    for (const e of [-1, 1]) g.box(hx * 2 + 0.06, 0.14, 0.12, TOWER.bronze, { at: [x, top - 0.03, z + e * hz] }).box(0.12, 0.14, hz * 2 + 0.06, TOWER.bronze, { at: [x + e * hx, top - 0.03, z] });
    // Muñones de muro por fuera de las esquinas.
    if (z < -28 && z > -230) for (const [ex, ez] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) for (let i = 0; i < 4; i++) g.box(rng.range(0.7, 1.3), 0.55, rng.range(0.7, 1.2), i % 2 ? TOWER.stone : TOWER.stoneDark, { at: [x + ex * (hx + 0.35), top - 0.9 + i * 0.5, z + ez * (hz - 0.2 - i * 0.3)], rot: [0, rng.range(-0.2, 0.2), 0], vary: 0.12 });
  }
  private house(g: Geo, s: BoxSolid, rng: Rng): void {
    const [x, y, z] = s.c;
    const [hx, hy, hz] = s.h;
    const base = y - hy;
    const long = hx > hz;
    const len = Math.max(hx, hz);
    const face = long ? -Math.sign(z + 8) : -Math.sign(x);
    g.box(hx * 2, hy * 2, hz * 2, TOWER.wallC, { at: [x, y, z] });
    const at = (k: number, h: number, out: number): [number, number, number] => (long ? [x + k, base + h, z + face * (hz + out)] : [x + face * (hx + out), base + h, z + k]);
    const size = (w: number, h: number, t: number): [number, number, number] => (long ? [w, h, t] : [t, h, w]);
    const n = Math.max(1, Math.round((len * 2) / 6.4));
    const w = (len * 2) / n;
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) * w - len;
      const tone = [TOWER.wallA, TOWER.wallB, TOWER.wallC][(i + (x > 0 ? 1 : 0)) % 3]!;
      const tall = [11.5, 14.4, 12.6][(i + (x > 0 ? 2 : 0)) % 3]!;
      g.box(...size(w - 0.08, tall, 0.3), tone, { at: at(k, tall / 2, 0.02) });
      g.box(...size(w + 0.2, 0.3, 0.7), TOWER.beam, { at: at(k, tall, 0.1) }).box(...size(w, 1.1, 0.4), TOWER.brick, { at: at(k, 0.55, 0.06), vary: 0.06 });
      for (const e of [-1, 1]) g.box(...size(0.26, tall, 0.2), TOWER.beam, { at: at(k + e * (w / 2 - 0.14), tall / 2, 0.14) });
      for (const h of [3.7, 7.4]) g.box(...size(w, 0.24, 0.24), TOWER.beam, { at: at(k, h, 0.14) });
      // Boca de fragua abajo; ventanas con luz arriba.
      const forge = i % 2 === 0;
      g.box(...size(forge ? 2.5 : 1.3, 2.7, 0.24), TOWER.beam, { at: at(k - 0.7, 1.4, 0.12) }).box(...size(forge ? 2.1 : 1, 2.4, 0.28), forge ? TOWER.hot : TOWER.pane, { at: at(k - 0.7, 1.25, 0.12), glow: forge ? 0.7 : 0 });
      if (forge) {
        for (let b = 0; b < 4; b++) g.box(...size(0.06, 2.4, 0.06), TOWER.iron, { at: at(k - 1.45 + b * 0.5, 1.25, 0.3) });
        const p = at(k - 0.7, 1.6, 1.1);
        this.glows.push({ x: p[0], y: p[1], z: p[2], tone: TOWER.lit, power: 15, dist: 10, flick: 0.3 });
      }
      for (const h of [5.5, 9.1]) for (const e of [-1, 1]) {
        const on = rng.next() < 0.62;
        g.box(...size(1.1, 1.5, 0.12), TOWER.beam, { at: at(k + e * 1.45, h, 0.18) }).box(...size(0.88, 1.28, 0.14), on ? TOWER.lit : TOWER.pane, { at: at(k + e * 1.45, h, 0.19), glow: on ? 0.85 : 0 }).box(...size(0.06, 1.28, 0.16), TOWER.beam, { at: at(k + e * 1.45, h, 0.2) }).box(...size(0.88, 0.06, 0.16), TOWER.beam, { at: at(k + e * 1.45, h, 0.2) });
      }
      // Muestra del oficio: una campanita colgada.
      if (i % 2) g.box(...size(0.07, 0.07, 1.4), TOWER.iron, { at: at(k + 1.6, 3.4, 0.7) }).shell([[0.04, 0.4], [0.2, 0.32], [0.26, 0.05], [0.4, -0.12], [0.37, -0.12], [0.2, 0.05]], 18, TOWER.bronze, {}, { at: at(k + 1.6, 2.86, 1.2) });
    }
  }
  private street(rng: Rng): void {
    const g = this.cell(0, -8);
    for (let i = 0; i < 260; i++) g.box(rng.range(0.4, 0.8), 0.05, rng.range(0.34, 0.6), i % 3 ? TOWER.stone : TOWER.stoneLight, { at: [rng.range(-4.6, 4.6), 6, rng.range(-20.6, 4.6)], vary: 0.18 });
    // Cascotes que ya cayeron, pegados a las paredes.
    for (let i = 0; i < 26; i++) {
      const e = i % 2 ? 1 : -1;
      g.add(crag(rng.range(0.4, 1.1), rng.range(0.3, 0.7), rng.range(0.4, 1), i, { step: 0.4, rough: 0.2 }), TOWER.stoneDark, { at: [e * rng.range(4.3, 4.9), 6.2, rng.range(-20, 4)], rot: [0, rng.range(0, 3), 0], vary: 0.14 });
    }
    // Yunques y moldes a la puerta.
    for (const [x, z] of [[3.9, 2.4], [-4, -5.6]] as const) g.box(0.7, 0.5, 0.5, TOWER.beam, { at: [x, 6.25, z] }).box(1, 0.24, 0.4, TOWER.iron, { at: [x, 6.62, z] }).cone(0.18, 0.5, 8, TOWER.iron, { at: [x, 6.64, z + 0.4], rot: [Math.PI / 2, 0, 0] });
  }
  /** Lo que aún cuelga de la torre: arcos, vigas y los yugos de los badajos. */
  private tower(rng: Rng): void {
    for (const l of GRIETA_DEF.loops) {
      if (l.look !== 'badajo') continue;
      const [, y, z] = l.solid.c;
      const g = this.cell(0, z);
      const up = y + 17;
      g.box(26, 1, 1.4, TOWER.beam, { at: [0, up + 0.6, z], vary: 0.06 }).box(3.4, 1.8, 1.7, TOWER.bronzeDark, { at: [0, up + 0.5, z] });
      for (const e of [-1, 1]) {
        g.add(crag(3, 12, 3, Math.round(z) + e, { step: 1.2, rough: 0.8 }), TOWER.stoneDark, { at: [e * 14, up - 3.6, z], vary: 0.1 }).box(0.7, 7, 0.7, TOWER.beam, { at: [e * 9.6, up - 2.2, z], rot: [0, 0, e * 0.9] });
        g.torus(0.9, 0.16, 18, TOWER.bronze, { at: [e * 2.4, up + 0.5, z], rot: [0, Math.PI / 2, 0] });
      }
    }
    // Una costilla de la torre a cada lado, cada tanto: dan la medida de la subida.
    for (let i = 0; i < 9; i++) {
      const z = -36 - i * 21;
      const y = [4, 6, 10, 10, 12, 14, 22, 26, 28][i]!;
      for (const e of [-1, 1]) {
        const g = this.cell(e * 17, z);
        const h = rng.range(16, 26);
        g.add(crag(4.4, h, 6, i * 3 + e, { step: 1.7, rough: 1.1 }), i % 2 ? TOWER.stoneDark : TOWER.stone, { at: [e * rng.range(16.4, 19), y + h / 2 - 8, z], rot: [0, 0, e * rng.range(-0.04, 0.1)], vary: 0.08 });
        for (let k = 0; k < 3; k++) g.box(0.4, 2.4, 1.3, k % 2 ? TOWER.pane : TOWER.hot, { at: [e * 16.3 - e * 1.9, y - 3 + k * 5.4, z + 0.4], glow: k % 2 ? 0 : 0.55 });
      }
    }
    // El horno, muy abajo, bajo los respiraderos.
    for (const v of this.def.vents ?? []) {
      const g = this.cell(v.x, v.z);
      g.lathe([[2.4, -1.4], [3.4, -1], [3.2, 0], [2.7, 0.2], [2.6, -1.2]], 26, TOWER.bronzeDark, { at: [v.x, v.y - 1.4, v.z] }).cyl(2.5, 2.5, 0.2, 26, TOWER.hot, { at: [v.x, v.y - 2, v.z], glow: 1.5 });
      for (let i = 0; i < 4; i++) g.box(0.4, 8, 0.4, TOWER.iron, { at: [v.x + (i % 2 ? 2.6 : -2.6), v.y - 6, v.z + (i < 2 ? 2.6 : -2.6)] });
      this.glows.push({ x: v.x, y: v.y + 0.6, z: v.z, tone: TOWER.hot, power: 60, dist: 20, flick: 0.2 });
    }
    for (const [x, y, z] of [[0, 15.4, -33], [-3, 15.6, -63], [-8, 21, -100], [8, 21, -90], [0, 21.4, -147], [0, 45, -232]] as const) {
      this.glows.push({ x, y, z, tone: TOWER.lit, power: 20, dist: 14, flick: 0.16 });
    }
  }
  private belfry(): void {
    const g = this.cell(CAMPO.x, CAMPO.z);
    for (const [ex, ez] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const [x, z] = [CAMPO.x + ex * 11.6, CAMPO.z + ez * 11];
      g.box(2, 19, 2, TOWER.stone, { at: [x, CAMPO.y + 5.5, z], vary: 0.06 });
      for (const y of [-1, 5, 11, 14.6]) g.box(2.5, 0.5, 2.5, TOWER.stoneLight, { at: [x, CAMPO.y + y, z] });
      g.box(0.3, 1.2, 0.3, TOWER.lit, { at: [x - ex * 1.1, CAMPO.y + 3.4, z - ez * 1.1], glow: 1.6 });
      this.glows.push({ x: x - ex * 1.8, y: CAMPO.y + 3.6, z: z - ez * 1.8, tone: TOWER.lit, power: 24, dist: 14, flick: 0.12 });
    }
    // Arcos de dovelas entre pilar y pilar.
    for (const e of [-1, 1]) for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI;
      g.box(1.5, 1, 1.5, i % 2 ? TOWER.stone : TOWER.stoneDark, { at: [CAMPO.x + e * 11.6, CAMPO.y + 10 + Math.sin(a) * 5.4, CAMPO.z + Math.cos(a) * 9.6], rot: [Math.cos(a), 0, 0], vary: 0.08 });
    }
    // Campanas menores, calladas, por fuera.
    for (const e of [-1, 1]) for (let i = 0; i < 3; i++) {
      const [x, y, z] = [CAMPO.x + e * 13.4, CAMPO.y + 8, CAMPO.z - 6 + i * 6];
      g.shell([[0.1, 1.5], [0.8, 1.2], [1, 0.2], [1.6, -0.7], [1.46, -0.7], [0.86, 0.2]], 24, TOWER.bronze, {}, { at: [x, y, z] }).cyl(0.07, 0.07, 4, 6, TOWER.iron, { at: [x, y + 3.4, z] });
    }
    g.box(24, 0.8, 1, TOWER.beam, { at: [CAMPO.x, CAMPO.y + 15.4, CAMPO.z - 11] }).box(24, 0.8, 1, TOWER.beam, { at: [CAMPO.x, CAMPO.y + 15.4, CAMPO.z + 11] });
  }
  /** La Campana, entera por última vez: se pelea encima de su hombro. */
  private bell(): void {
    const { x, y, z, r } = CAMPANA;
    const g = this.cell(x, z);
    g.lathe([[0, 0], [r, 0], [r + 0.5, -0.5], [r + 0.9, -2.5], [r + 1.6, -9], [r + 3, -18], [r + 6.4, -27], [r + 11.5, -34], [r + 12.4, -36.5], [r + 11, -37]], 72, TOWER.bell, { at: [x, y, z] });
    for (const [dy, rr] of [[-1.4, 15.8], [-3.2, 16.1], [-20, 18.9], [-22, 19.8], [-33, 25.9]] as const) g.torus(rr, 0.28, 80, TOWER.bronze, { at: [x, y + dy, z], rot: [Math.PI / 2, 0, 0] });
    for (const rr of [4.4, 4.9, 11.6, 14.6]) g.torus(rr, rr === 14.6 ? 0.16 : 0.05, 80, TOWER.bronzeDark, { at: [x, y + 0.01, z], rot: [Math.PI / 2, 0, 0] });
    // Las horas, grabadas en el hombro. Hay trece.
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2;
      g.box(i ? 0.34 : 0.6, 0.03, 1.5, i ? TOWER.bronzeDark : TOWER.hot, { at: [x + Math.sin(a) * 13.1, y + 0.01, z + Math.cos(a) * 13.1], rot: [0, a, 0], glow: i ? 0 : 0.8 });
    }
    // Lo que la sostiene: cuatro pilares rotos y un yugo que ya no llega.
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * Math.PI * 2;
      const [px, pz] = [x + Math.sin(a) * 25, z + Math.cos(a) * 25];
      if (pz > z + 14 && Math.abs(px) < 14) continue;
      const h = [30, 22, 34, 34, 22, 30][i]!;
      g.add(crag(4.4, h, 4.4, i + 40, { step: 1.8, rough: 1.2 }), TOWER.stoneDark, { at: [px, y - 12 + h / 2, pz], rot: [Math.cos(a) * -0.1, 0, Math.sin(a) * 0.1], vary: 0.08 });
      g.box(1, 3, 1, TOWER.hot, { at: [px - Math.sin(a) * 2, y + 3, pz - Math.cos(a) * 2], rot: [0, a, 0], glow: 0.5 });
      this.glows.push({ x: px - Math.sin(a) * 5, y: y + 4, z: pz - Math.cos(a) * 5, tone: TOWER.lit, power: 34, dist: 22, flick: 0.2 });
    }
    g.box(44, 2, 2.4, TOWER.beam, { at: [x - 3, y + 25, z - 19], rot: [0, 0, 0.12], vary: 0.06 }).box(5, 4, 4, TOWER.bronzeDark, { at: [x, y + 24.4, z - 19] });
    for (const e of [-1, 1]) for (let i = 0; i < 9; i++) g.torus(0.6, 0.15, 12, TOWER.iron, { at: [x + e * 9, y + 23 - i * 1.05, z - 19], rot: [0, (i % 2) * 1.57, 0] });
    this.glows.push({ x, y: y + 2.4, z, tone: TOWER.hot, power: 34, dist: 18, on: () => this.split * (1 - this.calm * 0.7) });
  }
  /** El barrio, abajo: tejados y luces que no saben lo que viene. */
  private town(rng: Rng): void {
    for (let i = 0; i < 150; i++) {
      const [x, z] = [rng.range(-120, 120), rng.range(-300, 40)];
      if (Math.abs(x) < 12 && z > -28) continue;
      const g = this.cell(x, z);
      const [w, d, h] = [rng.range(6, 11), rng.range(6, 11), rng.range(6, 12)];
      const y = -26 + (z > -30 ? 14 : 0);
      g.box(w, h, d, [TOWER.wallA, TOWER.wallB, TOWER.roof][i % 3]!, { at: [x, y + h / 2, z] }).cone(w * 0.78, 4, 4, TOWER.roof, { at: [x, y + h + 2, z], rot: [0, Math.PI / 4, 0], scale: [1, 1, d / w] });
      for (let k = 0; k < 3; k++) g.box(0.8, 1.1, 0.8, TOWER.lit, { at: [x + rng.range(-w / 2.6, w / 2.6), y + rng.range(2, h - 1), z + d / 2 - 0.3], glow: 0.9 });
    }
  }
  private mover(d: Mover, g: Geo): void {
    const [hx, hy, hz] = (d.solid as BoxSolid).h;
    if (d.look === 'verja') {
      for (let k = -hx + 0.3; k <= hx - 0.2; k += 0.62) g.cyl(0.07, 0.07, hy * 2 - 0.3, 8, TOWER.bronze, { at: [k, 0, 0] }).cone(0.13, 0.4, 6, TOWER.bronze, { at: [k, hy, 0] });
      for (const y of [-hy + 0.4, 0, hy - 0.5]) g.box(hx * 2, 0.2, 0.24, TOWER.bronzeDark, { at: [0, y, 0] });
      for (let k = -hx + 1.2; k < hx; k += 2.4) g.torus(0.5, 0.07, 20, TOWER.bronze, { at: [k, 0.7, 0] });
      return;
    }
    g.add(crag(hx * 2, 1.6, hz * 2, 17, { step: 0.9, rough: 0.45, flat: true }), TOWER.stoneDark, { at: [0, hy - 0.86, 0], vary: 0.1 });
    for (let k = -hz + 0.6; k < hz; k += 1.1) g.box(hx * 2 - 0.2, 0.06, 1, TOWER.stoneLight, { at: [0, hy - 0.02, k], vary: 0.14 });
    for (const e of [-1, 1]) g.box(0.12, 0.14, hz * 2, TOWER.bronze, { at: [e * hx, hy - 0.03, 0] });
  }

  // --- En marcha --------------------------------------------------------------

  override onEvent(e: SimEvent): void {
    if (e.type === 'regionDone') this.done = true;
    if (e.type !== 'time') return;
    if (e.what === 'para' || e.what === 'sigue') {
      this.wave = 0;
      this.back = e.what === 'sigue';
      this.waveAt.set(e.pos.x, e.pos.y, e.pos.z);
    }
    if (e.what === 'guarda' || e.what === 'rebota') for (let i = 0; i < (e.what === 'guarda' ? 3 : 7); i++) this.puff(e.what === 'guarda' ? 'chispa' : 'ascua', e.pos, e.what === 'guarda' ? 0.8 : 5, { g: e.what === 'guarda' ? 0 : 9, up: 0.8, life: 0.7, s: 1.2, spread: 0.7 });
    if (e.what === 'cae') {
      for (let i = 0; i < 10; i++) this.puff('polvo', { x: (Math.random() - 0.5) * 9, y: e.pos.y - 0.9, z: e.pos.z }, 2.2, { g: -0.3, up: 0.3, life: 0.8, s: 0.8, fade: true });
      for (let i = 0; i < 6; i++) this.puff('ascua', { x: (Math.random() - 0.5) * 9, y: e.pos.y - 0.8, z: e.pos.z }, 4, { life: 0.8, s: 1.4 });
    }
    if (e.what === 'libre' || e.what === 'falta') for (let i = 0; i < 12; i++) this.puff('ascua', e.pos, 4.5, { up: 0.7, life: 0.6, s: 1.2 });
  }

  protected draw(focus: Vector3, now: number, sim: Simulation, alpha: number, dt: number): void {
    const run = sim.region!;
    const own = run.own as GrietaRun;
    const { boss } = run;
    this.calm = damp(this.calm, this.done ? 1 : 0, 0.6, dt);
    const low = own.halted && !own.stolen && own.breath < 0.25 ? 0.72 + 0.28 * Math.sin(now * 26) : 1;
    this.hold = damp(this.hold, own.halted ? low : 0, own.halted ? 16 : 9, dt);
    if (!own.halted) this.tau += dt;
    const { hold: k, tau } = this;
    if (this.calm > 0.01) this.air(BURN, DAWN, this.calm);
    if (k > 0.01 || this.calm <= 0.01) this.air(BURN, HOLD, k);
    this.sun.color.copy(SUN_RUN).lerp(SUN_HOLD, k);
    this.hemi.color.copy(SKY_RUN).lerp(SKY_HOLD, Math.max(k, this.calm * 0.5));
    this.hemi.intensity = 0.95 + k * 0.25;
    this.fill.color.copy(TOWER.hot).lerp(TOWER.blue, k);
    this.fill.intensity = 0.36 + k * 0.5 - this.calm * 0.15;
    const u = this.sky.material.uniforms;
    u['uHold']!.value = k;
    u['uT']!.value = tau;
    u['uEnd']!.value = this.calm;
    this.sky.position.copy(focus);
    const w = this.sparks.material.uniforms;
    w['uHold']!.value = k;
    w['uT']!.value = tau;
    (w['uAt']!.value as Vector3).copy(focus);

    // Trozos de torre que caen sin acabar de caer.
    for (const o of this.debris) {
      if (Math.abs(o.z - focus.z) > 75) continue;
      const y = ((((o.y - tau * o.v) % 90) + 90) % 90) - 22 + clamp(-o.z * 0.12, 0, 22);
      const fade = Math.min(1, (y + 22 - clamp(-o.z * 0.12, 0, 22)) / 8, (68 + clamp(-o.z * 0.12, 0, 22) - y) / 8);
      this.put(o.k, o.x, y, o.z, o.r + tau * 0.05 * o.v, o.r * 2 + tau * 0.07, o.r * 0.3, o.s * fade);
    }
    for (const l of own.loops) {
      const { def } = l;
      if (Math.abs(l.pos.z - focus.z) > 62) continue;
      const [x, y, z] = [lerp(l.prev.x, l.pos.x, alpha), lerp(l.prev.y, l.pos.y, alpha), lerp(l.prev.z, l.pos.z, alpha)];
      if (def.kind === 'onda') this.ripple(l.solid, x, y + def.solid.h[1], z, def.solid.h[0], def.solid.h[2], own, now);
      else if (def.look === 'badajo') this.put(def.solid.h[0] > 1.5 ? 'granbadajo' : 'badajo', x, y, z, 0, 0, Math.asin(clamp(x / 17, -1, 1)));
      else if (def.look === 'teja') this.put('teja', x, y + def.solid.h[1] - 0.36, z);
      else this.put(def.look, x, y, z);
    }
    // La corona del reloj, que gira con lo que quede de tiempo.
    if (focus.z < -196) this.put('engranaje', CAMPANA.x, CAMPANA.y - 3.4, CAMPANA.z, 0, tau * 0.16), this.put('engranaje', CAMPANA.x, CAMPANA.y + 17, CAMPANA.z - 6, 0.5, -tau * 0.1, 0.2, 0.62);
    // La grieta avanza con cada golpe que la Mano encaja, y sin llegar al borde.
    const hurt = boss.enemy ? 1 - boss.enemy.hp / boss.enemy.def.hp : this.done ? 1 : 0;
    this.split = damp(this.split, this.done ? 0.5 : boss.stage === 'dormido' ? 0.2 : 0.3 + hurt * 0.7, 1.4, dt);
    if (focus.z < -205) for (const o of this.crack) {
      const f = clamp((this.split - o.at) * 6, 0, 1);
      if (f > 0) this.put('tajo', o.x, CAMPANA.y + 0.01, o.z, 0, o.yaw, 0, [o.w * f * (1 + Math.sin(now * 4 + o.at * 20) * 0.08), 0.5, o.l]);
    }
    // El aire del horno.
    for (const v of this.def.vents ?? []) if (Math.abs(v.z - focus.z) < 50) for (let i = 0; i < 22; i++) {
      const h = (i * 0.618 * 14 + tau * 11 + (i % 5)) % (v.top - v.y);
      const a = i * 2.4 + h * 0.12;
      const r = 0.7 + (i % 6) * 0.38;
      this.put('pavesa', v.x + Math.sin(a) * r, v.y + h, v.z + Math.cos(a) * r, 0, 0, 0, [1, (1 - k * 0.8) * (0.6 + (i % 3) * 0.4) * Math.sin((h / (v.top - v.y)) * Math.PI), 1]);
    }
    // El cambio de tiempo: un aro que se abre al parar y se cierra al seguir.
    this.wave += dt;
    if (this.wave < 0.5) {
      const f = this.wave / 0.5;
      const r = this.back ? 13 * (1 - f) ** 1.6 : 13 * (1 - (1 - f) ** 2.4);
      for (const [dy, s] of [[-0.9, 1], [0.2, 0.86]] as const) this.put('aro', this.waveAt.x, this.waveAt.y + dy, this.waveAt.z, 0, 0, 0, [r * s + 0.1, 1 + f * 4, r * s + 0.1], -Math.min(0.95, f * f));
    }
    // Golpes guardados: se ven clavados en el aire.
    for (const [i, { e }] of own.kept.entries()) {
      const a = i * 2.399 + e.seed * 6;
      this.put('marca', e.pos.x + Math.sin(a) * e.radius * 1.2, e.pos.y + e.height * (0.3 + ((i * 0.37) % 0.6)), e.pos.z + Math.cos(a) * e.radius * 1.2, 0, a, i * 1.7, 0.8 + Math.sin(now * 20 + i) * 0.12);
    }
    for (const q of this.def.checkpoints) if (Math.abs(q.z - focus.z) < 50) this.put(q.id === run.progress.checkpoint ? 'aqui' : 'candil', q.x - 1.9, q.y - 0.05, q.z);
    this.people(focus, sim, tau, own);
  }
  private ripple(solid: boolean, x: number, top: number, z: number, hx: number, hz: number, own: GrietaRun, now: number): void {
    if (solid) {
      const grow = Math.min(1, own.since / 7);
      this.put('onda', x, top + 0.02, z, 0, 0, 0, [hx * 1.08 * grow, 1.4, hz * 1.08 * grow]);
      this.put('onda', x, top - 0.34, z, 0, 0, 0, [hx * 0.8 * grow, 1, hz * 0.8 * grow], -0.35);
      this.put('onda', x, top - 0.7, z, 0, 0, 0, [hx * 0.52 * grow, 1, hz * 0.52 * grow], -0.6);
      return;
    }
    // En marcha apenas tiembla: lo justo para saber que ahí hay algo.
    for (const o of [0, 0.5]) {
      const f = (now * 0.55 + o + z * 0.13) % 1;
      this.put('aro', x, top - 0.05, z, 0, 0, 0, [hx * (0.25 + f), 1, hz * (0.25 + f)], -(0.5 + f * 0.46));
    }
  }
  /** La gente del barrio, a mitad de un grito. Se mueven con el recuerdo. */
  private people(focus: Vector3, sim: Simulation, tau: number, own: GrietaRun): void {
    const p = sim.player.pos;
    const s = Math.sin(tau * 2.2);
    if (focus.z > -70) {
      const talk = this.done ? 0 : 1;
      this.folk.draw('oria', { x: -2.7, y: 12, z: -34.2 }, Math.atan2(p.x + 2.7, p.z + 34.2), { r: 1.9 + s * 0.35 * talk, l: 0.3 + s * 0.15, ro: 0.5, lean: 0.12, nod: -0.1 });
      this.folk.draw('vecina', { x: 3.7, y: 6, z: -4.4 }, 2.7, { r: 2.3, l: 2.2 + s * 0.12, ro: 0.4, lo: 0.4, nod: -0.5, lean: -0.08 });
      this.folk.draw('mozo', { x: -3.9, y: 6, z: 0.4 }, 3.4, { r: 2.6 + s * 0.2, l: 0.1, nod: -0.45, ro: 0.3 });
    }
    if (focus.z < -150 && focus.z > -225) this.folk.draw('oria', { x: -2.4, y: 34, z: -183.6 }, Math.atan2(p.x + 2.4, p.z + 183.6), { r: 2 + s * 0.4, l: 1.9 - s * 0.3, ro: 0.5, lo: 0.4, lean: 0.14 });
    // Arriba, lo que ella vio: una niña que ya está subiendo, siempre un poco más allá.
    if (focus.z < -96 && focus.z > -150 && own.halted) this.folk.draw('nina', { x: 0.9, y: 18, z: -149.6 }, Math.PI, { r: 1.2, l: -0.9, lean: 0.24, nod: -0.2 });
    if (this.done && focus.z < -215) this.folk.draw('oria', { x: -2.2, y: 42, z: -246 }, Math.atan2(p.x + 2.2, p.z + 246), { r: 0.4 + Math.sin(tau) * 0.05, l: 0.5, nod: 0.1 });
    this.folk.flush();
  }
}
