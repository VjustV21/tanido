import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSave, writeSave } from '../src/core/save';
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
    expect(loadSave()).toEqual({ chosen: 'tanedora', games: {} });
    writeSave({ chosen: 'tanedora', games: { tanedora: { weapon: 'cuerdas' } } });
    expect(loadSave().games.tanedora).toEqual({ weapon: 'cuerdas' });
  });
  it('una partida de antes de los personajes pasa entera a la Tañedora', () => {
    store['tanido.partida.v1'] = '{"weapon":"cuerdas","apunte":[1,2]}';
    const moved = { chosen: 'tanedora', games: { tanedora: { weapon: 'cuerdas', apunte: [1, 2] } } };
    expect(loadSave()).toEqual(moved);
    expect(store['tanido.partida.v1'], 'la original no se borra').toBeDefined();
    // Queda escrita en el formato nuevo: lo viejo ya no manda.
    store['tanido.partida.v1'] = '{"weapon":"badajo"}';
    expect(loadSave()).toEqual(moved);
  });
  it('aguanta datos rotos o de otra versión', () => {
    store['tanido.partida.v1'] = '{roto';
    expect(loadSave().games).toEqual({});
    store['tanido.partida.v1'] = '{"weapon":"arpa"}';
    expect(loadSave().games.tanedora).toEqual({ weapon: 'badajo' });
    store['tanido.partidas.v2'] = '{"chosen":"nadie","games":{"tanedora":{"weapon":7},"otro":{"weapon":"x"}}}';
    const s = loadSave();
    expect(s.chosen).toBe('tanedora');
    expect(s.games.tanedora).toEqual({ weapon: 'badajo' });
    expect(s.games, 'no pierde partidas que no conoce').toHaveProperty('otro');
  });
});
