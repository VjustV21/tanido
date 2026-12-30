import { Group, Vector3, type Camera, type Mesh, type Object3D, type Vector4 } from 'three';
import { damp, type Vec3 } from '../core/math';
import { ticks } from '../core/time';
import { attackById } from '../sim/combat/arsenal';
import type { Enemy } from '../sim/enemies/enemy';
import type { SimEvent } from '../sim/events';
import { floorAt } from '../sim/level/floor';
import type { Player } from '../sim/player/player';
import type { BodyRig } from './bodyRig';
import { disposeScene } from './dispose';
import { ContactShadows } from './fx/contact';
import { Effects, matterOf, type FeelSink } from './fx/effects';
import type { Ground } from './fx/rubble';
import { Scarf } from './fx/scarf';
import { Trail } from './fx/trail';
import type { Flair, Look, Lounge } from './look';
import { stylized } from './materials';
import { Wardrobe } from './chapters/dress';
import type { Worn } from '../extras/catalog';

const NOBODY: ReadonlyMap<number, Vector3> = new Map();

export interface PerformerFrame {
  alpha: number;
  /** Segundos reales y segundos de juego. */
  dt: number;
  sdt: number;
  rank?: number;
  ringing?: boolean;
  enemies?: readonly Enemy[];
  drawn?: ReadonlyMap<number, Vector3>;
}

/**
 * Un personaje completo: cuerpo, armas, telas, estela y efectos, montados según su `Look`. Lo usan
 * igual la partida y el selector, cada una con su escena y su simulación.
 */
export class Performer {
  readonly group = new Group();
  readonly rig: BodyRig;
  readonly fx: Effects;
  private readonly trail: Trail;
  private readonly shadows: ContactShadows;
  private readonly scarves: Scarf[];
  private readonly flair: Flair | null;
  private lounge: Lounge | null = null;
  /** En los menús: no tiene nada entre manos y puede ir a lo suyo. */
  idle = false;
  private readonly tmp = new Vector3();
  private heat = 0;
  /** Dónde rozaba el suelo la punta, y si lo rozaba. */
  private readonly touch = new Vector3();
  private touching = false;
  private stepClock = 0;
  private trodden = 0;
  clock = 0;
  /** Intensidad de la estela del arma. */
  glare = 1;
  onStep: (sprint: boolean, load?: number) => void = () => {};
  /** Sonidos que nacen del dibujo, no de la simulación: recoger una cuerda. */
  onCue: (cue: string) => void = () => {};

  constructor(scene: Object3D, readonly look: Look, feel: FeelSink) {
    const { group } = this;
    scene.add(group);
    this.clothes = new Wardrobe(group);
    this.rig = look.rig(group);
    this.fx = new Effects(group, feel, look.tones);
    this.fx.rubble.under = (at) => this.ground(at);
    this.rig.connect(this.fx, (cue) => this.onCue(cue));
    this.trail = new Trail(group);
    this.shadows = new ContactShadows(group, 4);
    const cloth = stylized({ instanced: false, rim: 0.4 });
    this.scarves = look.cloth.map((c) => new Scarf(group, cloth, c));
    this.flair = look.flair?.(group, this.fx, this.rig) ?? null;
  }

  /** Está en un menú: reposa con el arma y trae a su compañía. */
  present(drawTime: number): void {
    this.rig.present(this.look.rest, drawTime);
    this.lounge = this.look.lounge?.(this.group, this.rig, (sound) => this.onCue(sound)) ?? null;
  }

  private readonly clothes: Wardrobe;
  private worn: Worn | null = null;
  /** Colores, estela y gesto que lleva puestos. */
  wear(w: Worn): void {
    this.worn = w;
    this.clothes.set(w.dress);
    this.rig.flourish = w.gesture;
    this.group.traverse((o) => {
      const m = (o as Partial<Mesh>).material;
      for (const one of Array.isArray(m) ? m : m ? [m] : []) {
        const tints = one.userData['wear'] as Vector4[] | undefined;
        tints?.forEach((t, i) => t.copy(w.tints[i]!));
      }
    });
  }

