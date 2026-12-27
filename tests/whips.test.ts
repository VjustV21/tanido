import { Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ticks } from '../src/core/time';
import { TanedoraRig } from '../src/render/characters/tanedoraRig';
import { AIM, WHIP_CLIPS, WHIP_FEEL } from '../src/render/whips/clips';
import { Lash } from '../src/render/whips/lash';
import { CUERDAS } from '../src/sim/combat/cuerdas';
import { reachOf } from '../src/sim/combat/types';
import { Driver } from './helpers';

const IDS = Object.keys(CUERDAS);
const airborne = (id: string): boolean => CUERDAS[id]!.aerial === true;

/** Simulación más dibujo, sin navegador: lo mismo que hace `game.ts` en cada cuadro. */
async function stage(height = 0) {
  const d = await Driver.create();
  const rig = new TanedoraRig(new Scene());
  const { player } = d.sim;
  player.weapon = 'cuerdas';
  const drawn = new Map<number, Vector3>();
  const frame = (): void => {
    d.tick();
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

type Body = { pos: { x: number; y: number; z: number }; radius: number; height: number };

/** Puntos de las cuerdas que intervienen en el golpe, cada pocos centímetros. */
function points(rig: TanedoraRig, id: string): Vector3[] {
  const out: Vector3[] = [];
  rig.whip.sides.forEach((s, i) => {
    if (!AIM[id]![i]!.used) return;
    for (let j = 0; j < 30 * 4; j++) {
      const x = (j / 119) * s.lash.m;
      const k = Math.min(s.lash.m - 1, Math.floor(x));
      out.push(new Vector3().lerpVectors(s.lash.p[k]!, s.lash.p[k + 1]!, x - k));
    }
  });
  return out;
}

/** Separación entre la cuerda dibujada y un cuerpo. Con `from`, cuenta también lo barrido desde ahí. */
function gap(now: Vector3[], e: Body, from: Vector3[] = now): number {
  let best = Infinity;
  const q = new Vector3();
  for (let i = 0; i < now.length; i++) {
    for (let k = from === now ? 6 : 0; k <= 6; k++) {
      q.lerpVectors(from[i]!, now[i]!, k / 6);
      const flat = Math.max(0, Math.hypot(q.x - e.pos.x, q.z - e.pos.z) - e.radius);
      const up = Math.max(0, e.pos.y - q.y, q.y - e.pos.y - e.height);
      best = Math.min(best, Math.hypot(flat, up));
    }
  }
  return best;
}

describe('física de la cuerda', () => {
  it('ni se estira, ni baja del suelo, ni revienta con una mano nerviosa', () => {
    const l = new Lash();
    const hand = new Vector3(0, 1, 0);
    l.reset(hand);
    for (let i = 0; i < 2400; i++) {
      const t = i / 240;
      hand.set(Math.sin(t * 23) * 0.7, 1 + Math.cos(t * 31) * 0.5, Math.sin(t * 17) * 0.7);
      l.setLength(0.3 + 3.5 * (1 + Math.sin(t * 3)), hand);
      l.step(1 / 240, hand, null, 0.03, null, 1.1);
      let len = 0;
      for (let j = 1; j <= l.m; j++) {
        len += l.p[j]!.distanceTo(l.p[j - 1]!);
        expect(l.p[j]!.y).toBeGreaterThan(-0.02);
      }
      expect(Math.abs(len - l.length)).toBeLessThan(l.length * 0.03 + 0.02);
    }
  });
});

describe('golpes de las Cuerdas', () => {
  it('cada golpe tiene postura, puntería y sentido', () => {
    for (const id of IDS) for (const t of [WHIP_CLIPS, WHIP_FEEL, AIM]) expect(t[id], id).toBeDefined();
  });

  it('en el tick del golpe la cuerda está tocando a la víctima, cerca y al límite del alcance', async () => {
    for (const id of IDS) {
      const def = CUERDAS[id]!;
      const reach = reachOf(def);
      for (const dist of [1.6, 3, reach - 0.3]) {
        const h = airborne(id) ? 3 : 0;
        const { d, rig, player, frame } = await stage(h);
        const e = d.sim.spawn('muneco', { x: 0, y: id === 'pesca' ? 0.05 : h || 0.05, z: dist }, Math.PI)!;
        player.yaw = 0;
        player.startAttack(id);
        let hits = 0;
        for (let i = 0; i < ticks(def.startup + def.active) + 30 && player.state === 'ataque'; i++) {
          frame();
          if (d.sim.events.some((x) => x.type === 'hit')) expect(gap(points(rig, id), e), `${id} a ${dist.toFixed(1)} m, golpe ${++hits}`).toBeLessThan(0.15);
        }
        expect(hits, `${id} a ${dist.toFixed(1)} m`).toBeGreaterThan(0);
      }
    }
  }, 30000);

  it('a cámara lenta y a 30 o 240 cuadros por segundo el golpe llega igual', async () => {
    // [cuadros por tick, segundos de juego por cuadro]
    for (const parts of [0.5, 4, 12]) {
      for (const id of ['c1', 'c2', 'c3', 'c4', 'ch1']) {
        const { d, rig, player } = await stage();
        const e = d.sim.spawn('muneco', { x: 0, y: 0.05, z: 3.4 }, Math.PI)!;
        const drawn = new Map<number, Vector3>();
        player.yaw = 0;
        player.startAttack(id);
        let hit = false;
        for (let i = 0; i < 40 && !hit; i++) {
          const n = Math.max(1, 1 / parts);
          for (let k = 0; k < n; k++) {
            d.tick();
            hit ||= d.sim.events.some((x) => x.type === 'hit');
          }
          drawn.set(e.id, new Vector3(e.pos.x, e.pos.y, e.pos.z));
          const draws = Math.max(1, parts);
          for (let k = 1; k <= draws; k++) rig.update(player, k / draws, 1 / 60 / parts, d.sim.enemies, drawn);
          for (const s of rig.whip.sides) expect(Number.isFinite(s.lash.tip.x)).toBe(true);
        }
        expect(hit, id).toBe(true);
        expect(gap(points(rig, id), e), `${id} con ${parts} cuadros por tick`).toBeLessThan(0.3);
      }
    }
  }, 30000);

  it('los giros pasan también por quien está al lado o detrás', async () => {
    for (const id of IDS) {
      // Pesca y Corro atrapan a más gente de la que alcanzan dos cuerdas: se enrollan en los más lejanos.
      if (id === 'pesca' || id === 'ch2') continue;
      const def = CUERDAS[id]!;
      if (!def.hits.some((x) => x.shape.kind === 'arc' && x.shape.halfAngle >= 180)) continue;
      const { rig, player, frame } = await stage(airborne(id) ? 3 : 0);
      player.yaw = 0;
      player.startAttack(id);
      const best = new Array<number>(8).fill(Infinity);
      while (player.state === 'ataque') {
        const before = points(rig, id);
        frame();
        const now = points(rig, id);
        if (player.fsm.t < ticks(def.startup) - 3 || player.fsm.t > ticks(def.startup + def.active) + 3) continue;
        for (let a = 0; a < 8; a++) {
          const y = (a / 8) * Math.PI * 2;
          const pos = { x: player.pos.x + Math.sin(y) * 3, y: player.pos.y, z: player.pos.z + Math.cos(y) * 3 };
          best[a] = Math.min(best[a]!, gap(now, { pos, radius: 0.45, height: 1.8 }, before));
        }
      }
      best.forEach((x, a) => expect(x, `${id} a ${a * 45}°`).toBeLessThan(1));
    }
  }, 30000);

  it('al acabar, la cuerda vuelve entera a la cadera y deja las manos libres', async () => {
    for (const id of ['c1', 'c4', 'ch1']) {
      const { rig, player, frame } = await stage();
      player.yaw = 0;
      player.startAttack(id);
      while (player.state === 'ataque') frame();
      expect(Math.max(...rig.whip.sides.map((s) => s.grab)), id).toBe(1);
      for (let i = 0; i < 40; i++) frame();
      for (const s of rig.whip.sides) {
        expect(s.grab, id).toBe(0);
        expect(s.lash.length, id).toBeLessThan(0.35);
        expect(s.lash.tip.distanceTo(s.hook), id).toBeLessThan(0.8);
      }
    }
  });
});
