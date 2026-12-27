import { describe, expect, it } from 'vitest';
import { ticks } from '../src/core/time';
import { InputBuffer } from '../src/input/buffer';
import { Act } from '../src/input/actions';
import { attackById, ATTACKS as BADAJO } from '../src/sim/combat/arsenal';
import { ROOTS } from '../src/sim/combat/badajo';
import { canCancel, nextAttackId, type ChainContext } from '../src/sim/combat/cancel';
import { BROKEN_BONUS, DIFFICULTY, GUARD_LEAK, healFor, resolveHit, type Defense } from '../src/sim/combat/damage';
import { PARRY_MS, resolveIncoming } from '../src/sim/combat/defense';
import { overlaps } from '../src/sim/combat/shapes';
import { attackLength } from '../src/sim/combat/types';
import { AttackDirector } from '../src/sim/enemies/director';

const open: Defense = { guard: 0, broken: false, airborne: false, anchored: false };
const l1 = attackById('l1').hits[0]!;
const h1 = attackById('h1').hits[0]!;
const launcher = attackById('launcher').hits[0]!;

describe('daño', () => {
  it('sin guardia entra entero', () => {
    expect(resolveHit(l1, open).damage).toBe(l1.damage);
  });
  it('la guardia filtra daño, se desgasta e impide el lanzamiento', () => {
    const r = resolveHit(launcher, { ...open, guard: 100 });
    expect(r.damage).toBe(Math.round(launcher.damage * GUARD_LEAK));
    expect(r.guardAfter).toBe(100 - launcher.guardDamage);
    expect(r.reaction).toBe('guardia');
  });
  it('agotar la guardia la rompe con ese mismo golpe', () => {
    const r = resolveHit(h1, { ...open, guard: 10 });
    expect(r).toMatchObject({ guardAfter: 0, reaction: 'rotura', damage: h1.damage });
  });
  it('tras romperla, se puede lanzar y duele más', () => {
    const r = resolveHit(launcher, { ...open, broken: true });
    expect(r.reaction).toBe('lanzado');
    expect(r.damage).toBe(Math.round(launcher.damage * BROKEN_BONUS));
  });
  it('la carga escala daño y desgaste', () => {
    expect(resolveHit(h1, open, { charge: 1, chargeMul: 2 }).damage).toBe(h1.damage * 2);
    expect(resolveHit(h1, open, { charge: 0, chargeMul: 2 }).damage).toBe(h1.damage);
    expect(resolveHit(h1, { ...open, guard: 500 }, { charge: 1, chargeMul: 2 }).guardAfter).toBe(500 - h1.guardDamage * 2);
  });
  it('un ligero no despega a quien está en el suelo, pero sostiene en el aire', () => {
    const air = attackById('a1').hits[0]!;
    expect(resolveHit(air, open).reaction).toBe('retroceso');
    expect(resolveHit(air, { ...open, airborne: true }).reaction).toBe('lanzado');
  });
  it('los anclados reciben daño sin moverse', () => {
    expect(resolveHit(launcher, { ...open, anchored: true }).reaction).toBe('nada');
  });
  it('golpear a un grupo cura con rendimiento decreciente', () => {
    expect(healFor('ligero', 0)).toBeGreaterThan(healFor('ligero', 3));
    expect(healFor('pesado', 0)).toBeGreaterThan(healFor('ligero', 0));
  });
});

describe('datos del Badajo', () => {
  const all = Object.values(BADAJO);
  it('todas las referencias entre ataques existen', () => {
    for (const a of all) {
      for (const n of [a.next.light, a.next.heavy, a.plunge?.onLand]) if (n) expect(BADAJO[n], `${a.id}→${n}`).toBeDefined();
    }
    for (const id of Object.values(ROOTS)) expect(BADAJO[id]).toBeDefined();
  });
  it('los golpes caen dentro del ataque y las cancelaciones no son letra muerta', () => {
    for (const a of all) {
      if (a.plunge) continue;
      const len = attackLength(a);
      for (const h of a.hits) expect(h.to ?? a.startup + a.active, a.id).toBeLessThanOrEqual(len);
      for (const k of ['attack', 'jump', 'parry', 'move'] as const) expect(a.cancel[k], `${a.id}.${k}`).toBeLessThanOrEqual(len);
    }
  });
  it('hitstop: 50 ms en la cadena ligera y 110 ms en la pesada', () => {
    for (const id of ['l1', 'l2', 'l3', 'a1', 'a2']) expect(attackById(id).hits[0]!.hitstop).toBe(50);
    for (const id of ['h1', 'h2', 'h3', 'l4']) expect(attackById(id).hits[0]!.hitstop).toBe(110);
  });
});

