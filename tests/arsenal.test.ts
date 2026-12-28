import { describe, expect, it } from 'vitest';
import { distXZ } from '../src/core/math';
import { ticks } from '../src/core/time';
import type { ActionName } from '../src/input/actions';
import { ATTACKS, WEAPONS, attackById } from '../src/sim/combat/arsenal';
import { canCancel, nextAttackId } from '../src/sim/combat/cancel';
import { MAX_RANK, REPIQUE_MS, RANK_STEP, Repique, Resonance } from '../src/sim/combat/resonance';
import { attackLength } from '../src/sim/combat/types';
import { ENEMIES, type HostileId } from '../src/sim/enemies/defs';
import { WAVES } from '../src/sim/waves';
import { group, react, route } from './feel';
import { Driver, FLAT } from './helpers';

const L = 'light';
const H = 'heavy';
const E = 'launcher';
const S = 'swap';
const HOSTILES: readonly HostileId[] = ['pabilo', 'celador', 'goteron', 'polilla', 'sacristan'];

describe('Cuerdas', () => {
  it('todas las rutas conectan de 1 a 6 m', async () => {
    const routes: ActionName[][] = [[L, L, L, L, L], [L, H, H, H], [L, L, H], [L, L, L, H], [H, H, H], [E, L, L, L, L], [E, L, L, E, L, L, L], [E, L, H, L, L]];
    for (const r of routes) for (const dist of [1.2, 2, 3, 4.5, 6]) {
      const out = await route(r, dist, 0, { weapon: 'cuerdas' });
      expect(out.length, r.join(' ')).toBeGreaterThanOrEqual(r.length);
      expect(out.filter((x) => !x.hit).map((x) => x.id), `${r.join(' ')} a ${dist} m`).toEqual([]);
    }
  });
  it('los datos son coherentes: referencias, cancelaciones y hitstop del encargo', () => {
    for (const w of Object.values(WEAPONS)) {
      for (const id of [...Object.values(w.roots), ...w.ground, ...w.air, ...w.finish]) expect(w.attacks[id], id).toBeDefined();
      for (const a of Object.values(w.attacks)) {
        expect(a.weapon).toBe(w.id);
        for (const n of [a.next.light, a.next.heavy]) if (n) expect(w.attacks[n], `${a.id}→${n}`).toBeDefined();
        if (!a.plunge) for (const k of ['attack', 'jump', 'parry', 'move'] as const) expect(a.cancel[k], `${a.id}.${k}`).toBeLessThanOrEqual(attackLength(a));
        for (let t = 0; t < 60; t++) expect(canCancel(a, t, 'dodge', false)).toBe(true);
      }
      // Meridiana y las armas de Pano pesan más: su detención es otra.
      const [normal, last] = { meridiana: [80, 180], pala: [85, 185], manos: [60, 140] }[w.id as string] ?? [50, 110];
      expect(attackById(w.ground[0]!).hits[0]!.hitstop).toBe(normal);
      expect(attackById(w.ground[3]!).hits[0]!.hitstop).toBe(last);
    }
    expect(Object.keys(ATTACKS).length).toBe(Object.values(WEAPONS).reduce((n, w) => n + Object.keys(w.attacks).length, 0));
  });
  it('la Recogida trae a un grupo lejano y lo deja a mano', async () => {
    const d = await Driver.create();
    d.sim.debug.freezeAi = true;
    d.sim.player.weapon = 'cuerdas';
    const all = [d.enemy('pabilo', -0.9, 7), d.enemy('pabilo', 0.2, 5.5), d.enemy('pabilo', 0.9, 7.5)];
    d.run(50);
    d.tick('heavy');
    d.run(45);
    for (const e of all) expect(distXZ(e.pos, d.sim.player.pos)).toBeLessThan(3.2);
  });
  it('la Pesca sube a quien está en el suelo hasta tu altura', async () => {
    const d = await Driver.create();
    d.sim.player.weapon = 'cuerdas';
    const e = d.enemy('muneco', 1, 2);
    d.hold('jump');
    d.tick('jump');
    d.run(14);
    d.tick('heavy');
    d.until(() => e.airborne, 40);
    expect(e.pos.y).toBeGreaterThan(1);
  });
});

