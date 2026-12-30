import { AdditiveBlending, Euler, Matrix4, MeshBasicMaterial, Quaternion, Vector3, type BufferGeometry, type Color, type Object3D } from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import { ticks } from '../core/time';
import type { WeaponId } from '../sim/combat/types';
import type { Enemy } from '../sim/enemies/enemy';
import type { SimEvent } from '../sim/events';
import { SKIN } from '../sim/physics';
import type { Player } from '../sim/player/player';
import { boneMatrix, solveTwoBone } from './anim/ik';
import { STANCE, attackPhase, sampleClip, type Clip, type Pose, type PoseKey } from './anim/pose';
import { Fingers, digits } from './anim/fingers';
import { Blender, accent } from './anim/flow';
import { Footing, type Gait } from './anim/footing';
import { FACE_BONES, Face, type FaceDef } from './anim/face';
import { EVEN, Life, type Temper } from './anim/life';
import { Slack, type Give } from './anim/slack';
import { Batches, type Flash } from './batch';
import type { Effects } from './fx/effects';
import { wornMaterial } from './world/material';
import { cached } from './geo';
import type { Skin } from './clay';
import { SkinnedBody } from './skinned';

/** Medidas del esqueleto, en metros. La derecha es -X. */
export interface Skeleton {
  hip: number;
  shoulder: number;
  shoulderR: number;
  shoulderL: number;
  upper: number;
  fore: number;
  thigh: number;
  shin: number;
  /** Del centro a cada cadera. */
  hips?: number;
  /** De la línea de hombros a la base del cráneo: altura y adelanto. */
  neck?: readonly [y: number, z: number];
}
const NECK = [0.12, 0.01] as const;
export interface Panel {
  /** Rumbo del faldón alrededor de la cadera; 0 = delante. */
  phi: number;
  /** Pieza que lo dibuja. */
  part?: string;
}
export type Tint = readonly [r: number, g: number, b: number];

/** Lo que hace distinto a un cuerpo: se declara una vez y no cambia. */
export interface BodyDef {
  skeleton: Skeleton;
  /** Talla del cuerpo entero, con ropa y armas. Las medidas de `skeleton`, posturas y piezas son siempre a talla 1. */
  size?: number;
  /** Piezas sueltas: armas, adornos y, sin `skin`, el cuerpo entero. */
  parts: () => Record<string, BufferGeometry>;
  /** Cuerpo de una sola malla sobre los mismos huesos. */
  skin?: () => Skin;
  panels: readonly Panel[];
  clips: Readonly<Record<string, Clip>>;
  /** Copias que deja al esquivar y en los ataques de `ghostly`. */
  ghost: Tint;
  /** Luz que coge el cuerpo al cargar un golpe. */
  charged?: Tint;
  ghostly: readonly string[];
  /** Con él, los pies se plantan en el suelo y no patinan. Sin él, siguen la zancada de siempre. */
  gait?: Gait;
  /** Del tobillo a la suela, si la bota ya trae su caña. Sin él, plana se estira hasta cubrir el tobillo. */
  sole?: number;
  /** Del tobillo al talón y a la puntera, a lo largo del pie. */
  foot?: readonly [heel: number, toe: number];
  /** Flexión al caer: lo que baja la cadera, lo que tarda en volver y cuánto se dobla el tronco. */
  landing?: { drop: number; time: number; bow: number };
  /** Cómo se mueve entre postura y postura: peso, inercia, aliento. */
  temper?: Temper;
  /** Qué partes de la cara se mueven. Su piel debe traer los huesos de `faceBones`. */
  face?: FaceDef;
  /** Prendas anchas, por pieza: se quedan atrás y se hinchan. La pieza debe traer puntos `soft`. */
  loose?: Readonly<Record<string, Give>>;
  /**
   * Caída de los faldones: rigidez y freno del péndulo, viento que recogen, ángulo en reposo y cuánto
   * buscan la vertical cuando la cadera se inclina (negativo: se abren con ella). `legs`: grueso del muslo,
   * si la tela es larga y tiene que apoyarse en él en vez de dejarlo pasar.
   */
  drape?: { spring: number; damp: number; wind: number; rest: number; hang: number; waist: readonly [x: number, z: number]; legs?: number };
}
const FOOT = [-0.075, 0.18] as const;
/** Un paño largo: medio ancho, cuánto se curva hacia atrás por los lados y fondo de sus pliegues. */
const PLEAT = { half: 0.13, curve: 1.92, deep: 0.018 } as const;
/** Radianes que puede quedarse atrás un paño respecto al de al lado. */
const LAP = 0.07;
const LANDING = { drop: 0.22, time: 0.24, bow: 14 };
const DRAPE = { spring: 130, damp: 10.5, wind: 0.075, rest: 0.14, hang: -0.6, waist: [0.15, 0.12] } as const;

/** Lo que un arma necesita saber para colocarse, en espacio raíz salvo que se diga otra cosa. */
export interface ArmFrame {
  p: Player;
  t: number;
  dt: number;
  enemies: readonly Enemy[];
  drawn: ReadonlyMap<number, Vector3>;
  /** Agarre y dirección del arma de asta. */
  hand: Vector3;
  dir: Vector3;
}

/** Material de las copias: solo su color, sumado a lo que haya detrás. */
export function ghostMaterial(): MeshBasicMaterial {
  const add = new MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: AdditiveBlending, depthWrite: false });
  add.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 iFlash; varying vec3 vG;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = iFlash.rgb;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vG;')
      .replace('#include <opaque_fragment>', 'outgoingLight = vG;\n#include <opaque_fragment>');
  };
  return add;
}

/** Postura en que se modela un cuerpo: brazos y piernas abiertos, para que nada se toque. */
export function sculptPose({ shoulder, shoulderR, shoulderL, upper, fore, thigh, shin, hips = 0.095, neck = NECK }: Skeleton): Map<string, Matrix4> {
  const [chest, head] = [new Matrix4().makeTranslation(0, 0.1, 0), new Matrix4().makeTranslation(0, 0.1 + shoulder + neck[0], neck[1])];
  const out = new Map([['pelvis', new Matrix4()], ['chest', chest], ['head', head]]);
  const limb = (names: readonly [string, string], from: Vector3, dir: Vector3, front: Vector3, a: number, b: number): Matrix4 => {
    const mid = from.clone().addScaledVector(dir, a);
    const end = mid.clone().addScaledVector(dir, b);
    out.set(names[0], boneMatrix(from, mid, front, new Matrix4()));
    const low = boneMatrix(mid, end, front, new Matrix4());
    out.set(names[1], low);
    return low;
  };
  for (const s of [-1, 1] as const) {
    const n = s < 0 ? 'R' : 'L';
    // El frente de cada hueso es el que le dará la cinemática inversa: así el hombro no nace retorcido.
    const low = limb([`uarm${n}`, `farm${n}`], new Vector3(s < 0 ? -shoulderR : shoulderL, 0.1 + shoulder, 0), new Vector3(s * 0.7, -0.714, 0), new Vector3(s * 0.7, -0.75, -0.5), upper, fore);
    for (const h of [`palm${n}`, `fist${n}`]) out.set(h, low.clone());
    const t = s < 0 ? '' : ':1';
    const leg = limb([`thigh${t}`, `shin${t}`], new Vector3(s * hips, -0.02, 0), new Vector3(s * 0.13, -0.9915, 0), new Vector3(s * 0.18, 0.1, 1), thigh, shin);
    out.set(`boot${t}`, leg.clone().multiply(new Matrix4().makeTranslation(0, -shin, 0)));
  }
  return out;
}

