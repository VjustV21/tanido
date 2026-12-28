import { describe, expect, it } from 'vitest';
import { distXZ } from '../src/core/math';
import { ticks } from '../src/core/time';
import type { ActionName } from '../src/input/actions';
import { attackById } from '../src/sim/combat/arsenal';
import { ECO, TAMBOR, VAINA, echoCut } from '../src/sim/combat/tambor';
import type { CharacterId } from '../src/sim/characters';
import type { EnemyId } from '../src/sim/enemies/defs';
import { Driver, FLAT } from './helpers';

async function ring(weapon: 'penultima' | 'ultima', dist = 2, kind: EnemyId = 'pabilo') {
  const d = await Driver.create(FLAT, 7, 'ina');
  d.sim.debug.freezeAi = true;
  const e = d.enemy(kind, 0, dist);
  d.run(50);
  e.hp = 9999;
  const p = d.sim.player;
  p.weapon = weapon;
  /** Pulsa y espera `n` ticks. */
  const press = (b: ActionName, n: number): void => (d.tick(b), d.run(n));
  const hits = (id: string) => d.log.filter((x) => x.type === 'hit' && x.attack === id) as Extract<(typeof d.log)[number], { type: 'hit' }>[];
  return { d, e, p, press, hits };
}

describe('Penúltima', () => {
  it('tres cortes y a la vaina; con una pausa tras el segundo, cinco', async () => {
    const quick = await ring('penultima');
    for (let i = 0; i < 3; i++) quick.press('light', 14);
    expect(quick.p.attack?.id).toBe('k3');
    quick.d.until(() => !quick.p.blade, 60);
    expect(quick.d.count('sheathe')).toBe(1);
    const slow = await ring('penultima');
    slow.press('light', 14);
    slow.press('light', 14);
    slow.d.run(12);
    slow.press('light', 60);
    expect(slow.hits('kraf')).toHaveLength(5);
    expect(slow.hits('k3')).toHaveLength(0);
  });
  it('sola, envaina al rato; con el revólver, en el acto', async () => {
    const { d, p, press } = await ring('penultima', 8);
    press('light', 5);
    d.until(() => p.state !== 'ataque', 60);
    expect(p.blade).toBe(true);
    expect(d.until(() => !p.blade, 60)).toBeLessThanOrEqual(ticks(VAINA.idle));
    press('light', 5);
    d.tick('swap');
    expect([p.blade, p.weapon]).toEqual([false, 'ultima']);
  });
  it('la línea recta alcanza a quien está lejos de frente y no a los lados', async () => {
    const { d, press, hits } = await ring('penultima', 5);
    const side = d.enemy('pabilo', 2.4, 4.7);
    side.hp = 9999;
    press('heavy', 30);
    expect(hits('kh1').map((h) => h.targetId)).not.toContain(side.id);
    expect(hits('kh1')).toHaveLength(1);
  });
  it('cargado, corta sobre el objetivo a distancia; soltar al brillar la vaina paga', async () => {
    const cut = async (held: number): Promise<number> => {
      const { d, hits } = await ring('penultima', 11);
      d.hold('heavy');
      d.tick('heavy');
      d.until(() => d.sim.player.attack?.id === 'kcarga', 40);
      d.run(held);
      d.release('heavy');
      d.run(40);
      expect(d.count('just')).toBe(held > 30 && held < 40 ? 1 : 0);
      return hits('kcarga')[0]!.damage;
    };
    const [soon, full, just] = [await cut(8), await cut(60), await cut(34)];
    expect(full).toBeGreaterThan(soon * 1.7);
    expect(just).toBeGreaterThan(full * 1.4);
  });
  it('levanta, tres tajos en el aire y caída en vertical', async () => {
    const { d, e, p, press, hits } = await ring('penultima');
    d.hold('launcher');
    press('launcher', 22);
    d.release('launcher');
    expect(e.pos.y).toBeGreaterThan(1);
    for (let i = 0; i < 3; i++) press('light', 15);
    for (const id of ['ka1', 'ka2', 'ka3']) expect(hits(id), id).toHaveLength(1);
    d.until(() => (d.tick('heavy'), p.attack?.id === 'kplunge'), 60);
    d.until(() => p.attack?.id === 'kplunge_land', 90);
    expect(p.grounded).toBe(true);
  });
});

describe('Última', () => {
  it('el tiro sale en el mismo tick en que se pulsa', async () => {
    const { d } = await ring('ultima', 8);
    d.tick('light');
    expect(d.sim.events.map((e) => e.type)).toContain('gunshot');
    expect(d.sim.notes.items.length).toBe(1);
  });
  it('seis balas, la sexta el doble, y se recarga sola en 0,7 s; la esquiva manda', async () => {
    const { d, p } = await ring('ultima', 6);
    d.until(() => (d.tick('light'), p.ammo === 0), 200);
    const shots = d.log.filter((e) => e.type === 'gunshot');
    expect(shots.map((s) => s.type === 'gunshot' && s.last)).toEqual([false, false, false, false, false, true]);
    d.run(8);
    const hurt = d.log.flatMap((e) => (e.type === 'hit' ? [e.damage] : []));
    expect(hurt).toHaveLength(6);
    expect(hurt[5]! / hurt[0]!).toBeGreaterThan(1.8);
    d.tick('light');
    expect(d.count('gunshot')).toBe(6);
    d.run(20);
    d.tick('dodge');
    expect(p.state).toBe('esquiva');
    const from = p.reloading;
    d.run(10);
    expect(p.reloading).toBe(from);
    d.until(() => p.ammo === TAMBOR.size, 60);
    expect(d.log.filter((e) => e.type === 'reload').map((e) => e.type === 'reload' && e.on)).toEqual([true, false]);
  });
  it('mantiene en el aire a quien ya vuela', async () => {
    const air = async (shoot: boolean): Promise<number> => {
      const { d, e, press } = await ring('ultima');
      press('launcher', 24);
      let n = 0;
      while (e.pos.y > 0.3 && n < 200) (n++ % 10 === 0 && shoot ? d.tick('light') : d.tick());
      return n;
    };
    expect(await air(true)).toBeGreaterThan((await air(false)) * 1.5);
  });
  it('el pesado atraviesa; mantenido vacía el tambor en abanico', async () => {
    const { d, p, press, hits } = await ring('ultima', 4);
    for (const z of [6, 8]) d.enemy('pabilo', 0, z).hp = 9999;
    press('heavy', 40);
    expect(new Set(hits('rh1').map((h) => h.targetId)).size).toBe(3);
    d.run(120);
    d.hold('heavy');
    d.tick('heavy');
    d.run(50);
    expect(p.ammo).toBe(0);
    expect(hits('rfan').length).toBe(5);
  });
});