describe('cambio de arma en mitad de combo', () => {
  it('la otra arma continúa desde el mismo paso', () => {
    const ctx = { airborne: false, counterReady: false, fromDodge: false, airLauncherUsed: false } as const;
    const go = (from: string, b: 'light' | 'heavy', weapon: 'badajo' | 'cuerdas', airborne = false) =>
      nextAttackId(b, { ...ctx, airborne, weapon, current: attackById(from) });
    expect(go('l1', 'light', 'cuerdas')).toBe('c2');
    expect(go('c3', 'light', 'badajo')).toBe('l4');
    expect(go('c2', 'heavy', 'badajo')).toBe('llh');
    expect(go('l3', 'heavy', 'cuerdas')).toBe('ch3');
    expect(go('l4', 'light', 'cuerdas')).toBe('c1');
    expect(go('a2', 'light', 'cuerdas', true)).toBe('ca3');
    expect(go('ca3', 'light', 'badajo', true)).toBe('a4');
  });
  it('mezclar armas no pierde golpes, en tierra ni en el aire', async () => {
    for (const r of [[L, S, L, S, L, S, L], [H, S, H, S, H], [L, L, S, H, S, H], [E, L, S, L, L, S, L], [E, L, L, S, H, S, L]] as ActionName[][]) {
      for (const weapon of ['badajo', 'cuerdas'] as const) {
        const out = await route(r, 2.5, 0, { weapon });
        expect(out.filter((x) => !x.hit).map((x) => x.id), `${weapon}: ${r.join(' ')}`).toEqual([]);
        expect(new Set(out.map((x) => ATTACKS[x.id]!.weapon)).size).toBe(2);
      }
    }
  });
  it('corta la recuperación: el relevo sale antes que la cadena normal', async () => {
    const next = async (swap: boolean): Promise<number> => {
      const d = await Driver.create();
      d.tick('heavy');
      d.until(() => d.sim.player.fsm.t > ticks(230 + 85));
      if (swap) d.tick('swap');
      return d.until(() => {
        d.tick('heavy');
        return d.sim.player.attackSerial > 1;
      });
    };
    expect(await next(true)).toBeLessThan(await next(false));
  });
});

describe('gancho', () => {
  const setup = async (kind: Parameters<Driver['enemy']>[0], z = 10) => {
    const d = await Driver.create();
    d.sim.debug.freezeAi = true;
    const e = d.enemy(kind, 0, z);
    d.run(50);
    return { d, e, p: d.sim.player };
  };
  it('un toque trae a un ligero', async () => {
    const { d, e, p } = await setup('pabilo');
    d.tick('hook');
    d.run(28);
    expect(distXZ(e.pos, p.pos)).toBeLessThan(2.6);
    expect(p.pos.z).toBeLessThan(0.5);
  });
  it('mantener te lleva hasta él', async () => {
    const { d, e, p } = await setup('pabilo');
    d.hold('hook');
    d.tick('hook');
    d.until(() => p.state !== 'gancho', 80);
    expect(distXZ(e.pos, p.pos)).toBeLessThan(2.6);
    expect(p.pos.z).toBeGreaterThan(6);
  });
  it('a un pesado con guardia siempre vas tú', async () => {
    const { d, p } = await setup('celador');
    d.tick('hook');
    d.until(() => p.state !== 'gancho', 80);
    expect(p.pos.z).toBeGreaterThan(6);
  });
  it('baja a una Polilla del aire', async () => {
    const { d, e, p } = await setup('polilla', 7);
    d.run(60);
    expect(e.pos.y).toBeGreaterThan(2.5);
    d.tick('hook');
    d.run(30);
    expect(distXZ(e.pos, p.pos)).toBeLessThan(2.8);
    expect(e.pos.y).toBeLessThan(2);
  });
  it('la argolla catapulta más arriba que el doble salto', async () => {
    const d = await Driver.create({ ...FLAT, anchors: [{ x: 0, y: 8, z: 8 }] });
    d.tick('hook');
    let top = 0;
    for (let i = 0; i < 90; i++) {
      d.tick();
      top = Math.max(top, d.sim.player.pos.y);
    }
    expect(top).toBeGreaterThan(8.5);
  });
  it('sin blanco falla deprisa y la esquiva lo corta', async () => {
    const d = await Driver.create();
    d.tick('hook');
    expect(d.until(() => d.sim.player.state !== 'gancho', 40)).toBeLessThan(20);
    d.run(20);
    d.tick('hook');
    d.run(2);
    d.tick('dodge');
    expect(d.sim.player.state).toBe('esquiva');
  });
});

