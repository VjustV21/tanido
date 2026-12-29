import { describe, expect, it } from 'vitest';
import { distXZ } from '../src/core/math';
import { ticks } from '../src/core/time';
import { ERUCTO, cloudRadius } from '../src/sim/combat/eructo';
import { ENEMIES, type EnemyId } from '../src/sim/enemies/defs';
import type { Enemy } from '../src/sim/enemies/enemy';
import { CAIDA } from '../src/sim/level/caida';
import type { LevelDef } from '../src/sim/level/types';
import { Driver, FLAT } from './helpers';

const OUT = ticks(ERUCTO.out);
const LEN = ticks(ERUCTO.ms);
const SPREAD = ticks(ERUCTO.spread);
const POISON = ticks(ERUCTO.poison.ms);
const EVERY = ticks(ERUCTO.poison.every);
const WALLS: LevelDef = {
  ...FLAT,
  solids: [...FLAT.solids, { kind: 'box', c: [0, 3, 5], h: [3, 3, 0.4], surface: 'muro' }, { kind: 'box', c: [5, 0.3, 0], h: [0.3, 0.3, 3], surface: 'muro' }],
};

/** Mario en medio, los Mudos quietos y el medidor lleno. */
async function ready(level = FLAT, charge = 1, still = true): Promise<Driver> {
  const d = await Driver.create(level, 7, 'mario');
  d.sim.debug.freezeAi = still;
  d.sim.repique.charge = charge;
  return d;
}
/** Aprieta el botón y espera a que la nube llegue al final. */
const burp = (d: Driver): void => {
  d.tick('burst');
  d.run(OUT + SPREAD);
};
const drained = (e: Enemy, d: Driver, extra = 4): number => {
  const from = e.hp;
  d.run(POISON + extra);
  return from - Math.max(0, e.hp);
};

describe('Eructo: activación', () => {
  it('usa la carga y el botón de siempre, y no sale sin carga', async () => {
    const d = await ready(FLAT, 0.3);
    d.tick('burst');
    expect(d.sim.player.state).toBe('suelo');
    d.sim.repique.charge = 1;
    d.tick('burst');
    expect(d.sim.player.state).toBe('eructo');
    expect(d.sim.repique.charge).toBe(0);
    expect(d.sim.repique.active).toBe(false);
  });

  it('dura 1,2 s, es invulnerable entero y devuelve el control en el acto', async () => {
    const d = await ready();
    const e = d.enemy('pabilo', 0, 2);
    d.tick('burst');
    const p = d.sim.player;
    for (let i = 1; i < LEN; i++) {
      expect(p.receive(e, 30, 5, false)).toBe('evitado');
      expect(p.state).toBe('eructo');
      // Ni atacar, ni esquivar, ni cambiar de arma lo cortan.
      d.tick(i === LEN - 3 ? 'light' : i % 2 ? 'swap' : 'jump');
    }
    expect(p.hp).toBe(p.maxHp);
    expect(p.weapon).toBe('barra');
    expect(['ataque', 'aire']).toContain(p.state);
    expect(p.invuln).toBe(0);
  });

  it('sale de cualquier estado y, en el aire, baja antes de soltarlo', async () => {
    const d = await ready();
    d.tick('jump');
    d.run(14);
    expect(d.sim.player.pos.y).toBeGreaterThan(1);
    d.tick('burst');
    d.until(() => d.count('burp') > 0, OUT + 2);
    expect(d.sim.player.pos.y).toBeLessThan(0.1);
    d.until(() => d.sim.player.state === 'suelo');
    d.sim.repique.charge = 1;
    d.tick('light');
    d.run(4);
    d.tick('burst');
    expect(d.sim.player.state).toBe('eructo');
  });

  it('con el medidor a medias, el veneno dura menos y quita menos', async () => {
    const d = await ready(FLAT, 0.5);
    const e = d.enemy('sacristan', 4, 0);
    burp(d);
    expect(e.poison!.total).toBe(POISON / 2);
    expect(drained(e, d)).toBeCloseTo((ENEMIES.sacristan.hp * 0.35) / 2, 3);
  });

  it('los gatos presentes salen corriendo y no vuelven', async () => {
    const d = await ready();
    d.enemy('muneco', 0, 4);
    d.tick('swap');
    d.tick('heavy');
    d.run(20);
    const cats = [...d.sim.cats.items];
    expect(cats.length).toBeGreaterThan(2);
    d.tick('burst');
    d.run(OUT);
    const left = d.sim.cats.items.filter((c) => c.scared);
    expect(left.length).toBe(d.sim.cats.items.length);
    const from = left.map((c) => distXZ(c.pos, d.sim.player.pos));
    d.run(24);
    left.forEach((c, i) => expect(distXZ(c.pos, d.sim.player.pos)).toBeGreaterThan(from[i]! + 1));
    d.run(ticks(ERUCTO.flee));
    expect(d.sim.cats.items).toHaveLength(0);
  });
});

