import { BackSide, Color, Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, Vector3, type Object3D } from 'three';
import { clamp, damp } from '../../../core/math';
import type { SimEvent } from '../../../sim/events';
import type { Player } from '../../../sim/player/player';
import { Batches, type Flash } from '../../batch';
import type { Effects } from '../../fx/effects';
import { FRAG, Pool } from '../../fx/particles';
import { Strips } from '../../fx/strips';
import { cached, Geo } from '../../geo';
import { stylized } from '../../materials';
import { PAL } from '../../palette';

const JADE = new Color(0.18, 0.95, 0.62);
const GOLD = new Color(1.05, 0.56, 0.1);
const EMBER = new Color(1.5, 0.55, 0.12);
const DUST = PAL.stoneLight.clone().lerp(PAL.mist, 0.3);
/** Vidrio de campana, bronce a punto de fundirse y la costra que aún lo sujeta. */
const PANE = new Color(0.16, 0.62, 0.46);
const MOLTEN = new Color(0.95, 0.42, 0.12);
const CRUST = PAL.bronzeDark;

/** El aviso: borde fijo donde llega el golpe y un pentagrama que se llena. `vC.a`, cuánto falta, de 0 a 1. */
const MARK = `varying vec4 vC; varying vec2 vUv; void main(){
  vec2 p = (vUv - 0.5) * 2.0; float r = length(p); if (r > 1.0) discard;
  float edge = smoothstep(0.9, 0.96, r) * smoothstep(1.0, 0.98, r);
  float fill = smoothstep(vC.a, vC.a - 0.05, r);
  float front = smoothstep(0.07, 0.0, abs(r - vC.a));
  float lines = smoothstep(0.8, 1.0, abs(cos(r * 15.7)));
  float beats = smoothstep(0.86, 0.95, cos(atan(p.y, p.x) * 8.0)) * smoothstep(0.76, 0.8, r) * smoothstep(0.9, 0.86, r);
  gl_FragColor = vec4(vC.rgb * (edge * 1.1 + front * 0.7 + beats * 0.6 + fill * (0.1 + lines * 0.22)), 1.0); }`;
/** El sello que queda: anillo, pentagrama torcido y una nota en medio. `vC.a`, lo que le queda. */
const SIGIL = `varying vec4 vC; varying vec2 vUv; void main(){
  vec2 p = (vUv - 0.5) * 2.0; float r = length(p); if (r > 1.0) discard;
  float a = atan(p.y, p.x);
  float ring = smoothstep(0.06, 0.0, abs(r - 0.72)) + 0.6 * smoothstep(0.03, 0.0, abs(r - 0.6));
  float notch = 0.45 + 0.55 * step(-0.2, sin(a * 9.0 + r * 5.0));
  vec2 h = p - vec2(-0.1, -0.24); h = mat2(0.92, -0.38, 0.38, 0.92) * h;
  float head = smoothstep(1.0, 0.85, length(h * vec2(5.2, 7.4)));
  float stem = smoothstep(0.035, 0.02, abs(p.x - 0.06)) * step(-0.24, p.y) * step(p.y, 0.42);
  float u = clamp((p.x - 0.06) / 0.22, 0.0, 1.0);
  float flag = smoothstep(0.07, 0.03, abs(p.y - 0.36 + u * u * 0.34)) * step(0.06, p.x) * step(p.x, 0.28);
  gl_FragColor = vec4(vC.rgb * (ring * notch + max(head, max(stem, flag))) * smoothstep(0.0, 0.5, vC.a), 1.0); }`;

interface Falling {
  pos: Vector3;
  from: Vector3;
  radius: number;
  t: number;
  dur: number;
  big: boolean;
}
interface Scar {
  pos: Vector3;
  size: number;
  life: number;
  max: number;
  turn: number;
  gold: boolean;
}

/** Lluvia de Notas dibujada: el cielo que se abre, los meteoritos, sus avisos y los sellos que dejan en el suelo. */
export class Downpour {
  /** Cuánto se ha abierto el cielo, de 0 a 1. */
  k = 0;
  private readonly sky: Mesh;
  private readonly uniforms = { uK: { value: 0 }, uT: { value: 0 } };
  private readonly rocks: Batches<'rock'>;
  private readonly marks: Pool;
  private readonly sigils: Pool;
  private readonly rings: Pool;
  private readonly tails: Strips;
  private readonly falling: Falling[] = [];
  private readonly spare: Falling[] = [];
  private readonly scars: Scar[] = [];
  private readonly worn: Scar[] = [];
  private clock = 0;
  private warm = false;
  private readonly flash: Flash = { r: 0, g: 0, b: 0, boost: 0 };
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly s = new Vector3();
  private readonly at = new Vector3();
  private readonly dir = new Vector3();
  private readonly side = new Vector3();
  private readonly other = new Vector3();
  private readonly v = new Vector3();
  private readonly flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

