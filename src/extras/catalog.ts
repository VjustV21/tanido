import { Color, Vector4 } from 'three';
import type { CharacterId } from '../sim/characters';
import { boonOf, boonText, topOf, type BoonId } from '../sim/endless/boons';
import type { Gesture } from './poses';

/** Lo que se paga con Ecos. Todo es aspecto, salvo `mejora`, que solo sale en «Sin Campana»: la historia no nota nada. */
export type Kind = 'ropa' | 'arma' | 'estela' | 'pose' | 'frase' | 'mejora';
export const KINDS: readonly { id: Kind; name: string; note: string }[] = [
  { id: 'ropa', name: 'Tintes de ropa', note: 'Para cualquiera de los personajes.' },
  { id: 'arma', name: 'Metales de arma', note: 'Bañan las armas y los herrajes.' },
  { id: 'estela', name: 'Estelas', note: 'El rastro que deja cada golpe.' },
  { id: 'pose', name: 'Poses', note: 'Cómo espera en la portada.' },
  { id: 'frase', name: 'Frases', note: 'Lo que dice al entrar en «Sin Campana».' },
  { id: 'mejora', name: 'Mejoras', note: 'Cartas nuevas que podrán salir en «Sin Campana».' },
];

export interface Item {
  id: string;
  kind: Kind;
  name: string;
  /** En Ecos. Sin precio, no se vende: se gana. */
  price?: number;
  /** Solo para este personaje, a partir de este nivel de maestría. */
  who?: CharacterId;
  level?: number;
  /** Tinte o metal; en las estelas, de la primera Resonancia a la última. */
  color?: string;
  to?: string;
  pose?: Gesture;
  text?: string;
  boon?: BoonId;
}
const dye = (id: string, name: string, price: number, color: string): Item => ({ id: `ropa-${id}`, kind: 'ropa', name, price, color });
const metal = (id: string, name: string, price: number, color: string): Item => ({ id: `arma-${id}`, kind: 'arma', name, price, color });
const trail = (id: string, name: string, price: number, color: string, to: string): Item => ({ id: `estela-${id}`, kind: 'estela', name, price, color, to });
const pose = (id: string, name: string, price: number, p: Gesture): Item => ({ id: `pose-${id}`, kind: 'pose', name, price, pose: p });
const phrase = (id: string, price: number, text: string): Item => ({ id: `frase-${id}`, kind: 'frase', name: `«${text}»`, price, text });
const boon = (id: BoonId, price: number): Item => ({ id: `mejora-${id}`, kind: 'mejora', name: boonOf(id).name, price, boon: id, text: boonText(id, Math.min(2, topOf(id))) });

export const SHOP: readonly Item[] = [
  dye('anil', 'Añil de medianoche', 180, '#2b3fa8'),
  dye('vino', 'Vino de sacristía', 180, '#8c1f3a'),
  dye('musgo', 'Musgo de aljibe', 220, '#4b7a34'),
  dye('hueso', 'Hueso', 260, '#e2d6bb'),
  dye('hollin', 'Hollín', 260, '#24242e'),
  dye('azafran', 'Azafrán', 320, '#e09018'),
  dye('cardenillo', 'Cardenillo', 320, '#1f9c8a'),
  metal('hierro', 'Hierro negro', 200, '#30323c'),
  metal('plata', 'Plata de luna', 280, '#c9d6ee'),
  metal('verdin', 'Cobre verde', 280, '#43a08c'),
  metal('rojo', 'Metal al rojo', 360, '#d8482a'),
  metal('oro', 'Oro viejo', 480, '#f0b23c'),
  trail('escarcha', 'Escarcha', 240, '#5fb4ff', '#e6f7ff'),
  trail('retama', 'Retama', 240, '#ffd23c', '#fffbd0'),
  trail('ortiga', 'Ortiga', 300, '#57d957', '#e4ffb8'),
  trail('brea', 'Violeta de brea', 300, '#8a3cff', '#f0c8ff'),
  trail('amapola', 'Amapola', 360, '#ff2f55', '#ffd9c0'),
  pose('cielo', 'Mirar la torre', 160, { cp: -12, kp: -20, hp: -3 }),
  pose('reverencia', 'Reverencia', 200, { hp: 3, cp: 12, kp: 18, cw: 6, hy: -0.03 }),
  pose('desplante', 'Desplante', 200, { hw: -14, cw: -16, kw: 26, cp: -7, kp: -4, cr: -4 }),
  pose('guardia', 'Al acecho', 240, { hy: -0.1, hp: 8, cp: 12, kp: -14, hw: 10, rx: -0.07, fx: 0.07 }),
  pose('desgana', 'Desgana', 240, { hr: 5, cr: -9, cp: 8, kp: 6, kw: -12, hx: 0.03 }),
  phrase('hora', 120, 'Aún no es la hora.'),
  phrase('quien', 120, '¿Quién ha pedido silencio?'),
  phrase('ultima', 160, 'La última campana la doy yo.'),
  phrase('cera', 160, 'Huele a cera quemada. Bien.'),
  phrase('cena', 200, 'Acabo con esto y ceno.'),
  phrase('oido', 200, 'De oído voy sobrado.'),
  boon('avaricia', 400), boon('cosido', 450), boon('racha', 450), boon('iman', 500), boon('hora', 650), boon('vuelta', 900),
];

export const CATALOG: readonly Item[] = SHOP;
const BY_ID = new Map(CATALOG.map((i) => [i.id, i]));
export const itemOf = (id: string): Item | undefined => BY_ID.get(id);
/** Las mejoras que se añaden a la baraja con lo comprado. */
export const boonsOf = (owned: readonly string[]): BoonId[] => owned.map((id) => itemOf(id)?.boon).filter((b) => b !== undefined);

/** Lo que lleva puesto un personaje: una cosa de cada clase, por su `id`. */
export type Outfit = Partial<Record<Exclude<Kind, 'mejora'>, string>>;

/** Lo puesto, ya en colores y giros. */
export interface Worn {
  /** Ropa, metal y vetas: color y cuánto cubre. Van tal cual a los materiales. */
  tints: readonly [Vector4, Vector4, Vector4];
  /** Uno por rango de Resonancia. */
  trail: readonly Color[] | null;
  gesture: Gesture | null;
  phrase: string | null;
}
const tint = (id: string | undefined, k: number): Vector4 => {
  const hex = id && itemOf(id)?.color;
  if (!hex) return new Vector4(0, 0, 0, 0);
  const { r, g, b } = new Color(hex);
  return new Vector4(r, g, b, k);
};
export function wornOf(o: Outfit = {}): Worn {
  const t = o.estela && itemOf(o.estela);
  return {
    tints: [tint(o.ropa, 0.92), tint(o.arma, 0.85), new Vector4(0, 0, 0, 0)],
    trail: t ? Array.from({ length: 6 }, (_, i) => new Color(t.color).lerp(new Color(t.to), (i / 5) ** 1.6).multiplyScalar(1 + i * 0.08)) : null,
    gesture: (o.pose && itemOf(o.pose)?.pose) || null,
    phrase: (o.frase && itemOf(o.frase)?.text) || null,
  };
}
