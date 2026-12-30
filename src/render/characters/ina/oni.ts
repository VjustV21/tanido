import { BufferAttribute, Color, Matrix4, Mesh, MeshBasicMaterial, SkinnedMesh, Vector2, Vector3, Vector4, type BufferGeometry, type Camera, type Object3D } from 'three';
import { clamp, damp, dampAngle, distXZ, lerp } from '../../../core/math';
import { FRENETISMO } from '../../../sim/combat/frenetismo';
import type { Player } from '../../../sim/player/player';
import { boneMatrix, solveTwoBone } from '../../anim/ik';
import { Clay, ball, cord, trunk, type Lump, type Skin } from '../../clay';
import type { Strips } from '../../fx/strips';
import { cached } from '../../geo';
import type { PerformerFrame } from '../../performer';
import { SkinnedBody } from '../../skinned';
import { PENULTIMA, ULTIMA, buildParts } from './parts';
import type { InaRig } from './rig';

type P3 = readonly [x: number, y: number, z: number];
/**
 * Lo que dice cada color al sombreador: rojo, arma; verde, plata encendida; azul, cuánto se mancha.
 * El violeta y la luz los pone él.
 */
const HIDE = new Color(0, 0, 1);
const FACE = new Color(0, 0, 0.62);
const MANE = new Color(0, 0.03, 0);
const HORN = (_x: number, y: number): Color => new Color(0, clamp((y - 0.32) * 2.6, 0.05, 1), 0);
const FANG = new Color(0, 1.1, 0);
const EYE = new Color(0, 2.6, 0);

/** Medidas, en metros y desde el suelo: hombros de arriba y de abajo, brazo y antebrazo. */
export const TALL = { tail: 1.6, waist: 1.76, chest: 2.34, head: 3.12 } as const;
export const ARMS = { up: [0.64, 0.52, -0.02], low: [0.53, 0.06, 0.02], upper: 0.62, fore: 0.6 } as const;
/** Cuánto más grandes que las de Ina son sus armas. */
export const [BLADE, GUN] = [1.7, 2];
/** Metros por detrás de Ina, lo deprisa que la sigue y que se gira. Al cortar se echa adelante, para llegar a donde llega ella. */
const FOLLOW = { back: 0.62, near: 0.3, move: 8, rush: 20, rise: 11, turn: 6 } as const;
/** Cuánto se ve: sin estorbar, con Ina detrás y pegado a la cámara. */
const VEIL = { clear: 0.9, behind: 0.68, close: 0.3, wide: 1.15 } as const;
/**
 * Ventanas: solo se aclara el trozo que tapa a Ina o un aviso de ataque; con la cámara a la
 * espalda, aclararlo entero lo borraba casi siempre. `to` es lo que queda en el centro.
 */
const WINDOW = { max: 6, ina: { to: 0.14, r: 0.8, tall: 1.2, y: 0.95 }, warning: { to: 0.08, r: 0.85, tall: 1.15 }, speed: 16 } as const;

/** Orden de los brazos: arriba derecha e izquierda, abajo derecha e izquierda. */
export const LIMBS = [['UR', -1, ARMS.up], ['UL', 1, ARMS.up], ['LR', -1, ARMS.low], ['LL', 1, ARMS.low]] as const;

function bind(): Map<string, Matrix4> {
  const out = new Map<string, Matrix4>([
    ['tail', new Matrix4().makeTranslation(0, TALL.tail, 0)], ['waist', new Matrix4().makeTranslation(0, TALL.waist, 0)],
    ['chest', new Matrix4().makeTranslation(0, TALL.chest, 0)], ['head', new Matrix4().makeTranslation(0, TALL.head, 0.12)],
  ]);
  for (const [n, s, [x, y, z]] of LIMBS) {
    const dir = new Vector3(s, n[0] === 'U' ? 0.12 : -0.55, 0).normalize();
    const front = new Vector3(0, 0.3, 1);
    const a = new Vector3(s * x, TALL.chest + y, z);
    const b = a.clone().addScaledVector(dir, ARMS.upper);
    const c = b.clone().addScaledVector(dir, ARMS.fore);
    out.set(`arm${n}`, boneMatrix(a, b, front, new Matrix4()));
    out.set(`fore${n}`, boneMatrix(b, c, front, new Matrix4()));
    // La mano, aparte: su eje es el de lo que empuña.
    out.set(`hand${n}`, new Matrix4().setPosition(c));
  }
  return out;
}

/** Un arma de Ina, más grande y de luz. */
function weapon(g: BufferGeometry, size: number): BufferGeometry {
  const out = g.clone().scale(size, size, size);
  const c = out.getAttribute('color') as BufferAttribute;
  for (let i = 0; i < c.count; i++) c.setXYZ(i, 1, Math.min(1, (c.getX(i) + c.getY(i) + c.getZ(i)) / 2.1), 0);
  return out;
}

