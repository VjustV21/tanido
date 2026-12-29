import { Matrix4, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CAST } from '../src/characters';
import { ticks } from '../src/core/time';
import { FACE_BONES } from '../src/render/anim/face';
import type { Life } from '../src/render/anim/life';
import { Ragdoll, zoneOf } from '../src/render/anim/ragdoll';
import { Recoil } from '../src/render/anim/recoil';
import type { BodyRig } from '../src/render/bodyRig';
import type { Effects } from '../src/render/fx/effects';
import { CHARACTERS, type CharacterId } from '../src/sim/characters';
import { WEAPONS } from '../src/sim/combat/arsenal';
import { Driver, FLAT } from './helpers';

const WHO: readonly CharacterId[] = ['tanedora', 'yugen', 'mario', 'pano', 'ina'];
const quiet = { flare() {}, lashGround() {}, particles: { sparks() {}, puffs() {}, add() {} } } as unknown as Effects;
const DT = 1 / 60;

async function stage(who: CharacterId) {
  const d = await Driver.create(FLAT, 7, who);
  const rig = CAST[who].look.rig(new Scene()) as BodyRig;
  rig.connect(quiet, () => {});
  d.sim.debug.freezeAi = d.sim.debug.invincible = true;
  const frame = (): void => {
    d.tick();
    for (const e of d.sim.events) rig.onEvent(e);
    rig.update(d.sim.player, 1, DT, [], new Map());
  };
  return { d, rig, player: d.sim.player, frame, added: () => Object.values((rig.life as unknown as { add: Life & Record<string, number> }).add).map(Math.abs) };
}

describe.each(WHO)('%s: vida entre posturas', (who) => {
  it('respira y cambia el peso de pierna quieto, y nada de eso queda cuando el arma pega', async () => {
    const { d, rig, player, frame, added } = await stage(who);
    const hips = new Set<number>();
    for (let i = 0; i < 700; i++) {
      frame();
      hips.add(Math.round((rig.life as unknown as { add: { hx: number } }).add.hx * 200));
    }
    expect(hips.size).toBeGreaterThan(2);
    for (const w of CHARACTERS[who].weapons) for (const def of Object.values(WEAPONS[w].attacks).filter((a) => !a.aerial && !a.charge && a.startup >= 100)) {
      player.respawnAt(0, 0.05, 0, 0);
      player.weapon = w;
      for (let i = 0; i < 8; i++) d.move.z = 1, frame();
      d.move.z = 0;
      player.startAttack(def.id);
      const [from, to] = [ticks(def.startup), ticks(def.startup + def.active)];
      while (player.attack?.id === def.id && player.fsm.t < to) {
        frame();
        if (player.fsm.t >= from && player.fsm.t < to) expect(Math.max(...added()), def.id).toBeLessThan(0.35);
      }
    }
  });

  it('pelear cansa y descansar lo cura', async () => {
    const { rig, frame } = await stage(who);
    for (let i = 0; i < 40; i++) rig.onEvent({ type: 'swing', attack: 'l1', weapon: CHARACTERS[who].weapons[0], power: 'pesado' });
    for (let i = 0; i < 90; i++) frame();
    const tired = rig.life.tired;
    for (let i = 0; i < 1500; i++) frame();
    expect([tired > 0.4, rig.life.tired < 0.05]).toEqual([true, true]);
  });

  it('si tiene cara, parpadea, abre los ojos y mueve sus huesos sin separarlos de la cabeza', async () => {
    const { rig, frame } = await stage(who);
    if (!rig.face) return;
    expect(FACE_BONES.every((b) => rig.hide!.bones.includes(b))).toBe(true);
    let [blinks, was, open] = [0, 0, 0];
    const o = new Vector3();
    for (let i = 0; i < 900; i++) {
      frame();
      if (rig.face.shut > 0.8 && was <= 0.8) blinks++;
      if (rig.face.shut < 0.1) open++;
      was = rig.face.shut;
      for (const b of FACE_BONES) expect(o.set(0, 0.08, 0.1).applyMatrix4(rig.face.local(b)).distanceTo(new Vector3(0, 0.08, 0.1))).toBeLessThan(0.03);
    }
    expect(blinks).toBeGreaterThan(2);
    expect(open).toBeGreaterThan(700);
    rig.face.posing = true;
    frame();
    expect(rig.face.shut).toBe(0);
  });
});

