import type { WeaponId } from '../sim/combat/types';
import { attackById, isFinisher } from '../sim/combat/arsenal';
import type { EnemyId } from '../sim/enemies/defs';
import type { Surface } from '../sim/level/types';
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
  /** Cuánto retumba el suelo en sus remates; si no se dice, del todo. */
  quake?: number;
}

const part = (layer: LayerName, gain = 1, rate = 1): Part => ({ layer, gain, rate });

/** De qué está hecho cada uno. Con la guardia puesta, lo que suena es el escudo. */
const MADE_OF: Record<EnemyId, Exclude<Material, 'escudo'>> = {
  pabilo: 'cera', goteron: 'cera', madre: 'cera', celador: 'bronce', campanero: 'bronce', sacristan: 'tela', polilla: 'tela',
  muneco: 'tela', muneco_blindado: 'bronce', metronomo: 'bronce', campanilla: 'bronce', gatera: 'bronce', marquesa: 'bronce',
  diana: 'piedra', tiznado: 'tela', cascajo: 'piedra', derrumbe: 'piedra', acomodador: 'tela', figurin: 'tela', tramoyista: 'tela', director: 'tela', sereno: 'tela', esgrimista: 'tela', crupier: 'tela', portero: 'bronce', sombra: 'tela', oni: 'tela', esquirla: 'bronce', fuelle: 'bronce', yunque: 'bronce', mano: 'bronce',
};
/** Estos llevan la piedra puesta: suenan a ella den a quien den. */
const OWN: Readonly<Record<string, Material>> = { ph1: 'piedra' };

export const materialOf = (kind: EnemyId | undefined, guarded: boolean, attack?: string): Material =>
  (attack && OWN[attack]) || (guarded ? 'escudo' : kind ? MADE_OF[kind] : 'tela');

export const forceOf = (attack: string | undefined, power: string): Struck => {
  if (power === 'devastador') return 'remate';
  // En una serie de varios golpes, solo remata el fuerte: cuatro remates seguidos no son ninguno.
  if (isFinisher(attack) && !(power === 'ligero' && attackById(attack!).hits.length > 1)) return 'remate';
  // Caer con todo encima es rematar, aunque no cierre ninguna serie.
  if (attack && attackById(attack).startup === 0) return 'remate';
  return power === 'ligero' ? 'ligero' : 'pesado';
};

