import type { WeaponId } from '../sim/combat/types';
import { attackById, isFinisher } from '../sim/combat/arsenal';
import type { EnemyId } from '../sim/enemies/defs';
import type { LayerName } from './layers';

/** Cuánto pega. Tienen que distinguirse con los ojos cerrados: `tests/sonido.test.ts` lo mide. */
export type Force = 'ligero' | 'pesado' | 'remate' | 'definitiva';
export const FORCES: readonly Force[] = ['ligero', 'pesado', 'remate', 'definitiva'];
/** Contra qué. */
export const MATERIALS = ['bronce', 'cera', 'tela', 'piedra', 'escudo'] as const;
export type Material = (typeof MATERIALS)[number];

/** Una capa de un golpe. */
export interface Part {
  layer: LayerName;
  gain: number;
  rate: number;
  delay?: number;
}
type Struck = Exclude<Force, 'definitiva'>;
/** Cómo suena un arma. De aquí salen las cuatro capas: aire, impacto, material y cola. */
export interface BlowVoice {
  air: Record<Struck, Part>;
  body: Record<Struck, Part>;
  /** Cuánto se oye el material, y cuánto baja de tono con la fuerza. */
  stuff: number;
  tail: Partial<Record<Struck, Part>>;
}

const part = (layer: LayerName, gain = 1, rate = 1): Part => ({ layer, gain, rate });

/** De qué está hecho cada uno. Con la guardia puesta, lo que suena es el escudo. */
const MADE_OF: Record<EnemyId, Material> = {
  pabilo: 'cera', goteron: 'cera', madre: 'cera', celador: 'bronce', campanero: 'bronce', sacristan: 'tela', polilla: 'tela',
  muneco: 'tela', muneco_blindado: 'bronce', metronomo: 'bronce', campanilla: 'bronce',
};
/** Estos llevan la piedra puesta: suenan a ella den a quien den. */
const OWN: Readonly<Record<string, Material>> = { ph1: 'piedra' };

export const materialOf = (kind: EnemyId | undefined, guarded: boolean, attack?: string): Material =>
  (attack && OWN[attack]) || (guarded ? 'escudo' : kind ? MADE_OF[kind] : 'tela');

export const forceOf = (attack: string | undefined, power: string): Struck => {
  if (power === 'devastador' || isFinisher(attack)) return 'remate';
  // Caer con todo encima es rematar, aunque no cierre ninguna serie.
  if (attack && attackById(attack).startup === 0) return 'remate';
  return power === 'ligero' ? 'ligero' : 'pesado';
};

/** Las armas que ya suenan por capas. Las demás siguen en `voices.ts`. */
export const BLOWS: Partial<Record<WeaponId, BlowVoice>> = {
  // Hierro plano y ancho: seca en los ligeros y honda en los pesados.
  pala: {
    air: { ligero: part('aireAncho', 0.8, 1.12), pesado: part('aireAncho', 1.15, 0.86), remate: part('aireAncho', 1.45, 0.7) },
    body: { ligero: part('palaSeca'), pesado: part('palaHonda'), remate: part('palaRemate') },
    stuff: 1,
    tail: { pesado: part('colaPesada'), remate: part('colaRemate') },
  },
  // Carne y hueso: ni un metal, salvo el de quien lo recibe.
  manos: {
    air: { ligero: part('airePuño', 0.9, 1.05), pesado: part('airePuño', 1.3, 0.72), remate: part('aireAncho', 1.1, 0.95) },
    body: { ligero: part('puñoSeco'), pesado: part('puñoHondo'), remate: part('puñoRemate') },
    stuff: 0.85,
    tail: { pesado: part('colaPesada', 0.8, 1.15), remate: part('colaRemate', 0.9, 1.1) },
  },
};
/** Con el oso fuera, lleve lo que lleve: zarpas, y un gruñido detrás de cada golpe. */
export const BEAR: BlowVoice = {
  air: { ligero: part('aireOso', 0.9, 1.15), pesado: part('aireOso', 1.2, 0.95), remate: part('aireOso', 1.4, 0.8) },
  body: { ligero: part('zarpa', 0.8), pesado: part('zarpaHonda', 0.88, 1.12), remate: part('zarpaHonda', 1.12, 0.86) },
  stuff: 0.75,
  tail: { ligero: part('gruñido', 0.45, 1.25), pesado: part('gruñido', 1, 1), remate: part('colaTierra', 1.05, 0.9) },
};
/** El rugido. `ROAR_AT`: lo que tarda en coger aire. */
export const ROAR: readonly Part[] = [part('pecho', 0.72), part('rugido', 0.72), part('colaDefinitiva', 0.8)];
export const ROAR_AT = 0.26;

/** Lo que ha tocado un golpe en un instante. `ground`: además, el suelo. */
export interface Strike {
  force: Struck;
  materials: readonly Material[];
  ground: boolean;
  /** A cuántos ha dado a la vez. */
  count: number;
}

const LOWER: Record<Struck, number> = { ligero: 1.08, pesado: 0.96, remate: 0.84 };
/** Lo que se rebaja el golpe entero: los grandes suman tres capas y daban contra el techo de la salida. */
const TRIM: Record<Struck, number> = { ligero: 0.95, pesado: 0.66, remate: 0.6 };
const LOUDER: Record<Struck, number> = { ligero: 0.8, pesado: 1, remate: 1.2 };

/** Lo que suena en el contacto: tres capas como mucho, porque la cuarta es el aire que ya venía. */
export function strike(voice: BlowVoice, s: Strike): Part[] {
  // Veinte a la vez no son veinte golpes: es uno, algo más lleno.
  const full = 1 + Math.min(0.3, Math.log2(Math.max(1, s.count)) * 0.1);
  const body = voice.body[s.force];
  const out: Part[] = [{ ...body, gain: body.gain * full }];
  // Manda el escudo, que dice que el golpe no ha entrado; si no, lo que más haya.
  const tally = new Map<Material, number>();
  for (const m of s.materials) tally.set(m, (tally.get(m) ?? 0) + (m === 'escudo' ? 1.5 : 1));
  const top = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (s.ground ? 'piedra' : null);
  if (top) out.push({ layer: top, gain: voice.stuff * LOUDER[s.force] * full, rate: LOWER[s.force] });
  const tail = s.ground && s.force === 'remate' ? part('colaTierra') : voice.tail[s.force];
  if (tail) out.push(tail);
  return out.map((p) => ({ ...p, gain: p.gain * TRIM[s.force] }));
}

/** Reparte versiones sin repetir la última. */
export class Deck {
  private readonly last = new Map<string, number>();
  constructor(private readonly random: () => number = Math.random) {}

  pick(name: string, n: number): number {
    const was = this.last.get(name);
    const i = was === undefined ? Math.floor(this.random() * n) : (was + 1 + Math.floor(this.random() * (n - 1))) % n;
    this.last.set(name, i);
    return i;
  }
  /** Un golpe nunca es exactamente igual: ±6 % de tono y ±10 % de volumen, las mismas para todas sus capas. */
  shade(): { rate: number; gain: number } {
    return { rate: 1 + (this.random() * 2 - 1) * 0.06, gain: 1 + (this.random() * 2 - 1) * 0.1 };
  }
}
