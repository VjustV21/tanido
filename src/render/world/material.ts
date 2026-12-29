import { Vector4, type MeshStandardMaterial } from 'three';
import { stylized } from '../materials';
import { WORN, type WorldLook } from './looks';
import { environment, surfaceMaps } from './textures';

/** De quién toma la textura cada capa sin dibujo propio (`steel`, `skin`, `hair`, `leather`, `fabric`), a qué escala y con cuánto relieve. */
const BORROW = [[2, 1, 1], [5, 1.9, 0.1], [3, 2.6, 0.85], [0, 1.7, 0.34], [5, 0.85, 0.62]] as const;
const glsl = (v: number): string => v.toFixed(3);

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
  const worn = look === WORN;
  const uniforms = {
    uMaps: { value: surfaceMaps() },
    uTint: { value: [tint.stone, tint.earth, tint.bronze, tint.wood] },
    uPatina: { value: look.patina },
    uTexel: { value: [1 / look.scale, look.relief] },
    uEarth: { value: [earth.base, earth.height, earth.amount, earth.slope] },
    uMist: { value: [mist.base, mist.falloff, mist.density] },
  };
  // Lo que se lleva se puede teñir: ropa, metal y vetas encendidas. Sin tinte, `w` es 0 y no cambia nada.
  const wear = { uWear: { value: [0, 1, 2].map(() => new Vector4(0, 0, 0, 0)) } };
  if (worn) m.userData['wear'] = wear.uWear.value;
  const base = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (s, r) => {
    base(s, r);
    Object.assign(s.uniforms, uniforms, worn ? wear : {});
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
varying float vKind; varying vec3 vTri; varying mat3 vTurn; varying float vGlow;${worn ? ' uniform vec4 uWear[3];' : ''}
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
  ${worn ? `vec3 lent = layer < 5.5 ? vec3(layer, 1.0, 1.0) : ${BORROW.slice(0, -1).map((b, i) => `layer < ${i + 6}.5 ? vec3(${b.map(glsl).join()}) : `).join('')}vec3(${BORROW.at(-1)!.map(glsl).join()});` : 'vec3 lent = vec3(min(layer, 5.0), 1.0, 1.0);'}
  vec3 p = vTri * uTexel.x * lent.y, dx = dFdx(p), dy = dFdy(p);
  vec3 ownN = normalize(cross(dFdx(vTri), dFdy(vTri)));
  vec3 w = pow(abs(ownN), vec3(5.0)); w /= w.x + w.y + w.z;
  vec2 ra; bend = triplanar(lent.x, p, w, dx, dy, ra) * lent.z;
  vec3 tone = diffuseColor.rgb * (layer < 3.5 ? uTint[int(layer)] : vec3(1.0)) * mix(0.62, 1.32, ra.y);
  worldRough = ra.x; worldMetal = 0.04;
  if (layer == 2.0) {
    // El óxido se queda en lo hundido y donde resbala el agua.
    float rust = smoothstep(0.62, 0.34, ra.y + faceN.y * 0.08);
    tone = mix(tone * 1.15, uPatina * mix(0.55, 1.0, ra.y), rust * 0.85);
    worldMetal = mix(0.85, 0.1, rust); worldRough = mix(ra.x, 0.85, rust);
  } else if (layer > 5.5) {
    ${worn ? `// Manchas anchas: ningún tinte es igual en toda la pieza.
    float patch_ = sin(vTri.x * 9.1 + sin(vTri.y * 7.3) * 1.6) * sin(vTri.y * 11.7 + sin(vTri.z * 8.9) * 1.4) * 0.5 + 0.5;
    vec3 own = diffuseColor.rgb;
    if (layer < 6.5) { worldMetal = 0.72; worldRough = ra.x * 0.8 + 0.12 * patch_; }
    else if (layer < 7.5) { tone = own * mix(vec3(0.95, 0.9, 0.9), vec3(1.05, 1.03, 1.0), ra.y * 0.6 + patch_ * 0.4); worldRough = 0.66 + 0.12 * patch_; worldMetal = 0.0; }
    else if (layer < 8.5) { tone = own * mix(0.6, 1.45, ra.y); worldRough = 0.5 + 0.2 * ra.y; worldMetal = 0.0; }
    else if (layer < 9.5) {
      // Cuero: brilla donde roza y se queda mate en las arrugas.
      float rub = smoothstep(0.5, 0.78, ra.y);
      tone = own * mix(0.72, 1.15, ra.y) + rub * 0.012; worldRough = mix(0.66, 0.4, rub); worldMetal = 0.02;
    } else { tone = own * mix(0.74, 1.2, ra.y) * mix(0.93, 1.05, patch_); worldRough = 0.95; worldMetal = 0.0; }` : 'worldMetal = 0.7; worldRough = ra.x * 0.85;'}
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
  ${worn ? `{ float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    if (layer == 4.0 || layer == 10.0) tone = mix(tone, uWear[0].rgb * mix(0.34, 1.2, smoothstep(0.0, 0.42, lum)) * mix(0.72, 1.24, ra.y), uWear[0].a);
    else if (layer == 2.0 || layer == 6.0) tone = mix(tone, uWear[1].rgb * mix(0.4, 1.25, smoothstep(0.0, 0.5, lum)) * mix(0.75, 1.2, ra.y), uWear[1].a);
    // Gala: grietas encendidas que recorren ropa, cuero y metal.
    if (uWear[2].a > 0.0 && layer != 7.0 && layer != 8.0) {
      vec3 q = vTri * 5.2;
      float crack = abs(sin(q.x * 1.7 + sin(q.y * 2.3 + sin(q.z * 1.9)) * 1.8) + sin(q.y * 1.3 + sin(q.z * 2.1 + q.x) * 1.6) * 0.8);
      totalEmissiveRadiance += uWear[2].rgb * uWear[2].a * (smoothstep(0.075, 0.0, crack) * 2.6 + smoothstep(0.34, 0.0, crack) * 0.22);
    }
  }
  // El polvo del camino: sube desde las botas y se posa en lo que mira arriba.
  if (layer != 7.0) {
    float dust = ${opts.skin ? 'smoothstep(-0.52, -0.95, vTri.y) * 0.5 + ' : ''}smoothstep(0.7, 1.0, faceN.y) * 0.1;
    dust *= smoothstep(0.2, 0.75, 1.0 - ra.y + 0.25 * sin(vTri.x * 31.0 + vTri.z * 27.0));
    tone = mix(tone, vec3(0.2, 0.175, 0.2), dust); worldRough = mix(worldRough, 0.97, dust);
  }` : ''}
  diffuseColor.rgb = tone; bend *= uTexel.y;
}`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = worldRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = worldMetal;')
      .replace('#include <lights_fragment_end>', worn ? `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{ vec3 key = directionalLights[0].color, L = directionalLights[0].direction;
  float nl = dot(normal, L), fuzz = 1.0 - saturate(dot(normal, geometryViewDir));
  if (vKind > 6.5 && vKind < 7.5) {
    // Piel: la luz entra y sale enrojecida un poco más allá de donde ya no da. Y a contraluz, lo fino se enciende.
    float wrap = max((nl + 0.55) / 1.55, 0.0);
    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.34, 0.2) * key * max(wrap * wrap - max(nl, 0.0) * 0.72, 0.0) * 0.26;
    #if NUM_DIR_LIGHTS > 1
      reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.3, 0.18) * directionalLights[1].color * pow(saturate(dot(geometryViewDir, -directionalLights[1].direction)), 3.0) * fuzz * 0.12;
    #endif
  } else if (vKind > 4.5 && vKind < 5.5) {
    // Cera: se enciende por dentro, sobre todo en lo fino.
    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.62, 0.3) * key * max((nl + 0.7) / 1.7 - max(nl, 0.0) * 0.7, 0.0) * (0.12 + fuzz * 0.16);
  } else if (vKind > 9.5 || (vKind > 3.5 && vKind < 4.5)) {
    // Tela: la pelusa del canto coge luz sin brillar.
    reflectedLight.directDiffuse += (diffuseColor.rgb * 0.5 + 0.012) * key * fuzz * fuzz * fuzz * max((nl + 0.6) / 1.6, 0.0) * 0.3;
  }
}
#endif` : '#include <lights_fragment_end>')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * (vTurn * bend));')
      .replace(
        '  gl_FragColor.rgb = mix(gl_FragColor.rgb, atmosphere(ray / d),',
        `  float drop = (vWorld.y - cameraPosition.y) / uMist.y;
  float thick = exp(-clamp((cameraPosition.y - uMist.x) / uMist.y, -4.0, 20.0)) * (abs(drop) > 0.01 ? (1.0 - exp(-clamp(drop, -20.0, 20.0))) / drop : 1.0);
  f = 1.0 - (1.0 - f) * exp(-d * uMist.z * min(thick, 6.0));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, atmosphere(ray / d),`,
      );
  };
  m.customProgramCacheKey = () => `world-${local}-${worn}-${inner}`;
  return m;
}

/** Armas, enemigos y personajes: el mismo programa, con la textura pegada a cada pieza y sombreado suave. */
export const wornMaterial = (opts: Partial<Parameters<typeof stylized>[0]> = {}): MeshStandardMaterial => worldMaterial(WORN, { instanced: true, local: true, smooth: true, ...opts });