describe('Eructo: la nube', () => {
  it('alcanza a quien esté a menos de 10 m y a nadie más, según va creciendo', async () => {
    const d = await ready();
    const inside = [2, 5, 9.6].map((x) => d.enemy('pabilo', x, 0));
    const outside = [d.enemy('pabilo', 10.4, 3), d.enemy('pabilo', 0, -10.6)];
    d.tick('burst');
    const when = new Map<Enemy, number>();
    const at = new Map(inside.map((e) => [e, distXZ(e.pos, d.sim.player.pos)]));
    for (let i = 0; i < OUT + SPREAD + 10; i++) {
      d.tick();
      for (const e of inside) if (e.poison && !when.has(e)) when.set(e, d.log.filter((x) => x.type === 'burp').map((x) => d.sim.tick - x.tick + 1)[0]!);
    }
    for (const e of inside) {
      expect(when.has(e)).toBe(true);
      expect(cloudRadius(when.get(e)!)).toBeGreaterThanOrEqual(at.get(e)! - 0.01);
      expect(cloudRadius(when.get(e)! - 2)).toBeLessThan(at.get(e)!);
    }
    for (const e of outside) expect(e.poison).toBeNull();
    // Quien entra cuando ya solo queda el humo no se contagia.
    outside[0]!.pos.x = 3;
    d.run(20);
    expect(outside[0]!.poison).toBeNull();
  });

  it('no atraviesa muros, pero un bordillo no protege', async () => {
    const d = await ready(WALLS);
    const behind = d.enemy('pabilo', 0, 7);
    const beyondCurb = d.enemy('pabilo', 7, 0);
    const open = d.enemy('pabilo', -6, 0);
    burp(d);
    expect(behind.poison).toBeNull();
    expect(beyondCurb.poison).not.toBeNull();
    expect(open.poison).not.toBeNull();
    const e = d.log.find((x) => x.type === 'burp')!;
    // El dibujo recibe el mismo corte.
    expect(e.type === 'burp' && e.reach[0]).toBeLessThan(4.7);
    expect(e.type === 'burp' && e.reach[24]).toBe(ERUCTO.radius);
  });

  it('coge a los que vuelan, y no a las campanas ni a Mario', async () => {
    const d = await ready();
    const moth = d.enemy('polilla', 5, 0);
    const bell = d.enemy('campanilla', -4, 0);
    d.run(90);
    expect(moth.pos.y).toBeGreaterThan(1.5);
    burp(d);
    expect(moth.poison).not.toBeNull();
    expect(bell.poison).toBeNull();
    const { hp } = d.sim.player;
    d.run(POISON);
    expect(d.sim.player.hp).toBe(hp);
  });

  it('empuja y aturde medio segundo; a un jefe no lo aturde ni le corta el ataque', async () => {
    const d = await ready(FLAT, 1, false);
    const e = d.enemy('celador', 4, 0);
    const boss = d.enemy('campanero', -6, 0);
    d.run(60);
    d.tick('burst');
    d.run(OUT - 1);
    const from = distXZ(e.pos, d.sim.player.pos);
    boss.beginAttack(boss.def.attacks[0]!);
    d.until(() => e.state === 'aturdido', SPREAD);
    const start = d.sim.tick;
    d.until(() => e.state !== 'aturdido');
    expect(d.sim.tick - start).toBe(ticks(ERUCTO.stun));
    expect(distXZ(e.pos, d.sim.player.pos)).toBeGreaterThan(from + 0.5);
    expect(boss.poison).not.toBeNull();
    expect(d.log.some((x) => x.type === 'poisoned' && x.targetId === boss.id)).toBe(true);
    expect(boss.state).toBe('ataque');
  });
});