/** Torso enorme que acaba en jirón, dos cuernos, colmillos, melena y cuatro brazos. */
export function oniSkin(): Skin {
  const clay = new Clay(bind());
  const both = [-1, 1] as const;
  const limbs = LIMBS.flatMap(([n, s]): Lump[] => {
    const up = n[0] === 'U';
    const k = up ? 1 : 0.86;
    const { upper, fore } = ARMS;
    return [
      ball(`arm${n}`, [s * 0.01, -0.03, 0], [0.225 * k, 0.24 * k, 0.215 * k], HIDE),
      cord(`arm${n}`, [[0, -0.1, 0, 0.165 * k], [0, -upper * 0.55, 0.035, 0.172 * k], [0, -upper, 0, 0.112 * k]], HIDE),
      cord(`fore${n}`, [[0, 0, 0, 0.115 * k], [0, -fore * 0.3, -0.01, 0.142 * k], [0, -fore * 0.95, 0, 0.078 * k]], HIDE),
      // Un espolón en cada codo.
      cord(`fore${n}`, [[0, 0.02, -0.08, 0.05], [0, 0.07, -0.2, 0.008]], HIDE, { k: 0.04 }),
    ];
  });
  clay.add({
    cell: 0.05, blend: 0.075, grip: 0.06,
    lumps: [
      cord('tail', [[0, 0.1, 0, 0.23], [0, -0.16, 0.05, 0.15], [0.02, -0.38, 0.2, 0.075], [0, -0.52, 0.42, 0.012]], HIDE),
      trunk('waist', [{ y: -0.16, rx: 0.27, rz: 0.21 }, { y: 0.08, rx: 0.33, rz: 0.24 }, { y: 0.34, rx: 0.44, rz: 0.29 }], HIDE, { square: 0.9 }),
      ball('chest', [0, 0.22, 0], [0.6, 0.42, 0.33], HIDE),
      ball('chest', [0, 0.5, -0.06], [0.42, 0.2, 0.24], HIDE),
      ...both.flatMap((s) => [
        ball('chest', [s * 0.26, 0.27, 0.22], [0.27, 0.19, 0.15], HIDE, { k: 0.035 }),
        ball('chest', [s * 0.37, -0.02, -0.09], [0.23, 0.42, 0.22], HIDE),
        ball('chest', [s * 0.27, 0.32, -0.24], [0.22, 0.26, 0.13], HIDE, { k: 0.04 }),
        ball('chest', [s * 0.26, 0.55, -0.05], [0.27, 0.16, 0.19], HIDE),
        ...[0, 1, 2].map((i) => ball('waist', [s * 0.1, 0.02 + i * 0.13, 0.2 + i * 0.03], [0.1, 0.065, 0.07], HIDE, { k: 0.022 })),
      ]),
      ball('head', [0, -0.16, -0.08], [0.2, 0.2, 0.19], HIDE),
      ...limbs,
    ],
    carve: [{ ...cord('chest', [[0, 0.58, -0.34, 0.035], [0, 0.2, -0.375, 0.045], [0, -0.25, -0.33, 0.035]], HIDE), color: HIDE }],
  });
  clay.add({
    cell: 0.023, blend: 0.03, grip: 0.03,
    lumps: [
      ball('head', [0, 0.1, 0], [0.19, 0.21, 0.2], FACE),
      ball('head', [0, -0.05, 0.1], [0.155, 0.11, 0.14], FACE),
      cord('head', [[-0.16, 0.18, 0.13, 0.036], [-0.06, 0.135, 0.205, 0.042], [0, 0.12, 0.2, 0.03], [0.06, 0.135, 0.205, 0.042], [0.16, 0.18, 0.13, 0.036]], FACE, { k: 0.016 }),
      ball('head', [0, 0.05, 0.225], [0.05, 0.045, 0.05], FACE, { k: 0.018 }),
      ...both.flatMap((s) => [
        ball('head', [s * 0.11, 0.03, 0.15], [0.065, 0.05, 0.06], FACE, { k: 0.02 }),
        cord('head', [[s * 0.18, 0.1, 0, 0.045], [s * 0.3, 0.2, -0.06, 0.008]], FACE, { k: 0.02 }),
      ]),
      cord('head', [[-0.1, -0.045, 0.2, 0.018], [0, -0.035, 0.245, 0.02], [0.1, -0.045, 0.2, 0.018]], FACE, { k: 0.012 }),
    ],
    carve: [{ ...cord('head', [[-0.1, -0.005, 0.225, 0.012], [0, 0.005, 0.27, 0.014], [0.1, -0.005, 0.225, 0.012]], MANE), color: MANE }],
  });
  // Melena: mechones que nacen en la coronilla y caen sobre la espalda.
  clay.add({
    cell: 0.034, blend: 0.02,
    lumps: Array.from({ length: 13 }, (_, i): Lump => {
      const a = (i / 12 - 0.5) * 3.5;
      const [x, z] = [Math.sin(a), -Math.cos(a)];
      const l = 0.42 + ((i * 5) % 4) * 0.07;
      return cord('head', [[x * 0.1, 0.27, z * 0.1, 0.06], [x * 0.24, 0.2, z * 0.24, 0.062], [x * 0.33, 0.02, z * 0.33, 0.045], [x * 0.4, 0.2 - l, z * 0.42, 0.006]], MANE);
    }),
  });
  clay.add({
    cell: 0.019, blend: 0.006,
    lumps: both.flatMap((s) => [
      cord('head', [[s * 0.09, 0.22, 0.1, 0.06], [s * 0.22, 0.34, 0.13, 0.05], [s * 0.31, 0.52, 0.1, 0.034], [s * 0.27, 0.74, 0.02, 0.004]], HORN),
      cord('head', [[s * 0.065, -0.045, 0.225, 0.021], [s * 0.078, 0.02, 0.262, 0.016], [s * 0.085, 0.085, 0.262, 0.003]], FANG),
      cord('head', [[s * 0.03, -0.005, 0.25, 0.012], [s * 0.032, -0.05, 0.268, 0.003]], FANG),
      ball('head', [s * 0.075, 0.095, 0.185], [0.034, 0.018, 0.024], EYE, { turn: s * 0.35 }),
    ]),
  });
  // Puños cerrados alrededor de cada empuñadura.
  for (const [n, s] of LIMBS) {
    clay.add({
      cell: 0.026, blend: 0.012, grip: 0.02,
      lumps: [
        ball(`hand${n}`, [s * 0.03, 0, -0.03], [0.085, 0.115, 0.09], HIDE),
        ...[-0.075, -0.025, 0.025, 0.075].map((y) => cord(`hand${n}`, [0.2, 1.1, 2, 2.9, 3.7].map((a) => [Math.cos(a) * 0.066 * s, y, Math.sin(a) * 0.066, 0.031] as const), HIDE)),
      ],
    });
  }
  const { katana, revolver, tambor } = cached('ina', buildParts) as Record<string, BufferGeometry>;
  for (const n of ['UR', 'UL']) clay.pin(`hand${n}`, weapon(katana!, BLADE));
  for (const n of ['LR', 'LL']) clay.pin(`hand${n}`, weapon(revolver!, GUN)).pin(`hand${n}`, weapon(tambor!, GUN).translate(0, DRUM_AT[0] * GUN, DRUM_AT[1] * GUN));
  return clay.build();
}
const DRUM_AT = [0.088, ULTIMA.axis - 0.008] as const;
let skin: Skin | null = null;
/** Un cuerpo de Oni nuevo, sin ventanas: para cuando no va a la espalda de nadie. */
export function oniBody(scene: Object3D): { body: SkinnedBody; k: { value: number }; t: { value: number }; hit: { value: number }; show(on: boolean): void } {
  skin ??= oniSkin();
  const [k, t, hit] = [{ value: 0 }, { value: 0 }, { value: 0 }];
  const uWin = { value: Array.from({ length: WINDOW.max }, () => new Vector4(0, 0, 0, 1)) };
  const uForm = { value: Array.from({ length: WINDOW.max }, () => new Vector2(1, 1)) };
  const body = new SkinnedBody(scene, skin, 0, spectre({ uK: k, uT: t, uVeil: { value: 1.12 }, uWin, uForm, uHit: hit }));
  body.mesh.castShadow = body.mesh.receiveShadow = false;
  body.mesh.renderOrder = 6;
  const depth = solid(scene, body, 5);
  return { body, k, t, hit, show: (on) => void (body.mesh.visible = depth.visible = on) };
}
/** Primero solo profundidad: no se transparenta a sí mismo. */
function solid(scene: Object3D, { mesh }: SkinnedBody, order: number): SkinnedMesh {
  const depth = new SkinnedMesh(mesh.geometry, new MeshBasicMaterial({ colorWrite: false, transparent: true }));
  depth.bindMode = mesh.bindMode;
  depth.bind(mesh.skeleton, mesh.bindMatrix);
  depth.frustumCulled = false;
  depth.renderOrder = order;
  scene.add(depth);
  return depth;
}

