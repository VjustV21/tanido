import type { CharacterId } from '../../sim/characters';
import type { WeaponId } from '../../sim/combat/types';
import type { Pose } from '../anim/pose';

/** El gesto de un retrato: la postura y unos tirones en la cara, en metros y en el espacio de la cabeza. */
export interface Portrait {
  /** Con qué arma se retrata, si la de presentarse taparía la cara. */
  weapon?: WeaponId;
  pose: Partial<Pose>;
  tugs: readonly { at: readonly [number, number, number]; r: number; move: readonly [number, number, number] }[];
}

/** Lado con que se guardan, y cuántas veces más grandes se dibujan para que salgan suaves. */
export const FACE_PX = 320;
export const FACE_OVER = 3;
const KEY = 'tanido.caras';
declare const __TIRADA__: string;

export type Faces = Record<CharacterId, string>;
let kept: Faces | null = null;

/** Los retratos, ya hechos. Se sacan una vez por versión del juego y se guardan en el navegador. */
export function facesOf(ids: readonly CharacterId[], shoot: (id: CharacterId) => HTMLCanvasElement): Faces {
  if (kept) return kept;
  try {
    const { tirada, caras } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { tirada?: string; caras?: Faces };
    if (tirada === __TIRADA__ && caras && ids.every((id) => caras[id])) return (kept = caras);
  } catch {
    // Sin acceso o con algo ilegible: se vuelven a hacer.
  }
  const c = document.createElement('canvas');
  c.width = c.height = FACE_PX;
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  kept = Object.fromEntries(ids.map((id) => {
    g.clearRect(0, 0, FACE_PX, FACE_PX);
    g.drawImage(shoot(id), 0, 0, FACE_PX, FACE_PX);
    return [id, c.toDataURL('image/webp', 0.92)];
  })) as Faces;
  try {
    localStorage.setItem(KEY, JSON.stringify({ tirada: __TIRADA__, caras: kept }));
  } catch {
    // No caben o no se puede: valen para esta sesión.
  }
  return kept;
}
