import { describe, expect, it } from 'vitest';
import { distXZ } from '../src/core/math';
import { ticks } from '../src/core/time';
import { TEST_ROOM } from '../src/sim/level/testRoom';
import { Driver } from './helpers';

/** Integración: la simulación real, sin navegador, jugada con pulsaciones. */
describe('Tañedora', () => {
  it('la cadena ligera sale con pulsaciones repetidas y conecta entera', async () => {
    const d = await Driver.create();
    const e = d.enemy('muneco', 0, 2);
    const seen: string[] = [];
    for (let i = 0; i < 100 && seen.length < 4; i++) {
      d.tick(...(i % 5 === 0 ? (['light'] as const) : []));
      for (const ev of d.sim.events) if (ev.type === 'swing') seen.push(ev.attack);
    }
    d.run(30);
    expect(seen).toEqual(['l1', 'l2', 'l3', 'l4']);
    expect(d.count('hit')).toBe(4);
    expect(e.hp).toBe(400 - 14 - 14 - 18 - 36);
  });

  it('el hitstop congela a ambas partes 3 ticks en ligero y 7 en pesado', async () => {
    for (const [btn, n] of [['light', 3], ['heavy', 7]] as const) {
      const d = await Driver.create();
      d.enemy('muneco', 0, 1.9);
      d.tick(btn);
      d.until(() => d.count('hit') > 0);
      const t = d.sim.player.fsm.t;
      expect(d.sim.player.freeze).toBe(n);
      d.run(n - 1);
      expect(d.sim.player.fsm.t).toBe(t);
      d.run(1);
      expect(d.sim.player.fsm.t).toBe(t + 1);
    }
  });

  it('la esquiva corta un ataque en pleno arranque y dura 17 ticks', async () => {
    const d = await Driver.create();
    d.tick('heavy');
    d.run(4);
    d.tick('dodge');
    expect(d.sim.player.state).toBe('esquiva');
    d.run(16);
    expect(d.sim.player.state).toBe('esquiva');
    d.run(1);
    expect(d.sim.player.state).not.toBe('esquiva');
    expect(d.count('hit')).toBe(0);
  });

  it('un pulso durante el hitstop no se pierde', async () => {
    const d = await Driver.create();
    d.enemy('muneco', 0, 1.9);
    d.tick('light');
    d.until(() => d.count('hit') > 0);
    d.tick('light');
    d.until(() => d.sim.player.attack?.id === 'l2', 12);
  });

  it('el lanzador mantenido lleva a los dos al aire y permite un combo aéreo completo', async () => {
    const d = await Driver.create();
    const e = d.enemy('muneco', 0, 2);
    d.hold('launcher');
    d.tick('launcher');
    d.until(() => e.airborne);
    d.run(12);
    d.release('launcher');
    expect(d.sim.player.pos.y).toBeGreaterThan(0.5);
    const seen = new Set<string>();
    for (let i = 0; i < 130; i++) {
      d.tick(...(i % 5 === 0 && !seen.has('a4') ? (['light'] as const) : []));
      for (const ev of d.sim.events) if (ev.type === 'swing') seen.add(ev.attack);
    }
    expect([...seen]).toEqual(['a1', 'a2', 'a3', 'a4']);
    // Lanzador + a1 + a2 + a3×2 + a4
    expect(d.count('hit')).toBe(6);
    expect(d.log.some((x) => x.type === 'hit' && x.reaction === 'estrellado')).toBe(true);
  });

  it('la caída a plomo golpea al aterrizar', async () => {
    const d = await Driver.create();
    d.enemy('muneco', 1.5, 1.5);
    d.hold('jump');
    d.tick('jump');
    d.run(14);
    d.tick('heavy');
    d.until(() => d.sim.player.attack?.id === 'plunge_land');
    d.run(8);
    expect(d.log.some((e) => e.type === 'shock' && e.radius === 4.4)).toBe(true);
    expect(d.count('hit')).toBeGreaterThan(0);
  });

  it('cargar el pesado multiplica el daño y no desliza', async () => {
    const d = await Driver.create();
    const e = d.enemy('muneco', 0, 2);
    d.hold('heavy');
    d.tick('heavy');
    d.run(30);
    expect(distXZ(d.sim.player.pos, { x: 0, y: 0, z: 0 })).toBeLessThan(0.2);
    d.until(() => d.count('hit') > 0);
    expect(400 - e.hp).toBe(Math.round(34 * 2.2));
  });

  it('salta, doble salta y no hay tercer salto', async () => {
    const d = await Driver.create();
    d.hold('jump');
    d.tick('jump');
    d.run(18);
    d.tick('jump');
    d.run(10);
    const vy = d.sim.player.vel.y;
    d.tick('jump');
    expect(d.sim.player.vel.y).toBeLessThan(vy);
    expect(d.count('jump')).toBe(2);
  });

  it('corre por la pared y salta de ella', async () => {
    const d = await Driver.create();
    d.sim.player.respawnAt(-8, 0.05, -12, 0);
    d.move = { x: -0.45, z: 0.89 };
    d.run(8);
    d.hold('jump');
    d.tick('jump');
    d.until(() => d.sim.player.state === 'pared', 60);
    const y = d.sim.player.pos.y;
    d.run(12);
    expect(d.sim.player.state).toBe('pared');
    expect(d.sim.player.pos.y).toBeGreaterThan(y);
    d.tick('jump');
    expect(d.sim.player.vel.x).toBeGreaterThan(5);
  });
});

