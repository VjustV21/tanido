import type { CharacterId } from '../characters';

/** Tres niveles: el valor que toca es el del nivel que se tenga. */
type Steps = readonly [number, number, number];

/**
 * Una mejora de «Sin Campana». Dura una partida. Cada una cambia cómo conviene pelear, y casi todas
 * encienden a otras: las que hieren alrededor matan, y las que miran las muertes responden.
 * `text` lleva sus valores entre llaves; un `%` detrás los escribe como porcentaje.
 */
export interface BoonDef {
  name: string;
  text: string;
  /** Solo para este personaje. */
  who?: CharacterId;
  /** Se consigue en la tienda; hasta entonces no sale. */
  shop?: true;
  /** Hasta qué nivel sube; sin decirlo, tres. */
  max?: 1 | 2;
  v: Readonly<Record<string, Steps>>;
}

export const BOONS = {
  // --- Generales -----------------------------------------------------------
  tercera: {
    name: 'A la tercera', v: { eco: [0.5, 0.75, 1] },
    text: 'Cada tercer movimiento distinto seguido suena otra vez, con el {eco%} de su daño.',
  },
  contracanto: {
    name: 'Contracanto', v: { daño: [36, 56, 80], radio: [4.5, 5, 5.5] },
    text: 'Parar un golpe suelta una onda de {daño} de daño a {radio} m.',
  },
  filo: {
    name: 'Paso con filo', v: { daño: [16, 26, 38] },
    text: 'La esquiva corta a quien atraviesa: {daño} de daño.',
  },
  contratiempo: {
    name: 'A contratiempo', v: { golpe: [2, 2.6, 3.2] },
    text: 'Tras una esquiva perfecta, tu siguiente ataque pega ×{golpe}.',
  },
  plomada: {
    name: 'Plomada', v: { daño: [22, 34, 48], radio: [3.4, 3.8, 4.2] },
    text: 'Caer desde alto hunde el suelo: hasta {daño} de daño a {radio} m. Cuanto más alto, más.',
  },
  mecha: {
    name: 'Mecha corta', v: { daño: [24, 38, 54], radio: [3, 3.3, 3.6] },
    text: 'Los Mudos estallan al caer: {daño} de daño a {radio} m. Un estallido puede encender otro.',
  },
  sedal: {
    name: 'Sedal vivo', v: { daño: [14, 22, 32], extra: [0.4, 0.6, 0.8] },
    text: 'El gancho sacude a todos los de alrededor ({daño}) y, tres segundos, tus golpes les hacen un {extra%} más.',
  },
  peldano: {
    name: 'Peldaño de aire', v: { salto: [1, 1, 2], daño: [0.15, 0.3, 0.45] },
    text: '{salto} salto más en el aire, y tus golpes aéreos hacen un {daño%} más.',
  },
  sed: {
    name: 'Sed de cera', v: { vida: [4, 6, 8] },
    text: 'Tus golpes dejan de curar. A cambio, cada Mudo que cae te devuelve {vida} de vida.',
  },
  borde: {
    name: 'En el borde', v: { daño: [0.35, 0.55, 0.8] },
    text: 'Por debajo de un tercio de vida haces un {daño%} más de daño, y ningún golpe interrumpe tus ataques.',
  },
  obertura: {
    name: 'Obertura', v: { carga: [0.2, 0.35, 0.5], pausa: [1300, 1700, 2100] },
    text: 'La definitiva se llena un {carga%} más deprisa, y soltarla deja aturdidos a todos los que tengas a doce metros.',
  },
  compas: {
    name: 'In crescendo', v: { tope: [0.12, 0.2, 0.28] },
    text: 'Cada golpe que das acelera el siguiente, hasta un {tope%}. Que te alcancen lo borra.',
  },
  relevo: {
    name: 'Relevo candente', v: { daño: [24, 38, 54] },
    text: 'Cambiar de arma en mitad de un combo carga la que entra: su primer golpe estalla con {daño} de daño.',
  },
  coraza: {
    name: 'Piel de bronce', v: { espera: [22000, 17000, 12000], daño: [30, 45, 60] },
    text: 'Una capa de bronce para un golpe entero y revienta con {daño} de daño. Vuelve a los {espera s} s sin que te alcancen.',
  },
  esquirlas: {
    name: 'Esquirlas en órbita', v: { piezas: [2, 3, 4], daño: [7, 10, 13] },
    text: '{piezas} esquirlas de campana giran a tu alrededor y cortan a quien se acerca: {daño} cada una.',
  },
  // --- La Tañedora ---------------------------------------------------------
  yunque: {
    name: 'Yunque', who: 'tanedora', v: { daño: [16, 26, 38] },
    text: 'Los golpes pesados del Badajo rompen el suelo por delante: {daño} de daño a todos los de esa zona.',
  },
  trenza: {
    name: 'Trenza de rayo', who: 'tanedora', v: { parte: [0.4, 0.6, 0.8] },
    text: 'Cada golpe de las Cuerdas salta a otro Mudo cercano con el {parte%} de su daño.',
  },
  resonador: {
    name: 'Resonador', who: 'tanedora', v: { parte: [0.14, 0.22, 0.3] },
    text: 'Tus golpes se repiten también fuera del Repique, con el {parte%} de su daño.',
  },
  // --- Yugen ---------------------------------------------------------------
  tinta: {
    name: 'Tinta doble', who: 'yugen', max: 2, v: { sellos: [1, 2, 2] },
    text: 'Vigilia deja {sellos} sellos de más cada vez.',
  },
  fuga: {
    name: 'Fuga', who: 'yugen', v: { sellos: [1, 2, 3] },
    text: 'Detonar tres sellos salpica a los de alrededor: {sellos} sellos a cada uno.',
  },
  suelta: {
    name: 'Nota suelta', who: 'yugen', v: { cada: [5, 4, 3], daño: [22, 30, 40] },
    text: 'De cada {cada} ataques que aciertan, uno hace caer un meteorito de {daño} de daño.',
  },
  // --- Mario ---------------------------------------------------------------
  unas: {
    name: 'Uñas sin cortar', who: 'mario', max: 2, v: { marcas: [1, 2, 2] },
    text: 'Los gatos dejan {marcas} arañazos de más cada vez.',
  },
  digestion: {
    name: 'Mala digestión', who: 'mario', v: { carga: [0.2, 0.32, 0.45] },
    text: 'Cobrar tres arañazos con Diavlo envenena también a quien esté al lado: {carga%} de la dosis.',
  },
  bolera: {
    name: 'Bolera', who: 'mario', v: { golpe: [1.8, 2.4, 3], daño: [14, 22, 32] },
    text: 'Quien sale rodando pega ×{golpe}, y cada choque estalla con {daño} de daño.',
  },
  // --- Pano ----------------------------------------------------------------
  mudanza: {
    name: 'Mudanza', who: 'pano', v: { daño: [34, 52, 74], radio: [3.8, 4.2, 4.6] },
    text: 'A quien lanzas le precede un terremoto: donde cae, {daño} de daño a {radio} m.',
  },
  abono: {
    name: 'Abono', who: 'pano', v: { extra: [0.5, 0.8, 1.1], vida: [2, 3, 4] },
    text: 'Los enterrados reciben un {extra%} más de daño, y enterrar a alguien te cura {vida}.',
  },
  roble: {
    name: 'Como un roble', who: 'pano', v: { menos: [0.2, 0.3, 0.4], daño: [26, 40, 56] },
    text: 'Mientras atacas recibes un {menos%} menos, y quien te pega se lleva {daño} de daño.',
  },
  // --- Ina -----------------------------------------------------------------
  recamara: {
    name: 'Recámara caliente', who: 'ina', v: { daño: [30, 46, 66] },
    text: 'La última bala estalla con {daño} de daño, y una esquiva perfecta llena el tambor.',
  },
  chasquido: {
    name: 'Chasquido', who: 'ina', v: { extra: [0.3, 0.5, 0.75], vida: [0.5, 0.75, 1] },
    text: 'Los ecos cortan un {extra%} más al envainar, y cada uno te cura {vida}.',
  },
  rebote: {
    name: 'Bala perdida', who: 'ina', v: { parte: [0.4, 0.6, 0.8] },
    text: 'Las balas rebotan en otro Mudo cercano con el {parte%} de su daño, y le dejan un eco.',
  },
  // --- De la tienda --------------------------------------------------------
  vuelta: {
    name: 'Última vuelta', shop: true, max: 1, v: { vida: [35, 35, 35] },
    text: 'Una sola vez, el golpe que te tumbaría te deja en pie con {vida} de vida.',
  },
  avaricia: {
    name: 'Mano larga', shop: true, v: { puntos: [0.15, 0.25, 0.35], duele: [0.12, 0.16, 0.2] },
    text: 'Un {puntos%} más de puntos. Los golpes duelen un {duele%} más.',
  },
  cosido: {
    name: 'Hilo de plomo', shop: true, v: { parte: [0.18, 0.27, 0.36] },
    text: 'Los golpes pesados cosen a su víctima con los demás: cuatro segundos, lo que sufre uno lo sufren todos al {parte%}.',
  },
  hora: {
    name: 'La hora en punto', shop: true, v: { daño: [22, 36, 52], cada: [14000, 12000, 10000] },
    text: 'Cada {cada s} s suena una campanada que hace {daño} de daño a todos los que veas.',
  },
  iman: {
    name: 'Boca de pozo', shop: true, max: 2, v: { radio: [4.5, 6, 6] },
    text: 'Tus golpes pesados atraen a los que estén a {radio} m de la víctima.',
  },
  racha: {
    name: 'Volteo', shop: true, v: { paso: [0.06, 0.09, 0.12] },
    text: 'Cada Mudo que cae te da un {paso%} más de daño, hasta cinco veces. Se pierde a los cinco segundos sin otra.',
  },
} satisfies Record<string, BoonDef>;

export type BoonId = keyof typeof BOONS;
export const BOON_IDS = Object.keys(BOONS) as BoonId[];
export const boonOf = (id: BoonId): BoonDef => BOONS[id];
export const topOf = (id: BoonId): number => boonOf(id).max ?? 3;

/** Lo que dice la carta en ese nivel, con sus cifras. */
export function boonText(id: BoonId, level: number): string {
  const { text, v } = boonOf(id);
  return text.replace(/\{([^}\s%]+)( s)?(%)?\}/g, (_, k: string, s?: string, pct?: string) => {
    const n = v[k]![level - 1]!;
    return (pct ? `${Math.round(n * 100)} %` : String(s ? n / 1000 : n)).replace('.', ',');
  });
}
/** Las que pueden salirle a un personaje, según lo que tenga comprado. */
export const poolFor = (who: CharacterId, bought: readonly BoonId[]): BoonId[] =>
  BOON_IDS.filter((id) => {
    const b = boonOf(id);
    return (b.who === undefined || b.who === who) && (!b.shop || bought.includes(id));
  });