describe('Eructo: el veneno', () => {
  const cases: [EnemyId, number][] = [['pabilo', 0.6], ['goteron', 0.6], ['polilla', 0.6], ['celador', 0.6], ['sacristan', 0.35], ['campanero', 0.08]];
  it.each(cases)('%s pierde su parte en ocho segundos, un toque cada medio', async (id, share) => {
    const d = await ready();
    const e = d.enemy(id, 4, 0);
    burp(d);
    const start = d.log.find((x) => x.type === 'poisoned')!.tick;
    expect(drained(e, d)).toBeCloseTo(e.def.hp * share, 3);
    const beats = d.log.filter((x) => x.type === 'poisonTick').map((x) => x.tick);
    expect(beats).toHaveLength(16);
    expect(beats[0]! - start).toBe(EVERY);
    expect(beats[15]! - start).toBe(POISON);
    for (let i = 1; i < 16; i++) expect(beats[i]! - beats[i - 1]!).toBe(EVERY);
    expect(e.poison).toBeNull();
  });

  it('cada arañazo suma un 10 %, hasta un 30 %, y se gasta', async () => {
    for (const n of [1, 2, 3]) {
      const d = await ready();
      const e = d.enemy('sacristan', 4, 0);
      for (let i = 0; i < n; i++) e.addSeal(100 + i);
      burp(d);
      expect(e.seals).toBe(0);
      expect(drained(e, d)).toBeCloseTo(e.def.hp * 0.35 * (1 + n * 0.1), 3);
    }
  });

  it('puede matar, y la muerte cuenta como cualquier otra', async () => {
    const d = await ready();
    const e = d.enemy('pabilo', 4, 0);
    e.hp = 12;
    burp(d);
    d.until(() => !e.alive, POISON);
    expect(d.count('death')).toBe(1);
    expect(d.log.some((x) => x.type === 'poisonTick' && x.lethal)).toBe(true);
    expect(d.sim.enemies).not.toContain(e);
  });

  it('no se acumula: otro eructo reinicia los ocho segundos con el mismo daño', async () => {
    const d = await ready();
    const e = d.enemy('sacristan', 3, 0);
    burp(d);
    const first = e.poison!.each;
    d.run(ticks(4000));
    d.sim.repique.charge = 1;
    burp(d);
    expect(e.poison!.each).toBeCloseTo(first, 6);
    expect(e.poison!.left).toBeGreaterThan(POISON - SPREAD - 2);
    const before = d.count('poisonTick');
    expect(drained(e, d)).toBeCloseTo(e.def.hp * 0.35, 3);
    expect(d.count('poisonTick') - before).toBe(16);
  });

  it('frena un 20 % a todos menos a los jefes', async () => {
    const pace = async (id: EnemyId, sick: boolean): Promise<number> => {
      const d = await ready();
      const e = d.enemy(id, 6, 0);
      if (sick) e.infect(1);
      for (let i = 0; i < 40; i++) e.steer(0, 5, 1);
      return Math.hypot(e.vel.x, e.vel.z);
    };
    expect(await pace('pabilo', true)).toBeCloseTo((await pace('pabilo', false)) * 0.8, 5);
    expect(await pace('sacristan', true)).toBeCloseTo(4, 5);
    expect(await pace('campanero', true)).toBeCloseTo(5, 5);
  });

  it('no cambia los avisos: el destello sigue a 360 ms del golpe', async () => {
    const d = await ready(FLAT, 1, false);
    const e = d.enemy('pabilo', 2, 0);
    d.run(50);
    e.infect(1);
    e.fsm.go('acoso');
    e.beginAttack(e.def.attacks[0]!);
    d.until(() => d.count('enemySwing') > 0);
    const glint = d.log.filter((x) => x.type === 'glint').at(-1)!.tick;
    const swing = d.log.filter((x) => x.type === 'enemySwing').at(-1)!.tick;
    expect(Math.abs(swing - glint - ticks(360))).toBeLessThanOrEqual(1);
  });

  it('se para con el juego: solo avanza con los ticks', async () => {
    const d = await ready();
    const e = d.enemy('pabilo', 4, 0);
    burp(d);
    const { left } = e.poison!;
    // En pausa nadie llama a `step`; un hitstop del enemigo, en cambio, no lo detiene.
    await new Promise((r) => setTimeout(r, 40));
    expect(e.poison!.left).toBe(left);
    e.freeze = 10;
    d.run(5);
    expect(e.poison!.left).toBe(left - 5);
  });

  it('desaparece al morir, al caer y al volver al punto de reunión', async () => {
    const kill = async (how: (d: Driver) => void): Promise<void> => {
      const d = await ready();
      const e = d.enemy('sacristan', 4, 0);
      burp(d);
      expect(e.poison).not.toBeNull();
      how(d);
      expect(e.poison).toBeNull();
      const { hp } = e;
      d.run(EVERY * 2);
      expect(e.hp).toBe(hp);
    };
    await kill((d) => d.sim.player.fsm.go('muerta'));
    await kill((d) => d.sim.respawnPlayer(false));
    await kill((d) => {
      d.sim.player.pos.y = -50;
      d.tick();
    });
  });

  it('si algo se lleva a Mario antes de soltarlo, recupera la carga', async () => {
    const d = await ready();
    d.tick('burst');
    d.run(10);
    d.sim.respawnPlayer(false);
    d.run(OUT + 5);
    expect(d.count('burp')).toBe(0);
    expect(d.sim.repique.charge).toBe(1);
  });

  it('en la región se va al retirarse y al dejar atrás el encuentro', async () => {
    const d = await Driver.create(CAIDA, 7, 'mario');
    const run = d.sim.region!;
    const patio = run.def.encounters.find((e) => e.id === 'patio')!;
    const go = (): void => {
      const { zone } = patio;
      d.sim.player.respawnAt(zone.x, zone.y + 0.05, zone.z, 0);
      d.until(() => d.sim.hostiles > 0);
      d.run(30);
      d.sim.enemies.forEach((e) => e.foe && e.infect(1));
    };
    go();
    run.retreat();
    expect(d.sim.enemies.every((e) => !e.poison)).toBe(true);
    // Los que se apagan al alejarse vuelven sanos.
    d.run(ticks(3500) + 30);
    expect(d.sim.hostiles).toBe(0);
    go();
    d.sim.player.respawnAt(patio.zone.x, patio.zone.y + 0.05, patio.zone.z, 0);
    expect(d.sim.enemies.every((e) => !e.poison)).toBe(true);
  });

  it('a un jefe no le salta de fase ni lo toca mientras nada puede tocarlo', async () => {
    const d = await ready();
    const boss = d.enemy('campanero', 5, 0);
    boss.hpFloor = boss.def.hp - 100;
    burp(d);
    d.run(POISON);
    expect(boss.hp).toBe(boss.hpFloor);
    boss.infect(1);
    boss.hpFloor = 0;
    boss.immune = true;
    const { hp } = boss;
    d.run(EVERY * 3);
    expect(boss.hp).toBe(hp);
  });

  it('a los demás personajes no les cambia nada', async () => {
    for (const who of ['tanedora', 'yugen'] as const) {
      const d = await Driver.create(FLAT, 7, who);
      const e = d.enemy('sacristan', 3, 0);
      d.sim.repique.charge = 1;
      d.tick('burst');
      expect([d.sim.repique.active, d.sim.player.state]).toEqual(who === 'yugen' ? [false, 'solo'] : [true, 'suelo']);
      d.run(60);
      expect(e.poison).toBeNull();
      expect(d.count('burpStart')).toBe(0);
    }
  });

  it('con veinte alrededor, los coge a todos y la partida sigue', async () => {
    const d = await ready(FLAT, 1, false);
    d.sim.debug.invincible = true;
    d.sim.summon({ pabilo: 10, celador: 3, goteron: 3, polilla: 3, sacristan: 1 });
    d.run(50);
    const all = d.sim.enemies.filter((e) => e.foe);
    const near = all.filter((e) => distXZ(e.pos, d.sim.player.pos) < 8);
    burp(d);
    expect(all).toHaveLength(20);
    for (const e of near) expect(e.poison !== null || !e.alive).toBe(true);
    expect(d.count('poisoned')).toBeGreaterThanOrEqual(near.length);
    d.run(POISON);
    expect(d.sim.enemies.every((e) => !e.poison)).toBe(true);
  });
});
