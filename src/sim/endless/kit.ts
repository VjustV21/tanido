import { clamp, distXZ, v3, yawTo, type Vec3 } from '../../core/math';
import { ticks } from '../../core/time';
import { attackById, isFinisher } from '../combat/arsenal';
import type { HitModifiers } from '../combat/damage';
import { ECO, TAMBOR } from '../combat/tambor';
import type { HitWindow } from '../combat/types';
import { MAX_SEALS, type Enemy } from '../enemies/enemy';
import { opensUltimate, type SimEvent } from '../events';
import type { Simulation } from '../sim';
import { boonOf, type BoonId } from './boons';
import { ENCORE } from './data';

/** Un golpe que no sale de las manos de nadie: ondas, estallidos y repeticiones. */
export const toll = (damage: number, extra: Partial<HitWindow> = {}): HitWindow => ({
  shape: { kind: 'sphere', radius: 0, offset: [0, 0, 0] }, damage, guardDamage: damage, hitstop: 0, power: 'ligero', push: 4, lift: 2, ...extra,
});
/** Lo que hace falta caer para que Plomada cuente, y para que cuente entera. */
const FALL = [12, 24] as const;
const ORBIT = { radius: 2.3, spin: 0.055, every: ticks(620) } as const;
const LINK = ticks(4000);
const SHAKEN = ticks(3000);
const STREAK = ticks(5000);
/** Aciertos seguidos para llegar al tope de In crescendo. */
const CLIMB = 16;

/**
 * Lo que hacen las mejoras. Escucha lo que la simulación anuncia y responde un tick después: así un golpe
 * que provoca otro nunca se mete dentro del primero. Sin mejoras no cambia nada.
 */
export class BoonKit {
  private readonly queue: { at: number; f: () => void }[] = [];
  /** Últimos movimientos distintos que han conectado. */
  private readonly moves: string[] = [];
  private lastUse = -1;
  /** Ataque que ya ha hecho lo suyo: una ejecución, un estallido. */
  private spentUse = -1;
  private hits = 0;
  private readonly cut = new Set<number>();
  private counterFor = 0;
  private counterUse = -1;
  private relayed = false;
  private streak = 0;
  private kills = 0;
  private killT = 0;
  private readonly shaken = new Map<number, number>();
  private readonly linked = new Map<number, number>();
  private linking = false;
  private seal = -1e6;
  private thrown = -1;
  /** Ticks que faltan para que vuelva la capa de bronce; 0, puesta. */
  shieldIn = 0;
  spin = 0;
  private hour = 0;

  constructor(private readonly sim: Simulation, private readonly owned: Readonly<Partial<Record<BoonId, number>>>, private readonly encore = false) {}

  lvl(id: BoonId): number {
    return this.owned[id] ?? 0;
  }
  /** Valor de una mejora en el nivel que se tenga. */
  v(id: BoonId, key: string): number {
    return boonOf(id).v[key]![this.lvl(id) - 1]!;
  }
  get shield(): boolean {
    return this.lvl('coraza') > 0 && this.shieldIn <= 0;
  }
  get shards(): number {
    return this.lvl('esquirlas') ? this.v('esquirlas', 'piezas') : 0;
  }

  // --- Cifras que consulta la simulación ------------------------------------