/** A qué suena cada arma. */
export const BLOWS: Record<WeaponId, BlowVoice> = {
  // Badajo: todo él es media campana.
  badajo: {
    air: { ligero: part('aireAncho', 0.6, 1.4), pesado: part('aireAncho', 1, 1), remate: part('aireAncho', 1.3, 0.8) },
    body: { ligero: part('campanaSeca', 0.94), pesado: part('campanaHonda', 0.82), remate: part('campanaRemate', 0.74) },
    stuff: 0.8,
    tail: { pesado: part('colaPesada', 0.8), remate: part('colaRemate', 0.8) },
  },
  // Cuerdas: ni un gramo de más. Todo arriba, y un cuerpo pequeño debajo.
  cuerdas: {
    air: { ligero: part('silbido', 0.9, 1.12), pesado: part('silbido', 1.25, 0.86), remate: part('silbido', 1.5, 0.72) },
    body: { ligero: part('chasquidoSeco'), pesado: part('chasquidoHondo'), remate: part('chasquidoRemate') },
    stuff: 0.7,
    tail: { pesado: part('colaPesada', 0.45, 1.3), remate: part('colaRemate', 0.7, 1.2) },
  },
  meridiana: {
    air: { ligero: part('aireAncho', 1, 0.98), pesado: part('aireAncho', 1.4, 0.76), remate: part('aireAncho', 1.7, 0.6) },
    body: { ligero: part('hojaSeca'), pesado: part('hojaHonda'), remate: part('hojaRemate', 0.92) },
    stuff: 0.85,
    tail: { pesado: part('colaPesada', 1, 0.86), remate: part('colaRemate', 0.95, 0.82) },
  },
  // Vigilia: el cuerpo va por debajo del saxofón, que sigue mandando.
  vigilia: {
    air: { ligero: part('soplo', 0.9, 1.1), pesado: part('soplo', 1.3, 0.86), remate: part('soplo', 1.5, 0.74) },
    body: { ligero: part('ondaSeca'), pesado: part('ondaHonda', 0.82), remate: part('ondaRemate', 0.64) },
    stuff: 0.6,
    // Cola corta: dos graves largos a la vez, este y el del saxofón, daban contra el techo.
    tail: { pesado: part('colaPesada', 0.45, 1.3), remate: part('colaRemate', 0.45, 1.25) },
    quake: 0.45,
  },
  barra: {
    air: { ligero: part('airePuño', 0.9, 1.25), pesado: part('aireAncho', 0.85, 1.2), remate: part('aireAncho', 1.1, 1) },
    body: { ligero: part('cloncSeco'), pesado: part('cloncHondo'), remate: part('cloncRemate') },
    stuff: 0.6,
    tail: { pesado: part('colaPesada', 0.7, 1.15), remate: part('tuboRueda') },
  },
  trigo: {
    air: { ligero: part('espiga', 1, 1.12), pesado: part('espiga', 1.35, 0.88), remate: part('espiga', 1.5, 0.76) },
    body: { ligero: part('zarpazoSeco'), pesado: part('zarpazoHondo'), remate: part('zarpazoRemate') },
    stuff: 0.55,
    tail: { pesado: part('bufido'), remate: part('maullido') },
  },
  penultima: {
    air: { ligero: part('desenvaine', 0.9, 1.12), pesado: part('desenvaine', 1.25, 0.92), remate: part('desenvaine', 1.45, 0.82) },
    body: { ligero: part('corteSeco'), pesado: part('corteHondo'), remate: part('corteRemate') },
    stuff: 0.55,
    tail: { pesado: part('colaPesada', 0.5, 1.25), remate: part('colaRemate', 0.7, 1.12) },
  },
  // Última: el estampido sale con la bala (`SHOT`); aquí, lo que hace al llegar.
  ultima: {
    air: { ligero: part('airePuño', 0.7, 1.2), pesado: part('airePuño', 1, 0.95), remate: part('airePuño', 1.2, 0.8) },
    body: { ligero: part('balazo'), pesado: part('puñoHondo', 0.85, 1.2), remate: part('puñoRemate', 0.95, 1.1) },
    stuff: 0.75,
    // La cola ya la pone el eco del disparo.
    tail: {},
  },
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
/** El de Ina: no es una fiera, es algo que estaba debajo. */
export const ONI: readonly Part[] = [part('rugidoOni', 0.8), part('pecho', 0.55, 0.8), part('colaDefinitiva', 0.8, 0.9)];
/** Las demás definitivas ponen su voz (la campana del Repique, el eructo) y esto les da el mismo peso debajo. */
export const WEIGHT: readonly Part[] = [part('pecho', 0.95), part('colaDefinitiva', 1.25)];

/** Un disparo de Última. El eco va aparte: en una ráfaga basta con uno. */
export const SHOT: Record<Struck, Part> = { ligero: part('tiroSeco', 0.62, 1.06), pesado: part('tiroSeco', 0.8, 0.76), remate: part('tiroSeco', 1, 0.58) };
export const SHOT_ECHO: Record<Struck, Part> = { ligero: part('ecoTiro', 0.42, 1.1), pesado: part('ecoTiro', 1.15, 0.92), remate: part('ecoTiro', 1.9, 0.74) };

/** Qué se pisa, y cómo suena. */
export const STEPS = {
  losa: part('pasoPiedra'), muro: part('pasoPiedra', 1, 1.1), columna: part('pasoPiedra', 1, 1.05), roca: part('pasoRoca'),
  madera: part('pasoMadera'), teja: part('pasoTeja'), bronce: part('pasoBronce'), cera: part('pasoCera'),
} satisfies Record<Surface | 'cera', Part>;
export type Floor = keyof typeof STEPS;
/** Cómo se va cada uno: como lo que es. */
export const DEATHS: Record<Exclude<Material, 'escudo'>, Part> = { piedra: part('muerteBronce', 0.8, 0.6), cera: part('muerteCera'), bronce: part('muerteBronce'), tela: part('muerteTela') };
export const madeOf = (kind: EnemyId): keyof typeof DEATHS => MADE_OF[kind];

const layersIn = (v: BlowVoice): LayerName[] => [...Object.values(v.air), ...Object.values(v.body), ...Object.values(v.tail)].map((p) => p.layer);
const EXTRA: Partial<Record<WeaponId, readonly LayerName[]>> = {
  pala: [...layersIn(BEAR), ...ROAR.map((p) => p.layer)],
  penultima: ['clic', 'rugidoOni', 'tiroSeco'],
  ultima: ['tiroSeco', 'ecoTiro', 'giroTambor', 'cierre'],
  // Lo que choca con quien sale rodando es cuerpo contra cuerpo.
  barra: ['puñoSeco'],
};
/** Lo que hace falta tener listo para pelear con estas armas: primero lo suyo y luego lo de todos. */
export const layersFor = (weapons: readonly WeaponId[]): LayerName[] => [...new Set<LayerName>([
  ...weapons.flatMap((w) => [...layersIn(BLOWS[w]), ...(EXTRA[w] ?? [])]),
  ...MATERIALS, 'colaTierra', 'esquiva', 'parada', 'herida', 'pasoPiedra', 'heridaHonda', 'esquivaPerfecta',
  ...Object.values(DEATHS).map((p) => p.layer), ...WEIGHT.map((p) => p.layer), ...Object.values(STEPS).map((p) => p.layer),
])];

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
  const tail = s.ground && s.force === 'remate' ? part('colaTierra', voice.quake) : voice.tail[s.force];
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
