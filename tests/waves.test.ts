import { describe, expect, it } from 'vitest';
import { campaign, type Hand } from './bots';

const runs = async (hand: Hand, diff: 'normal' | 'frenesi' = 'normal') => {
  const all: Awaited<ReturnType<typeof campaign>>[] = [];
  for (const s of [101, 202, 303]) all.push(await campaign(hand, diff, s));
  const mean = (f: (r: (typeof all)[number]) => number): number => all.reduce((a, r) => a + f(r), 0) / all.length;
  const high = mean((r) => r.ranks[3]! + r.ranks[4]! + r.ranks[5]!);
  if (process.env['VER']) console.log(hand, diff, `t ${mean((r) => r.time).toFixed(0)} golpes ${mean((r) => r.hits).toFixed(1)} mínima ${mean((r) => r.minHp).toFixed(0)} rango≥3 ${high.toFixed(0)} %`);
  return { done: all.every((r) => r.done), time: mean((r) => r.time), minHp: mean((r) => r.minHp), deaths: mean((r) => r.deaths), high, repiques: mean((r) => r.repiques) };
};

/** Las seis oleadas de punta a punta, con tres maneras de jugar. */
describe('partida de oleadas', () => {
  it('machacar un botón las termina en Normal, pero sin lucirse', async () => {
    const r = await runs('machacón');
    expect(r).toMatchObject({ done: true, deaths: 0 });
    expect(r.high).toBeLessThan(8);
  }, 60000);
  it('la variedad sube el rango, y con dos armas más que con una', async () => {
    const [one, two] = [await runs('badajo'), await runs('dos armas')];
    expect(one.high).toBeGreaterThan(40);
    expect(two.high).toBeGreaterThan(one.high);
    expect(one.repiques).toBeGreaterThan(1);
    expect(one.repiques).toBeLessThan(4);
  }, 60000);
  it('en Frenesí machacar no basta', async () => {
    const [mash, both] = [await runs('machacón', 'frenesi'), await runs('dos armas', 'frenesi')];
    expect(mash.minHp).toBeLessThan(25);
    expect(both.minHp).toBeGreaterThan(mash.minHp + 20);
  }, 60000);
});