  /** Lo que pega de más por una traba. */
  force = 1;
  /** Por cuánto se multiplica un golpe del jugador. */
  outgoing(e: Enemy, mod: HitModifiers): number {
    const p = this.sim.player;
    let k = this.force;
    if (mod.source === 'ataque') {
      if (this.counterUse === p.attackSerial && this.lvl('contratiempo')) k *= this.v('contratiempo', 'golpe');
      if (this.lvl('peldano') && !p.grounded) k *= 1 + this.v('peldano', 'daño');
      if (this.lvl('sedal') && (this.shaken.get(e.id) ?? 0) > this.sim.tick) k *= 1 + this.v('sedal', 'extra');
      if (this.lvl('abono') && e.state === 'enterrado') k *= 1 + this.v('abono', 'extra');
    }
    if (mod.source === 'choque' && this.lvl('bolera')) {
      k *= this.v('bolera', 'golpe');
      this.burst(e.pos, 2.6, this.v('bolera', 'daño'));
    }
    if (mod.source === 'sello' && this.lvl('chasquido')) k *= 1 + this.v('chasquido', 'extra');
    if (this.edgy) k *= 1 + this.v('borde', 'daño');
    if (this.lvl('racha') && this.killT > 0) k *= 1 + this.kills * this.v('racha', 'paso');
    return k;
  }
  /** Con poca vida y En el borde. */
  get edgy(): boolean {
    const p = this.sim.player;
    return this.lvl('borde') > 0 && p.hp < p.maxHp / 3;
  }
  /** Por cuánto se multiplica un golpe enemigo que entra; 0, lo ha parado el bronce. */
  incoming(from: Enemy): number {
    const p = this.sim.player;
    if (this.shield) {
      this.shieldIn = ticks(this.v('coraza', 'espera'));
      this.burst(p.pos, 4, this.v('coraza', 'daño'), 'pesado');
      return 0;
    }
    if (this.lvl('coraza')) this.shieldIn = ticks(this.v('coraza', 'espera'));
    let k = this.lvl('avaricia') ? 1 + this.v('avaricia', 'duele') : 1;
    if (this.lvl('roble') && p.state === 'ataque') {
      k *= 1 - this.v('roble', 'menos');
      this.later(1, () => from.alive && this.strike(from, this.v('roble', 'daño'), yawTo(p.pos, from.pos), 'pesado'));
    }
    return k;
  }
  /** Ataca más deprisa: parte de más. */
  get haste(): number {
    return this.lvl('compas') ? (this.v('compas', 'tope') * Math.min(this.streak, CLIMB)) / CLIMB : 0;
  }
  get jumps(): number {
    return this.lvl('peldano') ? this.v('peldano', 'salto') : 0;
  }
  get charge(): number {
    return this.lvl('obertura') ? 1 + this.v('obertura', 'carga') : 1;
  }

  // --- Lo que pasa -----------------------------------------------------------

  hear(e: SimEvent): void {
    const { sim } = this;
    const p = sim.player;
    if (this.encore) this.reprise(e);
    switch (e.type) {
      case 'hit':
        if (e.attack) this.landed(e, e.attack);
        if (!e.bell) this.share(e.targetId, e.damage);
        break;
      case 'parry':
        if (this.lvl('contracanto')) this.burst(e.pos, this.v('contracanto', 'radio'), this.v('contracanto', 'daño'), 'pesado');
        break;
      case 'perfect':
        if (this.lvl('contratiempo')) this.counterFor = ticks(2500);
        if (this.lvl('recamara') && p.ammo < TAMBOR.size) {
          p.ammo = TAMBOR.size;
          p.reloading = 0;
          this.later(1, () => sim.emit({ type: 'reload', on: false }));
        }
        break;
      case 'swing':
        this.counterUse = this.counterFor > 0 ? p.attackSerial : -1;
        this.counterFor = 0;
        break;
      case 'dodge':
        this.cut.clear();
        break;
      case 'land': {
        const k = clamp((e.speed - FALL[0]) / (FALL[1] - FALL[0]), 0, 1);
        if (this.lvl('plomada') && k > 0) this.burst(e.pos, this.v('plomada', 'radio'), this.v('plomada', 'daño') * (0.4 + 0.6 * k), 'pesado');
        break;
      }
      case 'death':
        if (this.lvl('sed')) p.mend(this.v('sed', 'vida'));
        if (this.lvl('racha')) (this.kills = Math.min(5, this.kills + 1)), (this.killT = STREAK);
        if (this.lvl('mecha')) {
          const at = v3(e.pos.x, e.pos.y, e.pos.z);
          this.later(9, () => this.burst(at, this.v('mecha', 'radio'), this.v('mecha', 'daño')));
        }
        break;
      case 'hookGrab':
        if (this.lvl('sedal')) {
          this.burst(e.pos, 4, this.v('sedal', 'daño'));
          for (const o of sim.enemies) if (o.alive && distXZ(o.pos, e.pos) < 4) this.shaken.set(o.id, sim.tick + SHAKEN);
        }
        break;
      case 'swap':
        if (e.combo && this.lvl('relevo')) this.relayed = true;
        break;
      case 'playerHit':
        this.streak = 0;
        break;
      case 'seal':
        // Los que pone él mismo no cuentan, o no acabarían nunca.
        if (e.echo || this.sealing) break;
        if (e.claw && this.lvl('unas')) this.mark(e.targetId, this.v('unas', 'marcas'), true);
        else if (!e.claw && this.lvl('tinta')) this.mark(e.targetId, this.v('tinta', 'sellos'), false);
        break;
      case 'detonate':
        if (this.lvl('fuga') && e.count === MAX_SEALS) {
          const at = v3(e.pos.x, e.pos.y, e.pos.z);
          this.later(2, () => {
            for (const o of this.near(at, 6)) this.mark(o.id, this.v('fuga', 'sellos'), false);
          });
        }
        break;
      case 'collect':
        if (this.lvl('digestion') && e.count === MAX_SEALS) for (const o of this.near(e.pos, 3)) if (o.foe) o.infect(this.v('digestion', 'carga'));
        break;
      case 'grab':
        this.thrown = e.targetId;
        break;
      case 'buried':
        if (e.on && this.lvl('abono')) p.mend(this.v('abono', 'vida'));
        break;
      case 'gunshot':
        if (e.last && this.lvl('recamara')) {
          const t = p.target;
          this.later(4, () => t?.alive && this.burst(t.pos, 3.4, this.v('recamara', 'daño'), 'pesado'));
        }
        break;
      case 'echoBurst':
        if (this.lvl('chasquido')) p.mend(this.v('chasquido', 'vida') * e.count);
        break;
      default:
        if (opensUltimate(e) && this.lvl('obertura')) {
          this.later(1, () => {
            for (const o of this.near(p.pos, 12)) sim.hitEnemy(o, toll(12, { stun: this.v('obertura', 'pausa'), guardDamage: 60, push: 2, lift: 0 }), yawTo(p.pos, o.pos), { source: 'eco' });
          });
        }
    }
  }

