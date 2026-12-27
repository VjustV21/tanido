import { Euler, Matrix4, Quaternion, Vector3, type Scene } from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import { ticks } from '../core/time';
import type { SimEvent } from '../sim/events';
import { DEBRIS_LIFE, type DebrisField, type DebrisKind } from '../sim/debris';
import { glintAt } from '../sim/enemies/defs';
import type { Enemy } from '../sim/enemies/enemy';
import { boneMatrix, solveTwoBone } from './anim/ik';
import { Batches, type Flash } from './batch';
import { Geo } from './geo';
import { stylized } from './materials';
import { PAL } from './palette';

const RAD = Math.PI / 180;
const ARM = 0.42;

function buildParts() {
  const g = () => new Geo();
  const parts = {
    // --- Pábilo: cera y tela alrededor de una mecha, máscara de bronce sin boca.
    robe: g()
      .lathe([[0.16, 1], [0.24, 0.82], [0.33, 0.5], [0.46, 0.16], [0.52, 0.02]], 7, PAL.cloth, { vary: 0.22 })
      .lathe([[0.17, 1.02], [0.26, 0.84], [0.29, 0.66]], 7, PAL.clothLight, { vary: 0.2 })
      .box(0.09, 0.5, 0.02, PAL.waxDark, { at: [0.12, 0.62, 0.31], rot: [-0.3, 0.2, 0.1] })
      .box(0.06, 0.34, 0.02, PAL.wax, { at: [-0.1, 0.74, 0.27], rot: [-0.3, -0.2, -0.06] }),
    torso: g()
      .cyl(0.2, 0.2, 0.34, 7, PAL.wax, { at: [0, 0.16, 0], scale: [1.1, 1, 0.85], vary: 0.14 })
      .ico(0.13, 0, PAL.waxDark, { at: [0.24, 0.3, 0] })
      .ico(0.13, 0, PAL.waxDark, { at: [-0.24, 0.3, 0] })
      .torus(0.21, 0.035, 8, PAL.bronzeDark, { at: [0, 0.02, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 }),
    mask: g()
      .cyl(0.13, 0.17, 0.3, 7, PAL.wax, { at: [0, 0.14, -0.04], vary: 0.1 })
      .lathe([[0.02, 0.17], [0.1, 0.14], [0.155, 0.04], [0.16, -0.06], [0.11, -0.16], [0.03, -0.2]], 8, PAL.bronze, {
        at: [0, 0.13, 0.06], rot: [0, 0, 0], scale: [1, 1.05, 0.8], vary: 0.2,
      })
      .box(0.075, 0.022, 0.03, PAL.coral, { at: [0.062, 0.17, 0.172], rot: [0, 0.35, 0.28], glow: 2.6 })
      .box(0.075, 0.022, 0.03, PAL.coral, { at: [-0.062, 0.17, 0.172], rot: [0, -0.35, -0.28], glow: 2.6 })
      .box(0.012, 0.09, 0.02, PAL.bronzeDark, { at: [0, 0.03, 0.18] })
      .cyl(0.012, 0.018, 0.12, 4, PAL.abyss, { at: [0, 0.34, -0.02] }),
    flame: g()
      .cone(0.055, 0.2, 5, PAL.coralHot, { at: [0, 0.1, 0], glow: 3 })
      .ico(0.055, 0, PAL.coral, { at: [0, 0.02, 0], glow: 3 }),
    limb: g().cyl(0.05, 0.036, ARM, 5, PAL.waxDark, { at: [0, -ARM / 2, 0], vary: 0.16 }),
    claw: g()
      .cyl(0.04, 0.075, ARM * 0.8, 5, PAL.clothLight, { at: [0, -ARM * 0.4, 0], vary: 0.2 })
      .cone(0.03, 0.34, 4, PAL.bronze, { at: [0.05, -ARM - 0.1, 0.02], rot: [Math.PI, 0, 0.12] })
      .cone(0.03, 0.4, 4, PAL.bronze, { at: [0, -ARM - 0.13, 0.04], rot: [Math.PI - 0.1, 0, 0] })
      .cone(0.03, 0.34, 4, PAL.bronze, { at: [-0.05, -ARM - 0.1, 0.02], rot: [Math.PI, 0, -0.12] }),
    // --- Muñecos
    dummy: g()
      .cyl(0.05, 0.06, 0.9, 6, PAL.wood, { at: [0, 0.45, 0] })
      .cyl(0.42, 0.5, 0.12, 8, PAL.stoneDark, { at: [0, 0.06, 0] })
      .cyl(0.26, 0.2, 0.62, 8, PAL.straw, { at: [0, 1.12, 0], vary: 0.25 })
      .torus(0.25, 0.028, 9, PAL.wood, { at: [0, 0.98, 0], rot: [Math.PI / 2, 0, 0] })
      .torus(0.27, 0.028, 9, PAL.wood, { at: [0, 1.28, 0], rot: [Math.PI / 2, 0, 0] })
      .cyl(0.045, 0.045, 1.15, 5, PAL.wood, { at: [0, 1.28, 0], rot: [0, 0, Math.PI / 2] })
      .ico(0.17, 1, PAL.straw, { at: [0, 1.62, 0], vary: 0.25 })
      .box(0.14, 0.03, 0.03, PAL.coral, { at: [0, 1.64, 0.16], glow: 0.8 }),
    plates: g()
      .cyl(0.33, 0.27, 0.66, 6, PAL.bronze, { at: [0, 1.13, 0], vary: 0.25 })
      .torus(0.33, 0.03, 6, PAL.patina, { at: [0, 1.44, 0], rot: [Math.PI / 2, 0, 0] })
      .torus(0.29, 0.03, 6, PAL.patina, { at: [0, 0.84, 0], rot: [Math.PI / 2, 0, 0] })
      .box(0.34, 0.3, 0.08, PAL.bronzeDark, { at: [0.46, 1.42, 0], rot: [0, 0, -0.4], vary: 0.2 })
      .box(0.34, 0.3, 0.08, PAL.bronzeDark, { at: [-0.46, 1.42, 0], rot: [0, 0, 0.4], vary: 0.2 })
      .lathe([[0.02, 0.26], [0.13, 0.2], [0.2, 0.04], [0.23, -0.06]], 7, PAL.bronze, { at: [0, 1.62, 0], vary: 0.2 }),
    metroBase: g()
      .cyl(0.3, 0.62, 1.9, 4, PAL.bronzeDark, { at: [0, 0.95, 0], rot: [0, Math.PI / 4, 0], vary: 0.2 })
      .box(0.08, 1.5, 0.05, PAL.coral, { at: [0, 0.95, 0.35], rot: [-0.165, 0, 0], glow: 0.35 })
      .cyl(0.36, 0.36, 0.1, 4, PAL.bronze, { at: [0, 1.95, 0], rot: [0, Math.PI / 4, 0] })
      .ico(0.13, 0, PAL.patina, { at: [0, 2.1, 0] }),
    metroArm: g()
      .box(0.08, 0.06, 2.7, PAL.bronze, { at: [0, 0, 1.35] })
      .cyl(0.2, 0.3, 0.42, 6, PAL.bronze, { at: [0, 0, 2.7], rot: [Math.PI / 2, 0, 0], vary: 0.2 })
      .box(0.34, 0.05, 0.05, PAL.coral, { at: [0, 0.1, 2.5], glow: 1.6 }),
    bellFrame: g()
      .cyl(0.07, 0.1, 2.5, 5, PAL.stone, { at: [0.75, 1.25, 0], vary: 0.2 })
      .cyl(0.07, 0.1, 2.5, 5, PAL.stone, { at: [-0.75, 1.25, 0], vary: 0.2 })
      .box(1.9, 0.14, 0.2, PAL.stoneDark, { at: [0, 2.5, 0] })
      .box(2, 0.12, 0.7, PAL.stoneDark, { at: [0, 0.06, 0] }),
    bell: g()
      .lathe([[0.02, 0], [0.14, -0.02], [0.23, -0.12], [0.28, -0.4], [0.36, -0.68], [0.48, -0.86], [0.46, -0.9]], 10, PAL.bronze, { vary: 0.18 })
      .torus(0.3, 0.02, 10, PAL.patina, { at: [0, -0.46, 0], rot: [Math.PI / 2, 0, 0] })
      .ico(0.09, 0, PAL.coral, { at: [0, -0.92, 0], glow: 1.6 }),
    ember: g().ico(0.07, 0, PAL.coral, { glow: 2.2 }),
    // --- Restos
    scrapWax: g().ico(0.16, 0, PAL.wax, { scale: [1, 0.7, 1], vary: 0.2 }),
    scrapCloth: g().box(0.4, 0.04, 0.34, PAL.clothLight, { rot: [0.1, 0, 0.2], vary: 0.2 }),
    scrapClaw: g()
      .cone(0.03, 0.36, 4, PAL.bronze, { at: [0.05, 0, 0], rot: [0, 0, 0.12] })
      .cone(0.03, 0.4, 4, PAL.bronze, { rot: [0.1, 0, 0] })
      .cone(0.03, 0.36, 4, PAL.bronze, { at: [-0.05, 0, 0], rot: [0, 0, -0.12] }),
    scrapMask: g().lathe([[0.02, 0.17], [0.1, 0.14], [0.155, 0.04], [0.16, -0.06], [0.11, -0.16], [0.03, -0.2]], 8, PAL.bronze, { scale: [1, 1.05, 0.6], vary: 0.2 }),
  };
  return Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.build()])) as Record<keyof typeof parts, ReturnType<Geo['build']>>;
}
type PartKey = keyof ReturnType<typeof buildParts>;
const SCRAP: Record<DebrisKind, PartKey> = { mascara: 'scrapMask', garra: 'scrapClaw', cera: 'scrapWax', tela: 'scrapCloth' };

