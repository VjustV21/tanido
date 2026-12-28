import { Matrix4, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { distXZ } from '../src/core/math';
import { ticks } from '../src/core/time';
import type { ActionName } from '../src/input/actions';
import { sculptPose } from '../src/render/bodyRig';
import { SKELETON, backAt, buildSkin } from '../src/render/characters/mario/body';
import { BAR } from '../src/render/characters/mario/parts';
import { MarioRig, sling } from '../src/render/characters/mario/rig';
import { ERUCTO } from '../src/sim/combat/eructo';
import { BARRA } from '../src/sim/combat/barra';
import { reachOf } from '../src/sim/combat/types';
import { campaign } from './bots';
import { react, route } from './feel';
import { Driver, FLAT } from './helpers';

const VER = process.env['VER'];
const L = 'light';
const H = 'heavy';
const E = 'launcher';

/** Simulación más dibujo, como en `game.ts`. */
async function stage(height = 0) {
  const d = await Driver.create(FLAT, 7, 'mario');
  const rig = new MarioRig(new Scene());
  const { player } = d.sim;
  const drawn = new Map<number, Vector3>();
  const frame = (...press: ActionName[]): void => {
    d.tick(...press);
    for (const e of d.sim.events) rig.onEvent(e);
    drawn.clear();
    for (const e of d.sim.enemies) drawn.set(e.id, new Vector3(e.pos.x, e.pos.y, e.pos.z));
    rig.update(player, 1, 1 / 60, d.sim.enemies, drawn);
  };
  d.sim.debug.freezeAi = d.sim.debug.invincible = true;
  if (height) {
    player.pos.y = height;
    player.vel.y = 2;
    player.fsm.go('aire');
  }
  for (let i = 0; i < (height ? 1 : 20); i++) frame();
  return { d, rig, player, frame };
}
/** Puntos de la Barra dibujada, en el mundo. */
const points = (rig: MarioRig): Vector3[] => {
  const m = (rig as unknown as { mRoot: Matrix4 }).mRoot.clone().multiply(rig.barM);
  return Array.from({ length: 24 }, (_, i) => new Vector3(0, BAR.end + ((BAR.top - BAR.end) * i) / 23, 0).applyMatrix4(m));
};
type Body = { pos: { x: number; y: number; z: number }; radius: number; height: number };
function gap(now: Vector3[], from: Vector3[], e: Body): number {
  let best = Infinity;
  const q = new Vector3();
  for (let i = 0; i < now.length; i++) for (let k = 0; k <= 10; k++) {
    q.lerpVectors(from[i]!, now[i]!, k / 10);
    const flat = Math.max(0, Math.hypot(q.x - e.pos.x, q.z - e.pos.z) - e.radius);
    best = Math.min(best, Math.hypot(flat, Math.max(0, e.pos.y - q.y, q.y - e.pos.y - e.height)));
  }
  return Math.max(0, best - BAR.r);
}

describe('la Barra y el cuerpo', () => {
  it('va pegada a la chepa sin que la atraviese', () => {
    const p = buildSkin().geometry.getAttribute('position');
    const toBar = sculptPose(SKELETON).get('chest')!.clone().multiply(sling()).invert() as Matrix4;
    const v = new Vector3();
    let near = 1;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(toBar);
      if (v.y < BAR.top && v.y > BAR.end) near = Math.min(near, Math.hypot(v.x, v.z) - BAR.r);
    }
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(0.02);
  }, 30_000);

  it('al hombro, andando y corriendo, tampoco se hunde en la espalda', async () => {
    let worst = 1;
    for (const v of [0, 0.35, 1]) {
      const { d, rig, frame } = await stage();
      d.move = { x: 0, z: v };
      for (let i = 0; i < 100; i++) {
        frame();
        if (i < 20 || rig.stowed) continue;
        const chest = (rig as unknown as { mChest: Matrix4 }).mChest.clone().invert();
        for (let y = BAR.end; y <= BAR.top; y += 0.05) {
          const q = new Vector3(0, y, 0).applyMatrix4(rig.barM).applyMatrix4(chest);
          if (Math.abs(q.x) < 0.2 && q.y > -0.1 && q.y < 0.46 && q.z < 0) worst = Math.min(worst, backAt(q.x, q.y) - q.z - BAR.r);
        }
      }
    }
    if (VER) console.log('hombro', worst.toFixed(3));
    expect(worst).toBeGreaterThan(-0.005);
  });

  it('la guarda sola tras un rato de calma y la saca sin retrasar el golpe', async () => {
    const { rig, frame, player } = await stage();
    for (let i = 0; i < 200; i++) frame();
    expect(rig.stowed).toBe(true);
    frame(L);
    expect(rig.stowed).toBe(false);
    for (let i = 0; i < 4; i++) frame();
    const hand = rig.hands[0];
    expect(Math.min(...points(rig).map((q) => q.distanceTo(hand)))).toBeLessThan(0.06);
    expect(player.attack?.id).toBe('b1');
  });

  it('en el tick del golpe la Barra está tocando a la víctima', async () => {
    const far: string[] = [];
    for (const [id, def] of Object.entries(BARRA)) {
      if (id === 'bland') continue;
      for (const dist of id === 'bplunge' ? [0.9] : [1.5, 2.3, reachOf(def) - 0.3]) {
        const h = def.aerial ? 3 : 0;
        const { d, rig, player, frame } = await stage(h);
        const e = d.sim.spawn('muneco', { x: 0, y: id === 'bplunge' ? 0.05 : h || 0.05, z: dist }, Math.PI)!;
        player.yaw = 0;
        player.startAttack(id);
        let hits = 0;
        let was = points(rig);
        for (let i = 0; i < ticks(Math.min(1200, def.startup + def.active)) + 60 && player.state === 'ataque' && player.attack?.id === id; i++) {
          const at = { pos: { ...e.pos }, radius: e.radius, height: e.height };
          frame();
          const now = points(rig);
          if (d.sim.events.some((x) => x.type === 'hit')) {
            const g = gap(now, was, at);
            if (VER) console.log(id, dist.toFixed(1), 'golpe', ++hits, g.toFixed(2));
            else hits++;
            if (g > (def.hits.some((x) => x.shock) ? 1.6 : 0.35)) far.push(`${id} a ${dist.toFixed(1)} m, golpe ${hits}: ${g.toFixed(2)}`);
          }
          was = now;
        }
        if (!hits) far.push(`${id} a ${dist.toFixed(1)} m: no llega`);
      }
    }
    expect(far).toEqual([]);
  }, 30000);
});

