import { Color, Vector3, type Camera, type Scene } from 'three';
import { DEG, damp } from '../core/math';
import { ticks } from '../core/time';
import type { Enemy } from '../sim/enemies/enemy';
import type { SimEvent } from '../sim/events';
import type { Player } from '../sim/player/player';
import { Effects, type FeelSink } from './fx/effects';
import { Scarf } from './fx/scarf';
import { Trail } from './fx/trail';
import { stylized } from './materials';
import { PlayerRig } from './playerRig';
import { WHIP_FEEL } from './whips/clips';

/** La estela se calienta con la Resonancia: del coral al blanco. */
const TRAIL = [[1, 0.42, 0.33], [1, 0.42, 0.33], [1.1, 0.5, 0.3], [1.2, 0.62, 0.3], [1.25, 0.78, 0.36], [1.3, 1.05, 0.8]].map(([r, g, b]) => new Color(r, g, b));
const TRAIL_GOLD = new Color(1.5, 0.95, 0.35);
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
 * La Tañedora completa: cuerpo, armas, bufandas, estela y efectos. La usan igual la partida y la
 * pantalla de Equipo, cada una con su escena y su simulación.
 */
export class Performer {
  readonly rig: PlayerRig;
  readonly fx: Effects;
  private readonly trail: Trail;
  private readonly scarves: Scarf[];
  private readonly tmp = new Vector3();
  private heat = 0;
  private stepClock = 0;
  clock = 0;
  /** Intensidad de la estela del martillo. */
  glare = 1;
  onStep: (sprint: boolean) => void = () => {};

  constructor(scene: Scene, feel: FeelSink) {
    this.rig = new PlayerRig(scene);
    this.fx = new Effects(scene, feel);
    this.rig.whip.onSlam = (at, yaw) => this.fx.lashGround(at, yaw);
    this.trail = new Trail(scene);
    const cloth = stylized({ instanced: false, rim: 0.4 });
    this.scarves = [new Scarf(scene, cloth, 0), new Scarf(scene, cloth, 2.4)];
  }

  /** Hacia dónde barre el golpe que acaba de dar, o `null` si no fue con las Cuerdas. */
  static lashOf(e: SimEvent, { attack, hook }: Player): number | null {
    return attack?.weapon === 'cuerdas' ? WHIP_FEEL[attack.id]!.side * DEG : hook || e.type === 'hookGrab' ? 0 : null;
  }

  onEvent(e: SimEvent): void {
    this.rig.onEvent(e);
    this.fx.onEvent(e);
  }

  update(p: Player, { alpha, dt, sdt, rank = 0, ringing = false, enemies = [], drawn = NOBODY }: PerformerFrame): void {
    const { rig, fx, tmp } = this;
    this.clock += sdt;
    rig.heat = damp(rig.heat, rank * 0.22 + (ringing ? 1.8 : 0), 5, dt);
    fx.rank = rank;
    fx.repique = ringing;
    rig.update(p, alpha, sdt, enemies, drawn);

    const def = p.attack;
    const t = p.fsm.t;
    const live = def && t >= ticks(def.startup) * 0.45 && t <= ticks(def.startup + def.active) + 4;
    // Entra y sale con rampa: sin ella la cinta empieza con un corte recto.
    this.heat = damp(this.heat, !live ? 0 : def.hits[0]!.power === 'ligero' ? 0.6 : 0.95, 26, sdt);
    if (sdt > 0) {
      this.trail.color.copy(ringing ? TRAIL_GOLD : TRAIL[rank]!);
      for (const w of rig.whip.trails) w.edge.copy(this.trail.color).multiplyScalar(0.7 + rank * 0.12 + (ringing ? 0.3 : 0));
      this.trail.update(rig.hammerHead, rig.hammerNeck, rig.shoulders, rig.weapon === 'badajo' ? this.heat * this.glare : 0, p.freeze > 0);
    }
    this.scarves.forEach((s, i) => {
      const side = i === 0 ? 0.06 : -0.06;
      tmp.set(rig.nape.x + Math.cos(rig.yaw) * side, rig.nape.y, rig.nape.z - Math.sin(rig.yaw) * side);
      s.update(tmp, rig.yaw, p.grounded ? rig.root.y : -99, sdt, this.clock);
    });
    if (sdt > 0) {
      if (p.state === 'suelo' && p.speed > 6 && rig.weapon === 'badajo' && rig.hammerHead.y < rig.root.y + 0.36) fx.drag(rig.hammerHead, rig.yaw);
      if (p.charge > 0.12) fx.chargeUp(rig.hammerHead, p.charge);
      this.footsteps(p, sdt);
    }
  }

  /** Partículas y luces, cuando la cámara de este cuadro ya está en su sitio. */
  updateFx(sdt: number, cam: Camera): void {
    this.fx.update(sdt, cam, this.rig.root);
  }

  private footsteps(p: Player, dt: number): void {
    if (!(p.state === 'suelo' && p.speed > 3) && p.state !== 'pared') return;
    this.stepClock += dt * Math.max(p.speed, 5);
    if (this.stepClock > 2.2) {
      this.stepClock = 0;
      this.onStep(p.sprint);
    }
  }
}
