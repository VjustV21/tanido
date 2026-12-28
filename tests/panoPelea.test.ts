import { describe, expect, it } from 'vitest';
import type { ActionName } from '../src/input/actions';
import { CAIDA } from '../src/sim/level/caida';
import type { EnemyId } from '../src/sim/enemies/defs';
import { campaign } from './bots';
import { react, route } from './feel';
import { Driver, FLAT } from './helpers';

const [L, H, E]: ActionName[] = ['light', 'heavy', 'launcher'];

describe('Pano peleando', () => {
  it.each(['pala', 'manos'] as const)('%s: todas las rutas conectan de 1 a 5 m', async (weapon) => {
    const miss: string[] = [];
    for (const r of [[L, L, L, L], [L, H], [L, L, H], [E, L, L]] as ActionName[][]) {
      for (const dist of [1, 2, 3.5, 5]) {
        const out = await route(r, dist, 0, { weapon, steer: true });
        // De lejos el primero acorta la distancia; a partir de ahí, ni un fallo. El agarrón no pega: lanza.
        out.forEach((o, i) => {
          if (!o.hit && o.id !== 'nh1' && !(i === 0 && dist > 2)) miss.push(`${r.join(' ')} a ${dist}: ${o.id}`);
        });
      }
    }
    expect(miss).toEqual([]);
  }, 60000);

  it('responde igual de rápido que los demás: el destello se para y se esquiva', async () => {
    for (const w of ['pala', 'manos'] as const) for (const button of ['parry', 'dodge'] as const) for (const ms of [250, 380]) {
      expect(await react(0, button, ms, undefined, 'pabilo', 'pano', w), `${w} ${button} ${ms}`).toEqual(await react(0, button, ms));
    }
  });

  it('pega menos veces y más fuerte que nadie, sin ser mejor', async () => {
    const run = async (who: 'tanedora' | 'yugen' | 'mario' | 'pano') => {
      const all = await Promise.all([101, 202, 303, 404, 505, 606].map((s) => campaign('dos armas', 'normal', s, 400, who)));
      expect(all.every((r) => r.done && r.deaths === 0), who).toBe(true);
      const sum = (f: (r: (typeof all)[number]) => number): number => all.reduce((x, r) => x + f(r), 0);
      return { time: sum((r) => r.time) / all.length, each: sum((r) => r.own.damage) / sum((r) => r.own.hits), rate: sum((r) => r.own.hits) / sum((r) => r.time), hurt: sum((r) => r.hits) };
    };
    const pano = await run('pano');
    const rest = [await run('tanedora'), await run('yugen'), await run('mario')];
    if (process.env['VER']) console.log(pano, rest);
    for (const o of rest) {
      expect(pano.each).toBeGreaterThan(o.each * 1.2);
      expect(pano.rate).toBeLessThan(o.rate);
    }
    // Ni más rápido que el más rápido ni mucho más lento que el más lento; y encaja más que ninguno.
    expect(pano.time).toBeGreaterThan(Math.min(...rest.map((o) => o.time)));
    expect(pano.time).toBeLessThan(Math.max(...rest.map((o) => o.time)) * 1.3);
    expect(pano.hurt).toBeGreaterThan(Math.max(...rest.map((o) => o.hurt)));
  }, 120000);

  it('dos minutos a botonazos contra veinte, con el oso cada poco: nadie sale, se atasca ni se queda tieso', async () => {
    for (const [level, x, y, z] of [[FLAT, 0, 0.05, 0], [CAIDA, 0, 2.1, -49]] as const) {
      const d = await Driver.create(level, 11, 'pano');
      const { sim } = d;
      const p = sim.player;
      sim.debug.invincible = true;
      p.respawnAt(x, y, z, Math.PI);
      const arena = level === CAIDA ? { x, y, z, r: 7 } : undefined;
      const kinds: EnemyId[] = ['pabilo', 'pabilo', 'celador', 'goteron', 'polilla', 'pabilo', 'sacristan'];
      const keys: ActionName[] = ['light', 'heavy', 'launcher', 'jump', 'dodge', 'hook', 'swap', 'parry', 'light', 'heavy'];
      let r = 1;
      const rnd = (): number => (r = (r * 16807) % 2147483647) / 2147483647;
      const stuck = new Map<number, number>();
      const from = new Map<number, number>();
      let own = 0;
      let was = '';
      for (let i = 0; i < 7200; i++) {
        if (i % 120 === 0) for (let k = sim.enemies.filter((e) => e.foe).length; k < 20; k++) sim.spawn(kinds[(i + k) % 7]!, { x: x + Math.cos(k * 2.4) * 5, y: y + 0.05, z: z + Math.sin(k * 2.4) * 5 }, 0, null, false, arena);
        if (i % 900 === 0) sim.repique.charge = 1;
        const a = rnd() * 6.28;
        if (i % 40 === 0) d.move = { x: Math.sin(a), z: Math.cos(a) };
        d.tick(...(i % 900 === 5 ? (['burst'] as ActionName[]) : rnd() < 0.16 ? [keys[Math.floor(rnd() * keys.length)]!] : []));
        // Nadie se queda para siempre en un estado que solo dura un rato.
        own = p.state === was && p.state !== 'suelo' ? own + 1 : 0;
        was = p.state;
        expect(own, p.state).toBeLessThan(400);
        for (const v of [p.pos.x, p.pos.y, p.pos.z, p.vel.x, p.vel.y, p.vel.z]) expect(Number.isFinite(v)).toBe(true);
        for (const e of sim.enemies) {
          if (!e.alive || !e.foe) continue;
          expect(Number.isFinite(e.pos.x + e.pos.y + e.pos.z), e.state).toBe(true);
          expect(e.pos.y, `${e.def.id} ${e.state}`).toBeGreaterThan(y - 2.5);
          // Pueden seguirlo fuera de su zona por su pie; salir despedidos más lejos, no.
          const r = Math.hypot(e.pos.x - x, e.pos.z - z);
          if (!arena || !e.flung) from.delete(e.id);
          else {
            if (!from.has(e.id)) from.set(e.id, r);
            expect(r, `${e.def.id} ${e.state}`).toBeLessThan(Math.max(e.zone.r + 1.5, from.get(e.id)! + 2.5));
          }
          if (['agarrado', 'enterrado'].includes(e.state)) {
            stuck.set(e.id, (stuck.get(e.id) ?? 0) + 1);
            expect(stuck.get(e.id), e.state).toBeLessThan(700);
          } else stuck.delete(e.id);
          if (e.state === 'agarrado') expect(p.carried, 'nadie se queda en el aire sin manos que lo sostengan').toBe(e);
        }
      }
    }
  }, 120000);
});