describe('andares', () => {
  it('las sandalias no patinan: andando, corriendo, girando ni peleando', async () => {
    const skate = async (act: (s: Awaited<ReturnType<typeof stage>>, i: number) => void, n: number, name: string) => {
      const s = await stage();
      const was = [new Vector3(), new Vector3()];
      let planted = [false, false];
      let [worst, sum, count] = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        act(s, i);
        const now = s.rig.footing!.feet.map((f) => f.planted);
        s.rig.ankles.forEach((a, k) => {
          if (now[k] && planted[k]) {
            const slip = Math.hypot(a.x - was[k]!.x, a.z - was[k]!.z);
            worst = Math.max(worst, slip);
            sum += slip;
            count++;
          }
          was[k]!.copy(a);
        });
        planted = now;
      }
      if (VER) console.log(name, 'patina', worst.toFixed(3), (sum / count).toFixed(4), 'pasos', s.rig.footing!.steps);
      expect(sum / count, name).toBeLessThan(0.006);
      expect(worst, name).toBeLessThan(0.05);
      expect(s.rig.footing!.steps, name).toBeGreaterThan(4);
    };
    for (const v of [0.3, 0.6, 1]) {
      await skate(({ d, frame }, i) => {
        const a = i < 70 ? 0 : (i - 70) * 0.02;
        d.move = { x: Math.sin(a) * v, z: Math.cos(a) * v };
        frame();
      }, 160, `andar ${v}`);
    }
    await skate(({ frame }, i) => frame(...(i % 6 === 0 ? [L] as const : [])), 200, 'combo');
  }, 20000);

  it.each(['barra', 'trigo'] as const)('eructa con la Barra clavada y la espalda recta por un momento (con %s)', async (weapon) => {
    const { d, rig, player, frame } = await stage();
    player.weapon = weapon;
    for (let i = 0; i < 40; i++) frame();
    d.sim.repique.charge = 1;
    const own = rig as unknown as { mChest: Matrix4; mRoot: Matrix4; ankles: Vector3[] };
    const lean = (): number => new Vector3(0, 1, 0).transformDirection(own.mChest).z;
    const start = lean();
    frame('burst');
    const lows: number[] = [];
    const leans: number[] = [];
    const from = own.ankles.map((a) => a.clone());
    let swell = 0;
    for (let i = 1; i < ticks(ERUCTO.ms) - 1; i++) {
      frame();
      const bar = points(rig);
      // Ni la hunde ni se le va de la mano.
      expect(Math.min(...bar.map((q) => q.y))).toBeGreaterThan(-0.03);
      // Con el Trigo, antes tiene que venir de la espalda.
      if (i > 11) expect(Math.min(...bar.map((q) => q.distanceTo(rig.hands[0])))).toBeLessThan(0.07);
      if (i > 12) lows.push(bar.at(-1)!.y);
      leans.push(lean());
      swell = Math.max(swell, rig.swell);
      if (i === 14) own.ankles.forEach((a, k) => from[k]!.copy(a));
      if (i > 14) own.ankles.forEach((a, k) => expect(Math.hypot(a.x - from[k]!.x, a.z - from[k]!.z)).toBeLessThan(0.05));
    }
    if (VER) console.log(weapon, start.toFixed(2), leans.map((x) => x.toFixed(2)).join(' '), Math.max(...lows).toFixed(3), swell);
    expect(Math.max(...lows)).toBeLessThan(0.06);
    expect(Math.min(...leans.slice(0, ticks(ERUCTO.out)))).toBeLessThan(0);
    expect(start).toBeGreaterThan(0.15);
    expect(leans[ticks(ERUCTO.out) + 12]!).toBeGreaterThan(0.1);
    expect(swell).toBeGreaterThan(1.4);
    for (let i = 0; i < 30; i++) frame();
    expect(rig.swell).toBeLessThan(0.05);
    expect(rig.weapon).toBe(weapon);
  });

  it('responde igual de rápido que los demás: el destello se para y se esquiva', async () => {
    for (const button of ['parry', 'dodge'] as const) for (const ms of [250, 380]) {
      const r = await react(0, button, ms, undefined, 'pabilo', 'mario', 'barra');
      expect(r, `${button} ${ms}`).toEqual(await react(0, button, ms));
    }
  });
});

