import { describe, expect, it } from 'vitest';
import { CHARACTERS, type CharacterId } from '../src/sim/characters';
import { distXZ } from '../src/core/math';
import { CONTROL_NAMES } from '../src/input/bindings';
import { REGION_IDS, isOpen, regionOf } from '../src/sim/level';
import { COLMENA } from '../src/sim/level/colmena';
import { newProgress } from '../src/sim/region';
import { LEGS, SEALS, TOURS, cerero, ride } from './pilotColmena';

describe('La Colmena, de principio a fin', () => {
  const who = Object.keys(CHARACTERS) as CharacterId[];
  it.each(who.map((w, i) => [w, i % 2] as const))('%s la recorre entera, vuelta %i', async (w, tour) => {
    const b = await cerero(w);
    // Cada orilla deja su punto de reunión al pasar por ella, sin buscarlo.
    const reached: Record<string, string> = { muelle: 'muelle', oeste: 'velas', este: 'panal', obrador: 'obrador', puerta: 'calzada' };
    for (const leg of TOURS[tour]!) {
      const t = b.d.sim.tick;
      try { LEGS[leg]!(b); } finally {
        if (process.env['VER']) console.log(w, leg, Math.round((b.d.sim.tick - t) / 60), 's · vida', Math.round(b.p.hp), '· muertes', b.run.progress.deaths, b.fell.join(','), JSON.stringify(b.fights.at(-1)));
      }
      if (reached[leg]) expect(b.run.progress.checkpoint, leg).toBe(reached[leg]);
    }
    b.d.until(() => b.run.progress.done, 900);
    expect(b.run.progress.done).toBe(true);
    expect(b.run.progress.cleared.length).toBeGreaterThanOrEqual(4);
  }, 240000);
});

const at = (x: number, y: number, z: number) => ({ x, y, z });
/** Cómo se llega a cada eco: desde dónde y por dónde. */
const ECHOES: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0, 6, 5], [-3.8, 6, 1]],
  [[4, 2, -20], [7.4, 4.6, -14.8], [13.6, 6.8, -17]],
  [[-56, 6, -68], [-64.6, 1, -67.6]],
  [[0, 2, -114], [9, 2, -113]],
  [[50, 10, -70], [56.6, 10, -77.4]],
  [[10, 4, -150], [16.6, 4, -154.6]],
  [[34, 0, -26], [38, 0, -26]],
  [[-54, 14, -94], [-60, 14, -98]],
];
const DONE = { cleared: ['muelle', 'velas', 'panal', 'obrador', 'mechas', 'celda'], rung: ['velas', 'panal', 'obrador', 'mechas', 'celda'] };

