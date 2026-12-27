import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadGame, saveGame } from '../src/core/save';
import { NO_INPUT, type ActionName } from '../src/input/actions';
import { Demo } from '../src/render/showroom/demo';
import { BELL_FLOOR } from '../src/render/showroom/bellRoom';
import { WEAPONS } from '../src/sim/combat/arsenal';
import { weaponProfile } from '../src/sim/combat/profile';
import type { WeaponId } from '../src/sim/combat/types';
import { Simulation } from '../src/sim/sim';
import { movesOf } from '../src/ui/moves';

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
      const sim = await Simulation.create(BELL_FLOOR);
      const p = sim.player;
      p.weapon = id;
      for (let i = 0; i < 30; i++) sim.step(NO_INPUT);
      const seen = new Set<string>();
      for (const m of movesOf(id)) {
        expect(m.combo, m.name).toBeDefined();
        const demo = new Demo(p, m.combo!, () => {});
        let n = 0;
        while (!demo.done && n++ < 600) {
          sim.step(demo.next());
          if (p.attack) seen.add(p.attack.id);
        }
        expect(demo.done, `${m.name} termina y vuelve`).toBe(true);
        expect(Math.hypot(p.pos.x, p.pos.z), m.name).toBeLessThan(0.5);
      }
      expect([...seen].sort(), id).toEqual(Object.keys(WEAPONS[id].attacks).sort());
    }
  });
  it('los botones que se muestran son acciones de verdad', () => {
    const real: ActionName[] = ['light', 'heavy', 'launcher', 'dodge', 'parry'];
    for (const id of IDS) for (const m of movesOf(id)) for (const c of m.combo!.seq) expect(real).toContain(c);
  });
});

describe('Partida guardada', () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) });
  });
  afterEach(() => vi.unstubAllGlobals());
  it('guarda y recupera el arma', () => {
    expect(loadGame()).toBeNull();
    saveGame({ weapon: 'cuerdas' });
    expect(loadGame()).toEqual({ weapon: 'cuerdas' });
  });
  it('aguanta datos rotos o de otra versión', () => {
    store['tanido.partida.v1'] = '{roto';
    expect(loadGame()).toBeNull();
    store['tanido.partida.v1'] = '{"weapon":"arpa"}';
    expect(loadGame()).toEqual({ weapon: 'badajo' });
  });
});