  /** La definitiva de maestro: cada una añade algo al terminar o al caer. */
  private reprise(e: SimEvent): void {
    const { sim } = this;
    const { wait, radius, damage } = ENCORE[sim.character.id];
    const hit = (at: Vec3, extra: Partial<HitWindow>): void => {
      sim.emit({ type: 'shock', pos: at, radius, power: 'devastador' });
      for (const o of this.near(at, radius)) sim.hitEnemy(o, toll(damage, { power: 'pesado', guardDamage: damage * 1.5, ...extra }), yawTo(at, o.pos), { source: 'eco' });
    };
    const here = (): Vec3 => v3(sim.player.pos.x, sim.player.pos.y, sim.player.pos.z);
    if (e.type === 'repique' && !e.on && sim.character.echo) this.later(1, () => hit(here(), { stun: 1600, push: 5, lift: 3 }));
    else if (e.type === 'bear' && !e.on) this.later(1, () => hit(here(), { bury: 2600, push: 0, lift: 0 }));
    else if (e.type === 'oniStrike') this.later(ticks(wait), () => hit(here(), { power: 'devastador', push: 12, lift: 5 }));
    else if (e.type === 'burp' && !this.belched) {
      this.belched = true;
      this.later(ticks(wait), () => {
        sim.burp.repeat();
        this.belched = false;
      });
    } else if (e.type === 'meteorHit' && !this.mine && !e.big) for (const o of this.near(e.pos, radius)) this.mark(o.id, 1, false);
  }
  private belched = false;
  /** El meteorito que cae es de una mejora, no de la definitiva. */
  private mine = false;

