import { Matrix4, Quaternion, Vector3 } from 'three';

const d = new Vector3();
const x = new Vector3();
const y = new Vector3();
const z = new Vector3();
const basis = new Matrix4();

/**
 * Codo o rodilla de una cadena de dos huesos. `pole` indica hacia dónde se dobla.
 * Escribe la articulación en `mid` y acerca `end` si el objetivo queda fuera de alcance.
 */
export function solveTwoBone(root: Vector3, end: Vector3, l1: number, l2: number, pole: Vector3, mid: Vector3): void {
  d.subVectors(end, root);
  const max = (l1 + l2) * 0.999;
  let len = d.length();
  if (len < 1e-4) {
    d.set(0, -1, 0);
    len = 1e-4;
  } else {
    d.divideScalar(len);
  }
  if (len > max) {
    len = max;
    end.copy(root).addScaledVector(d, len);
  }
  const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  x.copy(pole).addScaledVector(d, -pole.dot(d));
  if (x.lengthSq() < 1e-6) x.set(0, 0, 1).addScaledVector(d, -d.z);
  x.normalize();
  mid.copy(root).addScaledVector(d, a).addScaledVector(x, h);
}

/** Matriz de un hueso cuyo eje -Y va de `from` a `to`, con `front` orientando su +Z. */
export function boneMatrix(from: Vector3, to: Vector3, front: Vector3, out: Matrix4, stretch = 1): Matrix4 {
  y.subVectors(from, to);
  if (y.lengthSq() < 1e-8) y.set(0, 1, 0);
  y.normalize();
  z.copy(front).addScaledVector(y, -front.dot(y));
  if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  x.crossVectors(y, z);
  basis.makeBasis(x, y, z);
  out.copy(basis);
  if (stretch !== 1) out.scale(d.set(1, stretch, 1));
  return out.setPosition(from);
}

const q = new Quaternion();
const one = new Vector3(1, 1, 1);
export function rigid(at: Vector3, rot: Quaternion, out: Matrix4, scale = one): Matrix4 {
  return out.compose(at, q.copy(rot), scale);
}
