import { describe, expect, it } from 'vitest';
import { distXZ } from '../src/core/math';
import { ticks } from '../src/core/time';
import type { CharacterId } from '../src/sim/characters';
import { ENEMIES } from '../src/sim/enemies/defs';
import { LAST_PHASE } from '../src/sim/boss';
import { react } from './feel';
import { Driver } from './helpers';
import { DUEL, Pilot, duel, type Skill } from './pilot';

const BOSS = ENEMIES.campanero;
const WHO: CharacterId[] = ['tanedora', 'yugen'];

/** Media de varias semillas. */
async function average(who: CharacterId, skill: Skill, seeds = 4) {
  const all = await Promise.all(Array.from({ length: seeds }, (_, i) => duel(who, skill, (i + 1) * 101)));
  const mean = (k: keyof (typeof all)[number]): number => all.reduce((a, r) => a + r[k], 0) / all.length;
  const out = { seconds: mean('seconds'), hits: mean('hits'), deaths: mean('deaths'), parries: mean('parries'), breaks: mean('breaks') };
  if (process.env['VER']) console.log(who.padEnd(9), skill.padEnd(8), Object.entries(out).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(' · '));
  return out;
}

describe('El Campanero Hueco: lectura', () => {
  it('responder al destello vale contra cada ataque, con reacciones de 250 a 340 ms y con los dos personajes', async () => {
    for (const who of WHO) for (const [i, a] of BOSS.attacks.entries()) {
      // Las ondas se prueban aparte: lo primero que llega es el golpe del suelo.
      const at = a.ring ? 2 : undefined;
      for (const b of a.parryable ? (['parry', 'dodge'] as const) : (['dodge'] as const)) for (const ms of [250, 295, 340]) {
        expect(await react(i, b, ms, at, 'campanero', who), `${who}: ${b} contra ${a.name} a ${ms} ms`).toBe(true);
      }
    }
  });
  it('la onda se libra saltando o esquivando al verla, y alcanza a quien se queda quieto', async () => {
    for (const [press, hurt] of [['jump', 0], ['dodge', 0], [null, 1]] as const) {
      const d = await Driver.create();
      const e = d.enemy('campanero', 0, 11);
      d.sim.debug.freezeAi = true;
      d.sim.rings.cast(e, 10.5, 15, 14);
      let due = -1;
      for (let n = 0; n < 130; n++) {
        if (d.sim.events.some((x) => x.type === 'glint')) due = n + 16;
        d.tick(...(n === due && press ? [press] : []));
      }
      expect(due, 'avisa').toBeGreaterThan(0);
      expect(d.count('playerHit'), String(press)).toBe(hurt);
    }
  });
  it('ninguna embestida parece un teletransporte', () => {
    for (const a of BOSS.attacks) if (a.lunge) expect((a.lunge.dist / (ticks(a.lunge.to) - ticks(a.lunge.from))) * 60, a.id).toBeLessThanOrEqual(36);
  });
});

