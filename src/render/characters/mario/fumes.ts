import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3, type Object3D } from 'three';
import { clamp } from '../../../core/math';
import { RAYS, RUNGS } from '../../../sim/burp';
import { ERUCTO } from '../../../sim/combat/eructo';
import type { Enemy } from '../../../sim/enemies/enemy';

/** Verde mostaza: ni el jade de Yugen ni el coral de los avisos. */
export const FUME = new Color(0.4, 0.37, 0.035);
const DEEP = new Color(0.2, 0.2, 0.02);
const FROTH = new Color(0.78, 0.76, 0.16);
const RIM = new Color(0.8, 0.74, 0.1);
const SPREAD = ERUCTO.spread / 1000;
const FADE = ERUCTO.fade / 1000;
const PUFFS = 120;
const FOAM = 44;
const CAP = 320;
/** Bandas del suelo: el frente, dos ondas que lo siguen y el borde del radio de verdad. */
const BANDS = 4;

interface Billow {
  /** Dirección, parte del camino hasta el borde, altura y tamaño. */
  a: number;
  f: number;
  y: number;
  size: number;
  /** Adelanto propio, para que no respiren a la vez. */
  k: number;
}
interface Cloud {
  at: Vector3;
  reach: readonly number[];
  floor: readonly number[];
  t: number;
  puffs: Billow[];
  foam: Billow[];
}

/** El eructo dibujado: nube a ras de suelo, ondas en el radio de verdad y burbujas en los envenenados. */
export class Fumes {
  private cloud: Cloud | null = null;
  private readonly spot = new Float32Array(CAP * 4);
  private readonly tone = new Float32Array(CAP * 4);
  private readonly blobs: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly bands: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly pos = new Float32Array(BANDS * (RAYS + 1) * 6);
  private readonly glow = new Float32Array(BANDS * (RAYS + 1) * 2);
  private n = 0;

