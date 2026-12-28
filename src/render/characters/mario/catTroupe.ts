import { Color, Euler, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { clamp, damp, dampAngle } from '../../../core/math';
import { MAX_CATS, type Cat } from '../../../sim/cats';
import { Batches, NO_FLASH, type Flash } from '../../batch';
import { ghostMaterial } from '../../bodyRig';
import { cached } from '../../geo';
import { wornMaterial } from '../../world/material';
import { CAT, CAT_PARTS, buildCats, type CatPart } from './catBody';

/** Tamaño de los gatos en el juego: pequeños, pero que se lean desde la cámara. */
export const CAT_SIZE = 1.45;

/** Postura de un gato. Ángulos en radianes; las patas giran desde la cadera: positivo, hacia delante. */
export interface CatPose {
  /** Inclinación del cuerpo (positivo, hocico arriba), altura extra y estirón a lo largo. */
  pitch: number;
  roll: number;
  lift: number;
  long: number;
  /** Delanteras y traseras, izquierda y derecha. */
  legs: readonly [number, number, number, number];
  nod: number;
  look: number;
  /** Arranque de la cola y cuánto se curva cada tramo. */
  tail: number;
  curl: number;
  wag: number;
  /** Párpados: 0 abiertos, 1 cerrados. A medias, mira mal. */
  lids?: number;
}
export const STAND: CatPose = { pitch: 0, roll: 0, lift: 0, long: 1, legs: [0, 0, 0, 0], nod: 0, look: 0, tail: 0.5, curl: 0.3, wag: 0 };

interface Shown {
  yaw: number;
  pitch: number;
  size: number;
}

/** Dibuja gatos: los de la partida, los de la cadena y los de los menús. Todos salen de la misma malla. */
export class CatTroupe {
  private readonly parts: Batches<`${CatPart}${number}`>;
  private readonly ghost: Batches<CatPart> | null;
  private readonly shown = new Map<number, Shown>();
  /** Dónde han quedado los ojos del último gato de luz. */
  readonly eyes = [new Vector3(), new Vector3()] as const;
  private readonly body = new Matrix4();
  private readonly head = new Matrix4();
  private readonly m = new Matrix4();
  private readonly tight = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  private readonly one = new Vector3(1, 1, 1);

  constructor(scene: Object3D, big = true) {
    const geos = cached('gatos', buildCats);
    this.parts = new Batches(scene, geos, wornMaterial({ rim: 0.9 }), MAX_CATS * 4);
    // El gigante es la misma malla, hecha de luz.
    const own = cached('gatos-luz', () => Object.fromEntries(CAT_PARTS.map((k) => [k, geos[`${k}0`]!])) as Record<CatPart, (typeof geos)['cuerpo0']>);
    this.ghost = big ? new Batches(scene, own, ghostMaterial(), 8, false) : null;
  }

  /** `at`: el suelo bajo el gato. Con `light`, hecho de luz de ese color. */
  draw(coat: number, at: Vector3, yaw: number, size: number, o: CatPose, light?: Color): void {
    const flash: Flash = light ? { r: light.r, g: light.g, b: light.b, boost: 0 } : NO_FLASH;
    const put = (k: CatPart): void => (light ? this.ghost!.push(k, this.m, flash) : this.parts.push(`${k}${coat}`, this.m, flash));
    this.p.set(at.x, at.y + (CAT.leg + o.lift) * size, at.z);
    this.body.compose(this.p, this.q.setFromEuler(this.e.set(-o.pitch, yaw, o.roll, 'YXZ')), this.s.set(size, size, size * o.long));
    this.m.copy(this.body);
    put('cuerpo');
    this.join(CAT.neck, -o.nod - o.pitch * -0.55, o.look, 0, o.long);
    put('cabeza');
    if (light) this.eyes.forEach((v, i) => v.set(i ? -0.032 : 0.032, 0.018, 0.074).applyMatrix4(this.m));
    if (o.lids && !light) {
      this.head.copy(this.m);
      const open = 1 - o.lids;
      for (const s of [-1, 1]) {
        const [x, y, z] = CAT.eye;
        this.tight.compose(this.p.set(s * x, y + open * 0.021, z + 0.0015), this.q.setFromEuler(this.e.set(0, s * 0.42, s * Math.min(0.42, open), 'YXZ')), this.one);
        this.m.multiplyMatrices(this.head, this.tight);
        put('parpado');
      }
    }
    for (let i = 0; i < 4; i++) {
      const [x, y, z] = i < 2 ? CAT.front : CAT.rear;
      this.join([i % 2 ? -x : x, y, z], -o.legs[i]!, 0, 0, o.long);
      put('pata');
    }
    // La cola, tramo a tramo.
    this.join(CAT.tail, -Math.PI / 2 + o.tail, 0, o.wag, o.long);
    put('cola');
    for (let i = 0; i < 3; i++) {
      this.m.multiply(this.tight.compose(this.p.set(0, CAT.link, 0), this.q.setFromEuler(this.e.set(o.curl, 0, o.wag, 'YXZ')), this.one));
      put('cola');
    }
  }
  private join(at: readonly [number, number, number], rx: number, ry: number, rz: number, long: number): void {
    // Lo que cuelga del cuerpo no se estira con él.
    this.m.compose(this.p.set(at[0], at[1], at[2]), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), this.s.set(1, 1, 1));
    if (long !== 1) this.m.premultiply(this.tight.makeScale(1, 1, 1 / long)).setPosition(at[0], at[1], at[2]);
    this.m.premultiply(this.body);
  }

  /** Los gatos del Trigo, a `alpha` entre dos ticks. */
  play(cats: readonly Cat[], alpha: number, dt: number, clock: number): void {
    for (const id of this.shown.keys()) if (!cats.some((k) => k.id === id)) this.shown.delete(id);
    const at = new Vector3();
    for (const k of cats) {
      const [dx, dy, dz] = [k.pos.x - k.prev.x, k.pos.y - k.prev.y, k.pos.z - k.prev.z];
      const flat = Math.hypot(dx, dz);
      let s = this.shown.get(k.id);
      if (!s) this.shown.set(k.id, (s = { yaw: k.yaw, pitch: 0, size: 0.35 }));
      s.yaw = dampAngle(s.yaw, k.yaw, 26, dt);
      s.size = damp(s.size, 1, 22, dt);
      at.set(k.prev.x + dx * alpha, k.prev.y + dy * alpha, k.prev.z + dz * alpha);
      const o = catPose(k, clock, clamp(Math.atan2(dy, Math.max(flat, 0.03)), -0.9, 0.9));
      s.pitch = damp(s.pitch, o.pitch, 24, dt);
      // En el aire, `pos` es el centro del cuerpo; en el suelo, los pies.
      const airborne = k.act === 'salta' || k.act === 'agarra' || (k.act === 'cae' && k.vel.y > -6);
      if (airborne) at.y -= CAT.leg * CAT_SIZE * 0.8;
      this.draw(k.coat, at, s.yaw, CAT_SIZE * s.size, { ...o, pitch: s.pitch });
    }
  }

  flush(): void {
    this.parts.flush();
    this.ghost?.flush();
  }
}