describe('Resonancia', () => {
  /** Repite una lista de movimientos cada `gap` ticks durante `seconds`. */
  const play = (moves: readonly string[], seconds: number, gap = 20): Resonance => {
    const r = new Resonance();
    let use = 0;
    for (let i = 0; i < seconds * 60; i++) {
      if (i % gap === 0) r.hit(moves[use % moves.length]!, use++, 'ligero');
      r.tick();
    }
    return r;
  };
  it('variar sube mucho más que repetir', () => {
    const varied = play(['l1', 'c2', 'lh', 'launcher', 'a1', 'ca2', 'a3', 'plunge', 'ch1', 'l2'], 20);
    const mash = play(['l1', 'l2', 'l3', 'l4'], 20);
    const one = play(['h1'], 20);
    expect(varied.rank).toBeGreaterThanOrEqual(4);
    expect(mash.rank).toBeLessThanOrEqual(1);
    expect(one.rank).toBe(0);
  });
  it('repetirse la baja desde arriba', () => {
    const r = new Resonance();
    r.value = 350;
    for (let i = 0; i < 10; i++) r.hit('l1', i, 'ligero');
    expect(r.value).toBeLessThan(300);
  });
  it('recibir daño cuesta más de un rango y nunca baja de cero', () => {
    const r = new Resonance();
    r.value = 3 * RANK_STEP + 10;
    r.hurt();
    expect(r.rank).toBe(1);
    r.hurt();
    r.hurt();
    expect(r.value).toBe(0);
  });
  it('dejar de pelear la vacía; el Repique la sostiene', () => {
    const r = new Resonance();
    r.value = 400;
    for (let i = 0; i < 600; i++) r.tick(true);
    expect(r.value).toBe(400);
    for (let i = 0; i < 900; i++) r.tick();
    expect(r.rank).toBe(0);
  });
  it('cinco rangos, cada uno con más daño', () => {
    const r = new Resonance();
    let last = 0;
    for (let k = 0; k <= MAX_RANK; k++) {
      r.value = k * RANK_STEP;
      expect(r.rank).toBe(k);
      expect(r.damage).toBeGreaterThan(last);
      last = r.damage;
    }
  });
  it('golpear a cinco a la vez da más que a uno, pero no cinco veces más', () => {
    const one = new Resonance();
    one.hit('l3', 1, 'ligero');
    const five = new Resonance();
    for (let i = 0; i < 5; i++) five.hit('l3', 1, 'ligero');
    expect(five.value).toBeGreaterThan(one.value);
    expect(five.value).toBeLessThan(one.value * 3);
  });
  it('en la pelea real sube con variedad y el rango multiplica el daño', async () => {
    const d = await Driver.create();
    const e = d.enemy('muneco', 0, 2);
    d.sim.style.value = 320;
    d.tick('light');
    d.until(() => d.count('hit') > 0);
    expect(400 - e.hp).toBe(Math.round(14 * (1 + 3 * 0.08)));
  });
});