/** Un arma que viaja entre la mano y su funda sin saltos. */
export class Carried {
  private readonly from = new Matrix4();
  private readonly now = new Matrix4();
  lift(): void {
    this.from.copy(this.now);
  }
  settle(m: Matrix4, k: number, mix: (from: Matrix4, io: Matrix4, k: number) => void): void {
    if (k < 1) mix(this.from, m, k);
    this.now.copy(m);
  }
}

const RAD = Math.PI / 180;
/** Segundos que se le escapan al arma en lo que golpea, por fuerza del golpe. */
const BITE = { ligero: 0.014, pesado: 0.026, devastador: 0.036 } as const;
const leg = () => ({ hip: new Vector3(), knee: new Vector3(), foot: new Vector3() });
/** Postura de reposo con cada arma. */
export type Rest = Partial<Record<WeaponId, Partial<Pose>>>;

/** Segundos que tarda el arma en ir de la espalda o la cadera a la mano. */
const DRAW = 0.1;

const CHARGED: Tint = [0.12, 0.03, 0];
/**
 * Convierte el estado de la simulación en matrices de piezas: posturas, zancada, cinemática inversa,
 * faldones y copias. Es común a todos los personajes; cada uno deriva de aquí y solo añade sus armas.
 */
export abstract class BodyRig {
  protected readonly solid: Batches<string>;
  private readonly ghost: Batches<string>;
  private readonly skin: SkinnedBody | null;
  protected readonly pose: Pose = { ...STANCE };
  private readonly blender = new Blender(STANCE);
  /** Lo que se suma a cualquier postura, y la cara. */
  readonly life: Life;
  readonly face: Face | null;
  /** Ticks que el dibujo del golpe va por detrás: el arma se ha frenado en lo que acaba de encontrar. */
  private snag = 0;
  private caught = 0;
  /** De dónde vino el último golpe recibido, respecto al frente: 1, por la espalda; y hacia su izquierda. */
  private readonly hurt = { along: -1, aside: 0 };
  private was = '';
  private key = '';
  protected stride = 0;
  protected lean = 0;
  private flipT = 1;
  protected landT = 1;
  private landK = 1;
  readonly footing: Footing | null;
  protected readonly swing: { a: number; v: number }[];
  private readonly frame: { part: string; id: string; m: Matrix4 }[] = [];
  private readonly ghosts: { parts: { part: string; m: Matrix4 }[]; life: number; cold: boolean }[] = [];
  private ghostClock = 0;
  private coldGhosts = 0;
  /** Arma que se ve en las manos: durante un golpe, la de ese golpe. */
  weapon: WeaponId;
  /** Extremo derecho e izquierdo en el mundo. */
  readonly hands = [new Vector3(), new Vector3()] as const;
  /** Tobillos en el mundo, tal como quedan dibujados. */
  readonly ankles = [new Vector3(), new Vector3()] as const;
  /** Brillo de las esquirlas: sube con la Resonancia y arde en el Repique. */
  heat = 0;
  private swapFlash = 0;
  /**
   * Presentación: una postura de reposo propia para cada arma, con las Cuerdas en la mano y un cambio
   * de arma más pausado. En combate es `null`.
   */
  protected rest: Rest | null = null;
  protected restK = 0;
  /** Gesto por encima del reposo, en lo que se suma a cada giro. */
  flourish: Partial<Pose> | null = null;
  protected drawTime = DRAW;
  /** Manos al cambiar de arma: el brazo va de una postura a otra en vez de saltar. */
  private readonly handFrom = [new Vector3(), new Vector3()] as const;
  private readonly handNow = [new Vector3(), new Vector3()] as const;
  protected armBlend = 1;
  /** Codos hacia fuera, de 0 a 1 (derecho, izquierdo): para brazos que cruzan un pecho ancho. */
  protected readonly flare: [number, number] = [0, 0];
  private armed: WeaponId;
  /** Extremo del arma de asta y punto medio de su filo: de ahí nace la estela. */
  readonly tip = new Vector3();
  readonly neck = new Vector3();
  readonly nape = new Vector3();
  /** Donde se ata el pelo, arriba y detrás. */
  readonly crown = new Vector3();
  /** Pierna derecha e izquierda ya resueltas, en espacio raíz. */
  protected readonly legs = [leg(), leg()] as const;
  /** Separación de las manos en el asta. */
  protected grip = 0.3;
  private readonly slack = new Map<string, Slack[]>();
  private readonly worn = new Map<string, number>();
  private dt = 0;
  /** Centro de los hombros en el mundo: eje de los arcos del arma. */
  readonly shoulders = new Vector3();
  readonly root = new Vector3();
  yaw = 0;
  flash = 0;
  private readonly flashColor: Flash = { r: 0, g: 0, b: 0, boost: 0 };

  constructor(scene: Object3D, protected readonly body: BodyDef, weapons: readonly WeaponId[]) {
    this.weapon = this.armed = weapons[0]!;
    this.scale = new Vector3().setScalar(body.size ?? 1);
    this.life = new Life(body.temper ?? EVEN);
    this.face = body.face ? new Face(body.face) : null;
    this.footing = body.gait ? new Footing(body.gait, body.size) : null;
    this.swing = body.panels.map(() => ({ a: 0.12, v: 0 }));
    this.solid = new Batches(scene, body.parts(), wornMaterial({ rim: 0.75, soft: body.loose !== undefined }), 8);
    const skin = body.skin?.();
    this.skin = skin ? new SkinnedBody(scene, skin, 0.3) : null;
    this.ghost = new Batches(scene, { ...body.parts(), ...(skin ? cached(skin, () => skin.pieces) : {}) }, ghostMaterial(), 40, false);
  }

  present(rest: Rest, drawTime: number): void {
    this.rest = rest;
    this.drawTime = drawTime;
  }

  /** Un hueso del tronco en el mundo: de ahí cuelgan las prendas de los capítulos. */
  boneTo(bone: 'head' | 'chest' | 'pelvis', out: Matrix4): Matrix4 {
    return out.multiplyMatrices(this.mRoot, bone === 'head' ? this.mHead : bone === 'chest' ? this.mChest : this.mHip);
  }
  /** La cabeza en el mundo; en su propio espacio, +Z es hacia donde mira. */
  headTo(out: Matrix4): Matrix4 {
    return out.multiplyMatrices(this.mRoot, this.mHead);
  }
  /** Malla del cuerpo y sus huesos, si está hecho de una pieza. */
  get hide(): Skin | null {
    return this.body.skin?.() ?? null;
  }

  // --- Lo que aporta cada personaje -----------------------------------------

