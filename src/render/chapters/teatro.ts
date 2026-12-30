import { AdditiveBlending, ConeGeometry, DodecahedronGeometry, DoubleSide, ExtrudeGeometry, Mesh, ShaderMaterial, Shape, SpotLight, Vector3, type BufferGeometry, type Color, type Object3D } from 'three';
import { clamp, damp, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import type { TeatroRun } from '../../sim/chapters/teatro';
import type { SimEvent } from '../../sim/events';
import { STAGE } from '../../sim/level/teatro';
import type { BoxSolid, LevelDef, Mover, RegionDef, Solid } from '../../sim/level/types';
import type { Simulation } from '../../sim/sim';
import { Geo, builtOf, flatOf } from '../geo';
import { fogUniforms } from '../materials';
import { THEATRE } from '../world/looks';
import { ChapterStage, c, type Air } from './stage';

/** Terciopelo, pan de oro, tablas y cartón pintado. */
const HALL = {
  velvet: c('#a02638'), velvetDark: c('#651728'), gilt: c('#d8a248'), giltDark: c('#8a6130'), plank: c('#9b6a43'), plankDark: c('#6d4630'), wall: c('#7c2a35'), wallDark: c('#4a1c28'), cream: c('#e6d3ae'), marble: c('#cfc4b4'),
  black: c('#1a151d'), drape: c('#2b2434'), sea: c('#2f6d97'), seaDark: c('#1d4470'), foam: c('#d9ecec'), sky: c('#3b5b94'), cloud: c('#c9d6e8'), cloudShade: c('#8fa5c8'), leaf: c('#2f7a63'), leafDark: c('#1c4d49'), bark: c('#5a4a5c'),
  rope: c('#c7a873'), sack: c('#b39c78'), iron: c('#6b6470'), lit: c('#ffd58a'), grave: c('#ff5a48'), long: c('#6cc4ff'), moon: c('#fff0c4'), paper: c('#efe6d2'), dark: c('#0d0a12'),
  coatA: c('#3d4a6b'), coatB: c('#6b4256'), coatC: c('#4f5a4a'), coatD: c('#8a6a4a'), hat: c('#26222e'),
};
builtOf('wood', HALL.plank, HALL.plankDark, HALL.bark);
builtOf('bronze', HALL.gilt, HALL.giltDark, HALL.iron);
builtOf('stone', HALL.marble, HALL.cream);
flatOf(...(['velvet', 'velvetDark', 'wall', 'wallDark', 'black', 'drape', 'sea', 'seaDark', 'foam', 'sky', 'cloud', 'cloudShade', 'leaf', 'leafDark', 'rope', 'sack', 'lit', 'grave', 'long', 'moon', 'paper', 'dark', 'coatA', 'coatB', 'coatC', 'coatD', 'hat'] as const).map((k) => HALL[k]));

/** Cartón recortado: una silueta con grosor. */
function cut(draw: (s: Shape) => void, thick = 0.09): BufferGeometry {
  const s = new Shape();
  draw(s);
  return new ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 7 }).translate(0, 0, -thick / 2);
}
/** Fila de crestas que rompen hacia la derecha. */
const crests = (n: number, w: number, h: number, base: number): BufferGeometry => cut((s) => {
  const x0 = (-n * w) / 2;
  s.moveTo(x0, -base);
  s.lineTo(x0, 0);
  for (let i = 0; i < n; i++) {
    const x = x0 + i * w;
    s.bezierCurveTo(x + w * 0.3, h * 0.1, x + w * 0.42, h * 1.15, x + w * 0.86, h);
    s.bezierCurveTo(x + w * 0.62, h * 0.86, x + w * 0.66, h * 0.28, x + w, 0);
  }
  s.lineTo(-x0, -base);
});
/** Contorno a lóbulos: nubes, copas y matas. */
const puffs = (w: number, h: number, n: number, flat: boolean): BufferGeometry => cut((s) => {
  const at = (i: number): [number, number] => {
    const a = flat ? Math.PI * (1 - i / n) : (i / n) * Math.PI * 2;
    return [(Math.cos(a) * w) / 2, flat ? Math.sin(a) * h : (Math.sin(a) * h) / 2];
  };
  s.moveTo(...at(0));
  for (let i = 0; i < n; i++) {
    const [[ax, ay], [bx, by]] = [at(i), at(i + 1)];
    const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
    const l = Math.hypot(mx, my) || 1;
    const o = Math.hypot(bx - ax, by - ay) * 0.62;
    s.quadraticCurveTo(mx + (mx / l) * o, my + (my / l) * o, bx, by);
  }
});
const FOYER: Air = { far: c('#4b2430'), low: c('#1c0e18'), glow: c('#ffb067').multiplyScalar(0.35) };
const LOFT: Air = { far: c('#161b3c'), low: c('#080a1a'), glow: c('#4a5fa8').multiplyScalar(0.25) };
const SEA: Air = { far: c('#1d4468'), low: c('#0c1f3d'), glow: c('#ffe6a8').multiplyScalar(0.45) };
const WOOD: Air = { far: c('#143c3f'), low: c('#0a1c26'), glow: c('#a8ffe0').multiplyScalar(0.18) };
const HOUSE: Air = { far: c('#2a121d'), low: c('#0e070e'), glow: c('#ffb067').multiplyScalar(0.2) };
const MUTE: Air = { far: c('#17181f'), low: c('#08080c'), glow: c('#000000') };
const ZONES: readonly (readonly [z: number, air: Air])[] = [[-14, FOYER], [-46, FOYER], [-60, LOFT], [-98, LOFT], [-112, SEA], [-146, SEA], [-158, WOOD], [-180, WOOD], [-190, FOYER], [-196, HOUSE]];

type Bit =
  | 'lampara' | 'llama' | 'foco' | 'lente' | 'timbal' | 'parche' | 'tubos' | 'boca' | 'aroOro' | 'aroRojo' | 'aroAzul' | 'caracola'
  | 'abrigo1' | 'abrigo2' | 'abrigo3' | 'lejos1' | 'lejos2' | 'lejos3' | 'butaca' | 'olon' | 'pez' | 'saco' | 'cruz' | 'corro' | 'candil' | 'aqui' | 'nota' | 'hoja' | 'polvo' | 'mota' | 'estrella' | 'aplauso';

const fine = { bevel: 0.012, crease: 0.7, wear: 0.15 };

