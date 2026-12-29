import { DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import { clamp, damp, lerp } from '../../../core/math';
import { ticks } from '../../../core/time';
import { FRENETISMO } from '../../../sim/combat/frenetismo';
import type { WeaponId } from '../../../sim/combat/types';
import type { SimEvent } from '../../../sim/events';
import type { Player } from '../../../sim/player/player';
import { attackPhase, type Pose, type PoseKey } from '../../anim/pose';
import { BodyRig, type ArmFrame } from '../../bodyRig';
import type { Skin } from '../../clay';
import { cached } from '../../geo';
import { FACE, LOOSE, SKELETON, SOLE, TEMPER, buildSkin } from './body';
import { GUN_CLIPS, IAI, KATANA_CLIPS } from './clips';
import { FLOW, FOLD } from './coat';
import { glass } from './head';
import { DRUM, HOLSTERED, PENULTIMA, SHEATHED, ULTIMA, buildParts, drawnBy, sori } from './parts';
import { CALM, SIDE, STANCES, type Stance, type StanceName } from './poses';

let skin: Skin | null = null;
const GUN: WeaponId = 'ultima';
const RAD = Math.PI / 180;
const smooth = (v: number): number => ((v = clamp(v, 0, 1)), v * v * (3 - 2 * v));

/** Segundos de cada gesto. Ninguno retrasa a la simulación: un ataque los da por hechos. */
const GESTURE = { draw: 0.035, slide: 0.16, gun: 0.3, holster: 0.26, letGo: 0.18 } as const;
/** Hoja fuera de la vaina cuando la mano empieza a guiarla, en metros. */
const LONG = 0.34;
/** Giro del pecho con la mano en la vaina. */
const TWIST = { cw: 28, cp: 7 } as const;
/** El retroceso: grados que sube el cañón, metros que cede el brazo y lo deprisa que se apaga. */
const KICK = { up: 40, back: 0.1, rise: 0.05, fade: 11 } as const;
/** Lo que hace el cuerpo de pie, sin nada que lo mueva. */
const STILL = ['hx', 'hy', 'hz', 'hp', 'hw', 'hr', 'cp', 'cw', 'cr', 'kp', 'kw', 'rx', 'rz', 'fx', 'fz', 'rhx', 'rhy', 'rhz'] as const satisfies readonly PoseKey[];
type V3 = readonly [number, number, number];

/** Ina. Diestra con las dos armas: la izquierda se queda siempre en la katana y nunca hay dos fuera a la vez. */
export class InaRig extends BodyRig {
  protected readonly shaft = PENULTIMA.tip - 0.24;
  /** Postura forzada, para retratos y láminas; sin ella, manda la simulación. */
  private forced: StanceName | null = null;
  /** De 0, en la espalda, a 1, en la mano. A la mitad, la mano está en la culata. */
  private gunOut = 0;
  /** Lo que ha vuelto la hoja a la vaina (1, dentro) y lo que ha salido de ella al atacar. */
  private away = 1;
  private drawn = 0;
  /** Cuánto sigue la derecha en la empuñadura tras envainar. */
  private linger = 0;
  /** La izquierda, del pomo (0) a la boca de la vaina (1). */
  private mouthK = 0;
  private aimK = 0;
  private stillK = 1;
  private kick = 0;
  /** Retroceso por llegar: el cuadro del tiro se ve apuntando, y el siguiente ya sube. */
  private push = 0;
  private fresh = false;
  private spin = 0;
  private spun = 0;
  /** Metros de hoja fuera y cuánto manda la vaina sobre la mano, en este cuadro. */
  private out = 0;
  private inSheath = 1;
  private cutting = false;
  private bladed = false;
  /** Apuntado: rumbo y elevación en la raíz. */
  private aimAz = 0;
  private aimEl = 0;
  /** Boca del cañón, su rumbo y boca de la vaina, en el mundo. */
  readonly muzzle = new Vector3();
  readonly barrel = new Vector3(0, 0, 1);
  readonly guardAt = new Vector3();
  /** Brillo de los ojos tras los cristales, de 0 a 1. */
  gleam = 0;
  readonly eyes = [new Vector3(), new Vector3()] as const;
  private readonly m = new Matrix4();
  private readonly w = new Matrix4();
  private readonly n = new Matrix4();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly c = new Vector3();
  private readonly d = new Vector3();
  private readonly x = new Vector3();
  private readonly y = new Vector3();
  private readonly z = new Vector3();
  private readonly wrist = new Vector3();
  private readonly turn = new Matrix4();
  private readonly panes: Mesh[];

  constructor(scene: Object3D) {
    super(
      scene,
      {
        skeleton: SKELETON, parts: () => cached('ina', buildParts), skin: () => (skin ??= buildSkin()), clips: { ...KATANA_CLIPS, ...GUN_CLIPS }, panels: [],
        sole: SOLE, foot: [-0.075, 0.175], loose: LOOSE, temper: TEMPER, face: FACE, gait: { cycle: [1.0, 0.57], full: 8.5, reach: 0.93, bob: 0.035 },
        drape: { spring: 105, damp: 10, wind: 0.06, rest: 0.07, hang: 0.4, waist: [0.2, 0.15] }, ghost: [0.5, 0.26, 1], charged: [0.02, 0.01, 0.06], ghostly: ['kdodge', 'kh1'],
      },
      ['penultima', GUN],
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

  /** La postura forzada o la de reposo del arma que lleva. */
  get held(): Stance {
    return STANCES[this.forced ?? (this.weapon === GUN ? 'listo' : 'quieto')];
  }
  /** Fija una postura (o ninguna) y su reposo. */
  hold(name: StanceName | null): void {
    this.forced = name;
    const { pose } = this.held;
    this.present({ penultima: name ? pose : STANCES.quieto.pose, ultima: name ? pose : STANCES.listo.pose }, 0.1);
  }
  get edged(): boolean {
    return this.bladed && this.inSheath < 0.5;
  }
  override get scrapes(): boolean {
    return false;
  }
  protected get free(): boolean {
    return true;
  }
  /** Con el revólver ya apunta ella. */
  protected override get warps(): boolean {
    return this.weapon !== GUN;
  }
  /** Su gancho es un disparo: siempre con Última. */
  protected override wields(p: Player): WeaponId {
    return p.state === 'gancho' ? GUN : p.state === 'final' ? 'penultima' : super.wields(p);
  }
  override onEvent(e: SimEvent): void {
    super.onEvent(e);
    if (e.type === 'gunshot') (this.push = e.last ? 1.5 : 1), (this.fresh = true), (this.spin += 60);
    if (e.type === 'hookCast') (this.push = 1.1), (this.fresh = true), (this.spin += 60);
    if (e.type === 'reload' && !e.on) this.spin += 720;
  }

  // --- Qué lleva y dónde -------------------------------------------------------

  /** Avanza los gestos de las manos según lo que diga la simulación. */
  private tend(p: Player, t: number, dt: number): void {
    const attack = p.state === 'ataque' ? p.attack! : null;
    const shooting = attack?.weapon === GUN || p.state === 'gancho';
    const { forced } = this;
    if (forced) {
      const s = STANCES[forced] as Stance;
      this.gunOut = s.right === 'revolver' ? 1 : s.right === 'culata' ? 0.5 : 0;
      this.bladed = s.right === 'katana';
      this.away = this.inSheath = this.bladed && s.out === undefined ? 0 : 1;
      this.out = s.out ?? 0;
      this.linger = 0;
      this.mouthK = s.left === 'vaina' ? 1 : 0;
      this.aimK = forced === 'apunta' ? 1 : 0;
      this.cutting = false;
      this.stillK = 1;
      return;
    }
    const cut = attack?.weapon === 'penultima' ? attack : null;
    if (p.blade) {
      if (!this.bladed) this.drawn = 0;
      // Hasta su fase, el tajo sigue dentro de la vaina: es lo que se ve al cargar.
      const iai = cut ? IAI[cut.id] : undefined;
      const hidden = iai !== undefined && attackPhase(cut!, Math.max(0, t)) < iai;
      if (hidden && this.away > 0.99) this.drawn = 0;
      else this.drawn = hidden && this.drawn < 1 ? 0 : Math.min(1, this.drawn + dt / GESTURE.draw);
      this.away = p.sheathing;
      this.bladed = true;
      this.gunOut = 0;
    } else {
      this.away = this.bladed ? Math.min(1, this.away + dt / GESTURE.slide) : 1;
      // Si dispara ya, no hay tiempo de verla entrar.
      if (shooting) this.away = 1;
      if (this.away >= 1 && this.bladed) (this.bladed = false), (this.linger = shooting ? 0 : 1);
    }
    this.linger = Math.max(0, this.linger - dt / GESTURE.letGo);
    const s = this.away;
    const inside = Math.max(smooth(s / 0.6), 1 - smooth(this.drawn));
    this.inSheath = this.bladed ? inside : 1;
    this.out = !this.bladed ? 0 : this.drawn < 1 ? LONG * this.drawn : LONG * (1 - smooth((s - 0.45) / 0.55));
    // Parar con la guarda: la hoja asoma un palmo.
    if (p.state === 'parada' && this.weapon !== GUN && !p.blade) (this.bladed = true), (this.away = 1), (this.drawn = 1), (this.inSheath = 1), (this.out = 0.2);

    if (shooting) this.gunOut = 1;
    else if (this.weapon === GUN) this.gunOut = this.bladed ? 0 : Math.min(1, this.gunOut + dt / GESTURE.gun);
    else this.gunOut = this.bladed ? 0 : Math.max(0, this.gunOut - dt / GESTURE.holster);
    this.aimK = shooting ? 1 : damp(this.aimK, p.aiming && this.weapon === GUN ? 1 : 0, 11, dt);
    this.mouthK = damp(this.mouthK, this.bladed ? 1 : 0, 34, dt);
    this.kick *= Math.exp(-KICK.fade * dt);
    if (this.kick < 0.01) this.kick = 0;
    if (this.push > 0 && !this.fresh) (this.kick = this.push), (this.push = 0);
    this.fresh = false;
    this.spun = damp(this.spun, this.spin, 16, dt);
    this.cutting = cut !== null;
    this.gleam = damp(this.gleam, p.sim.oni.out || p.state === 'frenetismo' ? 1 : 0, 6, dt);
  }

  protected override stance(p: Player): string {
    // De pie con la hoja fuera no es la misma postura que con ella dentro.
    return p.state === 'suelo' && !this.rest ? `suelo${this.weapon}${p.blade ? '+' : ''}` : '';
  }

  protected override adorn(p: Player, t: number, dt: number, o: Pose): void {
    this.tend(p, t, dt);
    if (this.forced) return;
    const gun = this.weapon === GUN;
    const base: Partial<Pose> = gun ? SIDE : CALM;
    const s = Math.sin(this.stride);
    this.stillK = damp(this.stillK, p.state === 'suelo' && p.speed < 1.2 && this.landT >= 1 ? 1 : 0, 9, dt);
    switch (p.state) {
      case 'suelo': {
        const run = clamp(p.speed / 8.5, 0, 1);
        // Corre con la espalda recta, como quien no llega tarde.
        for (const k of ['hp', 'cp', 'kp'] as const) o[k] *= 0.6;
        o.cw *= 0.7;
        o.rhx = -0.17;
        o.rhy = -0.5 + Math.abs(s) * 0.05 * run;
        o.rhz = 0.04 - s * 0.24 * run;
        for (const k of STILL) o[k] = lerp(o[k], base[k] ?? 0, this.stillK);
        if (this.bladed) {
          // Hoja baja y a un lado mientras decide si la guarda.
          o.az = lerp(-140, 10, this.stillK);
          o.el = lerp(-14, 30, this.stillK);
          o.rhx = lerp(-0.2, -0.1, this.stillK);
          o.rhy = -0.42;
          o.rhz = lerp(-0.06, 0.3, this.stillK);
        }
        break;
      }
      case 'frenetismo': {
        // Baja la cabeza, nada más; en los últimos instantes la levanta.
        const t = p.fsm.t / ticks(FRENETISMO.wake);
        const down = smooth(t * 5) * (1 - smooth((t - 0.8) / 0.2));
        Object.assign(o, base);
        o.kp += 34 * down;
        o.cp += 9 * down;
        o.hy -= 0.03 * down;
        break;
      }
      case 'final':
        Object.assign(o, STANCES.desenvaina.pose, { hy: -0.05, two: 0, az: 10, el: 30, rhx: -0.1, rhy: -0.42, rhz: 0.34 });
        o.kp += 14 * p.sheathing;
        break;
      case 'esquiva': {
        const back = Math.cos(p.dodgeYaw - p.yaw) < 0 ? -1 : 1;
        Object.assign(o, base, { hy: -0.12, hp: 12 * back, cp: 4 * back, kp: -10 * back, rz: -0.34 * back, fz: 0.3 * back, rx: -0.14, fx: 0.14 });
        break;
      }
      case 'gancho':
        Object.assign(o, SIDE, p.grounded ? {} : { hy: 0, ry: 0.3, fy: 0.42 });
        break;
      case 'parada':
        Object.assign(o, gun ? SIDE : STANCES.desenvaina.pose, { hy: -0.05, two: 0 });
        if (this.bladed && p.blade) Object.assign(o, { az: 84, el: 26, rhx: 0.02, rhy: -0.12, rhz: 0.42, cw: 6 });
        break;
      case 'aire':
      case 'pared':
        o.rhx = -0.26;
        o.rhy = -0.36;
        o.rhz = 0.06;
        if (this.bladed) (o.az = -120), (o.el = -8);
        break;
      default:
    }
    o.two = 0;
    // Al ir a por la culata, el hombro acompaña.
    const reach = this.gunOut > 0 && this.gunOut < 1 ? Math.sin(this.gunOut * Math.PI) : 0;
    o.cw -= reach * 14;
    o.cr += reach * 5;
    // Para llegar a la vaina gira el pecho; la cabeza no se entera.
    const near = this.bladed ? this.inSheath : smooth(this.linger);
    if (near > 0) {
      const turn = Math.max(0, TWIST.cw - o.cw) * near;
      o.cw += turn;
      o.kw -= turn * 0.8;
      o.cp += Math.max(0, TWIST.cp - o.cp) * near;
    }
    // Las manos ya van seguidas de un sitio a otro: la mezcla común al cambiar de arma las sacaría de la empuñadura.
    this.armBlend = 1;
    this.aim(p, o);
  }

  /** Hacia dónde mira el cañón: lo que diga el clip y, encima, la altura del objetivo. */
  private aim(p: Player, o: Pose): void {
    const at = p.state === 'gancho' ? p.hookPoint() : p.target?.alive ? p.target.pos : null;
    let el = 0;
    if (at) {
      const up = at.y + (p.state === 'gancho' ? 0 : p.target!.height * 0.55) - this.root.y - 1.45;
      el = clamp(Math.atan2(up, Math.max(0.6, Math.hypot(at.x - this.root.x, at.z - this.root.z))) / RAD, -70, 75);
    }
    const clip = p.state === 'ataque' && p.attack!.weapon === GUN;
    this.aimAz = clip ? o.az : 0;
    this.aimEl = (clip ? o.el : 0) + (p.attack?.id === 'rlaunch' || p.attack?.id === 'rrelift' ? 0 : el);
  }

  // --- Manos -------------------------------------------------------------------

  /** Un punto del pecho, desde el hombro derecho, en la raíz. */
  private fromShoulder(x: number, y: number, z: number, out: Vector3): Vector3 {
    return out.set(-SKELETON.shoulderR + x, SKELETON.shoulder + y, z).applyMatrix4(this.mChest);
  }
  protected override beforeArms(f: ArmFrame): void {
    const { hand, dir, p } = f;
    const o = this.pose;
    if (this.cutting && this.bladed) {
      // La mano sale hacia donde va la hoja: el arco que se ve es el que corta.
      this.a.copy(dir).multiplyScalar(0.62);
      this.a.z += 0.62;
      this.a.normalize().multiplyScalar(o.reach);
      hand.set(0, SKELETON.shoulder, 0).applyMatrix4(this.mChest).add(this.a);
      hand.x += o.gx;
      hand.y += o.gy;
      hand.z += o.gz;
    }
    if (this.bladed && this.inSheath > 0 && !this.forced) {
      // La hoja no sale más de lo que da el brazo.
      this.fromShoulder(0, 0, 0, this.b);
      const arm = SKELETON.upper + SKELETON.fore - 0.02;
      const over = (out: number): boolean => ((this.out = out), this.hilt(this.a).distanceTo(this.b) > arm);
      let [lo, hi] = [0, this.out];
      if (over(hi)) {
        for (let i = 0; i < 8; i++) over((lo + hi) / 2) ? (hi = this.out) : (lo = this.out);
        this.out = lo;
      }
    }
    if (this.bladed) {
      const { shaft } = this;
      if (p.grounded && hand.y + dir.y * (shaft + 0.2) < 0.1) {
        dir.y = clamp((0.1 - hand.y) / (shaft + 0.2), -1, 1);
        const flat = Math.hypot(dir.x, dir.z) || 1;
        const k = Math.sqrt(1 - dir.y * dir.y) / flat;
        dir.x *= k;
        dir.z *= k;
      }
      if (this.inSheath > 0) hand.lerp(this.hilt(this.a), this.inSheath * (this.forced ? this.restK : 1));
    } else if (this.linger > 0) hand.lerp(this.hilt(this.a), smooth(this.linger));
    if (this.gunOut > 0) {
      const [go, come] = this.phases;
      this.b.setFromMatrixPosition(HOLSTERED).applyMatrix4(this.mHip);
      if (come <= 0) {
        // Rodea la chaqueta en vez de atravesarla.
        hand.lerp(this.b, go * (this.forced ? this.restK : 1));
        if (!this.forced) hand.add(this.c.set(-0.12, 0, -0.03).multiplyScalar(Math.sin(go * Math.PI)));
      } else {
        const [ready, aimed] = [STANCES.listo.pose, STANCES.apunta.pose];
        const sway = Math.sin(this.stride) * (1 - this.stillK) * (p.state === 'suelo' ? 1 : 0);
        this.fromShoulder(ready.rhx, ready.rhy + sway * 0.014, ready.rhz + Math.cos(this.stride * 2) * sway * 0.006, this.a);
        this.a.lerp(this.reach(this.c), this.aimK);
        this.fromShoulder(aimed.rhx, aimed.rhy, aimed.rhz, this.c);
        if (this.forced) this.a.copy(this.forced === 'apunta' ? this.c : this.a);
        this.a.y += this.kick * KICK.rise;
        this.a.addScaledVector(this.aimed(this.c), -this.kick * KICK.back);
        hand.lerpVectors(this.b, this.a, come);
        if (come < 1) hand.add(this.c.set(-0.2, 0.02, -0.02).multiplyScalar(Math.sin(come * Math.PI)));
      }
    }
  }
  /** Ida a la espalda y vuelta con el revólver, de 0 a 1 cada una. */
  private get phases(): readonly [number, number] {
    return [smooth(this.gunOut * 2), smooth(this.gunOut * 2 - 1)];
  }
  /** Brazo casi estirado hacia donde apunta, desde el hombro. */
  private reach(out: Vector3): Vector3 {
    this.fromShoulder(0.02, 0, 0, out);
    return out.addScaledVector(this.aimed(this.d), 0.6);
  }
  private aimed(out: Vector3): Vector3 {
    const [az, el] = [this.aimAz * RAD, this.aimEl * RAD];
    return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  }
  /** Donde la derecha coge la empuñadura mientras la vaina guía la hoja. */
  private hilt(out: Vector3): Vector3 {
    return out.set(0, GRIP, 0).applyMatrix4(drawnBy(this.out, this.w)).applyMatrix4(this.mHip);
  }
  /** La izquierda, siempre en la katana. */
  protected override guide(hand: Vector3, side: 0 | 1): void {
    if (side) hand.copy(this.a.set(0, lerp(HILT, MOUTH, this.mouthK), 0).applyMatrix4(SHEATHED).applyMatrix4(this.mHip));
  }
  private readonly pole = new Vector3();
  protected override elbowPole(side: 0 | 1, flare: number, out: Vector3): Vector3 {
    super.elbowPole(side, flare, out);
    const toward = (v: V3, k: number): void => void (k > 0 && out.lerp(this.pole.set(...v).normalize().transformDirection(this.mChest), k).normalize());
    if (side) {
      // El izquierdo, atrás y hacia fuera: así el antebrazo pasa por encima de la chaqueta.
      toward([0.75, -0.2, -0.75], 1);
      return out;
    }
    const { held } = this;
    if (this.forced) return held.elbow && toward(held.elbow, this.restK), out;
    out.normalize();
    if (this.gunOut > 0) {
      const [go, come] = this.phases;
      toward(STANCES.saca.elbow, go * (1 - come));
      toward(STANCES.listo.elbow, come);
    } else if (this.bladed || this.linger > 0) toward(STANCES.desenvaina.elbow, this.bladed ? this.inSheath : this.linger);
    else toward(STANCES.quieto.elbow, this.stillK);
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
    const along = (side: 0 | 1): Vector3 => this.b.setFromMatrixColumn(this.forearms[side], 1).negate();
    // Izquierda: siempre a lo largo de la katana, con el pulgar hacia el pomo.
    this.w.multiplyMatrices(this.mHip, SHEATHED);
    this.palm(1, this.hand(1, this.a.setFromMatrixColumn(this.w, 1).negate(), along(1), 'front'), this.mouthK < 0.5 ? 'puñoL' : 'vainaL');
    this.emit('vaina', this.w);
    this.emit('tahali', this.w);
    this.guardAt.set(0, PENULTIMA.blade, 0).applyMatrix4(this.w).applyMatrix4(this.mRoot);
    const blade = this.blade.multiplyMatrices(this.mHip, drawnBy(this.out, this.w));
    // Derecha.
    this.n.multiplyMatrices(this.mHip, HOLSTERED);
    this.emit('funda', this.n);
    const [go, come] = this.phases;
    if (come > 0) this.shoot(come);
    else {
      this.gun(this.n);
      if (go > 0.7) this.palm(0, this.m.multiplyMatrices(this.n.multiplyMatrices(this.mHip, HOLSTERED), IN_HAND_BACK), 'tiroR');
      else if (this.bladed || this.linger > 0.35) {
        const k = this.bladed ? this.inSheath : 1;
        this.a.copy(dir).lerp(this.c.setFromMatrixColumn(blade, 1), k).normalize();
        const grip = this.hand(0, this.a, along(0), 'front');
        this.palm(0, grip, 'puñoR');
        // El filo mira hacia donde van los dedos; cerca de la vaina, manda ella.
        if (k < 1) {
          this.mix(this.n.copy(grip).multiply(BLADE_IN_HAND), blade, k);
          // Gire lo que gire, la empuñadura no se sale de los dedos.
          this.a.set(0, -SKELETON.fore, 0).applyMatrix4(grip).sub(this.c.set(0, GRIP, 0).applyMatrix4(blade));
          blade.setPosition(this.c.setFromMatrixPosition(blade).add(this.a));
        }
      } else {
        // El pulgar mira al frente y un poco hacia dentro.
        this.palm(0, this.hand(0, this.a.set(0.35, 0, 1).transformDirection(this.mChest), along(0), 'down'), 'manoR');
      }
    }
    this.emit('katana', blade);
    this.tip.set(0, PENULTIMA.tip, sori(PENULTIMA.tip)).applyMatrix4(blade).applyMatrix4(this.mRoot);
    this.neck.set(0, 0.42, sori(0.42)).applyMatrix4(blade).applyMatrix4(this.mRoot);
    this.skirt();
    const look = this.w.makeTranslation(this.face!.gaze.x * FACE.look!, this.face!.gaze.y * FACE.look! * 0.6, 0).premultiply(this.mHead);
    this.emit('iris', look, this.gleam > 0 ? { r: 0.6 * this.gleam, g: 0.28 * this.gleam, b: 1.9 * this.gleam, boost: 0 } : undefined);
    this.w.multiplyMatrices(this.mRoot, this.mHead);
    this.eyes.forEach((v, i) => v.set((i ? 1 : -1) * EYE[0], EYE[1], EYE[2]).applyMatrix4(this.w));
    for (const p of this.panes) p.matrix.copy(this.w), (p.matrixWorldNeedsUpdate = true);
  }
  private readonly blade = new Matrix4();
  /** El revólver en la mano: de la funda al hombro, del hombro al frente y, en cada tiro, hacia arriba. */
  private shoot(come: number): void {
    const [ahead, above]: readonly [V3, V3] = (this.forced === 'apunta' ? STANCES.apunta : STANCES.listo).aim;
    const barrel = this.a.set(...ahead).normalize().transformDirection(this.mChest);
    const sights = this.b.set(...above).normalize().transformDirection(this.mChest);
    if (!this.forced && this.aimK > 0) {
      const [az, el] = [this.aimAz * RAD, Math.min(110, this.aimEl + this.kick * KICK.up) * RAD];
      barrel.lerp(this.c.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), this.aimK);
      sights.lerp(this.c.set(-Math.sin(az) * Math.sin(el), Math.cos(el), -Math.cos(az) * Math.sin(el)), this.aimK);
    }
    if (come < 1) {
      barrel.lerp(this.c.setFromMatrixColumn(this.n, 1), 1 - come);
      sights.lerp(this.c.setFromMatrixColumn(this.n, 2), 1 - come);
    }
    this.palm(0, this.hand(0, sights, barrel, 'down'), 'tiroR');
    this.gun(this.n.copy(this.m).multiply(IN_HAND));
  }
  private palm(side: 0 | 1, m: Matrix4, fingers: string): void {
    this.emit(side ? 'palmL' : 'palmR', m);
    // La mano suelta no está quieta: se abre con el aire y se cierra al correr o tras un susto.
    if (fingers === 'manoR') {
      const curl = 0.1 * this.life.air + 0.3 * (1 - this.stillK) + 0.25 * this.life.tired;
      m.multiply(this.turn.makeRotationZ(-curl * 0.6).setPosition(0, -SKELETON.fore - 0.02, 0)).multiply(this.n.makeTranslation(0, SKELETON.fore + 0.02, 0));
    }
    this.emit(fingers, m);
  }
  private gun(m: Matrix4): void {
    this.emit('revolver', m);
    this.muzzle.set(0, ULTIMA.muzzle, ULTIMA.axis).applyMatrix4(m).applyMatrix4(this.mRoot);
    this.barrel.setFromMatrixColumn(m, 1).transformDirection(this.mRoot);
    this.emit('tambor', this.w.copy(m).multiply(IN_FRAME).multiply(this.turn.makeRotationY(this.spun * RAD)));
  }
  /** Cada cuarto del vuelo se abre con el muslo que lo empuja, y tira un poco del vecino. */
  private skirt(): void {
    const pitch = this.pitch;
    for (const i of [0, 1] as const) {
      const { hip, knee } = this.legs[i];
      this.a.copy(knee).sub(hip).transformDirection(this.w.copy(this.mHip).invert());
      pitch[i] = Math.atan2(this.a.z, -this.a.y);
    }
    const [go, come] = this.phases;
    const lift = STANCES.saca.sweep * go * (1 - come) * (this.forced ? this.restK : 1);
    const open = (i: number, sz: number): number => Math.min(1.3, Math.max(0, sz * pitch[i as 0 | 1] - 0.18) * 1.2);
    FLOW.forEach(([sx, sz], i) => {
      const me = sx < 0 ? 0 : 1;
      const a = open(me, sz) * 0.85 + open(1 - me, sz) * 0.15;
      // La rodilla que sube también sale un poco hacia fuera.
      this.w.makeRotationX(-sz * a).multiply(this.n.makeRotationZ(sz > 0 ? sx * a * 0.075 : 0)).setPosition(0, FOLD, sz * 0.1).multiply(this.n.makeTranslation(0, -FOLD, -sz * 0.1));
      const sweep = sx < 0 ? lift * (sz < 0 ? 1 : 0.45) : 0;
      if (sweep) {
        // Atrás y a la derecha, girando sobre la costura.
        this.a.set(-0.62, 0, -0.78).multiplyScalar(0.1).setY(FOLD);
        this.turn.makeRotationAxis(this.b.set(-0.78, 0, 0.62), sweep).setPosition(this.a);
        this.w.premultiply(this.turn.multiply(this.n.makeTranslation(-this.a.x, -this.a.y, -this.a.z)));
      }
      this.emit(`vuelo${i}`, this.n.multiplyMatrices(this.mHip, this.w));
    });
  }
  private readonly pitch: [number, number] = [0, 0];
  closeUp(out: Vector3): number {
    if (this.weapon === GUN) return out.copy(this.muzzle).lerp(this.hands[0], 0.6), 1.7;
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
/** Delante de cada pupila, en la cabeza. */
const EYE = [0.036, 0.0805, 0.1095] as const;
const IN_FRAME = new Matrix4().makeTranslation(0, DRUM.y, DRUM.z);