  /** Metros de la mano al extremo del arma de asta. */
  protected abstract readonly shaft: number;
  /** El arma que lleva deja estela de filo y arrastra por el suelo. */
  abstract get edged(): boolean;
  /** Cuánta estela deja lo que lleva en la mano, de 0 a 1. */
  get streak(): number {
    return this.edged ? 1 : 0;
  }
  /** Cuánto se le nota la preparación y el seguimiento de los golpes; 1 es lo común. */
  protected get accent(): number {
    return 1;
  }
  /** Al correr, la punta va rozando y suelta chispas todo el rato. */
  get scrapes(): boolean {
    return this.edged;
  }
  /** Altura a la que se queda la punta del arma cuando va arrastrada. */
  protected get clearance(): number {
    return 0.2;
  }
  /** Las manos no empuñan un asta: van desde sus hombros (`rhx`…`lhz`). */
  protected abstract get free(): boolean;
  /** Postura propia que la simulación no distingue: al cambiar, el cuerpo la mezcla. */
  protected stance(_p: Player): string {
    return '';
  }
  /** Retoca la postura del estado según el arma. */
  protected adorn(_p: Player, _t: number, _dt: number, _o: Pose): void {}
  /** Antes de colocar los brazos: fundas y rollos. */
  protected beforeArms(_f: ArmFrame): void {}
  /** Lleva una mano a un sitio concreto (raíz): fundas, llaves… */
  protected guide(_hand: Vector3, _side: 0 | 1): void {}
  /** Con los brazos ya resueltos: dibuja las armas. */
  protected abstract emitWeapons(f: ArmFrame): void;
  /** Arma que lleva en este momento. */
  protected wields(p: Player): WeaponId {
    return p.attack?.weapon ?? p.weapon;
  }
  /** El arma en mano ha cambiado. */
  protected onDraw(): void {}
  /** Encuadre de cerca del arma en el selector: escribe el punto y devuelve la distancia. */
  abstract closeUp(out: Vector3): number;
  /** Conecta con las partículas y con los sonidos que nacen del dibujo. */
  connect(_fx: Effects, _cue: (cue: string) => void): void {}
  /** Tiñe lo propio con el color de la estela, según la Resonancia. */
  tint(_edge: Color, _k: number): void {}

  /** Manías: lo último que toca la postura, por encima del reposo. */
  protected quirk(_dt: number, _o: Pose): void {}

  /** Está presentándose: el reposo espera. */
  protected get greeting(): boolean {
    return false;
  }
  /** Gesto de presentación durante estos segundos, si el personaje tiene uno. */
  greet(_seconds: number): void {}
  /** Deja a medias el gesto que esté haciendo. */
  hush(): void {}

  onEvent(e: SimEvent): void {
    this.life.onEvent(e);
    this.face?.onEvent(e);
    if (e.type === 'hit' && e.attack) this.caught = BITE[e.power];
    if (e.type === 'playerHit') (this.hurt.along = Math.cos(e.yaw - this.yaw)), (this.hurt.aside = Math.sin(e.yaw - this.yaw));
    if (e.type === 'jump' && (e.kind === 'doble' || e.kind === 'pisotón')) this.flipT = 0;
    if (e.type === 'jump' && e.kind !== 'doble') this.landT = 1;
    if (e.type === 'land' && e.speed > 6) {
      this.landT = 0;
      // Quien va cargado nota de cuánto cae.
      this.landK = e.load ? clamp((e.speed - 2) / 14, 0.45, 1) * lerp(0.75, 1, e.load) : 1;
    }
    if (e.type === 'perfect') this.coldGhosts = 0.35;
    if (e.type === 'playerHit') this.flash = 1;
    if (e.type === 'swap') this.swapFlash = 1;
  }

  update(p: Player, alpha: number, dt: number, enemies: readonly Enemy[], drawn: ReadonlyMap<number, Vector3>): void {
    this.root.set(lerp(p.prevPos.x, p.pos.x, alpha), lerp(p.prevPos.y, p.pos.y, alpha) - SKIN, lerp(p.prevPos.z, p.pos.z, alpha));
    this.yaw = p.prevYaw + wrapAngle(p.yaw - p.prevYaw) * alpha;
    const t = p.freeze > 0 ? p.fsm.t : p.fsm.t - 1 + alpha;
    this.flipT = Math.min(1, this.flipT + dt / 0.36);
    this.landT = Math.min(1, this.landT + dt / (this.body.landing ?? LANDING).time);
    this.flash = damp(this.flash, 0, 9, dt);
    this.swapFlash = damp(this.swapFlash, 0, 7, dt);
    this.weapon = this.wields(p);
    this.life.lift(this.pose);
    if (p.freeze === 0) {
      // Al soltarse de lo que ha golpeado, el arma arranca despacio y enseguida recupera el tiempo perdido.
      const held = Math.min(this.caught, dt * 0.7);
      this.caught -= held;
      this.snag = held > 0 ? this.snag + held * 60 : this.snag * Math.exp(-20 * dt);
    }

    const key = p.state === 'ataque' ? `a${p.attackSerial}` : this.stance(p) || (this.rest ? p.state + this.weapon : p.state);
    if (key !== this.key) {
      // Entrar en un golpe o en una esquiva es inmediato; salir de ellos, no.
      const out = this.was === 'ataque' || this.was === 'esquiva' ? 0.2 : 0.15;
      this.blender.start(this.pose, p.state === 'ataque' ? 0.05 : p.state === 'esquiva' || p.state === 'parada' ? 0.045 : this.rest ? this.drawTime : out);
      this.key = key;
      this.was = p.state;
    }
    this.target(p, t, dt, this.pose);
    this.warp(p, t, dt, drawn, this.pose);
    this.adorn(p, t, dt, this.pose);
    if (this.rest) this.settle(p, dt, this.rest[this.weapon] ?? {}, this.pose);
    this.quirk(dt, this.pose);
    this.blender.apply(this.pose, dt);
    // Un golpe se queda con el cuerpo entero antes de llegar a pegar.
    const blow = p.state === 'ataque' ? p.attack! : null;
    const room = !blow || t >= ticks(blow.startup + blow.active) + this.snag ? 1 : Math.max(0, 1 - (t + 1) / Math.max(1, ticks(blow.startup)));
    this.life.apply(p, this.yaw, p.freeze > 0 ? 0 : dt, room, this.pose);
    this.fingers.update(p.freeze > 0 ? 0 : dt, this.life.weight, this.life.air, this.life.tired, p.state === 'suelo' && p.speed < 0.6 ? 1 : 0);
    if (this.weapon !== this.armed) {
      this.armed = this.weapon;
      this.armBlend = 0;
      this.handFrom.forEach((h, i) => h.copy(this.handNow[i]!));
      this.onDraw();
    }
    this.armBlend = Math.min(1, this.armBlend + dt / this.drawTime);
    this.emitParts(p, t, dt, enemies, drawn);
    this.updateGhosts(p, dt);
    this.solid.flush();
    this.skin?.flush(this.flashColor);
    this.ghost.flush();
  }