/** Estado visual suavizado de un enemigo. */
interface Look {
  flash: number;
  cold: number;
  flame: number;
  pitch: number;
  twist: number;
  roll: number;
  sink: number;
  tumble: number;
  hand: [Vector3, Vector3];
  wobble: number;
  wobbleV: number;
  wobbleYaw: number;
}

export class EnemyRigs {
  private readonly parts: Batches<PartKey>;
  private readonly looks = new Map<number, Look>();
  private readonly root = new Matrix4();
  private readonly m = new Matrix4();
  private readonly m2 = new Matrix4();
  private readonly torso = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly v = Array.from({ length: 8 }, () => new Vector3());
  private readonly one = new Vector3(1, 1, 1);
  private readonly flash: Flash = { r: 0, g: 0, b: 0, boost: 0 };
  /** 0..1, de las opciones de accesibilidad. */
  flashScale = 1;
  /** Posición dibujada (interpolada) de cada enemigo, para interfaz y cámara. */
  readonly drawn = new Map<number, Vector3>();

  constructor(scene: Scene) {
    this.parts = new Batches(scene, buildParts(), stylized({ instanced: true, rim: 0.8 }), 72);
  }

  private look(e: Enemy): Look {
    let l = this.looks.get(e.id);
    if (!l) {
      l = {
        flash: 0, cold: 0, flame: 1, pitch: 0, twist: 0, roll: 0, sink: 1.6, tumble: 0,
        hand: [new Vector3(-0.4, 0.8, 0.3), new Vector3(0.4, 0.8, 0.3)],
        wobble: 0, wobbleV: 0, wobbleYaw: 0,
      };
      this.looks.set(e.id, l);
    }
    return l;
  }