describe('El Campanero Hueco: reglas', () => {
  it('ni despega ni se deja arrastrar, y machacarlo no lo abre: se aparta', async () => {
    const d = await Driver.create();
    d.sim.debug.invincible = true;
    const e = d.enemy('campanero', 0, 2);
    d.run(60);
    const p = d.sim.player;
    let top = 0;
    for (let n = 0; n < 500; n++) {
      d.move = distXZ(p.pos, e.pos) > 2 ? { x: Math.sin(Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z)), z: Math.cos(Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z)) } : { x: 0, z: 0 };
      d.tick(...(n % 9 === 0 ? ([n % 90 === 0 ? 'launcher' : 'light'] as const) : []));
      top = Math.max(top, e.pos.y);
      expect(['aire', 'arrastrado']).not.toContain(e.state);
    }
    expect(top).toBeLessThan(0.3);
    expect(d.count('hop')).toBeGreaterThan(0);
  });
  it('tres paradas le vencen la guardia; una con su contraataque, también', async () => {
    const d = await Driver.create();
    const e = d.enemy('campanero', 0, 2);
    d.run(50);
    e.parried(0);
    e.parried(0);
    expect(e.guard).toBeGreaterThan(0);
    e.parried(0);
    expect(d.sim.events.some((x) => x.type === 'guardBreak')).toBe(true);
    d.run(ticks(BOSS.opening!) + 8);
    expect(e.guard).toBe(BOSS.guard);

    d.sim.player.openCounter(e);
    d.tick('light');
    d.until(() => d.count('hit') > 0, 60);
    expect(d.log.find((x) => x.type === 'hit')).toMatchObject({ power: 'devastador' });
    expect(e.state).toBe('aturdido');
  });
  it('la vida se para al final de cada fase, el suelo se hunde en la segunda y el remate la cierra', async () => {
    const b = await Pilot.create('tanedora', 5, DUEL);
    const { d, run } = b;
    d.sim.debug.invincible = true;
    b.goTo('cima', { x: -9, y: 34, z: -211 }, 3);
    d.until(() => run.boss.stage === 'duelo', 400);
    const e = run.boss.enemy!;
    expect(run.movers.find((m) => m.def.id === 'cima')!.goal, 'cerrado').toBe(1);
    const hit = { shape: { kind: 'sphere', radius: 0, offset: [0, 0, 0] }, damage: 99999, guardDamage: 9999, hitstop: 0, power: 'pesado', push: 0, lift: 0 } as const;
    for (let phase = 1; phase < LAST_PHASE; phase++) {
      expect(run.boss.phase).toBe(phase);
      d.sim.hitEnemy(e, hit, 0, { source: 'eco' });
      d.sim.hitEnemy(e, hit, 0, { source: 'eco' });
      expect(e.hp).toBe(e.hpFloor);
      d.run(2);
      expect(run.boss.stage).toBe('rito');
      const before = e.hp;
      d.sim.hitEnemy(e, hit, 0, { source: 'eco' });
      expect(e.hp, 'intocable durante el rito').toBe(before);
      d.until(() => run.boss.stage === 'duelo', 600);
      expect(e.guard).toBe(BOSS.guard);
    }
    expect(d.count('crumble')).toBe(1);
    expect(d.sim.player.pos.y).toBeLessThan(22);
    expect(e.pos.y).toBeLessThan(22);
    d.sim.hitEnemy(e, hit, 0, { source: 'eco' });
    d.sim.hitEnemy(e, hit, 0, { source: 'eco' });
    d.run(3);
    expect(run.boss.stage).toBe('rendido');
    d.run(120);
    expect(e.alive, 'espera el golpe de gracia').toBe(true);
    b.fight(30);
    expect(d.count('finale')).toBe(1);
    d.until(() => run.progress.done, 900);
    expect(d.count('regionDone')).toBe(1);
  });
  it('morir no le devuelve vida, y se vuelve dentro de su arena en menos de 3 s', async () => {
    const b = await Pilot.create('yugen', 5, { ...DUEL, boss: 2 });
    const { d, run } = b;
    b.goTo('umbral', { x: -17, y: 34, z: -211 }, 1);
    d.move = { x: 1, z: 0 };
    d.until(() => !d.sim.player.grounded, 60);
    b.drift('foso', { x: -6, y: 20, z: -211 });
    d.until(() => run.boss.stage === 'duelo', 500);
    const e = run.boss.enemy!;
    expect(run.boss.phase, 'retoma la fase').toBe(2);
    e.hp -= 100;
    const { hp } = e;
    d.sim.player.hp = 1;
    const dead = d.until(() => !d.sim.player.alive, 3000);
    expect(dead).toBeGreaterThan(0);
    expect(d.until(() => d.sim.player.alive, 200)).toBeLessThan(180);
    expect(e.hp).toBeLessThanOrEqual(hp);
    expect(distXZ(d.sim.player.pos, run.boss.zone)).toBeLessThan(13);
    expect(d.sim.player.pos.y).toBeLessThan(21);
    expect(run.progress.deaths).toBe(1);
  });
});

describe('El Campanero Hueco: equilibrio', () => {
  it.each(WHO)('con %s premia responder y castiga machacar', async (who) => {
    const [good, new_, mash] = await Promise.all([average(who, 'sabe'), average(who, 'novato'), average(who, 'machaca')]);
    expect(good.deaths).toBe(0);
    expect(good.seconds).toBeGreaterThan(38);
    expect(good.seconds).toBeLessThan(120);
    expect(new_.deaths, 'quien falla la mitad lo saca').toBeLessThan(1.5);
    expect(mash.seconds).toBeGreaterThan(good.seconds * 1.9);
    expect(mash.hits).toBeGreaterThan(good.hits * 4);
  }, 60000);
});

describe('El Campanero en la sala de pruebas', () => {
  it('sin región, las fases las dicta su vida y muere como cualquiera', async () => {
    const d = await Driver.create();
    d.sim.debug.invincible = true;
    const e = d.sim.spawn('campanero', { x: 0, y: 0.05, z: 5 }, Math.PI)!;
    d.run(30);
    expect(e.duel!.phase).toBe(1);
    e.hp = e.def.hp * 0.5;
    d.run(30);
    expect(e.duel!.phase).toBe(2);
    e.hp = e.def.hp * 0.2;
    d.run(30);
    expect(e.duel!.phase).toBe(3);
    e.hp = 1;
    for (let i = 0; i < 1200 && e.alive; i++) {
      d.move = { x: Math.sign(e.pos.x - d.sim.player.pos.x) * 0.5, z: Math.sign(e.pos.z - d.sim.player.pos.z) * 0.5 };
      d.tick(...(i % 15 === 0 ? (['light'] as const) : []));
    }
    expect(e.alive).toBe(false);
  });
});
