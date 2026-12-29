import { PerspectiveCamera, Scene, Vector3, Color } from 'three';
import { describe, expect, it } from 'vitest';
import { RECOIL_MAX, Recoil } from '../src/render/anim/recoil';
import { FollowCamera } from '../src/render/camera';
import { CAST } from '../src/characters';
import { EnemyRigs, GONE, strength } from '../src/render/enemyRig';
import { Effects, type FeelSink } from '../src/render/fx/effects';
import { Particles } from '../src/render/fx/particles';
import { MAX_MARKS, Rubble, SCAR_LIFE } from '../src/render/fx/rubble';
import { Trail } from '../src/render/fx/trail';
import { ATTACKS, WEAPONS, isFinisher } from '../src/sim/combat/arsenal';
import type { SimEvent } from '../src/sim/events';
import { Driver, FLAT } from './helpers';

const at = { x: 0, y: 1, z: 0 };
const hit = (attack: string, power: 'ligero' | 'pesado' | 'devastador'): SimEvent =>
  ({ type: 'hit', targetId: 1, pos: at, yaw: 0, power, reaction: 'retroceso', damage: 1, hitstop: 50, lethal: false, bell: false, attack });

describe('la estela sigue al arma', () => {
  /** Tajo que acelera y frena alrededor de los hombros, a 60 cuadros. Devuelve lo que se aparta la cinta del arco. */
  function swing(angle: (t: number) => number): { off: number; corner: number } {
    const trail = new Trail(new Scene());
    const pivot = new Vector3(0, 1.4, 0);
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = angle(i / (n - 1));
      const p = (l: number) => new Vector3(Math.sin(a) * l, 1.4 + 0.3 * Math.sin(a) * l, Math.cos(a) * l);
      trail.update(p(1.9), p(1), pivot, 1, false);
    }
    let off = 0;
    let corner = 0;
    const rows = Array.from({ length: (n - 1) * 5 + 1 }, (_, r) => new Vector3().fromArray(trail.pos, r * 6));
    for (const p of rows) {
      const flat = Math.hypot(p.x, p.z);
      const a = Math.atan2(p.x, p.z);
      off = Math.max(off, Math.abs(flat - 1.9), Math.abs(p.y - 1.4 - 0.57 * Math.sin(a)));
    }
    for (let i = 1; i < rows.length - 1; i++) {
      const u = rows[i]!.clone().sub(rows[i - 1]!);
      const v = rows[i + 1]!.clone().sub(rows[i]!);
      if (u.length() > 0.02 && v.length() > 0.02) corner = Math.max(corner, u.angleTo(v));
    }
    return { off, corner };
  }
  it('un mazazo de 200° en pocos cuadros no recorta el arco ni deja esquinas', () => {
    const { off, corner } = swing((t) => -1.7 + 3.5 * t ** 3);
    expect(off).toBeLessThan(0.12);
    expect(corner).toBeLessThan(0.42);
  });
  it('si el arma frena en seco, la cinta no se pasa de largo', () => {
    const { off } = swing((t) => Math.min(1.2, -1.6 + t * 6));
    expect(off).toBeLessThan(0.12);
  });
});

