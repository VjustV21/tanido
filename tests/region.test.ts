import { describe, expect, it } from 'vitest';
import { distXZ } from '../src/core/math';
import { CONTROL_NAMES } from '../src/input/bindings';
import { CAIDA } from '../src/sim/level/caida';
import { newProgress, repairProgress } from '../src/sim/region';
import { CHARACTERS, type CharacterId } from '../src/sim/characters';
import { LEGS, ORDER, Pilot, leave } from './pilot';

describe('La Caída, de principio a fin', () => {
  it.each(Object.keys(CHARACTERS) as CharacterId[])('%s la recorre entera con sus propias manos', async (who) => {
    const b = await Pilot.create(who);
    for (const leg of ORDER) {
      const t = b.d.sim.tick;
      try { LEGS[leg]!(b); } finally {
        if (process.env['VER']) console.log(who, leg, Math.round((b.d.sim.tick - t) / 60), 's · vida', Math.round(b.p.hp), '· muertes', b.run.progress.deaths, b.fell.join(','), JSON.stringify(b.fights.at(-1)));
      }
    }
    leave(b);
    expect(b.run.progress.done).toBe(true);
    expect(b.run.progress.cleared).toHaveLength(b.run.def.encounters.length);
    expect(b.run.checkpoint.id, 'se sigue desde junto al jefe').toBe('cima');
  }, 120000);
});

const W = -Math.PI / 2;
const at = (x: number, y: number, z: number) => ({ x, y, z });

