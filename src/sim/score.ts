import { ticks } from '../core/time';
import type { Difficulty } from './combat/damage';
import { ENEMIES, type EnemyId } from './enemies/defs';
import type { Power } from './combat/types';
import type { SimEvent } from './events';

/** De dónde sale cada punto. Los valores, todos aquí: ajustar la puntuación es cambiar números. */
export const LINES = ['enemigos', 'estilo', 'paradas', 'perfectas', 'limpias', 'secretos', 'jefes'] as const;
export type Line = (typeof LINES)[number];

export const SCORE = {
  /** Quien no esté aquí no puntúa: muñecos y campanas. */
  kill: { pabilo: 20, polilla: 28, goteron: 32, celador: 55, sacristan: 170, campanero: 2000, madre: 2000 } as Partial<Record<EnemyId, number>>,
  /** Lo que vale un ataque que conecta, si está fresco. Dar a varios a la vez suma `extra` por cada uno, hasta `crowd`. */
  hit: { ligero: 16, pesado: 28, devastador: 60 } as Record<Power, number>,
  extra: 0.15,
  crowd: 6,
  /** Repetirse vale cada vez menos: `repeat` elevado a las veces que está entre los últimos `memory` ataques. */
  repeat: 0.55,
  memory: 10,
  /** Rematar al jefe de una región. */
  boss: 2000,
  parry: 120,
  perfect: 90,
  /** Oleada sin un rasguño: esto más `cleanWave` por el número de la oleada. No se multiplica. */
  clean: 900,
  cleanWave: 160,
  /** Eco de la historia escuchado por primera vez. No se multiplica. */
  secret: 750,
  /** Según el rango de Resonancia, del silencio a Gloria. */
  resonance: [1, 1.5, 2, 3, 4, 5],
  difficulty: { historia: 0.5, normal: 1, frenesi: 1.5 } as Record<Difficulty, number>,
  /** Un combo se corta tras este tiempo sin pegar, en ms, o al recibir un golpe. */
  combo: 2400,
} as const;

export interface Stats {
  /** En ticks de juego: ni la pausa ni los menús. */
  time: number;
  combo: number;
  rank: number;
  hurt: number;
  deaths: number;
}
/** Lo que lleva hecho una sesión, en datos: se guarda y se suma tal cual. */
export interface Sheet {
  points: Record<Line, number>;
  count: Record<Line, number>;
  stats: Stats;
}
const zero = (): Record<Line, number> => ({ enemigos: 0, estilo: 0, paradas: 0, perfectas: 0, limpias: 0, secretos: 0, jefes: 0 });
export const newSheet = (): Sheet => ({ points: zero(), count: zero(), stats: { time: 0, combo: 0, rank: 0, hurt: 0, deaths: 0 } });
export const totalOf = (s: Sheet): number => LINES.reduce((n, k) => n + Math.round(s.points[k]), 0);
/** Dos sesiones en una: los puntos se suman, y de combo y rango queda el mejor. */
export function addSheets(a: Sheet, b: Sheet): Sheet {
  const out = newSheet();
  for (const k of LINES) {
    out.points[k] = a.points[k] + b.points[k];
    out.count[k] = a.count[k] + b.count[k];
  }
  const [x, y] = [a.stats, b.stats];
  out.stats = { time: x.time + y.time, combo: Math.max(x.combo, y.combo), rank: Math.max(x.rank, y.rank), hurt: x.hurt + y.hurt, deaths: x.deaths + y.deaths };
  return out;
}
/** Una hoja leída de fuera: lo que falte o no sea un número vale cero. */
export function repairSheet(raw: unknown): Sheet {
  const out = newSheet();
  const from = (raw ?? {}) as Partial<Record<keyof Sheet, Record<string, unknown>>>;
  for (const part of ['points', 'count', 'stats'] as const) {
    const into = out[part] as unknown as Record<string, number>;
    for (const k of Object.keys(into)) {
      const n = from[part]?.[k];
      if (typeof n === 'number' && Number.isFinite(n) && n >= 0) into[k] = n;
    }
  }
  return out;
}