describe('ecos y movilidad', () => {
  it('cada bala deja un eco, hasta seis, y todos estallan al cerrar la vaina', async () => {
    const { d, e, p, press } = await ring('ultima', 4);
    d.until(() => (d.tick('light'), p.ammo === 0), 200);
    d.run(10);
    expect(e.seals).toBe(ECO.max);
    d.tick('swap');
    expect(e.seals, 'cambiar de arma no basta').toBe(ECO.max);
    const before = e.hp;
    press('light', 12);
    expect(e.seals, 'cortar tampoco').toBe(ECO.max);
    d.until(() => !p.blade, 90);
    expect(e.seals).toBe(0);
    expect(d.log.find((x) => x.type === 'echoBurst')).toMatchObject({ count: 6 });
    expect(before - e.hp).toBeGreaterThan(echoCut(6).damage);
    expect(echoCut(6).damage).toBeGreaterThan(echoCut(3).damage * 2);
  });
  it('la esquiva dura y recorre lo mismo que la de la Tañedora, pero aparece casi al otro lado', async () => {
    const go = async (who: CharacterId) => {
      const d = await Driver.create(FLAT, 7, who);
      const p = d.sim.player;
      d.move.x = 1;
      const x = p.pos.x;
      d.tick('dodge');
      d.run(4);
      const early = p.pos.x - x;
      let n = 5;
      while (p.state === 'esquiva') (d.tick(), n++);
      const jump = await Driver.create(FLAT, 7, who);
      jump.move.x = 1;
      jump.tick('dodge');
      jump.run(5);
      jump.hold('jump');
      jump.tick('jump');
      jump.until(() => jump.sim.player.grounded, 200);
      return { early, far: p.pos.x - x, n, jump: jump.sim.player.pos.x };
    };
    const [ina, t] = [await go('ina'), await go('tanedora')];
    expect(ina.n).toBe(t.n);
    expect(Math.abs(ina.far - t.far)).toBeLessThan(0.4);
    expect(ina.early).toBeGreaterThan(3);
    expect(ina.early).toBeGreaterThan(t.early * 1.6);
    expect(Math.abs(ina.jump - t.jump), `${ina.jump} ${t.jump}`).toBeLessThan(1);
  });
  it('aparece en las argollas y sale despedida tan alto y tan lejos como con el gancho', async () => {
    const swing = async (who: CharacterId, x: number, y: number, z: number) => {
      const d = await Driver.create({ ...FLAT, anchors: [{ x, y, z }] }, 7, who);
      d.camYaw = Math.atan2(x, z);
      d.tick('hook');
      let [top, n] = [0, 0];
      d.until(() => (n++, (top = Math.max(top, d.sim.player.pos.y)), n > 20 && d.sim.player.grounded), 400);
      return { top, far: distXZ(d.sim.player.pos, { x: 0, y: 0, z: 0 }) };
    };
    for (const at of [[0, 8, 8], [3, 5, 12], [-2, 11, 6]] as [number, number, number][]) {
      const [a, b] = [await swing('ina', ...at), await swing('tanedora', ...at)];
      expect(Math.abs(a.top - b.top), `alto en ${at}`).toBeLessThan(0.5);
      expect(Math.abs(a.far - b.far), `lejos en ${at}`).toBeLessThan(0.9);
    }
  });
  it('al dispararse contra un enemigo aparece a su lado', async () => {
    const { d, e, p } = await ring('penultima', 12);
    d.tick('hook');
    expect(d.until(() => p.state !== 'gancho', 60)).toBeLessThan(18);
    expect(distXZ(e.pos, p.pos)).toBeLessThan(2.6);
    expect(d.count('blink')).toBe(1);
  });
  it('encaja mal los golpes: más daño que nadie y nada los aguanta', async () => {
    const hurt = async (who: CharacterId): Promise<number> => {
      const d = await Driver.create(FLAT, 7, who);
      const e = d.enemy('pabilo', 0, 2);
      d.sim.player.receive(e, 10, 3, true);
      return 100 - d.sim.player.hp;
    };
    expect(await hurt('ina')).toBeCloseTo((await hurt('tanedora')) * 1.3);
    for (const id of ['k1', 'k3', 'kh1', 'kcarga', 'r1', 'rh1', 'rfan']) expect([attackById(id).armor, attackById(id).poise]).toEqual([undefined, undefined]);
  });
});