  onEvent(e: SimEvent): void {
    if (e.type === 'hit') {
      const l = this.looks.get(e.targetId);
      if (!l) return;
      l.flash = e.reaction === 'guardia' ? 0.45 : 1;
      l.wobbleV += e.power === 'ligero' ? 6 : 11;
      l.wobbleYaw = e.yaw;
    } else if (e.type === 'glint') {
      const l = this.looks.get(e.enemyId);
      if (l) l.cold = 1;
    } else if (e.type === 'death') {
      this.looks.delete(e.enemyId);
      this.drawn.delete(e.enemyId);
    }
  }

  reset(): void {
    this.looks.clear();
    this.drawn.clear();
  }

  private rot(x: number, y: number, z: number): Quaternion {
    return this.q.setFromEuler(this.e.set(x * RAD, y * RAD, z * RAD, 'YXZ'));
  }

  update(enemies: readonly Enemy[], debris: DebrisField, alpha: number, dt: number, slowed: boolean, now: number): void {
    for (const e of enemies) {
      const l = this.look(e);
      const p = this.v[0]!.set(lerp(e.prevPos.x, e.pos.x, alpha), lerp(e.prevPos.y, e.pos.y, alpha), lerp(e.prevPos.z, e.pos.z, alpha));
      let d = this.drawn.get(e.id);
      if (!d) this.drawn.set(e.id, (d = new Vector3()));
      d.copy(p);
      // Vibración de hitstop: la víctima tiembla, el golpe se siente sólido.
      if (e.freeze > 0 && e.sinceHit < 3) {
        const k = 0.05;
        p.x += Math.sin(now * 190 + e.seed * 9) * k;
        p.z += Math.cos(now * 170 + e.seed * 5) * k;
      }
      const yaw = e.prevYaw + wrapAngle(e.yaw - e.prevYaw) * alpha;
      const ldt = e.freeze > 0 ? 0 : slowed ? dt * 0.18 : dt;
      l.flash = damp(l.flash, 0, e.freeze > 0 ? 9 : 18, dt);
      l.cold = damp(l.cold, 0, 7, ldt);
      l.wobbleV += (-l.wobble * 260 - l.wobbleV * 11) * Math.min(ldt, 0.02);
      l.wobble += l.wobbleV * Math.min(ldt, 0.02);
      const fl = this.flash;
      const w = l.flash * this.flashScale;
      const c = l.cold * (0.35 + 0.65 * this.flashScale);
      fl.r = w * 0.6 + c * 0.36 + (slowed ? 0.02 : 0);
      fl.g = w * 0.3 + c * 0.42 + (slowed ? 0.07 : 0);
      fl.b = w * 0.22 + c * 0.48 + (slowed ? 0.16 : 0);
      fl.boost = l.cold * 1.2;

      if (e.def.brain === 'acoso') this.pabilo(e, l, p, yaw, ldt, now);
      else if (e.def.brain === 'metronomo') this.metronome(e, l, p, yaw, alpha);
      else if (e.def.brain === 'campana') this.bell(e, l, p, yaw, now);
      else this.dummy(e, l, p, yaw, ldt);
    }

    const fl = this.flash;
    fl.r = fl.g = fl.b = fl.boost = 0;
    for (const d of debris.items) {
      const t = d.body.translation();
      const r = d.body.rotation();
      const s = clamp(d.life / 30, 0, 1) * (d.life > DEBRIS_LIFE - 2 ? 0.8 : 1);
      this.v[0]!.set(lerp(d.prev.p.x, t.x, alpha), lerp(d.prev.p.y, t.y, alpha), lerp(d.prev.p.z, t.z, alpha));
      this.q.set(d.prev.q.x, d.prev.q.y, d.prev.q.z, d.prev.q.w).slerp(new Quaternion(r.x, r.y, r.z, r.w), alpha);
      this.parts.push(SCRAP[d.kind], this.m.compose(this.v[0]!, this.q, this.v[1]!.setScalar(s)));
    }
    this.parts.flush();
  }

