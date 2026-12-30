/**
 * Los ataques son datos. Tiempos en ms, distancias en m, velocidades en m/s, ángulos en grados.
 * Ajustar el combate no debería exigir tocar lógica: si hace falta, falta un campo aquí.
 */
export type HitShape =
  /** Sector horizontal alrededor del atacante. halfAngle 180 = círculo completo. */
  | { kind: 'arc'; radius: number; halfAngle: number; y0: number; y1: number }
  /** Offset local: x = izquierda, y = arriba, z = delante. */
  | { kind: 'sphere'; radius: number; offset: readonly [number, number, number] }
  | {
      kind: 'box';
      half: readonly [number, number, number];
      offset: readonly [number, number, number];
    };

export type WeaponId = 'badajo' | 'cuerdas' | 'meridiana' | 'vigilia' | 'barra' | 'trigo' | 'pala' | 'manos' | 'penultima' | 'ultima';
export type Power = 'ligero' | 'pesado' | 'devastador';

/** El golpe no nace pegado al cuerpo: viaja como una onda y busca al objetivo con un giro suave. */
export interface WaveDef {
  speed: number;
  range: number;
  /** Grados por segundo que puede corregir. */
  turn: number;
  radius: number;
  /** Rumbos de salida respecto al frente. Las ondas de una misma nota no golpean dos veces al mismo. */
  fan: readonly number[];
  /** Atraviesa a quien toca. */
  pierce?: boolean;
  /** No es una nota: es un pedazo de suelo. */
  rock?: boolean;
  /** Una bala: sale de la boca del arma y gasta una del tambor. */
  bullet?: boolean;
}

export interface HitWindow {
  /** Por defecto, toda la fase activa. */
  from?: number;
  to?: number;
  shape: HitShape;
  damage: number;
  /** Desgaste sobre la guardia de enemigos blindados. */
  guardDamage: number;
  hitstop: number;
  power: Power;
  /** Empuje horizontal; negativo atrae. */
  push: number;
  /** Arrastra a la víctima hasta esta distancia, a la altura de la Tañedora. Sustituye a `push` y `lift`. */
  pull?: number;
  /** Impulso vertical. Solo despega a quien pueda ser lanzado. */
  lift: number;
  /**
   * Golpe con peso: el efecto depende de quién lo recibe. A los ligeros los despide con este impulso
   * vertical (0 = solo retroceden); los medianos retroceden aunque se cubran; los pesados se tambalean.
   */
  heft?: number;
  /** Convierte a quien despide en una bola: a los que encuentre por el camino les hace este daño. */
  bowl?: number;
  /** Estrella contra el suelo a quien esté en el aire. */
  slam?: boolean;
  /** Onda visible y audible en el suelo, con este radio. */
  shock?: number;
  /** Se lanza a distancia al abrirse la ventana. `shape` solo da su volumen aproximado. */
  wave?: WaveDef;
  /** Echa a rodar un ovillo al abrirse la ventana: el golpe lo da él. */
  yarn?: boolean;
  /** Llama a los gatos al abrirse la ventana: el golpe lo da cada uno donde llegue. */
  cats?: CatOrder;
  /** El alcance crece desde un tercio hasta el completo mientras dura la ventana. */
  grow?: boolean;
  /** Aturde este tiempo a quien no tenga guardia y siga en el suelo. */
  stun?: number;
  /** Entierra este tiempo hasta la cintura a ligeros y medianos que estén en el suelo. */
  bury?: number;
  /** Despide a cualquiera, pese lo que pese y se cubra o no. A quien no despega (jefes) lo tambalea. Nunca lo saca de la arena. */
  hurl?: boolean;
  /** No pega: atrapa a uno. Sigue con `into` si puede levantarlo o con `heavy` si es élite o jefe. */
  grab?: { into: string; heavy: string };
  /** Suelta a quien lleve en las manos: el golpe es para él. */
  toss?: boolean;
  /** El golpe no nace en quien lo da, sino sobre el objetivo, si está a esta distancia. */
  remote?: { range: number };
}

