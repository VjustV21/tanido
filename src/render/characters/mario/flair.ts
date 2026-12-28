import { Color, Vector3, type Object3D } from 'three';
import { clamp, damp, dampAngle, yawTo } from '../../../core/math';
import { CHARACTERS } from '../../../sim/characters';
import { MAX_CATS } from '../../../sim/cats';
import type { Enemy } from '../../../sim/enemies/enemy';
import type { SimEvent } from '../../../sim/events';
import type { Player } from '../../../sim/player/player';
import type { Effects } from '../../fx/effects';
import { Strips } from '../../fx/strips';
import type { Flair } from '../../look';
import { PAL } from '../../palette';
import type { PerformerFrame } from '../../performer';
import { CAT_SIZE, CatTroupe, STAND, type CatPose } from './catTroupe';
import type { MarioRig } from './rig';

const DUST = PAL.stoneLight.clone().lerp(PAL.mist, 0.3);
const CLAW = new Color(0.95, 0.24, 0.07);
const CLAW_FULL = new Color(1.25, 0.55, 0.1);
const EYES = new Color(0.5, 1, 0.25);
const WHEAT = new Color(1.1, 0.78, 0.3);
/** El gato gigante: luz tenue, para que no tape la pelea. */
const BIG = 7.2;
const BIG_LIGHT = new Color(0.17, 0.115, 0.04);
const DELAY = CHARACTERS.mario.echo.delay / 60;

/** Zarpazo del gigante: tres uñas que cruzan a la víctima. */
interface Swipe {
  p: Vector3;
  t: number;
  side: 1 | -1;
}

/** Lo que solo tiene Mario: sus gatos, los arañazos que dejan y el gigante del Repique. */
export class MarioFlair implements Flair {
  private readonly cats: CatTroupe;
  private readonly strips: Strips;
  private readonly swipes: Swipe[] = [];
  private clock = 0;
  /** Presencia del gigante, de 0 a 1, y dónde está. */
  private big = 0;
  private readonly bigAt = new Vector3();
  private bigYaw = 0;
  private side: 1 | -1 = 1;
  /** Enemigo al que la cadena está trayendo, y segundos que le quedan. */
  private haul: { e: Enemy; left: number } | null = null;
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly d = new Vector3();

  constructor(scene: Object3D, private readonly fx: Effects, private readonly rig: MarioRig) {
    this.cats = new CatTroupe(scene);
    this.strips = new Strips(scene, 900);
  }

  onEvent(e: SimEvent, p: Player): void {
    const { particles } = this.fx;
    switch (e.type) {
      case 'cat':
        this.a.set(e.pos.x, e.pos.y + 0.08, e.pos.z);
        particles.puffs(this.a, e.on ? 3 : 5, 0.1, e.on ? 0.9 : 1.3, DUST, e.on ? 0.26 : 0.36, e.on ? 0.24 : 0.34);
        break;
      case 'collect': {
        this.a.set(e.pos.x, e.pos.y, e.pos.z);
        const c = e.count >= 3 ? CLAW_FULL : CLAW;
        particles.add('ring', this.a, { color: c, size: 0.8 + e.count * 0.5, grow: 0.6, max: 0.22, alpha: 0.7, face: e.yaw });
        particles.sparks(this.a, e.yaw, 6 + e.count * 6, 13 + e.count * 3, 1.3, c, 0.045, 0.3, 0.02);
        this.fx.jolt(e.yaw, 0.1, 0.03 + e.count * 0.035);
        break;
      }
      case 'hookGrab':
        if (e.mode === 'traer' && p.target) this.haul = { e: p.target, left: 0.24 };
        break;
      case 'hit':
        // El eco del Repique llega con retraso: la zarpa se levanta ahora y cae con él.
        if (this.big > 0.2 && e.attack && !e.lethal && p.sim.repique.active && this.swipes.length < 5) {
          this.side = this.side === 1 ? -1 : 1;
          this.swipes.push({ p: new Vector3(e.pos.x, e.pos.y, e.pos.z), t: -DELAY - Math.ceil((e.hitstop * 60) / 1000) / 60, side: this.side });
        }
        break;
      case 'repique':
        if (e.on) {
          this.bigAt.set(e.pos.x, e.pos.y, e.pos.z);
          this.bigYaw = this.rig.yaw;
        }
        break;
      case 'respawn':
        this.haul = null;
        this.swipes.length = 0;
    }
  }

