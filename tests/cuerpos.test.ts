import { Material, Matrix4, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CAST } from '../src/characters';
import { ticks } from '../src/core/time';
import { Blender, accent } from '../src/render/anim/flow';
import { attackPhase, sampleClip, STANCE, type Clip, type Pose } from '../src/render/anim/pose';
import { Slack } from '../src/render/anim/slack';
import type { BodyRig } from '../src/render/bodyRig';
import { Scarf } from '../src/render/fx/scarf';
import type { Effects } from '../src/render/fx/effects';
import { CHARACTERS, type CharacterId } from '../src/sim/characters';
import { WEAPONS } from '../src/sim/combat/arsenal';
import { Driver, FLAT } from './helpers';

const WHO: readonly CharacterId[] = ['tanedora', 'yugen', 'mario', 'pano', 'ina'];
const NONE = new Map<number, Vector3>();
const quiet = { lashGround() {}, particles: { sparks() {}, puffs() {}, add() {} } } as unknown as Effects;
type Inner = BodyRig & { pose: Pose; free: boolean; body: { clips: Record<string, Clip> } };

async function stage(who: CharacterId) {
  const d = await Driver.create(FLAT, 7, who);
  const rig = CAST[who].look.rig(new Scene()) as Inner;
  rig.connect(quiet, () => {});
  d.sim.debug.freezeAi = d.sim.debug.invincible = true;
  const frame = (): void => {
    d.tick();
    for (const e of d.sim.events) rig.onEvent(e);
    rig.update(d.sim.player, 1, 1 / 60, [], NONE);
  };
  return { d, rig, player: d.sim.player, frame };
}

