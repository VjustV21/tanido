import { DEG, clamp, wrapAngle, type Vec3 } from '../../core/math';
import type { HitShape } from './types';

/** Volumen vulnerable: cilindro vertical apoyado en `pos`. */
export interface Hurtbox {
  pos: Vec3;
  radius: number;
  height: number;
}

/** ¿Toca la forma (colocada en origin/yaw) al cilindro? `scale` agranda el alcance (carga). */
export function overlaps(shape: HitShape, origin: Vec3, yaw: number, target: Hurtbox, scale = 1): boolean {
  const dx = target.pos.x - origin.x;
  const dz = target.pos.z - origin.z;
  const y0 = target.pos.y - origin.y;
  const y1 = y0 + target.height;

  if (shape.kind === 'arc') {
    if (y1 < shape.y0 || y0 > shape.y1) return false;
    const d = Math.hypot(dx, dz);
    if (d > shape.radius * scale + target.radius) return false;
    if (shape.halfAngle >= 180 || d <= target.radius) return true;
    const off = Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw));
    return off <= shape.halfAngle * DEG + Math.asin(clamp(target.radius / d, 0, 1));
  }

  // Al espacio local: x = izquierda, z = delante.
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const [ox, oy, oz] = shape.offset;

  if (shape.kind === 'sphere') {
    const r = shape.radius * scale;
    const dy = clamp(oy, y0, y1) - oy;
    const flat = Math.max(0, Math.hypot(lx - ox, lz - oz) - target.radius);
    return flat * flat + dy * dy <= r * r;
  }

  const [hx, hy, hz] = shape.half;
  if (y1 < oy - hy * scale || y0 > oy + hy * scale) return false;
  const ex = Math.max(0, Math.abs(lx - ox) - hx * scale);
  const ez = Math.max(0, Math.abs(lz - oz) - hz * scale);
  return ex * ex + ez * ez <= target.radius * target.radius;
}