describe('cancelaciones', () => {
  it('la esquiva cancela cualquier ataque en cualquier tick', () => {
    for (const a of Object.values(BADAJO)) {
      for (let t = 0; t <= 60; t++) expect(canCancel(a, t, 'dodge', false)).toBe(true);
    }
  });
  it('encadenar respeta su ventana exacta', () => {
    const a = attackById('l1');
    const w = ticks(a.cancel.attack);
    expect(canCancel(a, w - 1, 'attack', false)).toBe(false);
    expect(canCancel(a, w, 'attack', false)).toBe(true);
  });
  it('acertar adelanta la ventana de salto del lanzador', () => {
    const a = attackById('launcher');
    const t = ticks(a.cancel.onHit!.jump!);
    expect(canCancel(a, t, 'jump', false)).toBe(false);
    expect(canCancel(a, t, 'jump', true)).toBe(true);
  });

  const ctx: ChainContext = { airborne: false, current: null, counterReady: false, fromDodge: false, airLauncherUsed: false };
  it('el árbol de combos ramifica por profundidad', () => {
    expect(nextAttackId('light', ctx)).toBe('l1');
    expect(nextAttackId('heavy', { ...ctx, current: attackById('l1') })).toBe('lh');
    expect(nextAttackId('heavy', { ...ctx, current: attackById('l2') })).toBe('llh');
    expect(nextAttackId('heavy', { ...ctx, current: attackById('l3') })).toBe('lllh');
    expect(nextAttackId('light', { ...ctx, current: attackById('l4') })).toBe('l1');
  });
  it('en el aire cambia el repertorio, y el relanzamiento es uno por vuelo', () => {
    const air = { ...ctx, airborne: true };
    expect(nextAttackId('light', { ...air, current: attackById('launcher') })).toBe('a1');
    expect(nextAttackId('heavy', air)).toBe('plunge');
    expect(nextAttackId('launcher', air)).toBe('relift');
    expect(nextAttackId('launcher', { ...air, airLauncherUsed: true })).toBeNull();
  });
  it('tras una parada, ligero o pesado son la Contracampana', () => {
    expect(nextAttackId('light', { ...ctx, counterReady: true })).toBe('contra');
    expect(nextAttackId('heavy', { ...ctx, counterReady: true })).toBe('contra');
  });
});

describe('ventanas defensivas', () => {
  const idle = { dodgeT: null, parryT: null, invuln: 0 };
  it('la parada dura 0,15 s (9 ticks), ni uno más', () => {
    expect(ticks(PARRY_MS)).toBe(9);
    expect(resolveIncoming({ ...idle, parryT: 0 }, true)).toBe('parada');
    expect(resolveIncoming({ ...idle, parryT: 8 }, true)).toBe('parada');
    expect(resolveIncoming({ ...idle, parryT: 9 }, true)).toBe('golpe');
  });
  it('un ataque imparable atraviesa la parada', () => {
    expect(resolveIncoming({ ...idle, parryT: 2 }, false)).toBe('golpe');
  });
  it('la esquiva es invulnerable 0,20 s (12 ticks) y perfecta al principio', () => {
    expect(resolveIncoming({ ...idle, dodgeT: 0 }, true)).toBe('perfecta');
    expect(resolveIncoming({ ...idle, dodgeT: 8 }, true)).toBe('perfecta');
    expect(resolveIncoming({ ...idle, dodgeT: 11 }, true)).toBe('evitado');
    expect(resolveIncoming({ ...idle, dodgeT: 12 }, true)).toBe('golpe');
  });
});

describe('buffer de entrada', () => {
  it('recuerda 150 ms y luego olvida', () => {
    const b = new InputBuffer();
    b.press(Act.light);
    for (let i = 0; i < 9; i++) b.tick();
    expect(b.has('light')).toBe(true);
    b.tick();
    expect(b.has('light')).toBe(false);
  });
  it('gana la última intención y borra las anteriores', () => {
    const b = new InputBuffer();
    b.press(Act.light);
    b.tick();
    b.press(Act.heavy);
    expect(b.take(() => true)).toBe('heavy');
    expect(b.has('light')).toBe(false);
  });
  it('a la vez, primero lo defensivo; lo no permitido espera', () => {
    const b = new InputBuffer();
    b.press(Act.light | Act.dodge);
    expect(b.take((a) => a !== 'dodge')).toBe('light');
    b.press(Act.light | Act.dodge);
    expect(b.take(() => true)).toBe('dodge');
  });
});

describe('formas de golpe', () => {
  const at = (x: number, z: number, y = 0) => ({ pos: { x, y, z }, radius: 0.5, height: 1.8 });
  const o = { x: 0, y: 0, z: 0 };
  it('el arco respeta alcance, ángulo y altura', () => {
    const arc = { kind: 'arc', radius: 3, halfAngle: 60, y0: -0.5, y1: 2 } as const;
    expect(overlaps(arc, o, 0, at(0, 3.4))).toBe(true);
    expect(overlaps(arc, o, 0, at(0, 3.6))).toBe(false);
    expect(overlaps(arc, o, 0, at(0, -2))).toBe(false);
    expect(overlaps(arc, o, Math.PI, at(0, -2))).toBe(true);
    expect(overlaps(arc, o, 0, at(0, 2, 2.5))).toBe(false);
  });
  it('la caja gira con el atacante', () => {
    const box = { kind: 'box', half: [0.5, 1, 2], offset: [0, 1, 2] } as const;
    expect(overlaps(box, o, 0, at(0, 4))).toBe(true);
    expect(overlaps(box, o, Math.PI / 2, at(0, 4))).toBe(false);
    expect(overlaps(box, o, Math.PI / 2, at(4, 0))).toBe(true);
  });
});

describe('turnos de ataque', () => {
  it('nunca conceden más de tres ni dos a la vez', () => {
    const d = new AttackDirector(DIFFICULTY.normal);
    expect(d.request(1)).toBe(true);
    expect(d.request(2)).toBe(false);
    for (let id = 2; id < 20; id++) {
      for (let i = 0; i < 60; i++) d.tick();
      d.request(id);
    }
    expect(d.active).toBe(3);
    d.release(1);
    expect(d.request(99)).toBe(true);
  });
});