describe('cámara', () => {
  it('solo tiembla con remates y definitivas, y con los tres personajes', () => {
    for (const who of Object.values(CAST)) {
      let [shakes, jolts] = [0, 0];
      const feel: FeelSink = { shake: () => shakes++, jolt: () => jolts++, kick: (f) => expect(Math.abs(f)).toBeLessThanOrEqual(6), screenFlash: () => {} };
      const fx = new Effects(new Scene(), feel, who.look.tones);
      const count = (e: SimEvent): number => {
        shakes = 0;
        fx.onEvent(e);
        return shakes;
      };
      for (const id of Object.keys(ATTACKS)) {
        const power = ATTACKS[id]!.hits[0]?.power ?? 'ligero';
        expect(count(hit(id, power)) > 0, id).toBe(isFinisher(id));
        jolts = 0;
        fx.jolt(0, 0, 0.1, id);
        expect(jolts > 0, id).toBe(isFinisher(id));
      }
      expect(count({ type: 'playerHit', pos: at, yaw: 0, damage: 5, staggered: true })).toBe(0);
      expect(count({ type: 'parry', pos: at } as SimEvent)).toBe(0);
      expect(count({ type: 'repique', on: true, pos: at })).toBe(1);
      expect(count({ type: 'burp', pos: at, reach: [], floor: [] })).toBe(1);
    }
  });
  it('cada arma tiene remates y el primer golpe de su cadena no lo es', () => {
    for (const w of Object.values(WEAPONS)) {
      expect(isFinisher(w.ground[0]), w.id).toBe(false);
      expect(isFinisher(w.ground.at(-1)), w.id).toBe(true);
    }
  });
  it('con la sacudida al 0 % el campo de visión tampoco se mueve', () => {
    const phys = { raycast: () => null } as never;
    for (const scale of [0, 1]) {
      const cam = new FollowCamera(1.6, 0);
      cam.shakeScale = scale;
      cam.kick(-4);
      let least = cam.baseFov;
      for (let i = 0; i < 20; i++) {
        const before = cam.cam.fov;
        cam.update(1 / 60, new Vector3(), at, null, 0, phys);
        least = Math.min(least, cam.cam.fov);
        // Entra suave: nunca de golpe en un cuadro.
        expect(Math.abs(cam.cam.fov - before)).toBeLessThan(2.2);
      }
      if (scale) expect(least).toBeLessThan(cam.baseFov - 1.5);
      else expect(least).toBe(cam.baseFov);
    }
  });
});

describe('marcas y partículas', () => {
  it('las grietas se borran solas y nunca pasan del tope', () => {
    const r = new Rubble(new Scene(), new Color());
    for (let i = 0; i < 30; i++) r.smash(at, 6, i);
    r.update(1 / 60);
    expect(r.count).toBe(MAX_MARKS);
    for (let t = 0; t < SCAR_LIFE + 0.3; t += 1 / 60) r.update(1 / 60);
    expect(r.count).toBe(0);
  });
  it('una grieta no sigue más allá del borde', () => {
    const r = new Rubble(new Scene(), new Color());
    r.smash(at, 4, 0, true, 1, () => false);
    r.update(1 / 60);
    expect(r.count).toBe(0);
  });
  it('cada material deja lo suyo en el suelo, solo donde lo hay, y se borra', () => {
    const added = (r: Rubble): string[] => {
      const seen: string[] = [];
      const marks = (r as unknown as { marks: { add(kind: string, ...a: unknown[]): void } }).marks;
      const own = marks.add.bind(marks);
      marks.add = (kind, ...a) => (seen.push(kind), own(kind, ...a));
      return seen;
    };
    for (const [of, kind] of [['cera', 'gota'], ['bronce', 'filo'], ['paja', 'paja'], ['tela', 'polvo']] as const) {
      const r = new Rubble(new Scene(), new Color());
      const seen = added(r);
      r.stain(of, { x: 0, y: 1, z: 0 }, 0, true, () => null);
      expect(seen, of).toEqual([]);
      r.stain(of, { x: 0, y: 1, z: 0 }, 0, true, () => 0);
      expect(new Set(seen), of).toEqual(new Set([kind]));
      for (let t = 0; t < SCAR_LIFE + 1; t += 1 / 60) r.update(1 / 60);
      expect(r.count, of).toBe(0);
      for (let i = 0; i < 900; i++) r.stain(of, { x: 0, y: 1, z: 0 }, i, true, () => 0);
      r.update(1 / 60);
      expect(r.count, of).toBeLessThanOrEqual(MAX_MARKS);
    }
    // Y un mazazo rompe cada suelo como lo que es.
    for (const [ground, kind] of [['piedra', 'grieta'], ['madera', 'grieta'], ['bronce', 'filo'], ['cera', 'gota']] as const) {
      const r = new Rubble(new Scene(), new Color());
      const seen = added(r);
      r.under = () => ground;
      r.smash(at, 3, 0);
      expect(new Set(seen), ground).toEqual(new Set([kind]));
    }
  });
  it('miles de chispas reutilizan siempre las mismas', () => {
    const p = new Particles(new Scene());
    const inner = p as unknown as { live: object[]; spare: object[] };
    const seen = new Set<object>();
    for (let i = 0; i < 200; i++) {
      p.sparks(new Vector3(), 0, 40, 9, 2, new Color());
      p.update(1 / 60, new PerspectiveCamera());
      for (const o of [...inner.live, ...inner.spare]) seen.add(o);
    }
    expect(seen.size).toBeLessThanOrEqual(700);
  });
});

