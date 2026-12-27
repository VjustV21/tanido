import { describe, expect, it } from 'vitest';
import { distXZ, yawTo } from '../src/core/math';
import { ticks } from '../src/core/time';
import { CHARACTERS, type CharacterId } from '../src/sim/characters';
import { ATTACKS, WEAPONS } from '../src/sim/combat/arsenal';
import { DODGE_INVULN_MS } from '../src/sim/combat/defense';
import { attackLength, type WeaponId } from '../src/sim/combat/types';
import { ENEMIES, type HostileId } from '../src/sim/enemies/defs';
import { TEST_ROOM } from '../src/sim/level/testRoom';
import { campaign, type Hand } from './bots';
import { react } from './feel';
import { Driver, FLAT } from './helpers';

const start = async (who: CharacterId, weapon?: WeaponId, level = FLAT): Promise<Driver> => {
  const d = await Driver.create(level, 7, who);
  if (weapon) d.sim.player.weapon = weapon;
  return d;
};

describe('movimiento con peso', () => {
  const pace = async (who: CharacterId, weapon: WeaponId) => {
    const d = await start(who, weapon);
    const p = d.sim.player;
    d.move = { x: 0, z: 1 };
    let ramp = 0;
    while (p.speed < CHARACTERS[who].handling[weapon]!.speed * 8.8 * 0.95 && ramp < 60) (d.tick(), ramp++);
    d.run(40);
    const top = p.speed;
    d.move = { x: 1, z: 0 };
    d.run(6);
    const turned = p.yaw;
    d.run(40);
    d.move = { x: 0, z: 0 };
    const x = p.pos.x;
    d.run(40);
    return { top, ramp, turned, slide: p.pos.x - x };
  };
  it('Meridiana corre un 15 % menos y Vigilia un 7 %; con la espada cuesta más arrancar, girar y parar', async () => {
    const [m, v] = [await pace('yugen', 'meridiana'), await pace('yugen', 'vigilia')];
    expect(m.top).toBeCloseTo(8.8 * 0.85, 2);
    expect(v.top).toBeCloseTo(8.8 * 0.93, 2);
    expect(m.ramp).toBeGreaterThan(v.ramp);
    expect(m.turned).toBeLessThan(v.turned);
    expect(m.slide).toBeGreaterThan(v.slide * 1.2);
    // Impone, no es torpe: arranca en menos de un cuarto de segundo y para en poco más de un metro.
    expect(m.ramp).toBeLessThan(ticks(250));
    expect(m.slide).toBeLessThan(1.1);
  });
  it('la esquiva dura 0,34 s, protege 0,20 y recorre menos', async () => {
    const roll = async (who: CharacterId) => {
      const d = await start(who);
      d.move = { x: 0, z: 1 };
      d.tick('dodge');
      let n = 0;
      let safe = 0;
      const z = d.sim.player.pos.z;
      while (d.sim.player.state === 'esquiva') {
        if (d.sim.player.fsm.t < ticks(DODGE_INVULN_MS)) safe++;
        d.tick();
        n++;
      }
      return { n, safe, dist: d.sim.player.pos.z - z };
    };
    const [t, y] = [await roll('tanedora'), await roll('yugen')];
    expect([t.n, y.n]).toEqual([ticks(280), ticks(340)]);
    expect(y.safe).toBe(t.safe);
    expect(y.dist).toBeLessThan(t.dist - 0.5);
  });
  it('salta igual de alto y llega igual de lejos, parado, corriendo y a toda velocidad', async () => {
    const leap = async (who: CharacterId, weapon: WeaponId, run: number, sprint: boolean, double: boolean): Promise<[number, number]> => {
      const d = await start(who, weapon);
      const p = d.sim.player;
      d.move = { x: 0, z: 1 };
      if (sprint) d.tick('dodge');
      d.run(run);
      d.hold('jump');
      const z = p.pos.z;
      d.tick('jump');
      let top = 0;
      for (let i = 0; i < 200 && (!p.grounded || i < 3); i++) {
        d.tick(...(double && i === 22 ? (['jump'] as const) : []));
        top = Math.max(top, p.pos.y);
      }
      return [top, p.pos.z - z];
    };
    for (const [run, sprint] of [[0, false], [8, false], [40, false], [60, true]] as const) for (const double of [false, true]) {
      const ref = await leap('tanedora', 'badajo', run, sprint, double);
      for (const w of ['meridiana', 'vigilia'] as const) {
        const got = await leap('yugen', w, run, sprint, double);
        expect(got[0], `altura ${w} ${run}`).toBeCloseTo(ref[0], 1);
        expect(got[1] / ref[1], `alcance ${w} tras ${run} ticks, doble ${double}`).toBeGreaterThan(0.97);
        expect(got[1] / ref[1], `alcance ${w} tras ${run} ticks, doble ${double}`).toBeLessThan(1.05);
      }
    }
  });
  it('esquiva y para a tiempo los ataques de todos los enemigos, con las dos armas', async () => {
    for (const kind of Object.keys(ENEMIES) as HostileId[]) for (const [i, a] of ENEMIES[kind].attacks.entries()) {
      if (ENEMIES[kind].brain !== 'acoso') continue;
      for (const w of ['meridiana', 'vigilia'] as const) for (const ms of [260, 310, 360]) {
        expect(await react(i, 'dodge', ms, undefined, kind, 'yugen', w), `esquiva ${a.name} a ${ms} ms con ${w}`).toBe(true);
        if (a.parryable) expect(await react(i, 'parry', ms, undefined, kind, 'yugen', w), `para ${a.name} a ${ms} ms con ${w}`).toBe(true);
      }
    }
  }, 30000);

  type Step = { x: number; z: number; until: (d: Driver) => boolean; press?: (d: Driver, n: number) => 'jump' | 'hook' | null; aim?: [number, number] };
  /** Sigue un recorrido de la sala: rumbo al punto y botones según lo que esté pasando. */
  const follow = async (who: CharacterId, weapon: WeaponId, from: [number, number, number], steps: Step[]): Promise<number> => {
    const d = await start(who, weapon, TEST_ROOM);
    d.sim.debug.freezeAi = true;
    const p = d.sim.player;
    p.respawnAt(...from, 0);
    d.hold('jump');
    let total = 0;
    for (const s of steps) {
      let n = 0;
      while (!s.until(d)) {
        if (n > 400) return NaN;
        const y = yawTo(p.pos, { x: s.x, y: 0, z: s.z });
        d.camYaw = y;
        d.move = distXZ(p.pos, { x: s.x, y: 0, z: s.z }) > 0.3 ? { x: Math.sin(y), z: Math.cos(y) } : { x: 0, z: 0 };
        const b = s.press?.(d, n);
        d.tick(...(b ? [b] : []));
        n++;
        total++;
      }
    }
    return total / 60;
  };
  const on = (y: number) => (d: Driver): boolean => d.sim.player.grounded && Math.abs(d.sim.player.pos.y - y) < 0.2;
  it('completa los recorridos de la sala: repisas, muros y argollas', async () => {
    const jumpTwice = (d: Driver, n: number): 'jump' | null => (n === 0 || (!d.sim.player.grounded && d.sim.player.vel.y < 1 && n % 30 === 0) || n === 22 ? 'jump' : null);
    const ways: Record<string, [[number, number, number], Step[]]> = {
      // Doble salto a la primera repisa; de ahí, muro corrido y salto a la de la campana mayor.
      'por los muros': [[-19, 0.05, -7.5], [
        { x: -19, z: -13, until: on(3.4), press: jumpTwice },
        { x: -17.9, z: -15.2, until: (d) => d.sim.player.pos.z < -14.6 },
        { x: -7.4, z: -20.6, until: on(6.4), press: (d, n) => (n === 0 || (d.sim.player.state === 'pared' && d.sim.player.fsm.t > 22) || (d.sim.player.state === 'aire' && d.sim.player.vel.y < 0 && n > 20 && n % 9 === 0) ? 'jump' : null) },
      ]],
      'por las argollas': [[15, 0.05, 14], [
        { x: 15, z: 9, until: (d) => d.sim.player.pos.y > 6, press: (d, n) => (n % 30 === 0 && d.sim.player.state !== 'gancho' ? 'hook' : null) },
        { x: 7, z: -4, until: (d) => d.sim.player.pos.y > 7.4 && d.sim.player.pos.z < -2, press: (d, n) => (n > 6 && n % 12 === 0 && d.sim.player.state !== 'gancho' ? 'hook' : null) },
        { x: 0.5, z: -14, until: (d) => d.sim.player.pos.y > 8.9 && d.sim.player.pos.z < -12, press: (d, n) => (n > 6 && n % 12 === 0 && d.sim.player.state !== 'gancho' ? 'hook' : null) },
        { x: -7.4, z: -20.6, until: on(6.4), press: (_, n) => (n === 25 ? 'jump' : null) },
      ]],
    };
    for (const [name, [from, steps]] of Object.entries(ways)) {
      const ref = await follow('tanedora', 'badajo', from, steps);
      expect(ref, `${name}, Tañedora`).toBeGreaterThan(0);
      for (const w of ['meridiana', 'vigilia'] as const) expect(await follow('yugen', w, from, steps), `${name}, ${w}`).toBeLessThan(ref * 1.35);
    }
  });
});

