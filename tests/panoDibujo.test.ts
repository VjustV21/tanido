import { Matrix4, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ticks } from '../src/core/time';
import type { SpiritBear } from '../src/render/characters/pano/bear';
import { MANOS_CLIPS, PALA_CLIPS } from '../src/render/characters/pano/clips';
import { PanoFlair } from '../src/render/characters/pano/flair';
import { PANO_LOOK } from '../src/render/characters/pano/look';
import type { PanoRig } from '../src/render/characters/pano/rig';
import type { Effects } from '../src/render/fx/effects';
import { WEAPONS, attackById } from '../src/sim/combat/arsenal';
import { reachOf, type WeaponId } from '../src/sim/combat/types';
import { Driver, FLAT } from './helpers';

const quiet = { lashGround() {}, jolt() {}, particles: { sparks() {}, puffs() {}, add() {} }, rubble: { smash() {}, toss() {} } } as unknown as Effects;
type Inner = PanoRig & { mHead: Matrix4; mRoot: Matrix4 };

async function stage(weapon: WeaponId, height = 0) {
  const d = await Driver.create(FLAT, 7, 'pano');
  const scene = new Scene();
  const rig = PANO_LOOK.rig(scene) as Inner;
  rig.connect(quiet);
  const flair = new PanoFlair(scene, quiet, rig);
  const { player } = d.sim;
  player.weapon = weapon;
  const drawn = new Map<number, Vector3>();
  const frame = (...press: Parameters<Driver['tick']>): void => {
    d.tick(...press);
    for (const e of d.sim.events) rig.onEvent(e), flair.onEvent(e, player);
    drawn.clear();
    for (const e of d.sim.enemies) drawn.set(e.id, new Vector3(e.pos.x, e.pos.y, e.pos.z));
    rig.update(player, 1, 1 / 60, d.sim.enemies, drawn);
    flair.update(player, { alpha: 1, dt: 1 / 60, sdt: 1 / 60, enemies: d.sim.enemies, drawn });
  };
  d.sim.debug.freezeAi = d.sim.debug.invincible = true;
  if (height) {
    player.pos.y = height;
    player.vel.y = 2;
    player.fsm.go('aire');
  }
  // Con enemigos cerca no guarda la Pala.
  for (let i = 0; i < (height ? 1 : 20); i++) frame();
  return { d, rig, flair, player, frame };
}

/** Con qué pega: la Pala entera o, sin ella, puños, hombro y casco. */
function points(rig: Inner, id: string): Vector3[] {
  if (attackById(id).weapon === 'pala') {
    const from = rig.hands[0];
    return Array.from({ length: 24 }, (_, i) => new Vector3().lerpVectors(from, rig.tip, (i + 1) / 24));
  }
  const head = new Vector3(0, 0.12, 0.2).applyMatrix4(rig.mHead).applyMatrix4(rig.mRoot);
  return [rig.hands[0].clone(), rig.hands[1].clone(), head, rig.shoulders.clone()];
}
/** Metros entre lo que golpea y el cuerpo, contando lo barrido en el tick. */
function gap(now: Vector3[], from: Vector3[], e: { pos: { x: number; y: number; z: number }; radius: number; height: number }, slack: number): number {
  let best = Infinity;
  const q = new Vector3();
  now.forEach((v, i) => {
    for (let k = 0; k <= 12; k++) {
      q.lerpVectors(from[i]!, v, k / 12);
      const flat = Math.max(0, Math.hypot(q.x - e.pos.x, q.z - e.pos.z) - e.radius);
      const up = Math.max(0, e.pos.y - q.y, q.y - e.pos.y - e.height);
      best = Math.min(best, Math.hypot(flat, up));
    }
  });
  return Math.max(0, best - slack);
}
/** Los que no dan con el arma: la roca vuela, el agarrón no pega y las caídas aciertan con la onda. */
const APART = new Set(['ph1', 'pland', 'nland', 'nh1', 'nlanza']);

