import type { Scene } from 'three';
import type { ChapterId } from '../../sim/level';
import type { LevelDef, RegionDef } from '../../sim/level/types';
import type { Simulation } from '../../sim/sim';
import type { Stage } from '../scenery';
import { GrietaScenery } from './grieta';
import { MinaScenery } from './mina';
import { RondaScenery } from './ronda';
import { TeatroScenery } from './teatro';
import { TejadosScenery } from './tejados';

/** El escenario de cada capítulo: ninguno usa el de la historia. */
const STAGES: Readonly<Record<ChapterId, new (scene: Scene, level: LevelDef, region: RegionDef, sim: Simulation) => Stage>> = {
  tejados: TejadosScenery,
  mina: MinaScenery,
  teatro: TeatroScenery,
  ronda: RondaScenery,
  grieta: GrietaScenery,
};
export const chapterStage = (id: ChapterId, scene: Scene, sim: Simulation): Stage => new STAGES[id](scene, sim.level, sim.region!.def, sim);
