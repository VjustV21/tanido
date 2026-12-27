import { Vector3 } from 'three';
import { distXZ, wrapAngle, yawTo } from '../src/core/math';
import { DT } from '../src/core/time';
import type { ActionName } from '../src/input/actions';
import { FollowCamera } from '../src/render/camera';
import { MAIN, ownerOf, type CharacterId } from '../src/sim/characters';
import { ATTACKS } from '../src/sim/combat/arsenal';
import type { WeaponId } from '../src/sim/combat/types';
import { ENEMIES, type HostileId, type Squad } from '../src/sim/enemies/defs';
import type { Enemy } from '../src/sim/enemies/enemy';
import { Driver, FLAT } from './helpers';

/** Mediciones de sensación: lo que se puede contar antes de que una persona coja el mando. */

const landings = new Set(Object.values(ATTACKS).flatMap((a) => a.plunge?.onLand ?? []));

/** Juega una ruta de botones machacando cada `every` ticks y dice qué ataques conectan. */
export async function route(buttons: readonly ActionName[], dist: number, off = 0, opts: { steer?: boolean; every?: number; hold?: boolean; weapon?: WeaponId } = {}) {
  const d = await Driver.create(FLAT, 7, ownerOf(opts.weapon ?? 'badajo').id);
  d.sim.debug.freezeAi = true;
  const e = d.enemy('pabilo', Math.sin(off) * dist, Math.cos(off) * dist, off + Math.PI);
  d.run(50);
  e.hp = 9999;
  const p = d.sim.player;
  p.weapon = opts.weapon ?? 'badajo';
  const out: { id: string; hit: boolean }[] = [];
  let i = 0;
  let idle = 0;
  for (let n = 0; n < 700 && idle < 40; n++) {
    const y = yawTo(p.pos, e.pos);
    d.move = opts.steer ? { x: Math.sin(y), z: Math.cos(y) } : { x: 0, z: 0 };
    if (opts.steer && p.state !== 'ataque') d.move = { x: 0, z: 0 };
    const b = buttons[i];
    if (b === 'swap') {
      // Cambia en cuanto puede y sigue con el siguiente botón.
      d.tick('swap');
      i++;
      continue;
    }
    if (b === 'launcher' && opts.hold !== false) d.hold('launcher');
    const serial = p.attackSerial;
    d.tick(...(b && n % (opts.every ?? 7) === 0 ? [b] : []));
    if (p.attackSerial !== serial) {
      out.push({ id: p.attack!.id, hit: false });
      if (!landings.has(p.attack!.id)) i++;
    }
    if (p.pos.y > 0.5) d.release('launcher');
    // Una onda llega cuando ya va por el siguiente ataque: cuenta para el que la lanzó.
    for (const x of d.sim.events) {
      const mine = x.type === 'hit' && x.attack ? [...out].reverse().find((o) => o.id === x.attack) : undefined;
      if (mine) mine.hit = true;
      else if (x.type === 'hit' && out.length) out[out.length - 1]!.hit = true;
    }
    idle = !b && p.state !== 'ataque' ? idle + 1 : 0;
  }
  return out;
}

/** Defensa a ciegas: responde al destello con un retraso fijo, como haría una persona. */
export async function react(attack: number, button: 'parry' | 'dodge', delayMs: number, at?: number, kind: HostileId = 'pabilo', who: CharacterId = MAIN, weapon?: WeaponId) {
  const d = await Driver.create(FLAT, 7, who);
  if (weapon) d.sim.player.weapon = weapon;
  const def = ENEMIES[kind].attacks[attack]!;
  const gap = at ?? (def.shot ? 10 : def.minRange ? def.minRange + 1.9 : ENEMIES[kind].fly ? 5 : 2);
  const e = d.enemy(kind, 0, gap, Math.PI);
  // Fuerza el ataque pedido.
  (e as unknown as { chooseAttack: () => unknown }).chooseAttack = () => e.def.attacks[attack];
  const due: number[] = [];
  let ok = 0;
  let bad = 0;
  for (let n = 0; n < 420; n++) {
    const press = due[0] !== undefined && due[0] <= n;
    if (press) due.shift();
    d.tick(...(press ? [button] : []));
    for (const x of d.sim.events) {
      if (x.type === 'glint') due.push(n + Math.round(delayMs / 1000 / DT));
      if (x.type === 'parry' || x.type === 'perfect') ok++;
      if (x.type === 'playerHit') bad++;
    }
    if (ok + bad > 0) break;
  }
  return ok > 0 && bad === 0;
}

export interface GroupReport {
  strikes: number;
  offscreen: number;
  /** Fracción de golpes que llegan a menos de 200 ms de otro de distinto enemigo. */
  overlapped: number;
  perMinute: number;
  /** Golpes por minuto que nadie habría visto venir. */
  unseenPerMinute: number;
}

