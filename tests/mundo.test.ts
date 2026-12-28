import { Box3, Group, InstancedMesh, Matrix4, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { Geo } from '../src/render/geo';
import { bronze, rock, ruin } from '../src/render/world/generators';
import { WorldKit } from '../src/render/world/kit';
import { REGION_LOOKS, zoneAt } from '../src/render/world/looks';
import { LEVELS, REGION_IDS, regionOf } from '../src/sim/level';
import type { BoxSolid, RegionDef } from '../src/sim/level/types';

const points = (g: BufferGeometry): Vector3[] => {
  const a = g.getAttribute('position');
  return Array.from({ length: a.count }, (_, i) => new Vector3().fromBufferAttribute(a, i));
};
/** Volumen con signo: solo sale positivo y completo si el sólido está cerrado y mira hacia fuera. */
const volume = (g: BufferGeometry): number => {
  const p = points(g);
  let v = 0;
  for (let i = 0; i < p.length; i += 3) v += p[i]!.dot(p[i + 1]!.clone().cross(p[i + 2]!)) / 6;
  return v;
};
const make = {
  roca: (s: number) => rock(new Rng(s), 0.07),
  ruina: (s: number) => ruin(new Rng(s), [2.4, 1.2, 0.5], 0.07, 0.5),
  bronce: (s: number) => bronze(new Rng(s), 0.07, 0.35),
};

const walkOf = (r: RegionDef) => [...r.goals.flatMap((g) => [...g.path, ...(g.alt ?? []), ...(g.roads ?? []).flatMap((o) => o.path)]), ...r.checkpoints, ...r.echoes, ...r.encounters.map((e) => e.entry), ...r.chimes];

describe('piezas del mundo', () => {
  it.each(Object.entries(make))('%s: cerrada, con las caras hacia fuera, repetible y distinta por semilla', (_, f) => {
    for (let s = 1; s < 25; s++) {
      const g = f(s);
      const v = volume(g);
      expect(v).toBeGreaterThan(0.01);
      // Cerrado: el volumen no depende de dónde esté.
      expect(volume(g.clone().translate(50, -30, 20))).toBeCloseTo(v, 1);
      expect(points(g).every((p) => Number.isFinite(p.lengthSq()))).toBe(true);
      expect(g.getAttribute('position').count / 3).toBeLessThan(260);
      expect(volume(f(s))).toBe(v);
      expect(volume(f(s + 100))).not.toBe(v);
    }
  });

  it.each(REGION_IDS)('%s: en cada zona, nada estorba: el suelo queda donde se pisa y los muros donde se chocan', (id) => {
    const { zones } = REGION_LOOKS[id]!;
    const walk = walkOf(regionOf(id));
    for (const zone of zones) {
      for (const s of LEVELS[id].solids) {
        if (s.kind !== 'box' || s.bare || zoneAt(s.c[0], s.c[2], zones) !== zone || !['losa', 'roca', 'muro'].includes(s.surface)) continue;
        const kit = new WorldKit(zone.look);
        const root = new Group();
        const floor = s.surface !== 'muro';
        if (floor) kit.deck(new Geo(), s);
        else kit.wall(new Geo(), s);
        kit.mount(root, null as never);
        const all = boxes(root);
        // Las rocas que cuelgan no pueden asomar por donde se pasa más abajo.
        for (const q of walk) expect(all.some((b) => b.clone().expandByScalar(-0.2).containsPoint(new Vector3(q.x, q.y + 1, q.z))), `${zone.id} ${JSON.stringify(q)}`).toBe(false);
        expect(all.length).toBeGreaterThan(3);
        for (const b of all) {
          expect(b.max.y).toBeLessThan(top(s) + 0.05);
          if (floor || s.ry) continue;
          for (const [a, k] of [['x', 0], ['z', 2]] as const) {
            expect(b.max[a]).toBeLessThan(s.c[k] + s.h[k] + 0.2);
            expect(b.min[a]).toBeGreaterThan(s.c[k] - s.h[k] - 0.2);
          }
        }
        if (!floor) continue;
        const loose = new WorldKit(zone.look);
        const scraps = new Group();
        loose.litter(s, (x) => Math.abs(x) > 4.5);
        loose.mount(scraps, null as never);
        for (const b of boxes(scraps)) {
          expect(b.max.y - top(s)).toBeLessThan(1.3);
          const c = b.getCenter(new Vector3());
          expect(Math.min(s.h[0] - Math.abs(c.x - s.c[0]), s.h[2] - Math.abs(c.z - s.c[2]))).toBeLessThan(1.2);
        }
      }
    }
  });
});
const top = (s: BoxSolid): number => s.c[1] + s.h[1];
const boxes = (root: Group): Box3[] =>
  root.children.flatMap((m) => {
    if (!(m instanceof InstancedMesh)) return [];
    const p = points(m.geometry);
    return Array.from({ length: m.count }, (_, i) => {
      const t = new Matrix4();
      m.getMatrixAt(i, t);
      return new Box3().setFromPoints(p.map((v) => v.clone().applyMatrix4(t)));
    });
  });