describe('La Colmena: reglas', () => {
  it('toda referencia por nombre existe y ningún identificador se repite', () => {
    const r = COLMENA.region!;
    const movers = r.movers.map((m) => m.id);
    const fights = r.encounters.map((e) => e.id);
    for (const list of [r.checkpoints, r.movers, r.encounters, r.chimes, r.echoes, r.lessons, r.vents!]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
    const used = [...r.encounters.flatMap((e) => [...e.gates, ...e.moves]), ...r.chimes.flatMap((c) => c.moves), ...r.boss.gates, ...r.boss.moves];
    expect([...new Set(used)].sort()).toEqual([...movers].sort());
    for (const c of r.chimes) if (c.wakes) expect(fights).toContain(c.wakes);
    for (const e of r.echoes) if (e.after) expect(fights).toContain(e.after);
    for (const v of r.vents!) if (v.chime) expect(r.chimes.map((c) => c.id)).toContain(v.chime);
    for (const l of r.lessons) if (l.during && l.during !== 'jefe') expect(fights).toContain(l.during);
    for (const l of r.lessons) for (const [, c] of l.text.matchAll(/\{(\w+)\}/g)) expect(c === 'move' || c === 'look' || c! in CONTROL_NAMES, c).toBe(true);
  });

  it('puntos de reunión, entradas, campanas, ecos y tiros están sobre suelo firme', async () => {
    const b = await cerero('tanedora', 1, DONE);
    const r = b.run.def;
    for (const s of [...r.checkpoints, ...r.encounters.map((e) => e.entry), ...r.chimes, ...r.echoes, ...r.vents!, ...r.boss.entries]) {
      const hit = b.d.sim.physics.raycast(s.x, s.y + 1, s.z, 0, -1, 0, 3);
      expect(hit, JSON.stringify(s)).not.toBeNull();
      expect(Math.abs(hit!.dist - 1), JSON.stringify(s)).toBeLessThan(0.6);
    }
    for (const e of r.encounters) {
      expect(distXZ(e.entry, e.zone)).toBeLessThan(e.zone.r + 14);
      for (const c of r.checkpoints) if (Math.abs(c.y - e.zone.y) < 3.5) expect(distXZ(c, e.zone), c.id).toBeGreaterThan(e.wake ?? 0);
    }
  });

  it('las tres campanas van en cualquier orden y solo entonces se abre el Cirio', async () => {
    for (const rung of [['velas', 'panal'], ['obrador', 'velas'], ['panal', 'obrador']]) {
      const b = await cerero('tanedora', 1, { ...SEALS, rung });
      b.goTo('ante la puerta', at(0, 2, -73.4), 1.5);
      expect(b.d.sim.physics.raycast(0, 4.8, -72, 0, 0, -1, 6), rung.join()).not.toBeNull();
      expect(b.run.boss.stage).not.toBe('duelo');
    }
    const open = await cerero('tanedora', 1, SEALS);
    expect(open.d.sim.physics.raycast(0, 4.8, -72, 0, 0, -1, 6)).toBeNull();
  });

  it('caer al lago devuelve a la orilla sin perder lo hecho', async () => {
    const b = await cerero('pano', 1, { cleared: ['muelle'], checkpoint: 'muelle' });
    b.p.respawnAt(-26, 2, -26, 0);
    b.d.until(() => b.p.pos.y < 0, 200);
    b.d.until(() => b.p.grounded && b.p.pos.y > 1, 300);
    expect(b.run.progress.cleared).toEqual(['muelle']);
    expect(b.p.alive).toBe(true);
  });

  it('el tiro de la Celda está apagado hasta que suena la campana de las velerías', async () => {
    const cold = await cerero('yugen', 1, { ...DONE, rung: [] });
    cold.p.respawnAt(-52, 6.05, -74, Math.PI);
    expect(() => ride(cold, 'celda', at(-57, 14, -92))).toThrow(/no sube/);
    const hot = await cerero('yugen', 1, { ...DONE, rung: ['velas'] });
    hot.p.respawnAt(-52, 6.05, -74, Math.PI);
    ride(hot, 'celda', at(-57, 14, -92));
    expect(hot.p.pos.y).toBeGreaterThan(13.5);
  });

  it('la pared del oeste se corre con cualquier arma', async () => {
    for (const who of Object.keys(CHARACTERS) as CharacterId[]) for (const weapon of CHARACTERS[who].weapons) {
      const b = await cerero(who, 3, DONE);
      b.p.weapon = weapon;
      b.p.respawnAt(-42, 6.05, -76, Math.PI);
      LEGS['pared']!(b);
      expect(b.fell, `${who} ${weapon}`).toEqual([]);
    }
  });

  it('los ecos se alcanzan todos a pie, con saltos', async () => {
    const b = await cerero('mario', 1, DONE);
    const go = (from: readonly [number, number, number], ...path: (readonly [number, number, number])[]): void => {
      b.p.respawnAt(from[0], from[1] + 0.05, from[2], 0);
      b.d.run(4);
      path.forEach((q, i) => b.goTo(`eco ${q.join()}`, at(...q), i === path.length - 1 ? 1.4 : 1));
      b.d.run(10);
    };
    ECHOES.forEach(([from, ...path]) => go(from!, ...path));
    expect([...b.run.progress.echoes].sort()).toEqual(b.run.def.echoes.map((e) => e.id).sort());
  });
});

describe('el camino entre regiones', () => {
  it('cada región se abre al terminar la anterior, y no se vuelve a cerrar', () => {
    const [first, second] = [newProgress(regionOf('caida')), newProgress(regionOf('colmena'))];
    expect(REGION_IDS.filter((id) => isOpen(id, {}))).toEqual(['caida']);
    expect(isOpen('colmena', { caida: first })).toBe(false);
    expect(isOpen('colmena', { caida: { ...first, done: true } })).toBe(true);
    // Repetir el duelo o empezar La Caída de nuevo no cierra lo ya pisado.
    expect(isOpen('colmena', { caida: first, colmena: second })).toBe(true);
  });
});