  /** Ha conectado un ataque del jugador. */
  private landed(e: Extract<SimEvent, { type: 'hit' }>, attack: string): void {
    const { sim } = this;
    const p = sim.player;
    if (e.bell) return;
    const target = sim.enemies.find((o) => o.id === e.targetId);
    if (!target) return;
    const def = attackById(attack);
    this.streak++;
    const fresh = p.attackSerial !== this.lastUse;
    if (fresh) {
      this.lastUse = p.attackSerial;
      this.hits++;
      if (this.moves.includes(attack)) this.moves.length = 0;
      this.moves.push(attack);
      if (this.moves.length === 3) {
        this.moves.length = 0;
        if (this.lvl('tercera')) this.again(target, e.damage * this.v('tercera', 'eco'), e.yaw, 9);
      }
    }
    if (this.lvl('resonador') && !sim.repique.active) this.again(target, e.damage * this.v('resonador', 'parte'), e.yaw, 7);
    if (this.lvl('trenza') && def.weapon === 'cuerdas') this.jump(target, e.damage * this.v('trenza', 'parte'), 5);
    if (this.lvl('rebote') && def.weapon === 'ultima') this.jump(target, e.damage * this.v('rebote', 'parte'), 8, true);
    if (this.relayed) {
      this.relayed = false;
      this.burst(e.pos, 3.2, this.v('relevo', 'daño'), 'pesado');
    }
    const heavy = e.power !== 'ligero' || isFinisher(attack);
    if (heavy && this.spentUse !== p.attackSerial) {
      this.spentUse = p.attackSerial;
      if (this.lvl('yunque') && def.weapon === 'badajo') this.burst(v3(p.pos.x + Math.sin(p.yaw) * 2.8, p.pos.y, p.pos.z + Math.cos(p.yaw) * 2.8), 3.2, this.v('yunque', 'daño'), 'pesado');
      if (this.lvl('cosido')) for (const o of [target, ...this.near(target.pos, 7)]) this.linked.set(o.id, sim.tick + LINK);
      if (this.lvl('iman')) for (const o of this.near(target.pos, this.v('iman', 'radio'))) if (o !== target && !o.def.rooted && !o.def.anchored) o.lure(yawTo(o.pos, target.pos), clamp(distXZ(o.pos, target.pos) - 1.4, 0, 3) * 5, ticks(260));
    }
    if (fresh && this.lvl('suelta') && this.hits % this.v('suelta', 'cada') === 0) this.meteor(target.pos);
    if (this.thrown === target.id) {
      this.thrown = -1;
      if (this.lvl('mudanza')) this.later(26, () => this.burst(target.pos, this.v('mudanza', 'radio'), this.v('mudanza', 'daño'), 'pesado'));
    }
  }

  /** Lo que sufre un cosido lo sufren los demás. */
  private share(id: number, damage: number): void {
    const { sim } = this;
    if (this.linking || !this.lvl('cosido') || (this.linked.get(id) ?? 0) <= sim.tick) return;
    const part = damage * this.v('cosido', 'parte');
    if (part < 1) return;
    this.later(2, () => {
      this.linking = true;
      for (const o of [...sim.enemies]) if (o.id !== id && o.alive && (this.linked.get(o.id) ?? 0) > sim.tick) this.strike(o, part, o.yaw + Math.PI);
      this.linking = false;
    });
  }

  tick(): void {
    const { sim } = this;
    const p = sim.player;
    for (let i = 0; i < this.queue.length; i++) {
      const q = this.queue[i]!;
      if (q.at > sim.tick) continue;
      this.queue.splice(i--, 1);
      q.f();
    }
    if (this.counterFor > 0) this.counterFor--;
    if (this.killT > 0 && --this.killT === 0) this.kills = 0;
    if (this.shieldIn > 0) this.shieldIn--;
    if (this.lvl('filo') && p.state === 'esquiva') {
      for (const o of this.near(p.pos, 1.5)) {
        if (this.cut.has(o.id)) continue;
        this.cut.add(o.id);
        this.strike(o, this.v('filo', 'daño'), p.dodgeYaw, 'pesado');
      }
    }
    if (this.shards > 0) {
      this.spin += ORBIT.spin;
      const step = Math.max(1, Math.round(ORBIT.every / this.shards));
      if (p.alive && sim.tick % step === 0) {
        const o = this.near(p.pos, ORBIT.radius + 0.4).sort((a, b) => distXZ(a.pos, p.pos) - distXZ(b.pos, p.pos))[0];
        if (o) this.strike(o, this.v('esquirlas', 'daño'), yawTo(p.pos, o.pos));
      }
    }
    if (this.lvl('hora') && sim.hostiles > 0 && ++this.hour >= ticks(this.v('hora', 'cada'))) {
      this.hour = 0;
      sim.emit({ type: 'hour', pos: v3(p.pos.x, p.pos.y, p.pos.z) });
      for (const o of [...sim.enemies]) if (this.open(o) && distXZ(o.pos, p.pos) < 20 && sim.inView(o.pos)) this.strike(o, this.v('hora', 'daño'), yawTo(p.pos, o.pos), 'pesado');
    }
  }

