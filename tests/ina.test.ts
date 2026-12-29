import { Matrix4, Scene, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import type { BodyRig } from '../src/render/bodyRig';
import { FLOW, FOLD, HEM, coatDepth } from '../src/render/characters/ina/coat';
import { PENULTIMA, SHEATHED, sori } from '../src/render/characters/ina/parts';
import { STANCES, type StanceName } from '../src/render/characters/ina/poses';
import { INA_LOOK } from '../src/render/characters/ina/look';
import { Driver, FLAT } from './helpers';

type Inner = Pick<BodyRig, 'update' | 'hide' | 'hands'> & {
  hold(name: StanceName | null): void;
  mRoot: Matrix4; mHip: Matrix4; frame: { part: string; id: string; m: Matrix4 }[]; frameN: number; ghost: { parts: Record<string, { mesh: { geometry: BufferGeometry } }> };
};
/** Una vara: puntos de su eje y su grueso, en el espacio de la pelvis. */
type Rod = { at: Vector3; r: number }[];
const rod = (n: number, from: number, to: number, r: number, bend: (y: number) => number): Rod =>
  Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1)).map((y) => ({ at: new Vector3(0, y, bend(y)).applyMatrix4(SHEATHED), r }));
const SAYA = rod(28, PENULTIMA.blade + 0.03, PENULTIMA.sheath, 0.0175, sori);
const HILT = rod(14, PENULTIMA.end, PENULTIMA.guard, 0.0165, () => 0);
const GUN = ['revolver', 'tambor', 'funda'] as const;

async function stage(name: StanceName | null) {
  const d = await Driver.create(FLAT, 7, 'ina');
  const rig = INA_LOOK.rig(new Scene()) as unknown as Inner;
  rig.hold(name);
  const run = (n: number, each?: () => void): void => {
    for (let i = 0; i < n; i++) {
      d.tick();
      rig.update(d.sim.player, 1, 1 / 60, [], new Map());
      each?.();
    }
  };
  const seen = () => rig.frame.slice(0, rig.frameN);
  const at = (id: string): Matrix4 => seen().find((f) => f.id === id)!.m;
  /** Todos los vértices de una pieza, donde se ven. */
  const points = (id: string): Vector3[] => {
    const g = rig.ghost.parts[id]!.mesh.geometry.getAttribute('position');
    return Array.from({ length: g.count }, (_, i) => new Vector3().fromBufferAttribute(g, i).applyMatrix4(at(id)));
  };
  /** Lo hondo que está un punto bajo la cara de fuera de la chaqueta, con cada cuarto del vuelo abierto lo que toque. */
  const under = (p: Vector3): number => {
    let best = -9;
    FLOW.forEach(([sx, sz], i) => {
      const q = p.clone().applyMatrix4(at(`vuelo${i}`).clone().invert());
      if (q.x * sx > -0.015 && q.z * sz > -0.015 && q.y < FOLD) best = Math.max(best, q.y < HEM ? 9 : coatDepth(q.x, q.y, q.z));
    });
    const q = p.clone().applyMatrix4(at('pelvis').clone().invert());
    if (q.y >= FOLD - 0.02) best = Math.max(best, coatDepth(q.x, q.y, q.z));
    // Entre dos cuartos abiertos hacia lados opuestos solo hay tela tensa.
    return best < -8 ? 9 : best;
  };
  const least = (ids: readonly string[], of: (p: Vector3) => number): number => ids.reduce((best, id) => points(id).reduce((b, p) => Math.min(b, of(p)), best), 9);
  /** Aire entre unas piezas y una vara de la cadera. */
  const gap = (ids: readonly string[], r: Rod): number => {
    const inv = new Matrix4().multiplyMatrices(rig.mRoot, rig.mHip).invert();
    return least(ids, (p) => (p.applyMatrix4(inv), Math.min(...r.map((s) => p.distanceTo(s.at) - s.r))));
  };
  return { d, rig, run, seen, at, points, under, least, gap };
}
const DOWN = (m: Matrix4): Vector3 => new Vector3().setFromMatrixColumn(m, 1).negate();
const say = (...a: unknown[]): void => void (process.env.VER && console.log(...a));