describe('Repique', () => {
  it('dura 8 s con el medidor lleno y menos si se abre a medias', () => {
    const run = (charge: number): number => {
      const r = new Repique();
      r.charge = charge;
      if (!r.start()) return 0;
      let n = 1;
      while (!r.tick()) n++;
      return n;
    };
    expect(run(1)).toBe(ticks(REPIQUE_MS));
    expect(run(0.5)).toBe(ticks(REPIQUE_MS) / 2);
    expect(run(0.2)).toBe(0);
  });
  it('cada golpe suena dos veces, y el segundo también duele', async () => {
    const d = await Driver.create();
    const e = d.enemy('muneco', 0, 3);
    d.sim.repique.charge = 1;
    d.tick('burst');
    expect(d.sim.repique.active).toBe(true);
    d.run(90);
    d.sim.player.respawnAt(e.pos.x, 0.05, e.pos.z - 2, 0);
    e.hp = 400;
    const before = d.count('echo');
    d.tick('light');
    d.run(24);
    expect(d.count('echo') - before).toBe(1);
    expect(400 - e.hp).toBeGreaterThan(14 * 1.2 * 1.3);
  });
  it('despeja alrededor, sirve de escape y se puede cerrar para guardar carga', async () => {
    const d = await Driver.create();
    const e = d.enemy('pabilo', 0, 2);
    d.run(50);
    e.hp = 999;
    d.sim.repique.charge = 0.9;
    d.tick('burst');
    d.run(20);
    expect(distXZ(e.pos, d.sim.player.pos)).toBeGreaterThan(3);
    d.tick('burst');
    expect(d.sim.repique.active).toBe(false);
    expect(d.sim.repique.charge).toBeGreaterThan(0.7);
  });
});

describe('Mudos nuevos', () => {
  it('todos los ataques se pueden parar (o al menos esquivar) respondiendo al destello', async () => {
    for (const kind of HOSTILES) for (const [i, a] of ENEMIES[kind].attacks.entries()) for (const ms of [260, 290, 320, 350]) {
      if (a.parryable) expect(await react(i, 'parry', ms, undefined, kind), `parar ${a.name} a ${ms} ms`).toBe(true);
      expect(await react(i, 'dodge', ms, undefined, kind), `esquivar ${a.name} a ${ms} ms`).toBe(true);
    }
  }, 60000);
  it('lo imparable atraviesa la parada, y se puede saltar', async () => {
    const i = ENEMIES.sacristan.attacks.findIndex((a) => !a.parryable);
    expect(await react(i, 'parry', 300, undefined, 'sacristan')).toBe(false);
    const d = await Driver.create();
    const e = d.enemy('sacristan', 0, 2.2);
    (e as unknown as { chooseAttack: () => unknown }).chooseAttack = () => e.def.attacks[i];
    d.until(() => d.log.some((x) => x.type === 'glint'), 400);
    d.hold('jump');
    d.run(8);
    d.tick('jump');
    d.until(() => d.count('enemyShock') > 0);
    d.run(6);
    expect(d.count('playerHit')).toBe(0);
  });
  it('el escudo del Celador cubre el frente, no la espalda, y no vuelve tras romperse', async () => {
    const d = await Driver.create();
    d.sim.debug.freezeAi = true;
    const e = d.enemy('celador', 0, 2);
    d.run(50);
    d.tick('launcher');
    d.run(40);
    expect(e.airborne).toBe(false);
    const front = d.log.find((x) => x.type === 'hit');
    expect(front?.type === 'hit' && front.reaction).toBe('guardia');
    // Por detrás: daño entero, sin tocar la guardia ni despegarlo.
    const guard = e.guard;
    const hp = e.hp;
    e.takeHit(attackById('launcher').hits[0]!, e.yaw, {});
    expect(hp - e.hp).toBe(20);
    expect(e.guard).toBe(guard);
    expect(e.airborne).toBe(false);
    e.takeHit(attackById('h3').hits[0]!, e.yaw + Math.PI, {});
    expect(e.state).toBe('aturdido');
    d.run(ticks(6000));
    expect(e.guard).toBe(0);
    e.takeHit(attackById('launcher').hits[0]!, e.yaw + Math.PI, {});
    expect(e.airborne).toBe(true);
  });
  it('el Sacristán no se inmuta con guardia, y la recupera', async () => {
    const d = await Driver.create();
    const e = d.enemy('sacristan', 0, 2);
    d.until(() => e.state === 'ataque', 600);
    e.takeHit(attackById('h1').hits[0]!, 0, {});
    expect(e.state).toBe('ataque');
    e.parried(0);
    expect(e.state).toBe('aturdido');
    expect(e.guard).toBeGreaterThan(0);
    e.takeHit(attackById('contra').hits[0]!, 0, {});
    expect(e.guard).toBe(0);
    d.sim.player.respawnAt(0, 0.05, -20, 0);
    d.run(ticks(9000));
    expect(e.guard).toBe(e.def.guard);
  });
  it('la gota del Goterón vuelve a él si se para o se golpea', async () => {
    for (const act of ['parry', 'light'] as const) {
      const d = await Driver.create();
      const e = d.enemy('goteron', 0, 10);
      d.until(() => d.sim.projectiles.items.length > 0, 600);
      const lead = act === 'parry' ? 1.8 : 4.2;
      d.until(() => distXZ(d.sim.projectiles.items[0]!.pos, d.sim.player.pos) < lead, 120);
      d.tick(act);
      d.until(() => e.hp < e.def.hp || !e.alive, 120);
      expect(d.count('playerHit')).toBe(0);
      expect(d.count('reflect')).toBe(1);
    }
  });
  it('una columna corta el disparo', async () => {
    const d = await Driver.create({ ...FLAT, solids: [...FLAT.solids, { kind: 'box', c: [0, 2, 5], h: [0.8, 2, 0.8], surface: 'muro' }] });
    const e = d.enemy('goteron', 0, 10);
    d.until(() => d.sim.projectiles.items.length > 0, 900);
    // Ha tenido que buscar línea de tiro.
    expect(Math.abs(e.pos.x)).toBeGreaterThan(0.5);
  });
  it('la Polilla vuela fuera del alcance del martillo y cae al golpearla', async () => {
    const d = await Driver.create();
    d.sim.debug.freezeAi = true;
    const e = d.enemy('polilla', 0, 1.5);
    d.run(120);
    d.tick('light');
    d.run(30);
    expect(d.count('hit')).toBe(0);
    e.takeHit(attackById('a1').hits[0]!, 0, {});
    d.until(() => e.grounded, 120);
    d.until(() => e.pos.y > 2.6, 400);
  });
  it('la Polilla que remonta por debajo del suelo sube antes de volver', async () => {
    const d = await Driver.create({ ...FLAT, voidY: -60, solids: [{ kind: 'box', c: [0, -1, 0], h: [10, 1, 10], surface: 'losa' }] });
    d.sim.debug.invincible = true;
    // Una junto al borde, como tras caer de un golpe; otra, ya metida debajo.
    for (const [x, y] of [[13, -12], [4, -6]] as const) {
      const e = d.enemy('polilla', x, 0);
      e.pos.y = e.prevPos.y = y;
      d.until(() => e.pos.y > 2 && distXZ(e.pos, d.sim.player.pos) < 9, 900);
      expect(e.alive).toBe(true);
    }
  });
});

