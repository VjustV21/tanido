import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, PlaneGeometry, PointLight, ShaderMaterial, Vector3, type Scene } from 'three';
import { Rng } from '../../core/rng';
import type { LevelDef } from '../../sim/level/types';
import { Geo } from '../geo';
import { BELL_DIR, fogUniforms, stylized } from '../materials';
import { PAL } from '../palette';
import { skyDome } from '../scenery';

/** Suelo para la física: una losa redonda, sin nadie. */
export const BELL_FLOOR: LevelDef = {
  name: 'Campana rota',
  solids: [{ kind: 'cyl', c: [0, -0.5, 0], r: 30, hh: 0.5, surface: 'losa' }],
  spawn: { x: 0, y: 0.02, z: 0, yaw: 0 },
  roamRadius: 20,
  voidY: -9,
  residents: [],
};

/** Perfil interior, del labio a la corona: [altura, radio]. */
const PROFILE = [[0, 13.6], [1.1, 13], [2.6, 12.2], [4.4, 11.5], [6.2, 11], [8.2, 10.6], [10.2, 10.2], [12.4, 9.6], [14.6, 8.4], [16.6, 6.4], [18, 3.6], [18.6, 0.4]] as const;
/** La cámara siempre mira desde delante: ahí la campana está abierta. */
const OPEN = 0.95;
const SPLIT = Math.PI + 0.36;
const THICK = 0.75;

/** Borde de la grieta a cada altura: quebrado, ancho abajo y cerrado arriba. */
const crackAt = (y: number, side: 1 | -1): number => {
  const k = Math.max(0, 1 - y / 15.5);
  const jag = Math.sin(y * 2.3 + side * 1.7) * 0.05 + Math.sin(y * 5.1 + side) * 0.03;
  return SPLIT + Math.sin(y * 0.55) * 0.09 + side * (0.02 + 0.2 * k ** 0.8) + jag * (0.3 + k);
};
const spot = (a: number, r: number, y: number): [number, number, number] => [Math.sin(a) * r, y, Math.cos(a) * r];

function quad(g: Geo, a: number[], b: number[], c: number[], d: number[], col: Color, glow = 0, vary = 0.2): void {
  const q = new BufferGeometry();
  q.setAttribute('position', new BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]), 3));
  q.setAttribute('normal', new BufferAttribute(new Float32Array(18), 3));
  g.add(q, col, { vary, glow });
}

/** Interior de una campana partida: donde se eligen personaje y armas. */
export class BellRoom {
  /** Todo menos la losa del centro: lo que tapa el fondo del selector. */
  private readonly around = new Group();
  private readonly key: DirectionalLight;
  private readonly fill: HemisphereLight;
  /** Color del contorno de las figuras. */
  readonly rim = new Color(1.25, 0.42, 0.3);
  private readonly mist: ShaderMaterial;
  private readonly ember: PointLight;

