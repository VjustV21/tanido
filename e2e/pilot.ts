// El piloto de los tests, al mando del juego de verdad: menús, dibujo, sonido y guardado incluidos.
import type { InputFrame } from '../src/input/actions';
import type { Game } from '../src/game';
import { Driver } from '../tests/helpers';
import { LEGS, Pilot, leave } from '../tests/pilot';
import { LEGS as HIVE } from '../tests/pilotColmena';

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

let pilot: Pilot;
/** Juega un tramo de la región con la partida que esté en marcha. */
export function leg(game: Game, name: string): { fell: string[]; seconds: number } {
  if (pilot?.d.sim !== game.sim) pilot = new Pilot(new GameDriver(game));
  const from = game.sim.tick;
  if (name === 'salida') leave(pilot);
  else (game.sim.region!.def.id === 'colmena' ? HIVE : LEGS)[name]!(pilot);
  Reflect.deleteProperty(game.input, 'frame');
  return { fell: pilot.fell, seconds: Math.round((game.sim.tick - from) / 60) };
}