  /** El golpe sigue a la víctima si está más alta o más baja. Quien apunta por su cuenta no lo necesita. */
  protected get warps(): boolean {
    return !this.free;
  }
  /** Pega con las manos vacías: no hay arma que inclinar y es la mano que va delante la que se corrige, en espacio raíz. */
  protected get bare(): boolean {
    return false;
  }
  private readonly veer = new Vector3();
  private steer(hand: Vector3): void {
    hand.addScaledVector(this.veer, clamp((hand.z - 0.22) / 0.3, 0, 1));
  }
  /**
   * El arco del arma sube o baja hasta donde está de verdad la víctima, y la cadera entra un palmo si
   * queda lejos. Con alguien de pie y cerca no hace nada: el clip ya llega.
   */
  private warp(p: Player, t: number, dt: number, drawn: ReadonlyMap<number, Vector3>, o: Pose): void {
    // Si el golpe se corta a medias, la mano vuelve a su sitio sin dar un salto.
    this.veer.multiplyScalar(Math.exp(-16 * dt));
    if (p.state !== 'ataque') return;
    const foe = p.target;
    if (!foe?.alive || !this.warps || Math.abs(o.flip) > 1) return;
    const phase = attackPhase(p.attack!, Math.max(0, t));
    const k = clamp((phase - 0.5) / 0.45, 0, 1) * clamp((2.6 - phase) / 0.6, 0, 1);
    const at = drawn.get(foe.id) ?? foe.pos;
    const far = Math.hypot(at.x - this.root.x, at.z - this.root.z);
    if (k <= 0 || far > 5 || Math.abs(wrapAngle(Math.atan2(at.x - this.root.x, at.z - this.root.z) - this.yaw)) > 1) return;
    const e = k * k * (3 - 2 * k);
    const up = clamp(Math.atan2(at.y - this.root.y + (foe.height - 1.8 * this.scale.y) * 0.5, Math.max(1, far)) / RAD, -24, 24);
    const lift = (Math.abs(up) < 5 ? 0 : up - Math.sign(up) * 5) * e;
    o.el += lift;
    if (this.bare) {
      // Lo que falta hasta el centro del cuerpo de la víctima, a lo alto y a lo ancho.
      const aside = wrapAngle(Math.atan2(at.x - this.root.x, at.z - this.root.z) - this.yaw);
      this.veer.set(clamp(Math.sin(aside) * far, -0.3, 0.3), clamp(Math.tan(lift * RAD) * Math.max(1, far), -0.6, 0.6), 0).multiplyScalar(1 / this.scale.y);
      this.veer.x *= e;
    }
    o.cp -= lift * 0.3;
    o.kp -= lift * 0.3;
    if (p.grounded) o.hz += clamp(far - foe.radius - 1.7, 0, 0.1) * e;
  }

  /** Quieta en la presentación: la postura del arma. El aliento y el peso los pone `Life`. */
  private settle(p: Player, dt: number, rest: Partial<Pose>, o: Pose): void {
    const still = p.state === 'suelo' && p.speed < 0.6 && !this.greeting;
    this.restK = still ? damp(this.restK, 1, 9, dt) : 0;
    if (this.restK < 1e-3) return;
    for (const k of Object.keys(rest) as PoseKey[]) o[k] = lerp(o[k], rest[k]!, this.restK);
    if (this.flourish) for (const k of Object.keys(this.flourish) as PoseKey[]) o[k] += this.flourish[k]! * this.restK;
  }

  private target(p: Player, t: number, dt: number, o: Pose): void {
    switch (p.state) {
      case 'ataque': {
        const def = p.attack!;
        const clip = this.body.clips[def.id]!;
        const phase = attackPhase(def, Math.max(0, t - this.snag));
        sampleClip(clip, phase, o);
        accent(clip, phase, this.accent, o);
        if (p.charge > 0 && p.fsm.t <= ticks(def.charge!.at)) {
          const k = p.charge * 2.5;
          o.az += Math.sin(performance.now() * 0.09) * k;
          o.cr += Math.sin(performance.now() * 0.07) * k * 0.5;
          o.hy -= p.charge * 0.1;
        }
        return;
      }
      case 'esquiva': {
        const back = Math.abs(wrapAngle(p.dodgeYaw - p.yaw)) > 1.6 ? -1 : 1;
        Object.assign(o, STANCE);
        o.hy = -0.36;
        o.hp = 34 * back;
        o.cp = 22 * back;
        o.kp = -30 * back;
        o.az = -165;
        o.el = back > 0 ? 4 : -20;
        o.gz = -0.24;
        o.rz = -0.62 * back;
        o.ry = 0.12;
        o.fz = 0.5 * back;
        o.lx = 0.42;
        o.lz = -0.3 * back;
        o.ly = -0.16;
        o.hr = -10;
        return;
      }
      case 'parada': {
        const k = clamp(t / 3, 0, 1);
        const out = clamp((t - 9) / 13, 0, 1);
        Object.assign(o, STANCE);
        o.two = 1;
        o.az = 96;
        o.el = 24 - out * 40;
        o.reach = 0.34 + 0.12 * k;
        o.gx = -0.16;
        o.gy = 0.02 - out * 0.2;
        o.hy = -0.16;
        o.hp = 6;
        o.cw = 10;
        o.hw = -20;
        o.rz = -0.4;
        o.fz = 0.34;
        return;
      }
      case 'herida': {
        Object.assign(o, STANCE);
        const k = 1 - clamp(t / 20, 0, 1) * 0.6;
        // Se dobla hacia donde lo echan: de cara, atrás; de lado, gira y se vence.
        const { along, aside } = this.hurt;
        o.hp = 26 * along * k;
        o.cp = 24 * along * k;
        o.kp = -30 * along * k;
        o.hr = -18 * aside * k;
        o.cr = -14 * aside * k;
        o.cw += 26 * aside * k;
        o.hy = -0.16;
        o.hz = -0.1;
        o.lx = 0.5;
        o.ly = 0;
        o.lz = 0.2;
        o.fz = 0.5;
        return;
      }
      case 'muerta': {
        Object.assign(o, STANCE);
        const k = clamp(t / 34, 0, 1);
        const e = k * k * (3 - 2 * k);
        o.hy = -0.52 * e;
        o.hp = 20 * e;
        o.cp = 44 * e;
        o.kp = 34 * e;
        o.rz = -0.56 * e;
        o.fz = 0.3;
        o.el = -30 - 16 * e;
        o.az = -120;
        o.ly = -0.5;
        return;
      }
      case 'pared':
        this.runCycle(p, dt, o, 1);
        o.hr = -26 * p.wallSide;
        o.hp = 10;
        o.lx = 0.44;
        o.ly = -0.1;
        return;
      case 'aire': {
        Object.assign(o, STANCE);
        const up = clamp(p.vel.y / 10, -1, 1);
        o.hy = 0;
        o.hp = 10 + up * 8;
        o.cp = 4 - up * 6;
        o.kp = up * 10;
        o.ry = 0.34 + up * 0.14;
        o.rz = -0.3 - up * 0.1;
        o.fy = 0.2 + up * 0.26;
        o.fz = 0.24;
        o.el = -14 - up * 24;
        o.gy = -0.34 + (up < 0 ? 0.16 : 0);
        o.lx = 0.44;
        o.ly = -0.18 - up * 0.2;
        o.lz = 0;
        if (this.flipT < 1) o.flip = 360 * (1 - (1 - this.flipT) ** 2);
        return;
      }
      case 'gancho': {
        Object.assign(o, STANCE);
        const fly = p.hook?.mode === 'ir';
        const k = clamp(t / 5, 0, 1);
        const at = p.hookPoint();
        const rise = at ? Math.atan2(at.y - this.root.y - 1.4 * this.scale.y, Math.hypot(at.x - this.root.x, at.z - this.root.z)) / RAD : 4;
        o.two = 0;
        o.az = 0;
        o.el = fly ? rise : lerp(120, rise, k * k);
        o.reach = 0.62;
        o.gx = 0;
        o.gy = 0;
        o.gz = 0;
        o.cw = fly ? 26 : lerp(-40, 24, k);
        o.hw = 12;
        o.hp = fly ? 46 : 14;
        o.cp = fly ? 14 : 8;
        o.kp = fly ? -44 : -14;
        o.lx = 0.46;
        o.ly = -0.3;
        o.lz = fly ? -0.4 : -0.1;
        o.rz = fly ? -0.62 : -0.3;
        o.ry = fly ? 0.3 : 0;
        o.fz = fly ? -0.2 : 0.4;
        o.fy = fly ? 0.44 : 0;
        return;
      }
      case 'suelo':
        this.runCycle(p, dt, o, 0);
    }
  }

