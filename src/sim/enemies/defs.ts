import type { HitShape } from '../combat/types';

export type EnemyId = 'pabilo' | 'muneco' | 'muneco_blindado' | 'metronomo' | 'campanilla';

export interface EnemyAttackDef {
  id: string;
  name: string;
  /** Pose de anuncio. El destello sale `GLINT_MS` antes del primer golpe. */
  windup: number;
  /** Tiempos desde el inicio del ataque. */
  strikes: readonly { from: number; to: number; shape: HitShape; damage: number; push: number }[];
  recovery: number;
  /** Distancia máxima al jugador para empezarlo. */
  range: number;
  /** Deja de girar hacia el jugador en este ms: a partir de ahí se puede rodear. */
  trackUntil: number;
  lunge?: { from: number; to: number; dist: number };
  parryable: boolean;
}

export type Brain = 'acoso' | 'muneco' | 'metronomo' | 'campana';

export interface EnemyDef {
  id: EnemyId;
  name: string;
  brain: Brain;
  hp: number;
  radius: number;
  height: number;
  /** No se desplaza ni despega. */
  anchored: boolean;
  /** Nunca baja de 1 de vida y se recompone al dejar de golpearlo. */
  immortal: boolean;
  /** Guardia que hay que romper para poder lanzarlo. 0 = ligero. */
  guard: number;
  walk: number;
  run: number;
  attacks: readonly EnemyAttackDef[];
}

/** Antelación del destello «ahora»: tiempo cómodo de reacción para esquivar o parar. */
export const GLINT_MS = 260;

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
        windup: 560,
        strikes: [{ from: 560, to: 660, shape: claw(2.3, 65), damage: 9, push: 6 }],
        recovery: 620,
        range: 2.6,
        trackUntil: 440,
        lunge: { from: 500, to: 620, dist: 1.3 },
        parryable: true,
      },
      {
        id: 'doble',
        name: 'Doble toque',
        windup: 620,
        strikes: [
          { from: 620, to: 700, shape: claw(2.2, 65), damage: 7, push: 3 },
          { from: 1000, to: 1090, shape: claw(2.4, 75), damage: 10, push: 7 },
        ],
        recovery: 680,
        range: 2.5,
        trackUntil: 900,
        lunge: { from: 560, to: 1060, dist: 2.2 },
        parryable: true,
      },
      {
        id: 'abalanzo',
        name: 'Abalanzo',
        windup: 740,
        strikes: [{ from: 760, to: 1000, shape: claw(1.6, 80), damage: 12, push: 9 }],
        recovery: 780,
        range: 6.5,
        trackUntil: 640,
        lunge: { from: 740, to: 980, dist: 6 },
        parryable: true,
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
};

export const enemyAttackLength = (a: EnemyAttackDef): number =>
  (a.strikes[a.strikes.length - 1]?.to ?? a.windup) + a.recovery;