  private who: Player | null = null;
  /** De qué es el suelo que pisa: la cera derramada tapa lo que haya debajo. */
  private ground(at: Vec3): Ground {
    if (!this.who) return 'piedra';
    const { wax, level } = this.who.sim;
    if (wax.grip(at) < 1) return 'cera';
    const floor = floorAt(level.solids, at.x, at.y, at.z);
    return floor === 'madera' || floor === 'bronce' ? floor : 'piedra';
  }

  onEvent(e: SimEvent, p: Player): void {
    this.who = p;
    this.rig.onEvent(e);
    this.fx.onEvent(e);
    this.flair?.onEvent(e, p);
    this.wound(e, p);
  }

  private stains = 0;
  /** Lo que cada golpe le hace al suelo. */
  private wound(e: SimEvent, p: Player): void {
    const { rubble } = this.fx;
    if (e.type === 'shock' || e.type === 'enemyShock') {
      const { physics } = p.sim;
      const solid = (x: number, z: number): boolean => physics.raycast(x, e.pos.y + 0.5, z, 0, -1, 0, 0.8) !== null;
      const mine = e.type === 'shock';
      rubble.smash(e.pos, e.radius * (mine ? 1 : 0.7), this.rig.yaw, mine && (e.power === 'devastador' || p.weapon === 'meridiana' || p.weapon === 'pala'), mine ? 1 : 0.5, solid);
    } else if (e.type === 'hit' && e.attack && p.grounded && attackById(e.attack).weapon === 'trigo') {
      // Los gatos se llevan por delante también las losas.
      if (Math.abs(e.pos.y - p.pos.y) < 1.7) rubble.claw(this.tmp.set(e.pos.x, p.pos.y, e.pos.z), e.yaw + (Math.random() - 0.5) * 0.9, 0.5 + Math.random() * 0.25);
    }
    // Lo que salta de la víctima acaba en el suelo. En un barrido contra veinte, basta con unas pocas.
    if (e.type === 'hit' && this.stains++ < 4) {
      const { physics } = p.sim;
      rubble.stain(matterOf(e), e.pos, e.yaw, e.power !== 'ligero', (x, z) => {
        const hit = physics.raycast(x, e.pos.y, z, 0, -1, 0, 4);
        return hit && e.pos.y - hit.dist;
      });
    }
  }
  /** Un filo que va a ras de suelo lo raya por donde pasa. */
  private scratch(p: Player, hot: boolean): void {
    const { rig, touch } = this;
    const { tip } = rig;
    const on = p.grounded && p.freeze === 0 && tip.y < rig.root.y + (hot ? 0.24 : 0.36) && (hot || (p.state === 'suelo' && p.speed > 6 && rig.scrapes));
    const far = Math.hypot(tip.x - touch.x, tip.z - touch.z);
    if (on && this.touching && far < 0.14) return;
    if (on && this.touching && far < 2.4) this.fx.rubble.scrape(touch, tip, rig.root.y, hot ? 0.085 : 0.05, hot ? 0.8 : 0.35);
    this.touching = on;
    touch.copy(tip);
  }

