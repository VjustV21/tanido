import { describe, expect, it } from 'vitest';
import { distXZ } from '../src/core/math';
import { ticks } from '../src/core/time';
import { CHARACTERS, type CharacterId } from '../src/sim/characters';
import { ENEMIES } from '../src/sim/enemies/defs';
import { STICKY } from '../src/sim/wax';
import { react } from './feel';
import { Driver } from './helpers';
import type { Skill } from './pilot';
import { SEALS, cerero, duel } from './pilotColmena';

const MOTHER = ENEMIES.madre;
const WHO = Object.keys(CHARACTERS) as CharacterId[];

async function average(who: CharacterId, skill: Skill, seeds = 4) {
  const all = await Promise.all(Array.from({ length: seeds }, (_, i) => duel(who, skill, (i + 1) * 101)));
  const mean = (k: keyof (typeof all)[number]): number => all.reduce((a, r) => a + r[k], 0) / all.length;
  const out = { seconds: mean('seconds'), hits: mean('hits'), deaths: mean('deaths'), parries: mean('parries'), breaks: mean('breaks'), returned: mean('returned') };
  if (process.env['VER']) console.log(who.padEnd(9), skill.padEnd(8), Object.entries(out).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(' · '));
  return out;
}

describe('La Madre de Cera: lectura', () => {
  it('responder al destello vale contra cada ataque, con reacciones de 250 a 340 ms y con los cuatro', async () => {
    for (const who of WHO) for (const [i, a] of MOTHER.attacks.entries()) {
      if (a.rain) continue;
      for (const b of a.parryable ? (['parry', 'dodge'] as const) : (['dodge'] as const)) for (const ms of [250, 295, 340]) {
        // Las gotas, también a bocajarro: el aviso se adelanta.
        for (const at of a.shot ? [2, 4, 10] : [a.ring ? 2 : undefined]) expect(await react(i, b, ms, at, 'madre', who), `${who}: ${b} contra ${a.name} a ${ms} ms, ${at} m`).toBe(true);
      }
    }
  }, 60000);
  it('la lluvia avisa donde cae: se esquiva al verla y alcanza a quien se queda quieto', async () => {
    for (const who of WHO) for (const [press, hurt] of [['dodge', false], [null, true]] as const) {
      const d = await Driver.create(undefined, 7, who);
      const e = d.enemy('madre', 0, 12);
      d.sim.debug.freezeAi = true;
      d.sim.wax.drop(e, { x: 0, y: 0, z: 0 }, 1.7, 70, 15);
      let due = -1;
      for (let n = 0; n < 100; n++) {
        if (due < 0 && d.sim.events.some((x) => x.type === 'glint')) due = n + 16;
        d.tick(...(n === due && press ? [press] : []));
      }
      expect(due, 'avisa').toBeGreaterThan(0);
      expect(d.count('playerHit') > 0, `${who} ${press}`).toBe(hurt);
    }
  });
  it('ninguna embestida parece un teletransporte', () => {
    for (const a of MOTHER.attacks) if (a.lunge) expect((a.lunge.dist / (ticks(a.lunge.to) - ticks(a.lunge.from))) * 60, a.id).toBeLessThanOrEqual(36);
  });
});