/** Violeta casi negro con manchas de tigre de plata encendida. Se deshace por abajo. */
function spectre(uniforms: Record<string, { value: unknown }>): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true, fog: false });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vN; varying vec3 vP; varying vec3 vF;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvN = normalize(transformedNormal); vP = -mvPosition.xyz; vF = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uHit; uniform float uK; uniform float uT; uniform float uVeil; uniform vec4 uWin[${WINDOW.max}]; uniform vec2 uForm[${WINDOW.max}]; varying vec3 vN; varying vec3 vP; varying vec3 vF;
// Lo que deja ver de lo que tiene detrás: uWin es el sitio y lo que queda en el centro; uForm, su ancho y su alto.
float windows() {
  float far = length(vP);
  vec3 ray = -vP / far;
  float k = 1.0;
  for (int i = 0; i < ${WINDOW.max}; i++) {
    if (uWin[i].w > 0.99) continue;
    vec3 c = (viewMatrix * vec4(uWin[i].xyz, 1.0)).xyz;
    if (length(c) < far - 0.1) continue;
    vec3 off = transpose(mat3(viewMatrix)) * (c - ray * dot(c, ray));
    k = min(k, mix(uWin[i].w, 1.0, smoothstep(0.55, 1.15, length(off / vec3(uForm[i].x, uForm[i].y, uForm[i].x)))));
  }
  return k;
}
// Manchas alargadas que rodean torso y brazos, partidas a trechos.
float tiger(vec3 p) {
  vec3 w = p + 0.06 * vec3(sin(p.y * 9.0 + p.z * 7.0), sin(p.x * 8.0 + p.z * 6.0), sin(p.y * 11.0 + p.x * 5.0));
  float x = abs(w.x);
  float body = w.y * 35.0 - x * 13.0;
  float limb = x * 38.0 + w.y * 9.0;
  float band = mix(sin(body), sin(limb), smoothstep(0.66, 0.8, x));
  float gap = sin(w.z * 13.0 + w.x * 9.0 + 0.8) * sin(w.y * 9.0 - w.x * 13.0 + w.z * 6.0);
  return smoothstep(0.55, 0.68, band * 0.66 + gap * 0.52);
}`)
      .replace('#include <opaque_fragment>', `
        vec3 n = normalize(vN);
        float edge = pow(1.0 - abs(dot(n, normalize(vP))), 2.2);
        float lit = 0.4 + 0.6 * max(0.0, dot(n, normalize(vec3(0.25, 0.85, 0.45))));
        float steel = step(0.4, vColor.r);
        float spot = tiger(vF) * smoothstep(0.25, 0.75, vColor.b);
        float beat = 0.9 + 0.1 * sin(uT * 4.0 + vF.y * 5.0);
        vec3 hide = vec3(0.05, 0.014, 0.15) * lit + vec3(0.36, 0.13, 1.05) * edge * 0.75;
        vec3 silver = vec3(1.02, 1.04, 1.3) * (0.62 + 0.5 * lit) * beat;
        vec3 iron = mix(vec3(0.09, 0.035, 0.26), vec3(0.86, 0.86, 1.2), vColor.g * vColor.g) * (0.5 + 0.6 * lit) + vec3(0.4, 0.18, 1.1) * edge * 0.6;
        outgoingLight = mix(mix(hide, silver, spot) + silver * vColor.g * (1.0 - steel), iron, steel);
        outgoingLight += vec3(1.0, 0.9, 1.3) * uHit;
        // El jirón de abajo se deshace en lenguas que suben.
        float lick = 0.09 * sin(vF.x * 21.0 + uT * 3.0) + 0.06 * sin(vF.z * 27.0 - uT * 4.3) + 0.05 * sin(vF.y * 30.0 + uT * 6.0);
        float whole = smoothstep(1.2, 1.72, vF.y + lick * (1.0 - steel));
        float near = smoothstep(0.9, 2.6, length(vP));
        diffuseColor.a = uK * uVeil * windows() * mix(0.25, 1.0, near) * whole * mix(0.86 + 0.14 * edge, 1.0, max(spot, steel));
        #include <opaque_fragment>`);
  };
  return m;
}