/** Qué hacen los gatos que acuden y cuántos se piden (nunca hay más de seis). */
export interface CatOrder {
  /** Saltar a lo señalado, correr en línea, colgarse, levantar entre todos, caer del cielo o abrirse en corro. */
  mode: 'salta' | 'estampida' | 'agarra' | 'aupa' | 'llueve' | 'corro';
  n: number;
  /** Cada uno a un enemigo distinto, si los hay. */
  spread?: boolean;
  /** Estampida: metros que corren o, si vuelven, desde qué distancia como poco. */
  range?: number;
  back?: number;
}

export type CancelKind = 'attack' | 'jump' | 'dodge' | 'parry' | 'move';

export interface AttackDef {
  id: string;
  name: string;
  weapon: WeaponId;
  /** Cuántos golpes de cadena equivalen a este: al cambiar de arma, la otra sigue desde ahí. */
  step: number;
  startup: number;
  active: number;
  recovery: number;
  hits: readonly HitWindow[];
  /**
   * Momento desde el que cada acción puede cortar el ataque. La esquiva siempre puede (0).
   * `onHit` adelanta la ventana si el golpe ha conectado: premia acertar.
   */
  cancel: Record<Exclude<CancelKind, 'dodge'>, number> & {
    onHit?: Partial<Record<Exclude<CancelKind, 'dodge'>, number>>;
  };
  next: { light?: string; heavy?: string };
  /**
   * Avance: `dist` sin objetivo; hasta `magnet` si hay uno cerca. Por encima de ~35 m/s deja de
   * leerse como un paso y parece un teletransporte (lo vigila un test).
   */
  lunge?: { from: number; to: number; dist: number; magnet: number };
  aerial?: boolean;
  /** Suspende la caída durante estos ms. */
  stall?: number;
  /** El peso del arma arrastra un paso más tras el golpe, para recuperar el equilibrio. */
  carry?: { from: number; to: number; dist: number };
  /** Ningún golpe enemigo lo interrumpe (recibe el daño igual). */
  armor?: boolean;
  /** Los golpes de hasta este daño no lo interrumpen; los más fuertes, sí. */
  poise?: number;
  /** Mantener el botón en `at` congela el ataque y acumula carga. */
  charge?: {
    at: number;
    max: number;
    damageMul: number;
    radiusMul: number;
    /** La carga sube a escalones: solo cuentan los niveles completos. */
    levels?: number;
    /** Ya cargado, cuánto se puede sostener antes de que salga solo. */
    keep?: number;
    /** Mientras carga, los golpes de hasta este daño no interrumpen. */
    poise?: number;
    /** Soltar en este rato tras llenarse multiplica además el daño. */
    just?: { window: number; mul: number };
  };
  /** El ligero que llega desde este momento, sin haber encadenado antes, es otro. */
  pause?: { at: number; into: string };
  /** Momento en que la hoja vuelve a la vaina: ahí estallan los ecos. */
  sheathe?: number;
  /** Balas que gasta: sin ellas no sale. `last`, el que ocupa su lugar si es la última. */
  ammo?: number;
  last?: string;
  /** Busca objetivo hasta esta distancia, si no es la común. */
  sight?: number;
  /** Seguir pulsando en `at` convierte este ataque en otro. */
  hold?: { at: number; into: string };
  /** Mantener el botón repite la fase activa hasta `max` ms. `turn`: grados por segundo al barrer. */
  sustain?: { max: number; turn: number };
  /** Velocidad a la que se puede andar durante el ataque. */
  walk?: number;
  /** Mantener el botón lleva a la Tañedora al aire con el enemigo. */
  follow?: number;
  /** Impulso vertical propio al entrar en fase activa. */
  selfLift?: number;
  /** Cae a esta velocidad hasta tocar suelo y encadena `onLand`. */
  plunge?: { speed: number; onLand: string };
}

/** Alcance horizontal máximo de un ataque: hasta dónde se dibujan las cuerdas. */
export const reachOf = (d: AttackDef): number =>
  Math.max(...d.hits.map(({ shape: s }) => (s.kind === 'arc' ? s.radius : s.offset[2] + (s.kind === 'sphere' ? s.radius : s.half[2]))));

export const attackLength = (d: AttackDef): number => d.startup + d.active + d.recovery;
