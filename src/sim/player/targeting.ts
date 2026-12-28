import { distXZ, wrapAngle, yawTo, type Vec3 } from '../../core/math';
import type { Enemy } from '../enemies/enemy';
import type { Simulation } from '../sim';
import type { Player } from './player';

const SOFT_RANGE = 9;
const LOCK_RANGE = 26;
export const LOCK_BREAK = 32;

/**
 * Objetivo de un ataque sin fijado: el más cercano en la dirección del stick (o de la mirada).
 * El rival actual tiene ventaja: sin tocar el stick, un combo no salta de uno a otro.
 * Las campanas de llamada cuentan menos para no golpearlas sin querer en plena pelea.
 */
export function softTarget(pos: Vec3, aimYaw: number, steering: boolean, airborne: boolean, enemies: readonly Enemy[], current: Enemy | null = null, range = SOFT_RANGE): Enemy | null {
  let best: Enemy | null = null;
  let bestScore = Infinity;
  for (const e of enemies) {
    if (!e.alive) continue;
    const d = distXZ(pos, e.pos);
    const dy = Math.abs(e.pos.y - pos.y);
    if (d > range || dy > 6) continue;
    const off = Math.abs(wrapAngle(yawTo(pos, e.pos) - aimYaw));
    if (steering && off > 1.3 && d > 1.4) continue;
    let score = d + off * (steering ? 3.2 : 1.6) + dy * 0.5;
    if (e.def.brain === 'campana') score += 5;
    if (airborne && e.airborne) score -= 2.5;
    if (e === current && d < 5) score -= steering ? 0.4 : 1.6;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

/** Fijado: manda lo que la cámara tiene en el centro; si no hay nada delante, lo más cercano. */
export function lockCandidate(pos: Vec3, camYaw: number, enemies: readonly Enemy[]): Enemy | null {
  let best: Enemy | null = null;
  let bestScore = Infinity;
  for (const e of enemies) {
    if (!e.alive) continue;
    const d = distXZ(pos, e.pos);
    if (d > LOCK_RANGE) continue;
    const off = Math.abs(wrapAngle(yawTo(pos, e.pos) - camYaw));
    let score = d * 0.4 + off * 9 + (off > 1.1 ? 14 : 0);
    if (e.def.brain === 'campana') score += 8;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

export const HOOK_RANGE = 16;

/** A qué se agarra el gancho: el fijado manda; si no, lo que mejor quede en la dirección pedida. */
export function hookCandidate(sim: Simulation, p: Player): { enemy: Enemy | null; anchor: Vec3 | null } {
  const steering = Math.hypot(p.input.mx, p.input.mz) > 0.3;
  const aim = steering ? Math.atan2(p.input.mx, p.input.mz) : p.input.camYaw;
  const from = { x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z };
  const reach = (q: Vec3, lift: number): number | null => {
    const dx = q.x - from.x;
    const dy = q.y + lift - from.y;
    const dz = q.z - from.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > HOOK_RANGE || d < 0.5) return null;
    const wall = sim.physics.raycast(from.x, from.y, from.z, dx / d, dy / d, dz / d, d - 0.3);
    return wall ? null : d;
  };
  if (p.lock?.alive && reach(p.lock.pos, p.lock.height * 0.55) !== null) return { enemy: p.lock, anchor: null };

  let enemy: Enemy | null = null;
  let anchor: Vec3 | null = null;
  let best = Infinity;
  const consider = (q: Vec3, lift: number, extra: number, take: () => void): void => {
    const off = Math.abs(wrapAngle(yawTo(p.pos, q) - aim));
    if (off > 0.95) return;
    const d = reach(q, lift);
    if (d === null) return;
    const score = off * 9 + d * 0.35 + extra;
    if (score >= best) return;
    best = score;
    take();
  };
  for (const e of sim.enemies) {
    if (!e.alive || e.def.brain === 'campana') continue;
    consider(e.pos, e.height * 0.55, 0, () => ((enemy = e), (anchor = null)));
  }
  // En el aire, la argolla gana; desde el suelo cede ante un enemigo a tiro.
  for (const a of sim.level.anchors ?? []) if (a !== p.spent) consider(a, 0, p.grounded ? 3 : -3, () => ((anchor = a), (enemy = null)));
  return { enemy, anchor };
}

/** Siguiente objetivo a un lado del actual, visto desde la cámara. side: +1 derecha, -1 izquierda. */
export function cycleTarget(pos: Vec3, current: Enemy, side: 1 | -1, enemies: readonly Enemy[]): Enemy {
  const base = yawTo(pos, current.pos);
  let best = current;
  let bestOff = Infinity;
  for (const e of enemies) {
    if (!e.alive || e === current || distXZ(pos, e.pos) > LOCK_RANGE) continue;
    // El rumbo crece hacia +X, que en pantalla queda a la izquierda al mirar a +Z.
    let off = -wrapAngle(yawTo(pos, e.pos) - base) * side;
    if (off <= 0) off += Math.PI * 2;
    if (off < bestOff) {
      bestOff = off;
      best = e;
    }
  }
  return best;
}
