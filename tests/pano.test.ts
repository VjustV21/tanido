import { Matrix4, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CHARACTERS, PANO_BUILD, measured } from '../src/sim/characters';
import { FollowCamera } from '../src/render/camera';
import type { BodyRig } from '../src/render/bodyRig';
import { HEM, hang } from '../src/render/characters/pano/body';
import { PANO_LOOK } from '../src/render/characters/pano/look';
import { PanoRig } from '../src/render/characters/pano/rig';
import { Driver, FLAT } from './helpers';

type Inner = Omit<PanoRig, 'legs'> & { legs: { hip: Vector3; knee: Vector3 }[]; mRoot: Matrix4; frame: { part: string; m: Matrix4 }[]; frameN: number };

/** Metros que un muslo asoma por delante de la toga, el peor punto. */
function poke(rig: Inner): number {
  const inv = rig.frame.slice(0, rig.frameN).filter((f) => f.part.startsWith('bajo')).map((f) => ({ i: Number(f.part.slice(4)), m: f.m.clone().invert() }));
  const root = rig.mRoot;
  let worst = -1;
  const [p, q, axis, a, b] = Array.from({ length: 5 }, () => new Vector3());
  for (const { hip, knee } of rig.legs) {
    axis.subVectors(knee, hip).normalize();
    a.set(axis.y, -axis.x, 0).normalize();
    b.crossVectors(axis, a);
    for (let t = 0.12; t < 0.95; t += 0.06) for (let n = 0; n < 36; n++) {
      const c = (n / 36) * Math.PI * 2;
      p.lerpVectors(hip, knee, t).addScaledVector(a, Math.cos(c) * 0.153).addScaledVector(b, Math.sin(c) * 0.153).applyMatrix4(root);
      // Asoma si está dentro de algún paño a lo ancho y por fuera de todos los que lo tapan.
      let out = 9;
      for (const { i, m } of inv) {
        q.copy(p).applyMatrix4(m);
        const v = (0.05 - q.y) / HEM[i]!.l;
        const u = q.x / ((HEM[i]!.w / 2) * (1 + 0.3 * v));
        if (v > 0.05 && v < 0.94 && Math.abs(u) < 0.97 && q.z > -0.3) out = Math.min(out, q.z - hang(i, u, v)[2]);
      }
      if (out < 9) worst = Math.max(worst, out);
    }
  }
  return worst;
}

describe('Pano: modelo', () => {
  it('ni quieto ni corriendo asoman los muslos por la toga', async () => {
    const d = await Driver.create(FLAT, 7);
    const rig = PANO_LOOK.rig(new Scene()) as BodyRig as unknown as Inner;
    const frame = (n: number): number => {
      let w = -1;
      for (let i = 0; i < n; i++) {
        d.tick();
        d.sim.player.weapon = 'pala' as never;
        rig.update(d.sim.player, 1, 1 / 60, [], new Map());
        w = Math.max(w, poke(rig));
      }
      return w;
    };
    rig.present(PANO_LOOK.rest, 0.1);
    frame(120);
    expect(frame(60)).toBeLessThan(0.004);
    d.move.z = 1;
    expect(frame(120)).toBeLessThan(0.02);
  });

  it('la talla sale de un solo número: esqueleto, Pala, cápsula y cámara encogen lo mismo', async () => {
    const d = await Driver.create(FLAT, 7);
    const rig = PANO_LOOK.rig(new Scene()) as BodyRig as unknown as Inner;
    rig.present(PANO_LOOK.rest, 0.1);
    for (let i = 0; i < 120; i++) {
      d.tick();
      d.sim.player.weapon = 'pala' as never;
      rig.update(d.sim.player, 1, 1 / 60, [], new Map());
    }
    const k = PANO_BUILD.size;
    expect(k).toBe(0.85);
    // Todas las piezas llevan la misma talla: ninguna se queda grande.
    for (const { part, m } of rig.frame.slice(0, rig.frameN)) for (const a of [0, 1, 2]) expect(new Vector3().setFromMatrixColumn(m, a).length(), part).toBeCloseTo(k, 4);
    const { radius, height, eye } = measured(PANO_BUILD);
    expect(height).toBeCloseTo(2.06 * k);
    expect(eye).toBeLessThan(height);
    // El casco acaba donde la cápsula, y más ancho que nadie.
    const crown = new Vector3().setFromMatrixPosition(rig.frame.find((f) => f.part === 'head')!.m).y - rig.root.y;
    expect(height - crown).toBeGreaterThan(0.1);
    expect(height - crown).toBeLessThan(0.32);
    expect(radius).toBeGreaterThan(measured().radius);
    // A los otros tres no les cambia nada.
    for (const id of ['tanedora', 'yugen', 'mario'] as const) expect(measured(CHARACTERS[id].build)).toEqual({ radius: 0.4, height: 1.75, eye: 1.35 });
    expect(new FollowCamera(1, 0).eye).toBe(1.35);
  });
});
