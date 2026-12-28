import { DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import type { WeaponId } from '../../../sim/combat/types';
import { BodyRig, type ArmFrame } from '../../bodyRig';
import type { Skin } from '../../clay';
import { cached } from '../../geo';
import { LOOSE, SKELETON, SOLE, buildSkin } from './body';
import { FLOW, FOLD } from './coat';
import { glass } from './head';
import { DRUM, HOLSTERED, PENULTIMA, SHEATHED, buildParts, drawnBy } from './parts';
import { STANCES, type Stance, type StanceName } from './poses';

let skin: Skin | null = null;
const GUN = 'ultima' as WeaponId;

/** Ina. Diestra con las dos armas: la izquierda se queda siempre en la katana. */
export class InaRig extends BodyRig {
  protected readonly shaft = PENULTIMA.tip;
  /** Postura forzada; sin ella, la que pide el arma equipada. */
  private forced: StanceName | null = null;
  private readonly m = new Matrix4();
  private readonly w = new Matrix4();
  private readonly n = new Matrix4();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly x = new Vector3();
  private readonly y = new Vector3();
  private readonly z = new Vector3();
  private readonly wrist = new Vector3();
  private readonly panes: Mesh[];

  constructor(scene: Object3D) {
    super(
      scene,
      {
        skeleton: SKELETON, parts: () => cached('ina', buildParts), skin: () => (skin ??= buildSkin()), clips: {}, panels: [],
        sole: SOLE, foot: [-0.075, 0.175], loose: LOOSE, gait: { cycle: [1.0, 0.57], full: 8.5, reach: 0.93, bob: 0.035 },
        drape: { spring: 105, damp: 10, wind: 0.06, rest: 0.07, hang: 0.4, waist: [0.2, 0.15] }, ghost: [0.5, 0.26, 1], ghostly: [],
      },
      ['penultima' as WeaponId, GUN],
    );
    // Cristales de verdad transparentes: van fuera del material común, que es opaco.
    const geo = cached('ina-cristal', glass);
    this.panes = (['cristal', 'reflejo'] as const).map((k, i) => {
      const pane = new Mesh(geo[k], new MeshBasicMaterial({ color: 0xe8ecff, transparent: true, opacity: i ? 0.17 : 0.05, depthWrite: false, side: DoubleSide }));
      pane.matrixAutoUpdate = false;
      pane.frustumCulled = false;
      pane.renderOrder = 5 + i;
      scene.add(pane);
      return pane;
    });
  }

  get held(): Stance {
    return STANCES[this.forced ?? (this.weapon === GUN ? 'listo' : 'quieto')];
  }
  /** Fija una postura (o ninguna) y su reposo. */
  hold(name: StanceName | null): void {
    this.forced = name;
    const { pose } = this.held;
    this.present({ penultima: name ? pose : STANCES.quieto.pose, ultima: name ? pose : STANCES.listo.pose } as never, 0.1);
  }
  get edged(): boolean {
    return this.held.right === 'katana';
  }
  protected get free(): boolean {
    return true;
  }
  /** Dónde está la katana cuando la vaina aún la guía, en la pelvis. */
  private sheathed(io: Matrix4): Matrix4 {
    return drawnBy(this.held.out ?? 0, io);
  }
  /** Lo que se agarra manda sobre la mano: la empuñadura, la vaina o la culata. */
  protected override guide(hand: Vector3, side: 0 | 1): void {
    const { right, left, out } = this.held;
    if (side) this.a.set(0, left === 'puño' ? HILT : MOUTH, 0).applyMatrix4(SHEATHED);
    else if (right === 'culata') this.a.set(0, 0, 0).applyMatrix4(HOLSTERED);
    else if (right === 'katana' && out !== undefined) this.a.set(0, GRIP, 0).applyMatrix4(this.sheathed(this.w));
    else return;
    hand.lerp(this.a.applyMatrix4(this.mHip), this.restK);
  }
  protected override elbowPole(side: 0 | 1, flare: number, out: Vector3): Vector3 {
    super.elbowPole(side, flare, out);
    const { elbow } = this.held;
    if (!side && elbow) out.lerp(this.a.set(...elbow).normalize().transformDirection(this.mChest), this.restK).normalize();
    // El izquierdo, atrás y hacia fuera: así el antebrazo pasa por encima de la chaqueta.
    if (side) out.lerp(this.a.set(0.75, -0.2, -0.75).normalize().transformDirection(this.mChest), this.restK).normalize();
    return out;
  }
  /** Mano con la muñeca en su sitio: `front` es el lado del pulgar y `down`, hacia donde van los dedos. */
  private hand(side: 0 | 1, front: Vector3, down: Vector3, lead: 'front' | 'down'): Matrix4 {
    const [y, z] = [this.y.copy(down).normalize().negate(), this.z.copy(front).normalize()];
    if (lead === 'front') y.addScaledVector(z, -y.dot(z)).normalize();
    else z.addScaledVector(y, -z.dot(y)).normalize();
    this.wrist.set(0, -SKELETON.fore, 0).applyMatrix4(this.forearms[side]);
    return this.m.makeBasis(this.x.crossVectors(y, z), y, z).setPosition(this.wrist.addScaledVector(y, SKELETON.fore));
  }
  protected emitWeapons({ dir }: ArmFrame): void {
    const { right, left, out, aim } = this.held;
    const along = (side: 0 | 1): Vector3 => this.b.setFromMatrixColumn(this.forearms[side], 1).negate();
    // Izquierda: siempre a lo largo de la katana, con el pulgar hacia el pomo.
    this.w.multiplyMatrices(this.mHip, SHEATHED);
    this.palm(1, this.hand(1, this.a.setFromMatrixColumn(this.w, 1).negate(), along(1), 'front'), left === 'puño' ? 'puñoL' : 'vainaL');
    this.emit('vaina', this.w);
    this.emit('tahali', this.w);
    const drawn = right === 'katana' && out === undefined;
    if (!drawn) this.emit('katana', this.n.multiplyMatrices(this.mHip, this.sheathed(this.w)));
    // Derecha.
    this.n.multiplyMatrices(this.mHip, HOLSTERED);
    this.emit('funda', this.n);
    if (right === 'revolver') {
      const [barrel, sights] = aim!;
      this.palm(0, this.hand(0, this.a.set(...sights).transformDirection(this.mChest), this.b.set(...barrel).transformDirection(this.mChest), 'down'), 'tiroR');
      this.gun(this.n.copy(this.m).multiply(IN_HAND));
    } else {
      this.gun(this.n);
      if (right === 'culata') this.palm(0, this.m.multiplyMatrices(this.n.multiplyMatrices(this.mHip, HOLSTERED), IN_HAND_BACK), 'tiroR');
      else if (right === 'suelta') {
        // El pulgar mira al frente y un poco hacia dentro.
        this.palm(0, this.hand(0, this.a.set(0.35, 0, 1).transformDirection(this.mChest), along(0), 'down'), 'manoR');
      } else {
        if (!drawn) this.a.setFromMatrixColumn(this.n.multiplyMatrices(this.mHip, this.sheathed(this.w)), 1);
        const grip = this.hand(0, drawn ? this.a.copy(dir) : this.a, along(0), 'front');
        this.palm(0, grip, 'puñoR');
        // El filo mira hacia donde van los dedos.
        if (drawn) this.emit('katana', this.n.copy(grip).multiply(BLADE_IN_HAND));
      }
    }
    this.skirt();
    this.emit('iris', this.mHead);
    this.w.multiplyMatrices(this.mRoot, this.mHead);
    for (const p of this.panes) p.matrix.copy(this.w), (p.matrixWorldNeedsUpdate = true);
  }
  private palm(side: 0 | 1, m: Matrix4, fingers: string): void {
    this.emit(side ? 'palmL' : 'palmR', m);
    this.emit(fingers, m);
  }
  private gun(m: Matrix4): void {
    this.emit('revolver', m);
    this.emit('tambor', this.w.copy(m).multiply(IN_FRAME));
  }
  /** Cada cuarto del vuelo se abre con el muslo que lo empuja, y tira un poco del vecino. */
  private skirt(): void {
    const pitch = [0, 1].map((i) => {
      const { hip, knee } = this.legs[i]!;
      this.a.copy(knee).sub(hip).transformDirection(this.w.copy(this.mHip).invert());
      return Math.atan2(this.a.z, -this.a.y);
    });
    const open = (i: number, sz: number): number => Math.min(1.3, Math.max(0, sz * pitch[i]! - 0.18) * 1.2);
    FLOW.forEach(([sx, sz], i) => {
      const me = sx < 0 ? 0 : 1;
      const a = open(me, sz) * 0.85 + open(1 - me, sz) * 0.15;
      // La rodilla que sube también sale un poco hacia fuera.
      this.w.makeRotationX(-sz * a).multiply(this.n.makeRotationZ(sz > 0 ? sx * a * 0.075 : 0)).setPosition(0, FOLD, sz * 0.1).multiply(this.n.makeTranslation(0, -FOLD, -sz * 0.1));
      const sweep = sx < 0 ? (this.held.sweep ?? 0) * (sz < 0 ? 1 : 0.45) * this.restK : 0;
      if (sweep) {
        // Atrás y a la derecha, girando sobre la costura.
        this.a.set(-0.62, 0, -0.78).multiplyScalar(0.1).setY(FOLD);
        const turn = new Matrix4().makeRotationAxis(this.b.set(-0.78, 0, 0.62), sweep).setPosition(this.a);
        this.w.premultiply(turn.multiply(this.n.makeTranslation(-this.a.x, -this.a.y, -this.a.z)));
      }
      this.emit(`vuelo${i}`, this.n.multiplyMatrices(this.mHip, this.w));
    });
  }
  closeUp(out: Vector3): number {
    out.copy(this.hands[0]).lerp(this.hands[1], 0.5);
    return 2.2;
  }
}
/** Alturas de agarre en la katana: la izquierda en reposo, la izquierda en la boca de la vaina y la derecha. */
const [HILT, MOUTH, GRIP] = [0.03, 0.205, 0.042];
/** Del espacio de la mano al del revólver: los dedos rodean la culata y el cañón sale por delante. */
const IN_HAND = new Matrix4().makeRotationZ(Math.PI).setPosition(0, -SKELETON.fore, 0);
const IN_HAND_BACK = IN_HAND.clone().invert();
/** Del espacio de la mano al de la katana: la hoja sale por el pulgar y el filo cae del lado de los dedos. */
const BLADE_IN_HAND = new Matrix4().makeBasis(new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, -1, 0)).setPosition(0, -SKELETON.fore, -GRIP);
const IN_FRAME = new Matrix4().makeTranslation(0, DRUM.y, DRUM.z);
