import { Color, DoubleSide, MeshDepthMaterial, MeshStandardMaterial, Vector3, type WebGLProgramParametersWithUniforms, type Vector4 } from 'three';
import { PAL } from './palette';

/** Dirección de la campana rota en el horizonte: tiñe de coral la niebla y el cielo. */
export const BELL_DIR = new Vector3(0, -0.02, -1).normalize();

export const fogUniforms = {
  uFogLow: { value: PAL.abyss.clone() },
  uFogFar: { value: PAL.indigoMid.clone().lerp(PAL.indigo, 0.35) },
  uFogGlow: { value: PAL.coral.clone().multiplyScalar(0.62) },
  uBellDir: { value: BELL_DIR },
  uDensity: { value: 0.0125 },
  /** Distancia a la que lo cercano se desvanece: 1 en combate, casi nada al inspeccionar. */
  uNear: { value: 1 },
  /** Luz de contorno: violeta en la partida, la del personaje en el selector. */
  uRim: { value: new Color(0.36, 0.38, 0.85) },
};

/** Color de atmósfera en una dirección. Lo comparten niebla y cielo para que el borde no exista. */
export const ATMOSPHERE_GLSL = /* glsl */ `
uniform vec3 uFogLow; uniform vec3 uFogFar; uniform vec3 uFogGlow; uniform vec3 uBellDir; uniform float uDensity;
vec3 atmosphere(vec3 dir){
  float h = dir.y;
  vec3 c = mix(uFogFar, uFogLow, smoothstep(0.0, 0.75, abs(h)));
  float g = max(dot(dir, uBellDir), 0.0);
  c += uFogGlow * (pow(g, 9.0) * 0.55 + pow(g, 48.0) * 0.5) * smoothstep(0.55, -0.05, abs(h));
  return c;
}`;

/**
 * Deshacerse: con `iFlash.a` negativo, -a es la parte que ya falta, de 0 a 1. Se va a jirones, por un
 * ruido pegado al mundo, y no cuesta nada a quien no se está yendo.
 */
export const DISSOLVE_GLSL = /* glsl */ `
float frayH(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float frayN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec2 e = vec2(0.0, 1.0);
  return mix(mix(mix(frayH(i), frayH(i + e.yxx), f.x), mix(frayH(i + e.xyx), frayH(i + e.yyx), f.x), f.y),
             mix(mix(frayH(i + e.xxy), frayH(i + e.yxy), f.x), mix(frayH(i + e.xyy), frayH(i + e.yyy), f.x), f.y), f.z); }
/** Lo que le queda a un punto antes de irse. */
float fray(vec3 p){ return frayN(p * 7.0) * 0.62 + frayN(p * 19.0) * 0.38; }`;

/** Pecho de la Tañedora en el mundo. */
export const focus = { value: new Vector3() };

/**
 * Material único del juego: colores por vértice, brillo propio por vértice (`glow`), destello por
 * instancia (`iFlash`), luz de contorno para que las siluetas se lean y niebla con altura.
 */
/** Cuerpo de una malla: destello y vuelo de la ropa, uno por hueso, en vez de atributos por instancia. */
export interface SkinUniforms {
  bones: number;
  flash: { value: Vector4 };
  sway: { value: Vector4[] };
}

/** Desde este contorno, es alguien y no algo: lleva además el filo que lo separa del fondo. */
const FIGURE = 0.7;

