import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS } from '../src/sim/characters';
import { topOf, type BoonId } from '../src/sim/endless/boons';
import { totalOf } from '../src/sim/score';
import { endless } from './bots';

/** Partidas enteras de «Sin Campana» jugadas por el bot. Nadie está a salvo para siempre, y nadie cae nada más empezar. */
describe('Sin Campana: veinte oleadas, y hasta caer', () => {
  for (const who of CHARACTER_IDS) {
    it.concurrent(who, async () => {
      const r = await endless(who, { seed: 33, top: 40 });
      expect(r.wave, 'llega lejos').toBeGreaterThanOrEqual(9);
      expect(r.hits, 'le dan').toBeGreaterThan(8);
      expect(r.over, 'acaba cayendo').toBe(true);
      expect(r.minutes, 'minutos de pelea').toBeGreaterThan(2.5);
      expect(r.minutes, 'minutos de pelea').toBeLessThan(18);
      expect(totalOf(r.state.sheet)).toBeGreaterThan(20000);
    }, 60000);
  }
});
describe('Sin Campana: ninguna mejora hace invencible', () => {
  // Las que más aguantan, desde el principio y al máximo.
  for (const id of ['coraza', 'esquirlas', 'relevo'] as BoonId[]) {
    it.concurrent(id, async () => {
      const r = await endless('tanedora', { seed: 33, top: 45, state: { boons: { [id]: topOf(id) } } });
      expect(r.over).toBe(true);
    }, 90000);
  }
});
