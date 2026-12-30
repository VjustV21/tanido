// El piloto de los tests, al mando del juego de verdad: menús, dibujo, sonido y guardado incluidos.
import { Act, type ActionName, type InputFrame } from '../src/input/actions';
import type { Game } from '../src/game';
import { Driver } from '../tests/helpers';
import { LEGS, Pilot, leave } from '../tests/pilot';
import { LEGS as GRIETA } from '../tests/pilotGrieta';
import { LEGS as HIVE } from '../tests/pilotColmena';
import { LEGS as MINA } from '../tests/pilotMina';
import { LEGS as RONDA } from '../tests/pilotRonda';
import { LEGS as TEATRO } from '../tests/pilotTeatro';
import { LEGS as TEJADOS } from '../tests/pilotTejados';

class GameDriver extends Driver {
  constructor(private readonly game: Game) {
    super(game.sim);
  }
  protected override advance(frame: InputFrame): void {
    const { game, sim } = this;
    const { tick } = sim;
    Object.assign(game.input, { frame: () => frame });
    // Con el tiempo ralentizado, un tick tarda varios cuadros.
    for (let i = 0; sim.tick === tick; i++) {
      if (game.menu.open || i > 200) throw new Error('la partida no avanza');
      game.frame(1 / 60 + 1e-9);
    }
  }
}

const ACTIONS = Object.keys(Act) as ActionName[];
/** Lo mismo con el mando simulado de la página: botones y palancas, como lo leería el juego. Se salta lo que se hable. */
class PadDriver extends Driver {
  /** Pulsado en el tick anterior: dos toques seguidos necesitan soltar en medio, como en un mando. */
  private last = 0;
  constructor(private readonly game: Game) {
    super(game.sim);
  }
  protected override advance(f: InputFrame): void {
    const { game, sim } = this;
    const { pad, stick } = window as unknown as { pad: (b: number, on: boolean) => void; stick: (axis: number, v: number) => void };
    const { tick } = sim;
    const lift = f.pressed & this.last;
    this.last = f.pressed & ~lift;
    for (let i = 0; sim.tick === tick; i++) {
      if (game.menu.open || i > 400) throw new Error('la partida no avanza');
      if (game.talk.open) {
        for (let b = 0; b < 17; b++) pad(b, false);
        for (let n = 0; game.talk.open; n++) {
          if (n > 90) throw new Error('la conversación no se salta con el mando');
          pad(1, n % 20 === 19);
          game.frame(1 / 60 + 1e-9);
        }
        pad(1, false);
        // Se suelta el botón antes de seguir jugando.
        if (sim.tick !== tick) return;
      }
      const [s, c] = [Math.sin(f.camYaw), Math.cos(f.camYaw)];
      stick(0, s * f.mz - c * f.mx);
      stick(1, -(s * f.mx + c * f.mz));
      game.camera.yaw = f.camYaw;
      for (const a of ACTIONS) {
        const b = game.settings.bindings[a].pad;
        if (b >= 0) pad(b, ((i === 0 ? f.held : f.held & ~f.pressed) & ~lift & Act[a]) !== 0);
      }
      game.frame(1 / 60 + 1e-9);
    }
    // Un toque dura un tick: el siguiente ya cuenta como otra pulsación.
    for (const a of ACTIONS) if (f.pressed & Act[a]) pad(game.settings.bindings[a].pad, false);
  }
}
const CHAPTERS: Record<string, Record<string, (b: Pilot) => void>> = { tejados: TEJADOS, mina: MINA, teatro: TEATRO, ronda: RONDA, grieta: GRIETA };

let pilot: Pilot;
/** Juega un tramo de la región con la partida que esté en marcha. */
export function leg(game: Game, name: string): { fell: string[]; seconds: number } {
  const id = game.sim.region!.def.id;
  if (pilot?.d.sim !== game.sim) pilot = new Pilot(id in CHAPTERS ? new PadDriver(game) : new GameDriver(game));
  const from = game.sim.tick;
  if (name === 'salida') leave(pilot);
  else (CHAPTERS[id] ?? (id === 'colmena' ? HIVE : LEGS))[name]!(pilot);
  Reflect.deleteProperty(game.input, 'frame');
  return { fell: pilot.fell, seconds: Math.round((game.sim.tick - from) / 60) };
}