/** Dónde está una mano y hacia dónde apunta lo que lleva, desde el suelo del Oni. Lado derecho; el izquierdo, en espejo. */
interface Key {
  at: P3;
  dir: P3;
}
const REST: Key = { at: [-1.02, 2.74, 0.42], dir: [-0.34, 0.9, 0.22] };
/** Los tajos: preparación, contacto y salida. */
const CUTS: readonly (readonly [Key, Key, Key])[] = [
  [{ at: [-0.98, 3.48, -0.12], dir: [-0.3, 0.6, -0.74] }, { at: [-0.2, 2.25, 1.02], dir: [0.18, -0.34, 0.92] }, { at: [0.36, 1.86, 0.78], dir: [0.82, -0.5, 0.28] }],
  [{ at: [-1.3, 2.62, -0.18], dir: [-0.8, 0.12, -0.58] }, { at: [-0.3, 2.2, 1.05], dir: [0.05, -0.12, 1] }, { at: [0.42, 2.26, 0.72], dir: [0.94, 0.02, 0.3] }],
];
/** Segundos de cada tramo. El contacto llega a los 0,15 s del corte de Ina. */
const SWING = { wind: 0.085, hit: FRENETISMO.blades.delay / 1000, out: 0.22, hold: 0.32, back: 0.62 } as const;
const AIM: P3 = [-1, 2.05, 0.42];
/** El final: los cuatro arriba, y todo abajo a la vez. */
const STRIKE = FRENETISMO.finale.strike / 1000;

