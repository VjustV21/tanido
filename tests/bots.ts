import { distXZ, yawTo } from '../src/core/math';
import { ticks } from '../src/core/time';
import type { ActionName } from '../src/input/actions';
import type { Difficulty } from '../src/sim/combat/damage';
import { MAIN, type CharacterId } from '../src/sim/characters';
import type { WeaponId } from '../src/sim/combat/types';
import { arenaOf } from '../src/sim/endless/data';
import { newRun, type EndlessRun, type EndlessState } from '../src/sim/endless/run';
import { ARENAS } from '../src/sim/level/arenas';
import { Simulation } from '../src/sim/sim';
import { Driver, FLAT } from './helpers';

/**
 * Bots que juegan de verdad contra la simulación. No miden diversión; vigilan que la promesa
 * «te sientes poderoso desde el minuto uno» no se rompa al retocar números.
 */
export type Style = 'machacón' | 'atento';

export async function fight(style: Style, foes: number, difficulty: Difficulty = 'normal', seed = 7, seconds = 60, who: CharacterId = MAIN) {
  const d = await Driver.create(FLAT, seed, who);
  d.sim.setDifficulty(difficulty);
  d.sim.callEnemies(foes);
  const p = d.sim.player;
  let minHp = 100;
  let next = 0;
  let n = 0;
  const combo: ActionName[] = ['light', 'light', 'heavy', 'light', 'light', 'light', 'light', 'heavy', 'heavy', 'launcher', 'light', 'light', 'light', 'heavy'];
  let deaths = 0;
  for (; n < seconds * 60; n++) {
    const foe = d.sim.enemies.filter((e) => e.alive).sort((a, b) => distXZ(a.pos, p.pos) - distXZ(b.pos, p.pos))[0];
    if (!foe) break;
    const y = yawTo(p.pos, foe.pos);
    d.move = distXZ(p.pos, foe.pos) > 2 ? { x: Math.sin(y), z: Math.cos(y) } : { x: 0, z: 0 };
    const press: ActionName[] = [];
    if (n % 9 === 0 && distXZ(p.pos, foe.pos) < 6) press.push(style === 'machacón' ? 'light' : combo[next++ % combo.length]!);
    if (style === 'atento') {
      // Reacciona al destello con ~180 ms de retraso, como una persona atenta, y falla uno de cada cuatro.
      const threat = d.sim.enemies.find((e) => {
        const s = e.state === 'ataque' ? e.attack?.strikes[0] : undefined;
        return s && Math.round(e.fsm.t) === ticks(s.from) - 5 && distXZ(e.pos, p.pos) < 7;
      });
      if (threat && threat.seed > 0.25) press.splice(0, 9, 'dodge');
    }
    d.tick(...press);
    minHp = Math.min(minHp, p.hp);
    for (const e of d.sim.events) if (e.type === 'playerDeath') deaths++;
  }
  return { time: n / 60, minHp, deaths, hp: p.hp, hits: d.count('playerHit'), perfect: d.count('perfect'), left: d.sim.enemies.length };
}


/** Media de varias semillas: una sola pelea dice poco. */
export async function average(style: Style, foes: number, difficulty: Difficulty = 'normal', seeds = 10, who: CharacterId = MAIN) {
  const all: Awaited<ReturnType<typeof fight>>[] = [];
  for (let i = 1; i <= seeds; i++) all.push(await fight(style, foes, difficulty, i * 101, 60, who));
  const mean = (f: (r: (typeof all)[number]) => number): number => all.reduce((a, r) => a + f(r), 0) / all.length;
  return {
    time: mean((r) => r.time), hits: mean((r) => r.hits), minHp: mean((r) => r.minHp),
    deaths: mean((r) => r.deaths), perfect: mean((r) => r.perfect), left: mean((r) => r.left),
  };
}

/** `badajo`: solo la primera arma, con variedad. */
export type Hand = 'machacón' | 'badajo' | 'dos armas';
/** Se repiten con botones distintos por estilo; el de dos armas alterna y usa el gancho. */
const PLANS: Record<Hand, ActionName[]> = {
  machacón: ['light'],
  badajo: ['light', 'light', 'heavy', 'light', 'light', 'light', 'light', 'heavy', 'heavy', 'launcher', 'light', 'light', 'light', 'heavy'],
  'dos armas': ['light', 'light', 'heavy', 'swap', 'light', 'heavy', 'launcher', 'light', 'swap', 'light', 'light', 'heavy', 'swap', 'heavy', 'heavy', 'swap', 'light', 'heavy', 'hook', 'light', 'launcher', 'light', 'light', 'swap', 'light', 'heavy'],
};

/** Desde dónde empieza a pegar con cada arma. */
const REACH: Record<WeaponId, number> = { badajo: 4, cuerdas: 6, meridiana: 4.4, vigilia: 8, barra: 4, trigo: 7.5, pala: 3.6, manos: 3.2, penultima: 4, ultima: 9 };