  update(p: Player, f: PerformerFrame): void {
    const { alpha, dt, sdt, rank = 0, ringing = false, enemies = [], drawn = NOBODY } = f;
    const { rig, fx, tmp, look } = this;
    this.clock += sdt;
    this.stains = 0;
    rig.heat = damp(rig.heat, rank * 0.22 + (ringing ? 1.8 : 0), 5, dt);
    fx.rank = rank;
    fx.repique = ringing;
    rig.update(p, alpha, sdt, enemies, drawn);
    this.clothes.draw(rig, this.clock, p.speed);

    const def = p.attack;
    const t = p.fsm.t;
    const live = def !== null && t >= ticks(def.startup) * 0.45 && t <= ticks(def.startup + def.active) + 4;
    // Entra y sale con rampa: sin ella la cinta empieza con un corte recto.
    this.heat = damp(this.heat, !live ? 0 : def.hits[0]!.power === 'ligero' ? 0.6 : 0.95, 26, sdt);
    if (sdt > 0) {
      // La estela se calienta con la Resonancia.
      this.trail.color.copy(ringing && !this.worn?.trail ? look.trail.ringing : (this.worn?.trail ?? look.trail.rank)[rank]!);
      rig.tint(this.trail.color, 0.7 + rank * 0.12 + (ringing ? 0.3 : 0));
      this.trail.update(rig.tip, rig.neck, rig.shoulders, this.heat * this.glare * rig.streak, p.freeze > 0);
      this.scratch(p, rig.edged && live === true);
    }
    this.scarves.forEach((s, i) => {
      const { side, knot } = look.cloth[i]!;
      const from = knot ? rig.crown : rig.nape;
      const sin = Math.sin(rig.yaw);
      const cos = Math.cos(rig.yaw);
      tmp.set(from.x + cos * side, from.y, from.z - sin * side);
      s.update(tmp, rig.yaw, p.grounded ? rig.root.y : -99, sdt, this.clock);
    });
    this.contact(p);
    this.flair?.update(p, f);
    this.lounge?.update(p, dt, this.idle);
    if (sdt > 0) {
      if (p.state === 'suelo' && p.speed > 6 && rig.scrapes && rig.tip.y < rig.root.y + 0.36) fx.drag(rig.tip, rig.yaw);
      if (p.charge > 0.12) fx.chargeUp(rig.tip, p.charge);
      this.footsteps(p, sdt);
    }
  }

  /** Una mancha bajo el cuerpo y otra, más honda, bajo cada suela. */
  private contact(p: Player): void {
    const { rig, shadows } = this;
    const { root, ankles, yaw } = rig;
    const floor = p.grounded ? root.y : ContactShadows.floor(p.sim.physics, root.x, root.y, root.z);
    if (floor !== null) {
      shadows.push(root.x, floor, root.z, root.y - floor, 0.52, 0.52, yaw, 0.5);
      for (const a of ankles) shadows.push(a.x + Math.sin(yaw) * 0.05, floor, a.z + Math.cos(yaw) * 0.05, (a.y - floor - 0.08) * 4, 0.17, 0.27, yaw, 0.9);
    }
    shadows.flush();
  }

  /** Partículas y luces, cuando la cámara de este cuadro ya está en su sitio. */
  updateFx(sdt: number, cam: Camera): void {
    this.fx.update(sdt, cam, this.rig.root);
  }

  private footsteps(p: Player, dt: number): void {
    const { footing } = this.rig;
    if (footing && p.state !== 'pared') {
      // Con pies de verdad, cada pisada suena cuando toca el suelo.
      if (footing.steps === this.trodden) return;
      this.trodden = footing.steps;
      if (p.speed < 1 && p.state !== 'ataque') return;
      const { load } = p.handling;
      if (footing.gait.hush && p.state !== 'suelo') return;
      this.onStep(p.sprint, load);
      if (load > 0.8) this.fx.tread(footing.feet[footing.last].at, p.state === 'ataque' ? 1 : 0.5);
      return;
    }
    if (!(p.state === 'suelo' && p.speed > 3) && p.state !== 'pared') return;
    this.stepClock += dt * Math.max(p.speed, 5);
    if (this.stepClock > 2.2) {
      this.stepClock = 0;
      this.onStep(p.sprint);
    }
  }

  /** Lo quita de la escena y suelta lo que ocupa en la gráfica. */
  dispose(): void {
    this.group.removeFromParent();
    disposeScene(this.group);
  }
}