describe('Meridiana pega con peso', () => {
  const blow = async (kind: HostileId, id: string, guard = 0) => {
    const d = await start('yugen', 'meridiana');
    d.sim.debug.freezeAi = true;
    const e = d.enemy(kind, 0, 2.4);
    d.run(50);
    e.hp = 9999;
    e.guard = guard;
    const from = e.pos.z;
    d.sim.player.startAttack(id);
    d.until(() => d.count('hit') > 0, 60);
    const hit = d.log.find((x) => x.type === 'hit')!;
    let top = 0;
    for (let i = 0; i < 45; i++) {
      d.tick();
      top = Math.max(top, e.pos.y);
    }
    return { d, e, top, back: e.pos.z - from, reaction: hit.type === 'hit' ? hit.reaction : '' };
  };
  it('los ligeros salen despedidos, los medianos retroceden y los pesados se tambalean', async () => {
    for (const id of ['m4', 'mh1', 'mh2', 'mh3', 'mlh']) {
      const [l, m, h] = [await blow('pabilo', id), await blow('celador', id), await blow('sacristan', id, 190)];
      expect(l.reaction, id).toBe('lanzado');
      expect(l.top, id).toBeGreaterThan(0.25);
      expect(m.reaction, id).toBe('retroceso');
      expect(m.top, id).toBeLessThan(0.2);
      expect(m.back, id).toBeGreaterThan(0.25);
      expect(l.back, id).toBeGreaterThan(m.back);
      expect(h.reaction, id).toBe('tambaleo');
      expect(h.back, id).toBeLessThan(l.back);
    }
  });
  it('un grande no queda atrapado: entre tambaleos pasa un rato en el que nada lo mueve', async () => {
    const d = await start('yugen', 'meridiana');
    const e = d.enemy('sacristan', 0, 2.6);
    d.run(50);
    d.sim.debug.invincible = true;
    let held = 0;
    let swings = 0;
    for (let n = 0; n < 900; n++) {
      e.hp = 9999;
      e.guard = 190;
      d.tick(...(n % 8 === 0 ? (['heavy'] as const) : []));
      if (e.state === 'retroceso') held++;
      for (const x of d.sim.events) if (x.type === 'enemySwing') swings++;
    }
    expect(held / 900).toBeLessThan(0.3);
    expect(swings).toBeGreaterThan(2);
  });
  it('alcanzar a varios a la vez no alarga la detención', async () => {
    const stop = async (foes: number, id: string): Promise<number> => {
      const d = await start('yugen', 'meridiana');
      d.sim.debug.freezeAi = true;
      for (let i = 0; i < foes; i++) d.enemy('muneco', Math.sin(i * 0.9) * 2.4, Math.cos(i * 0.9) * 2.4);
      d.sim.player.startAttack(id);
      let n = 0;
      for (let i = 0; i < 90; i++) {
        d.tick();
        if (d.sim.player.freeze > 0) n++;
      }
      return n;
    };
    for (const [id, ms] of [['m3', 80], ['mh2', 140], ['mh3', 180]] as const) {
      expect(await stop(1, id), id).toBe(ticks(ms));
      expect(await stop(7, id), id).toBe(ticks(ms));
    }
  });
  it('el tercero y el cuarto aguantan golpes ligeros; el tercero cede ante los fuertes', async () => {
    for (const [id, damage, holds] of [['m1', 9, false], ['m3', 9, true], ['m3', 12, true], ['m3', 16, false], ['m4', 12, true]] as const) {
      const d = await start('yugen', 'meridiana');
      const e = d.enemy('pabilo', 0, 8);
      d.sim.player.startAttack(id);
      d.run(6);
      d.sim.player.receive(e, damage, 6, true);
      expect(d.sim.player.state, `${id} con ${damage}`).toBe(holds ? 'ataque' : 'herida');
    }
  });
  it('ni el remate retrasa la esquiva o la parada más de 60 ms', async () => {
    for (const id of ['m1', 'm4', 'mh3']) for (const act of ['dodge', 'parry'] as const) {
      const d = await start('yugen', 'meridiana');
      d.sim.debug.freezeAi = true;
      d.enemy('muneco', 0, 2.2);
      d.sim.player.startAttack(id);
      d.until(() => d.count('hit') > 0, 60);
      d.tick(act);
      let n = 1;
      while (d.sim.player.state === 'ataque' && n < 30) (d.tick(), n++);
      expect(n, `${id} con ${act}`).toBeLessThanOrEqual(ticks(60) + 1);
    }
  });
  it('el tajo sigue siendo rápido: lo que crece es la preparación y la vuelta', () => {
    const slash = Object.values(WEAPONS.meridiana.attacks).filter((a) => !a.plunge && a.id !== 'mllh');
    for (const a of slash) expect(a.active, a.id).toBeLessThanOrEqual(180);
    for (const a of slash) expect(a.startup, a.id).toBeLessThanOrEqual(390);
    expect(attackLength(ATTACKS['v1']!)).toBe(380);
  });
});

