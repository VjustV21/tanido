import { describe, expect, it } from 'vitest';
import type { AudioEngine } from '../src/audio/audio';
import { CAST } from '../src/characters';
import { defaults } from '../src/core/settings';
import type { Performer } from '../src/render/performer';
import { Foyer } from '../src/render/showroom/foyer';
import type { CharacterId } from '../src/sim/characters';
import type { Simulation } from '../src/sim/sim';
import { movesOf, ultimateOf } from '../src/ui/moves';

const IDS = Object.keys(CAST) as CharacterId[];
interface Actor { who: { def: { id: CharacterId } }; sim: Simulation; performer: Performer }
/** Un sonido que apunta lo que le piden. */
const recorder = (): { audio: AudioEngine; log: string[] } => {
  const log: string[] = [];
  const audio = new Proxy({}, { get: (_, k) => (...a: unknown[]) => (log.push(`${String(k)} ${JSON.stringify(a[0]) ?? ''}`), 0) }) as AudioEngine;
  return { audio, log };
};
const open = async (chosen: CharacterId) => {
  const { audio, log } = recorder();
  const foyer = await Foyer.create(defaults(), Object.values(CAST), chosen, audio);
  const run = (n: number): void => { for (let i = 0; i < n; i++) foyer.update(1 / 60); };
  log.length = 0;
  return { foyer, log, run, actors: (foyer as unknown as { actors: Actor[] }).actors };
};

describe('Selector: la escena', () => {
  it('por deprisa que se recorra, solo se ve a uno y es el señalado', async () => {
    const { foyer, actors, run } = await open('tanedora');
    foyer.setMode('elegir');
    for (let i = 1; i <= 160; i++) {
      foyer.pick(IDS[(i * 3) % IDS.length]!, 1);
      run(i % 3);
      foyer.update(1 / 60);
      expect(actors.filter((a) => a.performer.group.visible).map((a) => a.who.def.id)).toEqual([foyer.shown]);
    }
    foyer.dispose();
  });

  it('irse en mitad de un movimiento lo corta: ni se oye ni sigue ahí al volver', async () => {
    for (const id of IDS) {
      const { foyer, log, run, actors } = await open(id);
      const { sim } = actors.find((a) => a.who.def.id === id)!;
      foyer.setMode('equipo');
      for (const m of [movesOf(CAST[id].def.weapons[1])[0]!, ultimateOf(CAST[id])]) {
        foyer.play(m.combo!, CAST[id].def.weapons[1]);
        run(70);
        expect(foyer.busy, `${id}, ${m.name}`).toBe(true);
        foyer.setMode('elegir');
        expect([foyer.busy, sim.repique.active, sim.bear.on]).toEqual([false, false, false]);
        foyer.pick(IDS[(IDS.indexOf(id) + 1) % IDS.length]!, 1);
        run(40);
        log.length = 0;
        run(120);
        // Lo que quede de él se acaba callado; el nuevo está en reposo.
        expect(log.filter((l) => /onEvent|cue|step/.test(l)), id).toEqual([]);
        foyer.pick(id, -1);
        run(30);
        expect([sim.player.state, Math.hypot(sim.player.pos.x, sim.player.pos.z) < 0.05, foyer.acting]).toEqual(['suelo', true, false]);
        foyer.setMode('equipo');
      }
      foyer.dispose();
    }
  });

  it('el arma elegida es la de cada uno, y en las caras vuelve la de presentarse', async () => {
    const { foyer, run, actors } = await open('tanedora');
    for (const id of IDS) {
      foyer.pick(id, 1);
      const { performer } = actors.find((a) => a.who.def.id === id)!;
      for (const w of CAST[id].def.weapons) {
        foyer.setMode('equipo');
        foyer.select(w);
        run(40);
        expect(performer.rig.weapon).toBe(w);
        foyer.setMode('elegir');
        run(40);
        expect(performer.rig.weapon).toBe(CAST[id].look.shows);
      }
    }
    foyer.dispose();
  });

  it('no cambia de arma hasta acabar el saludo, salvo que se le pida', async () => {
    const { foyer, run, actors } = await open('yugen');
    const { rig } = actors.find((a) => a.who.def.id === 'yugen')!.performer;
    foyer.setMode('equipo');
    foyer.select('meridiana', true);
    foyer.greet(1);
    run(50);
    expect(rig.weapon).toBe('vigilia');
    run(40);
    expect(rig.weapon).toBe('meridiana');
    foyer.greet(4);
    foyer.select('vigilia');
    run(20);
    expect(rig.weapon).toBe('vigilia');
    foyer.dispose();
  });
});

describe('Selector: retratos y voces', () => {
  it('cada retrato tiene su gesto y no deja huella en el modelo', async () => {
    const { foyer, actors } = await open('tanedora');
    for (const a of actors) {
      const { rig } = a.performer;
      const { position } = rig.hide!.geometry.attributes as unknown as { position: { array: Float32Array } };
      const before = position.array.slice();
      let moved = 0;
      foyer.shoot(a.who.def.id, { snapshot: () => { for (let i = 0; i < before.length; i++) if (position.array[i] !== before[i]) moved++; return null as never; } });
      expect(moved, a.who.def.id).toBeGreaterThan(60);
      expect(Buffer.from(position.array.buffer).equals(Buffer.from(before.buffer)), a.who.def.id).toBe(true);
      expect(actors.filter((x) => x.performer.group.visible)).toEqual([actors[0]]);
      expect(Math.abs(rig.root.y)).toBeLessThan(0.006);
    }
    expect(new Set(IDS.map((id) => JSON.stringify(CAST[id].portrait))).size).toBe(IDS.length);
    foyer.dispose();
  });

  it('Ina se retrata con el revólver guardado y vuelve a presentarse con él', async () => {
    const { foyer, actors } = await open('ina');
    const { sim, performer } = actors.find((a) => a.who.def.id === 'ina')!;
    const rig = performer.rig as unknown as { weapon: string; root: { y: number }; frame: { id: string; m: { elements: number[] } }[] };
    // Lo alto que está la culata: a la cintura, bajo la chaqueta; preparada, junto al hombro.
    const gun = (): number => rig.frame.find((f) => f.id === 'revolver')!.m.elements[13]!;
    expect(gun()).toBeGreaterThan(1.4);
    let shot = 9;
    foyer.shoot('ina', { snapshot: () => ((shot = gun()), null as never) });
    expect(shot).toBeLessThan(1.2);
    expect([sim.player.weapon, rig.weapon]).toEqual(['ultima', 'ultima']);
    expect(gun()).toBeGreaterThan(1.4);
    foyer.dispose();
  });

  it('cada uno suena a lo suyo, y Mario eructa', () => {
    const said = IDS.map((id) => {
      const { audio, log } = recorder();
      CAST[id].call(audio);
      return log.join(' ');
    });
    expect(new Set(said).size).toBe(IDS.length);
    expect(said[IDS.indexOf('mario')]).toMatch(/eructo/);
  });
});
