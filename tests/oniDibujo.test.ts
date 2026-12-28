import { Matrix4, PerspectiveCamera, Scene, Vector3, type SkinnedMesh, type Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { ticks } from '../src/core/time';
import { Effects } from '../src/render/fx/effects';
import { INA_LOOK } from '../src/render/characters/ina/look';
import type { SpiritOni } from '../src/render/characters/ina/oni';
import { PENULTIMA } from '../src/render/characters/ina/parts';
import type { InaRig } from '../src/render/characters/ina/rig';
import type { InaFlair } from '../src/render/characters/ina/flair';
import { FRENETISMO } from '../src/sim/combat/frenetismo';
import type { EnemyId } from '../src/sim/enemies/defs';
import { Driver, FLAT } from './helpers';

type Inner = Pick<SpiritOni, 'k'> & { veil: number; uniforms: { uWin: { value: Vector4[] } }; body: { mesh: SkinnedMesh }; depth: SkinnedMesh; pos: Vector3; yaw: number };
const feel = { shake() {}, kick() {}, screenFlash() {}, jolt() {}, flashScale: 1 } as unknown as ConstructorParameters<typeof Effects>[1];

async function stage(foes: [EnemyId, number, number][] = [['pabilo', 0, 3]]) {
  const d = await Driver.create(FLAT, 7, 'ina');
  const p = d.sim.player;
  d.sim.debug.freezeAi = d.sim.debug.invincible = true;
  const all = foes.map(([k, x, z]) => d.enemy(k, x, z));
  d.run(50);
  for (const e of all) e.hp = 1e6;
  const scene = new Scene();
  const rig = INA_LOOK.rig(scene) as InaRig;
  const fx = new Effects(scene, feel, INA_LOOK.tones);
  const flair = INA_LOOK.flair!(scene, fx, rig) as InaFlair;
  const oni = (): Inner => (flair as unknown as { oni: Inner }).oni;
  const cam = new PerspectiveCamera();
  const drawn = new Map<number, Vector3>();
  const frame = (...press: Parameters<Driver['tick']>): void => {
    d.tick(...press);
    for (const e of d.sim.events) rig.onEvent(e), flair.onEvent(e, p);
    for (const e of d.sim.enemies) drawn.set(e.id, new Vector3(e.pos.x, e.pos.y, e.pos.z));
    rig.update(p, 1, 1 / 60, d.sim.enemies, drawn);
    flair.update(p, { alpha: 1, dt: 1 / 60, sdt: 1 / 60, enemies: d.sim.enemies, drawn });
    cam.updateMatrixWorld();
    oni().body.mesh.onBeforeRender(null!, null!, cam, null!, null!, null!);
  };
  const run = (n: number): void => { for (let i = 0; i < n; i++) frame(); };
  const open = (): void => {
    d.sim.repique.charge = 1;
    frame('burst');
    for (let i = 0; i < 80 && !d.sim.oni.on; i++) frame();
  };
  const bone = (n: string): Matrix4 => oni().body.mesh.skeleton.bones[NAMES.indexOf(n)]!.matrixWorld;
  frame();
  return { d, p, all, rig, oni, cam, frame, run, open, bone };
}
const NAMES = ['tail', 'waist', 'chest', 'head', ...['UR', 'UL', 'LR', 'LL'].flatMap((n) => [`arm${n}`, `fore${n}`, `hand${n}`])];
const at = (m: Matrix4, y = 0): Vector3 => new Vector3(0, y, 0).applyMatrix4(m);

describe('El Oni', () => {
  it('sale en el segundo de aparición, se queda diez y se va del todo', async () => {
    const { d, p, oni, frame, run, open } = await stage();
    // El primer cuadro se dibuja a oscuras, para compilar.
    frame();
    expect(oni().body.mesh.visible).toBe(false);
    open();
    expect(oni().k).toBe(1);
    run(ticks(FRENETISMO.ms) - 2);
    expect(oni().k).toBe(1);
    for (let i = 0; i < 90 && (d.sim.oni.out || p.state === 'final'); i++) frame();
    run(40);
    expect(oni().k).toBe(0);
    expect([oni().body.mesh.visible, oni().depth.visible]).toEqual([false, false]);
  });

  it('ninguna mano se separa de su brazo ni de su arma, ataque lo que ataque', async () => {
    const { d, p, all, run, frame, open, bone } = await stage();
    open();
    let worst = 0;
    for (const w of ['penultima', 'ultima'] as const) for (const id of w === 'penultima' ? ['k1', 'k3', 'kraf', 'kh1', 'klh', 'klaunch', 'kplunge'] : ['r1', 'rh1', 'rlaunch']) {
      p.respawnAt(0, 0.05, 0, 0);
      d.sim.oni.left = 500;
      p.weapon = w;
      Object.assign(all[0]!.pos, { x: 1.5, z: 2 });
      run(6);
      p.startAttack(id);
      for (let i = 0; i < 45; i++) {
        frame();
        for (const n of ['UR', 'UL', 'LR', 'LL']) worst = Math.max(worst, at(bone(`fore${n}`), -0.6).distanceTo(at(bone(`hand${n}`))));
      }
    }
    // Lo que cede el brazo al estirarse; el puño mide 23 cm.
    expect(worst).toBeLessThan(0.06);
  });

  it('las katanas bajan cuando la simulación repite el corte', async () => {
    const { d, frame, run, open, bone, p } = await stage();
    open();
    run(20);
    const rest = at(bone('handUR')).y;
    p.startAttack('k1');
    let cut = false;
    for (let i = 0; i < 60 && !cut; i++) {
      frame();
      cut = d.sim.events.some((e) => e.type === 'oniCut');
    }
    expect(cut).toBe(true);
    // Delante de Ina y por debajo de donde descansan.
    expect(at(bone('handUR')).y).toBeLessThan(rest - 0.25);
    expect(at(bone('handUR'), PENULTIMA.tip * 1.7).z).toBeGreaterThan(p.pos.z + 0.6);
  });

  it('deja ver a Ina y los avisos que tape, sin borrarse entero', async () => {
    const { p, all, oni, cam, run, open } = await stage([['pabilo', 0, 4]]);
    const wins = () => oni().uniforms.uWin.value;
    cam.position.set(6, 2.5, 0);
    open();
    run(60);
    expect(oni().veil).toBeGreaterThan(0.85);
    cam.position.set(0, 3.1, -6.4);
    run(60);
    // A la espalda sigue viéndose, con la ventana delante de Ina.
    expect(oni().veil).toBeGreaterThan(0.6);
    expect(wins()[0]!.w).toBeLessThan(0.2);
    expect(Math.hypot(wins()[0]!.x - p.pos.x, wins()[0]!.z - p.pos.z)).toBeLessThan(0.1);
    expect(wins().slice(1).every((w) => w.w > 0.95)).toBe(true);
    // Sin mente no ataca de verdad: basta con que lo parezca. El destello dura 360 ms: a la mitad ya se ve.
    let state = 'ataque';
    Object.defineProperty(all[0]!, 'state', { get: () => state });
    run(ticks(180));
    const w = wins().slice(1).find((v) => v.w < 0.2)!;
    expect(Math.hypot(w.x - all[0]!.pos.x, w.z - all[0]!.pos.z)).toBeLessThan(0.3);
    state = 'acoso';
    run(40);
    expect(wins().slice(1).every((v) => v.w > 0.95)).toBe(true);
  });

  it('sigue a Ina con suavidad: ni se clava ni se queda atrás', async () => {
    const { d, p, oni, frame, run, open } = await stage([]);
    open();
    run(20);
    d.move = { x: 1, z: 0 };
    let jump = 0;
    let far = 0;
    const was = new Vector3().copy(oni().pos);
    for (let i = 0; i < 90; i++) {
      frame(...(i % 30 === 10 ? (['dodge'] as const) : []));
      jump = Math.max(jump, was.distanceTo(oni().pos));
      far = Math.max(far, Math.hypot(oni().pos.x - p.pos.x, oni().pos.z - p.pos.z));
      was.copy(oni().pos);
    }
    expect(jump).toBeLessThan(0.6);
    expect(far).toBeLessThan(4.5);
    d.move = { x: 0, z: 0 };
    run(60);
    expect(Math.hypot(oni().pos.x - p.pos.x, oni().pos.z - p.pos.z)).toBeLessThan(0.75);
  });
});