  private pabilo(e: Enemy, l: Look, p: Vector3, yaw: number, dt: number, now: number): void {
    const t = e.fsm.t;
    const [hR, hL] = l.hand;
    const goR = this.v[1]!;
    const goL = this.v[2]!;
    const idle = Math.sin(now * 2.4 + e.seed * 20);
    let pitch = 10 + idle * 2;
    let twist = 0;
    let roll = idle * 2;
    let sink = 0;
    let flame = 1;
    let tumble = 0;
    let rate = 12;
    goR.set(-0.36, 0.72 + idle * 0.03, 0.34);
    goL.set(0.36, 0.72 - idle * 0.03, 0.34);

    switch (e.state) {
      case 'aparecer':
        sink = 1.7 * (1 - clamp(t / 36, 0, 1)) ** 2;
        goR.set(-0.5, 1.7, 0.1);
        goL.set(0.5, 1.7, 0.1);
        break;
      case 'ataque': {
        const a = e.attack!;
        const strikes = a.strikes;
        let i = 0;
        while (i < strikes.length - 1 && t > ticks(strikes[i]!.to) + 4) i++;
        const s = strikes[i]!;
        const k = clamp((t - ticks(s.from)) / Math.max(1, ticks(s.to) - ticks(s.from)), 0, 1);
        const side = i % 2 === 0 ? 1 : -1;
        if (t <= ticks(s.from)) {
          // Anuncio: la mecha crece, el brazo se arma y se queda ahí. Silueta inconfundible.
          const w = clamp(t / ticks(s.from), 0, 1);
          // Tras el destello se tensa un punto más: el golpe se ve venir también en la silueta.
          const coil = clamp((t - ticks(glintAt(a, i))) / 8, 0, 1);
          flame = 2.4 + w * 2.6 + coil * 1.4;
          rate = 13;
          if (a.id === 'abalanzo') {
            pitch = 34 + coil * 8;
            sink = 0.34 + coil * 0.16;
            goR.set(-0.75, 1.25, -0.5);
            goL.set(0.75, 1.25, -0.5);
          } else {
            pitch = -12 - coil * 10;
            twist = (-48 - coil * 22) * side;
            goR.set(side > 0 ? -0.72 : -0.3, side > 0 ? 1.75 : 0.8, side > 0 ? -0.25 : 0.4);
            goL.set(side > 0 ? 0.3 : 0.72, side > 0 ? 0.8 : 1.75, side > 0 ? 0.4 : -0.25);
          }
        } else {
          rate = 34;
          flame = 1.3;
          const over = t > ticks(s.to);
          if (a.id === 'abalanzo') {
            pitch = 48;
            sink = 0.1;
            goR.set(-0.22 + k * 0.1, 0.95 - k * 0.3, 1);
            goL.set(0.22 - k * 0.1, 0.95 - k * 0.3, 1);
          } else {
            pitch = 30;
            twist = lerp(-20, 58, k) * side;
            const reach = goR;
            const other = goL;
            const target = side > 0 ? reach : other;
            target.set(lerp(-0.7, 0.55, k) * side, lerp(1.4, 0.6, k), lerp(0.7, 0.75, k));
          }
          if (over && i === strikes.length - 1) {
            rate = 7;
            pitch = 32;
            sink = 0.1;
          }
        }
        break;
      }
      case 'retroceso': {
        const k = 1 - clamp(t / 24, 0, 1);
        pitch = -34 * k;
        roll = Math.sin(e.seed * 40) * 18 * k;
        goR.set(-0.6, 1.1, 0.4);
        goL.set(0.6, 1.1, 0.4);
        rate = 30;
        flame = 0.4;
        break;
      }
      case 'aire':
        tumble = -70 - (1 - clamp(e.vel.y / 14, -1, 1)) * 40;
        goR.set(-0.75, 1.5, 0.2);
        goL.set(0.75, 1.5, 0.2);
        rate = 14;
        flame = 0.5;
        break;
      case 'caido':
        tumble = -88;
        goR.set(-0.8, 1.2, -0.1);
        goL.set(0.8, 1.2, -0.1);
        rate = 22;
        flame = 0.35;
        break;
      case 'levanta':
        tumble = -88 * (1 - clamp(t / 20, 0, 1));
        pitch = 30;
        break;
      case 'aturdido':
        pitch = 34 + Math.sin(now * 5) * 4;
        roll = Math.sin(now * 3.4) * 12;
        sink = 0.16;
        goR.set(-0.3, 0.42, 0.3);
        goL.set(0.3, 0.42, 0.3);
        flame = 0.25;
        break;
      default: {
        const sp = Math.hypot(e.vel.x, e.vel.z);
        pitch += sp * 3.4;
        if (sp > 4) {
          goR.set(-0.5, 0.95, -0.1);
          goL.set(0.5, 0.95, -0.1);
        }
      }
    }

    l.pitch = damp(l.pitch, pitch, rate, dt);
    l.twist = damp(l.twist, twist, rate, dt);
    l.roll = damp(l.roll, roll, rate, dt);
    l.sink = damp(l.sink, sink, rate, dt);
    l.tumble = damp(l.tumble, tumble, 13, dt);
    l.flame = damp(l.flame, flame, 10, dt);
    const f = 1 - Math.exp(-rate * dt);
    hR.lerp(goR, f);
    hL.lerp(goL, f);

    this.root.compose(p, this.rot(0, yaw / RAD, 0), this.one);
    this.root.multiply(this.m.makeTranslation(0, -l.sink, 0));
    if (Math.abs(l.tumble) > 0.5) {
      const h = 0.75;
      this.root.multiply(this.m.makeTranslation(0, h * (1 - Math.abs(l.tumble) / 200), 0)).multiply(this.m.makeRotationX(l.tumble * RAD)).multiply(this.m.makeTranslation(0, -h, 0));
    }
    this.shake(l, yaw);

    this.m2.compose(this.v[3]!.set(0, 0, 0), this.rot(l.pitch * 0.25, l.twist * 0.2, l.roll * 0.4), this.one);
    this.push('robe', this.m2);
    this.torso.compose(this.v[3]!.set(0, 0.94, Math.sin(l.pitch * RAD) * 0.22), this.rot(l.pitch, l.twist, l.roll), this.one);
    this.push('torso', this.torso);
    this.m2.compose(this.v[3]!.set(0, 0.4, 0.05), this.rot(-l.pitch * 0.7, -l.twist * 0.6, l.roll * 0.5), this.one).premultiply(this.torso);
    this.push('mask', this.m2);
    const flick = 1 + Math.sin(now * 23 + e.seed * 50) * 0.12;
    this.m.compose(this.v[3]!.set(0, 0.4, -0.02), this.rot(-l.pitch * 0.2, 0, 0), this.v[4]!.set(0.7 + l.flame * 0.3, l.flame * flick, 0.7 + l.flame * 0.3)).premultiply(this.m2);
    this.push('flame', this.m);

    this.arm(-1, hR);
    this.arm(1, hL);
  }

