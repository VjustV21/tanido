import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, ShaderMaterial, Vector3, type Object3D } from 'three';
import { PAL } from '../palette';
import type { Lash } from './lash';

/** Muestras guardadas (una por paso de física) y puntos a lo largo de la cuerda. */
const AGES = 34;
const ACROSS = 6;
/** Filas dibujadas entre muestras: a esta velocidad, unirlas con rectas deja esquinas. */
const SUB = 4;
const ROWS = (AGES - 1) * SUB + 1;
/** Parte de la cuerda que deja estela: solo el tercio final. */
const FROM = 0.62;

/**
 * Estela del látigo: la superficie que barre de verdad el final de la cuerda. Un filo coral en la
 * punta y un velo de bronce muy tenue detrás, para no tapar ni a la Tañedora ni los avisos.
 */
export class LashTrail {
  private readonly past = new Float32Array(AGES * ACROSS * 3);
  private readonly pos = new Float32Array(ROWS * ACROSS * 3);
  private readonly info = new Float32Array(ROWS * ACROSS * 3);
  private readonly heat = new Float32Array(AGES);
  private readonly geo = new BufferGeometry();
  private readonly v = new Vector3();
  readonly edge = PAL.coral.clone();

  constructor(scene: Object3D) {
    const idx: number[] = [];
    for (let i = 0; i < ROWS - 1; i++) {
      for (let k = 0; k < ACROSS - 1; k++) {
        const a = i * ACROSS + k;
        idx.push(a, a + 1, a + ACROSS, a + 1, a + ACROSS + 1, a + ACROSS);
      }
    }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    this.geo.setAttribute('info', new BufferAttribute(this.info, 3).setUsage(DynamicDrawUsage));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { uEdge: { value: this.edge }, uVeil: { value: new Color(0.72, 0.4, 0.17) } },
      vertexShader: 'attribute vec3 info; varying vec3 vI; varying float vD; void main(){ vI = info; vec4 v = modelViewMatrix * vec4(position, 1.0); vD = -v.z; gl_Position = projectionMatrix * v; }',
      fragmentShader: `uniform vec3 uEdge; uniform vec3 uVeil; varying vec3 vI; varying float vD;
void main(){
  float live = vI.z * pow(1.0 - vI.x, 1.7) * smoothstep(2.2, 5.6, vD);
  float line = smoothstep(0.9, 0.99, vI.y);
  gl_FragColor = vec4((mix(uVeil, uEdge, 1.0 - vI.x) * line * 0.95 + uVeil * vI.y * vI.y * vI.y * 0.2) * live, 1.0);
}`,
    });
    const mesh = new Mesh(this.geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    scene.add(mesh);
  }

  /** Guarda dónde está la cuerda ahora. `heat` 0 = este instante no deja estela. */
  add(l: Lash, heat: number): void {
    this.past.copyWithin(ACROSS * 3, 0, (AGES - 1) * ACROSS * 3);
    this.heat.copyWithin(1, 0, AGES - 1);
    this.heat[0] = heat;
    for (let k = 0; k < ACROSS; k++) {
      const x = (FROM + (1 - FROM) * (k / (ACROSS - 1))) * l.m;
      const i = Math.min(l.m - 1, Math.floor(x));
      this.v.lerpVectors(l.p[i]!, l.p[i + 1]!, x - i).toArray(this.past, k * 3);
    }
  }

  flush(): void {
    const { past, heat } = this;
    const row = ACROSS * 3;
    for (let r = 0; r < ROWS; r++) {
      const i = Math.min(AGES - 2, Math.floor(r / SUB));
      const t = r / SUB - i;
      const a = Math.max(0, i - 1) * row;
      const b = i * row;
      const c = (i + 1) * row;
      const d = Math.min(AGES - 1, i + 2) * row;
      const wa = t * (-0.5 + t * (1 - 0.5 * t));
      const wb = 1 + t * t * (1.5 * t - 2.5);
      const wc = t * (0.5 + t * (2 - 1.5 * t));
      const wd = t * t * (0.5 * t - 0.5);
      const h = heat[i]! + (heat[i + 1]! - heat[i]!) * t;
      for (let k = 0; k < row; k++) this.pos[r * row + k] = wa * past[a + k]! + wb * past[b + k]! + wc * past[c + k]! + wd * past[d + k]!;
      for (let k = 0; k < ACROSS; k++) {
        const o = r * row + k * 3;
        this.info[o] = r / (ROWS - 1);
        this.info[o + 1] = k / (ACROSS - 1);
        this.info[o + 2] = h;
      }
    }
    this.geo.getAttribute('position').needsUpdate = true;
    this.geo.getAttribute('info').needsUpdate = true;
  }
}