describe('reacción a los golpes', () => {
  const after = (yaw: number, force: number, facing = 0, frames = 5): Recoil => {
    const r = new Recoil();
    r.take(yaw, force);
    for (let i = 0; i < frames; i++) r.update(1 / 60);
    r.face(facing);
    return r;
  };
  it('se dobla hacia donde va el golpe: de cara, por la espalda y de lado', () => {
    expect(after(Math.PI, 1).bend).toBeLessThan(-5);
    expect(after(0, 1).bend).toBeGreaterThan(5);
    const side = after(Math.PI / 2, 1);
    expect(Math.abs(side.bend)).toBeLessThan(1);
    expect(side.tilt).toBeLessThan(-5);
    // Hacia +X, que es adonde iba.
    expect(side.offset.x).toBeGreaterThan(0.08);
    expect(Math.abs(side.offset.z)).toBeLessThan(0.01);
  });
  it('cuanto más fuerte, más; y a quien pesa o se cubre, menos', () => {
    const e = (power: 'ligero' | 'pesado' | 'devastador', reaction = 'retroceso') => ({ ...hit('l1', power), reaction }) as Extract<SimEvent, { type: 'hit' }>;
    const push = (f: number): number => after(0, f).offset.length();
    const [light, heavy] = [strength(e('ligero'), undefined), strength(e('pesado'), undefined)];
    expect(push(heavy)).toBeGreaterThan(push(light) * 1.3);
    expect(strength(e('devastador'), undefined)).toBeGreaterThan(heavy);
    expect(strength(e('pesado'), 'jefe')).toBeLessThan(heavy * 0.5);
    expect(strength(e('pesado', 'guardia'), undefined)).toBeLessThan(heavy * 0.5);
  });
  it('nunca se aparta más de un palmo, aguanta un cuadro largo y vuelve a su sitio', () => {
    const r = new Recoil();
    for (let i = 0; i < 40; i++) {
      r.take(i * 0.4, 1.3);
      r.update(i % 5 ? 1 / 60 : 0.3);
      expect(r.offset.length()).toBeLessThanOrEqual(RECOIL_MAX + 1e-9);
      expect(Math.abs(r.lean)).toBeLessThanOrEqual(0.6);
    }
    for (let i = 0; i < 60; i++) r.update(1 / 60);
    r.face(0);
    expect(r.offset.length()).toBeLessThan(0.004);
    expect(Math.abs(r.lean) + Math.abs(r.bend) + Math.abs(r.whip.x)).toBeLessThan(0.3);
  });
  it('dibujar no mueve al enemigo, y al morir se deshace y desaparece', async () => {
    const d = await Driver.create(FLAT, 3);
    const rigs = new EnemyRigs(new Scene());
    const inner = rigs as unknown as { fallen: unknown[] };
    d.sim.debug.freezeAi = true;
    const e = d.sim.spawn('pabilo', { x: 0, y: 0.05, z: 2 }, Math.PI)!;
    const draw = (): void => {
      for (const x of d.sim.events) rigs.onEvent(x);
      rigs.update(d.sim.enemies, d.sim.debris, [], 1, 1 / 60, false, 0);
    };
    for (let i = 0; i < 50; i++) d.tick(), draw();
    const was = { ...e.pos };
    rigs.onEvent({ ...hit('l1', 'pesado'), targetId: e.id } as SimEvent);
    rigs.update(d.sim.enemies, d.sim.debris, [], 1, 1 / 60, false, 0);
    expect(e.pos).toEqual(was);
    expect(rigs.drawn.get(e.id)!.z).toBeCloseTo(e.pos.z, 5);
    d.sim.events.length = 0;
    e.die(0);
    for (const x of d.sim.events) rigs.onEvent(x);
    expect(inner.fallen.length).toBe(1);
    expect(rigs.drawn.has(e.id)).toBe(false);
    for (let i = 0; i < GONE * 60 + 3; i++) d.tick(), draw();
    expect(inner.fallen.length).toBe(0);
  });
});