  update(p: Player, f: PerformerFrame): void {
    this.clock += f.sdt;
    this.cats.play(p.sim.cats.items, f.alpha, f.sdt, this.clock);
    this.chain(p, f);
    this.marks(f);
    this.giant(p, f);
    this.cats.flush();
    this.strips.flush();
  }

  /** Arañazos: tres rayas por marca, repartidas por el cuerpo. Con tres, arden: es el momento de la Barra. */
  private marks({ enemies = [], drawn }: PerformerFrame): void {
    for (const e of enemies) {
      if (!e.alive || !e.seals) continue;
      const at = drawn?.get(e.id) ?? e.pos;
      const full = e.seals >= 3;
      const pulse = full ? 0.85 + Math.sin(this.clock * 14) * 0.25 : 0.75;
      for (let i = 0; i < e.seals; i++) {
        // Giran despacio alrededor: siempre se ve alguna.
        const a = this.clock * (full ? 1.8 : 0.9) + (i / e.seals) * Math.PI * 2 + e.id;
        const r = e.radius + 0.12;
        const [s, c] = [Math.sin(a), Math.cos(a)];
        for (const k of [-1, 0, 1]) {
          this.strips.begin();
          for (let j = 0; j <= 5; j++) {
            const u = j / 5 - 0.5;
            const off = k * 0.085 + u * 0.16;
            this.a.set(at.x + s * r + c * off, at.y + e.height * (0.5 + (i % 2) * 0.14) - u * 0.38, at.z + c * r - s * off);
            this.d.set(c * 0.16, -0.38, -s * 0.16);
            this.strips.to(this.a, this.d, 0.026 * Math.sin((j / 5) * Math.PI) + 0.002, full ? CLAW_FULL : CLAW, pulse);
          }
        }
      }
    }
  }

  /** El gancho: seis gatos agarrados unos a otros, estirados como solo se estira un gato. */
  private chain(p: Player, f: PerformerFrame): void {
    const from = this.rig.hands[0];
    let goal: Vector3 | null = null;
    let reach = 1;
    if (p.state === 'gancho') {
      const at = p.hookPoint();
      const { yaw } = this.rig;
      goal = at ? this.b.set(at.x, at.y, at.z) : this.b.set(from.x + Math.sin(yaw) * 6, from.y + 0.5, from.z + Math.cos(yaw) * 6);
      if (p.hook?.mode !== 'ir') reach = at ? clamp(p.fsm.t / 9, 0.05, 1) : clamp(Math.min(p.fsm.t / 9, (22 - p.fsm.t) / 9), 0.05, 1);
      this.haul = p.hook?.mode === 'ir' ? null : this.haul;
    } else if (this.haul) {
      const { e } = this.haul;
      this.haul.left -= f.sdt;
      if (this.haul.left <= 0 || !e.alive) this.haul = null;
      else {
        const at = f.drawn?.get(e.id) ?? e.pos;
        goal = this.b.set(at.x, at.y + e.height * 0.55, at.z);
      }
    }
    if (!goal) return;
    const end = goal.clone().lerp(from, 1 - reach);
    const along = this.d.subVectors(end, from);
    const len = along.length();
    if (len < 0.4) return;
    const yaw = Math.atan2(along.x, along.z);
    const pitch = Math.asin(clamp(along.y / len, -1, 1));
    const n = Math.min(MAX_CATS, Math.max(2, Math.ceil(len / 0.9)));
    const each = len / n;
    this.strips.begin();
    for (let i = 0; i <= 12; i++) this.strips.to(this.a.lerpVectors(from, end, i / 12), along, 0.022, WHEAT, 0.7);
    for (let i = 0; i < n; i++) {
      const wave = Math.sin(this.clock * 16 + i * 1.9);
      this.a.lerpVectors(from, end, (i + 0.5) / n);
      this.a.y -= 0.148 * CAT_SIZE - wave * 0.05;
      const pose: CatPose = { ...STAND, pitch, roll: wave * 0.2, long: clamp((each / (0.5 * CAT_SIZE)) * 0.92, 0.8, 3.4), legs: [1.5, 1.4, -1.45, -1.5], nod: 0.1, tail: 0.06, curl: 0.02, wag: wave * 0.05 };
      this.cats.draw(i % 4, this.a, yaw, CAT_SIZE, pose);
    }
  }

