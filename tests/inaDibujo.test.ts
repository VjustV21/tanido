import { Matrix4, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ticks } from '../src/core/time';
import { FLOW, FOLD, HEM, coatDepth } from '../src/render/characters/ina/coat';
import { INA_LOOK } from '../src/render/characters/ina/look';
import { HOLSTERED, PENULTIMA as KATANA, SHEATHED, sori } from '../src/render/characters/ina/parts';
import type { InaRig } from '../src/render/characters/ina/rig';
import { WEAPONS } from '../src/sim/combat/arsenal';
import { PENULTIMA } from '../src/sim/combat/penultima';
import { TAMBOR } from '../src/sim/combat/tambor';
import type { WeaponId } from '../src/sim/combat/types';
import { Driver, FLAT } from './helpers';

type Inner = Pick<InaRig, 'onEvent' | 'update' | 'hands' | 'edged' | 'root' | 'barrel'> & { frame: { id: string; m: Matrix4 }[]; frameN: number };
const VER = process.env['VER'];

/** Simulación más dibujo, como en la partida. */
async function stage(weapon: WeaponId = 'penultima') {
  const d = await Driver.create(FLAT, 7, 'ina');
  const rig = INA_LOOK.rig(new Scene()) as unknown as Inner;
  const { player } = d.sim;
  player.weapon = weapon;
  d.sim.debug.freezeAi = d.sim.debug.invincible = true;
  const drawn = new Map<number, Vector3>();
  const frame = (...press: Parameters<Driver['tick']>): void => {
    d.tick(...press);
    for (const e of d.sim.events) rig.onEvent(e);
    drawn.clear();
    for (const e of d.sim.enemies) drawn.set(e.id, new Vector3(e.pos.x, e.pos.y, e.pos.z));
    rig.update(player, 1, 1 / 60, d.sim.enemies, drawn);
  };
  const at = (id: string): Matrix4 | undefined => rig.frame.slice(0, rig.frameN).find((f) => f.id === id)?.m;
  /** Metros que hay entre un arma y su sitio en el cuerpo. */
  const away = (id: string, home: Matrix4): number => {
    const inv = at('pelvis')!.clone().invert();
    return new Vector3().setFromMatrixPosition(at(id)!).applyMatrix4(inv).distanceTo(new Vector3().setFromMatrixPosition(home));
  };
  const out = () => ({ katana: away('katana', SHEATHED) > 0.03, revolver: away('revolver', HOLSTERED) > 0.03 });
  const grip = (): number => rig.hands[0].distanceTo(out().revolver ? new Vector3().setFromMatrixPosition(at('revolver')!) : new Vector3(0, 0.042, 0).applyMatrix4(at('katana')!));
  const run = (n: number): void => { for (let i = 0; i < n; i++) frame(); };
  run(40);
  return { d, rig, player, frame, at, out, grip, run };
}
const blade = (m: Matrix4): Vector3[] => Array.from({ length: 24 }, (_, i) => KATANA.guard + ((KATANA.tip - KATANA.guard) * i) / 23).map((y) => new Vector3(0, y, sori(y)).applyMatrix4(m));