  // --- Piezas ----------------------------------------------------------------

  later(n: number, f: () => void): void {
    this.queue.push({ at: this.sim.tick + n, f });
  }
  private open(e: Enemy): boolean {
    return e.alive && !e.immune && e.foe;
  }
  near(at: Vec3, r: number): Enemy[] {
    return this.sim.enemies.filter((e) => this.open(e) && distXZ(e.pos, at) < r + e.radius && Math.abs(e.pos.y - at.y) < 4);
  }
  strike(e: Enemy, damage: number, yaw: number, power: 'ligero' | 'pesado' = 'ligero'): void {
    if (this.open(e)) this.sim.hitEnemy(e, toll(damage, power === 'pesado' ? { power, push: 7, lift: 4, heft: 4 } : {}), yaw, { source: 'eco' });
  }
  burst(pos: Vec3, r: number, damage: number, power: 'ligero' | 'pesado' = 'ligero'): void {
    const at = v3(pos.x, pos.y, pos.z);
    this.later(1, () => {
      this.sim.emit({ type: 'shock', pos: at, radius: r, power });
      for (const e of this.near(at, r)) this.strike(e, damage, yawTo(at, e.pos), power);
    });
  }
  /** El mismo golpe otra vez, un poco después. */
  private again(e: Enemy, damage: number, yaw: number, wait: number): void {
    if (damage < 1) return;
    this.later(wait, () => {
      if (!this.open(e)) return;
      this.sim.emit({ type: 'echo', pos: v3(e.pos.x, e.pos.y + e.height * 0.55, e.pos.z) });
      this.strike(e, damage, yaw);
    });
  }
  /** Salta al más cercano que no sea quien lo ha recibido. */
  private jump(from: Enemy, damage: number, reach: number, echo = false): void {
    this.later(3, () => {
      const o = this.near(from.pos, reach).filter((x) => x !== from).sort((a, b) => distXZ(a.pos, from.pos) - distXZ(b.pos, from.pos))[0];
      if (!o) return;
      this.sim.emit({ type: 'echo', pos: v3(o.pos.x, o.pos.y + o.height * 0.55, o.pos.z) });
      this.strike(o, damage, yawTo(from.pos, o.pos));
      if (echo && this.open(o) && o.hp > 0 && o.addSeal(--this.seal, ECO.max)) this.sim.emit({ type: 'seal', targetId: o.id, pos: v3(o.pos.x, o.pos.y + o.height * 0.6, o.pos.z), count: o.seals, echo: true });
    });
  }
  private sealing = false;
  private mark(id: number, n: number, claw: boolean): void {
    this.later(1, () => {
      const e = this.sim.enemies.find((o) => o.id === id);
      if (!e || !this.open(e) || e.hp <= 0) return;
      this.sealing = true;
      for (let i = 0; i < n; i++) if (e.addSeal(--this.seal)) this.sim.emit({ type: 'seal', targetId: e.id, pos: v3(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z), count: e.seals, ...(claw && { claw: true }) });
      this.sealing = false;
    });
  }
  private notes = 0;
  meteor(pos: Vec3, big = false): void {
    const at = v3(pos.x, pos.y, pos.z);
    const wait = ticks(420);
    const radius = big ? 3.6 : 2.5;
    this.later(1, () => this.sim.emit({ type: 'meteor', pos: at, from: v3(at.x + 6, at.y + 15, at.z + 6), radius, ticks: wait, big }));
    this.later(wait + 1, () => {
      this.mine = true;
      this.sim.emit({ type: 'meteorHit', pos: at, radius, n: this.notes++, big });
      this.mine = false;
      for (const e of this.near(at, radius)) this.strike(e, this.lvl('suelta') ? this.v('suelta', 'daño') : 24, yawTo(at, e.pos), 'pesado');
    });
  }
}