  private runCycle(p: Player, dt: number, o: Pose, wall: number): void {
    const speed = wall ? 11 : p.speed;
    const k = clamp(speed / 8.5, 0, 1.3);
    const run = clamp(k, 0, 1);
    this.stride += this.footing ? this.footing.advance(speed, dt) : speed * dt * 1.42;
    this.lean = damp(this.lean, run * (p.sprint ? 26 : 16), 12, dt);
    const s = Math.sin(this.stride);
    const c = Math.cos(this.stride);
    const breathe = Math.sin(performance.now() * 0.0022);
    Object.assign(o, STANCE);
    const { drop, bow, time } = this.body.landing ?? LANDING;
    // Baja deprisa y se levanta despacio: cuanto más larga es la caída, más se nota.
    const land = this.landT < 1 ? Math.sin(this.landT ** (0.24 / time) * Math.PI) * this.landK : 0;
    const bounce = this.footing ? -0.1 + this.footing.sink(this.stride, speed) : -0.06 + Math.abs(s) * 0.07;
    o.hy = lerp(STANCE.hy + breathe * 0.008, bounce, run) - land * drop;
    o.hp = 6 + this.lean;
    o.cp = lerp(6 + breathe, 8, run) + land * bow;
    o.hw = lerp(-14, s * 12, run);
    o.cw = lerp(-10, -s * 20, run);
    o.kw = lerp(22, s * 8, run);
    o.kp = -8 - this.lean * 0.7;
    const st = 0.42 * k;
    o.rx = lerp(STANCE.rx, -0.1, run);
    o.fx = lerp(STANCE.fx, 0.1, run);
    o.rz = lerp(STANCE.rz, s * st, run);
    o.fz = lerp(STANCE.fz, -s * st, run);
    o.ry = Math.max(0, c) * 0.34 * run;
    o.fy = Math.max(0, -c) * 0.34 * run;
    o.az = -156 + s * 5 * run;
    o.el = lerp(-27, -16, run) + Math.abs(c) * 3 * run;
    o.lz = lerp(0.2, s * 0.34, run);
    o.ly = lerp(-0.42, -0.36 + Math.abs(s) * 0.12, run);
    o.lx = 0.26;
  }

  // Vectores de trabajo: nada de basura por frame.
  private readonly v = Array.from({ length: 14 }, () => new Vector3());
  /** La talla entra aquí, en la raíz del esqueleto: todo lo demás cuelga de ella. */
  private readonly scale: Vector3;
  protected readonly mRoot = new Matrix4();
  protected readonly mHip = new Matrix4();
  protected readonly mChest = new Matrix4();
  protected readonly mHead = new Matrix4();
  private readonly mTmp = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();

  /** Presta los huesos de este cuadro, ya en el mundo, a otro cuerpo que copie sus movimientos. */
  lend(to: (part: string, m: Matrix4) => void): void {
    for (let i = 0; i < this.frameN; i++) to(this.frame[i]!.part, this.frame[i]!.m);
  }
  private put(part: string, m: Matrix4, flash: Flash = this.flashColor): void {
    let slot = this.frame[this.frameN];
    if (!slot) this.frame.push((slot = { part, id: part, m: new Matrix4() }));
    slot.part = part;
    slot.m.copy(m);
    this.frameN++;
    const sway = this.hang(part, m);
    slot.id = this.skin?.place(part, m, sway) ?? part;
    if (slot.id === part && !this.skin?.has(part)) this.solid.push(part, m, flash, sway);
  }
  private frameN = 0;
  /** Holgura de esta pieza; si hay dos iguales, cada una lleva la suya. */
  private hang(part: string, m: Matrix4): Slack | undefined {
    const give = this.body.loose?.[part];
    if (!give) return undefined;
    const n = this.worn.get(part) ?? 0;
    this.worn.set(part, n + 1);
    let set = this.slack.get(part);
    if (!set) this.slack.set(part, (set = []));
    return (set[n] ??= new Slack(give)).update(m, this.dt);
  }

  protected rot(rx: number, ry: number, rz: number): Quaternion {
    return this.q.setFromEuler(this.e.set(rx * RAD, ry * RAD, rz * RAD, 'YXZ'));
  }

  /** Del mundo a la raíz. */
  protected readonly inv = new Matrix4();
  protected readonly armFrame = {} as ArmFrame;