/** Quien juega: mira la sala y dice qué pulsar en cada tick. `eyes`, de cuántos destellos se entera. */
export function player(d: Driver, hand: Hand, eyes = 0.75): () => ActionName[] {
  const p = d.sim.player;
  const plan = PLANS[hand];
  let next = 0;
  let wait = 0;
  return () => {
    const near = d.sim.enemies.filter((e) => e.alive).sort((a, b) => distXZ(a.pos, p.pos) - distXZ(b.pos, p.pos));
    // Va a por quien puede alcanzar; a por los que vuelan, solo si no queda otro.
    const foe = near.find((e) => e.pos.y < p.pos.y + 2) ?? near[0];
    const press: ActionName[] = [];
    d.move = { x: 0, z: 0 };
    if (foe) {
      const y = yawTo(p.pos, foe.pos);
      const dist = distXZ(p.pos, foe.pos);
      d.camYaw = y;
      if (dist > 2) d.move = { x: Math.sin(y), z: Math.cos(y) };
      const reach = REACH[p.weapon];
      if (--wait <= 0) {
        if (dist < reach && foe.pos.y < p.pos.y + 2) {
          press.push(plan[next++ % plan.length]!);
          wait = 9;
        } else if (hand === 'dos armas' && dist < 15) {
          press.push('hook');
          wait = 30;
        } else if (dist < 3) {
          // Tiene encima a una Polilla: salta y golpea.
          press.push(p.grounded ? 'jump' : 'light');
          wait = 9;
        }
      }
      // El eructo es para grupos: con el medidor lleno espera a tener a tres cerca, o a quien aguante de verdad.
      const worth = d.sim.character.echo !== null || d.sim.bear.on || d.sim.oni.out || d.sim.character.rain || near.filter((e) => e.foe && !e.poison && distXZ(e.pos, p.pos) < 9 && e.hp > e.def.hp * 0.4).length >= 3 || (foe.def.rank === 'élite' && distXZ(foe.pos, p.pos) < 9);
      if (d.sim.repique.charge >= 1 && worth && !d.sim.bear.on && !d.sim.oni.out && !d.sim.rain.out && hand !== 'machacón') press.push('burst');
    }
    // Reacción al destello, con un fallo de cada cuatro. Quien machaca no mira.
    if (hand !== 'machacón') {
      for (const e of d.log.slice(-40)) if (e.type === 'glint' && d.sim.tick - e.tick === 17 && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 7 && d.sim.rng.next() > 1 - eyes) press.splice(0, 9, 'dodge');
    }
    return press;
  };
}

/** Una partida entera de oleadas. */
export async function campaign(hand: Hand, difficulty: Difficulty = 'normal', seed = 7, limit = 900, who: CharacterId = MAIN) {
  const d = await Driver.create(FLAT, seed, who);
  d.sim.setDifficulty(difficulty);
  d.sim.waves.start();
  const p = d.sim.player;
  const play = player(d, hand);
  const inRank = [0, 0, 0, 0, 0, 0];
  let minHp = 100;
  let last = 0;
  let deaths = 0;
  let swings = 0;
  let landed = 0;
  let damage = 0;
  /** Solo lo que dan las armas, sin ecos ni veneno. */
  const own = { hits: 0, damage: 0 };
  let n = 0;
  for (; n < limit * 60 && d.sim.waves.active; n++) {
    inRank[d.sim.style.rank]!++;
    const press = play();
    d.tick(...press);
    minHp = Math.min(minHp, p.hp);
    for (const e of d.sim.events) {
      if (e.type === 'playerDeath') deaths++;
      if (e.type === 'wave') last = n;
      if (e.type === 'swing') swings++;
      if (e.type === 'hit' && !e.bell) {
        landed++;
        damage += e.damage;
        if (e.attack) {
          own.hits++;
          own.damage += e.damage;
        }
      }
    }
  }
  const total = inRank.reduce((a, b) => a + b, 0);
  return {
    done: !d.sim.waves.active, wave: d.sim.waves.index, time: n / 60, finale: (n - last) / 60, minHp, deaths, swings, landed, damage, own, hits: d.count('playerHit'), peak: d.sim.style.peak,
    repiques: d.log.filter((e) => e.type === 'burp' || ((e.type === 'bear' || e.type === 'oni' || e.type === 'rain') && e.on) || (e.type === 'repique' && e.on)).length, ranks: inRank.map((r) => Math.round((r / total) * 100)),
  };
}

/** Una partida de «Sin Campana» hasta caer o hasta la oleada `top`. `pick` elige carta; sin decir nada, al azar. */
export async function endless(who: CharacterId, o: { seed?: number; hand?: Hand; eyes?: number; top?: number; state?: Partial<EndlessState>; pick?: (run: EndlessRun) => number; minutes?: number } = {}) {
  const { seed = 11, hand = 'dos armas', eyes = 0.75, top = 20, pick = (r) => (r.state.wave * 7 + seed) % r.offer.length, minutes = 40 } = o;
  let state: EndlessState = { ...newRun('oleadas', seed, 'normal'), ...o.state };
  const out = { wave: state.wave, minutes: 0, hits: 0, clean: 0, minHp: 100, over: false, kills: 0, waves: [] as number[], state };
  let n = 0;
  let last = 0;
  for (;;) {
    const d = new Driver(await Simulation.create(ARENAS[arenaOf(state.wave + 1)], seed + state.wave, who, undefined, state));
    const play = player(d, hand, eyes);
    const run = d.sim.endless!;
    let moving = false;
    while (!moving && n < minutes * 3600) {
      n++;
      if (run.phase === 'elige') run.choose(pick(run));
      d.tick(...play());
      if (d.log.length > 400) d.log.splice(0, 300);
      out.minHp = Math.min(out.minHp, d.sim.player.hp);
      for (const e of d.sim.events) {
        if (e.type === 'playerHit') out.hits++;
        if (e.type === 'death') out.kills++;
        if (e.type === 'endlessClear') {
          out.wave = e.wave;
          if (e.clean) out.clean++;
          out.waves.push(Math.round((n - last) / 60));
          last = n;
          if (e.wave >= top) moving = true;
        }
        if (e.type === 'endlessOver') (out.over = moving = true);
        if (e.type === 'arenaChange') moving = true;
      }
    }
    state = out.state = run.carry();
    d.sim.physics.dispose();
    if (out.over || out.wave >= top || n >= minutes * 3600) break;
  }
  out.minutes = n / 3600;
  return out;
}