  private arm(side: 1 | -1, hand: Vector3): void {
    const sh = this.v[3]!.set(side * 0.26, 0.3, 0).applyMatrix4(this.torso);
    const end = this.v[4]!.copy(hand);
    const mid = this.v[5]!;
    const pole = this.v[6]!.set(side * 0.9, -0.3, -0.6);
    solveTwoBone(sh, end, ARM, ARM, pole, mid);
    this.push('limb', boneMatrix(sh, mid, pole, this.m2));
    this.push('claw', boneMatrix(mid, end, pole.set(0, 0.2, 1), this.m2));
  }

  /** Bamboleo elástico en la dirección del golpe, sobre el espacio raíz. */
  private shake(l: Look, yaw: number): void {
    if (Math.abs(l.wobble) < 0.002) return;
    const a = l.wobbleYaw - yaw;
    this.root.multiply(this.m.makeRotationAxis(this.v[3]!.set(Math.cos(a), 0, -Math.sin(a)), clamp(l.wobble, -0.7, 0.7)));
  }

  private dummy(e: Enemy, l: Look, p: Vector3, yaw: number, dt: number): void {
    const air = e.state === 'aire' ? -60 : e.state === 'caido' ? -86 : 0;
    l.tumble = damp(l.tumble, air, 14, dt);
    const stun = e.state === 'aturdido' ? Math.sin(e.fsm.t * 0.12) * 9 : 0;
    this.root.compose(p, this.rot(0, yaw / RAD, stun), this.one);
    if (Math.abs(l.tumble) > 0.5) {
      this.root.multiply(this.m.makeTranslation(0, 0.7 * (1 - Math.abs(l.tumble) / 180), 0)).multiply(this.m.makeRotationX(l.tumble * RAD)).multiply(this.m.makeTranslation(0, -0.7, 0));
    }
    this.shake(l, yaw);
    this.push('dummy', this.m2.identity());
    if (e.def.guard > 0 && e.guard > 0) this.push('plates', this.m2.identity());
  }