/** Notas, de peor a mejor. */
export const GRADES = ['Muda', 'Rajada', 'Clara', 'Limpia', 'Solemne', 'Magistral'] as const;
/** Puntos por minuto que pide cada nota desde la segunda. Cada muerte baja un escalón, hasta dos. */
export const GRADE = { mundo: [800, 2000, 4000, 7000, 11000], campana: [2500, 6500, 11000, 17000, 25000], capitulo: [800, 2000, 4000, 7000, 11000], deaths: 1, deathsMax: 2 } as const;
export function gradeOf(s: Sheet, kind: 'mundo' | 'campana' | 'capitulo'): number {
  const minutes = Math.max(0.5, s.stats.time / 3600);
  const pace = totalOf(s) / minutes;
  const base = GRADE[kind].filter((n) => pace >= n).length;
  return Math.max(0, base - (kind !== 'campana' ? Math.min(GRADE.deathsMax, s.stats.deaths * GRADE.deaths) : 0));
}

const COMBO = ticks(SCORE.combo);

/** Escucha la simulación y apunta. No la toca: con ella o sin ella, el combate es el mismo. */
export class Tally {
  private recent: string[] = [];
  /** Cuántos ha alcanzado ya cada ataque desde que se lanzó, y lo fresco que estaba. */
  private readonly live = new Map<string, { n: number; fresh: number }>();
  private chain = 0;
  private idle = 0;

  constructor(readonly sheet: Sheet, private readonly rank: () => number, public factor = 1) {}

  get total(): number {
    return totalOf(this.sheet);
  }
  get multiplier(): number {
    return SCORE.resonance[this.rank()] ?? 1;
  }

  private add(line: Line, points: number, raw = false): void {
    this.sheet.points[line] += points * this.factor * (raw ? 1 : this.multiplier);
    this.sheet.count[line]++;
  }
  /** Cuánto vale un ataque si se usara ahora, y queda apuntado. */
  private note(id: string): number {
    const f = SCORE.repeat ** this.recent.filter((r) => r === id).length;
    this.recent.push(id);
    if (this.recent.length > SCORE.memory) this.recent.shift();
    return f;
  }

  tick(): void {
    const { stats } = this.sheet;
    stats.time++;
    stats.rank = Math.max(stats.rank, this.rank());
    if (this.chain && ++this.idle > COMBO) this.chain = 0;
  }

  hear(e: SimEvent): void {
    const { stats } = this.sheet;
    switch (e.type) {
      case 'swing':
        this.live.delete(e.attack);
        break;
      case 'hit': {
        this.idle = 0;
        stats.combo = Math.max(stats.combo, ++this.chain);
        if (!e.attack) break;
        let l = this.live.get(e.attack);
        const first = !l;
        if (!l) this.live.set(e.attack, (l = { n: 0, fresh: this.note(e.attack) }));
        if (l.n++ >= SCORE.crowd) break;
        const points = SCORE.hit[e.power] * l.fresh * (first ? 1 : SCORE.extra);
        this.sheet.points.estilo += points * this.factor * this.multiplier;
        if (first) this.sheet.count.estilo++;
        break;
      }
      case 'death': {
        const worth = SCORE.kill[e.kind];
        if (worth) this.add(ENEMIES[e.kind].rank === 'jefe' ? 'jefes' : 'enemigos', worth);
        break;
      }
      // El jefe de una región no cae como los demás: se le remata.
      case 'finale':
        this.add('jefes', SCORE.boss);
        break;
      case 'parry':
        this.add('paradas', SCORE.parry);
        break;
      case 'perfect':
        this.add('perfectas', SCORE.perfect);
        break;
      case 'endlessClear':
        if (e.clean) this.add('limpias', SCORE.clean + SCORE.cleanWave * e.wave, true);
        break;
      case 'echoHeard':
        this.add('secretos', SCORE.secret, true);
        break;
      case 'playerHit':
        stats.hurt += e.damage;
        this.chain = 0;
        break;
      case 'playerDeath':
        stats.deaths++;
        break;
      default:
    }
  }
}
