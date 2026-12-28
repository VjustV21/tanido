import { describe, expect, it } from 'vitest';
import { distXZ } from '../src/core/math';
import type { ActionName } from '../src/input/actions';
import { CAT_LIFE, MAX_CATS } from '../src/sim/cats';
import { CHARACTERS, type CharacterId } from '../src/sim/characters';
import { TRIGO } from '../src/sim/combat/trigo';
import { CAIDA } from '../src/sim/level/caida';
import type { SimEvent } from '../src/sim/events';
import { campaign } from './bots';
import { route } from './feel';
import { Driver, FLAT } from './helpers';

const VER = process.env['VER'];
const L = 'light';
const H = 'heavy';
const E = 'launcher';

async function mario(level = FLAT, seed = 7) {
  const d = await Driver.create(level, seed, 'mario');
  d.sim.player.weapon = 'trigo';
  d.sim.debug.freezeAi = d.sim.debug.invincible = true;
  return d;
}

describe('los gatos del Trigo', () => {
  it('nunca hay más de seis, ninguno se queda para siempre y ninguno acaba dentro de una pared', async () => {
    // Por toda la región, pegado a muros, escombros y bordes, con todos los ataques.
    const spots = [CAIDA.spawn, ...(CAIDA.region?.checkpoints ?? []), ...(CAIDA.region?.encounters ?? []).map((e) => ({ ...e.zone, yaw: 0 }))];
    const ids = Object.keys(TRIGO);
    let seen = 0;
    let stuck = 0;
    let buried = 0;
    const how = new Map<string, number>();
    const d = await mario(CAIDA);
    const p = d.sim.player;
    for (const [k, s] of spots.entries()) {
      p.respawnAt(s.x, s.y + 0.1, s.z, k * 0.9);
      const age = new Map<number, number>();
      for (let i = 0; i < 260; i++) {
        if (i % 19 === 0 && i < 220) {
          p.yaw += 0.8;
          p.startAttack(ids[(k * 5 + i / 19) % ids.length]!);
        }
        d.tick();
        const { items } = d.sim.cats;
        expect(items.length).toBeLessThanOrEqual(MAX_CATS);
        for (const c of items) {
          seen++;
          age.set(c.id, (age.get(c.id) ?? 0) + 1);
          if (age.get(c.id)! > CAT_LIFE) stuck++;
          // Un rayo que nace dentro de un sólido da distancia cero.
          if (d.sim.physics.raycast(c.pos.x, c.pos.y + 0.12, c.pos.z, 0, 1, 0, 0.02)?.dist === 0) {
            buried++;
            how.set(c.act + c.order.mode, (how.get(c.act + c.order.mode) ?? 0) + 1);
          }
          expect(Number.isFinite(c.pos.x + c.pos.y + c.pos.z + c.yaw)).toBe(true);
        }
      }
    }
    if (VER) console.log('gatos·tick', seen, 'dentro de un sólido', buried, how);
    expect(seen).toBeGreaterThan(3000);
    expect(stuck).toBe(0);
    expect(buried / seen).toBeLessThan(0.002);
    d.run(CAT_LIFE);
    expect(d.sim.cats.items.length).toBe(0);
  }, 30000);

  it('siempre caen de pie: todo el que toca suelo acaba posado en él', async () => {
    const d = await mario();
    const e = d.enemy('muneco', 0, 4);
    d.run(5);
    let landed = 0;
    for (const id of ['t1', 't4', 'tllh', 'tlaunch', 'tcontra']) {
      d.sim.player.respawnAt(0, 0.05, 0, 0);
      d.sim.player.startAttack(id);
      const up = new Set<number>();
      const sat = new Set<number>();
      for (let i = 0; i < 130; i++) {
        d.tick();
        for (const c of d.sim.cats.items) {
          up.add(c.id);
          if (c.act !== 'posa') continue;
          sat.add(c.id);
          expect(Math.abs(c.pos.y)).toBeLessThan(0.02);
        }
      }
      expect([...sat].sort(), id).toEqual([...up].sort());
      landed += sat.size;
    }
    expect(landed).toBeGreaterThan(12);
    expect(e.alive).toBe(true);
  });

  it('todas las rutas conectan de 1,5 a 8 m', async () => {
    const miss: string[] = [];
    for (const r of [[L, L, L, L], [L, H, H], [L, L, H], [H, H], [E, L, L, L], [E, L, H]] as ActionName[][]) {
      for (const dist of [1.5, 4, 8]) {
        const out = await route(r, dist, 0, { weapon: 'trigo', steer: true });
        for (const o of out) if (!o.hit) miss.push(`${r.join(' ')} a ${dist}: ${o.id}`);
      }
    }
    expect(miss).toEqual([]);
  }, 60000);

  it('arañan hasta tres marcas; la Barra las cobra con más daño y más empuje', async () => {
    const blow = async (marks: number) => {
      const d = await mario();
      const e = d.enemy('pabilo', 0, 1.8);
      d.run(50);
      e.hp = 900;
      for (let i = 0; i < 4 && e.seals < marks; i++) {
        d.sim.player.startAttack(`t${(i % 2) + 1}`);
        d.run(45);
      }
      expect(e.seals).toBe(marks);
      d.sim.player.respawnAt(e.pos.x, 0.05, e.pos.z - 1.7, 0);
      d.sim.player.weapon = 'barra';
      const [hp, z] = [e.hp, e.pos.z];
      d.sim.player.startAttack('b1');
      d.run(40);
      expect(e.seals).toBe(0);
      return { damage: hp - e.hp, push: e.pos.z - z };
    };
    const [none, one, three] = [await blow(0), await blow(1), await blow(3)];
    if (VER) console.log(none, one, three);
    expect(one.damage).toBeGreaterThan(none.damage * 1.8);
    expect(three.damage).toBeGreaterThan(one.damage * 2);
    expect(one.push).toBeGreaterThan(none.push);
    expect(three.push).toBeGreaterThan(one.push + 1);
  });

  it('colgados de un enemigo lo frenan sin cambiar cuándo avisa ni cuándo pega', async () => {
    const chase = async (cling: boolean) => {
      const d = await mario();
      const e = d.enemy('pabilo', 0, 9);
      d.run(50);
      e.hp = 900;
      if (cling) {
        d.sim.player.startAttack('tagarra');
        d.run(40);
        expect(d.sim.cats.on(e)).toBe(4);
      }
      d.sim.debug.freezeAi = false;
      const from = distXZ(e.pos, d.sim.player.pos);
      d.run(45);
      return from - distXZ(e.pos, d.sim.player.pos);
    };
    const [free, held] = [await chase(false), await chase(true)];
    if (VER) console.log('avanza', free, held);
    expect(held).toBeLessThan(free * 0.5);
    const { react } = await import('./feel');
    expect(await react(0, 'parry', 300, undefined, 'pabilo', 'mario', 'trigo')).toEqual(await react(0, 'parry', 300));
  });

  it('entre todos lo levantan, y Mario sube con él', async () => {
    const d = await mario();
    const e = d.enemy('pabilo', 0, 3);
    d.run(50);
    e.hp = 900;
    d.hold('launcher');
    d.tick('launcher');
    let top = 0;
    let mine = 0;
    for (let i = 0; i < 45; i++) {
      d.tick();
      top = Math.max(top, e.pos.y);
      mine = Math.max(mine, d.sim.player.pos.y);
    }
    expect(top).toBeGreaterThan(1.8);
    expect(mine).toBeGreaterThan(1.8);
  });
});