  /** El gigante acompaña a un lado, algo adelantado: detrás taparía la cámara. */
  private giant(p: Player, { sdt, ringing = false }: PerformerFrame): void {
    this.big = damp(this.big, ringing ? 1 : 0, ringing ? 7 : 5, sdt);
    if (this.big < 0.02) {
      this.swipes.length = 0;
      return;
    }
    const foe = p.target?.alive ? p.target : null;
    const { root, yaw } = this.rig;
    const goal = foe ? yawTo(this.bigAt, foe.pos) : yaw;
    this.bigYaw = dampAngle(this.bigYaw, goal, 7, sdt);
    this.a.set(root.x - Math.cos(yaw) * 2.5 + Math.sin(yaw) * 0.6, root.y, root.z + Math.sin(yaw) * 2.5 + Math.cos(yaw) * 0.6);
    this.bigAt.lerp(this.a, 1 - Math.exp(-6 * sdt));
    let lunge = 0;
    const legs: [number, number, number, number] = [0, 0, 0, 0];
    for (let i = this.swipes.length - 1; i >= 0; i--) {
      const s = this.swipes[i]!;
      s.t += sdt;
      if (s.t > 0.2) {
        this.swipes.splice(i, 1);
        continue;
      }
      // Levanta la zarpa, y la baja justo cuando suena el eco.
      const raise = s.t < -0.03 ? clamp((s.t + 0.2) / 0.12, 0, 1) : clamp(1 - (s.t + 0.03) / 0.05, 0, 1);
      legs[s.side > 0 ? 0 : 1] = Math.max(legs[s.side > 0 ? 0 : 1]!, 0.5 + raise * 1.5);
      lunge = Math.max(lunge, s.t > -0.03 ? 1 - s.t / 0.2 : 0.3);
      if (s.t >= -0.02) this.slash(s);
    }
    const breath = Math.sin(this.clock * 3) * 0.012;
    this.cats.draw(0, this.bigAt, this.bigYaw, BIG * (0.6 + 0.4 * this.big), {
      ...STAND, pitch: 0.12 + lunge * 0.1, lift: breath, legs, nod: -0.1 - lunge * 0.2, tail: 1.1, curl: 0.25, wag: Math.sin(this.clock * 2.4) * 0.2,
    }, BIG_LIGHT.clone().multiplyScalar(this.big * (1 + lunge * 0.8)));
    // Los ojos, encendidos: dos rendijas que se abren al dar el zarpazo.
    for (const eye of this.cats.eyes) {
      this.strips.begin();
      for (let i = 0; i <= 4; i++) this.strips.to(this.a.copy(eye).setY(eye.y + (i / 4 - 0.5) * 0.2), this.d.set(0, 1, 0), (0.05 + lunge * 0.035) * Math.sin((i / 4) * Math.PI), EYES, this.big);
    }
  }

  /** Tres tajos de luz que cruzan el sitio del golpe. */
  private slash(s: Swipe): void {
    const k = clamp((s.t + 0.02) / 0.07, 0, 1);
    const fade = 1 - clamp((s.t - 0.05) / 0.14, 0, 1);
    const [sn, cs] = [Math.sin(this.bigYaw), Math.cos(this.bigYaw)];
    for (const j of [-1, 0, 1]) {
      this.strips.begin();
      for (let i = 0; i <= 10; i++) {
        const u = (i / 10) * k;
        const x = s.side * (0.95 - u * 1.9) + j * 0.12;
        this.a.set(s.p.x + cs * x - sn * 0.35, s.p.y + 1 - u * 2 + j * 0.24, s.p.z - sn * x - cs * 0.35);
        this.d.set(-cs * s.side, -1, sn * s.side);
        this.strips.to(this.a, this.d, 0.09 * Math.sin((i / 10) * Math.PI) + 0.004, CLAW_FULL, fade * 0.9);
      }
    }
  }
}
