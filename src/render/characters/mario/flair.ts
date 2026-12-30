import { Color, Vector3, type Object3D } from 'three';
import { clamp } from '../../../core/math';
import { MAX_CATS } from '../../../sim/cats';
import type { Enemy } from '../../../sim/enemies/enemy';
import type { SimEvent } from '../../../sim/events';
import type { Player } from '../../../sim/player/player';
import type { Effects } from '../../fx/effects';
import { YarnBalls } from '../../chapters/yarn';
import { Strips } from '../../fx/strips';
import type { Flair } from '../../look';
import { PAL } from '../../palette';
import type { PerformerFrame } from '../../performer';
import { FUME, Fumes } from './fumes';
import { CAT_SIZE, CatTroupe, STAND, type CatPose } from './catTroupe';
import type { MarioRig } from './rig';

const DUST = PAL.stoneLight.clone().lerp(PAL.mist, 0.3);
const CLAW = new Color(0.95, 0.24, 0.07);
const CLAW_FULL = new Color(1.25, 0.55, 0.1);
const WHEAT = new Color(1.1, 0.78, 0.3);
/** Lo que solo tiene Mario: sus gatos, los arañazos que dejan y la nube del eructo. */
export class MarioFlair implements Flair {
  private readonly cats: CatTroupe;
  private readonly yarn: YarnBalls;
  private readonly strips: Strips;
  private readonly fumes: Fumes;
  private clock = 0;
  private wipes = 0;
  /** Enemigo al que la cadena está trayendo, y segundos que le quedan. */
  private haul: { e: Enemy; left: number } | null = null;
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly d = new Vector3();

  constructor(scene: Object3D, private readonly fx: Effects, private readonly rig: MarioRig) {
    this.cats = new CatTroupe(scene);
    this.yarn = new YarnBalls(scene);
    this.strips = new Strips(scene, 900);
    this.fumes = new Fumes(scene);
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
        this.fx.jolt(e.yaw, 0.1, 0.03 + e.count * 0.035, p.attack?.id);
        break;
      }
      case 'hookGrab':
        if (e.mode === 'traer' && p.target) this.haul = { e: p.target, left: 0.24 };
        break;
      case 'burp':
        this.fumes.open(this.a.set(e.pos.x, e.pos.y, e.pos.z), e.reach, e.floor);
        break;
      case 'poisoned':
      case 'poisonTick': {
        // Un toque es un hilo de humo; caer envenenado, una bocanada.
        const big = e.type === 'poisoned' || e.lethal;
        particles.puffs(this.a.set(e.pos.x, e.pos.y, e.pos.z), big ? 7 : 2, 0.3, big ? 1.6 : 0.7, FUME, big ? 0.5 : 0.26, big ? 0.4 : 0.28);
        break;
      }
      case 'respawn':
        this.haul = null;
    }
  }

  update(p: Player, f: PerformerFrame): void {
    this.clock += f.sdt;
    this.cats.play(p.sim.cats.items, f.alpha, f.sdt, this.clock);
    this.yarn.draw(p.sim.yarn.items, f.alpha);
    this.chain(p, f);
    this.marks(f);
    if (p.sim.burp.wipes !== this.wipes) {
      this.wipes = p.sim.burp.wipes;
      this.fumes.clear();
    }
    this.fumes.update(this.rig.root, f.enemies ?? [], f.drawn, this.clock, f.sdt);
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
}
