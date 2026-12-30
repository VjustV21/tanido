import { Color, Vector4 } from 'three';
import type { CharacterId } from '../sim/characters';
import { boonOf, boonText, topOf, type BoonId } from '../sim/endless/boons';
import type { Gesture } from './poses';

/** Lo que se paga con Ecos. Todo es aspecto, salvo `mejora`, que solo sale en «Sin Campana»: la historia no nota nada. */
export type Kind = 'ropa' | 'arma' | 'estela' | 'pose' | 'frase' | 'mejora' | 'gala';
/** Las que se venden. `gala` solo se gana. */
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
  /** Ropa, metal y vetas encendidas. */
  gala?: readonly [cloth: string, metal: string, vein: string];
  /** Prendas de verdad, no solo color: qué se le cuelga. */
  dress?: Dress;
  /** Se gana al terminar este capítulo. */
  won?: string;
}
/** Lo que se le puede poner encima a alguien. */
export type Dress = 'gato' | 'capataz' | 'frac' | 'mascara' | 'fundidora';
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

/** Lo de cada nivel de maestría, en orden: frase, ropa, estela, pose, metal, frase, ropa, estela, metal y, al final, su gala. */
type Career = readonly [
  phrase: string, dye: readonly [string, string], trail: readonly [string, string, string], pose: readonly [string, Gesture], metal: readonly [string, string],
  phrase2: string, dye2: readonly [string, string], trail2: readonly [string, string, string], metal2: readonly [string, string],
  gala: readonly [name: string, cloth: string, metal: string, vein: string],
];
const CAREERS: Record<CharacterId, Career> = {
  tanedora: [
    'Suena de una vez.', ['Coral de grieta', '#f0503c'], ['Campanada', '#ff6b55', '#ffe9c0'], ['Hombro en alto', { cw: 14, kw: -18, kp: -6, cr: 5 }], ['Bronce de la torre', '#cf7a2c'],
    'Cada golpe es una hora.', ['Noche rota', '#4a349c'], ['Eco blanco', '#aebcff', '#ffffff'], ['Corazón de campana', '#ffb878'],
    ['Campana viva', '#2a1430', '#7a3a1c', '#ff5a3c'],
  ],
  yugen: [
    'Afino y empiezo.', ['Frac de ceniza', '#666c88'], ['Fraseo', '#8fa8ff', '#ffffff'], ['Antes del solo', { cp: 7, kp: 12, kw: 8, hr: -3 }], ['Latón de club', '#e0a336'],
    'El silencio también se toca.', ['Medianoche', '#1c2350'], ['Nota triste', '#2f5bff', '#bfe4ff'], ['Plata negra', '#4c546e'],
    ['Nocturno', '#10142e', '#2a3560', '#86b4ff'],
  ],
  mario: [
    'Pasad, pasad, que hay sitio.', ['Tinto de la casa', '#7a1434'], ['Caña bien tirada', '#ffc93c', '#fff8dc'], ['A ver, qué ponemos', { cp: -8, kp: 6, kw: 12, hy: 0.02 }], ['Barra encerada', '#b0662c'],
    'Esta ronda la pago yo.', ['Trigal', '#dcae3e'], ['Sobremesa', '#c4662a', '#ffdca8'], ['Grifo cromado', '#dbe2ec'],
    ['Hora de cerrar', '#2a1a10', '#5a3a12', '#ffb92e'],
  ],
  pano: [
    'La tierra me da la razón.', ['Toga de mina', '#44557c'], ['Veta de cobalto', '#2f6bff', '#c4d8ff'], ['Primera premisa', { cp: -7, kp: -8, kw: -10, cw: 8 }], ['Azul de fragua', '#345fd0'],
    'Eso lo discutimos fuera.', ['Mármol viejo', '#e9e4d6'], ['Grisú', '#3fe0c4', '#e4fff8'], ['Bronce de plaza', '#c98f3e'],
    ['Estatua que anda', '#5d6680', '#3a4668', '#4f94ff'],
  ],
  ina: [
    'Queda una bala. Sobra.', ['Luto', '#1c1624'], ['Filo frío', '#a884ff', '#ffffff'], ['Sin mirar atrás', { kw: 30, kp: -3, cw: 10, hw: -8 }], ['Acero pavonado', '#2e3860'],
    'Ya estaba hecho.', ['Malva de puerto', '#9460b4'], ['Pólvora', '#ff7a48', '#fff0d2'], ['Nácar', '#f0e0f2'],
    ['Demonio en calma', '#140c1e', '#3a1c50', '#b05cff'],
  ],
};
const career = (who: CharacterId): Item[] => {
  const [p1, d1, t1, pose_, m1, p2, d2, t2, m2, [gala, cloth, metal_, vein]] = CAREERS[who];
  const own = (level: number, item: Omit<Item, 'id'>): Item => ({ id: `${who}-${level}`, who, level, ...item });
  const say = (text: string): Omit<Item, 'id'> => ({ kind: 'frase', name: `«${text}»`, text });
  return [
    own(1, say(p1)),
    own(2, { kind: 'ropa', name: d1[0], color: d1[1] }),
    own(3, { kind: 'estela', name: t1[0], color: t1[1], to: t1[2] }),
    own(4, { kind: 'pose', name: pose_[0], pose: pose_[1] }),
    own(5, { kind: 'arma', name: m1[0], color: m1[1] }),
    own(6, say(p2)),
    own(7, { kind: 'ropa', name: d2[0], color: d2[1] }),
    own(8, { kind: 'estela', name: t2[0], color: t2[1], to: t2[2] }),
    own(9, { kind: 'arma', name: m2[0], color: m2[1] }),
    own(10, { kind: 'gala', name: gala, gala: [cloth, metal_, vein] }),
  ];
};
export const MASTERY: Record<CharacterId, readonly Item[]> = { tanedora: career('tanedora'), yugen: career('yugen'), mario: career('mario'), pano: career('pano'), ina: career('ina') };
/** Experiencia que pide cada nivel, del primero al décimo. */
export const LEVELS_AT = [300, 900, 1800, 3000, 4500, 6300, 8400, 10800, 13500, 16500] as const;
/** Lo que da una sesión: por minuto jugado y por cada tantos puntos. */
export const XP = { minute: 60, points: 400 } as const;
export const levelAt = (xp: number): number => LEVELS_AT.filter((n) => xp >= n).length;
/** Cómo se llama cada clase, en singular. */
export const KIND_NAME: Record<Kind, string> = { ropa: 'Tinte', arma: 'Metal', estela: 'Estela', pose: 'Pose', frase: 'Frase', mejora: 'Mejora', gala: 'Gala' };

