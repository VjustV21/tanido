import { type Matrix4, Vector3 } from 'three';
import { clamp } from '../../../core/math';
import { HORN } from './parts';

/** Pierna en espacio raíz. */
export interface Leg {
  hip: Vector3;
  knee: Vector3;
  foot: Vector3;
}

/** Bolas que ocupa el saxofón, a lo largo del tubo: [y, z, radio] en su espacio. */
const BULK = [
  [-0.24, 0.246, 0.032], [-0.35, 0.25, 0.037], [-0.47, 0.255, 0.044], [-0.59, 0.26, 0.05], [-0.7, 0.29, 0.056], [-0.738, 0.355, 0.06], [-0.66, 0.437, 0.065],
  [-0.55, 0.455, 0.074], [-0.44, 0.47, 0.098], [-0.35, 0.495, 0.125], [-0.28, 0.54, 0.17], [-0.245, 0.572, 0.205],
] as const;
/** Radio del pantalón con sus pliegues: muslo, y espinilla de la rodilla al tobillo. */
const THIGH = 0.152;
const CALF = [0.168, 0.12] as const;
const HIPS = 0.215;

const at = new Vector3();
const near = new Vector3();
const seg = new Vector3();

/** Aparta la bola del segmento lo que se meta en él. Devuelve cuánto era. */
function shove(ball: Vector3, r: number, a: Vector3, b: Vector3, ra: number, rb: number, front: number, push: Vector3): number {
  seg.subVectors(b, a);
  const k = clamp(near.subVectors(ball, a).dot(seg) / (seg.lengthSq() || 1), 0, 1);
  near.copy(a).addScaledVector(seg, k);
  const deep = r + ra + (rb - ra) * k - ball.distanceTo(near);
  if (deep <= 0) return 0;
  near.subVectors(ball, near);
  // Hacia fuera, nunca hacia dentro: un saxofón a la izquierda sale por la izquierda.
  // Con un muro a ese lado (`front`), por delante.
  near.x = (Math.abs(near.x) + 0.05) * (1 - front);
  near.z = near.z + (Math.abs(near.z) + 0.05 - near.z) * front;
  near.y *= 0.3;
  push.addScaledVector(near.normalize(), deep);
  return deep;
}

/**
 * Separa el saxofón de las piernas y de la cadera. Escribe en `out` el empujón, en espacio raíz, y
 * devuelve lo más que se metía antes de apartarlo.
 */
export function clearLegs(horn: Matrix4, legs: readonly Leg[], hip: Vector3, out: Vector3, passes = 5, front = 0): number {
  out.set(0, 0, 0);
  let worst = 0;
  for (let n = 0; n < passes; n++) {
    let moved = false;
    for (const [y, z, r] of BULK) {
      at.set(0, y, z).applyMatrix4(horn).add(out);
      let deep = shove(at, r, hip, hip, HIPS, HIPS, front, out);
      for (const l of legs) {
        deep = Math.max(deep, shove(at, r, l.hip, l.knee, THIGH - 0.02, THIGH, front, out), shove(at, r, l.knee, l.foot, CALF[0], CALF[1], front, out));
      }
      if (n === 0) worst = Math.max(worst, deep);
      moved ||= deep > 0.001;
    }
    if (!moved) break;
  }
  return worst;
}

/** La correa: de la anilla del pecho al enganche, colgando lo que le sobre. */
export function strapSag(a: Vector3, b: Vector3, length: number): number {
  const d = a.distanceTo(b);
  return d >= length ? 0 : Math.sqrt((3 / 8) * d * (length - d)) + (length - d) * 0.12;
}
/** Correa del saxofón, de anilla a anilla. */
export const STRAP = 0.34;
export const HOOK = HORN.strap;
