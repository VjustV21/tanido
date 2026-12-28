import RAPIER from '@dimforge/rapier3d-compat';
import { DT } from '../core/time';
import type { Vec3 } from '../core/math';
import type { LevelDef, Solid } from './level/types';

// Grupos de colisión: (pertenencia << 16) | con quién choca.
const STATIC = 0x0001;
const CHARACTER = 0x0002;
const DEBRIS = 0x0004;
const groups = (member: number, filter: number): number => (member << 16) | filter;
const QUERY_STATIC = groups(CHARACTER, STATIC);
/** Aire que el controlador deja siempre entre la cápsula y lo que toca. El dibujo lo descuenta: los pies, en el suelo. */
export const SKIN = 0.03;
/** Lo que ese margen puede ceder sin que sea un fallo del barrido. */
const GIVE = 0.004;

export interface MoveResult {
  dx: number;
  dy: number;
  dz: number;
  grounded: boolean;
}

export interface RayHit {
  dist: number;
  nx: number;
  ny: number;
  nz: number;
  runnable: boolean;
}

/** Cápsula cinemática que choca con el escenario. Entre personajes hay separación suave aparte. */
export class CharacterBody {
  constructor(
    private readonly phys: Physics,
    readonly collider: RAPIER.Collider,
    private readonly halfTotal: number,
  ) {}

  teleport(p: Vec3): void {
    this.collider.setTranslation({ x: p.x, y: p.y + this.halfTotal, z: p.z });
  }

  move(p: Vec3, dx: number, dy: number, dz: number, snap: boolean): MoveResult {
    this.teleport(p);
    const m = this.phys.sweep(this.collider, dx, dy, dz, snap);
    return dy <= 0 ? this.held(p, m) : m;
  }

  /**
   * El barrido de Rapier pierde a veces el contacto con un suelo cilíndrico y deja pasar la gravedad
   * de ese tick; sobre su eje, un tick tras otro. Nadie baja del suelo que tiene bajo los pies.
   */
  private held(p: Vec3, m: MoveResult): MoveResult {
    const tall = this.halfTotal;
    const hit = this.phys.raycast(p.x + m.dx, p.y + tall, p.z + m.dz, 0, -1, 0, tall + SKIN - m.dy + 0.05);
    if (!hit || hit.dist < tall * 0.5) return m;
    const least = Math.min(0, tall + SKIN - GIVE - hit.dist);
    if (m.dy >= least) return m;
    m.dy = least;
    m.grounded = true;
    return m;
  }

  dispose(): void {
    this.phys.world.removeCollider(this.collider, false);
  }
}

let ready: Promise<void> | null = null;

export class Physics {
  readonly world: RAPIER.World;
  private readonly kcc: RAPIER.KinematicCharacterController;
  private readonly runnable = new Set<number>();
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });

  static async create(level: LevelDef): Promise<Physics> {
    ready ??= RAPIER.init();
    await ready;
    return new Physics(level);
  }

  private constructor(level: LevelDef) {
    this.world = new RAPIER.World({ x: 0, y: -22, z: 0 });
    this.world.timestep = DT;
    for (const s of level.solids) this.addSolid(s);
    this.kcc = this.world.createCharacterController(SKIN);
    this.kcc.setSlideEnabled(true);
    this.kcc.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.kcc.enableAutostep(0.4, 0.2, false);
    // Un primer paso construye las estructuras de consulta.
    this.world.step();
  }

  /** Pieza del escenario. Quien la guarde puede moverla o quitarla después. */
  addSolid(s: Solid): RAPIER.Collider {
    const desc =
      s.kind === 'box'
        ? RAPIER.ColliderDesc.cuboid(s.h[0], s.h[1], s.h[2])
        : RAPIER.ColliderDesc.cylinder(s.hh, s.r);
    desc.setTranslation(s.c[0], s.c[1], s.c[2]);
    if (s.kind === 'box' && s.ry) {
      desc.setRotation({ x: 0, y: Math.sin(s.ry / 2), z: 0, w: Math.cos(s.ry / 2) });
    }
    desc.setCollisionGroups(groups(STATIC, CHARACTER | DEBRIS));
    desc.setFriction(0.8);
    const col = this.world.createCollider(desc);
    if (s.kind === 'box' && s.runnable) this.runnable.add(col.handle);
    return col;
  }
  removeSolid(col: RAPIER.Collider): void {
    this.world.removeCollider(col, true);
  }

  addCharacter(radius: number, height: number): CharacterBody {
    const half = height / 2;
    const desc = RAPIER.ColliderDesc.capsule(Math.max(0.05, half - radius), radius);
    desc.setCollisionGroups(groups(CHARACTER, STATIC | DEBRIS));
    return new CharacterBody(this, this.world.createCollider(desc), Math.max(half, radius + 0.05));
  }

  sweep(col: RAPIER.Collider, dx: number, dy: number, dz: number, snap: boolean): MoveResult {
    if (snap) this.kcc.enableSnapToGround(0.3);
    else this.kcc.disableSnapToGround();
    this.kcc.computeColliderMovement(col, { x: dx, y: dy, z: dz }, undefined, QUERY_STATIC);
    const m = this.kcc.computedMovement();
    return { dx: m.x, dy: m.y, dz: m.z, grounded: this.kcc.computedGrounded() };
  }

  /** `dir` debe estar normalizado. Solo ve el escenario. */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): RayHit | null {
    this.ray.origin = { x: ox, y: oy, z: oz };
    this.ray.dir = { x: dx, y: dy, z: dz };
    const hit = this.world.castRayAndGetNormal(this.ray, max, true, undefined, QUERY_STATIC);
    if (!hit) return null;
    return {
      dist: hit.timeOfImpact,
      nx: hit.normal.x,
      ny: hit.normal.y,
      nz: hit.normal.z,
      runnable: this.runnable.has(hit.collider.handle),
    };
  }

  addDebris(p: Vec3, half: number, vel: Vec3, spin: Vec3): RAPIER.RigidBody {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z)
        .setLinvel(vel.x, vel.y, vel.z)
        .setAngvel(spin)
        .setAngularDamping(0.6),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(half, half * 0.7, half)
        .setCollisionGroups(groups(DEBRIS, STATIC | CHARACTER))
        .setRestitution(0.35)
        .setDensity(1),
      body,
    );
    return body;
  }

  step(): void {
    this.world.step();
  }

  /** Devuelve la memoria de WebAssembly. Después no se puede usar. */
  dispose(): void {
    this.world.free();
  }
}