export function stylized(opts: { instanced: boolean; roughness?: number; metalness?: number; rim?: number; haze?: number; veil?: boolean; braid?: boolean; near?: readonly [number, number]; soft?: boolean; smooth?: boolean; skin?: SkinUniforms; dissolve?: boolean }): MeshStandardMaterial {
  const flashy = opts.instanced || opts.skin !== undefined;
  const fades = opts.instanced || opts.near !== undefined;
  const near = opts.near ?? (opts.veil ? [1.6, 4.4] : [1.1, 3.4]);
  const m = new MeshStandardMaterial({
    vertexColors: true,
    flatShading: !opts.braid && !opts.smooth,
    roughness: opts.roughness ?? 0.72,
    metalness: opts.metalness ?? 0.12,
    side: DoubleSide,
    fog: false,
  });
  const rim = opts.rim ?? 0.5;
  /** Fracción de niebla: el horizonte usa menos para que el hito se recorte. */
  const haze = opts.haze ?? 1;
  m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, fogUniforms, { uFocus: focus }, opts.skin ? { uFlash: opts.skin.flash, uSway: opts.skin.sway } : {});
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float glow; varying float vGlow; varying vec3 vWorld;
${opts.instanced ? 'attribute vec4 iFlash; varying vec4 vFlash;' : ''}
${opts.skin ? `attribute vec4 soft; uniform vec4 uSway[${opts.skin.bones}]; uniform vec4 uFlash; varying vec4 vFlash;` : ''}
${opts.braid ? 'attribute vec2 weave; varying vec2 vWeave;' : ''}
${opts.soft ? 'attribute vec3 soft; attribute vec4 iSway;' : ''}`,
      )
      // Ropa ancha: cada punto se deja llevar según su holgura.
      .replace('#include <begin_vertex>', opts.soft ? '#include <begin_vertex>\ntransformed += iSway.xyz * soft.x + vec3(soft.y, 0.0, soft.z) * iSway.w;' : '#include <begin_vertex>')
      .replace(
        '#include <skinning_vertex>',
        opts.skin
          ? `#include <skinning_vertex>
{ ivec4 b = ivec4(skinIndex + 0.5);
  vec4 air = uSway[b.x] * skinWeight.x + uSway[b.y] * skinWeight.y + uSway[b.z] * skinWeight.z + uSway[b.w] * skinWeight.w;
  transformed += air.xyz * soft.x + mat3(skinMatrix) * soft.yzw * air.w; }`
          : '#include <skinning_vertex>',
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vGlow = glow;
vec4 wp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  wp = instanceMatrix * wp;
#endif
vWorld = (modelMatrix * wp).xyz;
${opts.instanced ? 'vFlash = iFlash;' : opts.skin ? 'vFlash = uFlash;' : ''}
${opts.braid ? 'vWeave = weave;' : ''}`,
      );
    // Los cabos de la cuerda tienen bulto, no solo dibujo.
    if (opts.braid) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
  normal = normalize(abs(det) * normal - 0.006 * (1.0 - fade) * sign(det) * (dFdx(groove) * r1 + dFdy(groove) * r2)); }`);
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vGlow; varying vec3 vWorld;
${flashy ? 'varying vec4 vFlash;' : ''}
${opts.braid ? 'varying vec2 vWeave;' : ''}
${opts.veil ? 'uniform vec3 uFocus;' : ''}
uniform float uNear; uniform vec3 uRim;
${opts.dissolve ? DISSOLVE_GLSL : ''}
${ATMOSPHERE_GLSL}
// Trama 4x4: lo que se pega a la cámara se desvanece en vez de tapar el combate.
float bayer(vec2 p){ vec2 a = mod(floor(p), 4.0); vec2 b = floor(a * 0.5); vec2 c = mod(a, 2.0);
  return (mod(c.x * 2.0 + c.y * 3.0, 4.0) * 4.0 + mod(b.x * 2.0 + b.y * 3.0, 4.0) + 0.5) / 16.0; }`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
${fades ? `float keep = smoothstep(${near[0].toFixed(1)} * uNear, ${near[1].toFixed(1)} * uNear, length(vWorld - cameraPosition));` : ''}
${opts.veil ? `// Quien se cruza entre la cámara y la Tañedora se vuelve trama: nunca la tapa.
vec3 sight = uFocus - cameraPosition; float far = length(sight); sight /= far;
float along = dot(vWorld - cameraPosition, sight);
float off = length(vWorld - cameraPosition - sight * along);
keep = min(keep, max(smoothstep(far - 1.6, far - 0.7, along), smoothstep(0.7, 1.7, off) + 0.22));` : ''}
${fades ? 'if (keep < bayer(gl_FragCoord.xy)) discard;' : ''}
${opts.dissolve ? `float burn = 0.0;
if (vFlash.a < 0.0) {
  float left = fray(vWorld) * 0.72 + 0.14 + vFlash.a;
  if (left < 0.0) discard;
  burn = smoothstep(0.085, 0.0, left) * smoothstep(0.0, 0.06, -vFlash.a);
}` : ''}`,
      )
      .replace(
        '#include <color_fragment>',
        opts.braid
          ? `#include <color_fragment>
