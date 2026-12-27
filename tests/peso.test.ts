import { expect, it } from 'vitest';
import type { CharacterId } from '../src/sim/characters';
import { attackLength, type WeaponId } from '../src/sim/combat/types';
import { WEAPONS } from '../src/sim/combat/arsenal';
import { campaign, type Hand } from './bots';
import { Driver } from './helpers';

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