interface Arm {
  at: Vector3;
  dir: Vector3;
  from: { at: Vector3; dir: Vector3 };
  /** Segundos desde que empezó el tajo o el retroceso. */
  t: number;
  cut: number;
}
const [TRAIL, FINE] = [9, 5];

/** El Oni: cuatro brazos con las armas de Ina, a su espalda. Solo lee; quien pega es la simulación. */
export class SpiritOni {
  private readonly body: SkinnedBody;
  private readonly depth: Mesh;
  private readonly uniforms = {
    uK: { value: 0 }, uT: { value: 0 }, uVeil: { value: 1 }, uHit: { value: 0 },
    uWin: { value: Array.from({ length: WINDOW.max }, () => new Vector4(0, 0, 0, 1)) },
    uForm: { value: Array.from({ length: WINDOW.max }, () => new Vector2(1, 1)) },
  };
  /** Quién ocupa cada ventana y si hace falta ahora. La primera es de Ina. */
  private readonly holes = Array.from({ length: WINDOW.max }, () => ({ of: null as object | null, k: 0, wanted: false }));
  /** El primer cuadro se dibuja a oscuras: compila lo suyo al entrar, no en plena aparición. */
  private warm = true;
  private readonly pos = new Vector3();
  private yaw = 0;
  /** De 0 a 1, cuánto está. */
  k = 0;
  private veil = 1;
  private next = 0;
  private aimYaw = 0;
  private aimUp = 0;
  private twist = 0;
  private readonly arms: Arm[] = LIMBS.map(() => ({ at: new Vector3(), dir: new Vector3(0, 1, 0), from: { at: new Vector3(), dir: new Vector3() }, t: 9, cut: 0 }));
  /** Boca de cada revólver y rastro de cada hoja, en el mundo. */
  readonly muzzles = [new Vector3(), new Vector3()] as const;
  readonly barrels = [new Vector3(0, 0, 1), new Vector3(0, 0, 1)] as const;
  private readonly tips = [0, 1].map(() => Array.from({ length: TRAIL }, () => ({ tip: new Vector3(), mid: new Vector3() })));
  private readonly eye = new Vector3();
  private seen = false;
  private readonly root = new Matrix4();
  private readonly chest = new Matrix4();
  private readonly m = new Matrix4();
  private readonly w = new Matrix4();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly c = new Vector3();
  private readonly d = new Vector3();
  private readonly pole = new Vector3();

  constructor(scene: Object3D) {
    skin ??= oniSkin();
    this.body = new SkinnedBody(scene, skin, 0, spectre(this.uniforms));
    const { mesh } = this.body;
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.renderOrder = 8;
    mesh.onBeforeRender = (_r, _s, camera: Camera) => {
      this.eye.setFromMatrixPosition(camera.matrixWorld);
      this.seen = true;
    };
    // Primero solo profundidad, tras los destellos de los enemigos: no se transparenta a sí mismo ni los borra.
    this.depth = solid(scene, this.body, 7);
    this.show(false);
  }
  private show(on: boolean): void {
    this.body.mesh.visible = this.depth.visible = on;
  }

  /** Ina ha cortado: los dos de arriba lo repiten. */
  swing(): void {
    this.next = (this.next + 1) % CUTS.length;
    for (const i of [0, 1]) this.start(i, this.next);
  }
  private start(i: number, cut: number): void {
    const a = this.arms[i]!;
    a.from.at.copy(a.at);
    a.from.dir.copy(a.dir);
    a.t = 0;
    a.cut = cut;
  }
  /** Dispara el de abajo de ese lado. */
  recoil(side: 0 | 1, yaw: number): void {
    this.arms[2 + side]!.t = 0;
    this.aimYaw = yaw;
  }

