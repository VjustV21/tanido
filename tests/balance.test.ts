import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../src/sim/combat/damage';
import { average, type Style } from './bots';

const show = async (style: Style, foes: number, diff: Difficulty = 'normal') => {
  const r = await average(style, foes, diff);
  if (process.env['VER']) console.log(style, foes, diff, Object.entries(r).map(([k, v]) => `${k} ${v.toFixed(1)}`).join('  '));
  return r;
};

/** Medias de diez semillas: con una sola, un cambio inocuo parece un desastre y al revés. */
describe('equilibrio', () => {
  it('machacar ligeros basta contra seis Pábilos en Normal, pero no sale gratis', async () => {
    const r = await show('machacón', 6);
    expect(r).toMatchObject({ left: 0, deaths: 0 });
    expect(r.time).toBeLessThan(15);
    expect(r.hits).toBeGreaterThan(0.8);
  }, 20000);
  it('jugar con variedad y esquivar limpia veinte sin morir, y mejor que machacando', async () => {
    const [a, m] = [await show('atento', 20), await show('machacón', 20)];
    expect(a).toMatchObject({ left: 0, deaths: 0 });
    expect(a.hits).toBeLessThan(m.hits);
    expect(a.time).toBeLessThan(m.time);
  }, 20000);
  it('la dificultad se nota en la vida que queda', async () => {
    const [h, n, f] = [await show('machacón', 12, 'historia'), await show('machacón', 12), await show('machacón', 12, 'frenesi')];
    expect(h.minHp).toBeGreaterThan(n.minHp + 5);
    expect(f.minHp).toBeLessThan(n.minHp - 10);
  }, 20000);
});
