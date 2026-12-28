import { Mesh, PlaneGeometry, ShaderMaterial, type Object3D, type Vector3 } from 'three';
import { ATMOSPHERE_GLSL, fogUniforms } from '../materials';

/** Lago de cera quieta: una piel de placas cuajadas con lo caliente asomando por las juntas. Solo dibujo. */
export class WaxLake {
  private readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor(parent: Object3D, y: number) {
    const mat = new ShaderMaterial({
      uniforms: { ...fogUniforms, uNow: { value: 0 }, uCold: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${ATMOSPHERE_GLSL}
uniform float uNow; uniform float uCold; varying vec3 vP;
vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i).x, h2(i + vec2(1, 0)).x, f.x), mix(h2(i + vec2(0, 1)).x, h2(i + vec2(1, 1)).x, f.x), f.y); }
void main(){
  float d = distance(vP, cameraPosition);
  vec2 q = vP.xz * 0.17 + (vec2(n1(vP.xz * 0.21), n1(vP.zx * 0.21 + 7.0)) - 0.5) * 1.1;
  vec2 id = floor(q), f = fract(q); vec2 a = vec2(8.0), who = id;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y); vec2 r = o + 0.15 + 0.7 * h2(id + o) - f; float l = dot(r, r);
    if (l < a.x) { a = vec2(l, a.x); who = id + o; } else if (l < a.y) a.y = l;
  }
  float edge = sqrt(a.y) - sqrt(a.x);
  float tone = h2(who).y;
  float big = n1(vP.xz * 0.045 + 3.0);
  // Placas: marfil tostado, más claras donde la piel es gruesa.
  vec3 skin = mix(vec3(0.30, 0.155, 0.10), vec3(0.62, 0.40, 0.235), tone * 0.55 + big * 0.5);
  skin *= 0.82 + 0.3 * n1(vP.xz * 2.3) + 0.14 * smoothstep(0.32, 0.1, edge);
  // Reflejo rasante del resplandor.
  vec3 ray = (vP - cameraPosition) / d;
  float graze = pow(1.0 - max(-ray.y, 0.0), 5.0);
  skin += uFogGlow * graze * (0.35 + 0.4 * tone);
  float seam = smoothstep(0.075, 0.0, edge) * smoothstep(0.34, 0.8, big);
  float beat = 0.8 + 0.2 * sin(uNow * 0.7 + big * 9.0);
  vec3 c = mix(skin, mix(vec3(1.5, 0.62, 0.2) * beat, vec3(0.2, 0.18, 0.24), uCold), seam);
  c = mix(c, c * vec3(0.72, 0.86, 1.14), uCold * 0.7);
  float k = 1.0 - exp(-pow(d * uDensity, 1.35));
  gl_FragColor = vec4(mix(c, atmosphere(ray), k), 1.0);
}`,
    });
    this.mesh = new Mesh(new PlaneGeometry(620, 620).rotateX(-Math.PI / 2), mat);
    this.mesh.position.y = y;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  /** Sigue a quien juega: el lago no tiene orilla. */
  update(focus: Vector3, now: number, cold: number): void {
    this.mesh.position.x = focus.x;
    this.mesh.position.z = focus.z;
    const u = this.mesh.material.uniforms;
    u['uNow']!.value = now;
    u['uCold']!.value = cold;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