/** Un abrigo con la forma de quien lo llevaba, y su sombrero en el aire. Por el cuello no se ve a nadie. */
function coat(tone: ReturnType<typeof c>, kind: number, sat: boolean): BufferGeometry {
  const g = new Geo(fine);
  const up = sat ? 0.42 : 0.86;
  if (sat) g.shell([[0.2, 0.16], [0.24, 0.02], [0.22, -0.16]], 12, tone, { folds: 5, depth: 0.06 }, { at: [0, 0.56, 0.24], rot: [1.45, 0, 0], scale: [1, 1.2, 0.8], vary: 0.1 });
  else g.shell([[0.17, 0.06], [0.22, -0.24], [0.29, -0.78]], 14, tone, { folds: 7, depth: 0.09 }, { at: [0, up, 0], scale: [1, 1, 0.8], vary: 0.1 });
  g.shell([[0.075, 0.6], [0.14, 0.57], [0.235, 0.48], [0.215, 0.26], [0.17, 0]], 14, tone, { folds: 4, depth: 0.04 }, { at: [0, up, 0], scale: [1, 1, 0.72], vary: 0.08 });
  g.torus(0.082, 0.028, 14, kind === 1 ? HALL.gilt : kind === 2 ? HALL.paper : HALL.coatD, { at: [0, up + 0.59, 0], rot: [Math.PI / 2 - 0.2, 0, 0], scale: [1, 0.86, 1] });
  g.cyl(0.07, 0.07, 0.02, 12, HALL.dark, { at: [0, up + 0.58, 0] });
  for (const s of [-1, 1]) {
    const bent = kind === 1 && s > 0 && !sat;
    g.cyl(0.075, 0.062, 0.36, 9, tone, { at: [s * 0.25, up + 0.36, bent ? 0.05 : 0.02], rot: [bent ? -0.5 : -0.12, 0, s * 0.2], vary: 0.08 });
    g.cyl(0.062, 0.055, 0.32, 9, tone, { at: [s * (sat ? 0.24 : 0.27), up + (bent ? 0.28 : sat ? 0.13 : 0.08), bent ? 0.25 : sat ? 0.16 : 0.08], rot: [bent ? -2 : sat ? -1.1 : -0.35, 0, 0], vary: 0.08 });
  }
  if (kind === 1) g.lathe([[0, 0.24], [0.1, 0.235], [0.108, 0.03], [0.17, 0.012], [0.172, 0]], 20, HALL.hat, { at: [0, up + 0.84, 0.01], rot: [0.08, 0, 0.05] }).torus(0.109, 0.012, 18, HALL.velvet, { at: [0, up + 0.88, 0.01], rot: [Math.PI / 2, 0, 0] });
  else if (kind === 2) {
    g.lathe([[0, 0.08], [0.1, 0.06], [0.19, 0.02], [0.24, 0]], 20, HALL.velvetDark, { at: [0, up + 0.84, 0], rot: [0.05, 0, -0.14] });
    for (let i = 0; i < 4; i++) g.ico(0.04, 1, HALL.velvet, { at: [-0.1 + i * 0.03, up + 0.89, 0.09 - i * 0.05] });
  } else g.lathe([[0, 0.12], [0.08, 0.11], [0.115, 0.04], [0.118, 0.01], [0.175, 0.018], [0.178, 0]], 20, HALL.hat, { at: [0, up + 0.84, 0], rot: [0.1, 0, -0.06] });
  return g.build(true);
}
function bits(): Record<Bit, BufferGeometry> {
  const ring = (tone: ReturnType<typeof c>): BufferGeometry => new Geo().torus(1, 0.028, 40, tone, { rot: [Math.PI / 2, 0, 0], glow: 0.9 }).torus(0.86, 0.012, 40, tone, { rot: [Math.PI / 2, 0, 0], glow: 0.6 }).build(true);
  const wave = new Geo(fine);
  // Una ola de cartón: silueta de crestas sobre un listón.
  wave.add(crests(7, 2, 1.15, 1.7), HALL.foam, { at: [0, 0.1, -0.03] }).add(crests(7, 2, 1.1, 1.8), HALL.sea, { at: [0.07, 0, 0.05] }).add(crests(7, 2, 0.8, 1.6), HALL.seaDark, { at: [0.5, -0.35, 0.16] });
  const fish = new Geo(fine).cyl(0.42, 0.42, 0.05, 18, HALL.gilt, { rot: [Math.PI / 2, 0, 0], scale: [1.6, 1, 1] }).cone(0.36, 0.5, 3, HALL.gilt, { at: [-0.78, 0, 0], rot: [0, 0, -Math.PI / 2], scale: [1, 1, 0.12] }).cyl(0.05, 0.05, 0.08, 10, HALL.dark, { at: [0.36, 0.08, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 3; i++) fish.torus(0.2, 0.02, 10, HALL.giltDark, { at: [0.05 - i * 0.2, 0, 0.03], scale: [0.5, 1, 0.5] });
  // Lo de la sala se ve desde el escenario: pocas caras.
  const seat = new Geo().box(0.6, 0.12, 0.52, HALL.velvet, { at: [0, 0.42, 0.04], vary: 0.06 }).box(0.6, 0.7, 0.12, HALL.velvet, { at: [0, 0.76, -0.26], rot: [-0.12, 0, 0], vary: 0.06 }).box(0.5, 0.05, 0.1, HALL.gilt, { at: [0, 1.13, -0.3] });
  for (const s of [-1, 1]) seat.box(0.07, 0.5, 0.5, HALL.plankDark, { at: [s * 0.33, 0.36, 0] }).box(0.09, 0.05, 0.42, HALL.gilt, { at: [s * 0.33, 0.62, 0.02] });
  const far = (tone: Color, hat: boolean): BufferGeometry => {
    const g = new Geo().lathe([[0.3, 0.1], [0.24, 0.6], [0.2, 0.95], [0.27, 1.28], [0.2, 1.42], [0.1, 1.5], [0, 1.5]], 9, tone, { scale: [1.12, 1, 0.74], vary: 0.06 });
    for (const s of [-1, 1]) g.cyl(0.075, 0.06, 0.7, 6, tone, { at: [s * 0.31, 1.02, 0.04], rot: [-0.12, 0, s * 0.1], vary: 0.05 });
    if (hat) g.cyl(0.13, 0.14, 0.2, 9, HALL.hat, { at: [0, 1.8, 0] }).cyl(0.24, 0.24, 0.025, 11, HALL.hat, { at: [0, 1.7, 0] });
    return g.build(true);
  };
  const drum = new Geo(fine).lathe([[0, 0.12], [0.34, 0.16], [0.68, 0.5], [0.78, 0.86]], 26, HALL.velvet, { vary: 0.05 }).torus(0.79, 0.045, 28, HALL.gilt, { at: [0, 0.86, 0], rot: [Math.PI / 2, 0, 0] }).torus(0.62, 0.03, 24, HALL.gilt, { at: [0, 0.42, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    drum.cyl(0.02, 0.02, 0.5, 6, HALL.gilt, { at: [Math.sin(a) * 0.77, 0.66, Math.cos(a) * 0.77], rot: [0, 0, 0] }).box(0.1, 0.05, 0.05, HALL.gilt, { at: [Math.sin(a) * 0.83, 0.92, Math.cos(a) * 0.83], rot: [0, a, 0] });
  }
  for (let i = 0; i < 3; i++) drum.cyl(0.03, 0.045, 0.42, 7, HALL.giltDark, { at: [Math.sin(i * 2.1) * 0.4, 0.14, Math.cos(i * 2.1) * 0.4], rot: [Math.cos(i * 2.1) * 0.4, 0, -Math.sin(i * 2.1) * 0.4] });
  const pipes = new Geo(fine).box(1.25, 0.5, 0.6, HALL.plankDark, { at: [0, 0.25, 0], vary: 0.08 }).box(1.35, 0.08, 0.7, HALL.gilt, { at: [0, 0.52, 0] });
  for (const [x, h] of [[-0.42, 1.5], [-0.15, 2], [0.15, 2.2], [0.42, 1.7]] as const) pipes.cyl(0.115, 0.115, h, 14, HALL.marble, { at: [x, 0.56 + h / 2, 0], vary: 0.05 }).cone(0.115, 0.2, 14, HALL.marble, { at: [x, 0.62, 0], rot: [Math.PI, 0, 0] }).torus(0.12, 0.016, 14, HALL.gilt, { at: [x, 0.5 + h, 0], rot: [Math.PI / 2, 0, 0] });
  const mouths = new Geo();
  for (const x of [-0.42, -0.15, 0.15, 0.42]) mouths.box(0.12, 0.17, 0.05, HALL.long, { at: [x, 0.92, 0.1], glow: 1.5 });
  const lamp = new Geo(fine).lathe([[0, 0.06], [0.26, 0.05], [0.28, 0], [0.1, 0.12], [0.05, 0.2]], 18, HALL.gilt).cyl(0.032, 0.045, 1.35, 9, HALL.gilt, { at: [0, 0.8, 0] });
  for (let i = 0; i < 3; i++) lamp.torus(0.2, 0.02, 14, HALL.gilt, { at: [Math.sin(i * 2.1) * 0.2, 1.42, Math.cos(i * 2.1) * 0.2], rot: [0, i * 2.1 + Math.PI / 2, 0], scale: [1, 0.8, 1] }).lathe([[0.03, 0], [0.1, 0.06], [0.115, 0.17], [0.085, 0.21]], 12, HALL.paper, { at: [Math.sin(i * 2.1) * 0.4, 1.46, Math.cos(i * 2.1) * 0.4] });
  const flames = new Geo();
  for (let i = 0; i < 3; i++) flames.ico(0.07, 1, HALL.lit, { at: [Math.sin(i * 2.1) * 0.4, 1.58, Math.cos(i * 2.1) * 0.4], scale: [1, 1.7, 1], glow: 2.4 });
  const spot = new Geo(fine).cyl(0.21, 0.24, 0.6, 16, HALL.iron, { at: [0, 1.55, 0], rot: [1.1, 0, 0] }).torus(0.25, 0.03, 18, HALL.gilt, { at: [0, 1.42, 0.27], rot: [-0.47, 0, 0] }).cyl(0.03, 0.03, 1, 8, HALL.iron, { at: [0, 0.96, 0] }).box(0.07, 0.42, 0.05, HALL.gilt, { at: [0.26, 1.45, 0] }).box(0.07, 0.42, 0.05, HALL.gilt, { at: [-0.26, 1.45, 0] });
  for (let i = 0; i < 3; i++) spot.cyl(0.022, 0.03, 0.75, 7, HALL.iron, { at: [Math.sin(i * 2.1) * 0.22, 0.32, Math.cos(i * 2.1) * 0.22], rot: [Math.cos(i * 2.1) * 0.62, 0, -Math.sin(i * 2.1) * 0.62] });
  const shell = new Geo(fine);
  for (let i = -4; i <= 4; i++) shell.cyl(0.1, 0.05, 1.5, 7, i % 2 ? HALL.cream : HALL.paper, { at: [Math.sin(i * 0.26) * 0.72, 0.72 + Math.cos(i * 0.26) * 0.1, 0.1 * Math.cos(i * 0.5)], rot: [0.1, 0, -i * 0.26], vary: 0.04 });
  const cross = new Geo().box(1.7, 0.02, 0.2, HALL.grave, { rot: [0, Math.PI / 4, 0], glow: 0.35 }).box(1.7, 0.021, 0.2, HALL.grave, { rot: [0, -Math.PI / 4, 0], glow: 0.35 });
  const candil = (lit: boolean): BufferGeometry => {
    const g = new Geo(fine).lathe([[0, 0.05], [0.2, 0.04], [0.22, 0], [0.06, 0.1], [0.035, 0.24]], 16, HALL.gilt).cyl(0.02, 0.025, 1, 8, HALL.gilt, { at: [0, 0.7, 0] }).lathe([[0.05, 0], [0.15, 0.1], [0.17, 0.26], [0.1, 0.34]], 14, HALL.velvetDark, { at: [0, 1.18, 0] });
    g.ico(0.1, 1, HALL.lit, { at: [0, 1.36, 0], glow: lit ? 2.3 : 0.5 });
    if (lit) g.torus(0.5, 0.018, 26, HALL.lit, { at: [0, 0.03, 0], rot: [Math.PI / 2, 0, 0], glow: 1.2 });
    return g.build(true);
  };
  return {
    lampara: lamp.build(true), llama: flames.build(true), foco: spot.build(true), lente: new Geo().cyl(0.2, 0.2, 0.03, 18, HALL.lit, { at: [0, 1.415, 0.275], rot: [1.1, 0, 0], glow: 2.6 }).build(true),
    timbal: drum.build(true), parche: new Geo().cyl(0.76, 0.76, 0.03, 26, HALL.paper, { glow: 0.08 }).build(true), tubos: pipes.build(true), boca: mouths.build(true),
    aroOro: ring(HALL.lit), aroRojo: ring(HALL.grave), aroAzul: ring(HALL.long), caracola: shell.build(true),
    abrigo1: coat(HALL.coatA, 1, false), abrigo2: coat(HALL.coatB, 2, false), abrigo3: coat(HALL.coatC, 0, false),
    lejos1: far(HALL.coatA, true), lejos2: far(HALL.coatB, false), lejos3: far(HALL.coatC, true),
    butaca: seat.build(true), olon: wave.build(true), pez: fish.build(true),
    saco: new Geo(fine).lathe([[0, -0.75], [0.34, -0.7], [0.46, -0.4], [0.4, 0.05], [0.16, 0.34], [0.2, 0.42]], 16, HALL.sack, { vary: 0.1 }).torus(0.17, 0.035, 14, HALL.rope, { at: [0, 0.33, 0], rot: [Math.PI / 2, 0, 0] }).cyl(0.02, 0.02, 14, 6, HALL.rope, { at: [0, 7.3, 0] }).build(true),
    cruz: cross.build(true), corro: new Geo().cyl(1, 1, 0.015, 44, HALL.lit, { glow: 0.5 }).build(true),
    candil: candil(false), aqui: candil(true),
    nota: new Geo(fine).ico(0.12, 1, HALL.lit, { scale: [1.25, 0.9, 0.8], rot: [0, 0, 0.4], glow: 1.5 }).box(0.028, 0.5, 0.028, HALL.lit, { at: [0.13, 0.25, 0], glow: 1.3 }).box(0.17, 0.07, 0.024, HALL.lit, { at: [0.21, 0.46, 0], rot: [0, 0, -0.6], glow: 1.3 }).build(true),
    hoja: new Geo().box(0.3, 0.42, 0.008, HALL.paper).box(0.2, 0.012, 0.012, HALL.dark, { at: [0, 0.1, 0] }).box(0.2, 0.012, 0.012, HALL.dark, { at: [0, 0, 0] }).box(0.2, 0.012, 0.012, HALL.dark, { at: [0, -0.1, 0] }).build(true),
    polvo: new Geo().add(new DodecahedronGeometry(0.3, 0), HALL.cream).build(true), mota: new Geo().ico(0.03, 0, HALL.lit, { glow: 1.2 }).build(true),
    estrella: new Geo().ico(0.16, 0, HALL.moon, { scale: [1, 1, 0.3], glow: 1.1 }).cyl(0.008, 0.008, 9, 4, HALL.rope, { at: [0, 4.6, 0] }).build(true),
    aplauso: new Geo(fine).lathe([[0, 0.12], [0.08, 0.11], [0.115, 0.04], [0.118, 0.01], [0.175, 0.018], [0.178, 0]], 20, HALL.hat).torus(0.12, 0.012, 16, HALL.gilt, { at: [0, 0.03, 0], rot: [Math.PI / 2, 0, 0] }).build(true),
  };
}

/** Haz de foco: un cono que se apaga hacia abajo. */
function shaft(): Mesh<ConeGeometry, ShaderMaterial> {
  const geo = new ConeGeometry(1, 1, 40, 1, true).translate(0, -0.5, 0);
  const mat = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uK: { value: 0 }, uTone: { value: HALL.lit.clone() } },
    vertexShader: 'varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = -position.y; vec4 w = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-w.xyz); gl_Position = projectionMatrix * w; }',
    fragmentShader: 'varying float vY; varying vec3 vN; varying vec3 vV; uniform float uK; uniform vec3 uTone; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(uTone * uK * e * mix(0.34, 0.05, vY), 1.0); }',
  });
  const m = new Mesh(geo, mat);
  m.frustumCulled = false;
  m.visible = false;
  return m;
}
interface Beam { mesh: Mesh<ConeGeometry, ShaderMaterial>; k: number; x: number; y: number; z: number; r: number }

/** Un teatro parado en mitad de la función. Lo que suena, se mueve. */
export class TeatroScenery extends ChapterStage<Bit> {
  private readonly key = new SpotLight(0xffe2b0, 0, 40, 0.34, 0.55, 1);
  private readonly beams: Beam[];
  private readonly crowd: { k: Bit; x: number; y: number; z: number; yaw: number; s: number; seat: boolean }[] = [];
  private readonly shown = new Map<string, number>();
  private readonly sacks = new Map<string, number>();
  private quiet = 0;
  private over = 0;
  private clap = 0;
  private done = false;

  constructor(parent: Object3D, level: LevelDef, def: RegionDef, sim: Simulation) {
    super(parent, level, def, {
      look: THEATRE, density: 0.016, rim: c('#8a5a48'), edge: 0.06, lamps: 5,
      hemi: [0xb9a4c8, 0x5a3830, 0.85], sun: [0xffd9ae, 1.1], fill: [0x7f9be0, 0.5],
    });
    const rng = new Rng(1911);
    for (const s of level.solids) if (s.kind === 'box') this.solid(s, rng);
      else this.column(s);
    this.foyer(rng);
    this.rehearsal(rng);
    this.loft(rng);
    this.sea(rng);
    this.forest(rng);
    this.dressing(rng);
    this.house(rng);
    this.finish(bits(), (d, g) => this.mover(d, g, rng), 220);
    this.beams = Array.from({ length: 4 }, () => ({ mesh: shaft(), k: 0, x: 0, y: 0, z: 0, r: 4 }));
    this.root.add(this.key, this.key.target, ...this.beams.map((b) => b.mesh));
    if (sim.region!.progress.done) (this.done = true, this.over = 1);
  }

  // --- Obra -------------------------------------------------------------------

  private solid(s: BoxSolid, rng: Rng): void {
    if (s.bare) return;
    const [x, y, z] = s.c;
    const [hx, hy, hz] = s.h;
    const g = this.cell(x, z);
    if (s.surface === 'madera') return this.boards(g, x, y + hy, z, hx, hz, hy * 2, rng);
    const north = z < -196;
    const loft = z < -140 && z > -186;
    const [a, b] = north ? [HALL.black, HALL.drape] : loft ? [HALL.leafDark, HALL.drape] : [HALL.wall, HALL.wallDark];
    g.box(hx * 2, hy * 2, hz * 2, a, { at: [x, y, z], vary: 0.05 });
    const base = y - hy;
    const long = hx > hz;
    const len = Math.max(hx, hz);
    if (len < 1.2 || hy < 2) return;
    // Zócalo de madera, moldura dorada y pilastras; entre bastidores, telas negras.
    for (const side of [-1, 1]) {
      const at = (k: number, h: number, out = 0): [number, number, number] => (long ? [x + k, base + h, z + side * (hz + out)] : [x + side * (hx + out), base + h, z + k]);
      const size = (w: number, h: number, t: number): [number, number, number] => (long ? [w, h, t] : [t, h, w]);
      if (north || loft) {
        for (let k = -len + 0.5; k < len; k += 0.95) g.cyl(0.36, 0.46, hy * 2 - 0.3, 9, b, { at: at(k, hy, 0.02), scale: long ? [1, 1, 0.5] : [0.5, 1, 1], vary: 0.07 });
        continue;
      }
      g.box(...size(len * 2, 1.15, 0.12), HALL.plankDark, { at: at(0, 0.58, 0.04), vary: 0.07 });
      g.box(...size(len * 2, 0.09, 0.2), HALL.gilt, { at: at(0, 1.2, 0.06), vary: 0.05 });
      g.box(...size(len * 2, 0.16, 0.16), HALL.gilt, { at: at(0, Math.min(hy * 2 - 0.5, 6.4), 0.05), vary: 0.05 });
      for (let k = -len + 1.6; k < len - 0.8; k += 3.4) {
        g.box(...size(0.46, Math.min(hy * 2 - 0.6, 6.3), 0.16), b, { at: at(k, Math.min(hy * 2 - 0.6, 6.3) / 2, 0.06), vary: 0.06 });
        g.box(...size(0.62, 0.22, 0.24), HALL.gilt, { at: at(k, Math.min(hy * 2 - 0.7, 6.1), 0.08) });
        g.torus(0.62, 0.035, 22, HALL.gilt, { at: at(k + 1.7, 3.3, 0.05), rot: [0, long ? 0 : Math.PI / 2, 0], scale: [0.85, 1.35, 1] });
      }
    }
  }
  /** Tablas a lo largo, y debajo, el entramado. */
  private boards(g: Geo, x: number, top: number, z: number, hx: number, hz: number, thick: number, rng: Rng): void {
    const across = hz > hx;
    const [w, l] = across ? [hx * 2, hz * 2] : [hz * 2, hx * 2];
    const n = Math.max(2, Math.round(w / 0.62));
    const step = w / n;
    for (let i = 0; i < n; i++) {
      const k = -w / 2 + (i + 0.5) * step;
      const cut = rng.range(-0.3, 0.3) * l;
      for (const [a, b] of [[-l / 2, cut], [cut, l / 2]] as const) {
        const m = (a + b) / 2;
        g.box(across ? step - 0.03 : b - a - 0.02, 0.14, across ? b - a - 0.02 : step - 0.03, rng.next() < 0.3 ? HALL.plankDark : HALL.plank, { at: across ? [x + k, top - 0.07, z + m] : [x + m, top - 0.07, z + k], vary: 0.13 });
      }
    }
    g.box(hx * 2 - 0.08, thick - 0.14, hz * 2 - 0.08, HALL.plankDark, { at: [x, top - 0.14 - (thick - 0.14) / 2, z], vary: 0.08 });
  }
  private column(s: Extract<Solid, { kind: 'cyl' }>): void {
    const [x, y, z] = s.c;
    const g = this.cell(x, z);
    const base = y - s.hh;
    if (z > -40) {
      g.cyl(s.r, s.r * 1.06, s.hh * 2, 18, HALL.marble, { at: [x, y, z], vary: 0.04 });
      for (const [h, r] of [[0.15, 1.5], [0.4, 1.25], [s.hh * 2 - 0.3, 1.35], [s.hh * 2 - 0.7, 1.15]] as const) g.cyl(s.r * r, s.r * r, 0.22, 18, HALL.gilt, { at: [x, base + h, z] });
      return;
    }
    // Árbol de decorado: tronco pintado y copas planas, unas delante de otras.
    g.cyl(s.r * 0.7, s.r * 1.05, s.hh * 2, 10, HALL.bark, { at: [x, y, z], vary: 0.1 });
    for (let i = 0; i < 4; i++) g.add(puffs(4.6 - i * 0.6, 3 - i * 0.3, 9, false), i % 2 ? HALL.leaf : HALL.leafDark, { at: [x + Math.sin(i * 2.3 + x) * 0.8, base + 6 + i * 1.15, z + 0.35 * (i - 1.5)], vary: 0.05 });
    for (const a of [0.5, -0.6]) g.cyl(0.08, 0.16, 2.2, 7, HALL.bark, { at: [x + a * 1.6, base + 4.7, z], rot: [0, 0, -a * 1.5], vary: 0.1 });
  }
  private curtain(g: Geo, x: number, y: number, z: number, w: number, h: number, tone = HALL.velvet, along: 'x' | 'z' = 'x'): void {
    const n = Math.round(w / 0.42);
    for (let i = 0; i < n; i++) {
      const k = -w / 2 + (i + 0.5) * (w / n);
      g.cyl(0.25, 0.3, h, 8, i % 3 ? tone : HALL.velvetDark, { at: along === 'x' ? [x + k, y + h / 2, z + (i % 2) * 0.09] : [x + (i % 2) * 0.09, y + h / 2, z + k], vary: 0.05 });
    }
    g.box(along === 'x' ? w : 0.5, 0.16, along === 'x' ? 0.5 : w, HALL.gilt, { at: [x, y + 0.1, z] });
  }
  private chandelier(x: number, y: number, z: number, r: number, power = 30): void {
    const g = this.cell(x, z);
    g.cyl(0.03, 0.03, 8, 6, HALL.gilt, { at: [x, y + 4.6, z] }).lathe([[0, -0.6], [0.22, -0.35], [0.1, 0.1], [0.3, 0.4], [0.05, 0.8]], 16, HALL.gilt, { at: [x, y, z] });
    for (const [k, h, n] of [[1, 0, 12], [0.6, 0.62, 8]] as const) {
      g.torus(r * k, 0.05, 32, HALL.gilt, { at: [x, y + h, z], rot: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const [px, pz] = [x + Math.sin(a) * r * k, z + Math.cos(a) * r * k];
        g.cyl(0.035, 0.035, 0.22, 7, HALL.paper, { at: [px, y + h + 0.13, pz] }).ico(0.055, 1, HALL.lit, { at: [px, y + h + 0.31, pz], scale: [1, 1.7, 1], glow: 2.2 });
        g.ico(0.05, 0, HALL.cloud, { at: [px, y + h - 0.16, pz], scale: [0.8, 1.7, 0.8], glow: 0.3 });
      }
    }
    this.glows.push({ x, y: y - 0.4, z, tone: HALL.lit, power, dist: 17, on: () => 1 - this.quiet * 0.9 });
  }
  private guest(x: number, y: number, z: number, yaw: number, i: number): void {
    this.crowd.push({ k: (['abrigo1', 'abrigo2', 'abrigo3'] as const)[i % 3]!, x, y, z, yaw, s: 1 + ((i * 7) % 5) * 0.025, seat: false });
  }

  private foyer(rng: Rng): void {
    const g = this.cell(0, -6);
    g.box(3.4, 0.03, 24, HALL.velvet, { at: [0, 6.02, -6.4] });
    for (const s of [-1, 1]) g.box(0.1, 0.035, 24, HALL.gilt, { at: [s * 1.62, 6.02, -6.4] });
    g.box(20, 0.6, 26, HALL.wallDark, { at: [0, 17.2, -6] });
    for (let z = 4; z > -18; z -= 4.4) for (const x of [-6, 0, 6]) g.box(4.6, 0.3, 3.4, HALL.wall, { at: [x, 16.9, z] }).torus(1, 0.09, 20, HALL.gilt, { at: [x, 16.7, z], rot: [Math.PI / 2, 0, 0] });
    this.chandelier(0, 12.4, -6, 1.9, 46);
    // La calle, detrás del cristal: nieve parada.
    for (const s of [-1, 0, 1]) g.box(2.6, 5.4, 0.1, HALL.sky, { at: [s * 3.2, 9.2, 6.15], glow: 0.35 }).box(0.16, 5.6, 0.2, HALL.gilt, { at: [s * 3.2, 9.2, 6.1] }).box(2.8, 0.16, 0.2, HALL.gilt, { at: [s * 3.2, 9.6, 6.1] });
    for (const [i, [x, z, a]] of ([[-7.4, 3, 1.2], [-6.6, 3.8, 2.4], [7.6, -1.4, -1.3], [6.8, -0.4, -2.2], [-7.6, -5.6, 1.6], [-7, -6.9, 0.7], [7.4, -7.2, -1.8], [-7.5, -16.2, 0.6], [7.6, -16.4, -0.7]] as const).entries()) this.guest(x, 6, z, a, i);
    // Taquilla, con su cartel.
    g.box(2.6, 2.2, 1.4, HALL.plankDark, { at: [8.2, 7.1, 3.2], vary: 0.08 }).box(2.8, 0.14, 1.6, HALL.gilt, { at: [8.2, 8.25, 3.2] }).box(1.5, 2, 0.08, HALL.paper, { at: [9.08, 9.8, -4], rot: [0, Math.PI / 2, 0] });
    for (let i = 0; i < 4; i++) g.box(1, 0.09, 0.09, i ? HALL.dark : HALL.velvet, { at: [9, 10.4 - i * 0.36, -4], rot: [0, Math.PI / 2, 0], scale: [1 - i * 0.16, 1, 1] });
    void rng;
  }
  private rehearsal(rng: Rng): void {
    const g = this.cell(0, -33);
    for (let i = 0; i < 9; i++) {
      // Atriles y sillas, contra la pared.
      const [x, z] = [(i % 2 ? 1 : -1) * rng.range(7.2, 8.3), -22.6 - i * 2.1];
      if (Math.abs(z + 30) < 2 || z < -38) continue;
      g.cyl(0.02, 0.03, 1.2, 7, HALL.iron, { at: [x, 6.6, z] }).box(0.55, 0.4, 0.03, HALL.iron, { at: [x, 7.3, z], rot: [-0.4, i, 0] }).box(0.44, 0.34, 0.02, HALL.paper, { at: [x, 7.32, z + 0.03], rot: [-0.4, i, 0] });
    }
    for (const [i, [x, z, a]] of ([[-7.6, -23.4, 1], [7.6, -26.4, -1.4], [-7.8, -35.6, 1.9], [7.8, -34, -1.7]] as const).entries()) this.guest(x, 6, z, a, i + 1);
    this.chandelier(0, 13.4, -27, 1.5, 32);
    g.box(19, 0.5, 28, HALL.wallDark, { at: [0, 24.2, -33] });
    this.curtain(this.cell(0, -47), 0, 6, -46.9, 17.6, 3.2, HALL.velvetDark);
    const n = this.cell(0, -50);
    for (const s of [-1, 1]) this.curtain(n, s * 5.4, 14, -53.3, 5, 8);
    for (let x = -8.6; x < 8.7; x += 0.6) if (Math.abs(x - 0.6) > 2.4) n.lathe([[0.05, 0], [0.1, 0.12], [0.05, 0.3], [0.09, 0.5], [0.05, 0.66]], 9, HALL.gilt, { at: [x, 14, -47.3] });
    for (const [x, w] of [[-5.2, 6.8], [5.8, 5.6]] as const) n.box(w, 0.12, 0.26, HALL.gilt, { at: [x, 14.72, -47.3] });
    this.lamp(-6.6, 16.6, -50, 14);
    this.lamp(6.6, 16.6, -50, 14);
  }
  private lamp(x: number, y: number, z: number, power = 14, dist = 11): void {
    this.cell(x, z).cyl(0.03, 0.03, 0.4, 7, HALL.gilt, { at: [x, y - 0.3, z] }).lathe([[0.05, 0], [0.14, 0.08], [0.16, 0.2], [0.1, 0.27]], 12, HALL.velvetDark, { at: [x, y - 0.12, z] }).ico(0.09, 1, HALL.lit, { at: [x, y + 0.08, z], glow: 2 });
    this.glows.push({ x, y, z, tone: HALL.lit, power, dist, flick: 0.1, on: () => 1 - this.quiet * 0.8 });
  }
  /** Colgado de cuerdas: barandas, telones enrollados y cielos de cartón. */
  private loft(rng: Rng): void {
    for (const [x, z, hx, hz] of [[0, -59, 3.8, 4], [0, -77.4, 7.4, 6.4], [0, -96, 3.8, 2.8]] as const) {
      const g = this.cell(x, z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(0.05, 0.05, 22, 7, HALL.rope, { at: [x + sx * (hx - 0.2), 25, z + sz * (hz - 0.2)] }).torus(0.12, 0.04, 10, HALL.rope, { at: [x + sx * (hx - 0.2), 14.2, z + sz * (hz - 0.2)], rot: [Math.PI / 2, 0, 0] });
      for (const s of [-1, 1]) {
        for (let k = -hz + 0.3; k < hz; k += 1.6) g.cyl(0.035, 0.035, 1, 7, HALL.giltDark, { at: [x + s * (hx - 0.08), 14.5, z + k] });
        g.box(0.08, 0.08, hz * 2, HALL.plank, { at: [x + s * (hx - 0.08), 15, z], vary: 0.1 });
      }
    }
    for (let i = 0; i < 26; i++) {
      const s = i % 2 ? 1 : -1;
      const [x, z, y] = [s * rng.range(10, 19), -56 - i * 1.9, rng.range(8, 20)];
      const g = this.cell(x, z);
      g.cyl(0.03, 0.03, 34 - y, 5, HALL.rope, { at: [x, y + (34 - y) / 2, z] });
      if (i % 3 === 0) g.lathe([[0, -0.7], [0.34, -0.6], [0.4, -0.2], [0.14, 0.3]], 12, HALL.sack, { at: [x, y, z], vary: 0.1 });
      else if (i % 3 === 1) {
        // Una nube, por detrás es solo madera.
        g.add(puffs(5.4, 1.9, 6, true), HALL.cloudShade, { at: [x + 0.3, y - 0.4, z - 0.1] }).add(puffs(4.6, 1.3, 5, true), HALL.cloud, { at: [x, y - 0.5, z + 0.06] });
        g.box(4.4, 0.16, 0.12, HALL.plank, { at: [x, y - 0.6, z - 0.12] });
      } else this.curtain(g, x, y - 3, z, 5, 7, i % 4 ? HALL.drape : HALL.velvetDark);
    }
    for (let z = -56; z > -106; z -= 5) this.cell(0, z).box(40, 0.3, 0.3, HALL.plankDark, { at: [0, 30, z], vary: 0.1 });
    for (const [x, y, z] of [[-3.4, 16.2, -56], [6.8, 17, -72], [-6.8, 17, -82], [3.4, 16.2, -94.4]] as const) this.lamp(x, y, z, 20, 13);
  }
  /** Segundo acto: filas de olas que se cruzan, y una luna con cara. */
  private sea(rng: Rng): void {
    for (const [x, z, r] of [[-5, -121, 2.7], [5, -130.4, 2.7], [-4, -141.4, 3], [0, -110, 5]] as const) {
      const g = this.cell(x, z);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        g.add(puffs(rng.range(1.8, 2.6), rng.range(0.9, 1.5), 4, true), i % 2 ? HALL.bark : HALL.cloudShade, { at: [x + Math.sin(a) * (r + 0.1), 9 - (r > 4 ? -1.4 : 0), z + Math.cos(a) * (Math.min(r, 2.7) + 0.1)], rot: [0, a, 0], vary: 0.05 });
      }
    }
    const g = this.cell(-12, -150);
    g.cyl(4.6, 4.6, 0.3, 44, HALL.moon, { at: [-13, 23, -153], rot: [Math.PI / 2, 0, 0], glow: 0.85 }).torus(4.7, 0.22, 44, HALL.gilt, { at: [-13, 23, -152.9] });
    for (const s of [-1, 1]) g.torus(0.7, 0.11, 14, HALL.giltDark, { at: [-13 + s * 1.5, 23.9, -152.75], scale: [1, 0.55, 1] });
    g.torus(1.5, 0.13, 20, HALL.giltDark, { at: [-13, 22.2, -152.75], scale: [1, 0.45, 1] });
    this.glows.push({ x: -8, y: 19, z: -147, tone: HALL.moon, power: 60, dist: 30 });
    this.glows.push({ x: 5, y: 15, z: -128, tone: HALL.long, power: 26, dist: 18 });
    // El cielo del fondo, pintado a rayas.
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) this.cell(s * 24, -130).box(0.3, 3.4, 56, i % 2 ? HALL.sky : HALL.seaDark, { at: [s * (24 + i * 0.4), 6 + i * 3.3, -130], vary: 0.03 });
  }
  private forest(rng: Rng): void {
    for (let i = 0; i < 22; i++) {
      const s = i % 2 ? 1 : -1;
      const [x, z] = [s * rng.range(11.4, 13.2), -153 - i * 1.4];
      const g = this.cell(x, z);
      // Matas recortadas, tres planos.
      g.add(puffs(rng.range(2.2, 3.6), rng.range(1, 1.9), 6, true), i % 3 ? HALL.leafDark : HALL.leaf, { at: [x, 10, z], rot: [0, -s * 0.5, 0], vary: 0.04 });
      if (i % 4 === 0) g.lathe([[0, 0.12], [0.1, 0.1], [0.17, 0]], 10, HALL.velvet, { at: [x - s * 1, 10.3, z], glow: 0.2 }).cyl(0.04, 0.05, 0.3, 7, HALL.paper, { at: [x - s, 10.15, z] });
    }
    const g = this.cell(0, -168);
    for (let i = 0; i < 7; i++) g.box(27, 0.1, 2.2, i % 2 ? HALL.leafDark : HALL.drape, { at: [0, 21 + (i % 3) * 0.7, -155 - i * 4], rot: [0.5, 0, 0] });
    g.torus(1.5, 0.5, 28, HALL.moon, { at: [5.4, 18.4, -181.4], scale: [1, 1, 0.3], glow: 0.7 });
    this.glows.push({ x: 0, y: 17, z: -168, tone: c('#8fe6d2'), power: 44, dist: 24 }, { x: 0, y: 14, z: -156, tone: HALL.long, power: 20, dist: 16 }, { x: 0, y: 13.6, z: -178.5, tone: HALL.lit, power: 24, dist: 13 });
  }
  private dressing(rng: Rng): void {
    const g = this.cell(0, -190);
    g.box(15, 0.4, 14.6, HALL.wallDark, { at: [0, 18.2, -190.4] });
    g.box(2.6, 0.12, 1, HALL.plank, { at: [6.2, 10.95, -192], rot: [0, Math.PI / 2, 0] });
    for (const k of [-1, 1]) g.box(0.12, 0.95, 0.12, HALL.gilt, { at: [6, 10.48, -192 + k * 1.1] });
    g.cyl(1.05, 1.05, 0.08, 30, HALL.cloud, { at: [6.86, 12.5, -192], rot: [Math.PI / 2, 0, Math.PI / 2], glow: 0.12 }).torus(1.08, 0.09, 30, HALL.gilt, { at: [6.82, 12.5, -192], rot: [0, Math.PI / 2, 0] });
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 4.2;
      g.ico(0.075, 1, HALL.lit, { at: [6.76, 12.5 + Math.cos(a) * 1.26, -192 + Math.sin(a) * 1.26], glow: 2 });
    }
    this.glows.push({ x: 5.6, y: 12.6, z: -192, tone: HALL.lit, power: 30, dist: 13 });
    // Un perchero con los trajes de la última función.
    g.box(0.1, 0.1, 5, HALL.gilt, { at: [-6.6, 12.2, -190] });
    for (let i = 0; i < 9; i++) g.shell([[0.06, 0.1], [0.24, 0], [0.26, -0.6], [0.36, -1.45]], 11, rng.pick([HALL.velvet, HALL.coatA, HALL.coatB, HALL.leaf, HALL.gilt, HALL.sky]), { folds: 6, depth: 0.12 }, { at: [-6.6, 12, -187.9 - i * 0.52], scale: [1.1, 1, 0.5], vary: 0.1 });
    g.box(1.6, 1, 0.9, HALL.plankDark, { at: [-5.6, 10.5, -195], rot: [0, 0.3, 0], vary: 0.1 }).box(1.7, 0.1, 1, HALL.gilt, { at: [-5.6, 11.02, -195], rot: [0, 0.3, 0] });
  }
  /** El escenario por dentro y, más allá de las candilejas, la sala llena de abrigos. */
  private house(rng: Rng): void {
    const { x, y, z, hz } = STAGE;
    const front = z - hz;
    const g = this.cell(0, -214);
    g.torus(9.4, 0.06, 60, HALL.gilt, { at: [x, y + 0.02, z + 1], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.3] }).torus(4, 0.05, 44, HALL.gilt, { at: [x, y + 0.02, z + 1], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.3] });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) this.curtain(this.cell(s * 15, -202 - i * 7), s * 15, y, -202 - i * 7, 2.4, 13, HALL.drape);
    for (let i = 0; i < 5; i++) this.curtain(this.cell(0, -200 - i * 6.4), 0, y + 13, -200 - i * 6.4, 31, 3.4, i % 2 ? HALL.drape : HALL.velvetDark);
    const n = this.cell(0, -236);
    // Candilejas y la concha del apuntador.
    for (let i = -7; i <= 7; i++) if (Math.abs(i) > 0) {
      n.lathe([[0.3, 0], [0.32, 0.3], [0.2, 0.42]], 12, HALL.gilt, { at: [i * 2, y, front - 0.2], scale: [1, 1, 0.6] }).ico(0.1, 1, HALL.lit, { at: [i * 2, y + 0.22, front + 0.05], glow: 2.2 });
    }
    for (const i of [-10, -3.4, 3.4, 10]) this.glows.push({ x: i, y: y + 0.7, z: front + 0.6, tone: HALL.lit, power: 22, dist: 12, on: () => 1 - this.quiet * 0.86 });
    for (let i = -3; i <= 3; i++) n.torus(1 - Math.abs(i) * 0.04, 0.12, 16, HALL.gilt, { at: [i * 0.26, y + 0.1, front - 0.5], rot: [0, Math.PI / 2 + i * 0.13, 0], vary: 0.05 });
    // Embocadura.
    for (const s of [-1, 1]) {
      n.box(2.4, 17, 1.6, HALL.velvetDark, { at: [s * 17.6, y + 7, front - 1.4] }).box(0.6, 17, 1.8, HALL.gilt, { at: [s * 16.2, y + 7, front - 1.4], vary: 0.05 });
      this.curtain(n, s * 14.6, y, front - 0.9, 2.6, 13.4);
    }
    n.box(36, 3, 1.6, HALL.velvetDark, { at: [0, y + 15.6, front - 1.4] }).box(32, 0.6, 1.8, HALL.gilt, { at: [0, y + 14, front - 1.4], vary: 0.05 });
    // El patio de butacas: en escalones hacia el fondo, y dos pisos de palcos en herradura.
    let id = 0;
    for (let r = 0; r < 8; r++) {
      const [ry, rz] = [y - 2.6 + r * 0.42, front - 5.2 - r * 1.75];
      this.cell(0, rz).box(34, 0.4, 1.8, HALL.velvetDark, { at: [0, ry - 0.2, rz] });
      for (let i = -8; i <= 8; i++) {
        if (i === 0 || (r * 5 + i * 3) % 13 === 0) continue;
        this.crowd.push({ k: (['lejos1', 'lejos2', 'lejos3'] as const)[(id = (id * 5 + i + r + 20) % 97) % 3]!, x: i * 1.45, y: ry, z: rz, yaw: 0, s: 0.94 + (id % 5) * 0.03, seat: true });
      }
    }
    for (let f = 0; f < 3; f++) for (let i = 0; i < 13; i++) {
      const a = ((i / 12) * 1.24 - 0.62) * Math.PI;
      const [px, pz, py] = [Math.sin(a) * 20.5, front - 6 - Math.cos(a) * 15, y + 0.6 + f * 4];
      const b = this.cell(px, pz);
      b.box(4.4, 1.3, 0.4, f % 2 ? HALL.velvetDark : HALL.wall, { at: [px, py, pz], rot: [0, -a, 0], vary: 0.05 }).box(4.5, 0.16, 0.6, HALL.gilt, { at: [px, py + 0.7, pz], rot: [0, -a, 0] }).torus(0.4, 0.05, 16, HALL.gilt, { at: [px - Math.sin(a) * 0.24, py, pz + Math.cos(a) * 0.24], rot: [0, -a, 0] });
      b.box(5.8, 4.2, 0.4, HALL.wall, { at: [px + Math.sin(a) * 2.6, py + 1.6, pz - Math.cos(a) * 2.6], rot: [0, -a, 0] });
      if (f === 1 && i % 3 === 0) this.glows.push({ x: px * 0.86, y: py + 2, z: pz + Math.cos(a) * 2, tone: HALL.lit, power: 26, dist: 15, on: () => 1 - this.quiet });
      b.ico(0.11, 1, HALL.lit, { at: [px - Math.sin(a) * 0.3, py + 1.2, pz + Math.cos(a) * 0.3], glow: 1.7 });
      if ((i + f) % 2) this.crowd.push({ k: (['lejos2', 'lejos1', 'lejos3'] as const)[(i + f) % 3]!, x: px + Math.sin(a) * 1, y: py - 0.2, z: pz - Math.cos(a) * 1, yaw: -a, s: 1, seat: false });
    }
    n.box(46, 0.5, 30, HALL.wallDark, { at: [0, y + 17.4, front - 14] });
    this.chandelier(0, y + 10.6, front - 11, 3, 60);
    void rng;
  }

  private mover(d: Mover, g: Geo, rng: Rng): void {
    const [hx, hy, hz] = d.solid.h;
    switch (d.look) {
      case 'puerta':
        for (const s of [-1, 1]) {
          g.box(hx - 0.04, hy * 2, hz * 1.4, HALL.plankDark, { at: [(s * hx) / 2, 0, 0], vary: 0.06 });
          for (const k of [-0.5, 0.42]) g.box(hx - 0.6, hy * 0.7, hz * 1.7, HALL.velvet, { at: [(s * hx) / 2, k * hy, 0] }).torus(0.5, 0.04, 20, HALL.gilt, { at: [(s * hx) / 2, k * hy, hz * 0.9], scale: [0.9, 1, 1] });
          g.box(hx, 0.14, hz * 2, HALL.gilt, { at: [(s * hx) / 2, hy - 0.07, 0] }).torus(0.16, 0.04, 14, HALL.gilt, { at: [s * 0.3, -0.1, hz * 0.95] });
        }
        return;
      case 'telon':
        return this.curtain(g, 0, -hy, 0, hx * 2 + 0.6, hy * 2 + 0.4);
      case 'luz':
        for (let i = 0; i < 9; i++) g.box(hx * 2 - 0.2 - (i % 3) * 0.5, 0.05, (hz * 2) / 9 - 0.12, HALL.moon, { at: [((i % 2) - 0.5) * 0.3, hy, -hz + ((i + 0.5) * hz * 2) / 9], glow: 0.8 });
        return;
      case 'nube':
        this.boards(g, 0, hy, 0, hx, hz, 0.4, rng);
        for (const s of [-1, 1]) {
          g.add(puffs(hz * 2 + 0.6, 0.55, 8, true), HALL.cloudShade, { at: [s * (hx + 0.02), -0.3, 0], rot: [0, Math.PI / 2, 0] }).add(puffs(hz * 2 + 1.4, 1.3, 9, false), HALL.cloud, { at: [s * (hx + 0.12), -0.62, 0], rot: [0, Math.PI / 2, 0] });
          for (const k of [-1, 1]) g.cyl(0.04, 0.04, 20, 6, HALL.rope, { at: [s * (hx - 0.1), 10, k * (hz - 0.3)] });
        }
        return;
      case 'ola':
        this.boards(g, 0, hy, 0, hx, hz, hy * 2, rng);
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          const [u, w] = [Math.sin(a), Math.cos(a)];
          g.add(crests(3, 1.42, 0.62, 1.2), HALL.foam, { at: [u * (hx + 0.06), hy - 0.55, w * (hz + 0.06)], rot: [0, a, 0] }).add(crests(3, 1.42, 0.58, 1.3), i % 2 ? HALL.seaDark : HALL.sea, { at: [u * (hx + 0.14), hy - 0.66, w * (hz + 0.14)], rot: [0, a, 0] });
        }
        g.cyl(0.2, 0.2, 7, 9, HALL.iron, { at: [0, -3.9, 0] });
        return;
      default:
        this.boards(g, 0, hy, 0, hx, hz, 0.3, rng);
        g.box(hx * 2 - 0.12, hy * 2 - 0.3, hz * 2 - 0.12, HALL.plankDark, { at: [0, -0.15, 0], vary: 0.06 });
        for (const s of [-1, 1]) {
          g.box(hx * 2 + 0.04, 0.12, 0.08, HALL.gilt, { at: [0, hy - 0.2, s * hz] }).box(0.08, 0.12, hz * 2 + 0.04, HALL.gilt, { at: [s * hx, hy - 0.2, 0] });
          if (hy > 1) for (let k = -hy + 0.5; k < hy - 0.4; k += 0.9) g.box(hx * 1.5, 0.1, 0.06, HALL.giltDark, { at: [0, k, s * hz] });
        }
        g.cyl(0.24, 0.24, 9, 10, HALL.iron, { at: [0, -hy - 4.4, 0] });
    }
  }

  protected override pose(d: Mover, mesh: Mesh, k: number): void {
    if (d.look === 'luz') mesh.visible &&= k > 0.03;
  }

  // --- En marcha --------------------------------------------------------------

  override onEvent(e: SimEvent): void {
    if (e.type === 'cue') {
      if (e.what === 'despierta') for (let i = 0; i < 9; i++) this.puff('nota', e.pos, 1.6, { g: -0.4, up: 1.2, life: 1.5, s: 0.8, spread: 0.5 });
      else if (e.what === 'toca') this.puff('nota', e.pos, 0.8, { g: -0.6, up: 1, life: 1, s: 0.6 });
      else if (e.what === 'sordo') for (let i = 0; i < 4; i++) this.puff('polvo', e.pos, 0.7, { g: 1, life: 0.6, s: 0.3, fade: true });
      else if (e.what === 'suelta') this.sacks.set(e.id, 0);
      else if (e.what === 'cae') {
        for (let i = 0; i < 16; i++) this.puff('polvo', { x: e.pos.x, y: e.pos.y + 0.3, z: e.pos.z }, 4.5, { g: 0, up: 0.2, life: 0.9, s: 1, fade: true });
        for (let i = 0; i < 5; i++) this.puff('hoja', { x: e.pos.x, y: e.pos.y + 0.6, z: e.pos.z }, 2.4, { g: 2.4, up: 1.6, life: 1.8, s: 0.9 });
      } else if (e.what === 'foco') for (const b of [this.beams.find((o) => o.k < 0.02) ?? this.beams[0]!]) Object.assign(b, { x: e.pos.x, y: e.pos.y, z: e.pos.z, k: 1.4 });
    } else if (e.type === 'hush') for (let i = 0; i < 22; i++) this.puff('nota', e.pos, e.on ? 2 : 5, { g: 0, up: 0.8, life: e.on ? 0.9 : 1.8, s: 1, spread: e.on ? 5 : 0.6 });
    else if (e.type === 'regionDone') {
      this.done = true;
      this.clap = 6;
    } else if (e.type === 'enemyShock') for (let i = 0; i < 9; i++) this.puff('hoja', { x: e.pos.x, y: e.pos.y + 0.4, z: e.pos.z }, e.radius * 0.8, { g: 3, up: 0.9, life: 1.5, s: 0.8 });
  }

  protected draw(focus: Vector3, now: number, sim: Simulation, _alpha: number, dt: number): void {
    const run = sim.region!;
    const own = run.own as TeatroRun;
    const { boss } = run;
    const { z } = focus;
    this.quiet = damp(this.quiet, own.hushed ? 1 : 0, own.hushed ? 2.2 : 6, dt);
    this.over = damp(this.over, this.done ? 1 : 0, 0.5, dt);
    let i = 0;
    while (i < ZONES.length - 1 && z < ZONES[i + 1]![0]) i++;
    const [a, b] = [ZONES[i]!, ZONES[Math.min(i + 1, ZONES.length - 1)]!];
    const k = a === b ? 0 : clamp((a[0] - z) / (a[0] - b[0]), 0, 1);
    if (this.quiet > 0.01) this.air(HOUSE, MUTE, this.quiet);
    else this.air(a[1], b[1], k);
    const inSea = clamp((-104 - z) / 8, 0, 1) * clamp((z + 186) / 6, 0, 1);
    const onStage = clamp((-196 - z) / 5, 0, 1);
    fogUniforms.uDensity.value = lerp(0.015, 0.02, inSea) - onStage * 0.007;
    this.sun.intensity = lerp(1.15, 0.85, inSea) * (1 - onStage * 0.45) * (1 - this.quiet * 0.82) + this.over * onStage * 0.5;
    this.sun.color.setHex(inSea > 0.5 ? 0xbfdcff : 0xffd9ae);
    this.hemi.intensity = lerp(0.85, 0.8, inSea) * (1 - onStage * 0.35) * (1 - this.quiet * 0.55);
    this.fill.intensity = 0.5 * (1 - this.quiet * 0.4);

    this.stands(own, focus, now, dt);
    this.lights(own, focus, sim, dt);
    this.people(focus, boss.stage === 'vencido' ? this.over : 0);
    this.sets(focus, now, sim, dt);
    if (Math.random() < dt * 7 * (1 - this.quiet)) this.puff('mota', { x: focus.x + (Math.random() - 0.5) * 14, y: focus.y + Math.random() * 5, z: focus.z - Math.random() * 14 + 3 }, 0.12, { g: 0, life: 3.4, s: 0.7 });
    if (this.clap > 0) {
      // Un solo aplauso, desde la concha.
      this.clap -= dt;
      const at = STAGE.z - STAGE.hz - 0.5;
      this.put('aplauso', 0, STAGE.y + 0.55 + Math.abs(Math.sin(now * 9)) * 0.16, at + 0.3, 0, 0, Math.sin(now * 9) * 0.2, 1.3);
    } else if (z < -190) this.put('aplauso', 0, STAGE.y + 0.42, STAGE.z - STAGE.hz - 0.3, 0.1, 0.4, 0.08, 1.3);
    for (const q of this.def.checkpoints) if (Math.abs(q.z - z) < 50) this.put(q.id === run.progress.checkpoint ? 'aqui' : 'candil', q.x - 1.6, q.y - 0.05, q.z);
  }

  /** Lámparas, timbales y tubos: apagados esperan; con su nota, se encienden. */
  private stands(own: TeatroRun, focus: Vector3, now: number, dt: number): void {
    const { tick } = own.run.sim;
    for (const s of own.cues) {
      const { def } = s;
      if (Math.abs(def.z - focus.z) > 48) continue;
      const awake = own.awake(s) || (s.k >= 1 && !def.rest);
      const lit = damp(this.shown.get(def.id) ?? 0, awake ? 1 : def.voice === 'larga' ? s.k * 0.8 : 0, 10, dt);
      this.shown.set(def.id, lit);
      const y = def.y - 0.05;
      const ready = !own.run.progress.rung.includes(def.id) && s.back <= tick;
      const beat = 0.5 + 0.5 * Math.sin(now * 2.6 + def.x);
      const ring: Bit = def.voice === 'clara' ? 'aroOro' : def.voice === 'grave' ? 'aroRojo' : 'aroAzul';
      if (ready && !awake) this.put(ring, def.x, y + 0.03, def.z, 0, now * 0.3, 0, 1.05 + beat * 0.08, -0.25 + beat * 0.25);
      if (def.voice === 'clara') {
        const lens = def.beam !== undefined || def.id === 'luna';
        const yaw = def.beam ? Math.atan2(def.beam.x - def.x, def.beam.z - def.z) : def.id === 'luna' ? 2.5 : def.yaw;
        this.put(lens ? 'foco' : 'lampara', def.x, y, def.z, 0, yaw);
        if (lit > 0.04) this.put(lens ? 'lente' : 'llama', def.x, y, def.z, 0, yaw, 0, 1, lit * 0.6 - 0.5);
      } else if (def.voice === 'grave') {
        this.put('timbal', def.x, y, def.z, 0, def.yaw);
        const shake = Math.max(0, 1 - (tick - s.last) / 34);
        this.flash.r = lit * 0.35;
        this.put('parche', def.x, y + 0.9 + Math.sin(now * 70) * 0.03 * shake, def.z);
        this.flash.r = 0;
        if (def.tide) this.put('caracola', def.x + (def.x > 0 ? 1 : -1) * 0.5, y + 0.3, def.z, 0, def.yaw, 0, 1.2);
      } else {
        const jig = s.k > 0 && s.k < 1 ? Math.sin(now * 60) * 0.012 : 0;
        this.put('tubos', def.x + jig, y, def.z, 0, def.yaw);
        this.put('boca', def.x + jig, y, def.z, 0, def.yaw, 0, 1, lit * 1.3 - 0.75);
      }
    }
  }
  private lights(own: TeatroRun, focus: Vector3, sim: Simulation, dt: number): void {
    const boss = sim.region!.boss;
    let main: Beam | null = null;
    for (const o of this.beams) {
      const s = own.cues.find((q) => q.def.beam && Math.abs(q.def.beam.x - o.x) < 0.1 && Math.abs(q.def.beam.z - o.z) < 0.1);
      o.k = damp(o.k, s && own.awake(s) ? 1 : 0, s && own.awake(s) ? 14 : 4, dt);
      if (s) o.r = s.def.beam!.r;
      const on = o.k > 0.02 && Math.abs(o.z - focus.z) < 40;
      o.mesh.visible = on;
      if (!on) continue;
      o.mesh.position.set(o.x, o.y + 12, o.z);
      o.mesh.scale.set(o.r, 12, o.r);
      o.mesh.material.uniforms['uK']!.value = o.k;
      this.put('corro', o.x, o.y + 0.02, o.z, 0, 0, 0, [o.r, 1, o.r], clamp(o.k - 1, -0.9, 0));
      if (!main || o.k > main.k) main = o;
    }
    // El cañón: al corro encendido o, en el escenario, siguiendo al Director.
    const e = boss.enemy;
    const follow = !main && e && focus.z < -196 && boss.stage !== 'dormido';
    const to = this.v;
    if (main) to.set(main.x, main.y, main.z);
    else if (follow) to.set(e.pos.x, e.pos.y, e.pos.z);
    else to.copy(focus);
    const goal = main ? 260 * main.k : follow ? lerp(120, 205, this.quiet) : 0;
    this.key.intensity = damp(this.key.intensity, goal, 8, dt);
    const speed = main ? 30 : 6;
    this.key.target.position.set(damp(this.key.target.position.x, to.x, speed, dt), to.y, damp(this.key.target.position.z, to.z, speed, dt));
    this.key.position.set(this.key.target.position.x * 0.6, to.y + 13, this.key.target.position.z + (main ? 0 : -5));
    this.key.angle = main ? 0.36 : 0.26;
    this.key.color.setHex(this.quiet > 0.4 ? 0xe8f0ff : 0xffe2b0);
    this.key.target.updateMatrixWorld();
  }
  /** El público no se mueve. Al final, los abrigos caen vacíos. */
  private people(focus: Vector3, gone: number): void {
    for (const [i, o] of this.crowd.entries()) {
      if (Math.abs(o.z - focus.z) > 46 || o.z - focus.z > 14) continue;
      if (o.seat) this.put('butaca', o.x, o.y, o.z, 0, o.yaw);
      const down = o.seat || o.z < -230 ? clamp(gone * 1.6 - (i % 7) * 0.08, 0, 1) : 0;
      this.put(o.k, o.x, o.y - (o.seat ? 0.36 : 0) - down * 0.34, o.z + down * 0.1, down * 0.5, o.yaw, Math.sin(i) * 0.03 + down * 0.24 * Math.sin(i * 3), [o.s, o.s * (1 - down * 0.45), o.s]);
    }
  }
  private sets(focus: Vector3, now: number, sim: Simulation, dt: number): void {
    const own = sim.region!.own as TeatroRun;
    if (focus.z < -84 && focus.z > -176) {
      // Las olas laterales corren cruzadas; bajo los pies, el mar entero sube y baja.
      for (let i = 0; i < 12; i++) {
        const z = -112.5 - i * 3.3;
        const s = i % 2 ? 1 : -1;
        this.put('olon', Math.sin(now * 0.7 + i) * 1.1 * s, 7.6 + Math.sin(now * 1.1 + i * 1.7) * 0.32, z, 0, 0, 0, [1.35, 1.2, 1]);
      }
      for (let i = 0; i < 5; i++) {
        const t = now * 0.5 + i * 1.9;
        this.put('pez', (i % 2 ? 1 : -1) * (6 + i * 0.8), 8.4 + Math.abs(Math.sin(t)) * 3.2, -114 - i * 7, 0, i % 2 ? Math.PI : 0, Math.cos(t) * 0.7, 1.1);
      }
      for (let i = 0; i < 16; i++) this.put('estrella', Math.sin(i * 7.7) * 13, 19 + Math.sin(i * 3.1) * 2.4 + Math.sin(now * 0.6 + i) * 0.1, -108 - i * 4.4, 0, Math.sin(now * 0.4 + i) * 0.6);
    }
    for (const s of own.cues) {
      const w = s.def.weight;
      if (!w || Math.abs(w.z - focus.z) > 44) continue;
      let t = this.sacks.get(s.def.id);
      let up = 8.5;
      if (t !== undefined) {
        this.sacks.set(s.def.id, (t += dt));
        up = t < 0.62 ? 8.5 * (1 - (t / 0.62) ** 2) : t < 1.6 ? 0 : 8.5 * clamp((t - 1.6) / 4, 0, 1);
        if (t > 5.6) this.sacks.delete(s.def.id);
      }
      this.put('saco', w.x, w.y + 0.75 + up, w.z, 0, Math.sin(now + w.x) * 0.2, Math.sin(now * 0.8 + w.z) * 0.02, 1.5);
      this.put('cruz', w.x, w.y + 0.02, w.z, 0, 0, 0, 1, s.back > sim.tick ? -0.7 : 0);
    }
    const { boss } = sim.region!;
    if (boss.stage === 'remate' && boss.enemy && Math.random() < dt * 5) {
      // Las notas van despacio de uno a otro.
      const [p, e] = [sim.player.pos, boss.enemy.pos];
      const d = Math.hypot(e.x - p.x, e.z - p.z) || 1;
      this.puff('nota', { x: p.x, y: p.y + 1.6, z: p.z }, d / 2.6, { g: 0, life: 2.4, s: 0.9, spread: 0.3, dir: { x: (e.x - p.x) / d, y: 0.16, z: (e.z - p.z) / d } });
    }
    if (own.hushed || own.freed > 0) {
      const e = sim.region!.boss.enemy;
      // Lo que se ha llevado gira a su alrededor; con la nota larga, se le va soltando.
      if (e) for (let i = 0; i < 7; i++) {
        const a = now * (0.8 + own.freed * 3) + (i / 7) * Math.PI * 2;
        const r = 1.5 + own.freed * 1.2;
        this.put('nota', e.pos.x + Math.sin(a) * r, e.pos.y + 1.9 + Math.sin(now * 2 + i * 2) * 0.35, e.pos.z + Math.cos(a) * r, 0, a, 0, 1, i / 7 < own.freed ? 0.8 : -0.45);
      }
    }
  }
}