describe('La Madre de Cera: reglas', () => {
  it('su cera devuelta le vence la guardia', async () => {
    const d = await Driver.create();
    const e = d.enemy('madre', 0, 9, Math.PI);
    d.sim.debug.freezeAi = true;
    d.run(50);
    let n = 0;
    while (e.state !== 'aturdido' && n++ < 6) {
      d.sim.projectiles.fire(e, { x: 0, y: 2, z: 6 }, { x: 0, y: 1, z: 0 }, 17, 0.36, 11, 5);
      d.sim.projectiles.reflect(d.sim.projectiles.items.at(-1)!);
      d.run(30);
    }
    expect(n).toBeGreaterThan(2);
    expect(n).toBeLessThanOrEqual(4);
    expect(d.count('guardBreak')).toBe(1);
  });
  it('un charco frena, no hiere, y se cuaja solo', async () => {
    const speed = async (pool: boolean) => {
      const d = await Driver.create();
      if (pool) d.sim.wax.pour({ x: 0, y: 0, z: 0 }, 40);
      d.run(20);
      d.move = { x: 0, z: 1 };
      d.run(40);
      return { v: d.sim.player.speed, d };
    };
    const [clean, wax] = [await speed(false), await speed(true)];
    expect(wax.v / clean.v).toBeCloseTo(STICKY, 1);
    expect(wax.d.count('playerHit')).toBe(0);
    wax.d.run(ticks(9100));
    expect(wax.d.sim.wax.pools).toHaveLength(0);
  });
  it('al cambiar de fase llama a sus Pábilos, el suelo aguanta, y de rodillas se apagan todos', async () => {
    const b = await cerero('tanedora', 5, SEALS);
    const { d, run } = b;
    d.sim.debug.invincible = true;
    b.goTo('dentro', { x: 0, y: 2, z: -83 }, 2);
    d.until(() => run.boss.stage === 'duelo', 400);
    expect(run.movers.find((m) => m.def.id === 'cirio')!.goal, 'cerrado').toBe(1);
    const e = run.boss.enemy!;
    const hit = { shape: { kind: 'sphere', radius: 0, offset: [0, 0, 0] }, damage: 99999, guardDamage: 9999, hitstop: 0, power: 'pesado', push: 0, lift: 0 } as const;
    const smash = (): void => {
      d.sim.hitEnemy(e, hit, 0, { source: 'eco' });
      d.sim.hitEnemy(e, hit, 0, { source: 'eco' });
    };
    for (const brood of [3, 4]) {
      smash();
      d.run(2);
      expect(run.boss.stage).toBe('rito');
      d.sim.enemies.filter((x) => x.foe && x !== e).forEach((x) => x.die(0));
      d.until(() => run.boss.stage === 'duelo', 600);
      expect(d.sim.enemies.filter((x) => x.def.id === 'pabilo' && x.alive)).toHaveLength(brood);
      expect(e.pos.y).toBeCloseTo(2, 0);
    }
    expect(d.count('crumble')).toBe(0);
    smash();
    d.run(3);
    expect(run.boss.stage).toBe('rendido');
    expect(d.sim.hostiles).toBe(1);
    b.fight(30);
    d.until(() => run.progress.done, 900);
    expect(d.count('regionDone')).toBe(1);
    // Abierto: se puede salir.
    d.run(60);
    b.goTo('fuera', { x: 0, y: 2, z: -70 });
  });
  it('morir no le devuelve vida, y se vuelve dentro del Cirio en menos de 3 s', async () => {
    const b = await cerero('yugen', 5, { ...SEALS, boss: 2 });
    const { d, run } = b;
    b.goTo('dentro', { x: 0, y: 2, z: -83 }, 2);
    d.until(() => run.boss.stage === 'duelo', 500);
    expect(run.boss.phase).toBe(2);
    const e = run.boss.enemy!;
    d.sim.player.hp = 1;
    const { hp } = e;
    d.until(() => !d.sim.player.alive, 3000);
    expect(d.until(() => d.sim.player.alive, 200)).toBeLessThan(180);
    expect(e.hp).toBeLessThanOrEqual(hp);
    expect(distXZ(d.sim.player.pos, run.boss.zone)).toBeLessThan(14);
  });
});

describe('La Madre de Cera: equilibrio', () => {
  it.each(WHO)('con %s premia responder y castiga machacar', async (who) => {
    const [good, new_, mash] = await Promise.all([average(who, 'sabe'), average(who, 'novato'), average(who, 'machaca')]);
    expect(good.deaths).toBeLessThan(0.5);
    expect(good.seconds).toBeGreaterThan(38);
    expect(good.seconds).toBeLessThan(130);
    expect(new_.deaths, 'quien falla la mitad lo saca').toBeLessThan(2);
    expect(mash.seconds).toBeGreaterThan(good.seconds * 1.5);
    expect(mash.hits).toBeGreaterThan(good.hits * 3);
  }, 120000);
});