describe('la cadena de gatos', () => {
  it('llega a los mismos sitios que el gancho de los demás', async () => {
    const fly = async (who: CharacterId, weapon: 0 | 1) => {
      const out: number[] = [];
      for (const a of CAIDA.anchors ?? []) {
        const d = await Driver.create(CAIDA, 7, who);
        const p = d.sim.player;
        p.weapon = CHARACTERS[who].weapons[weapon];
        p.respawnAt(a.x, a.y - 1, a.z + 10, Math.PI);
        p.grounded = false;
        p.fsm.go('aire');
        d.camYaw = Math.PI;
        d.tick('hook');
        const seen: SimEvent[] = [];
        let near = 99;
        for (let i = 0; i < 60; i++) {
          d.tick();
          seen.push(...d.sim.events);
          near = Math.min(near, Math.hypot(p.pos.x - a.x, p.pos.y + 0.9 - a.y, p.pos.z - a.z));
        }
        out.push(seen.some((e) => e.type === 'hookGrab') ? Math.round(near * 100) : -1);
      }
      return out;
    };
    const base = await fly('tanedora', 0);
    expect(base.length).toBeGreaterThan(0);
    expect(base.some((n) => n >= 0)).toBe(true);
    expect(await fly('mario', 0)).toEqual(base);
    expect(await fly('mario', 1)).toEqual(base);
  }, 30000);
});

describe('equilibrio con las dos armas', () => {
  it('termina las oleadas en un tiempo parecido al de Yugen, con golpes más flojos y más seguidos', async () => {
    const run = async (who: CharacterId) => {
      const all = await Promise.all(Array.from({ length: 12 }, (_, i) => 101 * (i + 1)).map((s) => campaign('dos armas', 'normal', s, 400, who)));
      expect(all.every((r) => r.done && r.deaths === 0), who).toBe(true);
      const sum = (f: (r: (typeof all)[number]) => number): number => all.reduce((x, r) => x + f(r), 0);
      return { time: sum((r) => r.time) / all.length, each: sum((r) => r.own.damage) / sum((r) => r.own.hits), rate: sum((r) => r.own.hits) / sum((r) => r.time), repiques: sum((r) => r.repiques) / all.length };
    };
    const [y, m] = [await run('yugen'), await run('mario')];
    if (VER) console.log(y, m, await run('tanedora'));
    expect(m.each).toBeLessThan(y.each * 0.8);
    expect(m.rate).toBeGreaterThan(y.rate * 1.1);
    expect(m.time / y.time).toBeGreaterThan(0.8);
    // Sin el gigante, Mario tarda de media un 22-26 % más: ritmo aceptado. El resto es azar de doce partidas.
    expect(m.time / y.time).toBeLessThan(1.4);
  }, 90000);
});
