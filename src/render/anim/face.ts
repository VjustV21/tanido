import { Euler, Matrix4, Vector3 } from 'three';
import { clamp, damp } from '../../core/math';
import type { SimEvent } from '../../sim/events';
import type { Player } from '../../sim/player/player';
import type { Clay } from '../clay';

type P3 = readonly [x: number, y: number, z: number];

/** Huesos de la cara. Nacen en el sitio de la cabeza: quien no los use no nota nada. */
export const FACE_BONES = ['parpado', 'cejaR', 'cejaL', 'mandibula', 'mirada'] as const;
export type FaceBone = (typeof FACE_BONES)[number];

/** Medidas de una cara, en el espacio de la cabeza y por su lado izquierdo (+X). */
export interface FaceDef {
  /** Centro de los globos: los párpados giran sobre la línea que los une. */
  eye: P3;
  /** Radianes que baja el párpado para cerrar. Sin él, la cara no parpadea. */
  lid?: number;
  /** Centro de la ceja y hasta dónde tira de la piel. */
  brow?: { at: P3; r: number };
  /** Punto del mentón, hasta dónde llega la mandíbula, dónde gira y a qué altura está la boca: de ahí para arriba no cede. */
  jaw?: { at: P3; r: number; hinge: readonly [y: number, z: number]; mouth: number; open?: number };
  /** Metros que se desplaza el iris de lado a lado. */
  look?: number;
}

