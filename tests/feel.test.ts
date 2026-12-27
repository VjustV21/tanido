import { describe, expect, it } from 'vitest';
import { ticks } from '../src/core/time';
import type { ActionName } from '../src/input/actions';
import { buzzFor } from '../src/input/rumble';
import { BADAJO } from '../src/sim/combat/badajo';
import { ENEMIES, glintAt } from '../src/sim/enemies/defs';
import { AttackDirector } from '../src/sim/enemies/director';
import { DIFFICULTY } from '../src/sim/combat/damage';
import { airCamera, group, react, route } from './feel';
import { Driver } from './helpers';

const L = 'light';
const H = 'heavy';
const E = 'launcher';
const ROUTES: readonly (readonly ActionName[])[] = [
  [L, L, L, L, L], [L, H, H, H], [L, L, H], [L, L, L, H], [H, H, H, L], [E, L, L, L, L], [E, L, L, E, L, L, L], [E, L, L, H],
];

describe('combos', () => {
  it('ninguna ruta falla en el aire, empiece a 1 m o a 6 m', async () => {
    for (const r of ROUTES) for (const dist of [1.2, 2, 3, 4, 5, 6]) {
      const out = await route(r, dist);
      expect(out.filter((x) => !x.hit).map((x) => x.id), `${r.join(' ')} a ${dist} m`).toEqual([]);
    }
  });
  it('girarse hacia un rival que está detrás no pierde el primer golpe', async () => {
    for (const r of ROUTES) expect((await route(r, 2.5, 2.2, { steer: true })).every((x) => x.hit), r.join(' ')).toBe(true);
  });
  it('ningún avance parece un teletransporte', () => {
    for (const a of Object.values(BADAJO)) {
      if (a.lunge) expect((a.lunge.magnet / (ticks(a.lunge.to) - ticks(a.lunge.from))) * 60, a.id).toBeLessThanOrEqual(36);
    }
  });
  it('sin tocar el stick, el combo no salta a otro rival que se acerque', async () => {
    const d = await Driver.create();
    d.sim.debug.freezeAi = true;
    const a = d.enemy('muneco', 0, 2);
    d.tick(L);
    d.until(() => d.count('hit') > 0);
    d.enemy('muneco', 0.9, 1.5);
    d.tick(L);
    d.until(() => d.sim.player.attack?.id === 'l2', 20);
    expect(d.sim.player.target).toBe(a);
  });
});

describe('lectura del peligro', () => {
  it('responder al destello funciona con reacciones de 250 a 370 ms, en todos los ataques', async () => {
    for (const b of ['parry', 'dodge'] as const) for (const a of [0, 1, 2]) for (const ms of [250, 280, 310, 340, 370]) {
      expect(await react(a, b, ms), `${b} contra ${ENEMIES.pabilo.attacks[a]!.name} a ${ms} ms`).toBe(true);
    }
  });
  it('el salto llega al mismo compás desde cerca y desde lejos', async () => {
    for (const at of [3.8, 4.6, 5.5, 6.4]) for (const ms of [260, 280, 310, 340]) {
      expect(await react(2, 'parry', ms, at), `a ${at} m y ${ms} ms`).toBe(true);
    }
  });
  it('cada destello sale después del golpe anterior', () => {
    for (const e of Object.values(ENEMIES)) for (const a of e.attacks) a.strikes.forEach((s, i) => {
      expect(glintAt(a, i), a.id).toBeGreaterThan(i ? a.strikes[i - 1]!.to : 0);
      expect(s.to).toBeGreaterThan(s.from);
    });
  });
  it('en grupo no hay golpes solapados y casi ninguno llega sin verse', async () => {
    for (const foes of [4, 12, 20]) {
      const all = await Promise.all([31, 62, 93].map((s) => group(foes, 60, false, s)));
      const mean = (f: (r: (typeof all)[number]) => number): number => all.reduce((x, r) => x + f(r), 0) / all.length;
      expect(mean((r) => r.overlapped), `solape con ${foes}`).toBe(0);
      expect(mean((r) => r.unseenPerMinute), `a ciegas con ${foes}`).toBeLessThan(7);
      // Legible no es lo mismo que manso.
      expect(mean((r) => r.perMinute), `presión con ${foes}`).toBeGreaterThan(foes === 4 ? 8 : 30);
    }
  }, 20000);
  it('el director espacia impactos y frena los ataques fuera de plano', () => {
    const d = new AttackDirector(DIFFICULTY.normal);
    expect(d.request(1)).toBe(true);
    expect(d.reserve(1, [{ from: 600 }])).toBe(true);
    expect(d.reserve(2, [{ from: 700 }])).toBe(false);
    expect(d.reserve(2, [{ from: 1000 }])).toBe(true);
    d.release(1);
    d.release(2);
    for (let i = 0; i < 60; i++) d.tick();
    expect(d.request(3, false)).toBe(false);
    for (let i = 0; i < 200; i++) d.tick();
    expect(d.request(3, false)).toBe(true);
  });
});

describe('cámara', () => {
  it('en un combo aéreo los dos caben en pantalla y no se tapan, con y sin fijado', async () => {
    for (const lock of [false, true]) {
      const r = await airCamera(lock);
      expect(r.edge, `borde, fijado=${lock}`).toBeLessThan(1);
      expect(r.overlap, `tapados, fijado=${lock}`).toBeLessThan(0.05);
      expect(r.spinDeg).toBeLessThan(120);
    }
  });
});

describe('vibración', () => {
  it('pesa más el pesado que el ligero, y la guardia se nota distinta', () => {
    const base = { type: 'hit', targetId: 1, pos: { x: 0, y: 0, z: 0 }, yaw: 0, damage: 1, hitstop: 50, lethal: false, bell: false } as const;
    const a = buzzFor({ ...base, power: 'ligero', reaction: 'retroceso' })!;
    const b = buzzFor({ ...base, power: 'pesado', reaction: 'retroceso' })!;
    const c = buzzFor({ ...base, power: 'pesado', reaction: 'guardia' })!;
    expect(b[0]).toBeGreaterThan(a[0] * 3);
    expect(b[2]).toBeGreaterThan(a[2]);
    expect(c[1]).toBeGreaterThan(c[0]);
  });
});