  constructor(scene: Object3D) {
    const quad = new InstancedBufferGeometry();
    quad.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    // Sitio y tamaño; el tamaño negativo es una burbuja.
    quad.setAttribute('spot', new InstancedBufferAttribute(this.spot, 4).setUsage(DynamicDrawUsage));
    quad.setAttribute('tone', new InstancedBufferAttribute(this.tone, 4).setUsage(DynamicDrawUsage));
    this.blobs = new Mesh(
      quad,
      new ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { hero: { value: new Vector3() } },
        // Lo que se cruza entre la cámara y Mario se deshace: nunca lo tapa.
        vertexShader: `attribute vec4 spot; attribute vec4 tone; uniform vec3 hero; varying vec4 vC; varying vec2 vP; varying float vB;
void main(){
  vec4 c = viewMatrix * vec4(spot.xyz, 1.0); vec3 h = (viewMatrix * vec4(hero, 1.0)).xyz;
  float r = abs(spot.w); vB = step(spot.w, 0.0); vP = position.xy;
  float k = clamp(dot(c.xyz, h) / dot(h, h), 0.0, 1.0);
  float clear = smoothstep(r * 0.75 + 0.35, r * 1.2 + 1.3, distance(c.xyz, h * k));
  vC = vec4(tone.rgb, tone.a * mix(clear, 1.0, vB * 0.5) * smoothstep(0.6, 2.4, -c.z));
  c.xy += position.xy * vec2(r, r * mix(0.62, 1.0, vB)); gl_Position = projectionMatrix * c; }`,
        fragmentShader: `varying vec4 vC; varying vec2 vP; varying float vB;
void main(){
  float d = length(vP); float w = atan(vP.y, vP.x);
  float lobes = d + 0.09 * sin(w * 5.0 + vC.a * 40.0) * d;
  float puff = smoothstep(1.0, 0.3, lobes);
  float skin = smoothstep(0.62, 0.9, d) * smoothstep(1.0, 0.93, d) + 0.14 * step(d, 0.93);
  float shine = smoothstep(0.24, 0.1, distance(vP, vec2(-0.36, 0.4)));
  vec3 c = mix(vC.rgb * (0.72 + 0.42 * vP.y), vC.rgb + shine * 0.7, vB);
  gl_FragColor = vec4(c, vC.a * mix(puff, min(1.0, skin + shine), vB)); }`,
      }),
    );
    const flat = new BufferGeometry();
    flat.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    flat.setAttribute('glow', new BufferAttribute(this.glow, 1).setUsage(DynamicDrawUsage));
    const idx: number[] = [];
    for (let b = 0; b < BANDS; b++) for (let i = 0; i < RAYS; i++) {
      const v = (b * (RAYS + 1) + i) * 2;
      idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
    flat.setIndex(idx);
    this.bands = new Mesh(
      flat,
      new ShaderMaterial({
        transparent: true, depthWrite: false, side: DoubleSide, uniforms: { tint: { value: RIM } },
        vertexShader: 'attribute float glow; varying float vG; void main(){ vG = glow; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 tint; varying float vG; void main(){ gl_FragColor = vec4(tint, vG * vG); }',
      }),
    );
    this.blobs.frustumCulled = this.bands.frustumCulled = false;
    this.bands.renderOrder = 3;
    this.blobs.renderOrder = 4;
    this.blobs.visible = this.bands.visible = false;
    scene.add(this.bands, this.blobs);
  }

  open(at: Vector3, reach: readonly number[], floor: readonly number[]): void {
    const some = (n: number, y: readonly [number, number], size: readonly [number, number]): Billow[] =>
      Array.from({ length: n }, (_, i) => ({
        // Ángulo áureo: reparto parejo, sin calvas.
        a: i * 2.39996 + Math.random() * 0.3, f: Math.sqrt((i + 0.5) / n), y: y[0] + Math.random() * (y[1] - y[0]), size: size[0] + Math.random() * (size[1] - size[0]), k: Math.random(),
      }));
    this.cloud = { at: at.clone(), reach, floor, t: 0, puffs: some(PUFFS, [0.45, 0.85], [0.95, 1.5]), foam: some(FOAM, [0.2, 0.6], [0.07, 0.2]) };
  }
  clear(): void {
    this.cloud = null;
  }

  update(hero: Vector3, enemies: readonly Enemy[], drawn: ReadonlyMap<number, Vector3> | undefined, clock: number, dt: number): void {
    this.n = 0;
    (this.blobs.material.uniforms['hero']!.value as Vector3).copy(hero).setY(hero.y + 0.95);
    if (this.cloud && (this.cloud.t += dt) > SPREAD + FADE) this.cloud = null;
    this.bands.visible = this.cloud !== null;
    if (this.cloud) this.billow(this.cloud);
    for (const e of enemies) if (e.alive && e.poison) this.fizz(e, drawn?.get(e.id) ?? e.pos, clock);
    const { geometry: g } = this.blobs;
    g.instanceCount = this.n;
    this.blobs.visible = this.n > 0;
    if (this.n) g.getAttribute('spot').needsUpdate = g.getAttribute('tone').needsUpdate = true;
  }

  private push(x: number, y: number, z: number, size: number, c: Color, a: number): void {
    if (this.n >= CAP || a < 0.004) return;
    this.spot.set([x, y, z, size], this.n * 4);
    this.tone.set([c.r, c.g, c.b, a], this.n++ * 4);
  }

  /** Suelo a esa distancia, en la dirección `i`. */
  private ground(c: Cloud, i: number, d: number): number {
    const u = clamp((d / c.reach[i]!) * RUNGS, 0, RUNGS);
    const k = Math.floor(u);
    const at = (n: number): number => (n <= 0 ? c.at.y : c.floor[i * RUNGS + Math.min(RUNGS, n) - 1]!);
    return at(k) + (at(k + 1) - at(k)) * (u - k);
  }

  private billow(c: Cloud): void {
    const front = ERUCTO.radius * Math.min(1, c.t / SPREAD);
    // Densa mientras crece; después se aclara entera.
    const left = 1 - clamp((c.t - SPREAD) / FADE, 0, 1);
    const dense = left * left * (3 - 2 * left);
    for (const [list, foam] of [[c.puffs, false], [c.foam, true]] as const) {
      for (const p of list) {
        const i = Math.round((p.a / (Math.PI * 2)) * RAYS) % RAYS;
        // El borde de cada bocanada, no su centro, es lo que se para en el radio o en el muro.
        const limit = Math.max(0.2, c.reach[i]! - (foam ? 0.2 : p.size * 0.75));
        const d = p.f * limit;
        const born = clamp((front - d) / 2.2, 0, 1);
        if (born <= 0) continue;
        const roll = c.t * 0.5 + p.k * 6;
        const x = c.at.x + Math.sin(p.a) * d;
        const z = c.at.z + Math.cos(p.a) * d;
        const y = this.ground(c, i, d);
        if (foam) {
          const u = (c.t * (0.7 + p.k * 0.5) + p.k) % 1;
          this.push(x + Math.sin(roll * 3) * 0.08, y + p.y + u * 1.2, z, -p.size * Math.sin(u * Math.PI) * born - 0.001, FROTH, 0.85 * dense);
        } else {
          this.push(x + Math.sin(roll) * 0.2, y + p.y + (1 - left) * 0.35, z + Math.cos(roll) * 0.2, p.size * (0.55 + 0.45 * born) * (1 + (1 - left) * 0.35), p.k < 0.4 ? DEEP : FUME, 0.42 * born * dense);
        }
      }
    }
    for (let b = 0; b < BANDS; b++) {
      const edge = b === BANDS - 1;
      const r = edge ? ERUCTO.radius : ERUCTO.radius * clamp((c.t - b * 0.16) / SPREAD, 0, 1);
      const wide = edge ? 0.3 : 1.2 / (1 + b * 1.2);
      const strength = edge ? clamp((c.t - SPREAD * 0.8) / 0.1, 0, 1) * Math.min(1, left * 1.6) * 0.9 : r > 0 && r < ERUCTO.radius ? 0.8 - b * 0.22 : 0;
      for (let i = 0; i <= RAYS; i++) {
        const j = i % RAYS;
        const a = (j / RAYS) * Math.PI * 2;
        const far = Math.min(r, c.reach[j]!);
        const near = Math.max(0, far - wide);
        const v = (b * (RAYS + 1) + i) * 2;
        this.pos.set([c.at.x + Math.sin(a) * near, this.ground(c, j, near) + 0.05, c.at.z + Math.cos(a) * near, c.at.x + Math.sin(a) * far, this.ground(c, j, far) + 0.05, c.at.z + Math.cos(a) * far], v * 3);
        this.glow[v] = 0;
        this.glow[v + 1] = strength;
      }
    }
    for (const k of ['position', 'glow']) this.bands.geometry.getAttribute(k).needsUpdate = true;
  }

  /** Burbujas que le suben por el cuerpo. Se van apagando con el veneno. */
  private fizz(e: Enemy, at: { x: number; y: number; z: number }, clock: number): void {
    const k = Math.min(1, e.poison!.left / 60);
    for (let i = 0; i < 5; i++) {
      const u = (clock * (0.5 + (i % 3) * 0.12) + i * 0.2 + e.id * 0.37) % 1;
      const a = i * 2.4 + e.id + clock * 0.6;
      const r = e.radius + 0.12;
      this.push(at.x + Math.sin(a) * r, at.y + e.height * (0.25 + u * 0.8), at.z + Math.cos(a) * r, -(0.06 + (i % 3) * 0.035) * (0.4 + 0.6 * Math.sin(u * Math.PI)) * (0.8 + e.radius * 0.5), FROTH, 0.9 * k * Math.min(1, (1 - u) * 5));
    }
  }
}
