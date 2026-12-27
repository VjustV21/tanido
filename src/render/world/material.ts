import type { MeshStandardMaterial } from 'three';
import { stylized } from '../materials';
import { WORN, type WorldLook } from './looks';
import { environment, surfaceMaps } from './textures';

let wornEnv: ReturnType<typeof environment> | null = null;

/**
 * Material del mundo: el de siempre (colores por vértice, contorno, atmósfera) más relieve y aspereza
 * triplanares, tierra según altura e inclinación, óxido, entorno y niebla posada.
 * Un solo programa para todas las zonas: solo cambian los uniformes. `kind` dice la capa de cada vértice; -1, ninguna.
 */
export function worldMaterial(look: WorldLook, opts: Partial<Parameters<typeof stylized>[0]> & { local?: boolean } = {}): MeshStandardMaterial {
  const { local = false, ...rest } = opts;
  const m = stylized({ instanced: false, rim: 0.1, ...rest });
  const inner = m.customProgramCacheKey();
  // Lo que se lleva comparte entorno entre pantallas; el de cada zona se va con ella.
  if (look === WORN) m.envMap = wornEnv ??= environment(look.env);
  else {
    m.envMap = environment(look.env);
    m.addEventListener('dispose', () => m.envMap?.dispose());
  }
  m.envMapIntensity = look.env.intensity;
  const { tint, earth, mist } = look;
  const uniforms = {
    uMaps: { value: surfaceMaps() },
    uTint: { value: [tint.stone, tint.earth, tint.bronze, tint.wood] },
    uPatina: { value: look.patina },
    uTexel: { value: [1 / look.scale, look.relief] },
    uEarth: { value: [earth.base, earth.height, earth.amount, earth.slope] },
    uMist: { value: [mist.base, mist.falloff, mist.density] },
  };
  const base = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (s, r) => {
    base(s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('attribute float glow;', 'attribute float glow; attribute float kind; varying float vKind; varying vec3 vTri; varying mat3 vTurn;')
      .replace('vGlow = glow;', 'vGlow = glow; vKind = kind;')
      // Lo que se mueve lleva la textura pegada: por eso no son coordenadas del mundo.
      .replace('vWorld = (modelMatrix * wp).xyz;', `${local ? `vTri = position; vTurn = mat3(modelMatrix) * mat3(${opts.skin ? 'skinMatrix' : 'instanceMatrix'});` : 'vTri = wp.xyz; vTurn = mat3(modelMatrix);'} vWorld = (modelMatrix * wp).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace(
        'varying float vGlow;',
        `precision highp sampler2DArray;
uniform sampler2DArray uMaps; uniform vec3 uTint[4]; uniform vec3 uPatina; uniform vec2 uTexel; uniform vec4 uEarth; uniform vec3 uMist;
varying float vKind; varying vec3 vTri; varying mat3 vTurn; varying float vGlow;
// Tres proyecciones en una: xyz es cuánto se inclina la normal; rough y alto van aparte.
vec3 triplanar(float layer, vec3 p, vec3 w, vec3 dx, vec3 dy, out vec2 ra){
  vec4 a = textureGrad(uMaps, vec3(p.zy, layer), dx.zy, dy.zy);
  vec4 b = textureGrad(uMaps, vec3(p.xz, layer), dx.xz, dy.xz);
  vec4 c = textureGrad(uMaps, vec3(p.xy, layer), dx.xy, dy.xy);
  ra = a.ba * w.x + b.ba * w.y + c.ba * w.z;
  vec2 na = a.rg * 2.0 - 1.0, nb = b.rg * 2.0 - 1.0, nc = c.rg * 2.0 - 1.0;
  return vec3(0.0, na.y, na.x) * w.x + vec3(nb.x, 0.0, nb.y) * w.y + vec3(nc.xy, 0.0) * w.z;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 bend = vec3(0.0); float worldRough = roughness, worldMetal = metalness;
if (vKind > -0.5) {
  vec3 faceN = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  float layer = floor(vKind + 0.5);
  vec3 p = vTri * uTexel.x, dx = dFdx(p), dy = dFdy(p);
  vec3 ownN = normalize(cross(dFdx(vTri), dFdy(vTri)));
  vec3 w = pow(abs(ownN), vec3(5.0)); w /= w.x + w.y + w.z;
  vec2 ra; bend = triplanar(layer > 5.5 ? 2.0 : layer, p, w, dx, dy, ra);
  vec3 tone = diffuseColor.rgb * (layer < 3.5 ? uTint[int(layer)] : vec3(1.0)) * mix(0.62, 1.32, ra.y);
  worldRough = ra.x; worldMetal = 0.04;
  if (layer == 2.0) {
    // El óxido se queda en lo hundido y donde resbala el agua.
    float rust = smoothstep(0.62, 0.34, ra.y + faceN.y * 0.08);
    tone = mix(tone * 1.15, uPatina * mix(0.55, 1.0, ra.y), rust * 0.85);
    worldMetal = mix(0.85, 0.1, rust); worldRough = mix(ra.x, 0.85, rust);
  } else if (layer > 5.5) {
    worldMetal = 0.7; worldRough = ra.x * 0.85;
  } else if (layer < 1.5) {
    // Tierra: arriba de lo llano y salpicada al pie de los muros. Entra primero por lo hundido.
    float foot = 1.0 - smoothstep(0.0, uEarth.y, vWorld.y - uEarth.x);
    float flat_ = smoothstep(uEarth.w, 1.0, faceN.y);
    float drift = sin(vWorld.x * 0.53 + sin(vWorld.z * 0.37) * 1.7) * sin(vWorld.z * 0.61 + 1.3) * 0.5 + 0.5;
    float k = max(flat_ * uEarth.z * drift * 1.5, foot * (1.0 - flat_) * 0.6);
    k = smoothstep(0.0, 0.28, k - ra.y * 0.75);
    if (k > 0.01 && layer < 0.5) {
      vec2 rb; vec3 soil = triplanar(1.0, p * 1.7, w, dx * 1.7, dy * 1.7, rb);
      tone = mix(tone, vec3(0.115, 0.072, 0.105) * uTint[1] * mix(0.6, 1.5, rb.y), k);
      bend = mix(bend, soil, k); worldRough = mix(worldRough, rb.x, k);
    }
  }
  diffuseColor.rgb = tone; bend *= uTexel.y;
}`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = worldRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = worldMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * (vTurn * bend));')
      .replace(
        '  gl_FragColor.rgb = mix(gl_FragColor.rgb, atmosphere(ray / d),',
        `  float drop = (vWorld.y - cameraPosition.y) / uMist.y;
  float thick = exp(-clamp((cameraPosition.y - uMist.x) / uMist.y, -4.0, 20.0)) * (abs(drop) > 0.01 ? (1.0 - exp(-clamp(drop, -20.0, 20.0))) / drop : 1.0);
  f = 1.0 - (1.0 - f) * exp(-d * uMist.z * min(thick, 6.0));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, atmosphere(ray / d),`,
      );
  };
  m.customProgramCacheKey = () => `world-${local}-${inner}`;
  return m;
}

/** Armas, enemigos y personajes: el mismo programa, con la textura pegada a cada pieza y sombreado suave. */
export const wornMaterial = (opts: Partial<Parameters<typeof stylized>[0]> = {}): MeshStandardMaterial => worldMaterial(WORN, { instanced: true, local: true, smooth: true, ...opts });
