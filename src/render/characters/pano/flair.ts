import { Color, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { clamp, distXZ, lerp } from '../../../core/math';
import { Rng } from '../../../core/rng';
import { OSO } from '../../../sim/combat/oso';
import type { SimEvent } from '../../../sim/events';
import type { Player } from '../../../sim/player/player';
import { attackPhase } from '../../anim/pose';
import { Batches } from '../../batch';
import type { Effects } from '../../fx/effects';
import { Geo, PLAIN, cached } from '../../geo';
import type { Flair } from '../../look';
import { PAL } from '../../palette';
import type { PerformerFrame } from '../../performer';
import { wornMaterial } from '../../world/material';
import { rock } from '../../world/generators';
import { SpiritBear } from './bear';
import { WAIST } from './body';
import type { PanoRig } from './rig';
import { TONE } from './tones';

const DUST = PAL.stoneLight.clone().lerp(new Color(0.42, 0.33, 0.24), 0.45);
const SOIL = new Color(0.16, 0.115, 0.08);
const COBALT = new Color(0.2, 0.42, 1.1);
/** Terrones que rodean a cada enterrado. */
const CLODS = 7;
/** Pasos del jirón que une la Pala a la toga. */
const LINKS = 9;

const parts = () => {
  const rng = new Rng(41);
  return {
    pedrada: new Geo(PLAIN).add(rock(rng, 0.06), PAL.stone, { scale: 1 }).ico(0.42, 1, SOIL, { at: [0, -0.24, 0], scale: [1, 0.6, 1] }).build(),
    terron: new Geo(PLAIN).add(rock(rng, 0.08), SOIL).build(),
    jiron: new Geo(PLAIN).box(0.075, 1, 0.012, TONE.marble).build(),
  };
};
type Part = keyof ReturnType<typeof parts>;

/** Lo que solo tiene Pano: el trozo de suelo que lanza, la tierra de los enterrados, el jirón de toga y el oso. */
export class PanoFlair implements Flair {
  private readonly parts: Batches<Part>;
  private bear: SpiritBear | null = null;
  private roar = 0;
  private roaring = false;
  private dug = -1;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly one = new Vector3();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly c = new Vector3();
  private readonly links = Array.from({ length: LINKS + 1 }, () => new Vector3());

  constructor(private readonly scene: Object3D, private readonly fx: Effects, private readonly rig: PanoRig) {
    this.parts = new Batches<Part>(scene, cached('pano-tierra', parts), wornMaterial({ rim: 0.4 }), 80);
  }

  onEvent(e: SimEvent, p: Player): void {
    const { particles, rubble } = this.fx;
    switch (e.type) {
      case 'waveOut':
        particles.puffs(this.a.set(e.pos.x, e.pos.y, e.pos.z), 6, 0.2, 2.4, DUST, 0.5, 0.34);
        break;
      case 'waveEnd':
        if (!e.rock) break;
        this.a.set(e.pos.x, e.pos.y, e.pos.z);
        particles.puffs(this.a, 12, 0.3, 3.6, DUST, 0.8, 0.4);
        rubble.toss({ x: e.pos.x, y: p.pos.y, z: e.pos.z }, 14, 0.35, 5, 0.15);
        break;
      case 'buried':
        this.a.set(e.pos.x, e.pos.y + 0.1, e.pos.z);
        particles.puffs(this.a, e.on ? 12 : 8, 0.5, e.on ? 2.2 : 3, DUST, 0.7, 0.4);
        rubble.toss(e.pos, e.on ? 8 : 12, 0.4, e.on ? 3.4 : 5, 0.1);
        break;
      case 'grab':
        particles.puffs(this.a.set(e.pos.x, e.pos.y, e.pos.z), e.dug ? 12 : 4, 0.3, 2.4, DUST, 0.6, 0.34);
        if (e.dug) rubble.toss({ x: e.pos.x, y: p.pos.y, z: e.pos.z }, 16, 0.4, 5.5, 0.12);
        break;
      case 'bearStart':
        this.roaring = true;
        this.roar = 0;
        break;
      case 'bear':
        this.a.set(e.pos.x, e.pos.y + 0.1, e.pos.z);
        particles.add('ring', this.a, { color: COBALT, size: e.on ? 9 : 4, max: 0.5, alpha: e.on ? 0.7 : 0.4 });
        if (e.on) rubble.smash(e.pos, 2.4, this.rig.yaw, true, 0);
        particles.sparks(this.a.setY(e.pos.y + 1.1), 0, e.on ? 34 : 16, e.on ? 13 : 7, 6.28, COBALT, 0.05, 0.6);
        break;
      default:
    }
  }

  update(p: Player, f: PerformerFrame): void {
    const { alpha, sdt } = f;
    this.stones(p, alpha, sdt);
    this.graves(p, f);
    if (this.rig.flying) this.sash();
    this.parts.flush();
    this.aura(p, f);
  }

  /** El trozo de suelo: primero sobre la hoja y luego por el aire. */
  private stones(p: Player, alpha: number, dt: number): void {
    const { rig } = this;
    if (p.state === 'ataque' && p.attack!.id === 'ph1') {
      const ph = attackPhase(p.attack!, p.freeze > 0 ? p.fsm.t : p.fsm.t - 1 + alpha);
      if (ph > 0.42 && ph < 1) {
        const k = clamp((ph - 0.42) / 0.14, 0, 1);
        this.a.setFromMatrixPosition(rig.scoop);
        this.a.y += 0.14 * k;
        this.parts.push('pedrada', this.m.compose(this.a, this.q.setFromRotationMatrix(rig.scoop), this.one.setScalar(0.3 + 0.42 * k)));
        if (this.dug !== p.attackSerial) {
          // Sale de un tirón: deja el hueco y una lluvia de tierra.
          this.dug = p.attackSerial;
          this.b.copy(this.a).setY(rig.root.y);
          this.fx.rubble.smash(this.b, 0.8, rig.yaw, false, 0);
          this.fx.particles.puffs(this.b, 7, 0.3, 2, DUST, 0.6, 0.36);
        } else if (dt > 0 && Math.random() < 0.5) this.fx.particles.puffs(this.a, 1, 0.2, 0.6, DUST, 0.24, 0.3);
      }
    }
    for (const w of p.sim.notes.items) {
      if (!w.hit.wave?.rock) continue;
      this.a.set(lerp(w.prev.x, w.pos.x, alpha), lerp(w.prev.y, w.pos.y, alpha), lerp(w.prev.z, w.pos.z, alpha));
      const spin = (w.range - w.left) * 0.75;
      this.b.set(Math.cos(w.yaw), 0.2, -Math.sin(w.yaw)).normalize();
      this.parts.push('pedrada', this.m.compose(this.a, this.q.setFromAxisAngle(this.b, spin), this.one.setScalar(0.72)));
      if (dt > 0) this.fx.particles.puffs(this.a, 1, 0.12, 0.7, DUST, 0.34, 0.3);
    }
  }

  /** Un cerco de tierra removida alrededor de cada enterrado, que se agita mientras forcejea. */
  private graves(p: Player, { enemies = p.sim.enemies, drawn }: PerformerFrame): void {
    for (const e of enemies) {
      if (e.state !== 'enterrado') continue;
      const at = drawn?.get(e.id) ?? e.pos;
      // Nunca plano del todo: sin grosor no hay normales y sale negro.
      const rise = 0.2 + 0.8 * clamp(e.fsm.t / 5, 0, 1);
      const jolt = Math.abs(Math.sin(e.fsm.t * 0.16)) * 0.03;
      for (let i = 0; i < CLODS; i++) {
        const a = (i / CLODS) * 6.283 + e.seed * 6;
        const r = e.radius + 0.1 + ((i * 7) % 3) * 0.05;
        const s = 0.2 + ((i * 5) % 4) * 0.035;
        this.a.set(at.x + Math.sin(a) * r, at.y - 0.05 + jolt * (i % 2), at.z + Math.cos(a) * r);
        this.parts.push('terron', this.m.compose(this.a, this.q.setFromAxisAngle(this.b.set(0.3, 1, 0.2).normalize(), a * 3), this.one.set(s * 1.3, s * rise, s)));
      }
    }
  }

  /** El jirón de toga atado a la Pala: de su cintura al mango, tenso por el tiro y con algo de comba. */
  private sash(): void {
    const { rig, links } = this;
    const [from, to] = [rig.hands[1], rig.butt];
    const far = from.distanceTo(to);
    const sag = Math.min(0.5, far * 0.05);
    // Se dibuja entre las dos manos y el mango; el cabo vuelve a la cintura.
    links.forEach((v, i) => {
      const k = i / LINKS;
      v.lerpVectors(from, to, k);
      v.y -= Math.sin(k * Math.PI) * sag;
    });
    for (let i = 0; i < LINKS; i++) this.strip(links[i]!, links[i + 1]!);
    this.a.set(rig.root.x + Math.cos(rig.yaw) * WAIST[0] * 0.8, rig.root.y + 0.95, rig.root.z - Math.sin(rig.yaw) * WAIST[0] * 0.8);
    this.strip(this.a, from);
  }
  private strip(a: Vector3, b: Vector3): void {
    const d = this.b.subVectors(b, a);
    const len = d.length();
    if (len < 1e-3) return;
    this.q.setFromUnitVectors(this.c.set(0, 1, 0), d.divideScalar(len));
    this.parts.push('jiron', this.m.compose(this.c.lerpVectors(a, b, 0.5), this.q, this.one.set(1, len * 1.03, 1)));
  }

  private aura(p: Player, f: PerformerFrame): void {
    const { sdt, enemies = [], drawn } = f;
    const fighting = f.enemies !== undefined;
    const { particles } = this.fx;
    if (p.state !== 'rugido') this.roaring = false;
    if (this.roaring && sdt > 0) {
      const before = this.roar;
      this.roar += sdt;
      const open = this.roar > 0.28 && this.roar < 0.9;
      if (open && Math.floor(before * 9) !== Math.floor(this.roar * 9)) {
        // Ondas que se cierran sobre él: el rugido llama, no empuja.
        this.a.copy(this.rig.root).setY(this.rig.root.y + 0.12);
        particles.add('ring', this.a, { color: COBALT, size: OSO.pull.radius * 2 * (1.05 - this.roar), grow: -0.7, max: 0.3, alpha: 0.4 });
        this.a.y += 1.35;
        particles.add('ring', this.a, { color: COBALT, size: 1.4, grow: 2.4, max: 0.26, alpha: 0.45, face: this.rig.yaw });
      }
      for (const e of enemies) {
        if (!e.alive || !e.foe || distXZ(e.pos, p.pos) > OSO.pull.radius || Math.hypot(e.vel.x, e.vel.z) < 2 || Math.random() > 0.35) continue;
        const at = drawn?.get(e.id) ?? e.pos;
        particles.puffs(this.a.set(at.x, at.y + 0.08, at.z), 1, 0.25, 1, DUST, 0.4, 0.3);
      }
    }
    const on = p.sim.bear.on || (this.roaring && this.roar > 0.3);
    // En la partida se modela al entrar, para que el rugido no dé un tirón; en los menús, solo si se enseña.
    if ((on || fighting) && !this.bear) this.bear = new SpiritBear(this.scene);
    this.bear?.update(this.rig, on, sdt);
    if (p.sim.bear.on && sdt > 0 && Math.random() < 0.5) {
      const a = Math.random() * 6.28;
      this.a.set(this.rig.root.x + Math.sin(a) * 0.8, this.rig.root.y + Math.random() * 1.9, this.rig.root.z + Math.cos(a) * 0.8);
      particles.add('spark', this.a, { v: this.b.set(0, 1.4 + Math.random(), 0), color: COBALT, size: 0.04, max: 0.5, drag: 1 });
    }
  }
}
