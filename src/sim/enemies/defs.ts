import type { Rank } from '../combat/eructo';
import type { HitShape } from '../combat/types';

/** Los que solo salen en un capítulo de personaje. */
export type ChapterFoe = 'marquesa' | 'tiznado' | 'cascajo' | 'derrumbe' | 'acomodador' | 'figurin' | 'tramoyista' | 'director'
  | 'esquirla' | 'fuelle' | 'yunque' | 'mano'
  | 'sereno' | 'esgrimista' | 'crupier' | 'portero' | 'sombra' | 'oni';
export type HostileId = 'pabilo' | 'celador' | 'goteron' | 'polilla' | 'sacristan' | 'campanero' | 'madre' | ChapterFoe;
/** Cuántos de cada. */
export type Squad = Partial<Record<HostileId, number>>;
export type EnemyId = HostileId | 'muneco' | 'muneco_blindado' | 'metronomo' | 'campanilla' | 'gatera' | 'diana';

export interface EnemyAttackDef {
  id: string;
  name: string;
  /** Pose de anuncio. El destello sale `glint` ms antes de cada golpe (por defecto, `GLINT_MS`). */
  windup: number;
  glint?: number;
  /** Tiempos desde el inicio del ataque. */
  strikes: readonly { from: number; to: number; shape: HitShape; damage: number; push: number }[];
  recovery: number;
  /** Distancia máxima al jugador para empezarlo. */
  range: number;
  /** Solo desde más lejos que esto. Son los ataques preferidos cuando se cumplen. */
  minRange?: number;
  /** Peso al elegir entre los de cerca. */
  weight?: number;
  /** Deja de girar hacia el jugador en este ms: a partir de ahí se puede rodear. */
  trackUntil: number;
  /** `timed`: ajusta la velocidad para llegar siempre en `to`, esté cerca o lejos. */
  lunge?: { from: number; to: number; dist: number; timed?: boolean; dive?: boolean };
  /** Dispara en vez de golpear: el proyectil lleva el daño del primer golpe. */
  shot?: { speed: number; radius: number; /** Varios a la vez, abiertos `spread` grados entre uno y otro. */ fan?: number; spread?: number };
  /** Llama a `n` goterones que caen alrededor del jugador a los `delay` ms, uno cada `every`. No golpea por sí mismo. */
  rain?: { n: number; radius: number; spread: number; delay: number; every: number; damage: number };
  /** Cada golpe deja un charco, `ahead` metros por delante. */
  pool?: { r: number; ahead: number };
  /** Onda en el suelo al golpear, con este radio. */
  shock?: number;
  /** `false`: el destello es coral y solo vale esquivar. */
  parryable: boolean;
  /** Fases del jefe en que lo usa, de la primera a la última. */
  phase?: readonly [number, number];
  /** Cada golpe suelta una onda por el suelo. */
  ring?: { speed: number; max: number; damage: number };
}

export type Brain = 'acoso' | 'duelo' | 'muneco' | 'metronomo' | 'campana';

export interface EnemyDef {
  id: EnemyId;
  name: string;
  brain: Brain;
  /** Clase ante el veneno. Sin decir nada, ligero. */
  rank?: Rank;
  hp: number;
  radius: number;
  height: number;
  /** No se desplaza ni despega. */
  anchored: boolean;
  /** Nunca baja de 1 de vida y se recompone al dejar de golpearlo. */
  immortal: boolean;
  /** Guardia que hay que romper para poder lanzarlo. 0 = ligero. */
  guard: number;
  /** La guardia solo cubre el frente: por la espalda entra todo. */
  frontal?: boolean;
  /** Divide el empuje que recibe. */
  mass?: number;
  /** Tras tambalearse, ms en los que nada vuelve a hacerlo: así nadie grande se queda atrapado en bucle. */
  steady?: number;
  /** Distancia a la que ronda sin turno. */
  ring?: readonly [number, number];
  /** Parte del desgaste de guardia que le hacen los golpes. Las paradas no se rebajan. */
  stubborn?: number;
  /** Su propia cera, devuelta, le gasta la guardia sin rebaja. */
  waxen?: boolean;
  /** Prefiere pelear de lejos: tras un ataque de cerca se aparta de un salto y tira. */
  aloof?: boolean;
  /** Cuánto se queda abierto al perder la guardia, en ms. */
  opening?: number;
  /** Ni despega ni se deja arrastrar: jefes. */
  rooted?: boolean;
  /** Es de un capítulo: ni «Sin Campana» ni su contrarreloj cuentan con él. */
  chapter?: boolean;
  /** Suena: en marcha, casi todo golpe se le va en el sonido. */
  hollow?: boolean;
  /** Sin luz encima no se le ve. */
  lurks?: boolean;
  /** Un ovillo la distrae: se tumba a jugar con él. */
  feline?: boolean;
  /** Altura de vuelo. */
  fly?: number;
  /** Pelea de lejos: busca línea de tiro y retrocede si te acercas. */
  ranged?: boolean;
  walk: number;
  run: number;
  attacks: readonly EnemyAttackDef[];
}

/**
 * Antelación del destello «ahora». La parada cubre 150 ms desde la pulsación, así que pulsar al
 * verlo sirve si se tarda entre 250 y 380 ms: reacción humana (≈250) más mando y pantalla (≈50).
 */
export const GLINT_MS = 360;
export const glintAt = (a: EnemyAttackDef, i: number): number => a.strikes[i]!.from - (a.glint ?? GLINT_MS);

