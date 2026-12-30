import type { Vec3 } from '../core/math';
import type { Reaction } from './combat/damage';
import type { BoonId } from './endless/boons';
import type { ArenaId } from './endless/data';
import type { EnemyId } from './enemies/defs';
import type { Power, WeaponId } from './combat/types';
import type { MoverLook } from './level/types';
import type { PlayerState } from './player/player';

/** Alguien suelta su definitiva, sea cual sea. */
export const opensUltimate = (e: SimEvent): boolean =>
  e.type === 'burpStart' || e.type === 'bearStart' || e.type === 'oniStart' || e.type === 'rainStart' || (e.type === 'repique' && e.on);

/**
 * La simulación no dibuja ni suena: anuncia lo que pasa. Render, audio e interfaz escuchan.
 * Los eventos de un tick viven hasta que empieza el siguiente.
 */
export type SimEvent =
  | {
      type: 'hit';
      targetId: number;
      pos: Vec3;
      yaw: number;
      power: Power;
      reaction: Reaction;
      damage: number;
      hitstop: number;
      lethal: boolean;
      bell: boolean;
      /** A quién le ha dado. */
      kind?: EnemyId;
      /** Ataque que lo ha dado, si es uno del jugador. */
      attack?: string;
    }
  | { type: 'swing'; attack: string; weapon: WeaponId; power: Power }
  /** Cambio de arma. `combo`: en mitad de un ataque que ha conectado. */
  | { type: 'swap'; weapon: WeaponId; combo: boolean }
  | { type: 'hookCast'; target: Vec3 | null }
  /** El gancho muerde: `traer` arrastra a la víctima; `ir` lleva a la Tañedora. */
  | { type: 'hookGrab'; pos: Vec3; mode: 'traer' | 'ir' }
  /** Aparece en otro sitio sin pasar por el camino. */
  | { type: 'blink'; from: Vec3; to: Vec3 }
  | { type: 'rank'; rank: number; up: boolean }
  | { type: 'repique'; on: boolean; pos: Vec3 }
  | { type: 'echo'; pos: Vec3 }
  /** Mario coge aire; `burp`, lo suelta. `reach`: metros en cada dirección; `floor`: altura del suelo por el camino. */
  | { type: 'burpStart'; pos: Vec3 }
  | { type: 'burp'; pos: Vec3; reach: readonly number[]; floor: readonly number[] }
  /** Pano ruge; `bear`, el oso lo envuelve o se va. */
  | { type: 'bearStart'; pos: Vec3 }
  | { type: 'bear'; on: boolean; pos: Vec3 }
  /** Ina baja la cabeza; `oni`, ya pelea a su espalda o se deshace. */
  | { type: 'oniStart'; pos: Vec3 }
  | { type: 'oni'; on: boolean; pos: Vec3 }
  /** Las katanas del Oni repiten un corte; sus revólveres disparan (`side`: 1, el izquierdo). */
  | { type: 'oniCut'; pos: Vec3; yaw: number }
  | { type: 'oniShot'; pos: Vec3; yaw: number; side: 0 | 1 }
  /** Empieza el final; `oniStrike`, los cuatro brazos a la vez. */
  | { type: 'oniFinale'; pos: Vec3 }
  | { type: 'oniStrike'; pos: Vec3; radius: number }
  /** Yugen toca y el cielo se abre (`roof`: altura del techo, si lo hay); `rain`, empieza a caer o ya ha acabado. */
  | { type: 'rainStart'; pos: Vec3; roof: number | null }
  | { type: 'rain'; on: boolean; pos: Vec3 }
  /** Un meteorito avisa en `pos` y llega desde `from` al cabo de `ticks`; `meteorHit`, toca el suelo. `big`: el último. */
  | { type: 'meteor'; pos: Vec3; from: Vec3; radius: number; ticks: number; big: boolean }
  | { type: 'meteorHit'; pos: Vec3; radius: number; n: number; big: boolean }
  /** Alguien queda enterrado hasta la cintura, o sale (`on` falso). */
  | { type: 'buried'; targetId: number; on: boolean; pos: Vec3 }
  /** Lo tiene agarrado. `dug`: lo ha arrancado del suelo. */
  | { type: 'grab'; targetId: number; pos: Vec3; dug: boolean }
  /** `count`: arañazos que se ha llevado el veneno. */
  | { type: 'poisoned'; targetId: number; pos: Vec3; count: number }
  | { type: 'poisonTick'; targetId: number; pos: Vec3; damage: number; lethal: boolean }
  | { type: 'shot'; pos: Vec3 }
  | { type: 'reflect'; pos: Vec3 }
  | { type: 'splash'; pos: Vec3 }
  | { type: 'enemyShock'; pos: Vec3; radius: number }
  | { type: 'wave'; index: number; total: number }
  | { type: 'wavesClear'; seconds: number; peak: number; hits: number }
  | { type: 'shock'; pos: Vec3; radius: number; power: Power }
  /** `level`: escalón alcanzado, en las cargas que los tienen. */
  | { type: 'charge'; full: boolean; level?: number }
  /** Un ataque acaba o algo lo corta. `to`: lo que viene después. */
  | { type: 'attackEnd'; attack: string; to: PlayerState }
  /** Se suelta un ataque que se estaba sosteniendo. */
  | { type: 'release'; attack: string }
  /** Onda que sale; `waveEnd`, que se apaga contra algo. */
  | { type: 'waveOut'; pos: Vec3; yaw: number; attack: string }
  /** `rock`: no se apaga, se hace pedazos. */
  | { type: 'waveEnd'; pos: Vec3; yaw: number; rock?: boolean; bullet?: boolean; oni?: boolean }
  /** Ina dispara: `left`, balas que quedan. `last`, la que pega el doble. */
  | { type: 'gunshot'; pos: Vec3; yaw: number; attack: string; left: number; last: boolean }
  /** Empieza a recargar o ya está. */
  | { type: 'reload'; on: boolean }
  /** La hoja vuelve a la vaina. `echoes`: cuántos han estallado en total. */
  | { type: 'sheathe'; echoes: number }
  | { type: 'echoBurst'; targetId: number; pos: Vec3; count: number; yaw: number }
  /** Soltado justo al brillar la vaina. */
  | { type: 'just'; pos: Vec3 }
  /** Un corte que aparece lejos de quien lo da. */
  | { type: 'farCut'; pos: Vec3; yaw: number; radius: number; just: boolean }
  /** Llega un gato, o se va en una nube de polvo. */
  | { type: 'cat'; on: boolean; pos: Vec3; coat: number }
  /** `claw`: no es un sello de Yugen, es un arañazo. */
  | { type: 'seal'; targetId: number; pos: Vec3; count: number; claw?: boolean; echo?: boolean }
  /** La Barra cobra los arañazos que hubiera. */
  | { type: 'collect'; pos: Vec3; count: number; yaw: number }
  /** `last`: es uno de los muchos del final de la Lluvia de Notas. */
  | { type: 'detonate'; pos: Vec3; count: number; radius: number; yaw: number; last?: boolean }
  | { type: 'dodge'; pos: Vec3; yaw: number; air: boolean }
  /** Un duelista se quita de encima. */
  | { type: 'hop'; pos: Vec3; yaw: number }
  | { type: 'perfect'; pos: Vec3 }
  | { type: 'parryStart' }
  | { type: 'parry'; pos: Vec3 }
  | { type: 'playerHit'; pos: Vec3; yaw: number; damage: number; staggered: boolean }
  | { type: 'playerDeath'; pos: Vec3 }
  | { type: 'respawn'; pos: Vec3; yaw: number }
  | { type: 'jump'; pos: Vec3; kind: 'suelo' | 'doble' | 'pisotón' | 'pared' }
  /** `load`: peso de lo que lleva encima, de 0 a 1. */
  | { type: 'land'; pos: Vec3; speed: number; load: number }
  | { type: 'wallrun'; pos: Vec3 }
  | { type: 'telegraph'; enemyId: number; pos: Vec3 }
  | { type: 'glint'; enemyId: number; pos: Vec3; parryable: boolean }
  | { type: 'enemySwing'; pos: Vec3 }
  | { type: 'crash'; pos: Vec3 }
  | { type: 'guardBreak'; pos: Vec3 }
  | { type: 'death'; enemyId: number; kind: EnemyId; pos: Vec3; yaw: number; last: boolean }
  | { type: 'spawn'; pos: Vec3 }
  | { type: 'bell'; pos: Vec3; calls: number }
  /** Onda por el suelo. */
  | { type: 'ring'; pos: Vec3; max: number }
  /** Un charco de cera se extiende por el suelo. */
  | { type: 'pour'; pos: Vec3; radius: number }
  /** Un tiro de aire caliente levanta a quien juega. */
  | { type: 'draft'; pos: Vec3 }
  // --- Región
  | { type: 'checkpoint'; pos: Vec3; name: string; first: boolean }
  | { type: 'chime'; id: string; pos: Vec3 }
  /** Algo detenido vuelve a moverse, y llega a su sitio. */
  | { type: 'mover'; id: string; pos: Vec3; look: MoverLook; end: boolean }
  | { type: 'encounter'; id: string; on: boolean; pos: Vec3 }
  | { type: 'echoHeard'; id: string; text: string; pos: Vec3 }
  | { type: 'learned'; id: string }
  /** Entra el jefe, cambia de fase, se hunde el suelo, cae de rodillas, el remate y el final. */
  | { type: 'bossEnter'; pos: Vec3 }
  | { type: 'bossPhase'; phase: number; pos: Vec3 }
  | { type: 'crumble'; pos: Vec3 }
  | { type: 'bossKneel'; pos: Vec3 }
  /** `tender`: no cae, se queda dormida. */
  | { type: 'finale'; pos: Vec3; tender?: boolean }
  | { type: 'regionDone' }
  // --- Capítulos de personaje
  /** Toca una conversación. */
  | { type: 'talk'; id: string }
  /** Maúlla el gato que se sigue, u otro que no es (`other`). */
  | { type: 'meow'; pos: Vec3; other: boolean }
  /** Entra un gato en una gatera (`in` de `need`), se completa (`on`) o se cansan y salen. `no`: eso no es cosa de armas. */
  | { type: 'gatera'; id: string; pos: Vec3; what: 'entra' | 'llena' | 'sueño' | 'vacía' | 'no'; in: number; need: number }
  /** Un ovillo sale rodando, bota o se deshace. */
  | { type: 'yarn'; pos: Vec3; what: 'suelta' | 'bota' | 'fin' }
  /** La jefa se tumba a jugar. */
  | { type: 'belly'; pos: Vec3 }
  /** La lámpara descubre una pared floja o una bolsa de grisú (`gas`), le dan, se abre, prende la mecha o estalla. */
  | { type: 'vein'; id: string; pos: Vec3; what: 'asoma' | 'golpe' | 'abre' | 'mecha' | 'estalla'; gas: boolean }
  /** Un compañero, libre. */
  | { type: 'freed'; id: string; pos: Vec3 }
  /** La luz pilla a uno que se escondía. `big`: al jefe. */
  | { type: 'spotted'; pos: Vec3; big: boolean }
  /** El techo se viene abajo por detrás. */
  | { type: 'flight'; what: 'empieza' | 'sigue' | 'acaba'; pos: Vec3 }
  /** Baja un barril; una losa tiembla antes de hundirse; el Derrumbe se esconde, gruñe, lo señalan o brota. */
  | { type: 'keg'; pos: Vec3 }
  | { type: 'slab'; id: string; pos: Vec3 }
  | { type: 'lair'; pos: Vec3; what: 'esconde' | 'gruñe' | 'foco' | 'brota' }
  /** Algo del teatro oye su nota, o una que no es la suya (`sordo`); se enciende un foco; un contrapeso se suelta y cae. */
  | { type: 'cue'; id: string; voice: 'clara' | 'grave' | 'larga'; what: 'toca' | 'despierta' | 'duerme' | 'sordo' | 'foco' | 'suelta' | 'cae'; pos: Vec3 }
  /** Ina en un duelo: temple lleno, el rival falla, responde, pega con prisa, le amagan, llama a quien no viene; o da la hora (`n`, cuántas). */
  | { type: 'temple'; what: 'lleno' | 'hueco' | 'respuesta' | 'prisa' | 'amago' | 'nadie' | 'hora'; pos: Vec3; n: number }
  /** El Director se lleva el sonido de la sala, o se le escapa. */
  | { type: 'hush'; on: boolean; pos: Vec3 }
  /**
   * El tiempo del recuerdo: se para, sigue o no hay aliento para pararlo; un golpe se guarda o rebota; la Mano chasquea, lo suelta,
   * coge a alguien o se le escapa. `n`, golpes guardados.
   */
  | { type: 'time'; what: 'para' | 'sigue' | 'falta' | 'guarda' | 'rebota' | 'chasquido' | 'suelta' | 'coge' | 'libre' | 'cae' | 'tañe'; pos: Vec3; n: number }
  /** Hay algo nuevo que guardar. */
  | { type: 'progress' }
  // --- «Sin Campana» ---
  /** Empieza una oleada. `names`: las formaciones que trae, o el jefe. */
  | { type: 'endlessWave'; wave: number; names: readonly string[]; boss: boolean }
  /** `clean`: sin recibir ni un golpe. */
  | { type: 'endlessClear'; wave: number; clean: boolean; boss: boolean }
  /** Toca elegir mejora. */
  | { type: 'boonOffer'; wave: number }
  | { type: 'boon'; id: BoonId; level: number }
  /** La próxima oleada es en otra arena: hay que montarla. */
  | { type: 'arenaChange'; to: ArenaId }
  | { type: 'endlessOver'; won: boolean; wave: number }
  /** La piel de bronce para un golpe; la última vuelta la deja en pie; suena la hora. */
  | { type: 'shield'; pos: Vec3 }
  | { type: 'revive'; pos: Vec3 }
  | { type: 'hour'; pos: Vec3 };
