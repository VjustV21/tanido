import { AdditiveBlending, CylinderGeometry, DoubleSide, Matrix4, Mesh, Quaternion, ShaderMaterial, Vector3, type Object3D } from 'three';
import type { Vent } from '../../sim/level/types';
import type { RegionRun } from '../../sim/region';
import { Batches } from '../batch';
import { Geo } from '../geo';
import { stylized } from '../materials';
import { PAL } from '../palette';

/** Tiros de aire caliente: rejilla de bronce, columna de luz y pavesas que suben. Apagado, solo queda la rejilla. */
export class Drafts {
  private readonly parts: Batches<'grate' | 'ember'>;
  private readonly columns: { v: Vent; mesh: Mesh<CylinderGeometry, ShaderMaterial>; k: number }[];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  private last = 0;

  constructor(parent: Object3D, vents: readonly Vent[]) {
    const grate = new Geo().torus(1, 0.09, 20, PAL.bronze, { at: [0, 0.05, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 }).torus(0.6, 0.05, 16, PAL.bronzeDark, { at: [0, 0.04, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 });
    for (let i = 0; i < 6; i++) grate.box(0.07, 0.07, 1.96, PAL.bronzeDark, { at: [0, 0.03, 0], rot: [0, (i * Math.PI) / 6, 0], vary: 0.2 });
    this.parts = new Batches(parent, { grate: grate.build(), ember: new Geo().ico(0.055, 0, PAL.gold, { glow: 2.2 }).build() }, stylized({ instanced: true, rim: 0.2 }), 80, false);
    this.columns = vents.map((v) => {
      const h = v.top - v.y + 1.5;
      const mat = new ShaderMaterial({
        transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
        uniforms: { uNow: { value: 0 }, uK: { value: 0 } },
        vertexShader: 'varying vec2 vU; varying float vN; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
        fragmentShader: `uniform float uNow; uniform float uK; varying vec2 vU; varying float vN;
void main(){
  float wave = 0.5 + 0.5 * sin(vU.x * 25.13 + sin(vU.y * 9.0 - uNow * 5.0) * 1.4) * sin(vU.x * 12.57 - vU.y * 5.0 + uNow * 3.2);
  float a = (0.10 + 0.2 * wave) * smoothstep(0.0, 0.05, vU.y) * pow(1.0 - vU.y, 0.8) * vN;
  gl_FragColor = vec4(vec3(1.0, 0.6, 0.3) * a * uK, 1.0);
}`,
      });
      const mesh = new Mesh(new CylinderGeometry(v.r * 1.1, v.r * 0.92, h, 28, 1, true), mat);
      mesh.position.set(v.x, v.y + h / 2, v.z);
      parent.add(mesh);
      return { v, mesh, k: 0 };
    });
  }

  update(run: RegionRun, now: number): void {
    const dt = Math.min(0.1, Math.max(0, now - this.last));
    this.last = now;
    const { parts, m, q, p, s } = this;
    const at = run.sim.player.pos;
    for (const c of this.columns) {
      const { v } = c;
      c.k += ((run.lit(v) ? 1 : 0) - c.k) * Math.min(1, dt * 2.5);
      c.mesh.visible = c.k > 0.01;
      c.mesh.material.uniforms['uNow']!.value = now;
      c.mesh.material.uniforms['uK']!.value = c.k;
      if (Math.hypot(v.x - at.x, v.z - at.z) > 75) continue;
      parts.push('grate', m.compose(p.set(v.x, v.y, v.z), q.identity(), s.set(v.r, 1, v.r)));
      if (c.k < 0.05) continue;
      for (let i = 0; i < 18; i++) {
        const t = (now * (0.42 + (i % 5) * 0.05) + i * 0.137) % 1;
        const a = i * 2.4 + t * 5;
        const r = v.r * (0.25 + 0.6 * ((i * 0.37) % 1));
        parts.push('ember', m.compose(p.set(v.x + Math.sin(a) * r, v.y + t * (v.top - v.y + 1), v.z + Math.cos(a) * r), q.identity(), s.set(1, 1.8, 1).multiplyScalar(c.k * Math.sin(t * Math.PI) ** 0.5)));
      }
    }
    parts.flush();
  }
  dispose(): void {
    for (const c of this.columns) (c.mesh.geometry.dispose(), c.mesh.material.dispose());
  }
}