  update(p: Player, rig: InaRig, on: boolean, f: PerformerFrame, strips: Strips, tones: { edge: Color; glow: Color }): void {
    const dt = f.sdt;
    const was = this.k;
    this.k = clamp(this.k + (on ? dt / 0.7 : -dt / 0.45), 0, 1);
    this.show(this.k > 0 || this.warm);
    if (this.k <= 0 && !this.warm) return;
    this.warm = false;
    const k = this.k * this.k * (3 - 2 * this.k);
    this.uniforms.uT.value += dt;
    const { root } = rig;
    const cutting = this.arms[0]!.t < SWING.out;
    const back = cutting ? FOLLOW.near : FOLLOW.back;
    const move = cutting ? FOLLOW.rush : FOLLOW.move;
    this.a.set(root.x - Math.sin(rig.yaw) * back, root.y, root.z - Math.cos(rig.yaw) * back);
    if (was <= 0) this.pos.copy(this.a), (this.yaw = this.aimYaw = rig.yaw), (this.veil = 1);
    this.pos.x = damp(this.pos.x, this.a.x, move, dt);
    this.pos.z = damp(this.pos.z, this.a.z, move, dt);
    this.pos.y = damp(this.pos.y, this.a.y, FOLLOW.rise, dt);
    this.yaw = dampAngle(this.yaw, rig.yaw, FOLLOW.turn, dt);
    this.uniforms.uK.value = k;
    this.veil = damp(this.veil, this.cover(rig), 9, dt);
    this.windows(p, rig, f, dt);
    this.uniforms.uVeil.value = this.veil;

    const T = this.uniforms.uT.value;
    const final = p.state === 'final' ? p.fsm.t / 60 : -1;
    // Sube desde la espalda de Ina; al irse, se deshace hacia arriba.
    const size = on ? 0.6 + 0.4 * k : 1 + (1 - k) * 0.14;
    const rise = (on ? (1 - k) * -0.75 : (1 - k) * 0.3) + Math.sin(T * 1.9) * 0.035;
    this.root.makeRotationY(this.yaw).scale(this.a.setScalar(size)).setPosition(this.pos.x, this.pos.y + rise, this.pos.z);
    this.gestures(final, dt, f, p);
    this.bones(T, final);
    this.trails(strips, k, tones, dt);
    this.body.flush({ r: 0, g: 0, b: 0, boost: 0 });
  }

  private cover({ root }: InaRig): number {
    if (!this.seen) return VEIL.clear;
    if (this.eye.distanceTo(this.a.copy(this.pos).setY(this.pos.y + 2.3)) < 2.4) return VEIL.close;
    return this.between(root.x, root.y + 1.1, root.z) ? VEIL.behind : VEIL.clear;
  }
  /** Abre una ventana delante de Ina y de cada aviso que tape. */
  private windows(p: Player, { root }: InaRig, { enemies = p.sim.enemies, drawn }: PerformerFrame, dt: number): void {
    const { holes } = this;
    for (const h of holes) h.wanted = false;
    this.open(0, p, root.x, root.y + WINDOW.ina.y, root.z, WINDOW.ina.r, WINDOW.ina.tall);
    const warn = (of: object, x: number, y: number, z: number, tall: number): void => {
      if (!this.seen || !this.between(x, y, z)) return;
      let at = holes.findIndex((h) => h.of === of);
      if (at < 0) at = holes.findIndex((h, i) => i > 0 && !h.wanted && h.k < 0.02);
      if (at > 0) this.open(at, of, x, y, z, WINDOW.warning.r, tall);
    };
    for (const e of enemies) {
      if (!e.alive || e.state !== 'ataque' || distXZ(e.pos, p.pos) > 14) continue;
      const at = drawn?.get(e.id) ?? e.pos;
      warn(e, at.x, at.y + e.height * 0.62, at.z, Math.max(WINDOW.warning.tall, e.height * 0.65));
    }
    for (const w of p.sim.projectiles.items) warn(w, w.pos.x, w.pos.y, w.pos.z, WINDOW.warning.r);
    holes.forEach((h, i) => {
      h.k = damp(h.k, h.wanted ? 1 : 0, WINDOW.speed, dt);
      this.uniforms.uWin.value[i]!.w = 1 - (1 - (i ? WINDOW.warning.to : WINDOW.ina.to)) * h.k;
      if (!h.wanted && h.k < 0.02) h.of = null;
    });
  }
  private open(i: number, of: object, x: number, y: number, z: number, r: number, tall: number): void {
    const h = this.holes[i]!;
    h.of = of;
    h.wanted = true;
    this.uniforms.uWin.value[i]!.set(x, y, z, this.uniforms.uWin.value[i]!.w);
    this.uniforms.uForm.value[i]!.set(r, tall);
  }
  /** ¿Pasa por el torso la línea que va de la cámara a ese punto? */
  private between(x: number, y: number, z: number): boolean {
    const { eye, pos } = this;
    const d = this.b.set(x, y, z).sub(eye);
    const len = d.length();
    d.divideScalar(len);
    const c = this.c.set(pos.x, pos.y + 2.35, pos.z).sub(eye);
    const along = c.dot(d);
    if (along < 0.2 || along > len - 0.2) return false;
    c.addScaledVector(d, -along);
    return Math.hypot(Math.hypot(c.x, c.z) / VEIL.wide, c.y / 1.25) < 1;
  }

