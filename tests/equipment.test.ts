import { ownerOf } from '../src/sim/characters';
import { describe, expect, it } from 'vitest';
import { NO_INPUT, type ActionName } from '../src/input/actions';
import { Demo } from '../src/render/showroom/demo';
import { BELL_FLOOR } from '../src/render/showroom/bellRoom';
import { WEAPONS } from '../src/sim/combat/arsenal';
import { weaponProfile } from '../src/sim/combat/profile';
import type { WeaponId } from '../src/sim/combat/types';
import { Simulation } from '../src/sim/sim';
import { CAST, type Character } from '../src/characters';
import { moveList, movesOf, ultimateOf } from '../src/ui/moves';

const IDS = Object.keys(WEAPONS) as WeaponId[];

describe('Ficha del arma', () => {
  it('las cifras salen de los ataques: si cambia un dato, cambian', () => {
    const w = WEAPONS.badajo;
    const base = weaponProfile(w);
    const l1 = w.attacks['l1']!;
    const strong = { ...w, attacks: { ...w.attacks, l1: { ...l1, hits: l1.hits.map((h) => ({ ...h, damage: h.damage * 3 })) } } };
    expect(weaponProfile(strong).damage).toBeGreaterThan(base.damage);
    const slow = { ...w, attacks: { ...w.attacks, l1: { ...l1, cancel: { ...l1.cancel, attack: l1.cancel.attack * 2 } } } };
    expect(weaponProfile(slow).speed).toBeLessThan(base.speed);
  });
  it('dicen lo que se nota jugando: el Badajo pega más y las Cuerdas llegan más lejos', () => {
    const [b, c] = [weaponProfile(WEAPONS.badajo), weaponProfile(WEAPONS.cuerdas)];
    expect(b.damage).toBeGreaterThan(c.damage);
    expect(c.reach).toBeGreaterThan(b.reach);
    expect(c.area).toBeGreaterThan(b.area);
  });
});

describe('Demostraciones', () => {
  it('entre todas enseñan todos los ataques de cada arma', async () => {
    for (const id of IDS) {
      const sim = await Simulation.create(BELL_FLOOR, 7, ownerOf(id).id);
      const p = sim.player;
      p.weapon = id;
      for (let i = 0; i < 30; i++) sim.step(NO_INPUT);
      const seen = new Set<string>();
      for (const m of movesOf(id)) {
        if (!m.combo) continue;
        const demo = new Demo(p, m.combo, m.from ?? id, () => {});
        let n = 0;
        while (!demo.done && n++ < 600) {
          sim.step(demo.next());
          if (p.attack?.weapon === id) seen.add(p.attack.id);
          // Al relevar acaba con la otra: la siguiente empieza donde toca.
          if (demo.done) p.weapon = id;
        }
        expect(demo.done, `${m.name} termina y vuelve`).toBe(true);
        expect(Math.hypot(p.pos.x, p.pos.z), m.name).toBeLessThan(0.5);
      }
      // El golpe de cerca y lo que sigue a un agarrón necesitan a alguien pegado: se explican, no se enseñan.
      const grabs = Object.values(WEAPONS[id].attacks).flatMap((a) => a.hits.flatMap((h) => (h.grab ? [h.grab.into, h.grab.heavy] : [])));
      // La última bala en el aire es el mismo tiro con el tambor a punto de vaciarse: enseñarla pediría seis saltos.
      const shown = Object.keys(WEAPONS[id].attacks).filter((a) => a !== WEAPONS[id].close?.id && !grabs.includes(a) && a !== 'ra6');
      expect([...seen].sort(), id).toEqual(shown.sort());
    }
  });
  it('las definitivas se pueden ver, y ninguna sigue sonando al acabar', async () => {
    const find = (c: Character) => moveList(c).flatMap((g) => g.moves).find((m) => m.name === ultimateOf(c).name)!;
    for (const c of Object.values(CAST)) expect(ultimateOf(c).note).toBe(find(c).note);
    for (const id of ['tanedora'] as const) {
      const sim = await Simulation.create(BELL_FLOOR, 7, id);
      const demo = new Demo(sim.player, ultimateOf(CAST[id]).combo!, sim.player.weapon, () => {});
      const said: boolean[] = [];
      let hits = 0;
      for (let i = 0; i < 700 && !demo.done; i++) {
        sim.step(demo.next());
        for (const e of sim.events) if (e.type === 'repique') said.push(e.on);
        if (sim.repique.active && sim.player.attack) hits++;
      }
      expect([demo.done, sim.repique.active, said, hits > 60], id).toEqual([true, false, [true, false], true]);
    }
    const yugen = await Simulation.create(BELL_FLOOR, 7, 'yugen');
    const rain = new Demo(yugen.player, find(CAST.yugen).combo!, 'meridiana', () => {});
    let notes = 0;
    for (let i = 0; i < 700 && !rain.done; i++) {
      yugen.step(rain.next());
      notes += yugen.events.filter((e) => e.type === 'meteorHit').length;
    }
    expect([rain.done, yugen.rain.out, notes > 6]).toEqual([true, false, true]);
    const pano = await Simulation.create(BELL_FLOOR, 7, 'pano');
    const oso = new Demo(pano.player, find(CAST.pano).combo!, 'pala', () => {});
    let hits = 0;
    for (let i = 0; i < 500 && !oso.done; i++) {
      pano.step(oso.next());
      if (pano.bear.on && pano.player.attack) hits++;
    }
    expect([oso.done, pano.bear.on, hits > 10]).toEqual([true, false, true]);
    expect(find(CAST.mario).note).toMatch(/envenena/);
    const sim = await Simulation.create(BELL_FLOOR, 7, 'mario');
    const demo = new Demo(sim.player, find(CAST.mario).combo!, 'barra', () => {});
    let out = 0;
    for (let i = 0; i < 600 && !demo.done; i++) {
      sim.step(demo.next());
      out += sim.events.filter((e) => e.type === 'burp').length;
    }
    expect(demo.done).toBe(true);
    expect(out).toBe(1);
  });

  it('los botones que se muestran son acciones de verdad', () => {
    const real: ActionName[] = ['light', 'heavy', 'launcher', 'dodge', 'parry', 'swap'];
    for (const id of IDS) for (const m of movesOf(id)) for (const c of m.combo?.seq ?? []) expect(real).toContain(c);
  });
});