describe('oleadas y grupo mixto', () => {
  it('las seis oleadas se encadenan y la última llega a veinte', async () => {
    const d = await Driver.create();
    d.sim.waves.start();
    let peak = 0;
    for (let i = 0; i < WAVES.length; i++) {
      expect(d.sim.waves.index).toBe(i);
      peak = Math.max(peak, d.sim.hostiles);
      d.run(20);
      for (const e of d.sim.enemies) if (e.def.brain === 'acoso') e.die(0);
      d.run(100);
    }
    expect(peak).toBe(20);
    expect(d.count('wavesClear')).toBe(1);
    expect(d.sim.waves.active).toBe(false);
  });
  it('morir no reinicia la oleada', async () => {
    const d = await Driver.create();
    d.sim.waves.start();
    d.run(20);
    d.sim.player.hp = 1;
    d.until(() => !d.sim.player.alive, 1500);
    const left = d.sim.hostiles;
    d.until(() => d.sim.player.alive);
    expect(d.sim.waves.index).toBe(0);
    expect(d.sim.hostiles).toBe(left);
  });
  it('con los cinco tipos a la vez se sigue leyendo: apenas hay solapes o golpes a ciegas', async () => {
    const all = await Promise.all([31, 62, 93].map((s) => group(WAVES[5]!, 60, false, s)));
    const mean = (f: (r: (typeof all)[number]) => number): number => all.reduce((x, r) => x + f(r), 0) / all.length;
    // El élite no se interrumpe y el hitstop retrasa sus golpes: alguno puede coincidir.
    expect(mean((r) => r.overlapped)).toBeLessThan(0.08);
    expect(mean((r) => r.unseenPerMinute)).toBeLessThan(7);
    expect(mean((r) => r.perMinute)).toBeGreaterThan(20);
  }, 60000);
});