describe('Pano: lo que se ve es lo que pega', () => {
  it('en el tick del golpe, la hoja o el puño están tocando a la víctima', async () => {
    const far: string[] = [];
    for (const w of ['pala', 'manos'] as const) for (const def of Object.values(WEAPONS[w].attacks)) {
      if (APART.has(def.id) || (process.env['SOLO'] && def.id !== process.env['SOLO'])) continue;
      const last = reachOf(def) - 0.3;
      for (const dist of def.plunge ? [0.7] : [1.25, (1.25 + last) / 2, last]) {
        const h = def.aerial ? 3 : 0;
        const { d, rig, player, frame } = await stage(w, h);
        const e = d.sim.spawn('muneco', { x: 0, y: def.plunge ? 0.05 : h || 0.05, z: dist }, Math.PI)!;
        player.yaw = 0;
        player.startAttack(def.id);
        let hit = false;
        for (let i = 0; i < ticks(Math.min(1200, def.startup + def.active)) + 60 && player.attack?.id === def.id; i++) {
          const before = points(rig, def.id);
          frame();
          if (!d.sim.events.some((x) => x.type === 'hit')) continue;
          hit = true;
          const g = gap(points(rig, def.id), before, e, w === 'pala' ? 0.2 : 0.16);
          if (process.env['VER']) console.log(def.id, dist.toFixed(2), g.toFixed(2));
          if (g > (def.hits.some((x) => x.shock) ? 1.2 : 0.35)) far.push(`${def.id} a ${dist.toFixed(1)} m: ${g.toFixed(2)}`);
          break;
        }
        if (!hit) far.push(`${def.id} a ${dist.toFixed(1)} m: no llega`);
      }
    }
    expect(far).toEqual([]);
  }, 60000);

  it('al lanzarlo, las dos manos sostienen al enemigo por encima del casco', async () => {
    const { d, rig, player, frame } = await stage('manos');
    const e = d.sim.spawn('pabilo', { x: 0, y: 0.05, z: 1.5 }, Math.PI)!;
    player.startAttack('nh1');
    for (let i = 0; i < 40 && !(player.carried && player.fsm.t === 16); i++) frame();
    expect(player.carried).toBe(e);
    for (const h of rig.hands) {
      expect(h.y - rig.root.y).toBeGreaterThan(1.55);
      expect(Math.hypot(h.x - e.pos.x, h.z - e.pos.z)).toBeLessThan(0.75);
      expect(Math.abs(h.y - e.pos.y)).toBeLessThan(0.5);
    }
  });

  it('al engancharse, la hoja se clava en el blanco mientras él llega', async () => {
    const { d, rig, player, frame } = await stage('manos');
    const e = d.sim.spawn('pabilo', { x: 0, y: 0.05, z: 11 }, Math.PI)!;
    frame('hook');
    let near = 9;
    for (let i = 0; i < 40 && player.state === 'gancho'; i++) {
      frame();
      if (player.state === 'gancho' && player.hook?.mode === 'ir') near = Math.max(near === 9 ? 0 : near, Math.hypot(rig.tip.x - e.pos.x, rig.tip.z - e.pos.z));
    }
    expect(near).toBeLessThan(0.5);
    for (let i = 0; i < 20; i++) frame();
    expect(rig.flying).toBe(false);
  });

  it('el oso copia cada hueso de Pano, más grande, y se va con el aura', async () => {
    const { d, rig, flair, player, frame } = await stage('manos');
    expect((flair as unknown as { bear: SpiritBear }).bear.k).toBe(0);
    d.sim.repique.charge = 1;
    frame('burst');
    for (let i = 0; i < 90; i++) frame();
    const bear = (flair as unknown as { bear: { k: number; body: { mesh: { visible: boolean }; bones: { matrixWorld: Matrix4 }[]; skin: { bones: string[] } } } }).bear;
    expect(bear.k).toBe(1);
    player.startAttack('n1');
    for (let i = 0; i < 7; i++) frame();
    const paw = new Vector3().setFromMatrixPosition(bear.body.bones[bear.body.skin.bones.indexOf('palmR')]!.matrixWorld);
    const hand = new Vector3();
    rig.lend((part, m) => void (part === 'palmR' && hand.setFromMatrixPosition(m)));
    expect(paw.sub(rig.root).distanceTo(hand.sub(rig.root).multiplyScalar(1.4))).toBeLessThan(0.01);
    d.sim.bear.clear();
    for (let i = 0; i < 40; i++) frame();
    expect(bear.body.mesh.visible).toBe(false);
  });

  it('la anticipación nunca se queda quieta', () => {
    for (const [id, c] of Object.entries({ ...PALA_CLIPS, ...MANOS_CLIPS })) {
      if (/land|plunge/.test(id) || id === 'ndodge') continue;
      const keys = c.filter((k) => k.p <= 1);
      expect(keys.length, id).toBeGreaterThanOrEqual(3);
      expect(Math.max(...keys.slice(1).map((k, i) => k.p - keys[i]!.p)), id).toBeLessThanOrEqual(0.7);
    }
  });
});