  private emitParts(p: Player, t: number, dt: number, enemies: readonly Enemy[], drawn: ReadonlyMap<number, Vector3>): void {
    const o = this.pose;
    const { hip: HIP_Y, shoulder: SHOULDER_Y, shoulderR, shoulderL, upper: UPPER, fore: FORE, thigh: THIGH, shin: SHIN } = this.body.skeleton;
    const [hip, chestC, shR, shL, handR, handL, elbow, dir, pole, foot, knee, hipJ, tmp, one] = this.v as [
      Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3,
    ];
    one.set(1, 1, 1);
    this.frameN = 0;
    this.worn.clear();
    this.dt = p.freeze > 0 ? 0 : dt;
    const chargeGlow = p.charge * 1.6 + (p.counter > 0 ? 1.4 : 0) + this.heat + this.swapFlash * 2;
    const cold = p.state === 'parada' && p.fsm.t < 9 ? 0.55 : 0;
    const sw = this.swapFlash * this.swapFlash;
    const [cr, cg, cb] = this.body.charged ?? CHARGED;
    this.flashColor.r = this.flash * 0.9 + p.charge * cr + cold * 0.5 + sw * 0.3;
    this.flashColor.g = this.flash * 0.18 + p.charge * cg + cold * 0.8 + sw * 0.12;
    this.flashColor.b = this.flash * 0.16 + p.charge * cb + cold + sw * 0.09;
    this.flashColor.boost = chargeGlow;

    // Raíz: rumbo + giro de ataque; las volteretas pivotan en la cadera.
    this.mRoot.compose(this.root, this.rot(0, this.yaw / RAD + o.spin, 0), this.scale);
    if (Math.abs(o.flip) > 0.01) {
      this.mTmp.makeTranslation(0, HIP_Y, 0);
      this.mRoot.multiply(this.mTmp).multiply(this.mTmp.makeRotationX(o.flip * RAD)).multiply(this.mTmp.makeTranslation(0, -HIP_Y, 0));
    }

    // Todo lo que sigue se calcula en espacio raíz y se transforma al empujar.
    hip.set(o.hx, HIP_Y + o.hy, o.hz);
    this.mHip.compose(hip, this.rot(o.hp, o.hw, o.hr), one);
    this.mChest.compose(tmp.set(0, 0.1, 0), this.rot(o.cp, o.cw, o.cr), one).premultiply(this.mHip);
    this.emit('pelvis', this.mHip);
    this.emit('chest', this.mChest);
    const neck = this.body.skeleton.neck ?? NECK;
    this.mHead.compose(tmp.set(0, SHOULDER_Y + neck[0], neck[1]), this.rot(o.kp - (o.hp + o.cp) * 0.55, o.kw, 0), one).premultiply(this.mChest);
    this.emit('head', this.mHead);
    if (this.face) this.expression(this.face, p, dt, drawn);

    this.crown.set(0, 0.2, -0.13).applyMatrix4(this.mHead).applyMatrix4(this.mRoot);

    // Las piernas primero: lo que cuelga del cuerpo necesita saber dónde están.
    this.inv.copy(this.mRoot).invert();
    this.tread(p, dt);
    for (const side of [-1, 1] as const) {
      hipJ.set(side * (this.body.skeleton.hips ?? 0.095), -0.02, 0).applyMatrix4(this.mHip);
      foot.copy(this.soles[side < 0 ? 0 : 1]);
      pole.set(side * 0.18, 0.1, 1);
      solveTwoBone(hipJ, foot, THIGH, SHIN, pole, knee);
      this.ankles[side < 0 ? 0 : 1].copy(foot).applyMatrix4(this.mRoot);
      const leg = this.legs[side < 0 ? 0 : 1];
      leg.hip.copy(hipJ);
      leg.knee.copy(knee);
      leg.foot.copy(foot);
      this.emitBone('thigh', hipJ, knee, pole);
      this.emitBone('shin', knee, foot, pole);
      // `boneMatrix` ha dejado la espinilla en mTmp: la bota comparte su giro.
      this.mTmp.setPosition(tmp.set(0, -SHIN, 0).applyMatrix4(this.mTmp));
      // Si la pierna no llega, el talón se levanta en vez de separarse la bota.
      const reached = clamp(1 - (foot.y - 0.075) / 0.05, 0, 1);
      const flatK = Math.max(this.restK, (this.footing?.feet[side < 0 ? 0 : 1].flat ?? 0) * reached);
      if (flatK > 0) {
        // La caña crece hasta cubrir el tobillo: plana, dejaría un hueco con la espinilla.
        const { sole } = this.body;
        const tall = sole ? 1 : 1 + flatK * 0.95;
        const flat = this.mBoot.makeRotationY(side * 0.32).scale(this.tmpV.set(1, tall, 1)).setPosition(tmp.x, sole ?? 0.0175 * tall, tmp.z);
        this.mixMatrix(this.mTmp, flat, flatK);
        this.mTmp.copy(flat);
      }
      if (p.grounded && p.state !== 'pared' && Math.abs(o.flip) < 1) this.level(this.mTmp, side);
      this.emit('boot', this.mTmp);
    }

    shR.set(-shoulderR, SHOULDER_Y, 0).applyMatrix4(this.mChest);
    shL.set(shoulderL, SHOULDER_Y, 0).applyMatrix4(this.mChest);
    chestC.addVectors(shR, shL).multiplyScalar(0.5);

    // Asta: dirección por az/el; la mano se coloca entre esa dirección y el frente del cuerpo.
    const az = o.az * RAD;
    const el = o.el * RAD;
    dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    handR.copy(dir).multiplyScalar(0.62);
    handR.z += 0.62;
    handR.normalize().multiplyScalar(o.reach).add(chestC);
    handR.x += o.gx;
    handR.y += o.gy;
    handR.z += o.gz;

    const { free } = this;
    if (free) handR.set(-shoulderR + o.rhx, SHOULDER_Y + o.rhy, o.rhz).applyMatrix4(this.mChest);
    else if (this.restK > 0) handR.lerp(tmp.set(-shoulderR + o.rhx, SHOULDER_Y + o.rhy, o.rhz).applyMatrix4(this.mChest), this.restK);
    const f = Object.assign(this.armFrame, { p, t, dt, enemies, drawn, hand: handR, dir });
    this.beforeArms(f);
    this.guide(handR, 0);
    this.steer(handR);
    if (!free && o.two > 0.5) this.clasp(handR, dir, dt);
    this.shift(handR, 0);

    this.elbowPole(0, this.flare[0], pole);
    solveTwoBone(shR, handR, UPPER, FORE, pole, elbow);
    this.emitBone('uarmR', shR, elbow, pole);
    this.emitBone('farmR', elbow, handR, pole);
    this.forearms[0].copy(this.mTmp);

    // El arma no atraviesa el suelo cuando va arrastrada; en el remate de la Mano, sí: por la grieta.
    if (!free && p.grounded && p.attack?.id !== 'bbrazo' && Math.abs(o.flip) < 1) {
      const headY = handR.y + dir.y * this.shaft;
      const { clearance } = this;
      if (headY < clearance) {
        dir.y = clamp((clearance - handR.y) / this.shaft, -1, 1);
        const flat = Math.hypot(dir.x, dir.z) || 1;
        const k = Math.sqrt(1 - dir.y * dir.y) / flat;
        dir.x *= k;
        dir.z *= k;
      }
    }

    tmp.copy(chestC).setY(chestC.y);
    handL.set(o.lx, o.ly, o.lz).add(tmp);
    if (free) handL.set(shoulderL + o.lhx, SHOULDER_Y + o.lhy, o.lhz).applyMatrix4(this.mChest);
    else if (this.restK > 0) handL.lerp(tmp.set(shoulderL + o.lhx, SHOULDER_Y + o.lhy, o.lhz).applyMatrix4(this.mChest), this.restK);
    if (o.two > 0) handL.lerp(tmp.copy(handR).addScaledVector(dir, -this.grip), o.two);
    this.guide(handL, 1);
    this.steer(handL);
    this.shift(handL, 1);
    this.elbowPole(1, this.flare[1], pole);
    solveTwoBone(shL, handL, UPPER, FORE, pole, elbow);
    this.emitBone('uarmL', shL, elbow, pole);
    this.emitBone('farmL', elbow, handL, pole);
    this.forearms[1].copy(this.mTmp);

    this.hands[0].copy(handR).applyMatrix4(this.mRoot);
    this.hands[1].copy(handL).applyMatrix4(this.mRoot);
    this.tip.copy(handR).addScaledVector(dir, this.shaft + 0.2).applyMatrix4(this.mRoot);
    this.neck.copy(handR).addScaledVector(dir, this.shaft * 0.55).applyMatrix4(this.mRoot);
    this.emitWeapons(f);

    this.shoulders.copy(chestC).applyMatrix4(this.mRoot);

    this.nape.set(0, SHOULDER_Y + 0.06, -0.12).applyMatrix4(this.mChest).applyMatrix4(this.mRoot);
    this.emitCoat(p, dt);
  }

