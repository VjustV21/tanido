import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { AudioEngine } from '../src/audio/audio';
import { CAST } from '../src/characters';
import { defaults } from '../src/core/settings';
import { NO_INPUT } from '../src/input/actions';
import type { Performer } from '../src/render/performer';
import type { Skin } from '../src/render/clay';
import { BELL_FLOOR } from '../src/render/showroom/bellRoom';
import { Foyer } from '../src/render/showroom/foyer';
import { movesOf } from '../src/ui/moves';
import type { CharacterId } from '../src/sim/characters';
import { SKIN } from '../src/sim/physics';
import { Simulation } from '../src/sim/sim';
import { TEST_ROOM } from '../src/sim/level/testRoom';

const DEFAULTS = defaults();
/** Los pies de los cuatro, en el suelo: en la portada, al elegir y viendo su equipo. */
const IDS = Object.keys(CAST) as CharacterId[];
const silent = new Proxy({}, { get: () => () => 0 }) as AudioEngine;
/** Seis milímetros de altura y un centímetro de suela: por debajo no se ve. */
const NEAR = 0.006;

/** Punto más bajo de cada bota, medido en la malla que se dibuja. */
class Soles {
  private readonly points: { i: number; v: Vector3 }[][];
  private readonly q = new Vector3();
  constructor(readonly performer: Performer) {
    const { skin } = this.body;
    const { position, skinIndex, skinWeight } = skin.geometry.attributes as Record<string, { count: number; getX(i: number): number }>;
    this.points = ['boot', 'boot:1'].map((name) => {
      const bone = skin.bones.indexOf(name);
      const out: { i: number; v: Vector3 }[] = [];
      for (let i = 0; i < position!.count; i++) {
        if (skinIndex!.getX(i) === bone && skinWeight!.getX(i) > 0.9) out.push({ i, v: new Vector3().fromBufferAttribute(position as never, i) });
      }
      // Basta con el tercio de abajo.
      const low = Math.min(...out.map(({ v }) => v.y));
      return out.filter(({ v }) => v.y < low + 0.03);
    });
  }
  private get body(): { mesh: { applyBoneTransform(i: number, v: Vector3): Vector3 }; skin: Skin } {
    return (this.performer.rig as unknown as { skin: { mesh: { applyBoneTransform(i: number, v: Vector3): Vector3 }; skin: Skin } }).skin;
  }
  read(): readonly [number, number] {
    const { mesh } = this.body;
    return this.points.map((set) => set.reduce((low, { i, v }) => Math.min(low, mesh.applyBoneTransform(i, this.q.copy(v)).y), 9)) as [number, number];
  }
}

interface Actor { who: { def: { id: CharacterId } }; sim: Simulation; performer: Performer }
const enter = async (chosen: CharacterId): Promise<{ foyer: Foyer; watch: (label: string, ticks: number) => void; still: () => void }> => {
  const foyer = await Foyer.create(DEFAULTS, Object.values(CAST), chosen, silent);
  const actors = (foyer as unknown as { actors: Actor[] }).actors;
  const soles = actors.map((a) => new Soles(a.performer));
  return {
    foyer,
    /** Ni la raíz baja ni una bota entra en el suelo, y siempre hay un pie apoyado. */
    watch(label, n) {
      for (let i = 0; i < n; i++) {
        foyer.update(1 / 60);
        if (i % 2) continue;
        actors.forEach((a, k) => {
          const at = `${label}: ${a.who.def.id}, cuadro ${i}`;
          expect(Math.abs(a.performer.rig.root.y), `${at}, altura`).toBeLessThan(NEAR);
          expect(Math.min(...soles[k]!.read()), `${at}, suela hundida`).toBeGreaterThan(-0.01);
        });
      }
    },
    still() {
      actors.forEach((a, k) => soles[k]!.read().forEach((y) => expect(Math.abs(y), `${a.who.def.id}, quieto`).toBeLessThan(NEAR)));
    },
  };
};

describe('Pies en el suelo', () => {
  for (const id of IDS) {
    it(`${id}: señalar, confirmar, saludar, volver a las caras, salir y volver a entrar`, async () => {
      const first = await enter(IDS.find((o) => o !== id)!);
      first.watch('portada', 20);
      first.foyer.setMode('elegir');
      first.watch('caras', 20);
      first.foyer.pick(id, 1);
      first.watch('señalado', 50);
      first.foyer.setMode('equipo');
      first.foyer.greet(4.4);
      first.watch('saludo', 330);
      first.still();
      first.foyer.setMode('elegir');
      first.watch('de vuelta a las caras', 40);
      first.still();
      first.foyer.setMode('portada');
      first.watch('en la portada', 30);
      first.foyer.dispose();
      const again = await enter(id);
      again.watch('de vuelta', 40);
      again.still();
      again.foyer.dispose();
    }, 30000);

    it(`${id}: con las dos armas, y tras dejar un movimiento a medias`, async () => {
      const { foyer, watch, still } = await enter(id);
      foyer.setMode('equipo');
      for (const w of CAST[id].def.weapons) {
        foyer.select(w);
        watch(w, 120);
        still();
        foyer.play(movesOf(w)[0]!.combo!);
        for (let i = 0; i < 45; i++) foyer.update(1 / 60);
        foyer.setMode('elegir');
        watch(`${w}, abandonado`, 60);
        still();
        foyer.setMode('equipo');
      }
      foyer.dispose();
    }, 30000);
  }

  it('cuarenta cambios seguidos, muy rápido', async () => {
    const { foyer, watch, still } = await enter('tanedora');
    foyer.setMode('elegir');
    for (let i = 1; i <= 40; i++) {
      foyer.pick(IDS[i % IDS.length]!, i % 7 ? 1 : -1);
      watch(`cambio ${i}`, 1 + (i % 5) * 2);
    }
    watch('al final', 60);
    still();
    foyer.dispose();
  }, 30000);

  it('la causa: andar por el eje de un suelo redondo no hunde a nadie', async () => {
    for (const level of [BELL_FLOOR, { ...TEST_ROOM, residents: [] }]) {
      for (const id of IDS) {
        for (const x of [-1.55, 0, 2]) {
          const sim = await Simulation.create(level, 7, id);
          sim.player.respawnAt(x, 0.02, 4, 0);
          for (let i = 0; i < 300; i++) {
            sim.step(i < 40 ? NO_INPUT : { ...NO_INPUT, mz: Math.floor(i / 50) % 2 ? -0.42 : 0.42 });
            if (i > 40) expect(Math.abs(sim.player.pos.y - SKIN), `${level.name}, ${id}, x ${x}, tick ${i}`).toBeLessThan(NEAR);
          }
          sim.physics.dispose();
        }
      }
    }
  }, 30000);
});
