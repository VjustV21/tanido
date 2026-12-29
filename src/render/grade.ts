import { DepthTexture, HalfFloatType, NearestFilter, NoBlending, RGFormat, ShaderMaterial, UnsignedIntType, Vector2, WebGLRenderTarget, type PerspectiveCamera, type WebGLRenderer } from 'three';
import type { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

/** Tamaño del cálculo respecto a la imagen: a medias no se nota y cuesta una cuarta parte. */
const HALF = 0.5;
/** Radio en el mundo, en metros, y fuerza. */
const RADIUS = 0.6;
const POWER = 1.15;

const VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Destino de imagen que guarda también la profundidad, que es de donde sale la oclusión. */
export function deepTarget(samples: number): WebGLRenderTarget {
  return new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples, depthTexture: new DepthTexture(4, 4, UnsignedIntType) });
}

/**
 * Oclusión ambiental: oscurece rincones, pliegues y el pie de las cosas a partir de la profundidad del
 * cuadro ya dibujado. No vuelve a dibujar la escena, así que cuesta lo mismo con uno que con veinte Mudos.
 */
export class OcclusionPass extends Pass {
  camera: PerspectiveCamera | null = null;
  private readonly target = new WebGLRenderTarget(2, 2, { format: RGFormat, type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });
  private readonly find: ShaderMaterial;
  private readonly lay: ShaderMaterial;
  private readonly quad = new FullScreenQuad();

  constructor() {
    super();
    const common = `uniform sampler2D tDepth; uniform vec2 uRange; varying vec2 vUv;
float away(vec2 uv){ float d = texture2D(tDepth, uv).x; return uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x)); }`;
    this.find = new ShaderMaterial({
      blending: NoBlending, depthTest: false, depthWrite: false,
      uniforms: { tDepth: { value: null }, uRange: { value: new Vector2() }, uTan: { value: new Vector2() }, uSize: { value: new Vector2() } },
      vertexShader: VERTEX,
      fragmentShader: `${common}
uniform vec2 uTan; uniform vec2 uSize;
vec3 at(vec2 uv){ float d = away(uv); return vec3((uv * 2.0 - 1.0) * uTan * d, -d); }
void main(){
  vec3 p = at(vUv);
  float d = -p.z;
  if (d > 55.0) { gl_FragColor = vec4(1.0, d, 0.0, 1.0); return; }
  // La normal sale del lado que menos salta: así los bordes no dejan halo.
  vec2 px = 1.0 / uSize;
  vec3 l = p - at(vUv - vec2(px.x, 0.0)), r = at(vUv + vec2(px.x, 0.0)) - p, b = p - at(vUv - vec2(0.0, px.y)), t = at(vUv + vec2(0.0, px.y)) - p;
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
  vec2 reach = min(vec2(0.12), ${RADIUS.toFixed(2)} / (d * uTan * 2.0));
  vec2 cell = mod(gl_FragCoord.xy, 4.0);
  float turn = fract(52.9829189 * fract(dot(floor(cell), vec2(0.06711056, 0.00583715)))) * 6.2832;
  float sum = 0.0;
  for (int i = 0; i < 9; i++) {
    float k = (float(i) + 0.6) / 9.0, a = turn + float(i) * 2.3999;
    vec3 v = at(vUv + vec2(cos(a), sin(a)) * reach * k) - p;
    float vv = dot(v, v);
    sum += max(0.0, dot(v, n) - 0.012 - d * 0.0012) / (vv + 0.02) * max(0.0, 1.0 - vv / ${(RADIUS * RADIUS * 1.6).toFixed(3)});
  }
  // Al lado va la distancia: así, al alisar, basta una lectura por muestra.
  gl_FragColor = vec4(min(1.0, clamp(1.0 - sum * ${(POWER / 9).toFixed(4)} * 0.62, 0.0, 1.0) + smoothstep(35.0, 55.0, d)), d, 0.0, 1.0);
}`,
    });
    this.lay = new ShaderMaterial({
      blending: NoBlending, depthTest: false, depthWrite: false,
      uniforms: { tDepth: { value: null }, uRange: { value: new Vector2() }, tDiffuse: { value: null }, tShade: { value: this.target.texture }, uTexel: { value: new Vector2() } },
      vertexShader: VERTEX,
      fragmentShader: `${common}
uniform sampler2D tDiffuse; uniform sampler2D tShade; uniform vec2 uTexel;
void main(){
  vec4 c = texture2D(tDiffuse, vUv);
  float d = away(vUv), sum = 0.0, all = 0.0;
  // Se alisa la trama de 4 x 4 sin mezclar lo que está a otra distancia.
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec2 s = texture2D(tShade, vUv + (vec2(float(x), float(y)) - 1.5) * uTexel).rg;
    float w = 1.0 / (0.02 + abs(s.g - d));
    sum += s.r * w; all += w;
  }
  float ao = sum / all;
  // Lo que brilla por sí mismo no se ensucia, y la sombra es fría, no negra.
  float glow = smoothstep(0.7, 1.6, max(c.r, max(c.g, c.b)));
  c.rgb *= mix(mix(vec3(0.16, 0.13, 0.26), vec3(1.0), ao), vec3(1.0), glow);
  gl_FragColor = c;
}`,
    });
  }

  override setSize(w: number, h: number): void {
    const [x, y] = [Math.max(1, Math.round(w * HALF)), Math.max(1, Math.round(h * HALF))];
    this.target.setSize(x, y);
    (this.find.uniforms['uSize']!.value as Vector2).set(x, y);
    (this.lay.uniforms['uTexel']!.value as Vector2).set(1 / x, 1 / y);
  }

  override render(renderer: WebGLRenderer, write: WebGLRenderTarget, read: WebGLRenderTarget): void {
    const cam = this.camera!;
    const tan = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom;
    for (const { uniforms: u } of [this.find, this.lay]) {
      u['tDepth']!.value = read.depthTexture;
      (u['uRange']!.value as Vector2).set(cam.near, cam.far);
    }
    (this.find.uniforms['uTan']!.value as Vector2).set(tan * cam.aspect, tan);
    this.lay.uniforms['tDiffuse']!.value = read.texture;
    this.quad.material = this.find;
    renderer.setRenderTarget(this.target);
    this.quad.render(renderer);
    this.quad.material = this.lay;
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }

  override dispose(): void {
    this.target.dispose();
    this.find.dispose();
    this.lay.dispose();
    this.quad.dispose();
  }
}

/** Color final: sombras hacia el añil y luces hacia el oro, con un poco más de cuerpo en los medios. `k` lo apaga en los menús. */
export function graded(pass: OutputPass): { value: number } {
  const k = { value: 1 };
  pass.uniforms['uGrade'] = k;
  pass.material.fragmentShader = pass.material.fragmentShader
    .replace('varying vec2 vUv;', 'uniform float uGrade; varying vec2 vUv;')
    .replace('// color space', `{ vec3 c = gl_FragColor.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 g = mix(vec3(l), c, 1.07);
  g += vec3(-0.0025, -0.0005, 0.006) * (1.0 - smoothstep(0.0, 0.16, l));
  g *= mix(vec3(1.0), vec3(1.035, 1.0, 0.955), smoothstep(0.12, 0.7, l));
  gl_FragColor.rgb = mix(c, max(g, 0.0), uGrade); }
			// color space`);
  return k;
}