  /** La cara: a quién mira, y sus huesos. */
  private expression(face: Face, p: Player, dt: number, drawn: ReadonlyMap<number, Vector3>): void {
    const foe = p.target?.alive ? p.target : null;
    const at = foe ? (drawn.get(foe.id) ?? null) : null;
    face.update(p, dt, this.life.air, this.life.tired, this.headTo(this.mFace), at && this.stare.copy(at).setY(at.y + foe!.height * 0.8));
    if (this.skin?.has('parpado')) for (const b of FACE_BONES) this.emit(b, this.mFace.multiplyMatrices(this.mHead, face.local(b)));
  }
  /**
   * Una mano entera: el pulgar va con la palma y los otros cuatro, cada uno a lo suyo. `m`, la palma; `much`
   * abre más a quien no agarra nada, y `curl` cierra, en radianes, más cuanto más lejos del índice.
   */
  protected grasp(hand: string, m: Matrix4, side: 0 | 1, much = 1, curl = 0): void {
    this.emit(hand, m);
    const s = side ? 1 : -1;
    const [x, y] = [s * 0.032, -this.body.skeleton.fore - 0.027];
    const palm = this.mOut.multiplyMatrices(this.mRoot, m);
    digits(hand).forEach((bone, i) => {
      const a = s * (much * this.fingers.open[side][i]! - curl * (0.7 + i * 0.2));
      this.mGrip.makeRotationZ(a).setPosition(x - Math.cos(a) * x + Math.sin(a) * y, y - Math.sin(a) * x - Math.cos(a) * y, 0).premultiply(palm);
      this.skin!.place(bone, this.mGrip);
    });
  }
  private readonly fingers = new Fingers();
  private readonly mGrip = new Matrix4();
  private readonly mFace = new Matrix4();
  private readonly stare = new Vector3();

  /** Hacia dónde apunta un codo. Con la mano por encima del hombro, afuera y adelante; si no, abajo y atrás. */
  protected elbowPole(side: 0 | 1, flare: number, out: Vector3): void {
    const up = this.free ? clamp((side ? this.pose.lhy : this.pose.rhy) / 0.35, 0, 1) : 0;
    if (side) out.set(0.8 + up * 0.2, -0.7 + up * 0.55, -0.4 + up * 0.5);
    else out.set(-0.7 - up * 0.3, -0.75 + up * 0.6, -0.5 + up * 0.6);
    if (flare > 0) out.lerp(this.tmpV.set(side ? 1 : -1, 0.05, 0.3).transformDirection(this.mChest), flare);
  }

  /**
   * La izquierda no suelta el asta: se acerca por ella a la derecha hasta donde llegue el brazo y, si ni
   * así, es el arma la que se acerca. Mueve `hand`, el agarre derecho.
   */
  protected clasp(hand: Vector3, dir: Vector3, dt: number): void {
    const { upper, fore, shoulder: y, shoulderL } = this.body.skeleton;
    const reach = upper + fore - 0.012;
    const shoulder = this.claspA.set(shoulderL, y, 0).applyMatrix4(this.mChest);
    const left = this.claspB;
    let g = 0.3;
    while (g > 0.12 && left.copy(hand).addScaledVector(dir, -g).distanceTo(shoulder) > reach) g -= 0.01;
    this.grip = damp(this.grip, g, 40, dt);
    left.copy(hand).addScaledVector(dir, -this.grip);
    const far = left.distanceTo(shoulder) - reach;
    if (far > 0) hand.addScaledVector(shoulder.sub(left).normalize(), far);
  }
  private readonly claspA = new Vector3();
  private readonly claspB = new Vector3();

  private readonly soles = [new Vector3(), new Vector3()] as const;
  /** Dónde queda cada pie, en espacio raíz: el de la postura o, si pisa de verdad, donde esté plantado. */
  private tread(p: Player, dt: number): void {
    const o = this.pose;
    const [r, f] = this.soles;
    r.set(o.rx, 0.06 + o.ry, o.rz);
    f.set(o.fx, 0.06 + o.fy, o.fz);
    if (!this.footing || Math.abs(o.flip) > 1 || p.state === 'pared') return;
    const walking = p.state === 'suelo' && this.blender.k > 0.4;
    this.footing.update(this.soles, this.mRoot, this.inv, p.freeze > 0 ? 0 : dt, {
      stride: walking ? this.stride : null, speed: p.speed, heading: wrapAngle(Math.atan2(p.vel.x, p.vel.z) - this.yaw), grounded: p.grounded && p.state !== 'aire',
    });
  }

  private readonly tmpV = new Vector3();
  private readonly mBoot = new Matrix4();
  private readonly mFlat = new Matrix4();
  private readonly mTry = new Matrix4();

  /** Lo que la suela se mete en el suelo, en espacio raíz. */
  private dip(m: Matrix4): number {
    const { sole = 0.0175, foot = FOOT } = this.body;
    let low = Infinity;
    for (const z of foot) for (const x of [-0.045, 0.045]) low = Math.min(low, this.tmpV.set(x, -sole, z).applyMatrix4(m).y);
    return -low;
  }
  /** El tobillo cede lo justo para que ni la puntera ni el talón entren en el suelo. */
  private level(m: Matrix4, side: 1 | -1): void {
    if (this.dip(m) < 0.003) return;
    const flat = this.mFlat.makeRotationY(side * 0.32).setPosition(m.elements[12]!, m.elements[13]!, m.elements[14]!);
    let [lo, hi] = [0, 1];
    for (let i = 0; i < 7; i++) {
      const k = (lo + hi) / 2;
      this.mixMatrix(m, this.mTry.copy(flat), k);
      if (this.dip(this.mTry) > 0.002) lo = k;
      else hi = k;
    }
    this.mixMatrix(m, flat, hi);
    m.copy(flat);
  }

  /** Las manos van a su nuevo sitio sin saltar: para quien saca o guarda algo sin cambiar de arma. */
  protected regrip(): void {
    this.armBlend = 0;
    this.handFrom.forEach((h, i) => h.copy(this.handNow[i]!));
  }
  /** Suaviza el salto de postura de los brazos al cambiar de arma. */
  private shift(hand: Vector3, side: 0 | 1): void {
    if (this.armBlend < 1) hand.lerpVectors(this.handFrom[side], hand, this.armBlend * (2 - this.armBlend));
    this.handNow[side].copy(hand);
  }