/** Qué cuerpo pone cada gato según lo que esté haciendo. */
function catPose(k: Cat, clock: number, slope: number): CatPose {
  const w = Math.sin(clock * 9 + k.id * 1.7);
  switch (k.act) {
    case 'corre': {
      // Galope: se encoge y se estira entero.
      const a = clock * 25 + k.id * 1.3;
      const [f, r] = [Math.sin(a), Math.sin(a + 2.3)];
      return { ...STAND, pitch: Math.cos(a) * 0.16, lift: Math.max(0, Math.sin(a + 1)) * 0.07, long: 1.06 + Math.sin(a) * 0.12, legs: [f * 1.05, Math.sin(a - 0.5) * 1.05, r * 1.05, Math.sin(a + 1.9) * 1.05], nod: -Math.cos(a) * 0.12, tail: 1.15, curl: -0.12 + 0.1 * f };
    }
    case 'salta':
      if (k.order.mode === 'llueve') return { ...STAND, legs: [0.5, 0.35, -0.35, -0.5], roll: w * 0.12, nod: -0.3, tail: 1.5, curl: 0.05, wag: w * 0.2 };
      if (k.order.mode === 'aupa') return { ...STAND, pitch: 1.15, legs: [2.3, 2.1, -0.3, 0.2], nod: 0.5, tail: 0.2 };
      // Las uñas por delante.
      return { ...STAND, pitch: slope, long: 1.18, legs: [1.45, 1.25, -1.2, -1.35], nod: 0.15, tail: 0.1, curl: 0.12 };
    case 'agarra': {
      const a = clock * 17 + k.id * 2;
      return { ...STAND, pitch: 1.3, roll: Math.sin(clock * 6 + k.id) * 0.14, legs: [1 + Math.max(0, Math.sin(a)) * 0.7, 1 + Math.max(0, -Math.sin(a)) * 0.7, 0.6 + Math.sin(a) * 0.25, 0.6 - Math.sin(a) * 0.25], nod: 0.3, look: w * 0.3, tail: -0.3, curl: 0.3, wag: w * 0.3 };
    }
    case 'cae':
      return k.vel.y > 0
        ? { ...STAND, pitch: 0.25, long: 0.9, legs: [0.7, 0.55, 0.5, 0.35], tail: 1.2, curl: 0.2, wag: w * 0.2 }
        : { ...STAND, pitch: -0.12, legs: [0.32, 0.2, -0.2, -0.32], tail: 1.4, curl: 0.1, wag: w * 0.25 };
    case 'posa': {
      // Aterriza hundiéndose un poco y mira a otro lado, como si nada.
      const dip = Math.max(0, 1 - k.t / 7);
      return { ...STAND, lift: -0.045 * dip, legs: [0.35 * dip, 0.3 * dip, -0.35 * dip, -0.3 * dip], look: Math.sin(k.id * 2.3) * 0.9 * (1 - dip), nod: 0.12, tail: 1.35, curl: 0.22, wag: w * 0.18 };
    }
  }
}