describe('Defensa contra ataques reales', () => {
  const struck = async (act: 'parry' | 'dodge' | null, lead: number) => {
    const d = await Driver.create();
    const e = d.enemy('metronomo', 0, 2.4);
    d.until(() => e.state === 'ataque');
    const hitAt = ticks(e.attack!.strikes[0]!.from) + 1;
    d.until(() => e.fsm.t >= hitAt - 1 - lead);
    if (act) d.tick(act);
    d.run(lead + 1);
    return { d, e };
  };

  it('sin defenderse, duele', async () => {
    const { d } = await struck(null, 0);
    expect(d.count('playerHit')).toBe(1);
    expect(d.sim.player.hp).toBe(94);
  });
  it('parar a tiempo aturde al atacante y abre la Contracampana', async () => {
    const { d, e } = await struck('parry', 6);
    expect(d.count('parry')).toBe(1);
    expect(e.state).toBe('aturdido');
    expect(d.sim.player.hp).toBe(100);
    d.run(8);
    d.tick('light');
    expect(d.sim.player.attack?.id).toBe('contra');
    d.run(20);
    expect(d.log.some((x) => x.type === 'hit' && x.power === 'devastador')).toBe(true);
  });
  it('parar demasiado pronto falla', async () => {
    const { d } = await struck('parry', 10);
    expect(d.count('parry')).toBe(0);
    expect(d.count('playerHit')).toBe(1);
  });
  it('la esquiva perfecta ralentiza a los enemigos 1 s', async () => {
    const { d } = await struck('dodge', 3);
    expect(d.count('perfect')).toBe(1);
    expect(d.sim.enemySlow).toBeGreaterThan(50);
    d.run(60);
    expect(d.sim.enemySlow).toBe(0);
  });
});

describe('Enemigos', () => {
  it('con 20 Pábilos nunca atacan más de tres, y todos acaban participando', async () => {
    const d = await Driver.create();
    d.sim.debug.invincible = true;
    d.sim.callEnemies(20);
    const joined = new Set<number>();
    let peak = 0;
    for (let i = 0; i < 60 * 40; i++) {
      d.tick();
      const n = d.sim.enemies.filter((e) => e.state === 'ataque');
      peak = Math.max(peak, n.length);
      for (const e of n) joined.add(e.id);
    }
    expect(peak).toBeLessThanOrEqual(3);
    expect(peak).toBeGreaterThanOrEqual(2);
    expect(joined.size).toBeGreaterThan(10);
  });

  it('el blindado no despega hasta romper su guardia', async () => {
    const d = await Driver.create();
    const e = d.enemy('muneco_blindado', 0, 2);
    d.tick('launcher');
    d.run(40);
    expect(e.airborne).toBe(false);
    for (let i = 0; i < 6 && !e.broken; i++) {
      d.tick('heavy');
      d.run(45);
    }
    expect(d.count('guardBreak')).toBe(1);
    d.tick('launcher');
    d.until(() => e.airborne, 40);
  });

  it('morir reaparece en menos de 3 s sin perder nada ni revivir a nadie', async () => {
    const d = await Driver.create();
    d.sim.callEnemies(3);
    d.run(5);
    d.sim.player.hp = 1;
    d.until(() => !d.sim.player.alive, 1200);
    const alive = d.sim.enemies.length;
    const n = d.until(() => d.sim.player.alive);
    expect(n).toBeLessThan(180);
    expect(d.sim.player.hp).toBe(100);
    expect(d.sim.enemies.length).toBe(alive);
  });

  it('misma semilla y mismas entradas dan el mismo resultado', async () => {
    const play = async () => {
      const d = await Driver.create(TEST_ROOM);
      d.sim.callEnemies(8);
      for (let i = 0; i < 900; i++) d.tick(...(i % 7 === 0 ? (['light'] as const) : i % 31 === 0 ? (['heavy'] as const) : []));
      return JSON.stringify([d.sim.player.pos, d.sim.player.hp, d.sim.enemies.map((e) => [e.pos, e.hp, e.state])]);
    };
    expect(await play()).toBe(await play());
  });
});