describe('La Caída: reglas', () => {
  it('toda referencia por nombre existe y ningún identificador se repite', () => {
    const r = CAIDA.region!;
    const movers = r.movers.map((m) => m.id);
    for (const list of [r.checkpoints, r.movers, r.encounters, r.chimes, r.echoes, r.lessons]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
    for (const id of [...r.encounters.flatMap((e) => [...e.gates, ...e.moves]), ...r.chimes.flatMap((c) => c.moves), ...r.boss.gates, ...r.boss.moves]) expect(movers).toContain(id);
    for (const l of r.lessons) if (l.during && l.during !== 'jefe') expect(r.encounters.map((e) => e.id)).toContain(l.during);
    // Todo lo que se mueve, lo mueve alguien.
    const used = [...r.encounters.flatMap((e) => [...e.gates, ...e.moves]), ...r.chimes.flatMap((c) => c.moves), ...r.boss.gates, ...r.boss.moves];
    for (const m of movers) expect(used).toContain(m);
    // Los consejos solo nombran controles que existen.
    for (const l of r.lessons) for (const [, c] of l.text.matchAll(/\{(\w+)\}/g)) expect(c === 'move' || c === 'look' || c! in CONTROL_NAMES, c).toBe(true);
  });

  it('puntos de reunión, entradas, campanas y ecos están sobre suelo firme', async () => {
    const b = await Pilot.create('tanedora', 1, { rung: ['gradas', 'oeste', 'este'], cleared: ['patio', 'plaza', 'cera', 'telas', 'atrio'] });
    const r = b.run.def;
    for (const s of [...r.checkpoints, ...r.encounters.map((e) => e.entry), ...r.chimes, ...r.echoes, ...r.boss.entries.slice(0, 1)]) {
      const hit = b.d.sim.physics.raycast(s.x, s.y + 1, s.z, 0, -1, 0, 3);
      expect(hit, JSON.stringify(s)).not.toBeNull();
      expect(Math.abs(s.y - (s.y + 1 - hit!.dist))).toBeLessThan(0.6);
    }
    // Entrar en un encuentro no debe ser aparecer fuera de él, ni el punto de reunión despertarlo.
    for (const e of r.encounters) {
      expect(distXZ(e.entry, e.zone)).toBeLessThan(e.zone.r + 14);
      for (const c of r.checkpoints) if (Math.abs(c.y - e.zone.y) < 3.5) expect(distXZ(c, e.zone)).toBeGreaterThan(e.wake ?? 0);
    }
  });

  it('el eco del tejado se alcanza sin gancho', async () => {
    const b = await Pilot.create('yugen', 1, { cleared: ['patio'] });
    b.goTo('patio', at(-9, 2, -57));
    b.goTo('cajón', at(-12.4, 4.6, -60.1), 1);
    b.goTo('tejado', at(-16.5, 8, -56), 1.6);
    b.goTo('eco', at(-18, 8, -49), 1.8);
    expect(b.run.progress.echoes).toContain('badajo');
  });

  it('un punto de reunión no revive a nadie y vencer un encuentro es para siempre', async () => {
    const b = await Pilot.create();
    LEGS['patio']!(b);
    expect(b.run.progress.cleared).toEqual(['patio']);
    b.goTo('vuelta', at(0, 2, -37));
    b.goTo('reunión', at(0, 3, -26));
    b.goTo('otra vez', at(0, 2, -49), 3);
    b.rest(120);
    expect(b.d.sim.hostiles).toBe(0);
    // Cargar lo guardado deja las puertas como estaban.
    const again = await Pilot.create('tanedora', 3, JSON.parse(JSON.stringify(b.run.progress)));
    expect(again.run.movers.find((m) => m.def.id === 'patio_norte')!.k).toBe(0);
    expect(again.p.pos.z).toBeCloseTo(b.run.checkpoint.z, 1);
    expect(again.d.sim.enemies.filter((e) => e.def.brain === 'campana')).toHaveLength(b.run.def.chimes.length);
  });

  it('se muere cerca de la pelea, se vuelve en menos de 3 s y los Mudos siguen como estaban', async () => {
    const b = await Pilot.create('tanedora', 4);
    b.goTo('calle', at(0, 0, -13));
    b.goTo('escalón', at(0, 3, -26));
    b.goTo('patio', at(0, 2, -42), 4);
    b.d.until(() => b.d.sim.hostiles > 0);
    b.rest(1);
    b.d.sim.enemies.find((e) => e.foe)!.hp = 40;
    b.p.hp = 1;
    b.p.invuln = 0;
    expect(b.d.until(() => !b.p.alive, 2400)).toBeGreaterThan(0);
    const alive = b.d.sim.hostiles;
    expect(b.d.until(() => b.p.alive, 200)).toBeLessThan(180);
    expect(b.d.sim.hostiles).toBe(alive);
    expect(b.d.sim.enemies.some((e) => e.foe && e.hp <= 40)).toBe(true);
    expect(distXZ(b.p.pos, b.run.def.encounters[0]!.zone)).toBeLessThan(14);
  });

  it('caer al vacío devuelve al último suelo firme, sin contar como muerte', async () => {
    const b = await Pilot.create();
    b.goTo('calle', at(0, 0, -13));
    const { z } = b.p.pos;
    b.d.move = { x: 1, z: 0 };
    expect(b.d.until(() => b.d.sim.events.some((e) => e.type === 'respawn'), 400)).toBeGreaterThan(0);
    expect(Math.abs(b.p.pos.z - z)).toBeLessThan(1);
    expect(b.p.pos.y).toBeGreaterThan(-0.5);
    expect(b.run.progress.deaths).toBe(0);
  });

  it('huir de un encuentro lo deja en pausa y al volver sigue donde estaba', async () => {
    const b = await Pilot.create('tanedora', 4, { cleared: ['patio', 'plaza'], rung: ['gradas'], checkpoint: 'plaza' });
    b.d.sim.debug.invincible = true;
    b.p.respawnAt(-52, 8.1, -116, W);
    b.d.until(() => b.d.sim.hostiles > 0);
    const n = b.d.sim.hostiles;
    b.p.respawnAt(0, 8.1, -100, 0);
    b.d.until(() => b.d.sim.hostiles === 0, 600);
    expect(b.run.progress.cleared).not.toContain('cera');
    b.p.respawnAt(-52, 8.1, -116, W);
    b.rest(60);
    expect(b.d.sim.hostiles).toBe(n);
  });

  it('la marca del destino existe hasta el final y lleva al ala que quede más cerca', async () => {
    const b = await Pilot.create('tanedora', 1, { cleared: ['patio', 'plaza'], rung: ['gradas'], checkpoint: 'plaza' });
    b.p.respawnAt(28, 8.1, -116, W);
    b.rest(30);
    expect(b.run.goal!.at.x).toBeGreaterThan(20);
    b.p.respawnAt(-28, 8.1, -116, W);
    b.rest(30);
    expect(b.run.goal!.at.x).toBeLessThan(-20);
  });

  it('lo guardado estropeado se repara y lo desconocido se conserva', () => {
    const r = CAIDA.region!;
    expect(repairProgress(r, null)).toEqual(newProgress(r));
    expect(repairProgress(r, { checkpoint: 'nada', cleared: 'x', rung: [3, 'este'], boss: 99, time: -4, done: 'sí', llaves: 2 }))
      .toEqual({ ...newProgress(r), rung: ['este'], boss: 3, llaves: 2 });
  });
});
