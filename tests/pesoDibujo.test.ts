import { Matrix4, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ticks } from '../src/core/time';
import { buzzFor } from '../src/input/rumble';
import { FollowCamera } from '../src/render/camera';
import { SWORD_CLIPS } from '../src/render/characters/yugen/clips';
import { BLADE } from '../src/render/characters/yugen/parts';
import { YugenRig } from '../src/render/characters/yugen/rig';
import { MERIDIANA } from '../src/sim/combat/meridiana';
import { reachOf, type WeaponId } from '../src/sim/combat/types';
import { Driver, FLAT } from './helpers';

/** Simulación más dibujo, sin navegador: lo mismo que hace `game.ts` en cada cuadro. */
async function stage(weapon: WeaponId = 'meridiana', height = 0) {
  const d = await Driver.create(FLAT, 7, 'yugen');
  const rig = new YugenRig(new Scene());
  const cues: string[] = [];
  rig.connect(null as never, (c) => cues.push(c));
  const { player } = d.sim;
  player.weapon = weapon;
  const drawn = new Map<number, Vector3>();
  const frame = (...press: Parameters<Driver['tick']>): void => {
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
  return { d, rig, player, frame, cues };
}

const m = new Matrix4();
/** La hoja dibujada, de la guarda a la punta. */
const edge = (rig: YugenRig): Vector3[] => {
  rig.sword3(m);
  return Array.from({ length: 40 }, (_, i) => new Vector3(0, 0.25 + ((BLADE - 0.25) * i) / 39, 0).applyMatrix4(m));
};
type Body = { pos: { x: number; y: number; z: number }; radius: number; height: number };
/** De la hoja al cuerpo, contando lo barrido desde `from` y descontando su medio ancho. */
function gap(now: Vector3[], e: Body, from: Vector3[]): number {
  let best = Infinity;
  const q = new Vector3();
  const pivot = now[0]!;
  const old = from[0]!;
  const a = new Vector3();
  const b = new Vector3();
  for (let i = 0; i < now.length; i++) {
    for (let k = 0; k <= 12; k++) {
      // La hoja gira alrededor de la guarda: entre dos cuadros va en arco, no en línea recta.
      a.subVectors(from[i]!, old);
      b.subVectors(now[i]!, pivot);
      const len = b.length();
      q.lerpVectors(a, b, k / 12).setLength(len || 1e-4).add(a.lerpVectors(old, pivot, k / 12));
      const flat = Math.max(0, Math.hypot(q.x - e.pos.x, q.z - e.pos.z) - e.radius);
      const up = Math.max(0, e.pos.y - q.y, q.y - e.pos.y - e.height);
      best = Math.min(best, Math.hypot(flat, up));
    }
  }
  return Math.max(0, best - 0.2);
}

const IDS = Object.keys(MERIDIANA).filter((id) => id !== 'mland');

describe('la hoja y los golpes', () => {
  it('en el tick del golpe la hoja está tocando a la víctima', async () => {
    const far: string[] = [];
    for (const id of IDS) {
      const def = MERIDIANA[id]!;
      for (const dist of id === 'mplunge' ? [0.9] : [1.6, 2.4, reachOf(def) - 0.3]) {
        const h = def.aerial ? 3 : 0;
        const { d, rig, player, frame } = await stage('meridiana', h);
        const e = d.sim.spawn('muneco', { x: 0, y: id === 'mplunge' ? 0.05 : h || 0.05, z: dist }, Math.PI)!;
        player.yaw = 0;
        player.startAttack(id);
        let hits = 0;
        for (let i = 0; i < ticks(Math.min(1200, def.startup + def.active)) + 60 && player.state === 'ataque' && player.attack?.id === id; i++) {
          const before = edge(rig);
          frame();
          if (!d.sim.events.some((x) => x.type === 'hit')) continue;
          const g = gap(edge(rig), e, before);
          if (process.env['VER']) console.log(id, dist.toFixed(1), 'golpe', hits + 1, g.toFixed(2));
          // Los que rompen el suelo aciertan también con la onda, más allá de la hoja.
          const wave = def.hits.some((x) => x.shock) ? 1.6 : 0.3;
          if (g > wave) far.push(`${id} a ${dist.toFixed(1)} m: ${g.toFixed(2)}`);
          hits++;
        }
        if (!hits) far.push(`${id} a ${dist.toFixed(1)} m: no llega`);
      }
    }
    expect(far).toEqual([]);
  }, 30000);

  it('el cuerpo se mueve desde el primer cuadro y cada tajo tiene su soplo', async () => {
    for (const id of IDS) {
      const { rig, player, frame, cues } = await stage('meridiana', MERIDIANA[id]!.aerial ? 3 : 0);
      const at = [rig.hands[0].clone().sub(rig.root), rig.tip.clone().sub(rig.root)];
      player.startAttack(id);
      frame();
      frame();
      const moved = Math.max(rig.hands[0].clone().sub(rig.root).distanceTo(at[0]!), rig.tip.clone().sub(rig.root).distanceTo(at[1]!));
      expect(moved, id).toBeGreaterThan(0.04);
      for (let i = 0; i < 120 && player.attack?.id === id; i++) frame();
      expect(cues.filter((c) => c.startsWith('tajo')).length, id).toBeGreaterThanOrEqual(MERIDIANA[id]!.hits.length);
    }
  }, 20000);

  it('la anticipación nunca se queda quieta, y el tajo es lo más rápido', () => {
    for (const [id, c] of Object.entries(SWORD_CLIPS)) {
      if (id === 'mland' || id === 'mplunge') continue;
      const keys = c.filter((k) => k.p <= 1);
      expect(keys.length, id).toBeGreaterThanOrEqual(3);
      expect(Math.max(...keys.slice(1).map((k, i) => k.p - keys[i]!.p)), id).toBeLessThanOrEqual(0.56);
    }
  });
});

describe('pies en el suelo', () => {
  /** Lo que se desplaza un pie dibujado mientras está plantado, por cuadro. */
  const skate = async (weapon: WeaponId, act: (s: Awaited<ReturnType<typeof stage>>, i: number) => void, n: number) => {
    const s = await stage(weapon);
    const was = [new Vector3(), new Vector3()];
    let planted = [false, false];
    let worst = 0;
    let sum = 0;
    let count = 0;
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
    if (process.env['VER']) console.log(weapon, 'patina', { worst: worst.toFixed(3), mean: (sum / count).toFixed(4), steps: s.rig.footing!.steps });
    return { worst, mean: sum / count, steps: s.rig.footing!.steps };
  };
  it('andando, corriendo, esprintando y girando no patinan', async () => {
    for (const w of ['meridiana', 'vigilia'] as const) {
      for (const v of [0.3, 0.6, 1]) {
        const r = await skate(w, ({ d, frame }, i) => {
          const a = i < 70 ? 0 : (i - 70) * 0.02;
          d.move = { x: Math.sin(a) * v, z: Math.cos(a) * v };
          frame();
        }, 160);
        expect(r.mean, `${w} ${v}`).toBeLessThan(0.006);
        expect(r.worst, `${w} ${v}`).toBeLessThan(0.05);
        expect(r.steps, `${w} ${v}`).toBeGreaterThan(4);
      }
    }
  }, 20000);
  it('en el combo tampoco, ni en el paso con que recupera el equilibrio', async () => {
    const r = await skate('meridiana', ({ frame }, i) => frame(...(i % 6 === 0 ? (['light'] as const) : [])), 200);
    expect(r.mean).toBeLessThan(0.006);
    expect(r.steps).toBeGreaterThan(8);
  });
});

describe('caída y empuje', () => {
  it('cuanto más alta la caída, más dobla las rodillas', async () => {
    const dip = async (h: number): Promise<number> => {
      const { rig, player, frame } = await stage();
      const stand = rig.shoulders.y - rig.root.y;
      player.pos.y = h;
      player.fsm.go('aire');
      player.grounded = false;
      while (!player.grounded) frame();
      let low = 9;
      for (let i = 0; i < 30; i++) {
        frame();
        low = Math.min(low, rig.shoulders.y - rig.root.y);
      }
      return stand - low;
    };
    const [a, b] = [await dip(1.2), await dip(5)];
    expect(a).toBeGreaterThan(0.1);
    expect(b).toBeGreaterThan(a * 1.3);
    expect(b).toBeLessThan(0.65);
  });

  it('la sacudida va hacia donde barre el golpe, vuelve sola, no se acumula y respeta la opción', () => {
    const phys = { raycast: () => null } as never;
    const zero = new Vector3();
    const run = (scale: number, jolts: number): Vector3[] => {
      const cam = new FollowCamera(1.6, 0);
      cam.shakeScale = scale;
      cam.snap(zero, 0);
      for (let i = 0; i < 60; i++) cam.update(1 / 60, zero, zero, null, 0, phys);
      const rest = cam.cam.position.clone();
      for (let i = 0; i < jolts; i++) cam.jolt(Math.PI / 2, 0, 0.18);
      return Array.from({ length: 30 }, () => {
        cam.update(1 / 60, zero, zero, null, 0, phys);
        return cam.cam.position.clone().sub(rest);
      });
    };
    const one = run(1, 1);
    const peak = (l: Vector3[]): number => Math.max(...l.map((v) => v.x));
    expect(peak(one)).toBeGreaterThan(0.08);
    expect(one[29]!.length()).toBeLessThan(0.01);
    expect(peak(run(1, 12))).toBeCloseTo(peak(one), 5);
    expect(peak(run(0.4, 1))).toBeCloseTo(peak(one) * 0.4, 2);
    expect(peak(run(0, 1))).toBeCloseTo(0, 5);
  });

  it('la vibración crece con la fuerza del golpe', () => {
    const hit = (power: 'ligero' | 'pesado', hitstop: number) =>
      buzzFor({ type: 'hit', enemyId: 1, pos: { x: 0, y: 0, z: 0 }, yaw: 0, power, hitstop, reaction: 'retroceso', damage: 20, attack: 'm1', bell: false } as never)!;
    const [a, b, c, d] = [hit('ligero', 50), hit('ligero', 80), hit('pesado', 140), hit('pesado', 180)];
    expect(b[0]).toBeGreaterThan(a[0]);
    expect(c[0]).toBeGreaterThan(b[0]);
    expect(d[0] * d[2]).toBeGreaterThan(c[0] * c[2]);
    // La de la Tañedora no cambia.
    expect(a).toEqual([0.12, 0.42, 55]);
    expect(hit('pesado', 110)).toEqual([0.75, 0.45, 130]);
  });
});