describe('caer con peso', () => {
  const settle = (r: Ragdoll, n: number, limp: boolean, ground: boolean): number => {
    let most = 0;
    for (let i = 0; i < n; i++) r.turn(DT, limp, ground), (most = Math.max(most, Math.abs(r.tumble)));
    return most;
  };
  it('gira según dónde le dan, se tiende por ese lado y se levanta derecho', () => {
    const lie = (along: number, zone: 'cabeza' | 'piernas'): number => {
      const r = new Ragdoll();
      r.knock(along, 0.2, 1, zone);
      expect(settle(r, 40, true, false)).toBeLessThan(190);
      settle(r, 80, true, true);
      return r.tumble;
    };
    // De cara y en la cabeza, de espaldas; si le quitan las piernas, de bruces.
    expect(lie(-1, 'cabeza')).toBeCloseTo(-88, -1);
    expect(lie(-1, 'piernas')).toBeCloseTo(88, -1);
    const r = new Ragdoll();
    r.knock(-1, 0, 1, 'tronco');
    settle(r, 60, true, true);
    settle(r, 120, false, true);
    expect([Math.abs(r.tumble) < 2, Math.abs(r.roll) < 2, r.muscle]).toEqual([true, true, 1]);
  });
  it('las manos sueltas no se estiran más que el brazo ni atraviesan el suelo', () => {
    const r = new Ragdoll();
    r.knock(-1, 0.5, 1.2, 'cabeza');
    const root = new Matrix4();
    const [shoulders, hands] = [[new Vector3(-0.26, 1.2, 0), new Vector3(0.26, 1.2, 0)] as const, [new Vector3(), new Vector3()] as const];
    for (let i = 0; i < 120; i++) {
      const y = Math.max(0, 1.5 * Math.sin((i / 60) * Math.PI));
      r.turn(DT, true, y === 0);
      root.makeRotationX((r.tumble * Math.PI) / 180).setPosition(i * 0.12, y + 0.4, 0);
      hands[0].set(-0.8, 1.2, 0), hands[1].set(0.8, 1.2, 0);
      r.arms(DT, root, shoulders, hands, 1, 1, 0);
      hands.forEach((h, k) => {
        if (r.muscle > 0.02) return;
        expect(h.distanceTo(shoulders[k]!)).toBeLessThan(1.15);
        expect(h.clone().applyMatrix4(root).y).toBeGreaterThan(0.05);
      });
    }
  });
  it('cada zona cede a su manera', () => {
    const hit = (h: number) => {
      const r = new Recoil();
      r.take(0, 1, zoneOf(h));
      let [neck, knee] = [0, 0];
      for (let i = 0; i < 20; i++) r.update(DT), r.face(Math.PI), (neck = Math.max(neck, Math.abs(r.whip.x))), (knee = Math.max(knee, r.knee));
      return { neck, knee };
    };
    const [head, legs] = [hit(0.9), hit(0.1)];
    expect(head.neck).toBeGreaterThan(legs.neck);
    expect(legs.knee).toBeGreaterThan(0.05);
    expect(head.knee).toBe(0);
  });
});

describe.each(WHO)('%s: manos', (who) => {
  /** Lo que gira cada dedo respecto a su mano, en radianes. */
  const spread = (rig: BodyRig): number[][] => {
    const body = (rig as unknown as { skin: { bones: { matrixWorld: Matrix4 }[]; skin: { bones: readonly string[] } } }).skin;
    const at = (n: string): Matrix4 => body.bones[body.skin.bones.indexOf(n)]!.matrixWorld;
    return ['R', 'L'].flatMap((n) => {
      const hand = body.skin.bones.find((b) => b.endsWith(n) && body.skin.bones.includes(`${b}0`) && at(b).elements[15] === 1 && Math.abs(at(b).determinant()) > 0.1);
      if (!hand) return [];
      const palm = at(hand).clone().invert();
      return [[0, 1, 2, 3].map((i) => new Matrix4().multiplyMatrices(palm, at(`${hand}${i}`))).map(({ elements: e }) => Math.atan2(e[1]!, e[0]!) * (n === 'R' ? -1 : 1))];
    });
  };

  it('cada dedo va a su aire, nunca se sale de la mano, y al pegar cierra el puño', async () => {
    const { d, rig, player, frame } = await stage(who);
    const each = [new Set<number>(), new Set<number>(), new Set<number>(), new Set<number>()];
    let apart = 0;
    for (let i = 0; i < 500; i++) {
      frame();
      const hands = spread(rig);
      expect(hands.length).toBe(2);
      for (const four of hands) {
        four.forEach((a, k) => each[k]!.add(Math.round(a * 100)));
        apart = Math.max(apart, Math.max(...four) - Math.min(...four));
        expect(Math.max(...four.map(Math.abs))).toBeLessThan(0.75);
      }
    }
    for (const seen of each) expect(seen.size).toBeGreaterThan(3);
    // Uno detrás de otro: si fueran a la vez no se separarían nunca.
    expect(apart).toBeGreaterThan(0.04);

    const def = Object.values(WEAPONS[CHARACTERS[who].weapons[0]].attacks).find((a) => !a.aerial && !a.charge && a.startup >= 100)!;
    player.startAttack(def.id);
    while (player.attack?.id === def.id && player.fsm.t < ticks(def.startup)) frame();
    for (const four of spread(rig)) expect(Math.max(...four.map(Math.abs))).toBeLessThan(0.05);
    expect(d.sim.player).toBe(player);
  });
});

describe('Pano: puños dirigidos', () => {
  const fist = async (y: number, x = 0): Promise<Vector3> => {
    const d = await Driver.create(FLAT, 7, 'pano');
    const rig = CAST.pano.look.rig(new Scene()) as BodyRig;
    rig.connect(quiet, () => {});
    d.sim.debug.freezeAi = d.sim.debug.invincible = true;
    const { player } = d.sim;
    player.weapon = 'manos';
    const e = d.sim.spawn('pabilo', { x, y: 0.05, z: 1.6 }, Math.PI)!;
    // Solo se dibuja en otro sitio: la simulación no se entera.
    const drawn = new Map([[e.id, new Vector3(x, 0.05 + y, 1.6)]]);
    player.yaw = 0;
    player.startAttack('n1');
    player.target = e;
    while (player.fsm.t < ticks(player.attack!.startup)) {
      d.tick();
      rig.update(player, 1, DT, [e], drawn);
    }
    return rig.hands[0].clone();
  };
  it('van hacia arriba, hacia abajo y hacia el lado de la víctima, y con una delante no cambian', async () => {
    const [level, near, high, low, left, right] = [await fist(0), await fist(0.05), await fist(0.8), await fist(-0.8), await fist(0, 0.35), await fist(0, -0.35)];
    expect(near.distanceTo(level)).toBeLessThan(0.06);
    expect(high.y - level.y).toBeGreaterThan(0.12);
    expect(level.y - low.y).toBeGreaterThan(0.12);
    expect(left.x - right.x).toBeGreaterThan(0.1);
  });
});
