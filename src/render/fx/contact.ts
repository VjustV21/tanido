import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type Object3D } from 'three';
import type { Physics } from '../../sim/physics';

const UP = new Vector3(0, 1, 0);
/** Más alto que esto sobre el suelo ya no hay contacto que marcar. */
const FAR = 2.6;

/**
 * Sombra de contacto: una mancha blanda bajo cada pie y cada cuerpo, más honda y pequeña cuanto más cerca
 * del suelo. La del sol dice por dónde viene la luz; esta, que alguien pesa. Una sola llamada para todas.
 */
export class ContactShadows {
  private readonly mesh: InstancedMesh;
  private readonly dark: InstancedBufferAttribute;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  private n = 0;

  constructor(scene: Object3D, private readonly cap: number) {
    const geo = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    geo.setAttribute('iDark', (this.dark = new InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(DynamicDrawUsage) as InstancedBufferAttribute));
    const mat = new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'attribute float iDark; varying vec2 vP; varying float vD; void main(){ vP = position.xz; vD = iDark; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vP; varying float vD; void main(){ float k = max(0.0, 1.0 - dot(vP, vP)); gl_FragColor = vec4(0.012, 0.008, 0.03, vD * k * (0.35 + 0.65 * k)); }',
    });
    this.mesh = new InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    // Encima del suelo y debajo de cualquier efecto.
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  /** `up`: metros entre el suelo y lo que lo tapa. `rx` y `rz`, medidas de la mancha a ras de suelo. */
  push(x: number, floor: number, z: number, up: number, rx: number, rz: number, yaw: number, dark: number): void {
    const k = 1 - Math.max(0, up) / FAR;
    if (k <= 0 || this.n >= this.cap) return;
    // Al alejarse se abre y se aclara.
    const wide = 1 + (1 - k) * 0.7;
    this.mesh.setMatrixAt(this.n, this.m.compose(this.p.set(x, floor + 0.012, z), this.q.setFromAxisAngle(UP, yaw), this.s.set(rx * wide, 1, rz * wide)));
    this.dark.setX(this.n++, dark * k * k * k);
  }
  /** El suelo bajo un punto, o `null` si no lo hay cerca. */
  static floor(physics: Physics, x: number, y: number, z: number): number | null {
    const hit = physics.raycast(x, y + 0.3, z, 0, -1, 0, FAR + 0.3);
    return hit && y + 0.3 - hit.dist;
  }

  flush(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = this.dark.needsUpdate = this.n > 0;
    this.n = 0;
  }
}
