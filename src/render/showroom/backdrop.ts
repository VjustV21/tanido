import { Color, Mesh, PlaneGeometry, ShaderMaterial } from 'three';

/** Lo que tarda un color en barrer al anterior, y el fondo en tapar la campana. */
const SWEEP = 0.24;
const REVEAL = 0.28;

const FRAG = `
uniform vec3 uNow; uniform vec3 uWas; uniform float uK; uniform float uShow; uniform float uAspect; uniform float uT; uniform vec2 uPan;
varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
// Un surco en el bronce: sombra a un lado, luz al otro.
float groove(float d, float w){ return smoothstep(w, 0.0, abs(d + w * 0.7)) - 0.8 * smoothstep(w, 0.0, abs(d - w * 0.7)); }
void main(){
  vec2 q = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
  // La diagonal que manda en toda la pantalla.
  float slant = q.x - q.y * 0.27;
  float edge = slant + (n(vec2(q.y * 9.0, 3.0)) - 0.5) * 0.07;
  // El fondo entra cortando de derecha a izquierda.
  float gate = (1.0 - uShow) * (uAspect + 0.5) - uAspect * 0.5 - 0.2;
  if (edge < gate) discard;
  float cut = (1.0 - uK) * (uAspect + 0.5) - uAspect * 0.5 - 0.2;
  vec3 wall = edge > cut ? uNow : uWas;
  float glint = uK < 1.0 ? smoothstep(0.03, 0.0, abs(edge - cut)) : 0.0;
  if (uShow < 1.0) glint += smoothstep(0.03, 0.0, abs(edge - gate));

  vec2 p = q + uPan;
  float s = p.x - p.y * 0.27;
  // Planchas en diagonal, cada una de un baño distinto.
  float light = 1.0;
  light *= s < -0.34 ? 0.66 : s < 0.02 ? 1.0 : s < 0.2 ? 1.2 : s < 0.62 ? 0.92 : 0.7;
  float etch = groove(s + 0.34, 0.006) + groove(s - 0.02, 0.005) + groove(s - 0.2, 0.005) + groove(s - 0.62, 0.006);
  // La boca de una campana enorme, con sus cordones y sus horas. Está partida: falta un trozo.
  vec2 c = p - vec2(0.1, 0.02);
  float r = length(c);
  float a = atan(c.y, c.x) + uT * 0.012;
  float gap = smoothstep(0.0, 0.02, abs(s - 0.11 - (n(vec2(p.y * 14.0, 7.0)) - 0.5) * 0.12) - 0.035);
  float rings = groove(r - 0.44, 0.005) + groove(r - 0.47, 0.003) + groove(r - 0.6, 0.007) + groove(r - 0.63, 0.003);
  float hour = abs(fract(a * 1.9098593 + 0.5) - 0.5);
  float quarter = abs(fract(a * 0.6366198 + 0.5) - 0.5);
  float tick = step(hour, 0.028 / max(r, 0.1) * 0.55) * step(0.5, r) * step(r, 0.57);
  tick = max(tick, step(quarter, 0.012 / max(r, 0.1) * 0.7) * step(0.49, r) * step(r, 0.585));
  light *= mix(1.0, r < 0.6 && r > 0.44 ? 1.16 : r < 0.44 ? 1.06 : 1.0, gap);
  etch += rings * gap;
  // Bronce batido: abolladuras del martillo, veta de la lija y chorretones.
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  float beat = n(m * p * 7.0) * 0.5 + n(m * m * p * 15.0 + 4.0) * 0.3 + n(m * m * m * p * 34.0) * 0.2;
  float brush = n(vec2(s * 210.0, p.y * 5.0 + p.x * 3.0));
  light *= 0.86 + 0.24 * beat + 0.09 * (brush - 0.5);
  light *= 1.0 - 0.12 * smoothstep(0.5, 0.75, n(vec2(s * 26.0, p.y * 2.2 + 9.0)));
  // Foco detrás de la figura y esquinas apagadas.
  light *= 1.12 - 0.62 * smoothstep(0.25, 1.05, length(q * vec2(0.82, 1.05)));
  vec3 col = wall * light;
  col *= 1.0 - 0.34 * tick * gap;
  col += (wall * 0.8 + 0.035) * max(0.0, etch) * 0.55;
  col *= 1.0 - 0.5 * max(0.0, -etch);
  col += (wall + 0.25) * glint * 0.8;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Fondo del selector: una plancha de bronce bañada en el color de cada personaje. */
export class Backdrop {
  readonly mesh: Mesh;
  private readonly u = {
    uNow: { value: new Color() }, uWas: { value: new Color() }, uK: { value: 1 }, uShow: { value: 0 }, uAspect: { value: 16 / 9 }, uT: { value: 0 }, uPan: { value: { x: 0, y: 0 } },
  };
  private on = false;

  constructor() {
    this.mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FRAG,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -2;
  }

  /** Tapa la campana entera. */
  get full(): boolean {
    return this.u.uShow.value >= 1;
  }
  show(on: boolean): void {
    this.on = on;
  }
  /** Cambia de color al momento; si el anterior aún estaba entrando, se da por puesto. */
  paint(wall: readonly [number, number, number], sweep = true): void {
    const { uNow, uWas, uK } = this.u;
    uWas.value.copy(uNow.value);
    uNow.value.setRGB(...wall);
    uK.value = sweep && this.u.uShow.value > 0 ? 0 : 1;
  }

  update(dt: number, aspect: number, panX: number, panY: number): void {
    const { u } = this;
    u.uK.value = Math.min(1, u.uK.value + dt / SWEEP);
    u.uShow.value = Math.min(1, Math.max(0, u.uShow.value + (this.on ? dt : -dt) / REVEAL));
    u.uAspect.value = aspect;
    u.uT.value += dt;
    u.uPan.value.x = panX;
    u.uPan.value.y = panY;
    this.mesh.visible = u.uShow.value > 0;
  }
}