  private gestures(final: number, dt: number, { enemies = [] }: PerformerFrame, p: Player): void {
    const key = (i: number, a: Key, b: Key, k: number): void => {
      const arm = this.arms[i]!;
      const s = i % 2 ? -1 : 1;
      arm.at.set(s * lerp(a.at[0], b.at[0], k), lerp(a.at[1], b.at[1], k), lerp(a.at[2], b.at[2], k));
      arm.dir.set(s * lerp(a.dir[0], b.dir[0], k), lerp(a.dir[1], b.dir[1], k), lerp(a.dir[2], b.dir[2], k)).normalize();
    };
    const ease = (v: number): number => ((v = clamp(v, 0, 1)), v * v * (3 - 2 * v));
    let twist = 0;
    for (const i of [0, 1]) {
      const arm = this.arms[i]!;
      let t = arm.t;
      if (final >= 0) {
        // Se arma despacio y descarga con el chasquido de la vaina.
        if (final < STRIKE - 0.07) arm.t = t = Math.min(SWING.wind, final * 0.4);
        else t = arm.t = SWING.wind + (final - STRIKE + 0.07) * ((SWING.hit - SWING.wind) / 0.07);
        if (final <= dt * 1.5) this.start(i, 0);
      } else arm.t += dt;
      const [wind, hit, out] = CUTS[arm.cut]!;
      if (t < SWING.wind) {
        const e = ease(t / SWING.wind);
        key(i, wind, wind, 0);
        arm.at.lerpVectors(arm.from.at, arm.at, e);
        arm.dir.lerpVectors(arm.from.dir, arm.dir, e).normalize();
        twist = e;
      } else if (t < SWING.hit) (key(i, wind, hit, ((t - SWING.wind) / (SWING.hit - SWING.wind)) ** 1.6), (twist = 1 - 2 * ease((t - SWING.wind) / (SWING.hit - SWING.wind))));
      else if (t < SWING.out) (key(i, hit, out, ease((t - SWING.hit) / (SWING.out - SWING.hit))), (twist = -1));
      else {
        const e = ease((t - SWING.hold) / (SWING.back - SWING.hold));
        key(i, out, REST, e);
        twist = e - 1;
      }
    }
    this.twist = damp(this.twist, final >= 0 ? 0 : twist * 0.12, 20, dt);

    // Los de abajo no pierden de vista al más cercano.
    let near: number = FRENETISMO.guns.range;
    let up = 0;
    for (const e of enemies) {
      const d = distXZ(e.pos, p.pos);
      if (!e.alive || !e.foe || d >= near) continue;
      near = d;
      this.aimYaw = dampAngle(this.aimYaw, Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z), 5, dt);
      up = Math.atan2(e.pos.y + e.height * 0.55 - this.pos.y - AIM[1], Math.max(1, d));
    }
    if (near === FRENETISMO.guns.range) this.aimYaw = dampAngle(this.aimYaw, this.yaw, 4, dt);
    this.aimUp = damp(this.aimUp, up, 8, dt);
    const az = clamp(Math.atan2(Math.sin(this.aimYaw - this.yaw), Math.cos(this.aimYaw - this.yaw)), -1.9, 1.9);
    for (const i of [2, 3]) {
      const arm = this.arms[i]!;
      const s = i % 2 ? -1 : 1;
      arm.t += dt;
      const kick = final >= STRIKE ? Math.exp(-(final - STRIKE) * 7) : Math.exp(-arm.t * 9);
      const lift = this.aimUp + kick * 0.75 + (final >= 0 && final < STRIKE ? 0.9 * ease(final / 0.3) : 0);
      arm.dir.set(Math.sin(az) * Math.cos(lift), Math.sin(lift), Math.cos(az) * Math.cos(lift));
      arm.at.set(s * AIM[0] + Math.sin(az) * 0.2, AIM[1] + kick * 0.12, AIM[2] + (Math.cos(az) - 1) * 0.25 - kick * 0.16);
    }
  }

  private bones(T: number, final: number): void {
    const breath = Math.sin(T * 2.3) * 0.012;
    const lean = final >= 0 ? (final < STRIKE ? -0.1 * Math.min(1, final * 3) : 0.2 * Math.exp(-(final - STRIKE) * 3)) : 0.06;
    const put = (n: string, m: Matrix4): void => void this.body.place(n, this.w.multiplyMatrices(this.root, m));
    put('tail', this.m.makeRotationZ(Math.sin(T * 1.7) * 0.07).setPosition(0, TALL.tail, 0));
    put('waist', this.m.makeRotationY(this.twist * 0.5).setPosition(0, TALL.waist, 0));
    this.chest.makeRotationY(this.twist).multiply(this.m.makeRotationX(lean)).setPosition(0, TALL.chest + breath, 0);
    put('chest', this.chest);
    this.a.set(0, TALL.head - TALL.chest, 0.12).applyMatrix4(this.chest);
    // La cabeza mira a donde apuntan los revólveres, sin partirse el cuello.
    const look = clamp(Math.atan2(Math.sin(this.aimYaw - this.yaw), Math.cos(this.aimYaw - this.yaw)), -0.7, 0.7);
    put('head', this.m.makeRotationY(look).multiply(this.w.makeRotationX(0.14 + breath * 3)).setPosition(this.a));
    LIMBS.forEach(([n, s, [x, y, z]], i) => {
      const arm = this.arms[i]!;
      const up = i < 2;
      const from = this.a.set(s * x, y, z).applyMatrix4(this.chest);
      const hand = this.b.copy(arm.at);
      const pole = this.pole.set(s * 0.75, up ? -0.55 : -0.7, -0.6).normalize();
      solveTwoBone(from, hand, ARMS.upper, ARMS.fore, pole, this.c);
      const front = this.d.copy(pole).negate();
      put(`arm${n}`, boneMatrix(from, this.c, front, this.m));
      put(`fore${n}`, boneMatrix(this.c, hand, front, this.m));
      // +Y, a lo largo del arma. El filo, hacia donde va el tajo; las miras, hacia arriba.
      const side = up ? front.set(-s * 0.5, -0.8, 0.5) : front.set(0, 1, 0);
      boneMatrix(hand, this.c.copy(hand).sub(arm.dir), side, this.m);
      put(`hand${n}`, this.m);
      this.w.multiplyMatrices(this.root, this.m);
      if (up) return;
      const g = i - 2;
      this.muzzles[g]!.set(0, ULTIMA.muzzle * GUN, ULTIMA.axis * GUN).applyMatrix4(this.w);
      this.barrels[g]!.setFromMatrixColumn(this.w, 1).normalize();
    });
  }

  /** Cada hoja deja una cinta mientras corta. */
  private trails(strips: Strips, k: number, { edge, glow }: { edge: Color; glow: Color }, dt: number): void {
    for (const i of [0, 1]) {
      const arm = this.arms[i]!;
      const l = this.tips[i]!;
      if (dt > 0) {
        const last = l.pop()!;
        l.unshift(last);
        this.a.copy(arm.at).applyMatrix4(this.root);
        this.b.copy(arm.dir).transformDirection(this.root);
        last.tip.copy(this.a).addScaledVector(this.b, PENULTIMA.tip * BLADE * 0.96);
        last.mid.copy(this.a).addScaledVector(this.b, PENULTIMA.tip * BLADE * 0.66);
      }
      const hot = arm.t < SWING.wind ? 0 : clamp(1 - (arm.t - SWING.out) / 0.1, 0, 1) * k;
      if (hot <= 0) continue;
      const n = Math.min(TRAIL, 2 + Math.floor((arm.t - SWING.wind) * 60));
      for (const [what, width, color] of [['mid', 0.3, glow], ['tip', 0.09, edge]] as const) {
        strips.begin();
        // Entre cuadro y cuadro la hoja recorre más de un metro: se redondea.
        for (let j = 0; j < (n - 1) * FINE; j++) {
          const q = Math.floor(j / FINE);
          const at = (o: number): Vector3 => l[clamp(q + o, 0, n - 1)]![what];
          const u = (j % FINE) / FINE;
          for (const x of ['x', 'y', 'z'] as const) {
            const [a, b, c, d] = [at(-1)[x], at(0)[x], at(1)[x], at(2)[x]];
            this.a[x] = b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
            this.c[x] = 0.5 * (c - a + u * (2 * (2 * a - 5 * b + 4 * c - d) + u * 3 * (3 * (b - c) + d - a)));
          }
          const k = j / ((n - 1) * FINE);
          strips.to(this.a, this.c, width * (1 - k * 0.6), color, hot * 0.75 * (1 - k));
        }
      }
    }
  }
}