/** Los aspectos de los capítulos de personaje: ni se venden ni dependen de la maestría. */
export const CHAPTER_ITEMS: readonly Item[] = [
  { id: 'mario-tejados', kind: 'gala', name: 'Marqués de los tejados', who: 'mario', won: 'tejados', gala: ['#c9562e', '#c8913f', '#000000'], dress: 'gato' },
  { id: 'pano-mina', kind: 'gala', name: 'Capataz del último turno', who: 'pano', won: 'mina', gala: ['#5b5348', '#c98a3e', '#000000'], dress: 'capataz' },
  { id: 'yugen-teatro', kind: 'gala', name: 'Noche de gala', who: 'yugen', won: 'teatro', gala: ['#26213a', '#d9b46a', '#000000'], dress: 'frac' },
  { id: 'ina-ronda', kind: 'gala', name: 'Media máscara', who: 'ina', won: 'ronda', gala: ['#2a2748', '#b9b4dc', '#000000'], dress: 'mascara' },
  { id: 'tanedora-grieta', kind: 'gala', name: 'Aprendiza de fundición', who: 'tanedora', won: 'grieta', gala: ['#6b4038', '#d99a52', '#000000'], dress: 'fundidora' },
];
export const CATALOG: readonly Item[] = [...SHOP, ...Object.values(MASTERY).flat(), ...CHAPTER_ITEMS];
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
  dress: Dress | null;
}
const tint = (id: string | undefined, k: number): Vector4 => {
  const hex = id && itemOf(id)?.color;
  return hex ? paint(hex, k) : new Vector4(0, 0, 0, 0);
};
const paint = (hex: string, k: number): Vector4 => {
  const { r, g, b } = new Color(hex);
  return new Vector4(r, g, b, k);
};
export function wornOf(o: Outfit = {}): Worn {
  const gala = o.gala && itemOf(o.gala)?.gala;
  const vein = gala && gala[2] !== '#000000' ? 1 : 0;
  const t = o.estela && itemOf(o.estela);
  return {
    // La gala trae su ropa y su metal: manda sobre lo demás.
    tints: gala ? [paint(gala[0], 0.9), paint(gala[1], 0.85), paint(gala[2], vein)] : [tint(o.ropa, 0.92), tint(o.arma, 0.85), new Vector4(0, 0, 0, 0)],
    trail: t ? Array.from({ length: 6 }, (_, i) => new Color(t.color).lerp(new Color(t.to), (i / 5) ** 1.6).multiplyScalar(1 + i * 0.08)) : null,
    gesture: (o.pose && itemOf(o.pose)?.pose) || null,
    dress: (o.gala && itemOf(o.gala)?.dress) || null,
    phrase: (o.frase && itemOf(o.frase)?.text) || null,
  };
}