/** Añade los huesos de la cara a una postura de modelado. */
export function faceBones(bind: Map<string, Matrix4>): void {
  for (const b of FACE_BONES) bind.set(b, bind.get('head')!.clone());
}
/** La piel de cejas y mandíbula pasa a seguir a su hueso, cada vez menos hacia el borde. */
export function flexFace(clay: Clay, { brow, jaw }: FaceDef): void {
  const near = (x: number, y: number, z: number, [a, b, c]: P3, r: number): number => Math.max(0, 1 - ((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) / (r * r));
  if (brow) {
    const { at: [bx, by, bz], r } = brow;
    // La ceja es ancha y baja: la caída es más corta en altura.
    for (const s of [-1, 1] as const) clay.flex(s < 0 ? 'cejaR' : 'cejaL', 'head', (x, y, z) => Math.min(1, 1.5 * near(x, by + (y - by) * 1.7, z, [s * bx, by, bz], r)));
  }
  if (jaw) {
    const { at, r, mouth } = jaw;
    clay.flex('mandibula', 'head', (x, y, z) => Math.min(1, 1.35 * near(x, y, z, at, r)) * clamp((mouth - y) / 0.004, 0, 1));
  }
}

/**
 * Lo que hace la cara: parpadea, mira a quien tiene delante, frunce al pegar, se encoge al recibir y
 * jadea al cansarse. Se resuelve con cinco huesos que cuelgan de la cabeza.
 */
export class Face {
  /** En los retratos, quieta y con los ojos abiertos. */
  posing = false;
  /** Hacia dónde miran los ojos, de -1 a 1: a su izquierda y arriba. */
  readonly gaze = { x: 0, y: 0 };
  /** Párpado, de 0 (abierto) a 1. */
  shut = 0;
  private clock = 0;
  private blinkAt = 1.8;
  private blinkT = 9;
  private pain = 0;
  private effort = 0;
  private open = 0;
  private lift = 0;
  private knit = 0;
  private wander = { x: 0, y: 0, wait: 1 };
  private seed = 31;
  private readonly m = new Matrix4();
  private readonly n = new Matrix4();
  private readonly e = new Euler();
  private readonly v = new Vector3();

  constructor(readonly def: FaceDef) {}

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  onEvent(e: SimEvent): void {
    if (e.type === 'playerHit') (this.pain = 1), (this.blinkT = 0);
    else if (e.type === 'swing') this.effort = Math.max(this.effort, e.power === 'ligero' ? 0.55 : 1);
    else if (e.type === 'dodge') this.blinkAt = Math.min(this.blinkAt, this.clock + 0.3);
  }

  /** `head`: la cabeza en el mundo. `target`: a quién mira, también en el mundo. */
  update(p: Player, dt: number, air: number, tired: number, head: Matrix4, target: Vector3 | null): void {
    this.clock += dt;
    this.pain = damp(this.pain, 0, 3.2, dt);
    this.effort = damp(this.effort, p.state === 'ataque' && p.charge > 0 ? 1 : 0, 4.5, dt);
    const down = p.state === 'muerta';
    if (this.posing) {
      this.shut = this.open = this.lift = this.knit = this.gaze.x = this.gaze.y = 0;
      return;
    }
    if (this.clock > this.blinkAt) {
      this.blinkT = 0;
      // De vez en cuando, dos seguidos.
      this.blinkAt = this.clock + (this.rand() < 0.18 ? 0.28 : 1.9 + this.rand() * 3.6 - tired);
    }
    this.blinkT += dt;
    // Cierra en 60 ms y abre en el doble.
    const blink = this.blinkT < 0.06 ? this.blinkT / 0.06 : clamp(1 - (this.blinkT - 0.08) / 0.13, 0, 1);
    this.shut = down ? damp(this.shut, 1, 5, dt) : Math.max(blink, this.pain * 0.75, this.effort * 0.18, tired * 0.22);

    const w = this.wander;
    w.wait -= dt;
    if (w.wait <= 0) {
      w.wait = 0.7 + this.rand() * 2.4;
      w.x = (this.rand() - 0.5) * 0.9;
      w.y = (this.rand() - 0.5) * 0.4;
    }
    let [gx, gy] = [w.x, w.y];
    if (target) {
      const { x, y, z } = this.v.copy(target).applyMatrix4(this.n.copy(head).invert());
      const [ex, ey, ez] = [x, y - this.def.eye[1], Math.max(0.15, z - this.def.eye[2])];
      if (z > 0) gx = clamp((ex / ez) * 1.1, -1, 1) + w.x * 0.08, gy = clamp((ey / ez) * 1.1, -1, 1);
    }
    // Los ojos saltan de un sitio a otro; no se deslizan.
    this.gaze.x = damp(this.gaze.x, gx, 34, dt);
    this.gaze.y = damp(this.gaze.y, gy, 34, dt);

    const pant = tired > 0.25 ? (tired - 0.25) * (0.75 + 0.45 * air) : 0;
    this.open = damp(this.open, down ? 0.35 : Math.max(this.pain * 0.9, pant, this.effort * 0.38), 16, dt);
    this.knit = damp(this.knit, Math.max(this.pain, this.effort, p.target ? 0.35 : 0), 14, dt);
    this.lift = damp(this.lift, down ? 0 : this.pain * 0.4 - this.effort * 0.6 + this.gaze.y * 0.5 + Math.sin(this.clock * 0.51) * 0.25, 10, dt);
  }

  /** Matriz de un hueso de la cara respecto a la cabeza. */
  local(bone: FaceBone): Matrix4 {
    const { m, n, def } = this;
    const about = (x: number, y: number, z: number, rx: number, rz: number, up = 0): Matrix4 =>
      m.makeRotationFromEuler(this.e.set(rx, 0, rz)).setPosition(x, y + up, z).multiply(n.makeTranslation(-x, -y, -z));
    if (bone === 'parpado') return about(0, def.eye[1], def.eye[2], this.shut * (def.lid ?? 0) - this.gaze.y * 0.09, 0);
    if (bone === 'mirada') return m.makeTranslation(this.gaze.x * (def.look ?? 0), this.gaze.y * (def.look ?? 0) * 0.6, 0);
    if (bone === 'mandibula') {
      const j = def.jaw;
      return j ? about(0, j.hinge[0], j.hinge[1], this.open * (j.open ?? 0.17), 0) : m.identity();
    }
    const b = def.brow;
    if (!b) return m.identity();
    const s = bone === 'cejaR' ? -1 : 1;
    // Nunca las dos iguales: la derecha va siempre un poco más alta.
    return about(s * b.at[0], b.at[1], b.at[2], 0, s * (this.knit * 0.2 - this.pain * 0.34), this.lift * 0.0042 - this.knit * 0.003 + (s < 0 ? 0.0009 : 0) * (1 + this.lift));
  }
}
