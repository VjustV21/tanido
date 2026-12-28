import { AdditiveBlending, Color, Matrix4, Mesh, MeshBasicMaterial, SkinnedMesh, Vector3, type Object3D } from 'three';
import { OSO } from '../../../sim/combat/oso';
import { sculptPose, type BodyRig } from '../../bodyRig';
import { Clay, ball, cord, type Skin } from '../../clay';
import { SkinnedBody } from '../../skinned';
import { SKELETON } from './body';

const FUR = new Color(0.62, 0.62, 0.62);
const CLAW = new Color(2.2, 2.2, 2.2);
const { upper, fore, shin } = SKELETON;

/** Un oso sobre los huesos de Pano: lomo, cruz, hocico y zarpas con uñas. */
function bearSkin(): Skin {
  const clay = new Clay(sculptPose(SKELETON));
  const sides = ['R', 'L'] as const;
  clay.add({
    cell: 0.034, blend: 0.09, grip: 0.05,
    lumps: [
      ball('pelvis', [0, -0.02, -0.02], [0.37, 0.33, 0.33], FUR),
      ball('chest', [0, 0.27, -0.03], [0.43, 0.4, 0.35], FUR),
      ball('chest', [0, 0.5, -0.17], [0.33, 0.24, 0.25], FUR),
      ball('head', [0, 0.1, 0.01], [0.215, 0.195, 0.2], FUR),
      cord('head', [[0, 0.06, 0.13, 0.115], [0, 0.03, 0.33, 0.078]], FUR, { k: 0.06 }),
      ball('head', [0.15, 0.27, -0.03], [0.07, 0.075, 0.045], FUR, { k: 0.03 }),
      ball('head', [-0.15, 0.27, -0.03], [0.07, 0.075, 0.045], FUR, { k: 0.03 }),
      ...sides.flatMap((n) => [
        cord(`uarm${n}`, [[0, 0, 0, 0.175], [0, -upper, 0, 0.15]], FUR),
        cord(`farm${n}`, [[0, 0, 0, 0.155], [0, -fore, 0, 0.14]], FUR),
        ball(`palm${n}`, [0, -fore - 0.05, 0.01], [0.155, 0.12, 0.15], FUR),
      ]),
      ...['', ':1'].flatMap((t) => [
        cord(`thigh${t}`, [[0, 0, 0, 0.19], [0, -SKELETON.thigh, 0, 0.155]], FUR),
        cord(`shin${t}`, [[0, 0, 0, 0.15], [0, -shin + 0.03, 0, 0.125]], FUR),
        ball(`boot${t}`, [0, 0.02, 0.07], [0.135, 0.085, 0.21], FUR),
      ]),
    ],
  });
  // Las uñas, aparte: finas, curvas hacia dentro y más claras que el pelo.
  for (const n of sides) {
    clay.add({
      cell: 0.014, blend: 0.004,
      lumps: [-2, -1, 0, 1, 2].map((i) => cord(`palm${n}`, [[i * 0.052, -fore - 0.11, 0.05, 0.022], [i * 0.058, -fore - 0.2, 0.05, 0.016], [i * 0.058, -fore - 0.27, 0.0, 0.004]], CLAW)),
    });
  }
  return clay.build();
}
let skin: Skin | null = null;

/** Luz que solo se ve de canto: el cuerpo de Pano y los avisos de los enemigos siguen a la vista. */
function spirit(uniforms: { uK: { value: number }; uT: { value: number } }): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false, vertexColors: true, fog: false });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vN; varying vec3 vP; varying float vY; varying vec3 vF;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvN = normalize(transformedNormal); vP = -mvPosition.xyz; vY = (modelMatrix * vec4(transformed, 1.0)).y; vF = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uK; uniform float uT; varying vec3 vN; varying vec3 vP; varying float vY; varying vec3 vF;')
      .replace('#include <opaque_fragment>', `
        float edge = pow(1.0 - abs(dot(normalize(vN), normalize(vP))), 2.4);
        float flow = 0.75 + 0.25 * sin(vY * 13.0 - uT * 5.0) * sin(vY * 5.0 + uT * 2.3);
        // Mechones: vetas largas de arriba abajo, pegadas al cuerpo.
        float lock = sin(vF.x * 47.0 + sin(vF.y * 11.0) * 2.2) + sin(vF.z * 43.0 + sin(vF.y * 9.0 + 1.7) * 2.4) + 0.6 * sin((vF.x - vF.z) * 91.0 + sin(vF.y * 17.0) * 2.0);
        float fur = 0.55 + 0.75 * smoothstep(-0.9, 1.9, lock);
        float bright = max(vColor.r - 1.0, 0.0);
        float close = smoothstep(1.2, 3.2, length(vP));
        vec3 blue = mix(vec3(0.03, 0.12, 0.7), vec3(0.16, 0.42, 1.25), edge);
        outgoingLight = (blue * (0.3 + edge * 1.05) * flow * fur + vec3(0.55, 0.7, 1.0) * bright * 0.5) * uK * (0.35 + 0.65 * close);
        #include <opaque_fragment>`);
  };
  return m;
}

/** El oso espectral: los mismos huesos de Pano, agrandados desde los pies. Copia lo que él haga. */
export class SpiritBear {
  private readonly body: SkinnedBody;
  private readonly depth: Mesh;
  private readonly uniforms = { uK: { value: 0 }, uT: { value: 0 } };
  private readonly grow = new Matrix4();
  private readonly at = new Matrix4();
  private readonly v = new Vector3();
  /** El primer cuadro se dibuja a oscuras: compila lo suyo al entrar, no en pleno rugido. */
  private warm = true;
  /** De 0 a 1, cuánto está. */
  k = 0;

  constructor(scene: Object3D) {
    skin ??= bearSkin();
    this.body = new SkinnedBody(scene, skin, 0, spirit(this.uniforms));
    const { mesh } = this.body;
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.renderOrder = 7;
    // Primero solo profundidad: así no se transparenta a sí mismo y se ve un oso, no sus tripas.
    const depth = new SkinnedMesh(mesh.geometry, new MeshBasicMaterial({ colorWrite: false }));
    depth.bindMode = mesh.bindMode;
    depth.bind(mesh.skeleton, mesh.bindMatrix);
    depth.frustumCulled = false;
    depth.renderOrder = 6;
    // Va con lo transparente, después de todo lo opaco: no puede tapar a nadie.
    (depth.material as MeshBasicMaterial).transparent = true;
    scene.add(depth);
    this.depth = depth;
    this.show(false);
  }
  private show(on: boolean): void {
    this.body.mesh.visible = this.depth.visible = on;
  }

  update(rig: BodyRig, on: boolean, dt: number): void {
    this.k = Math.min(1, Math.max(0, this.k + (on ? dt / 0.35 : -dt / 0.4)));
    this.show(this.k > 0 || this.warm);
    if (this.k <= 0 && !this.warm) return;
    this.warm = false;
    this.uniforms.uK.value = this.k * this.k * (3 - 2 * this.k);
    this.uniforms.uT.value += dt;
    // Crece desde los pies de Pano; al irse, se deshace hacia arriba.
    const s = OSO.reach * (on ? 0.7 + 0.3 * this.k : 1 + (1 - this.k) * 0.18);
    const { root } = rig;
    this.grow.makeTranslation(root.x, root.y, root.z).scale(this.v.setScalar(s)).multiply(this.at.makeTranslation(-root.x, -root.y, -root.z));
    rig.lend((part, m) => void this.body.place(part, this.at.multiplyMatrices(this.grow, m)));
    this.body.flush({ r: 0, g: 0, b: 0, boost: 0 });
  }
}