/** Comparación entre personajes. `VER=1` imprime las cifras de `docs/yugen-peso.md`. */
const SEEDS = [101, 202, 303, 404, 505, 606];
const summary = async (who: CharacterId, hand: Hand) => {
  const all: Awaited<ReturnType<typeof campaign>>[] = [];
  for (const s of SEEDS) all.push(await campaign(hand, 'normal', s, 400, who));
  const mean = (f: (r: (typeof all)[number]) => number): number => all.reduce((a, r) => a + f(r), 0) / all.length;
  return {
    done: all.every((r) => r.done && r.deaths === 0), time: mean((r) => r.time), dps: mean((r) => r.damage / r.time), swings: mean((r) => r.swings),
    landed: mean((r) => r.landed), perHit: mean((r) => r.damage / r.landed), hurt: mean((r) => r.hits),
  };
};
/** Daño por segundo de la cadena ligera completa contra un muñeco, sin sellos ni Resonancia. */
export async function chainDps(weapon: WeaponId, who: CharacterId): Promise<{ dps: number; seconds: number }> {
  const d = await Driver.create(undefined, 7, who);
  const p = d.sim.player;
  p.weapon = weapon;
  const e = d.enemy('muneco', 0, 2.4);
  let dealt = 0;
  let n = 0;
  let rounds = 0;
  for (; n < 900; n++) {
    d.sim.style.value = 0;
    e.seals = 0;
    d.tick(...(n % 4 === 0 ? (['light'] as const) : []));
    for (const x of d.sim.events) {
      if (x.type === 'hit') dealt += x.damage;
      if (x.type === 'swing' && x.attack === WEAPONS[weapon].ground[0]) rounds++;
    }
  }
  return { dps: dealt / (n / 60), seconds: n / 60 / rounds };
}

const show = (label: string, r: object): void => {
  if (process.env['VER']) console.log(label, Object.entries(r).map(([k, v]) => `${k} ${typeof v === 'number' ? v.toFixed(2) : v}`).join('  '));
};

for (const hand of ['dos armas', 'badajo'] as const) {
  it(`oleadas, ${hand}: tiempos parecidos`, async () => {
    const [t, y] = [await summary('tanedora', hand), await summary('yugen', hand)];
    show(`${hand} tañedora`, t);
    show(`${hand} yugen`, y);
    expect(t.done && y.done).toBe(true);
    expect(y.time / t.time).toBeGreaterThan(0.8);
    expect(y.time / t.time).toBeLessThan(1.25);
  }, 120000);
}
it('cadena ligera de cada arma', async () => {
  for (const [w, who] of [['badajo', 'tanedora'], ['cuerdas', 'tanedora'], ['meridiana', 'yugen'], ['vigilia', 'yugen']] as const) {
    show(w, await chainDps(w, who));
    for (const a of WEAPONS[w].ground) if (process.env['VER']) console.log('  ', a, attackLength(WEAPONS[w].attacks[a]!));
  }
}, 60000);