  private readonly mixA = { p: new Vector3(), q: new Quaternion(), s: new Vector3() };
  private readonly mixB = { p: new Vector3(), q: new Quaternion(), s: new Vector3() };
  protected readonly mix = (from: Matrix4, io: Matrix4, k: number): void => this.mixMatrix(from, io, k);
  private mixMatrix(from: Matrix4, io: Matrix4, k: number): void {
    const { mixA: a, mixB: b } = this;
    from.decompose(a.p, a.q, a.s);
    io.decompose(b.p, b.q, b.s);
    const e = k * k * (3 - 2 * k);
    io.compose(a.p.lerp(b.p, e), a.q.slerp(b.q, e), b.s);
  }

  private readonly knees = Array.from({ length: 8 }, () => new Vector3());
  private readonly pushed: number[] = [];
  private hips = 0;
  /** Radianes por segundo a los que gira la cadera. */
  private billow = 0;
  private readonly pressed = { r: 0, out: 0, down: 0 };
  /** Cómo aprieta un punto del muslo contra el paño que mira a (ox, oz): grueso que le llega, saliente y bajada. */
  private crowd(k: Vector3, ox: number, oz: number, waist: readonly [number, number], legs: number): { r: number; out: number; down: number } {
    const off = Math.abs(k.x * oz - k.z * ox);
    const miss = Math.max(0, off - PLEAT.half) / legs;
    const o = this.pressed;
    o.r = miss < 1 ? legs * Math.sqrt(1 - miss * miss) : 0;
    o.out = (k.x - ox * waist[0]) * ox + (k.z - oz * waist[1]) * oz + Math.min(off, PLEAT.half) ** 2 * PLEAT.curve + PLEAT.deep;
    o.down = 0.05 - k.y;
    return o;
  }
  /** Faldones: péndulos amortiguados que responden a la velocidad y a los giros. */
  private emitCoat(p: Player, dt: number): void {
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    const lx = p.vel.x * c - p.vel.z * s;
    const lz = p.vel.x * s + p.vel.z * c;
    // Cada giro de cadera abre el vuelo; una vuelta entera, del todo.
    const hips = this.yaw + (this.pose.spin + this.pose.hw) * RAD;
    if (dt > 0) this.billow = damp(this.billow, Math.min(12, Math.abs(wrapAngle(hips - this.hips)) / dt), 14, dt);
    this.hips = hips;
    const whirl = Math.max(p.state === 'ataque' && this.pose.spin !== 0 ? 0.55 : 0, this.billow * 0.04);
    const tmp = this.v[12]!;
    const { spring, damp: brake, wind: catches, rest, hang, waist, legs = 0 } = this.body.drape ?? { ...DRAPE, legs: 0 };
    if (legs) this.mTmp.copy(this.mHip).invert(), this.knees.forEach((k, i) => k.lerpVectors(this.legs[i & 1]!.hip, this.legs[i & 1]!.knee, 1 - (i >> 1) * 0.23).applyMatrix4(this.mTmp));
    const { panels } = this.body;
    const pushed = this.pushed;
    panels.forEach(({ phi }, i) => {
      const b = this.swing[i]!;
      const ox = Math.sin(phi);
      const oz = Math.cos(phi);
      const wind = -(ox * lx + oz * lz) * catches;
      const tilt = this.pose.hp * oz * RAD;
      const goal = clamp(rest + wind + whirl - Math.min(0, p.vel.y) * 0.035 + tilt * hang, -0.1 + Math.min(0, tilt) * Math.max(0, hang), 1.5);
      const h = Math.min(dt, 0.033);
      b.v += ((goal - b.a) * spring - b.v * brake) * h;
      b.a += b.v * h;
      if (legs) {
        // Rodillas y muslos empujan el paño que tienen delante, más cuanto más de frente les coge.
        let push = -1;
        for (const k of this.knees) {
          // Bola del grueso del muslo: lo que se aparta de lado del paño, lo que sobresale de la cintura y lo que baja.
          const { r, out, down } = this.crowd(k, ox, oz, waist, legs);
          if (r <= 0) continue;
          push = Math.max(push, Math.atan2(out, down) + Math.asin(Math.min(0.62, r / Math.hypot(out, down))));
        }
        pushed[i] = push;
      }
    });
    panels.forEach(({ phi, part }, i) => {
      const b = this.swing[i]!;
      const ox = Math.sin(phi);
      const oz = Math.cos(phi);
      let slip = 0;
      if (legs) {
        // Es una sola tela: el paño de al lado acompaña al que la pierna levanta.
        const n = panels.length;
        const push = Math.max(pushed[i]!, pushed[(i + 1) % n]! - LAP, pushed[(i + n - 1) % n]! - LAP);
        if (push > b.a) b.v = Math.max(0, b.v), (b.a = push);
        // Junto a la cintura no basta con abrirse: la tela resbala por encima del muslo.
        for (const k of this.knees) {
          const { r, out, down } = this.crowd(k, ox, oz, waist, legs);
          if (r > 0) slip = Math.max(slip, r + out * Math.cos(b.a) - down * Math.sin(b.a));
        }
        slip = Math.min(slip, 0.08);
      }
      const [away, up] = [slip * Math.cos(b.a), slip * Math.sin(b.a)];
      this.mTmp.compose(tmp.set(ox * (waist[0] + away), 0.05 + up, oz * (waist[1] + away)), this.q.setFromEuler(this.e.set(-b.a, phi, 0, 'YXZ')), this.tmpV.set(1, 1, 1));
      this.mTmp.premultiply(this.mHip);
      this.emit(part ?? 'panel', this.mTmp);
    });
  }

  private readonly mOut = new Matrix4();
  /** Antebrazos derecho e izquierdo, para lo que vaya prendido de ellos. */
  protected readonly forearms = [new Matrix4(), new Matrix4()] as const;
  protected emit(part: string, local: Matrix4, flash?: Flash): void {
    this.put(part, this.mOut.multiplyMatrices(this.mRoot, local), flash);
  }
  private emitBone(part: string, a: Vector3, b: Vector3, front: Vector3): void {
    this.emit(part, boneMatrix(a, b, front, this.mTmp));
  }

  private updateGhosts(p: Player, dt: number): void {
    const [r, g, b] = this.body.ghost;
    this.coldGhosts = Math.max(0, this.coldGhosts - dt);
    this.ghostClock -= dt;
    const on = p.state === 'esquiva' || (p.state === 'ataque' && this.body.ghostly.includes(p.attack!.id)) || p.hook?.mode === 'ir' || this.coldGhosts > 0;
    if (on && this.ghostClock <= 0) {
      this.ghostClock = 0.042;
      if (this.ghosts.length > 6) this.ghosts.shift();
      this.ghosts.push({
        parts: this.frame.slice(0, this.frameN).map((f) => ({ part: f.id, m: f.m.clone() })),
        life: 1,
        cold: this.coldGhosts > 0,
      });
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const copy = this.ghosts[i]!;
      copy.life -= dt / 0.26;
      if (copy.life <= 0) {
        this.ghosts.splice(i, 1);
        continue;
      }
      const k = copy.life * copy.life * 0.3;
      const f: Flash = copy.cold ? { r: 0.35 * k, g: 0.75 * k, b: k * 1.2, boost: 0 } : { r: r * k, g: g * k, b: b * k, boost: 0 };
      for (const q of copy.parts) this.ghost.push(q.part, q.m, f);
    }
  }
}