describe('Ina: modelo', () => {
  it('mide entre la Tañedora y Yugen, con los pies en el suelo y la izquierda en la empuñadura', async () => {
    const { rig, run, seen, points, at } = await stage(null);
    run(150);
    let [lo, hi] = [9, -9];
    for (const f of seen()) if (rig.hide!.bones.includes(f.id)) for (const { y } of points(f.id)) (lo = Math.min(lo, y)), (hi = Math.max(hi, y));
    say('alto', hi - lo, 'suelo', lo, 'triángulos', rig.hide!.geometry.index!.count / 3);
    // Coronilla de la Tañedora, sin sombrero: 1,86. La de Yugen, sin moño: 2,03.
    expect(hi - lo).toBeGreaterThan(1.88);
    expect(hi - lo).toBeLessThan(2.0);
    expect(Math.abs(lo)).toBeLessThan(0.006);
    expect(rig.hands[1].distanceTo(new Vector3(0, 0.03, 0).applyMatrix4(at('katana')))).toBeLessThan(0.02);
    expect(seen().map((f) => f.id)).toEqual(expect.arrayContaining(['puñoL', 'manoR']));
  });

  it('el revólver no asoma ni roza la chaqueta, y la tela libra la vaina y las piernas, quieta o corriendo', async () => {
    const { d, run, under, least, gap } = await stage(null);
    const worst: Record<string, number> = {};
    const look = (when: string) => (): void => {
      const now = {
        revólver: least(GUN, under), piernas: least(['thigh', 'thigh:1'], under), vaina: gap(['vuelo0', 'vuelo1', 'vuelo2', 'vuelo3', 'chest', 'uarmL', 'farmL'], SAYA),
        puño: gap(['vuelo1', 'vuelo3', 'chest', 'uarmL', 'farmL'], HILT), 'vaina-pierna': gap(['thigh', 'thigh:1', 'shin', 'shin:1'], SAYA),
      };
      for (const [k, v] of Object.entries(now)) worst[`${when} ${k}`] = Math.min(v, worst[`${when} ${k}`] ?? 9);
    };
    run(120);
    run(1, look('quieta'));
    d.move.z = 1;
    run(24);
    let n = 0;
    run(42, () => void (n++ % 3 || look('corre')()));
    say(worst);
    for (const [k, air] of Object.entries(worst)) expect(air, k).toBeGreaterThan(k.endsWith('revólver') ? 0.017 : 0);
  }, 60000);

  it('es diestra: la derecha maneja una sola arma y la izquierda nunca suelta la katana', async () => {
    for (const name of Object.keys(STANCES) as StanceName[]) {
      const { rig, run, seen, at } = await stage(name);
      run(130);
      const ids = seen().map((f) => f.id);
      for (const id of ['katana', 'vaina', 'revolver', 'tambor']) expect(ids.filter((i) => i === id), `${name}: ${id}`).toHaveLength(1);
      const inv = at('pelvis').clone().invert();
      const home = (id: string): Vector3 => new Vector3().setFromMatrixPosition(at(id)).applyMatrix4(inv);
      const gunOut = home('revolver').z > -0.05;
      const swordOut = home('katana').distanceTo(new Vector3().setFromMatrixPosition(SHEATHED)) > 0.01;
      expect([swordOut, gunOut], name).toEqual([name === 'desenvaina' || name === 'katana', name === 'listo' || name === 'apunta']);
      // La mano izquierda, en la empuñadura o en la boca de la vaina.
      const left = new Vector3(0, STANCES[name].left === 'puño' ? 0.03 : 0.205, 0).applyMatrix4(at('vaina'));
      expect(rig.hands[1].distanceTo(left), `${name}: izquierda`).toBeLessThan(0.02);
      if (STANCES[name].right === 'suelta') continue;
      const held = STANCES[name].right === 'katana' ? new Vector3(0, 0.042, 0).applyMatrix4(at('katana')) : new Vector3().setFromMatrixPosition(at('revolver'));
      expect(rig.hands[0].distanceTo(held), `${name}: derecha`).toBeLessThan(0.02);
    }
  }, 60000);

  it('preparada, como sale en el selector: ni el revólver ni la vaina tocan la ropa, y los pies pisan', async () => {
    const { rig, run, points, gap } = await stage('listo');
    run(130);
    const gun = ['revolver', 'tambor'].flatMap(points).filter((_, i) => i % 13 === 0);
    const cloth = rig.frame.slice(0, rig.frameN).filter((f) => rig.hide!.bones.includes(f.id) && !/palm|mano|puño|tiro/.test(f.id));
    // Vueltas que da la malla alrededor de cada punto: una, dentro; ninguna, fuera. Vale con telas abiertas.
    const turns = gun.map(() => 0);
    let near = 9;
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    for (const { id } of cloth) {
      const v = points(id);
      const index = rig.ghost.parts[id]!.mesh.geometry.index;
      const n = index?.count ?? v.length;
      const k = (i: number): Vector3 => v[index ? index.getX(i) : i]!;
      gun.forEach((p, g) => {
        for (let i = 0; i < n; i += 3) {
          a.subVectors(k(i), p), b.subVectors(k(i + 1), p), c.subVectors(k(i + 2), p);
          const [x, y, z] = [a.length(), b.length(), c.length()];
          near = Math.min(near, x);
          const det = a.x * (b.y * c.z - b.z * c.y) + a.y * (b.z * c.x - b.x * c.z) + a.z * (b.x * c.y - b.y * c.x);
          turns[g]! += Math.atan2(det, x * y * z + a.dot(b) * z + b.dot(c) * x + c.dot(a) * y) / (2 * Math.PI);
        }
      });
    }
    const air = { hondo: Math.max(...turns.map(Math.abs)), tela: near, vaina: gap(['vuelo0', 'vuelo1', 'vuelo2', 'vuelo3', 'chest', 'uarmL', 'farmL'], SAYA) };
    say(air, gun.length);
    expect(air.hondo).toBeLessThan(0.5);
    expect(air.tela).toBeGreaterThan(0.003);
    expect(air.vaina).toBeGreaterThan(0);
    const low = ['boot', 'boot:1'].flatMap(points).reduce((m, p) => Math.min(m, p.y), 9);
    expect(Math.abs(low)).toBeLessThan(0.006);
  }, 60000);

  it('preparada: cañón arriba junto al hombro, codo doblado y pegado, vista al frente', async () => {
    const { run, at } = await stage('listo');
    run(130);
    const [shoulder, elbow] = ['uarmR', 'farmR'].map((id) => new Vector3().setFromMatrixPosition(at(id))) as [Vector3, Vector3];
    const hand = new Vector3().setFromMatrixPosition(at('revolver'));
    say('codo', elbow.clone().sub(shoulder).toArray(), 'mano', hand.clone().sub(shoulder).toArray());
    expect(DOWN(at('revolver')).y).toBeLessThan(-0.95);
    expect(hand.distanceTo(shoulder)).toBeLessThan(0.32);
    expect(DOWN(at('uarmR')).angleTo(DOWN(at('farmR')))).toBeGreaterThan(1.9);
    expect(shoulder.x - elbow.x).toBeLessThan(0.17);
    expect(new Vector3(0, 0, 1).transformDirection(at('head')).z).toBeGreaterThan(0.99);
  });
});