describe('la Barra peleando', () => {
  it('todas las rutas conectan de 1 a 6 m', async () => {
    const miss: string[] = [];
    for (const r of [[L, L, L, L], [L, H], [L, L, H], [L, L, L, H], [H, H, H], [E, L, L, L, L], [E, L, L, H], [E, L, E, L]] as ActionName[][]) {
      for (const dist of [1, 2, 3.5, 5, 6]) {
        const out = await route(r, dist, 0, { weapon: 'barra', steer: true });
        // De lejos el primero acorta la distancia; a partir de ahí, ni un fallo.
        out.forEach((o, i) => {
          if (!o.hit && !(i === 0 && dist > 3)) miss.push(`${r.join(' ')} a ${dist}: ${o.id}`);
        });
      }
    }
    expect(miss).toEqual([]);
  }, 60000);

  it('el batazo manda al rival volando contra otro, y el choque le duele', async () => {
    const d = await Driver.create(FLAT, 7, 'mario');
    d.sim.debug.freezeAi = true;
    const [a, b, c] = [d.enemy('pabilo', 0, 1.8), d.enemy('pabilo', 1.4, 6), d.enemy('pabilo', -8, 6)];
    d.run(50);
    for (const e of [a, b, c]) e.hp = 500;
    d.sim.player.startAttack('b4');
    d.run(70);
    expect(distXZ(a.pos, d.sim.player.pos)).toBeGreaterThan(3.5);
    expect(b.hp).toBeLessThan(500);
    expect(c.hp).toBe(500);
    expect(a.bowl).toBeNull();
  });

  it('pega menos fuerte que Yugen pero más veces, y aguanta las mismas oleadas', async () => {
    const run = async (who: 'yugen' | 'mario') => {
      const all = await Promise.all(Array.from({ length: 12 }, (_, i) => 101 * (i + 1)).map((s) => campaign('badajo', 'normal', s, 400, who)));
      expect(all.every((r) => r.done && r.deaths === 0), who).toBe(true);
      const sum = (f: (r: (typeof all)[number]) => number): number => all.reduce((x, r) => x + f(r), 0);
      return { time: sum((r) => r.time) / all.length, each: sum((r) => r.damage) / sum((r) => r.landed), rate: sum((r) => r.landed) / sum((r) => r.time) };
    };
    const [y, m] = [await run('yugen'), await run('mario')];
    if (VER) console.log(y, m);
    expect(m.each).toBeLessThan(y.each * 0.7);
    expect(m.rate).toBeGreaterThan(y.rate * 1.2);
    expect(m.time / y.time).toBeGreaterThan(0.8);
    expect(m.time / y.time).toBeLessThan(1.3);
  }, 90000);
});
