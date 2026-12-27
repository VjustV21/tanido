import { type Matrix4, Matrix4 as M4, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { VOLUME, sunk } from '../src/render/characters/yugen/body';
import { HORN } from '../src/render/characters/yugen/parts';
import { YugenRig } from '../src/render/characters/yugen/rig';
import type { ActionName } from '../src/input/actions';
import { MERIDIANA } from '../src/sim/combat/meridiana';
import { VIGILIA } from '../src/sim/combat/vigilia';
import type { WeaponId } from '../src/sim/combat/types';
import type { Player } from '../src/sim/player/player';
import { Driver, FLAT } from './helpers';

/**
 * Lo que Yugen lleva encima no se mete en su cuerpo: la hoja, el saxofón y los brazos, contra la
 * chaqueta y el pantalón, cuadro a cuadro, en todos sus ataques y movimientos.
 */

/** Saxofón: bolas a lo largo del tubo, [y, z, radio]. */
const KNOTS = [[-0.12, 0.24, 0.026], [-0.35, 0.25, 0.037], [-0.6, 0.26, 0.05], [-0.72, 0.31, 0.056], [-0.735, 0.385, 0.06], [-0.55, 0.455, 0.074], [-0.42, 0.472, 0.1], [-0.33, 0.5, 0.135], [-0.24, 0.578, 0.22]] as const;
const TUBE = KNOTS.slice(1).flatMap((b, i) => [0, 0.33, 0.66].map((k) => KNOTS[i]!.map((v, j) => v + (b[j]! - v) * k) as [number, number, number]));
/** Hoja: [alto, borde, borde]. */
const EDGE = [[0.24, -0.07, 0.09], [0.6, -0.185, 0.225], [1.05, -0.205, 0.285], [1.38, -0.19, 0.28], [1.78, -0.12, 0.19], [2, -0.055, 0.115]] as const;
const BLADE = EDGE.flatMap(([y, a, b]) => [0, 0.5, 1].map((k) => [a + (b - a) * k, y] as const));

/** Lo que del cuerpo dibujado hace falta mirar. */
interface Seen {
  frame: { part: string; m: Matrix4 }[];
  frameN: number;
  edged: boolean;
  hornK: number;
  armBlend: number;
  pose: { two: number };
  fingering(side: 0 | 1): boolean;
}
type Clash = { depth: number; where: string; frames: number };
/** De aquí para arriba se ve; más de tres cuadros seguidos ya no es un paso rápido. */
const VISIBLE = 0.062;

class Probe {
  readonly clashes = new Map<string, Clash>();
  private readonly seen: Seen;
  private readonly rig = new YugenRig(new Scene());
  private readonly q = new Vector3();
  private readonly inv = new M4();
  label = '';
  watching = false;
  /** Lo más que algo entra en el muro por el que corre. */
  wall = 0;

  constructor(readonly d: Driver, private readonly name: string) {
    this.seen = this.rig as unknown as Seen;
    this.rig.connect(null as never, () => {});
  }
  get p(): Player {
    return this.d.sim.player;
  }
  private note(what: string, depth: number, limit = VISIBLE): void {
    if (depth <= limit) return;
    const key = `${this.name}: ${what}`;
    const c = this.clashes.get(key) ?? { depth: 0, where: '', frames: 0 };
    c.frames++;
    if (depth > c.depth) Object.assign(c, { depth, where: `${this.label} t${this.p.fsm.t}` });
    this.clashes.set(key, c);
  }
  tick(...press: ActionName[]): void {
    this.d.tick(...press);
    for (const e of this.d.sim.events) this.rig.onEvent(e);
    this.rig.update(this.p, 1, 1 / 60, this.d.sim.enemies, new Map());
    if (this.watching) this.look();
  }
  private all(part: string): Matrix4[] {
    return this.seen.frame.slice(0, this.seen.frameN).filter((f) => f.part === part).map((f) => f.m);
  }

  private look(): void {
    const { q, inv, seen } = this;
    const sword = this.all('sword')[0]!;
    const horn = this.all('horn')[0]!;
    const arms = (['farmR', 'farmL'] as const).map((n) => this.all(n)[0]!);
    for (const part of ['chest', 'thigh', 'shin'] as const) {
      for (const m of this.all(part)) {
        inv.copy(m).invert();
        const deep = (at: Vector3, from: Matrix4, r: number): number => {
          at.applyMatrix4(from).applyMatrix4(inv);
          return sunk(VOLUME[part], at.x, at.y, at.z) + r;
        };
        // Fuera de la altura de la pieza `sunk` da -1: con cualquier radio sigue siendo negativo.
        this.note(`hoja en ${part}`, Math.max(...BLADE.map(([x, y]) => deep(q.set(x, y, 0), sword, 0.02))));
        this.note(`saxofón en ${part}`, Math.max(...TUBE.map(([y, z, r]) => deep(q.set(0, y, z), horn, r * 0.95))));
        if (part === 'chest') arms.forEach((a, i) => this.note(`antebrazo ${i ? 'izquierdo' : 'derecho'} en la chaqueta`, Math.max(...[-0.1, -0.2, -0.3, -0.38].map((y) => deep(q.set(0, y, 0), a, 0.04)))));
      }
    }
    if (seen.edged && seen.pose.two > 0.95 && seen.armBlend >= 1) {
      q.set(0, -0.35, 0).applyMatrix4(arms[1]!).applyMatrix4(inv.copy(sword).invert());
      this.note('mano izquierda fuera del puño', Math.hypot(q.x, q.z), 0.035);
    }
    for (const side of [0, 1] as const) {
      if (seen.hornK < 1.9 || !seen.fingering(side)) continue;
      this.note('mano lejos de las llaves', q.set(0, -0.35, 0).applyMatrix4(arms[side]!).distanceTo(HORN.palm[side].clone().applyMatrix4(horn)), 0.03);
    }
    if (this.p.state === 'pared' && this.p.fsm.t > 10) {
      // El muro de `FLAT` está en x = -9,5.
      const nearest = Math.min(...TUBE.map(([y, z, r]) => q.set(0, y, z).applyMatrix4(horn).x - r), ...BLADE.map(([x, y]) => q.set(x, y, 0).applyMatrix4(sword).x));
      this.wall = Math.max(this.wall, -9.5 - nearest);
    }
  }
}

async function probe(name: string, weapon: WeaponId, height = 0): Promise<Probe> {
  const r = new Probe(await Driver.create(FLAT, 7, 'yugen'), name);
  r.p.weapon = weapon;
  r.d.sim.debug.invincible = true;
  if (height) {
    r.p.pos.y = height;
    r.p.vel.y = 3;
    r.p.fsm.go('aire');
  }
  for (let i = 0; i < 28; i++) r.tick();
  r.watching = true;
  return r;
}
/** Un cruce de hasta tres cuadros, a esa velocidad, no llega a verse. */
const bad = (r: Probe): string[] => [...r.clashes].filter(([, c]) => c.frames > 3).map(([k, c]) => `${k} ${(c.depth * 100).toFixed(1)} cm (${c.where}, ${c.frames} cuadros)`);

describe.each([['meridiana', MERIDIANA], ['vigilia', VIGILIA]] as const)('el cuerpo de Yugen con %s', (weapon, list) => {
  it.each(Object.keys(list).filter((id) => id !== 'mland'))('%s no atraviesa la ropa ni suelta el arma', async (id) => {
    const air = /^[mv](a\d|relift|arel|plunge|pica)/.test(id);
    const r = await probe(id, weapon, air ? 6.5 : 0);
    r.p.startAttack(id);
    for (let n = 0; r.p.state === 'ataque' && n < 220; n++) r.tick();
    for (let i = 0; i < 14; i++) r.tick();
    expect(bad(r)).toEqual([]);
  });

  it('moverse, esquivar, parar y cambiar de arma tampoco', async () => {
    const r = await probe(weapon, weapon);
    const go = (label: string, n: number, x: number, z: number, ...press: ActionName[]): void => {
      r.label = label;
      r.d.move = { x, z };
      for (let k = 0; k < n; k++) r.tick(...(k ? [] : press));
    };
    go('anda', 90, 0, -0.35);
    go('corre', 100, 0, -1);
    go('media vuelta', 30, 0, 1);
    go('gira', 30, 1, 0);
    go('quieto hasta guardarla', 290, 0, 0);
    go('guardada, anda', 60, 0, -0.35);
    go('guardada, corre', 90, 0, -1);
    go('salto', 70, 0, -1, 'jump');
    go('salto', 14, 0, 1, 'jump');
    go('doble salto', 70, 0, 1, 'jump');
    go('esquiva', 40, 0, 1, 'dodge');
    go('esquiva atrás', 40, 0, 0, 'dodge');
    go('parada', 40, 0, 0, 'parry');
    go('ligero', 12, 0, 0, 'light');
    go('cambio', 10, 0, 0, 'swap');
    go('cambio y golpe', 70, 0, 0, 'light');
    go('vuelta', 60, 0, 0, 'swap');
    r.p.fsm.go('herida');
    go('herida', 40, 0, 0);
    r.p.fsm.go('muerta');
    go('muerta', 60, 0, 0);
    expect(bad(r)).toEqual([]);
  });

  it.each([['izquierda', -1], ['derecha', 1]] as const)('corriendo por la pared, a la %s, el muro no se traga nada', async (_side, z) => {
    const r = await probe(weapon, weapon);
    const { p } = r;
    Object.assign(p.pos, { x: -8.6, y: 2, z: -10 * z });
    Object.assign(p.vel, { x: -5, y: 5, z: 5 * z });
    p.fsm.go('aire');
    r.d.move = { x: -0.7, z: 0.8 * z };
    r.d.hold('jump');
    let ran = 0;
    for (let i = 0; i < 80; i++) {
      r.tick();
      if (p.state === 'pared') ran++;
    }
    expect(ran).toBeGreaterThan(20);
    expect(r.wall).toBeLessThan(0.02);
    expect(bad(r)).toEqual([]);
  });
});
