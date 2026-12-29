import { ACESFilmicToneMapping, Color, HalfFloatType, PCFShadowMap, Scene, Vector2, WebGLRenderTarget, WebGLRenderer, type Camera, type PerspectiveCamera } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Quality, Settings } from '../core/settings';
import type { FollowCamera } from './camera';
import { OcclusionPass, deepTarget, graded } from './grade';
import { Pace } from './pace';

const BLOOM = { strength: 0.36, radius: 0.45, threshold: 1.15, soft: 0.6 } as const;
/** Resolución en cada escalón del ajuste automático. */
const SCALES = [1, 0.88, 0.76, 0.6] as const;

/** Lienzo WebGL, posproceso y resolución adaptativa. */
export class View {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  private composer: EffectComposer | null = null;
  private pass: RenderPass | null = null;
  private shade: OcclusionPass | null = null;
  private grade: { value: number } | null = null;
  private quality: Quality | null = null;
  private scale = 1;
  private readonly pace = new Pace();
  private w = 1;
  private h = 1;

  constructor(canvas: HTMLCanvasElement, private readonly s: Settings) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.info.autoReset = false;
  }

  get ratio(): number {
    const cap = this.quality === 'alta' ? 1.5 : this.quality === 'media' ? 1 : 0.75;
    return Math.min(devicePixelRatio, cap) * this.scale;
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.apply();
  }

  /** Reconstruye la cadena de imagen si cambió la calidad. */
  configure(cam: FollowCamera): void {
    if (this.quality !== this.s.quality) {
      this.quality = this.s.quality;
      this.scale = 1;
      this.pace.reset();
      this.composer?.dispose();
      this.shade?.dispose();
      this.composer = this.shade = this.grade = null;
      if (this.quality !== 'baja') {
        const top = this.quality === 'alta';
        const target = top ? deepTarget(4) : new WebGLRenderTarget(4, 4, { type: HalfFloatType });
        const c = new EffectComposer(this.renderer, target);
        c.addPass((this.pass = new RenderPass(this.scene, cam.cam)));
        // Antes del resplandor: así la sombra de un rincón no apaga la luz que lo cruza.
        if (top) c.addPass((this.shade = new OcclusionPass()));
        const bloom = new UnrealBloomPass(new Vector2(4, 4), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
        // Resplandece lo que arde (magia, bronce caliente, impactos), y no la ropa clara ni la piedra, que
        // con toda la luz encima apenas pasan de 1. El color cuenta algo: un coral vivo no es un gris.
        const pick = bloom.materialHighPassFilter;
        pick.fragmentShader = pick.fragmentShader.replace('luminance( texel.xyz )', 'mix( luminance( texel.xyz ), max( texel.r, max( texel.g, texel.b ) ), 0.15 )');
        pick.uniforms['smoothWidth']!.value = BLOOM.soft;
        // Medio tamaño: a la vista es igual y cuesta una cuarta parte.
        const size = bloom.setSize.bind(bloom);
        bloom.setSize = (x, y) => size(x / 2, y / 2);
        c.addPass(bloom);
        const out = new OutputPass();
        this.grade = graded(out);
        c.addPass(out);
        this.composer = c;
      }
    }
    this.apply();
  }

  private apply(): void {
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(this.w, this.h, false);
    this.composer?.setPixelRatio(this.ratio);
    this.composer?.setSize(this.w, this.h);
  }

  /** Si el equipo se queda corto de forma sostenida, se va primero la oclusión y luego baja la resolución: nunca la fluidez. Si luego va sobrado, vuelve. */
  watch(frameMs: number): void {
    if (!this.s.adaptive || !this.pace.tick(frameMs, this.shade ? SCALES.length : SCALES.length - 1)) return;
    const { level } = this.pace;
    if (this.shade) this.shade.enabled = level === 0;
    const scale = SCALES[this.shade ? Math.max(0, level - 1) : level]!;
    if (scale === this.scale) return;
    this.scale = scale;
    this.apply();
  }

  /** Una foto cuadrada de una escena, de `px` de lado y con el fondo transparente. */
  snapshot(scene: Scene, cam: Camera, px: number): HTMLCanvasElement {
    const { renderer } = this;
    renderer.setPixelRatio(1);
    renderer.setSize(px, px, false);
    // El lienzo es opaco: lo que cambia entre un fondo negro y otro blanco es lo que no tapa nadie.
    const was = scene.background;
    const take = (level: number): ImageData => {
      scene.background = new Color().setScalar(level);
      renderer.render(scene, cam);
      const c = document.createElement('canvas');
      c.width = c.height = px;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(renderer.domElement, 0, 0);
      return g.getImageData(0, 0, px, px);
    };
    const [dark, light] = [take(0), take(1)];
    scene.background = was;
    this.apply();
    const span = Math.max(1, light.data[0]! - dark.data[0]!);
    for (let i = 0; i < dark.data.length; i += 4) {
      const a = 1 - Math.min(1, Math.max(0, (light.data[i]! - dark.data[i]!) / span));
      dark.data[i + 3] = Math.round(a * 255);
    }
    const out = document.createElement('canvas');
    out.width = out.height = px;
    out.getContext('2d')!.putImageData(dark, 0, 0);
    return out;
  }

  /** Dibuja la partida o, si se indica, otra escena con la misma cadena de imagen. */
  render(cam: Camera, scene: Scene = this.scene): void {
    this.renderer.info.reset();
    if (this.composer) {
      this.pass!.scene = scene;
      this.pass!.camera = cam;
      if (this.shade) this.shade.camera = cam as PerspectiveCamera;
      // Los colores del menú están medidos para salir tal cual.
      this.grade!.value = scene === this.scene ? 1 : 0;
      this.composer.render();
    } else this.renderer.render(scene, cam);
  }
}
