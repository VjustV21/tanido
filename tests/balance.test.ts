import { describe, expect, it } from 'vitest';
import { yawTo, distXZ } from '../src/core/math';
import { ticks } from '../src/core/time';
import type { ActionName } from '../src/input/actions';
import { Driver } from './helpers';

/**
 * Bots que juegan de verdad contra la simulación. No miden diversión; vigilan que la promesa
 * «te sientes poderoso desde el minuto uno» no se rompa al retocar números.
 */
type Style = 'machacón' | 'atento';

async function fight(style: Style, foes: number, difficulty: 'normal' | 'frenesi' = 'normal', seconds = 60) {
  const d = await Driver.create();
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
        return s && Math.round(e.fsm.t) === ticks(s.from) - 5 && distXZ(e.pos, p.pos) < 4;
      });
      if (threat && threat.seed > 0.25) press.splice(0, 9, 'dodge');
    }
    d.tick(...press);
    minHp = Math.min(minHp, p.hp);
    for (const e of d.sim.events) if (e.type === 'playerDeath') deaths++;
  }
  return { time: n / 60, minHp, deaths, hp: p.hp, hits: d.count('playerHit'), perfect: d.count('perfect'), left: d.sim.enemies.length };
}

describe('equilibrio', () => {
  it('machacar ligeros basta contra seis Pábilos en Normal', async () => {
    const r = await fight('machacón', 6);
    if (process.env['VER']) console.log('machacón 6', r);
    expect(r.left).toBe(0);
    expect(r.deaths).toBe(0);
    expect(r.time).toBeLessThan(25);
  });
  it('jugar con variedad y esquivar limpia veinte sin morir', async () => {
    const r = await fight('atento', 20);
    if (process.env['VER']) console.log('atento 20', r);
    expect(r.left).toBe(0);
    expect(r.deaths).toBe(0);
  });
  it('Frenesí castiga más que Normal', async () => {
    const [a, b] = await Promise.all([fight('machacón', 12, 'normal'), fight('machacón', 12, 'frenesi')]);
    if (process.env['VER']) console.log('12 normal', a, '12 frenesí', b);
    expect(b.minHp).toBeLessThan(a.minHp);
  });
});