  private metronome(e: Enemy, l: Look, p: Vector3, yaw: number, alpha: number): void {
    this.root.compose(p, this.rot(0, yaw / RAD, 0), this.one);
    this.shake(l, yaw);
    this.push('metroBase', this.m2.identity());
    // Brazo pendular: se arma a la derecha y barre hacia la izquierda.
    const a = e.attack;
    let sweep = Math.sin(performance.now() * 0.002) * 8 - 90;
    let lift = 0;
    if (a && e.state === 'ataque') {
      const t = (e.freeze > 0 ? e.fsm.t : e.fsm.t - 1 + alpha);
      const s = a.strikes[0]!;
      const w = ticks(s.from);
      const k = clamp((t - w) / (ticks(s.to) - w), 0, 1);
      const back = clamp((t - ticks(s.to)) / ticks(a.recovery), 0, 1);
      const arm = clamp(t / (w * 0.5), 0, 1);
      sweep = t < w ? lerp(-90, -128, arm * (2 - arm)) : lerp(lerp(-128, 80, k), -90, back * back * (3 - 2 * back));
      lift = t < w ? arm * 14 : 14 * (1 - k);
    } else if (e.state === 'aturdido') {
      sweep = -100 + Math.sin(e.fsm.t * 0.3) * 30 * Math.exp(-e.fsm.t * 0.03);
      lift = -24;
    }
    this.m2.compose(this.v[3]!.set(0, 1.15, 0), this.rot(-lift, sweep, 0), this.one);
    this.push('metroArm', this.m2);
  }

  private bell(e: Enemy, l: Look, p: Vector3, yaw: number, now: number): void {
    const s = e.calls >= 10 ? 1.35 : e.calls > 1 ? 1.12 : 0.95;
    this.root.compose(p, this.rot(0, yaw / RAD, 0), this.v[3]!.setScalar(s));
    const swing = l.wobble * 1.6;
    this.push('bellFrame', this.m2.identity());
    const a = l.wobbleYaw - yaw;
    this.m2.compose(this.v[3]!.set(0, 2.42, 0), this.q.setFromAxisAngle(this.v[4]!.set(Math.cos(a), 0, -Math.sin(a)), -swing), this.one);
    this.push('bell', this.m2);
    // Tantas brasas como Mudos llama.
    for (let i = 0; i < e.calls; i++) {
      const x = (i - (e.calls - 1) / 2) * 0.17;
      this.m2.makeTranslation(x, 2.72 + Math.sin(now * 2 + i) * 0.03, 0);
      this.push('ember', this.m2);
    }
  }

  private readonly out = new Matrix4();
  private push(k: PartKey, local: Matrix4): void {
    this.parts.push(k, this.out.multiplyMatrices(this.root, local), this.flash);
  }
}