  constructor(scene: Scene) {
    const { around } = this;
    scene.add(around);
    around.add(new Mesh(this.shell(), stylized({ instanced: false, rim: 0.1, roughness: 0.42, metalness: 0.5 })));
    const slab = stylized({ instanced: false, rim: 0.08, roughness: 0.82, metalness: 0.06 });
    const rng = new Rng(4);
    const [plinth, floor] = [new Mesh(this.plinth(rng), slab), new Mesh(this.floor(rng), slab)];
    plinth.receiveShadow = floor.receiveShadow = true;
    around.add(floor, skyDome());
    scene.add(plinth);
    // Primero el decorado, luego el fondo del selector y encima la losa y las figuras.
    around.traverse((o) => (o.renderOrder = -3));
    plinth.renderOrder = -1;

    this.mist = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
      uniforms: { uT: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uT; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec2 p = vUv * vec2(7.0, 2.2);
  float f = n(p + vec2(uT * 0.05, 0.0)) * 0.6 + n(p * 2.3 - vec2(uT * 0.08, 0.0)) * 0.4;
  float a = smoothstep(0.25, 0.85, f) * smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * pow(1.0 - vUv.y, 1.5) * smoothstep(0.0, 0.12, vUv.y);
  gl_FragColor = vec4(mix(vec3(0.17, 0.18, 0.46), vec3(0.34, 0.17, 0.36), smoothstep(0.55, 0.2, vUv.x) * 0.5) * a * 0.5, 1.0);
}`,
    });
    for (const [z, w, y] of [[-8.5, 26, 2.4], [-5, 20, 1.5], [-2.6, 15, 0.8]] as const) {
      const m = new Mesh(new PlaneGeometry(w, y * 2), this.mist);
      m.position.set(0, y - 0.1, z);
      m.renderOrder = 3;
      around.add(m);
    }
    around.add(this.shaft());

    // Mismo juego de luces que la partida: así comparten programas y abrir la pantalla no da un tirón.
    this.fill = new HemisphereLight(0xaeb4ff, 0x43305a, 1.5);
    const key = (this.key = new DirectionalLight(0xfff0e2, 2.9));
    key.position.set(-4.5, 5.5, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -9, right: 9, bottom: -9, top: 9, near: 1, far: 40 });
    key.shadow.bias = -0.0025;
    key.shadow.normalBias = 0.05;
    // El contraluz entra por la grieta.
    const back = new DirectionalLight(0xff7a62, 1.5);
    back.position.copy(new Vector3(...spot(SPLIT - 0.12, 10, 2.6)));
    this.ember = new PointLight(0xffa860, 34, 20, 1.6);
    this.ember.position.set(4.6, 2.2, -2.2);
    scene.add(this.fill, key, key.target, back, this.ember);

    // Atmósfera y contorno son comunes a todos los materiales: se prestan mientras dibuja.
    const u = fogUniforms;
    const bell = new Vector3(...spot(SPLIT, 1, 0.12)).normalize();
    const haze = u.uFogGlow.value.clone().multiplyScalar(0.3);
    const was = { bell: new Vector3(), glow: new Color(), rim: new Color(), density: 0, near: 1 };
    scene.onBeforeRender = () => {
      was.density = u.uDensity.value;
      was.near = u.uNear.value;
      was.bell.copy(BELL_DIR);
      was.glow.copy(u.uFogGlow.value);
      was.rim.copy(u.uRim.value);
      u.uDensity.value = 0.03;
      u.uNear.value = 0.2;
      BELL_DIR.copy(bell);
      u.uFogGlow.value.copy(haze);
      u.uRim.value.copy(this.rim);
    };
    scene.onAfterRender = () => {
      u.uDensity.value = was.density;
      u.uNear.value = was.near;
      BELL_DIR.copy(was.bell);
      u.uFogGlow.value.copy(was.glow);
      u.uRim.value.copy(was.rim);
    };
  }

  private shell(): BufferGeometry {
    const g = new Geo();
    const rng = new Rng(9);
    const N = 17;
    const walls: [number, number, 1 | -1][] = [[0, 0, -1], [0, 0, 1]];
    for (const [, , side] of walls) {
      const edge = (y: number): [number, number] => (side < 0 ? [OPEN, crackAt(y, -1)] : [crackAt(y, 1), Math.PI * 2 - OPEN]);
      for (let r = 0; r < PROFILE.length - 1; r++) {
        const [y0, r0] = PROFILE[r]!;
        const [y1, r1] = PROFILE[r + 1]!;
        const [a0, b0] = edge(y0);
        const [a1, b1] = edge(y1);
        const tone = PAL.bronzeDark.clone().lerp(PAL.indigoMid, 0.25 + 0.5 * (y0 / 18)).lerp(PAL.patina, rng.range(0, 0.1));
        for (let i = 0; i < N; i++) {
          const u = i / N;
          const v = (i + 1) / N;
          quad(g, spot(a0 + (b0 - a0) * u, r0, y0), spot(a0 + (b0 - a0) * v, r0, y0), spot(a1 + (b1 - a1) * v, r1, y1), spot(a1 + (b1 - a1) * u, r1, y1), tone);
        }
        // Canto de la rotura: el grueso del bronce, encendido.
        if (y1 < 17) {
          const c0 = crackAt(y0, side);
          const c1 = crackAt(y1, side);
          quad(g, spot(c0, r0 - 0.02, y0), spot(c0, r0 + THICK, y0), spot(c1, r1 + THICK, y1), spot(c1, r1 - 0.02, y1), PAL.coralDeep, 1.1);
          quad(g, spot(c0, r0 - 0.05, y0), spot(c0 + side * 0.012, r0 - 0.06, y0), spot(c1 + side * 0.012, r1 - 0.06, y1), spot(c1, r1 - 0.05, y1), PAL.coral, 2.2);
        }
      }
      // Cordones de bronce en relieve, cortados por la grieta.
      for (const [y, r, h, col] of [[1.6, 12.75, 0.34, PAL.bronze], [2.15, 12.5, 0.12, PAL.bronze], [6.9, 10.85, 0.16, PAL.bronze], [7.5, 10.7, 0.4, PAL.bronzeDark], [8.1, 10.55, 0.16, PAL.bronze], [13, 9.25, 0.26, PAL.bronze]] as const) {
        const [a, b] = edge(y);
        for (let i = 0; i < 26; i++) {
          const u = a + ((b - a) * i) / 26;
          const v = a + ((b - a) * (i + 1)) / 26;
          quad(g, spot(u, r - 0.16, y - h / 2), spot(v, r - 0.16, y - h / 2), spot(v, r - 0.16, y + h / 2), spot(u, r - 0.16, y + h / 2), col, 0, 0.3);
          quad(g, spot(u, r - 0.16, y + h / 2), spot(v, r - 0.16, y + h / 2), spot(v, r + 0.2, y + h / 2 + 0.08), spot(u, r + 0.2, y + h / 2 + 0.08), PAL.bronzeDark, 0, 0.3);
        }
      }
    }
    // Trozos que se quedaron a medio caer, junto a la rotura.
    for (let i = 0; i < 6; i++) {
      const s = rng.range(0.18, 0.5);
      g.box(s * 1.5, s, 0.3, rng.pick([PAL.bronzeDark, PAL.bronze]), {
        at: spot(SPLIT + rng.range(-0.16, 0.16), rng.range(9.5, 12.5), rng.range(2.5, 9)), rot: [rng.range(0, 3), rng.range(0, 6), rng.range(0, 3)], vary: 0.3,
      });
    }
    return g.build();
  }

  /** Anillos de losas del `from` al `to`. */
  private rings(g: Geo, rng: Rng, from: number, to: number): void {
    const rings = [0, 1.55, 3.4, 5.6, 8, 10.6, 13.6, 17];
    for (let k = from; k < to; k++) {
      const n = k === 0 ? 24 : 10 + k * 4;
      const [r0, r1] = [rings[k]! + (k ? 0.04 : 0), rings[k + 1]! - 0.04];
      for (let i = 0; i < n; i++) {
        const gap = k ? 0.03 / r0 : 0;
        const a = (i / n) * Math.PI * 2 + gap + k * 0.2;
        const b = ((i + 1) / n) * Math.PI * 2 - gap + k * 0.2;
        const y = k ? -rng.range(0, 0.02) : 0;
        const tone = k ? PAL.stoneDark.clone().lerp(PAL.indigo, rng.range(0.2, 0.8)) : PAL.stoneDark.clone().lerp(PAL.bronzeDark, 0.35);
        quad(g, spot(a, r0, y), spot(b, r0, y), spot(b, r1, y), spot(a, r1, y), tone, 0, 0.02);
      }
    }
  }
  private hoops(g: Geo, list: readonly (readonly [number, number, Color])[]): void {
    for (const [r, w, col] of list) {
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const b = ((i + 1) / 48) * Math.PI * 2;
        quad(g, spot(a, r - w, 0.008), spot(b, r - w, 0.008), spot(b, r + w, 0.008), spot(a, r + w, 0.008), col, 0, 0.15);
      }
    }
  }

  /** Losa del centro, con la esfera de las horas: marca dónde se planta. */
  private plinth(rng: Rng): BufferGeometry {
    const g = new Geo();
    this.rings(g, rng, 0, 2);
    // El canto, de bronce: en el selector la losa se ve suelta.
    g.add(new CylinderGeometry(3.4, 3.3, 0.16, 48, 1, true), PAL.bronzeDark, { at: [0, -0.1, 0] });
    this.hoops(g, [[1.55, 0.05, PAL.bronze], [1.72, 0.018, PAL.bronze], [3.33, 0.05, PAL.bronze]]);
    for (let h = 0; h < 12; h++) {
      const a = (h / 12) * Math.PI * 2;
      const big = h % 3 === 0;
      g.box(big ? 0.13 : 0.06, 0.012, big ? 0.62 : 0.34, PAL.bronze, { at: spot(a, big ? 2.25 : 2.1, 0.006), rot: [0, a, 0], vary: 0.2 });
    }
    return g.build();
  }

  private floor(rng: Rng): BufferGeometry {
    const g = new Geo();
    this.rings(g, rng, 2, 7);
    g.add(new CylinderGeometry(17, 17, 0.1, 40), PAL.abyss, { at: [0, -0.2, 0] });
    this.hoops(g, [[5.6, 0.05, PAL.bronzeDark]]);
    // La grieta sigue por el suelo hacia la abertura.
    let [x, , z] = spot(SPLIT, 2.9, 0);
    for (let r = 3.4; r < 14; r += 0.9) {
      const [nx, , nz] = spot(SPLIT + rng.range(-0.07, 0.07), r, 0);
      g.box(0.04 + r * 0.012, 0.014, Math.hypot(nx - x, nz - z) + 0.05, PAL.coral, { at: [(x + nx) / 2, 0.008, (z + nz) / 2], rot: [0, Math.atan2(nx - x, nz - z), 0], glow: 1.4 });
      x = nx;
      z = nz;
    }
    return g.build();
  }

  /** Haz que entra por la grieta y cae detrás de ella. */
  private shaft(): Mesh {
    const g = new BufferGeometry();
    const [ax, , az] = spot(SPLIT, 11.6, 0);
    const side = new Vector3(Math.cos(SPLIT), 0, -Math.sin(SPLIT));
    const pos: number[] = [];
    const uv: number[] = [];
    for (const k of [-1, 0, 1]) {
      const c = [ax + side.x * k * 1.3, 0, az + side.z * k * 1.3];
      const end = [k * 1.6 - 0.4, 0, -1.6];
      const p = [[c[0]!, 9, c[2]!, 0, 1], [c[0]!, 1.2, c[2]!, 0, 0], [end[0]!, 0.02, end[2]!, 1, 0], [end[0]! + side.x * 0.8, 3, end[2]! - 2, 1, 1]] as const;
      for (const i of [0, 1, 2, 0, 2, 3]) {
        pos.push(p[i]![0], p[i]![1], p[i]![2]);
        uv.push(p[i]![3], p[i]![4]);
      }
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    const m = new Mesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; void main(){ float a = sin(vUv.y * 3.1416) * pow(1.0 - vUv.x, 1.4); gl_FragColor = vec4(vec3(1.0, 0.4, 0.3) * a * 0.045, 1.0); }',
    }));
    m.renderOrder = 3;
    return m;
  }

  /** De cerca, la sombra se dibuja más fina: si no, la ropa sale rayada. */
  sharpen(on: boolean): void {
    const { shadow } = this.key;
    const r = on ? 2.3 : 9;
    Object.assign(shadow.camera, { left: -r, right: r, bottom: -r, top: r });
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = on ? 0.02 : 0.05;
  }

  /** `light`: 1 = luz del selector; menos, penumbra. `bare`: el fondo lo tapa todo menos la losa. */
  update(clock: number, light: number, bare: boolean): void {
    this.around.visible = !bare;
    this.mist.uniforms['uT']!.value = clock;
    this.fill.intensity = 1.5 * light;
    this.key.intensity = 2.9 * light;
    this.ember.intensity = (34 + Math.sin(clock * 1.1) * 4) * light;
  }
}
