import { describe, expect, it } from 'vitest';
import { CHARACTERS, type CharacterId } from '../src/sim/characters';
import { LEGS, ORDER, Pilot } from './pilot';

describe('La Caída, de principio a fin', () => {
  it.each(Object.keys(CHARACTERS) as CharacterId[])('%s la recorre entera con sus propias manos', async (who) => {
    const b = await Pilot.create(who);
    for (const leg of ORDER) {
      const t = b.d.sim.tick;
      try { LEGS[leg]!(b); } finally {
        if (process.env['VER']) console.log(who, leg, Math.round((b.d.sim.tick - t) / 60), 's · vida', Math.round(b.p.hp), '· muertes', b.run.progress.deaths, b.fell.join(','), JSON.stringify(b.fights.at(-1)));
      }
    }
    b.rest(400);
    expect(b.run.progress.done).toBe(true);
  }, 120000);
});