describe.each(WHO)('%s', (who) => {
  it('en ningún ataque se separan las manos del arma ni patinan los pies', async () => {
    const bad: string[] = [];
    const { d, rig, player, frame } = await stage(who);
    const axis = new Vector3();
    const hand = new Vector3();
    for (const w of CHARACTERS[who].weapons) {
      for (const def of Object.values(WEAPONS[w].attacks)) {
        player.respawnAt(0, def.aerial ? 3 : 0.05, 0, 0);
        player.weapon = w;
        d.sim.enemies.length = 0;
        if (def.aerial) player.fsm.go('aire');
        for (let i = 0; i < (def.aerial ? 1 : 25); i++) frame();
        player.startAttack(def.id);
        let [apart, slide] = [0, 0];
        const was = rig.ankles.map((a) => a.clone());
        for (let i = 0; i < ticks(def.startup + def.active + def.recovery) + 5 && player.attack?.id === def.id; i++) {
          frame();
          if (rig.edged && !rig.free && rig.pose.two > 0.98) {
            axis.subVectors(rig.tip, rig.hands[0]).normalize();
            hand.subVectors(rig.hands[1], rig.hands[0]);
            apart = Math.max(apart, hand.addScaledVector(axis, -hand.dot(axis)).length());
          }
          rig.ankles.forEach((a, s) => {
            if (i > 1 && player.grounded && !def.aerial && a.y - rig.root.y < 0.075) slide = Math.max(slide, Math.hypot(a.x - was[s]!.x, a.z - was[s]!.z));
            was[s]!.copy(a);
          });
        }
        if (apart > 0.02 || slide > 0.09) bad.push(`${def.id}: mano ${(apart * 100).toFixed(1)} cm, pie ${(slide * 100).toFixed(1)} cm`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('corriendo, el pie que pisa no se mueve', async () => {
    const { d, rig, frame } = await stage(who);
    d.move.z = 1;
    for (let i = 0; i < 60; i++) frame();
    let slide = 0;
    let planted = 0;
    const was = rig.ankles.map((a) => a.clone());
    const held = [false, false];
    for (let i = 0; i < 90; i++) {
      frame();
      rig.footing!.feet.forEach((f, s) => {
        if (f.planted && held[s]) {
          planted++;
          slide = Math.max(slide, Math.hypot(f.at.x - was[s]!.x, f.at.z - was[s]!.z));
        }
        held[s] = f.planted;
        was[s]!.copy(f.at);
      });
    }
    expect(planted).toBeGreaterThan(20);
    expect(slide).toBeLessThan(0.001);
  });

  it('la anticipación y el seguimiento no tocan el contacto ni la fase activa', async () => {
    const { rig } = await stage(who);
    let most = 0;
    for (const w of CHARACTERS[who].weapons) {
      for (const def of Object.values(WEAPONS[w].attacks)) {
        const clip = rig.body.clips[def.id]!;
        const [plain, more] = [{ ...STANCE }, { ...STANCE }];
        const all = ticks(def.startup + def.active + def.recovery);
        for (let t = 0; t <= all; t++) {
          const ph = attackPhase(def, t);
          sampleClip(clip, ph, plain);
          Object.assign(more, plain);
          accent(clip, ph, 1, more);
          const turn = Math.abs(more.cw - plain.cw) + Math.abs(more.cp - plain.cp);
          if (ph >= 0.8 && ph <= 2) expect(more, `${def.id} ${ph}`).toEqual(plain);
          else most = Math.max(most, turn);
          for (const k of ['az', 'el', 'reach', 'spin', 'two'] as const) expect(more[k]).toBe(plain[k]);
        }
      }
    }
    expect(most).toBeGreaterThan(6);
  });
});

describe('mezcla y vaivén', () => {
  it('al cambiar de postura el cuerpo sigue hacia donde iba, sin saltos, y llega exacto', () => {
    const b = new Blender(STANCE);
    const io = { ...STANCE };
    for (let i = 0; i <= 10; i++) {
      Object.assign(io, STANCE, { cw: i * 3 });
      b.apply(io, 1 / 60);
    }
    b.start(io, 0.2);
    const seen = [io.cw];
    for (let i = 0; i < 14; i++) {
      Object.assign(io, STANCE, { cw: 30 });
      b.apply(io, 1 / 60);
      seen.push(io.cw);
    }
    // Pasa de largo antes de volver: no se congela al cambiar.
    expect(seen[1]!).toBeGreaterThan(30.5);
    for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i]! - seen[i - 1]!)).toBeLessThan(5);
    expect(io.cw).toBe(30);
    expect(io.hy).toBe(STANCE.hy);
  });
  it('lo que cuelga se queda atrás al arrancar, se pasa al frenar y acaba quieto', () => {
    const s = new Slack({ at: 0, max: 0.05, puff: 0.01, stiff: 150, brake: 8 });
    const m = new Matrix4();
    const go = (from: number, to: number, n: number): number[] => Array.from({ length: n }, (_, i) => s.update(m.makeTranslation(0, 0, from + ((to - from) * (i + 1)) / n), 1 / 60).z);
    s.update(m.identity(), 1 / 60);
    expect(Math.min(...go(0, 1.4, 12))).toBeLessThan(-0.02);
    const stop = go(1.4, 1.4, 90);
    expect(Math.max(...stop)).toBeGreaterThan(0.015);
    expect(Math.abs(stop.at(-1)!)).toBeLessThan(0.002);
  });
});

describe.each(['tanedora', 'yugen'] as const)('tela y coletas: %s', (who) => {
  const rig = (cloth: (typeof CAST)['yugen']['look']['cloth'][number], fps = 60) => {
    const s = new Scarf(new Scene(), new Material(), cloth);
    const { p } = s as unknown as { p: Vector3[] };
    const a = new Vector3(0, 1.5, 0);
    let now = 0;
    /** Avanza `t` segundos y dice lo más que subió sobre la nuca, lo más rápido que fue y el peor tramo. */
    const go = (t: number, vy = 0, vz = 0) => {
      let [top, fast, long, low] = [0, 0, 0, 9];
      for (let i = 0; i < Math.round(t * fps); i++) {
        const was = p.map((k) => k.clone());
        a.y += vy / fps;
        a.z += vz / fps;
        s.update(a, 0, 0, 1 / fps, (now += 1 / fps));
        p.forEach((k, j) => {
          top = Math.max(top, k.y - a.y);
          fast = Math.max(fast, k.distanceTo(was[j]!) * fps);
          low = Math.min(low, k.y);
          if (j > 0) long = Math.max(long, k.distanceTo(p[j - 1]!) / cloth.length);
        });
      }
      return { top, fast, long, low };
    };
    return { p, a, go };
  };
  it('quieta, solo la mece la brisa', () => {
    for (const cloth of CAST[who].look.cloth) {
      const { go } = rig(cloth);
      go(2);
      const calm = go(10);
      expect(calm.fast).toBeLessThan(1.5);
      expect(calm.top).toBeLessThan(0.01);
    }
  });
  it.each([30, 60, 144])('tras un salto vuelve a colgar sin latigazos, a %i fps', (fps) => {
    for (const cloth of CAST[who].look.cloth) {
      const { go } = rig(cloth, fps);
      go(1);
      go(1 / 3, 7.2);
      go(1 / 3, -7.2);
      go(0.4);
      expect(go(1.5).top).toBeLessThan(0.12);
    }
  });
  it('en una carrera y una esquiva se estira poco y no atraviesa el suelo', () => {
    for (const cloth of CAST[who].look.cloth) {
      const { go, p, a } = rig(cloth);
      go(1);
      const run = go(0.7, 0, 9);
      // Corriendo queda detrás.
      expect(p.at(-1)!.z).toBeLessThan(a.z - cloth.length * 5);
      const dash = go(0.2, 0, 36);
      const stop = go(1);
      for (const r of [run, dash, stop]) {
        expect(r.long).toBeLessThan(1.2);
        expect(r.low).toBeGreaterThan(0.049);
      }
    }
  });
});