describe('Ina: animaciones', () => {
  it('en todos los ataques la derecha está en su arma, la izquierda en la katana y nunca hay dos fuera', async () => {
    const bad: string[] = [];
    for (const w of ['penultima', 'ultima'] as const) {
      const { d, rig, player, frame, at, out, grip, run } = await stage(w);
      for (const def of Object.values(WEAPONS[w].attacks)) {
        player.respawnAt(0, def.aerial ? 3 : 0.05, 0, 0);
        player.weapon = w;
        d.sim.enemies.length = 0;
        if (def.aerial) player.fsm.go('aire');
        run(def.aerial ? 1 : 25);
        player.startAttack(def.id);
        let [far, left, both, low] = [0, 0, false, 9];
        for (let i = 0; i < ticks(def.startup + Math.min(def.active, 900) + def.recovery) + 40; i++) {
          frame();
          const now = out();
          both ||= now.katana && now.revolver;
          if (now.katana || now.revolver) far = Math.max(far, grip());
          left = Math.max(left, Math.min(...[0.03, 0.205].map((y) => rig.hands[1].distanceTo(new Vector3(0, y, 0).applyMatrix4(at('vaina')!)))));
          if (player.grounded && now.katana) low = Math.min(low, ...blade(at('katana')!).map((p) => p.y));
        }
        if (VER) console.log(def.id, 'derecha', far.toFixed(3), 'izquierda', left.toFixed(3), 'hoja', low.toFixed(2));
        // De la empuñadura a la boca de la vaina hay 17 cm: a medio camino está a menos de 9.
        if (far > 0.03 || left > 0.095 || both || low < -0.01) bad.push(`${def.id}: derecha ${far.toFixed(3)}, izquierda ${left.toFixed(3)}, dos ${both}, hoja ${low.toFixed(2)}`);
      }
    }
    expect(bad).toEqual([]);
  }, 60000);

  it('en el tick del golpe la hoja está tocando a la víctima', async () => {
    const far: string[] = [];
    // Más allá de la hoja llega el tajo de luz (`FAR`, en `flair.ts`).
    for (const id of Object.keys(PENULTIMA).filter((k) => !['kcarga', 'kplunge_land'].includes(k))) {
      const def = PENULTIMA[id]!;
      for (const dist of id === 'kplunge' ? [0.9] : [1.4, 2.2]) {
        const h = def.aerial ? 3 : 0;
        const { d, player, frame, at } = await stage();
        if (h) player.respawnAt(0, h, 0, 0), (player.vel.y = 2), player.fsm.go('aire'), frame();
        const e = d.sim.spawn('muneco', { x: 0, y: id === 'kplunge' ? 0.05 : h || 0.05, z: dist }, Math.PI)!;
        player.yaw = 0;
        player.startAttack(id);
        let hits = 0;
        for (let i = 0; i < 90 && player.attack?.id === id; i++) {
          const was = blade(at('katana')!);
          frame();
          if (!d.sim.events.some((x) => x.type === 'hit')) continue;
          const now = blade(at('katana')!);
          let gap = 9;
          for (let k = 0; k <= 10; k++) now.forEach((p, j) => {
            const q = was[j]!.clone().lerp(p, k / 10);
            gap = Math.min(gap, Math.hypot(Math.max(0, Math.hypot(q.x - e.pos.x, q.z - e.pos.z) - e.radius), Math.max(0, e.pos.y - q.y, q.y - e.pos.y - e.height)));
          });
          if (VER) console.log(id, dist, 'golpe', ++hits, gap.toFixed(2));
          else hits++;
          // Cayendo baja 70 cm por tick: la hoja llega dos ticks después, con el tiempo ya parado.
          if (gap > (id === 'kplunge' ? 1.4 : 0.35)) far.push(`${id} a ${dist} m, golpe ${hits}: ${gap.toFixed(2)}`);
        }
        if (!hits) far.push(`${id} a ${dist} m: no llega`);
      }
    }
    expect(far).toEqual([]);
  }, 60000);

  it('ni el revólver ni la vaina atraviesan la chaqueta mientras corta, corre o esquiva', async () => {
    const worst: Record<string, number> = {};
    const { d, rig, player, frame, at, run } = await stage();
    const look = (when: string): void => {
      const inv = at('pelvis')!.clone().invert();
      const under = (p: Vector3): number => {
        let best = -9;
        FLOW.forEach(([sx, sz], i) => {
          const q = p.clone().applyMatrix4(at(`vuelo${i}`)!.clone().invert());
          if (q.x * sx > -0.015 && q.z * sz > -0.015 && q.y < FOLD) best = Math.max(best, q.y < HEM ? 9 : coatDepth(q.x, q.y, q.z));
        });
        const q = p.clone().applyMatrix4(inv);
        if (q.y >= FOLD - 0.02) best = Math.max(best, coatDepth(q.x, q.y, q.z));
        return best < -8 ? 9 : best;
      };
      const gun = Array.from({ length: 12 }, (_, i) => new Vector3(0, 0.02 + i * 0.024, 0.066)).map((p) => p.applyMatrix4(at('revolver')!));
      worst[`${when} revólver`] = Math.min(worst[`${when} revólver`] ?? 9, ...gun.map(under));
      // La vaina va por fuera: ni la boca ni la punta pueden hundirse.
      const saya = Array.from({ length: 14 }, (_, i) => KATANA.blade + 0.03 + i * 0.06).map((y) => new Vector3(0, y, sori(y)).applyMatrix4(at('vaina')!));
      worst[`${when} vaina`] = Math.min(worst[`${when} vaina`] ?? 9, ...saya.map((p) => -under(p)).filter((v) => v > -8));
    };
    for (const id of ['k1', 'k2', 'k3', 'kh1', 'kraf', 'klh', 'kcontra', 'kdodge']) {
      player.respawnAt(0, 0.05, 0, 0);
      run(20);
      player.startAttack(id);
      for (let i = 0; i < 50 && player.attack?.id === id; i++) frame(), look(id);
    }
    player.respawnAt(0, 0.05, 0, 0);
    d.move.z = 1;
    run(5);
    d.tick('dodge');
    for (let i = 0; i < 40; i++) frame(), look('esquiva');
    if (VER) console.log(worst, rig.edged);
    for (const [k, v] of Object.entries(worst)) expect(v, k).toBeGreaterThan(k.endsWith('revólver') ? 0.03 : 0.0);
  }, 60000);

  it('al cambiar guarda una antes de sacar la otra, con las manos siempre seguidas', async () => {
    const { rig, player, frame, out, grip, run } = await stage();
    player.startAttack('k1');
    run(8);
    expect(out()).toEqual({ katana: true, revolver: false });
    const was = rig.hands[0].clone();
    let [jump, n] = [0, 0];
    const step = (...press: Parameters<typeof frame>): void => {
      was.copy(rig.hands[0]).sub(rig.root);
      frame(...press);
      const moved = was.distanceTo(rig.hands[0].clone().sub(rig.root));
      jump = Math.max(jump, moved);
      if (VER) console.log('cambio', n, moved.toFixed(3), JSON.stringify(out()));
      const now = out();
      expect(now.katana && now.revolver).toBe(false);
      if (now.katana || now.revolver) expect(grip()).toBeLessThan(0.03);
      n++;
    };
    step('swap');
    while (!out().revolver && n < 60) step();
    expect(n / 60).toBeLessThan(0.5);
    for (let i = 0; i < 30; i++) step();
    // Listo: junto al hombro y hacia arriba.
    expect(rig.barrel.y).toBeGreaterThan(0.95);
    step('swap');
    for (let i = 0; i < 40; i++) step();
    expect(out()).toEqual({ katana: false, revolver: false });
    expect(jump).toBeLessThan(0.3);
  });

  it('el tiro apunta en el mismo cuadro; el brazo baja, el retroceso lo sube y vuelve a la espera a los 0,6 s', async () => {
    const { d, rig, player, frame, run } = await stage('ultima');
    run(40);
    d.sim.spawn('muneco', { x: 0, y: 0.05, z: 6 }, Math.PI);
    frame('light');
    expect(d.sim.events.some((e) => e.type === 'gunshot')).toBe(true);
    let [flat, high] = [1, 0];
    for (let i = 0; i < 12; i++) (flat = Math.min(flat, Math.abs(rig.barrel.y))), (high = Math.max(high, rig.barrel.y)), frame();
    expect(high).toBeGreaterThan(0.3);
    let i = 12;
    while (player.sinceShot < ticks(TAMBOR.aim) - 2) frame(), i++;
    expect(rig.barrel.y).toBeLessThan(0.35);
    run(20);
    expect(rig.barrel.y).toBeGreaterThan(0.9);
    expect(flat).toBeLessThan(0.35);
    // Corriendo, el cañón sigue arriba.
    d.move.z = 1;
    let low = 1;
    for (let k = 0; k < 60; k++) frame(), (low = Math.min(low, rig.barrel.y));
    expect(low).toBeGreaterThan(0.85);
  });
});