// Tres cabos trenzados: surcos oscuros entre ellos y uno de cobre, que es el que se enciende.
// Lejos, donde el dibujo sería ruido, se funde con el color medio.
float turnW = vWeave.y * 3.0 + vWeave.x * 9.0;
float cord = fract(turnW);
float fade = clamp(fwidth(vWeave.x) * 9.0 * 1.4, 0.0, 1.0);
float groove = mix(0.34 + 0.8 * smoothstep(0.0, 0.4, 0.5 - abs(cord - 0.5)), 0.86, fade);
float copper = mix(step(2.0, mod(turnW, 3.0)), 0.33, fade);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.2, 0.1), copper * 0.8) * groove;
float ember = copper * groove;`
          : '#include <color_fragment>',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += ${opts.braid ? '(vColor.rgb * groove * 0.7 + vec3(1.0, 0.36, 0.2) * ember * 1.6)' : 'vColor.rgb'} * max(vGlow, 0.0)${flashy ? ' * max(1.0 + vFlash.a, 0.0)' : ''};
float edgeOn = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
float rimF = pow(edgeOn, 3.0);
float lit = 1.0;
${opts.skin || rim >= FIGURE ? `#if NUM_DIR_LIGHTS > 1
// El filo sale solo del lado del contraluz; en el otro queda lo justo para que la silueta no se pierda.
lit = mix(0.14, 1.15, smoothstep(-0.25, 0.55, dot(normal, directionalLights[1].direction)));
#endif` : ''}
rimF *= lit;
${opts.skin ? '// Lo que mira al suelo no recibe contorno: es la entrepierna y las axilas, no la silueta.\nrimF *= smoothstep(-0.65, 0.15, inverseTransformDirection(normal, viewMatrix).y) * smoothstep(0.7, 0.97, 1.0 + min(vGlow, 0.0));' : ''}
${opts.skin || rim >= FIGURE ? `// Personajes y Mudos: un filo de luz más fino y vivo arriba, que se nota sobre todo en lo oscuro.
totalEmissiveRadiance += uRim * lit * pow(edgeOn, 5.0) * smoothstep(-0.2, 0.7, inverseTransformDirection(normal, viewMatrix).y) * 0.95 * (1.0 - smoothstep(0.15, 0.6, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))))${opts.skin ? ' * smoothstep(0.7, 0.97, 1.0 + min(vGlow, 0.0))' : ''};` : ''}
totalEmissiveRadiance += uRim * rimF * ${rim.toFixed(2)};
${opts.dissolve ? 'totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(2.6, 0.95, 0.42), burn); diffuseColor.rgb *= 1.0 - burn;' : ''}
${flashy ? 'totalEmissiveRadiance += vFlash.rgb;' : ''}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
{
  vec3 ray = vWorld - cameraPosition;
  float d = length(ray);
  float low = smoothstep(1.0, -14.0, vWorld.y);
  float f = 1.0 - exp(-d * uDensity * ${haze.toFixed(3)} * (1.0 + low * 3.0));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, atmosphere(ray / d), clamp(f + low * 0.5, 0.0, 1.0));
}`,
      );
  };
  m.customProgramCacheKey = () => `stylized-${opts.instanced}-${rim}-${haze}-${opts.veil ?? false}-${opts.braid ?? false}-${near.join()}${opts.soft ? '-soft' : ''}${opts.smooth ? '-smooth' : ''}${opts.skin ? `-skin${opts.skin.bones}` : ''}${opts.dissolve ? '-deshace' : ''}`;
  return m;
}

/** Sombra de lo que se deshace: se va a la vez que el cuerpo. */
export function dissolveShadow(): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ side: DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 iFlash; varying float vGone; varying vec3 vWorld;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGone = iFlash.a; vWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vGone; varying vec3 vWorld;\n${DISSOLVE_GLSL}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vGone < 0.0 && fray(vWorld) * 0.72 + 0.14 + vGone < 0.0) discard;');
  };
  return m;
}

export const hot = (c: Color, k: number): Color => c.clone().multiplyScalar(k);