  constructor(scene: Object3D, private readonly fx: Effects) {
    const sky = new ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: BackSide,
      vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      // Una grieta que se abre del cenit al horizonte: borde de oro, remolino de jade y cinco líneas de pentagrama.
      fragmentShader: `varying vec3 vD; uniform float uK; uniform float uT; void main(){
  vec3 d = normalize(vD); float r = acos(clamp(d.y, -1.0, 1.0)) / 1.5708; float a = atan(d.z, d.x);
  float rag = sin(a * 5.0 + uT * 0.5) * 0.035 + sin(a * 11.0 - uT * 0.9) * 0.022 + sin(a * 23.0 + 1.7) * 0.012;
  float lip = uK * 0.93 + rag * uK;
  float in_ = smoothstep(lip, lip - 0.05, r);
  float rim = smoothstep(0.06, 0.0, abs(r - lip)) + 0.35 * smoothstep(0.2, 0.0, abs(r - lip));
  float w = a + r * 4.5 - uT * 0.35;
  float swirl = 0.5 + 0.5 * sin(w * 3.0 + sin(r * 9.0 - uT) * 1.2);
  float staff = smoothstep(0.93, 1.0, abs(cos(w * 5.0))) * smoothstep(0.1, 0.4, r);
  float low = smoothstep(1.0, 0.86, r);
  vec3 c = vec3(0.012, 0.1, 0.075) + vec3(0.02, 0.34, 0.22) * swirl * swirl + vec3(0.75, 0.4, 0.07) * staff * (0.35 + 0.65 * swirl);
  rim *= min(1.0, uK * 4.0);
  float cover = max(in_ * 0.86, min(1.0, rim)) * low;
  gl_FragColor = vec4(mix(c, vec3(1.15, 0.62, 0.12), min(1.0, rim)), cover); }`,
    });
    this.sky = new Mesh(new SphereGeometry(170, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2), sky);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -5;
    scene.add(this.sky);
    this.rocks = new Batches(scene, cached('meteorito', () => ({ rock: rock().build() })), stylized({ instanced: true, rim: 0.4, roughness: 0.35, metalness: 0.3 }), 8, false);
    this.marks = new Pool(scene, new PlaneGeometry(2, 2), MARK, 10, true);
    this.sigils = new Pool(scene, new PlaneGeometry(2, 2), SIGIL, 24, true);
    this.rings = new Pool(scene, new PlaneGeometry(2, 2), FRAG.ring, 40, true);
    this.tails = new Strips(scene, 700);
  }

  /** `facing`: hacia dónde mira la cámara. La nota del suelo se lee del derecho. */
  onEvent(e: SimEvent, facing: number): void {
    if (e.type === 'meteor') {
      const f = this.spare.pop() ?? { pos: new Vector3(), from: new Vector3(), radius: 0, t: 0, dur: 0, big: false };
      f.pos.set(e.pos.x, e.pos.y, e.pos.z);
      f.from.set(e.from.x, e.from.y, e.from.z);
      Object.assign(f, { radius: e.radius, t: 0, dur: e.ticks / 60, big: e.big });
      this.falling.push(f);
    } else if (e.type === 'meteorHit') this.land(e, facing);
  }

  private land(e: Extract<SimEvent, { type: 'meteorHit' }>, facing: number): void {
    const { at, fx } = this;
    at.set(e.pos.x, e.pos.y, e.pos.z);
    const i = this.falling.findIndex((f) => f.big === e.big && f.pos.distanceToSquared(at) < 1e-4);
    if (i >= 0) this.spare.push(...this.falling.splice(i, 1));
    const gold = e.big || e.n % 3 === 0;
    const scar = (this.scars.length < 20 ? this.worn.pop() : this.scars.shift()) ?? { pos: new Vector3(), size: 0, life: 0, max: 1, turn: 0, gold: false };
    scar.pos.copy(at);
    scar.max = scar.life = e.big ? 2.2 : 1.5;
    Object.assign(scar, { size: e.radius * 0.8, turn: facing + Math.PI, gold });
    this.scars.push(scar);
    fx.rubble.smash(e.pos, e.big ? 3.4 : 1.1, e.n * 2.4, e.big, e.big ? 1 : 0.5);
    at.y += 0.12;
    const { particles } = fx;
    for (const [k, max, alpha] of e.big ? ([[2, 0.6, 0.45], [1.1, 0.34, 0.5]] as const) : ([[1.15, 0.36, 0.55], [0.7, 0.24, 0.6]] as const)) {
      particles.add('ring', at, { color: k > 1.3 || gold ? GOLD : JADE, size: e.radius * k, max, alpha });
    }
    particles.puffs(at, e.big ? 16 : 5, e.radius * 0.4, e.radius * 1.3, DUST, e.big ? 1.1 : 0.55, 0.32);
    at.y += 0.4;
    particles.sparks(at, 0, e.big ? 40 : 9, e.big ? 17 : 10, 6.28, EMBER, 0.05, 0.6);
    // Ilumina de verdad lo que tiene alrededor.
    fx.flare(at, gold ? GOLD : JADE, e.big ? 44 : 30, e.big ? 0.45 : 0.2);
  }

  update(p: Player, root: Vector3, dt: number, playing: boolean): void {
    const { rain } = p.sim;
    this.clock += dt;
    // Mira a la simulación y no a los avisos: en los menús alguno se pierde.
    const open = playing || rain.out;
    if (!rain.out) this.spare.push(...this.falling.splice(0));
    this.k = open ? Math.min(1, damp(this.k, 1.04, 2.6, dt)) : Math.max(0, damp(this.k, -0.08, 3.2, dt));
    this.uniforms.uK.value = this.k;
    this.uniforms.uT.value = this.clock;
    // El primer cuadro se dibuja sin que se note: compila lo suyo al entrar, no en plena frase.
    const first = !this.warm;
    this.warm = true;
    this.sky.visible = this.k > 0 || first;
    this.sky.position.copy(root);
    if (first) {
      this.m.makeScale(0, 0, 0);
      this.rocks.push('rock', this.m);
      for (const pool of [this.marks, this.sigils, this.rings]) pool.push(this.m, JADE, 0);
    }
    for (const f of this.falling) this.fall(f, dt);
    for (let i = this.scars.length - 1; i >= 0; i--) {
      const o = this.scars[i]!;
      if ((o.life -= dt) <= 0) {
        this.worn.push(...this.scars.splice(i, 1));
        continue;
      }
      const k = o.life / o.max;
      this.q.setFromAxisAngle(UP, o.turn + (1 - k) * 0.2).multiply(this.flat);
      this.sigils.push(this.m.compose(this.at.copy(o.pos).setY(o.pos.y + 0.06), this.q, this.s.setScalar(o.size * (1.15 - 0.15 * k))), o.gold ? GOLD : JADE, k);
    }
    this.rocks.flush();
    this.marks.flush();
    this.sigils.flush();
    this.rings.flush();
    this.tails.flush();
  }

  private fall(f: Falling, dt: number): void {
    const { at, dir, side, other, v, q, m, s } = this;
    f.t = Math.min(f.dur, f.t + dt);
    const k = f.t / f.dur;
    const size = f.big ? 2.9 : 0.85;
    const tone = f.big ? GOLD : JADE;
    this.marks.push(m.compose(at.copy(f.pos).setY(f.pos.y + 0.07), this.flat, s.setScalar(f.radius)), tone, k);
    // Nace pequeño en la grieta y acelera.
    at.lerpVectors(f.from, f.pos, k ** 1.5);
    at.y += size * 0.5;
    dir.subVectors(f.pos, f.from);
    const long = dir.length() * k ** 1.5;
    dir.normalize();
    const grown = size * clamp(k * 6, 0.1, 1);
    this.q.setFromAxisAngle(v.set(0.5, 0.7, 0.3).normalize(), this.clock * 6 + f.pos.x);
    this.flash.boost = 0.4 + k * 0.7;
    this.rocks.push('rock', m.compose(at, q, s.setScalar(grown)), this.flash);
    side.set(1, 0, 0).addScaledVector(dir, -dir.x).normalize();
    other.crossVectors(dir, side);
    // Estela trenzada, y ondas que se ensanchan detrás: es un sonido que cae.
    const reach = Math.min(long, f.big ? 13 : 6.5);
    for (let r = 0; r < 3; r++) {
      this.tails.begin();
      for (let i = 0; i <= 9; i++) {
        const n = i / 9;
        const a = n * 5 - this.clock * 14 + (r / 3) * Math.PI * 2;
        const w = grown * (0.35 + n * 0.25);
        v.copy(at).addScaledVector(dir, -n * reach).addScaledVector(side, Math.sin(a) * w).addScaledVector(other, Math.cos(a) * w);
        this.tails.to(v, dir, grown * 0.34 * (1 - n * 0.85), r ? (r === 1 ? GOLD : EMBER) : JADE, (1 - n) ** 1.4 * 0.75);
      }
    }
    q.setFromUnitVectors(FRONT, dir);
    for (let i = 0; i < 3; i++) {
      const n = (this.clock * 3.2 + i / 3) % 1;
      if (n * reach > long) continue;
      this.rings.push(m.compose(v.copy(at).addScaledVector(dir, -n * reach * 0.7), q, s.setScalar(grown * (1.1 + n * 1.9))), i % 2 ? GOLD : JADE, (1 - n) * 0.6);
    }
  }
}
const UP = new Vector3(0, 1, 0);
const FRONT = new Vector3(0, 0, 1);

/** Un trozo de campana: bronce al rojo bajo una costra rota, y astillas de vidrio clavadas. */
function rock(): Geo {
  const g = new Geo({ bevel: 0, seed: 5 });
  g.ico(0.36, 1, MOLTEN, { glow: 1.1, vary: 0.35 });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const y = 1 - (2 * (i + 0.5)) / 9;
    const r = Math.sqrt(1 - y * y);
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const rot = [Math.acos(y), Math.atan2(x, z), 0] as const;
    if (i % 3) g.box(0.3, 0.12, 0.26, CRUST, { at: [x * 0.36, y * 0.36, z * 0.36], rot: [rot[0], rot[1], i], vary: 0.25 });
    else g.cone(0.11, 0.62, 5, PANE, { at: [x * 0.48, y * 0.48, z * 0.48], rot: [rot[0], 0, -rot[1]], glow: 0.55, vary: 0.4 });
  }
  return g;
}