const claw = (radius: number, halfAngle: number): HitShape => ({ kind: 'arc', radius, halfAngle, y0: -0.4, y1: 2.1 });

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  /** Masilla. Cera y tela alrededor de una mecha: la llama anuncia lo que va a hacer. */
  pabilo: {
    id: 'pabilo',
    name: 'Pábilo',
    brain: 'acoso',
    // Aguanta un combo aéreo completo (≈100): morir antes le quita la gracia a encadenar.
    hp: 135,
    radius: 0.5,
    height: 1.8,
    anchored: false,
    immortal: false,
    guard: 0,
    walk: 2.6,
    run: 6.5,
    attacks: [
      {
        id: 'zarpazo',
        name: 'Zarpazo',
        windup: 660,
        strikes: [{ from: 660, to: 760, shape: claw(2.3, 65), damage: 9, push: 6 }],
        recovery: 620,
        range: 2.6,
        trackUntil: 540,
        lunge: { from: 600, to: 720, dist: 1.3 },
        parryable: true,
      },
      {
        id: 'doble',
        name: 'Doble toque',
        windup: 700,
        strikes: [
          { from: 700, to: 780, shape: claw(2.2, 65), damage: 7, push: 3 },
          // El segundo destello sale cuando el primer golpe ya ha pasado: son dos respuestas, no una.
          { from: 1180, to: 1270, shape: claw(2.4, 75), damage: 10, push: 7 },
        ],
        recovery: 680,
        range: 2.5,
        weight: 0.55,
        trackUntil: 1080,
        lunge: { from: 640, to: 1240, dist: 2.6 },
        parryable: true,
      },
      {
        id: 'abalanzo',
        name: 'Abalanzo',
        windup: 740,
        // El salto tarda en llegar: el destello se cuenta hasta el contacto, no hasta el despegue.
        glint: 185,
        strikes: [{ from: 760, to: 1000, shape: claw(1.6, 80), damage: 12, push: 9 }],
        recovery: 780,
        range: 6.5,
        minRange: 3.6,
        trackUntil: 640,
        lunge: { from: 740, to: 980, dist: 6, timed: true },
        parryable: true,
      },
    ],
  },
  /** Escudo. Media campana por delante: el Badajo la rompe, las Cuerdas y el gancho lo rodean. */
  celador: {
    id: 'celador', name: 'Celador', brain: 'acoso', hp: 200, radius: 0.62, height: 1.95,
    anchored: false, immortal: false, guard: 95, frontal: true, mass: 1.7, ring: [3.2, 5.5], walk: 2.2, run: 5.2,
    attacks: [
      {
        id: 'empellon', name: 'Empellón', windup: 640,
        strikes: [{ from: 640, to: 780, shape: claw(2.1, 60), damage: 10, push: 12 }],
        recovery: 760, range: 3, trackUntil: 560, lunge: { from: 570, to: 740, dist: 2.4 }, parryable: true,
      },
      {
        id: 'badajazo', name: 'Golpe de aldaba', windup: 880,
        strikes: [{ from: 880, to: 980, shape: claw(2.7, 70), damage: 14, push: 8 }],
        recovery: 820, range: 2.6, weight: 0.6, trackUntil: 760, lunge: { from: 820, to: 920, dist: 0.8 }, parryable: true,
      },
    ],
  },
  /** Tirador. Lanza cera ardiendo; parada o golpeada, vuelve a él. */
  goteron: {
    id: 'goteron', name: 'Goterón', brain: 'acoso', hp: 90, radius: 0.45, height: 2,
    anchored: false, immortal: false, guard: 0, ranged: true, ring: [8, 11.5], walk: 2.8, run: 6,
    attacks: [
      {
        id: 'gota', name: 'Gota ardiente', windup: 820,
        strikes: [{ from: 820, to: 880, shape: claw(0, 0), damage: 10, push: 5 }],
        recovery: 700, range: 17, trackUntil: 800, shot: { speed: 15, radius: 0.34 }, parryable: true,
      },
    ],
  },
  /** Volador. Fuera del alcance del martillo hasta que pica; entonces se queda abajo un momento. */
  polilla: {
    id: 'polilla', name: 'Polilla', brain: 'acoso', hp: 75, radius: 0.5, height: 1.2,
    anchored: false, immortal: false, guard: 0, fly: 2.9, ring: [4, 7], walk: 3.6, run: 7.5,
    attacks: [
      {
        id: 'picado', name: 'Picado', windup: 740, glint: 185,
        strikes: [{ from: 760, to: 1000, shape: { kind: 'arc', radius: 1.5, halfAngle: 180, y0: -0.8, y1: 1.6 }, damage: 9, push: 7 }],
        recovery: 1100, range: 8, trackUntil: 640, lunge: { from: 740, to: 980, dist: 8, timed: true, dive: true }, parryable: true,
      },
    ],
  },
  /** Élite. Nada lo mueve hasta romperle la guardia; una parada se la deja temblando. */
  sacristan: {
    id: 'sacristan', name: 'Sacristán', brain: 'acoso', rank: 'élite', hp: 680, radius: 0.8, height: 2.7,
    anchored: false, immortal: false, guard: 190, mass: 3, steady: 2800, ring: [3.5, 5], walk: 2.6, run: 5.6,
    attacks: [
      {
        id: 'barrido', name: 'Barrido', windup: 820,
        strikes: [{ from: 820, to: 960, shape: claw(3.5, 110), damage: 16, push: 12 }],
        recovery: 760, range: 3.6, trackUntil: 700, lunge: { from: 760, to: 880, dist: 1.4 }, parryable: true,
      },
      {
        id: 'mazazo', name: 'Doblar a muerto', windup: 1050,
        strikes: [{ from: 1050, to: 1130, shape: { kind: 'arc', radius: 4.8, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 20, push: 10 }],
        recovery: 980, range: 4, weight: 0.7, trackUntil: 800, shock: 4.8, parryable: false,
      },
      {
        id: 'carga', name: 'Procesión', windup: 900, glint: 160,
        strikes: [{ from: 920, to: 1240, shape: claw(1.9, 75), damage: 15, push: 14 }],
        recovery: 900, range: 9.5, minRange: 4.6, trackUntil: 820, lunge: { from: 900, to: 1200, dist: 9, timed: true }, parryable: true,
      },
    ],
  },
  /**
   * Jefe. Machacar su guardia no lo abre: una parada y su contraataque, sí. También tres paradas. Los avisos coral (rebato, ondas) no se
   * paran: enseñan a esquivar y a saltar. En la segunda fase rompe el compás; en la tercera, enlaza.
   */
  campanero: {
    id: 'campanero', name: 'El Campanero Hueco', brain: 'duelo', rank: 'jefe', hp: 4600, radius: 0.7, height: 2.6,
    anchored: false, immortal: false, guard: 225, mass: 4, steady: 6500, rooted: true, stubborn: 0.3, opening: 2700, ring: [3.2, 4.8], walk: 2.9, run: 7.6,
    attacks: [
      {
        id: 'maitines', name: 'Toque de maitines', windup: 640,
        strikes: [{ from: 640, to: 760, shape: claw(3.3, 80), damage: 13, push: 7 }],
        recovery: 600, range: 3.8, trackUntil: 540, lunge: { from: 570, to: 720, dist: 2 }, parryable: true, phase: [1, 2],
      },
      {
        id: 'vaiven', name: 'Vaivén', windup: 660,
        strikes: [
          { from: 660, to: 760, shape: claw(3.3, 80), damage: 10, push: 3 },
          { from: 1180, to: 1280, shape: claw(3.3, 80), damage: 10, push: 3 },
          { from: 1760, to: 1880, shape: claw(3.6, 90), damage: 17, push: 9 },
        ],
        recovery: 820, range: 3.6, trackUntil: 1660, lunge: { from: 600, to: 1820, dist: 5.5 }, parryable: true,
      },
      {
        id: 'cuerda', name: 'Cuerda tensa', windup: 780, glint: 185,
        strikes: [{ from: 800, to: 1100, shape: claw(2.1, 60), damage: 17, push: 10 }],
        recovery: 760, range: 11.5, minRange: 4.4, trackUntil: 700, lunge: { from: 780, to: 1060, dist: 9.6, timed: true }, parryable: true,
      },
      {
        id: 'rebato', name: 'A rebato', windup: 1000,
        strikes: [{ from: 1000, to: 1090, shape: { kind: 'arc', radius: 5, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 21, push: 11 }],
        recovery: 1050, range: 4.4, weight: 0.65, trackUntil: 700, shock: 5, parryable: false,
      },
      {
        id: 'ras', name: 'Tañido a ras', windup: 920,
        strikes: [{ from: 920, to: 1000, shape: { kind: 'arc', radius: 2.4, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 16, push: 9 }],
        recovery: 900, range: 13, minRange: 3, weight: 0.8, trackUntil: 760, shock: 2.4, parryable: false, phase: [2, 2], ring: { speed: 10.5, max: 15, damage: 14 },
      },
      {
        // Dos rápidos y uno que se hace esperar: responder al destello vale, contar no.
        id: 'quebrado', name: 'Compás quebrado', windup: 620,
        strikes: [
          { from: 620, to: 710, shape: claw(3.3, 80), damage: 10, push: 2 },
          { from: 1090, to: 1180, shape: claw(3.3, 80), damage: 10, push: 2 },
          { from: 2080, to: 2200, shape: claw(3.8, 100), damage: 21, push: 11 },
        ],
        recovery: 900, range: 3.8, trackUntil: 1980, lunge: { from: 560, to: 2160, dist: 6 }, parryable: true, phase: [2, 3],
      },
      {
        id: 'arrebato', name: 'Arrebato', windup: 600,
        strikes: [
          { from: 600, to: 690, shape: claw(3.3, 80), damage: 9, push: 2 },
          { from: 1070, to: 1160, shape: claw(3.3, 80), damage: 9, push: 2 },
          { from: 1540, to: 1630, shape: claw(3.3, 80), damage: 9, push: 2 },
          { from: 2010, to: 2100, shape: claw(3.3, 80), damage: 9, push: 2 },
          { from: 2660, to: 2780, shape: claw(3.8, 100), damage: 20, push: 12 },
        ],
        recovery: 1050, range: 4, weight: 1.2, trackUntil: 2560, lunge: { from: 540, to: 2720, dist: 9 }, parryable: true, phase: [3, 3],
      },
      {
        id: 'doble_ras', name: 'Doble a muerto', windup: 920,
        strikes: [
          { from: 920, to: 1000, shape: { kind: 'arc', radius: 2.4, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 16, push: 9 },
          { from: 1660, to: 1740, shape: { kind: 'arc', radius: 2.4, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 16, push: 9 },
        ],
        recovery: 950, range: 13, weight: 0.9, trackUntil: 1500, shock: 2.4, parryable: false, phase: [3, 3], ring: { speed: 11, max: 15, damage: 14 },
      },
    ],
  },
  /**
   * Jefa. Pelea a media distancia: su guardia se vence devolviéndole la cera, y también parando. Lo coral (vertido, derrame,
   * abrazo, lluvia) solo se esquiva, y deja charcos que agarran los pies: hay que elegir dónde se pelea.
   */
  madre: {
    id: 'madre', name: 'La Madre de Cera', brain: 'duelo', rank: 'jefe', hp: 4700, radius: 0.8, height: 3,
    anchored: false, immortal: false, guard: 210, mass: 4, steady: 6500, rooted: true, stubborn: 0.24, waxen: true, aloof: true, opening: 2700, ring: [4.6, 7], walk: 2.6, run: 6.4,
    attacks: [
      {
        id: 'cucharon', name: 'Cucharón', windup: 640,
        strikes: [
          { from: 640, to: 750, shape: claw(3.6, 85), damage: 11, push: 4 },
          { from: 1220, to: 1340, shape: claw(3.6, 85), damage: 14, push: 8 },
        ],
        recovery: 760, range: 4.4, trackUntil: 1120, lunge: { from: 580, to: 1290, dist: 4.5 }, parryable: true,
      },
      {
        id: 'goteo', name: 'Goteo', windup: 780,
        strikes: [780, 1300, 1820].map((from) => ({ from, to: from + 60, shape: claw(0, 0), damage: 11, push: 5 })),
        recovery: 700, range: 18, minRange: 3.6, trackUntil: 1840, shot: { speed: 17, radius: 0.36 }, parryable: true, phase: [1, 2],
      },
      {
        id: 'vertido', name: 'Vertido', windup: 1000,
        strikes: [{ from: 1000, to: 1100, shape: { kind: 'arc', radius: 3.4, halfAngle: 75, y0: -0.5, y1: 1 }, damage: 19, push: 9 }],
        recovery: 950, range: 7.5, weight: 0.8, trackUntil: 820, lunge: { from: 620, to: 960, dist: 5 }, shock: 3, parryable: false, pool: { r: 2.4, ahead: 1.8 },
      },
      {
        id: 'abrazo', name: 'Abrazo', windup: 860, glint: 185,
        strikes: [{ from: 880, to: 1180, shape: claw(2.2, 65), damage: 18, push: 10 }],
        recovery: 900, range: 13, minRange: 6.4, weight: 0.6, trackUntil: 760, lunge: { from: 860, to: 1140, dist: 9.6, timed: true }, parryable: false,
      },
      {
        id: 'abanico', name: 'Abanico', windup: 860,
        strikes: [860, 1620].map((from) => ({ from, to: from + 60, shape: claw(0, 0), damage: 13, push: 6 })),
        recovery: 760, range: 18, minRange: 3, trackUntil: 1640, shot: { speed: 16, radius: 0.36, fan: 5, spread: 17 }, parryable: true, phase: [2, 3],
      },
      {
        id: 'derrame', name: 'Derrame', windup: 940,
        strikes: [{ from: 940, to: 1020, shape: { kind: 'arc', radius: 2.6, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 16, push: 9 }],
        recovery: 900, range: 11, weight: 0.7, trackUntil: 760, shock: 2.6, parryable: false, phase: [2, 3], ring: { speed: 10, max: 15, damage: 14 }, pool: { r: 2.8, ahead: 0 },
      },
      {
        id: 'lluvia', name: 'Lluvia de cera', windup: 900,
        strikes: [{ from: 900, to: 960, shape: claw(0, 0), damage: 0, push: 0 }],
        recovery: 1500, range: 20, minRange: 3, weight: 0.8, trackUntil: 860, parryable: false, phase: [2, 3], rain: { n: 6, radius: 1.7, spread: 5.5, delay: 950, every: 260, damage: 15 },
      },
      {
        // Tres cortos y uno que se hace esperar, con el cazo lleno.
        id: 'hervor', name: 'Hervor', windup: 600,
        strikes: [
          { from: 600, to: 690, shape: claw(3.6, 85), damage: 9, push: 2 },
          { from: 1090, to: 1180, shape: claw(3.6, 85), damage: 9, push: 2 },
          { from: 1580, to: 1670, shape: claw(3.6, 85), damage: 9, push: 2 },
          { from: 2320, to: 2440, shape: claw(3.9, 100), damage: 19, push: 11 },
        ],
        recovery: 1000, range: 4.6, weight: 1.2, trackUntil: 2220, lunge: { from: 540, to: 2380, dist: 8 }, parryable: true, phase: [3, 3],
      },
    ],
  },
  muneco: {
    id: 'muneco', name: 'Muñeco de paja', brain: 'muneco', hp: 400, radius: 0.5, height: 1.8,
    anchored: false, immortal: true, guard: 0, walk: 5, run: 5, attacks: [],
  },
  muneco_blindado: {
    id: 'muneco_blindado', name: 'Muñeco blindado', brain: 'muneco', hp: 600, radius: 0.65, height: 2,
    anchored: false, immortal: true, guard: 110, walk: 5, run: 5, attacks: [],
  },
  metronomo: {
    id: 'metronomo', name: 'Metrónomo', brain: 'metronomo', hp: 999, radius: 0.6, height: 2.4,
    anchored: true, immortal: true, guard: 0, walk: 0, run: 0,
    attacks: [
      {
        id: 'compas', name: 'Compás', windup: 700,
        strikes: [{ from: 700, to: 790, shape: claw(3.4, 80), damage: 6, push: 6 }],
        recovery: 700, range: 4, trackUntil: 600, parryable: true,
      },
    ],
  },
  campanilla: {
    id: 'campanilla', name: 'Campana de llamada', brain: 'campana', hp: 999, radius: 0.7, height: 2.2,
    anchored: true, immortal: true, guard: 0, walk: 0, run: 0, attacks: [],
  },
  /** Trampilla para gatos. Solo un gato puede hacer algo con ella. */
  gatera: {
    id: 'gatera', name: 'Gatera', brain: 'campana', hp: 999, radius: 0.55, height: 1.1,
    anchored: true, immortal: true, guard: 0, walk: 0, run: 0, attacks: [],
  },
  /** Algo del escenario a lo que se le pega: lo que pase, lo decide su capítulo. */
  diana: {
    id: 'diana', name: 'Diana', brain: 'campana', hp: 999, radius: 0.95, height: 2.2,
    anchored: true, immortal: true, guard: 0, walk: 0, run: 0, attacks: [],
  },
  // --- El teatro de Yugen ---
  /** Guarda la sala con su farol. Va despacio y avisa mucho. */
  acomodador: {
    id: 'acomodador', name: 'Acomodador', brain: 'acoso', hp: 190, radius: 0.5, height: 1.9, chapter: true,
    anchored: false, immortal: false, guard: 40, ring: [3.4, 6], walk: 2.2, run: 5,
    attacks: [
      {
        id: 'farolazo', name: 'Por aquí no', windup: 760,
        strikes: [{ from: 760, to: 860, shape: claw(2.7, 60), damage: 12, push: 7 }],
        recovery: 760, range: 3, trackUntil: 640, lunge: { from: 680, to: 820, dist: 1.4 }, parryable: true,
      },
      {
        id: 'chiton', name: 'Silencio en la sala', windup: 980,
        strikes: [{ from: 980, to: 1040, shape: claw(0, 0), damage: 10, push: 5 }],
        recovery: 860, range: 13, minRange: 4.6, trackUntil: 940, shot: { speed: 15, radius: 0.36 }, parryable: true,
      },
    ],
  },
  /** Un traje de baile sin nadie dentro. Entra girando y sale de un salto. */
  figurin: {
    id: 'figurin', name: 'Figurín', brain: 'acoso', hp: 140, radius: 0.45, height: 1.85, chapter: true, aloof: true,
    anchored: false, immortal: false, guard: 0, ring: [4, 7], walk: 3.4, run: 7.4,
    attacks: [
      {
        id: 'pirueta', name: 'Pirueta', windup: 640,
        strikes: [
          { from: 640, to: 730, shape: claw(2.4, 110), damage: 7, push: 3 },
          { from: 1120, to: 1210, shape: claw(2.6, 110), damage: 10, push: 6 },
        ],
        recovery: 700, range: 3, trackUntil: 1020, lunge: { from: 560, to: 1180, dist: 3 }, parryable: true,
      },
      {
        id: 'salto', name: 'Gran salto', windup: 840, glint: 185,
        strikes: [{ from: 860, to: 1100, shape: claw(1.8, 80), damage: 13, push: 8 }],
        recovery: 820, range: 8, minRange: 3.6, trackUntil: 780, lunge: { from: 840, to: 1080, dist: 7, timed: true }, parryable: true,
      },
    ],
  },
  /** Mueve los decorados desde hace cien funciones. Sacos en los puños. */
  tramoyista: {
    id: 'tramoyista', name: 'Tramoyista', brain: 'acoso', rank: 'élite', hp: 620, radius: 0.9, height: 2.6, chapter: true,
    anchored: false, immortal: false, guard: 170, stubborn: 0.5, mass: 3, steady: 3000, opening: 3200, ring: [3.4, 5], walk: 2.2, run: 5.2,
    attacks: [
      {
        id: 'sacos', name: 'Sacos de arena', windup: 880,
        strikes: [
          { from: 880, to: 990, shape: claw(3.1, 75), damage: 13, push: 6 },
          { from: 1560, to: 1670, shape: claw(3.3, 75), damage: 16, push: 10 },
        ],
        recovery: 880, range: 3.6, trackUntil: 1460, lunge: { from: 800, to: 1620, dist: 3 }, parryable: true,
      },
      {
        id: 'bajada', name: 'Bajada de telón', windup: 1080,
        strikes: [{ from: 1080, to: 1160, shape: { kind: 'arc', radius: 4.2, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 18, push: 9 }],
        recovery: 1050, range: 4, weight: 0.6, trackUntil: 780, shock: 4.2, parryable: false,
      },
    ],
  },
  /**
   * Jefe de Yugen. Dirige y pega a compás: cada ataque es un gesto entero, de los que se leen desde el gallinero. En la segunda fase se
   * lleva el sonido, y los gestos es lo único que queda: son más largos.
   */
  director: {
    id: 'director', name: 'El Director', brain: 'duelo', rank: 'jefe', hp: 5600, radius: 0.85, height: 3.1, chapter: true,
    anchored: false, immortal: false, guard: 240, mass: 4.5, steady: 6000, rooted: true, stubborn: 0.35, opening: 3200, ring: [4, 6.5], walk: 2.6, run: 7,
    attacks: [
      {
        // Uno, dos… y tres.
        id: 'compas', name: 'Compás de tres', windup: 700,
        strikes: [
          { from: 700, to: 790, shape: claw(3.9, 70), damage: 10, push: 3 },
          { from: 1240, to: 1330, shape: claw(3.9, 70), damage: 10, push: 3 },
          { from: 2060, to: 2170, shape: claw(4.3, 65), damage: 18, push: 10 },
        ],
        recovery: 880, range: 4.4, trackUntil: 1940, lunge: { from: 620, to: 2120, dist: 4.4 }, parryable: true,
      },
      {
        id: 'ataca', name: 'Entrada de solista', windup: 960, glint: 185,
        strikes: [{ from: 980, to: 1260, shape: claw(2.4, 60), damage: 18, push: 10 }],
        recovery: 820, range: 15, minRange: 5, trackUntil: 900, lunge: { from: 960, to: 1240, dist: 9.6, timed: true }, parryable: true,
      },
      {
        id: 'barre', name: 'Arco abajo', windup: 860,
        strikes: [{ from: 860, to: 990, shape: claw(5, 105), damage: 16, push: 9 }],
        recovery: 820, range: 5, weight: 0.8, trackUntil: 720, parryable: true,
      },
      {
        id: 'partitura', name: 'Hojas sueltas', windup: 940,
        strikes: [{ from: 940, to: 1000, shape: claw(0, 0), damage: 12, push: 6 }],
        recovery: 760, range: 18, minRange: 6, weight: 0.9, trackUntil: 900, shot: { speed: 14, radius: 0.45, fan: 5, spread: 15 }, parryable: true,
      },
      {
        id: 'tutti', name: 'Tutti', windup: 1150,
        strikes: [{ from: 1150, to: 1240, shape: { kind: 'arc', radius: 4.8, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 20, push: 11 }],
        recovery: 1000, range: 5, weight: 0.7, trackUntil: 780, shock: 4.8, parryable: false,
      },
      {
        // Un calderón: la batuta se queda arriba más de la cuenta.
        id: 'calderon', name: 'Calderón', windup: 1500,
        strikes: [
          { from: 1500, to: 1590, shape: { kind: 'arc', radius: 3, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 17, push: 9 },
          { from: 2400, to: 2490, shape: { kind: 'arc', radius: 3, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 17, push: 9 },
        ],
        recovery: 1000, range: 14, weight: 0.8, trackUntil: 2200, shock: 3, parryable: false, ring: { speed: 9.5, max: 15, damage: 13 }, phase: [2, 2],
      },
      {
        id: 'staccato', name: 'Staccato', windup: 900,
        strikes: [
          { from: 900, to: 980, shape: claw(3.8, 60), damage: 9, push: 2 },
          { from: 1360, to: 1440, shape: claw(3.8, 60), damage: 9, push: 2 },
          { from: 1820, to: 1900, shape: claw(3.8, 60), damage: 9, push: 2 },
          { from: 2560, to: 2670, shape: claw(4.4, 70), damage: 19, push: 11 },
        ],
        recovery: 1100, range: 5, trackUntil: 2440, lunge: { from: 820, to: 2620, dist: 6 }, parryable: true, phase: [2, 2],
      },
    ],
  },
  // --- La mina de Pano ---
  /** Hollín con garras. Se acerca a oscuras; si la lámpara lo pilla de lleno, se queda deslumbrado. */
  tiznado: {
    id: 'tiznado', name: 'Tiznado', brain: 'acoso', hp: 150, radius: 0.5, height: 1.7, chapter: true, lurks: true,
    anchored: false, immortal: false, guard: 0, ring: [4, 7], walk: 3, run: 7,
    attacks: [
      {
        id: 'arañazo', name: 'Arañazo', windup: 620,
        strikes: [{ from: 620, to: 720, shape: claw(2.3, 65), damage: 9, push: 5 }],
        recovery: 640, range: 2.6, trackUntil: 500, lunge: { from: 560, to: 690, dist: 1.4 }, parryable: true,
      },
      {
        id: 'asalto', name: 'De la nada', windup: 820, glint: 185,
        strikes: [{ from: 840, to: 1080, shape: claw(1.7, 80), damage: 13, push: 9 }],
        recovery: 860, range: 7, minRange: 3.4, trackUntil: 760, lunge: { from: 820, to: 1060, dist: 6.4, timed: true }, parryable: true,
      },
    ],
  },
  /** Un montón de piedra que anda. A palazos se tarda; con el grisú, se abre solo. */
  cascajo: {
    id: 'cascajo', name: 'Cascajo', brain: 'acoso', rank: 'élite', hp: 520, radius: 0.95, height: 2.5, chapter: true,
    anchored: false, immortal: false, guard: 180, stubborn: 0.45, mass: 3.4, steady: 3000, opening: 3400, ring: [3.4, 5], walk: 2.1, run: 4.8,
    attacks: [
      {
        id: 'mazo', name: 'Puño de cantera', windup: 860,
        strikes: [{ from: 860, to: 980, shape: claw(3, 70), damage: 16, push: 11 }],
        recovery: 900, range: 3.4, trackUntil: 740, lunge: { from: 780, to: 920, dist: 1.6 }, parryable: true,
      },
      {
        id: 'piedra', name: 'Pedrada', windup: 980,
        strikes: [{ from: 980, to: 1040, shape: claw(0, 0), damage: 12, push: 7 }],
        recovery: 900, range: 15, minRange: 5, trackUntil: 940, shot: { speed: 14, radius: 0.5 }, parryable: true,
      },
      {
        id: 'hundir', name: 'Pisotón', windup: 1050,
        strikes: [{ from: 1050, to: 1130, shape: { kind: 'arc', radius: 4, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 17, push: 9 }],
        recovery: 1000, range: 3.6, weight: 0.6, trackUntil: 760, shock: 4, parryable: false,
      },
    ],
  },
  /**
   * Jefe de Pano. Pega despacio y muy fuerte, y cada tanto se apaga y cambia de sitio: hay que encontrarlo con la lámpara antes de
   * que brote debajo. En la segunda fase se lleva la arena por delante, losa a losa.
   */
  derrumbe: {
    id: 'derrumbe', name: 'El Derrumbe', brain: 'duelo', rank: 'jefe', hp: 4700, radius: 1.45, height: 3.4, chapter: true,
    anchored: false, immortal: false, guard: 260, mass: 6, steady: 6500, rooted: true, stubborn: 0.3, opening: 3300, ring: [4, 6], walk: 2.3, run: 6.2,
    attacks: [
      {
        id: 'zarpazo', name: 'Brazo de galería', windup: 780,
        strikes: [{ from: 780, to: 920, shape: claw(4.4, 80), damage: 16, push: 10 }],
        recovery: 760, range: 5, trackUntil: 660, lunge: { from: 700, to: 860, dist: 1.8 }, parryable: true,
      },
      {
        // Los dos puños juntos se hacen esperar.
        id: 'mazas', name: 'A dos puños', windup: 760,
        strikes: [
          { from: 760, to: 870, shape: claw(4.2, 65), damage: 11, push: 4 },
          { from: 1380, to: 1490, shape: claw(4.2, 65), damage: 11, push: 4 },
          { from: 2240, to: 2370, shape: claw(4.6, 60), damage: 20, push: 11 },
        ],
        recovery: 1000, range: 4.8, trackUntil: 2120, lunge: { from: 680, to: 2300, dist: 4.6 }, parryable: true,
      },
      {
        id: 'arrollar', name: 'Vagoneta sin freno', windup: 1060, glint: 185,
        strikes: [{ from: 1080, to: 1440, shape: claw(2.7, 70), damage: 19, push: 12 }],
        recovery: 900, range: 14, minRange: 5.6, trackUntil: 980, lunge: { from: 1060, to: 1420, dist: 10.5, timed: true }, parryable: true,
      },
      {
        id: 'aplastar', name: 'Techo abajo', windup: 1120,
        strikes: [{ from: 1120, to: 1210, shape: { kind: 'arc', radius: 5.4, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 21, push: 11 }],
        recovery: 1100, range: 5, weight: 0.7, trackUntil: 760, shock: 5.4, parryable: false,
      },
      {
        id: 'cantos', name: 'Cantos rodados', windup: 1000,
        strikes: [{ from: 1000, to: 1060, shape: claw(0, 0), damage: 13, push: 7 }],
        recovery: 820, range: 18, minRange: 6, weight: 0.8, trackUntil: 960, shot: { speed: 14.5, radius: 0.55, fan: 3, spread: 18 }, parryable: true,
      },
      {
        id: 'temblor', name: 'Temblor', windup: 1000,
        strikes: [
          { from: 1000, to: 1080, shape: { kind: 'arc', radius: 2.9, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 17, push: 9 },
          { from: 1840, to: 1920, shape: { kind: 'arc', radius: 2.9, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 17, push: 9 },
        ],
        recovery: 1050, range: 14, weight: 0.8, trackUntil: 1680, shock: 2.9, parryable: false, ring: { speed: 10, max: 15, damage: 13 }, phase: [2, 2],
      },
      {
        // Sale de debajo. No lo elige: es lo que pasa si no se le encuentra a tiempo.
        id: 'brota', name: 'Desde abajo', windup: 1000,
        strikes: [{ from: 1000, to: 1100, shape: { kind: 'arc', radius: 4.4, halfAngle: 180, y0: -0.5, y1: 1.4 }, damage: 22, push: 12 }],
        recovery: 900, range: 0, trackUntil: 0, shock: 4.4, parryable: false, phase: [8, 9],
      },
    ],
  },
  /**
   * Jefa del capítulo de Mario. A cuatro patas: pega bajo y largo, salta desde lejos y barre con la cola. Un ovillo la tumba
   * panza arriba, que es lo que hacen los gatos.
   */
  marquesa: {
    id: 'marquesa', name: 'La Marquesa', brain: 'duelo', rank: 'jefe', hp: 4200, radius: 1.25, height: 2.7, chapter: true, feline: true,
    anchored: false, immortal: false, guard: 240, mass: 5, steady: 6500, rooted: true, stubborn: 0.3, opening: 3600, ring: [4.4, 6.6], walk: 2.7, run: 7.4,
    attacks: [
      {
        id: 'zarpa', name: 'Eso es mío', windup: 640,
        strikes: [{ from: 640, to: 760, shape: claw(4.1, 75), damage: 13, push: 8 }],
        recovery: 640, range: 4.8, trackUntil: 540, lunge: { from: 570, to: 720, dist: 2 }, parryable: true,
      },
      {
        // Izquierda, derecha y con las dos: el tercero se hace esperar.
        id: 'amasar', name: 'Amasar', windup: 660,
        strikes: [
          { from: 660, to: 760, shape: claw(3.9, 65), damage: 9, push: 3 },
          { from: 1150, to: 1250, shape: claw(3.9, 65), damage: 9, push: 3 },
          { from: 1800, to: 1920, shape: claw(4.3, 85), damage: 17, push: 10 },
        ],
        recovery: 860, range: 4.6, trackUntil: 1700, lunge: { from: 600, to: 1860, dist: 5 }, parryable: true,
      },
      {
        id: 'brinco', name: 'Culito, culito y salto', windup: 1000, glint: 185,
        strikes: [{ from: 1020, to: 1320, shape: claw(2.7, 65), damage: 18, push: 11 }],
        recovery: 780, range: 13, minRange: 5.6, trackUntil: 920, lunge: { from: 1000, to: 1280, dist: 9.6, timed: true }, parryable: true,
      },
      {
        id: 'coletazo', name: 'Coletazo', windup: 1000,
        strikes: [{ from: 1000, to: 1090, shape: { kind: 'arc', radius: 5.2, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 19, push: 11 }],
        recovery: 1000, range: 4.8, weight: 0.7, trackUntil: 700, shock: 5.2, parryable: false,
      },
      {
        id: 'bola', name: 'Bola de pelo', windup: 960,
        strikes: [{ from: 960, to: 1020, shape: claw(0, 0), damage: 13, push: 7 }],
        recovery: 760, range: 18, minRange: 6.2, weight: 0.7, trackUntil: 940, shot: { speed: 15, radius: 0.5, fan: 3, spread: 16 }, parryable: true,
      },
      {
        // Las tres de la mañana: de una punta a otra sin motivo.
        id: 'locura', name: 'La hora loca', windup: 760,
        strikes: [
          { from: 760, to: 880, shape: claw(3.1, 65), damage: 11, push: 4 },
          { from: 1340, to: 1460, shape: claw(3.1, 65), damage: 11, push: 4 },
          { from: 1920, to: 2040, shape: claw(3.1, 65), damage: 11, push: 4 },
          { from: 2660, to: 2800, shape: claw(4.2, 90), damage: 19, push: 12 },
        ],
        recovery: 1200, range: 11, weight: 1.2, trackUntil: 2560, lunge: { from: 640, to: 2740, dist: 17 }, parryable: true, phase: [2, 2],
      },
      {
        id: 'lomo', name: 'Lomo erizado', windup: 940,
        strikes: [
          { from: 940, to: 1020, shape: { kind: 'arc', radius: 2.8, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 16, push: 9 },
          { from: 1700, to: 1780, shape: { kind: 'arc', radius: 2.8, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 16, push: 9 },
        ],
        recovery: 980, range: 14, weight: 0.8, trackUntil: 1540, shock: 2.8, parryable: false, ring: { speed: 10.5, max: 16, damage: 13 }, phase: [2, 2],
      },
    ],
  },

  // --- «La última ronda»: cinco duelos, cada uno a su manera, y el Oni de Ina. Nadie tiene prisa: machacarles la guardia no sirve.
  /** Vigila de noche con una pértiga de encender faroles. Lento y muy largo. */
  sereno: {
    id: 'sereno', name: 'El Sereno', brain: 'duelo', rank: 'élite', hp: 2500, radius: 0.6, height: 2.3, chapter: true, rooted: true, steady: 2600,
    anchored: false, immortal: false, guard: 150, stubborn: 0.22, opening: 2300, ring: [4, 5.6], walk: 1.7, run: 4.2,
    attacks: [
      {
        id: 'pertiga', name: 'Las once', windup: 1200,
        strikes: [{ from: 1200, to: 1300, shape: { kind: 'box', half: [0.7, 1.4, 2.7], offset: [0, 1, 2.7] }, damage: 16, push: 8 }],
        recovery: 1000, range: 5, trackUntil: 1060, parryable: true,
      },
      {
        id: 'ronda', name: 'La ronda', windup: 1000,
        strikes: [{ from: 1000, to: 1110, shape: claw(4.6, 100), damage: 11, push: 6 }, { from: 1760, to: 1870, shape: claw(4.8, 110), damage: 13, push: 8 }],
        recovery: 950, range: 4.6, weight: 0.8, trackUntil: 1600, lunge: { from: 1500, to: 1800, dist: 2.2 }, parryable: true,
      },
      {
        id: 'chuzo', name: 'Chuzo', windup: 1050,
        strikes: [{ from: 1050, to: 1180, shape: { kind: 'box', half: [0.6, 1.2, 2.6], offset: [0, 1, 2.6] }, damage: 15, push: 9 }],
        recovery: 900, range: 8.5, minRange: 4.4, trackUntil: 900, lunge: { from: 920, to: 1140, dist: 4.4 }, parryable: true,
      },
    ],
  },
  /** Una línea recta con capa. No descansa entre golpe y golpe. */
  esgrimista: {
    id: 'esgrimista', name: 'La Esgrimista', brain: 'duelo', rank: 'élite', hp: 2400, radius: 0.45, height: 1.95, chapter: true, rooted: true, steady: 2600,
    anchored: false, immortal: false, guard: 110, stubborn: 0.25, opening: 2100, ring: [3.4, 4.8], walk: 3.4, run: 7.8,
    attacks: [
      {
        id: 'estocada', name: 'Estocada', windup: 580,
        strikes: [{ from: 580, to: 660, shape: { kind: 'box', half: [0.5, 1.2, 1.7], offset: [0, 1, 1.7] }, damage: 10, push: 4 }],
        recovery: 640, range: 4.2, weight: 0.8, trackUntil: 500, lunge: { from: 500, to: 640, dist: 2.6 }, parryable: true,
      },
      {
        id: 'doblete', name: 'Uno, dos', windup: 600,
        strikes: [{ from: 600, to: 670, shape: claw(2.9, 55), damage: 8, push: 2 }, { from: 1060, to: 1130, shape: claw(3.1, 50), damage: 10, push: 5 }],
        recovery: 660, range: 3.8, trackUntil: 980, lunge: { from: 520, to: 1090, dist: 3.4 }, parryable: true,
      },
      {
        id: 'triplete', name: 'Uno, dos y tres', windup: 600,
        strikes: [{ from: 600, to: 670, shape: claw(2.9, 55), damage: 7, push: 2 }, { from: 1060, to: 1130, shape: claw(2.9, 55), damage: 7, push: 2 }, { from: 1640, to: 1730, shape: claw(3.3, 45), damage: 13, push: 7 }],
        recovery: 800, range: 3.8, weight: 0.8, trackUntil: 1540, lunge: { from: 520, to: 1680, dist: 5 }, parryable: true,
      },
      {
        id: 'fondo', name: 'A fondo', windup: 820, glint: 185,
        strikes: [{ from: 840, to: 1080, shape: { kind: 'box', half: [0.55, 1.2, 1.4], offset: [0, 1, 1.2] }, damage: 14, push: 8 }],
        recovery: 900, range: 10, minRange: 4.4, trackUntil: 760, lunge: { from: 820, to: 1060, dist: 8.4, timed: true }, parryable: true,
      },
    ],
  },
  /** Reparte desde lejos. Sus cartas, devueltas, le deshacen la guardia. */
  crupier: {
    id: 'crupier', name: 'El Crupier', brain: 'duelo', rank: 'élite', hp: 2100, radius: 0.5, height: 2.05, chapter: true, rooted: true, steady: 2600, aloof: true, waxen: true,
    anchored: false, immortal: false, guard: 100, stubborn: 0.25, opening: 2300, ring: [6.5, 9], walk: 2.8, run: 6.6,
    attacks: [
      {
        id: 'reparto', name: 'Reparto', windup: 760,
        strikes: [{ from: 760, to: 820, shape: claw(0, 0), damage: 8, push: 3 }, { from: 1200, to: 1260, shape: claw(0, 0), damage: 8, push: 3 }, { from: 1640, to: 1700, shape: claw(0, 0), damage: 10, push: 4 }],
        recovery: 800, range: 18, minRange: 3, trackUntil: 1640, shot: { speed: 16, radius: 0.34 }, parryable: true,
      },
      {
        id: 'color', name: 'Escalera de color', windup: 940,
        strikes: [{ from: 940, to: 1000, shape: claw(0, 0), damage: 9, push: 4 }],
        recovery: 860, range: 18, minRange: 3, trackUntil: 880, shot: { speed: 14.5, radius: 0.36, fan: 5, spread: 13 }, parryable: true,
      },
      {
        id: 'corte', name: 'Corte de baraja', windup: 640,
        strikes: [{ from: 640, to: 730, shape: claw(2.9, 80), damage: 11, push: 8 }],
        recovery: 760, range: 3.4, trackUntil: 560, parryable: true,
      },
      {
        id: 'farol', name: 'Todo al rojo', windup: 1000,
        strikes: [{ from: 1000, to: 1100, shape: { kind: 'arc', radius: 3.6, halfAngle: 180, y0: -0.5, y1: 0.9 }, damage: 14, push: 9 }],
        recovery: 900, range: 3.4, weight: 0.6, trackUntil: 700, shock: 3.6, parryable: false,
      },
    ],
  },
  /** Un armario con uniforme y una puerta por escudo. Solo se descubre para pegar. */
  portero: {
    id: 'portero', name: 'El Portero', brain: 'duelo', rank: 'élite', hp: 2600, radius: 0.8, height: 2.5, chapter: true, rooted: true, steady: 2800, frontal: true,
    anchored: false, immortal: false, guard: 300, stubborn: 0.25, opening: 2800, ring: [3.2, 4.6], walk: 2, run: 5,
    attacks: [
      {
        id: 'empellon', name: 'Reservado', windup: 780,
        strikes: [{ from: 780, to: 880, shape: claw(3, 65), damage: 12, push: 12 }],
        recovery: 900, range: 3.4, trackUntil: 660, lunge: { from: 680, to: 840, dist: 2 }, parryable: true,
      },
      {
        id: 'portazo', name: 'Portazo', windup: 1120,
        strikes: [{ from: 1120, to: 1220, shape: { kind: 'arc', radius: 4.4, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 18, push: 10 }],
        recovery: 1100, range: 4, weight: 0.7, trackUntil: 760, shock: 4.4, parryable: false,
      },
      {
        id: 'placaje', name: 'Hoy no', windup: 900, glint: 185,
        strikes: [{ from: 920, to: 1190, shape: claw(2.1, 90), damage: 16, push: 13 }],
        recovery: 1100, range: 11, minRange: 4.4, trackUntil: 800, lunge: { from: 900, to: 1170, dist: 8.6, timed: true }, parryable: true,
      },
      {
        id: 'nombre', name: 'Nombre y apellido', windup: 760,
        strikes: [{ from: 760, to: 850, shape: claw(2.9, 70), damage: 9, push: 4 }, { from: 1290, to: 1390, shape: claw(3.2, 70), damage: 13, push: 11 }],
        recovery: 900, range: 3.4, trackUntil: 1180, lunge: { from: 1180, to: 1340, dist: 2 }, parryable: true,
      },
    ],
  },
  /** Miente con el cuerpo. El destello, no. */
  sombra: {
    id: 'sombra', name: 'La Sombra', brain: 'duelo', rank: 'élite', hp: 2500, radius: 0.45, height: 1.8, chapter: true, rooted: true, steady: 2600,
    anchored: false, immortal: false, guard: 110, stubborn: 0.25, opening: 2100, ring: [3.4, 5], walk: 3.6, run: 7.6,
    attacks: [
      {
        // No llega a darlo: se corta antes del destello (`ronda.ts`).
        id: 'amago', name: 'Mentira', windup: 900,
        strikes: [{ from: 900, to: 980, shape: claw(3, 70), damage: 10, push: 5 }],
        recovery: 700, range: 5.4, weight: 1.5, trackUntil: 460, parryable: true,
      },
      {
        id: 'tajo', name: 'Verdad', windup: 620,
        strikes: [{ from: 620, to: 700, shape: claw(3.1, 75), damage: 12, push: 6 }],
        recovery: 760, range: 5.4, weight: 0.7, trackUntil: 560, lunge: { from: 520, to: 670, dist: 3 }, parryable: true,
      },
      {
        id: 'verdades', name: 'Verdad a medias', windup: 700,
        strikes: [{ from: 700, to: 780, shape: claw(3, 75), damage: 9, push: 3 }, { from: 1440, to: 1520, shape: claw(3.3, 90), damage: 14, push: 8 }],
        recovery: 820, range: 3.8, weight: 0.8, trackUntil: 1360, lunge: { from: 1360, to: 1480, dist: 2.6 }, parryable: true,
      },
      {
        id: 'espalda', name: 'Por la espalda', windup: 860, glint: 185,
        strikes: [{ from: 880, to: 1110, shape: claw(2, 85), damage: 14, push: 8 }],
        recovery: 860, range: 10, minRange: 4.8, trackUntil: 800, lunge: { from: 860, to: 1090, dist: 8, timed: true }, parryable: true,
      },
    ],
  },
  /** Lo que Ina lleva a la espalda, delante. En la primera fase, dos brazos; en la segunda, los cuatro. */
  oni: {
    id: 'oni', name: 'El Oni', brain: 'duelo', rank: 'jefe', hp: 7000, radius: 0.95, height: 3.3, chapter: true, rooted: true, steady: 2600,
    anchored: false, immortal: false, guard: 260, stubborn: 0.35, opening: 2900, ring: [3.8, 5.6], walk: 2.6, run: 7,
    attacks: [
      {
        id: 'tres', name: 'Primera, segunda, tercera', windup: 660,
        strikes: [{ from: 660, to: 740, shape: claw(4.2, 80), damage: 9, push: 3 }, { from: 1120, to: 1200, shape: claw(4.2, 80), damage: 9, push: 3 }, { from: 1640, to: 1740, shape: claw(4.6, 100), damage: 15, push: 9 }],
        recovery: 900, range: 4.6, trackUntil: 1540, lunge: { from: 560, to: 1690, dist: 4.4 }, parryable: true, phase: [1, 1],
      },
      {
        id: 'linea', name: 'Línea recta', windup: 860, glint: 185,
        strikes: [{ from: 880, to: 1120, shape: { kind: 'box', half: [0.9, 1.6, 1.8], offset: [0, 1.4, 1.4] }, damage: 15, push: 9 }],
        recovery: 940, range: 12, minRange: 3.4, trackUntil: 800, lunge: { from: 860, to: 1100, dist: 8.5, timed: true }, parryable: true, phase: [1, 1],
      },
      {
        id: 'tiro', name: 'Una, y otra', windup: 900,
        strikes: [{ from: 900, to: 960, shape: claw(0, 0), damage: 10, push: 4 }, { from: 1380, to: 1440, shape: claw(0, 0), damage: 10, push: 4 }],
        recovery: 800, range: 18, minRange: 4, weight: 0.8, trackUntil: 1380, shot: { speed: 17, radius: 0.4 }, parryable: true, phase: [1, 1],
      },
      {
        id: 'caida', name: 'Caída vertical', windup: 1000,
        strikes: [{ from: 1180, to: 1280, shape: { kind: 'arc', radius: 3.8, halfAngle: 180, y0: -0.5, y1: 0.9 }, damage: 17, push: 9 }],
        recovery: 1000, range: 11, minRange: 1.5, weight: 0.6, trackUntil: 1000, lunge: { from: 860, to: 1180, dist: 8, timed: true }, shock: 3.8, parryable: false, phase: [1, 1],
      },
      {
        id: 'silencio', name: 'Corte ajeno', windup: 1700,
        strikes: [{ from: 1700, to: 1800, shape: { kind: 'box', half: [1.2, 1.6, 5.5], offset: [0, 1.2, 5.5] }, damage: 22, push: 12 }],
        recovery: 1200, range: 11, weight: 0.3, trackUntil: 1560, parryable: true,
      },
      {
        id: 'cinco', name: 'Cuatro brazos', windup: 640,
        strikes: [
          { from: 640, to: 710, shape: claw(4.2, 80), damage: 7, push: 2 }, { from: 1090, to: 1160, shape: claw(4.2, 80), damage: 7, push: 2 }, { from: 1540, to: 1610, shape: claw(4.2, 80), damage: 7, push: 2 },
          { from: 1990, to: 2060, shape: claw(4.2, 80), damage: 7, push: 2 }, { from: 2600, to: 2700, shape: claw(4.8, 110), damage: 16, push: 10 },
        ],
        recovery: 1050, range: 4.6, trackUntil: 2500, lunge: { from: 560, to: 2650, dist: 7 }, parryable: true, phase: [2, 2],
      },
      {
        id: 'doslineas', name: 'Dos líneas', windup: 840, glint: 185,
        strikes: [{ from: 860, to: 1100, shape: { kind: 'box', half: [0.9, 1.6, 1.8], offset: [0, 1.4, 1.4] }, damage: 13, push: 6 }, { from: 1760, to: 1860, shape: claw(5, 120), damage: 15, push: 10 }],
        recovery: 980, range: 12, minRange: 3.4, trackUntil: 780, lunge: { from: 840, to: 1080, dist: 8.5, timed: true }, parryable: true, phase: [2, 2],
      },
      {
        id: 'abanico', name: 'Abanico', windup: 900,
        strikes: [{ from: 900, to: 960, shape: claw(0, 0), damage: 9, push: 4 }, { from: 1500, to: 1560, shape: claw(0, 0), damage: 9, push: 4 }],
        recovery: 900, range: 18, minRange: 4, weight: 0.8, trackUntil: 1500, shot: { speed: 16, radius: 0.4, fan: 3, spread: 15 }, parryable: true, phase: [2, 2],
      },
      {
        id: 'tormenta', name: 'A tierra', windup: 1050,
        strikes: [{ from: 1240, to: 1340, shape: { kind: 'arc', radius: 4.2, halfAngle: 180, y0: -0.5, y1: 0.9 }, damage: 17, push: 10 }],
        recovery: 1100, range: 11, minRange: 1.5, weight: 0.7, trackUntil: 1050, lunge: { from: 900, to: 1240, dist: 8, timed: true }, shock: 4.2, parryable: false, ring: { speed: 9, max: 12, damage: 11 }, phase: [2, 2],
      },
    ],
  },
  // --- La noche de la Campana ---
  /** Un trozo de Campana suelto. Corta, corre y no para quieto. */
  esquirla: {
    id: 'esquirla', name: 'Esquirla', brain: 'acoso', hp: 130, radius: 0.42, height: 1.75, chapter: true,
    anchored: false, immortal: false, guard: 0, ring: [4, 7], walk: 3.6, run: 9,
    attacks: [
      {
        id: 'tajo', name: 'Filo de bronce', windup: 560,
        strikes: [{ from: 560, to: 640, shape: claw(2.4, 70), damage: 8, push: 4 }],
        recovery: 520, range: 2.7, trackUntil: 440, lunge: { from: 500, to: 620, dist: 1.6 }, parryable: true,
      },
      {
        id: 'punzada', name: 'De punta', windup: 700, glint: 185,
        strikes: [{ from: 720, to: 960, shape: claw(1.6, 70), damage: 11, push: 7 }],
        recovery: 780, range: 9, minRange: 3.4, trackUntil: 640, lunge: { from: 700, to: 940, dist: 7.6, timed: true }, parryable: true,
      },
    ],
  },
  /** Sopla gotas de bronce fundido, de cinco en cinco. */
  fuelle: {
    id: 'fuelle', name: 'Fuelle', brain: 'acoso', rank: 'élite', hp: 300, radius: 0.65, height: 2, chapter: true, ranged: true,
    anchored: false, immortal: false, guard: 0, mass: 1.6, ring: [8, 12], walk: 2.2, run: 5,
    attacks: [
      {
        id: 'gotas', name: 'Colada', windup: 940,
        strikes: [{ from: 940, to: 1000, shape: claw(0, 0), damage: 9, push: 5 }],
        recovery: 1300, range: 17, minRange: 3.6, trackUntil: 900, shot: { speed: 15, radius: 0.34, fan: 5, spread: 11 }, parryable: true,
      },
      {
        id: 'soplo', name: 'Resoplido', windup: 780,
        strikes: [{ from: 780, to: 900, shape: claw(3, 70), damage: 7, push: 13 }],
        recovery: 900, range: 3.2, trackUntil: 660, parryable: false,
      },
    ],
  },
  /** Donde se forjó todo. Mientras suena, no le duele. */
  yunque: {
    id: 'yunque', name: 'Yunque', brain: 'acoso', rank: 'élite', hp: 620, radius: 0.95, height: 2.5, chapter: true, hollow: true,
    anchored: false, immortal: false, guard: 160, stubborn: 0.7, mass: 3.6, steady: 3000, opening: 3400, ring: [3.4, 5], walk: 2, run: 4.6,
    attacks: [
      {
        id: 'martillo', name: 'Al rojo', windup: 880,
        strikes: [{ from: 880, to: 1000, shape: claw(3.1, 65), damage: 15, push: 10 }],
        recovery: 900, range: 3.5, trackUntil: 760, lunge: { from: 800, to: 940, dist: 1.8 }, parryable: true,
      },
      {
        id: 'repicar', name: 'Tres por cuatro', windup: 820,
        strikes: [
          { from: 820, to: 900, shape: claw(2.9, 65), damage: 8, push: 3 }, { from: 1320, to: 1400, shape: claw(2.9, 65), damage: 8, push: 3 }, { from: 1980, to: 2080, shape: claw(3.3, 65), damage: 14, push: 9 },
        ],
        recovery: 1000, range: 3.3, weight: 0.7, trackUntil: 1860, lunge: { from: 740, to: 2030, dist: 3.4 }, parryable: true,
      },
      {
        id: 'caer', name: 'A plomo', windup: 1100,
        strikes: [{ from: 1100, to: 1180, shape: { kind: 'arc', radius: 4, halfAngle: 180, y0: -0.5, y1: 0.8 }, damage: 16, push: 9 }],
        recovery: 1050, range: 3.8, weight: 0.6, trackUntil: 760, shock: 4, parryable: false,
      },
    ],
  },
  /**
   * Jefa de la Tañedora. Una mano de bronce del tamaño de una casa: palmada, revés, puño, y un dedo que señala. En la segunda fase
   * chasquea los dedos y el tiempo es suyo: siembra el aire de gotas y las suelta todas a la vez.
   */
  mano: {
    id: 'mano', name: 'La Mano que Tañó', brain: 'duelo', rank: 'jefe', hp: 6800, radius: 1.5, height: 4.2, chapter: true, rooted: true, waxen: true,
    anchored: false, immortal: false, guard: 280, mass: 6, steady: 5000, stubborn: 0.35, opening: 3000, ring: [4.4, 6.6], walk: 2.6, run: 7,
    attacks: [
      {
        id: 'palmada', name: 'Palmada', windup: 1050,
        strikes: [{ from: 1050, to: 1150, shape: { kind: 'arc', radius: 4.8, halfAngle: 180, y0: -0.5, y1: 0.9 }, damage: 18, push: 10 }],
        recovery: 1100, range: 6.5, trackUntil: 820, lunge: { from: 700, to: 1050, dist: 3.4 }, shock: 4.8, parryable: false,
      },
      {
        id: 'reves', name: 'Revés', windup: 780,
        strikes: [{ from: 780, to: 900, shape: claw(5, 85), damage: 13, push: 7 }, { from: 1400, to: 1520, shape: claw(5.2, 95), damage: 15, push: 11 }],
        recovery: 950, range: 5.4, trackUntil: 1280, lunge: { from: 700, to: 1460, dist: 3.6 }, parryable: true,
      },
      {
        id: 'puno', name: 'A puño cerrado', windup: 860,
        strikes: [{ from: 860, to: 960, shape: claw(4.4, 60), damage: 12, push: 4 }, { from: 1480, to: 1580, shape: claw(4.4, 60), damage: 12, push: 4 }, { from: 2320, to: 2440, shape: claw(4.8, 60), damage: 19, push: 12 }],
        recovery: 1100, range: 5, weight: 0.8, trackUntil: 2180, lunge: { from: 780, to: 2380, dist: 5 }, parryable: true,
      },
      {
        id: 'indice', name: 'Señalar', windup: 1000, glint: 185,
        strikes: [{ from: 1020, to: 1340, shape: { kind: 'box', half: [1, 1.7, 1.6], offset: [0, 1.5, 1.6] }, damage: 17, push: 11 }],
        recovery: 1000, range: 15, minRange: 5.6, trackUntil: 920, lunge: { from: 1000, to: 1320, dist: 10.6, timed: true }, parryable: true,
      },
      {
        id: 'sacude', name: 'Sacudirse el bronce', windup: 900,
        strikes: [{ from: 900, to: 960, shape: claw(0, 0), damage: 10, push: 5 }, { from: 1560, to: 1620, shape: claw(0, 0), damage: 10, push: 5 }],
        recovery: 900, range: 20, minRange: 5.4, weight: 0.8, trackUntil: 1540, shot: { speed: 15, radius: 0.36, fan: 3, spread: 16 }, parryable: true,
      },
      {
        // Si llega, no pega: coge.
        id: 'agarra', name: 'Cerrar los dedos', windup: 1050,
        strikes: [{ from: 1050, to: 1230, shape: claw(3.4, 45), damage: 5, push: 0 }],
        recovery: 2100, range: 8, minRange: 2.6, weight: 0.6, trackUntil: 960, lunge: { from: 980, to: 1200, dist: 4.4, timed: true }, parryable: false,
      },
      {
        id: 'chasquido', name: 'Chasquido', windup: 1000,
        strikes: [{ from: 1000, to: 1040, shape: claw(0, 0), damage: 0, push: 0 }],
        recovery: 260, range: 20, weight: 1.1, trackUntil: 1000, parryable: false, phase: [2, 2],
      },
      {
        // Solo con el tiempo en su mano: lo que tira se queda en el aire, apuntando.
        id: 'siembra', name: 'Siembra', windup: 520,
        strikes: [{ from: 520, to: 560, shape: claw(0, 0), damage: 10, push: 6 }, { from: 1040, to: 1080, shape: claw(0, 0), damage: 10, push: 6 }],
        recovery: 360, range: 40, trackUntil: 1060, shot: { speed: 15, radius: 0.36, fan: 5, spread: 14 }, parryable: true, phase: [8, 9],
      },
      {
        id: 'campanada', name: 'La hora que no existe', windup: 1200,
        strikes: [
          { from: 1200, to: 1290, shape: { kind: 'arc', radius: 4.4, halfAngle: 180, y0: -0.5, y1: 0.9 }, damage: 17, push: 9 },
          { from: 2000, to: 2090, shape: { kind: 'arc', radius: 4.4, halfAngle: 180, y0: -0.5, y1: 0.9 }, damage: 17, push: 9 },
        ],
        recovery: 1200, range: 14, weight: 0.8, trackUntil: 1800, shock: 4.4, parryable: false, ring: { speed: 10, max: 16, damage: 12 }, phase: [2, 2],
      },
    ],
  },
};

export const enemyAttackLength = (a: EnemyAttackDef): number =>
  (a.strikes[a.strikes.length - 1]?.to ?? a.windup) + a.recovery;