/** Pelea en grupo con cámara de verdad: de dónde y cómo de juntos llegan los golpes. */
export async function group(foes: number | Squad, seconds = 60, lock = false, seed = 7): Promise<GroupReport> {
  const d = await Driver.create(FLAT, seed);
  d.sim.debug.invincible = true;
  d.sim.summon(typeof foes === 'number' ? { pabilo: foes } : foes);
  const count = d.sim.hostiles;
  const p = d.sim.player;
  const cam = new FollowCamera(16 / 9, 0);
  const root = new Vector3();
  const v = new Vector3();
  const lands: { t: number; id: number; seen: boolean }[] = [];
  const seenAt = new Map<number, number>();
  let hold: Enemy | undefined;
  for (let n = 0; n < seconds * 60; n++) {
    for (const e of d.sim.enemies) e.hp = 999;
    if (!hold || !hold.alive || n % 200 === 0) hold = [...d.sim.enemies].sort((a, b) => distXZ(a.pos, p.pos) - distXZ(b.pos, p.pos))[0];
    const y = hold ? yawTo(p.pos, hold.pos) : 0;
    d.move = hold && distXZ(p.pos, hold.pos) > 2.2 ? { x: Math.sin(y), z: Math.cos(y) } : { x: 0, z: 0 };
    if (lock) p.lock = hold ?? null;
    // Ritmo de quien se concede respiros: ataca dos tercios del tiempo.
    d.tick(...(n % 10 === 0 && n % 180 < 120 ? (['light'] as const) : []));
    root.set(p.pos.x, p.pos.y, p.pos.z);
    cam.update(DT, root, p.vel, p.lock ? new Vector3(p.lock.pos.x, p.lock.pos.y, p.lock.pos.z) : null, 0, d.sim.physics, null, count);
    d.camYaw = cam.yaw;
    cam.cam.updateMatrixWorld();
    for (const e of d.sim.enemies) {
      if (e.state !== 'ataque' || !e.attack) continue;
      v.set(e.pos.x, e.pos.y + 1, e.pos.z).project(cam.cam);
      if (v.z < 1 && Math.abs(v.x) < 0.97 && Math.abs(v.y) < 0.97) seenAt.set(e.id, (seenAt.get(e.id) ?? 0) + 1);
      if (e.attack.shot) continue;
      for (const s of e.attack.strikes) {
        const at = Math.floor((s.from / 1000) * 60) + 1;
        if (Math.floor(e.fsm.t) === at) {
          lands.push({ t: n, id: e.id, seen: (seenAt.get(e.id) ?? 0) > 18 });
        }
      }
      if (e.fsm.t < 2) seenAt.set(e.id, 0);
    }
  }
  let overlapped = 0;
  lands.forEach((a, i) => {
    if (lands.some((b, j) => i !== j && b.id !== a.id && Math.abs(a.t - b.t) < 12)) overlapped++;
  });
  return {
    strikes: lands.length,
    offscreen: lands.filter((l) => !l.seen).length / Math.max(1, lands.length),
    overlapped: overlapped / Math.max(1, lands.length),
    unseenPerMinute: (lands.filter((l) => !l.seen).length / seconds) * 60,
    perMinute: (lands.length / seconds) * 60,
  };
}

/** Combo aéreo con cámara: margen de encuadre y velocidad de giro. */
export async function airCamera(lock: boolean) {
  const d = await Driver.create();
  d.sim.debug.freezeAi = true;
  const e = d.enemy('pabilo', 0, 2);
  d.run(45);
  e.hp = 9999;
  const p = d.sim.player;
  const cam = new FollowCamera(16 / 9, 0.6);
  cam.snap(new Vector3(0, 0, 0), 0.6);
  if (lock) p.lock = e;
  const root = new Vector3();
  const v = new Vector3();
  let edge = 0;
  let spin = 0;
  let overlap = 0;
  let frames = 0;
  let prev = cam.yaw;
  let maxY = 0;
  for (let n = 0; n < 200; n++) {
    if (n === 0) d.hold('launcher');
    if (n === 24) d.release('launcher');
    const seq: ActionName = n < 70 ? 'light' : n < 90 ? 'launcher' : 'light';
    d.tick(...(n === 0 ? (['launcher'] as const) : n > 14 && n % 7 === 0 ? [seq] : []));
    root.set(p.pos.x, p.pos.y, p.pos.z);
    maxY = Math.max(maxY, p.pos.y);
    const at3 = new Vector3(e.pos.x, e.pos.y, e.pos.z);
    cam.update(DT, root, p.vel, lock ? at3 : null, 0, d.sim.physics, !lock && !p.grounded && e.sinceHit < 45 ? at3 : null);
    cam.cam.updateMatrixWorld();
    spin = Math.max(spin, Math.abs(wrapAngle(cam.yaw - prev)) / DT);
    prev = cam.yaw;
    const at = (q: { x: number; y: number; z: number }, h: number) => v.set(q.x, q.y + h, q.z).project(cam.cam).clone();
    const a = at(p.pos, 0.9);
    const b = at(e.pos, 0.9);
    for (const q of [at(p.pos, 0), at(p.pos, 1.8), at(e.pos, 0), at(e.pos, 1.8)]) edge = Math.max(edge, Math.abs(q.x), Math.abs(q.y));
    frames++;
    // Uno encima del otro en pantalla: no se lee quién golpea a quién.
    if (Math.abs(a.x - b.x) * (16 / 9) < 0.09 && Math.abs(a.y - b.y) < 0.25) overlap++;
  }
  return { edge, spinDeg: (spin * 180) / Math.PI, overlap: overlap / frames, maxY };
}
