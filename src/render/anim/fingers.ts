import type { BufferGeometry, Matrix4 } from 'three';
import { damp } from '../../core/math';
import type { Clay } from '../clay';

/** Huesos de los cuatro dedos de cada mano, del índice al meñique. El pulgar se queda en el de la mano. */
const names = new Map<string, readonly string[]>();
export const digits = (hand: string): readonly string[] => {
  let list = names.get(hand);
  if (!list) names.set(hand, (list = [0, 1, 2, 3].map((i) => `${hand}${i}`)));
  return list;
};
/** Nacen todos donde la palma de su lado: el nombre de una mano acaba en `R` o en `L`. */
export function handBones(bind: Map<string, Matrix4>, ...hands: readonly string[]): void {
  for (const hand of hands) for (const b of [hand, ...digits(hand)]) bind.set(b, bind.get(`palm${hand.at(-1)}`)!.clone());
}
/** Mano ya modelada: el pulgar y los cuatro dedos, cada uno en su hueso. */
export function pinHand(clay: Clay, hand: string, [thumb, ...four]: readonly BufferGeometry[]): void {
  clay.pin(hand, thumb!);
  digits(hand).forEach((b, i) => clay.pin(b, four[i]!));
}

/**
 * Cuánto se abre cada dedo, en radianes. Van uno detrás de otro, con el meñique por delante: respiran a
 * destiempo, se aflojan más los de fuera al cansarse y, cada pocos segundos de calma, repasan lo que
 * agarran. Al pegar no hay nada de esto: puño cerrado.
 */
export class Fingers {
  readonly open: readonly [number[], number[]] = [[0, 0, 0, 0], [0, 0, 0, 0]];
  private readonly x: readonly [number[], number[]] = [[0, 0, 0, 0], [0, 0, 0, 0]];
  private readonly wait = [1.6, 3.4];
  private clock = 0;
  private seed = 11;

  /** `weight`: lo que cuenta ahora la vida del cuerpo; `air`, de -1 a 1; `tired` y `calm`, de 0 a 1. */
  update(dt: number, weight: number, air: number, tired: number, calm: number): void {
    this.clock += dt;
    for (const side of [0, 1] as const) {
      this.wait[side]! -= dt;
      if (this.wait[side]! < -0.7) {
        this.seed = (this.seed * 16807) % 2147483647;
        this.wait[side] = 2.6 + (this.seed / 2147483647) * 4;
      }
      for (let i = 0; i < 4; i++) {
        const late = 3 - i;
        const t = (-this.wait[side]! - late * 0.09) / 0.3;
        const tap = t > 0 && t < 1 ? Math.sin(t * Math.PI) : 0;
        const goal = 0.045 + 0.028 * Math.sin(this.clock * 1.5 - late * 0.8 + side * 1.9) + 0.017 * air + tired * (0.07 + 0.024 * i) + tap * 0.16 * calm;
        const x = (this.x[side][i] = damp(this.x[side][i]!, goal, goal < this.x[side][i]! ? 18 : 9 + i * 2, dt));
        this.open[side][i] = Math.max(0, x * weight);
      }
    }
  }
}
