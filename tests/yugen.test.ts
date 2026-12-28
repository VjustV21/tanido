import { describe, expect, it } from 'vitest';
import { distXZ } from '../src/core/math';
import { ticks } from '../src/core/time';
import type { ActionName } from '../src/input/actions';
import { CHARACTERS, CHARACTER_IDS, otherWeapon, ownerOf, type CharacterId } from '../src/sim/characters';
import { WEAPONS } from '../src/sim/combat/arsenal';
import type { WeaponId } from '../src/sim/combat/types';
import type { Enemy } from '../src/sim/enemies/enemy';
import { DETONATION } from '../src/sim/sim';
import { campaign } from './bots';
import { react, route } from './feel';
import { Driver, FLAT } from './helpers';

const L = 'light';
const H = 'heavy';
const E = 'launcher';
const S = 'swap';
const yugen = async (weapon: WeaponId, level = FLAT): Promise<Driver> => {
  const d = await Driver.create(level, 7, 'yugen');
  d.sim.debug.freezeAi = true;
  d.sim.player.weapon = weapon;
  return d;
};
const strikes = (d: Driver, id: string): void => d.sim.player.startAttack(id);
const settle = (d: Driver): void => void d.until(() => d.sim.player.state === 'suelo', 300);

describe('personajes', () => {
  it('cada uno lleva dos armas distintas y ninguna se comparte', () => {
    const all = CHARACTER_IDS.flatMap((id) => CHARACTERS[id].weapons);
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBe((Object.keys(WEAPONS) as WeaponId[]).filter((w) => CHARACTER_IDS.includes(ownerOf(w).id)).length);
    for (const w of all) {
      expect(otherWeapon(otherWeapon(w))).toBe(w);
      expect(ownerOf(w).weapons).toContain(otherWeapon(w));
    }
  });
  it('la simulación arranca con el arma del elegido y el cambio no sale de sus dos', async () => {
    const d = await Driver.create(FLAT, 7, 'yugen');
    expect(d.sim.player.weapon).toBe('meridiana');
    d.tick('swap');
    expect(d.sim.player.weapon).toBe('vigilia');
    d.tick('swap');
    expect(d.sim.player.weapon).toBe('meridiana');
  });
});

describe('Meridiana', () => {
  it('todas las rutas conectan de 1 a 6 m', async () => {
    const routes: ActionName[][] = [[L, L, L, L, L], [L, H, H, H], [L, L, H], [L, L, L, H], [H, H, H], [E, L, L, L], [E, L, L, E, L, L], [E, L, H, L, L]];
    for (const r of routes) for (const dist of [1.2, 2.5, 4, 6]) {
      const out = await route(r, dist, 0, { weapon: 'meridiana' });
      expect(out.filter((x) => !x.hit).map((x) => x.id), `${r.join(' ')} a ${dist} m`).toEqual([]);
    }
  }, 20000);

  const charged = async (hold: number): Promise<{ damage: number; levels: number[] }> => {
    const d = await yugen('meridiana');
    const e = d.enemy('muneco', 0, 2.2);
    d.hold('heavy');
    d.tick('heavy');
    d.run(hold);
    d.release('heavy');
    d.until(() => d.count('hit') > 0, 200);
    return { damage: 400 - e.hp, levels: d.log.flatMap((x) => (x.type === 'charge' ? [x.level!] : [])) };
  };
  it('tres niveles de carga: cada uno se anuncia y pega más; a medias no cuenta', async () => {
    const third = ticks(1150) / 3;
    const [tap, one, almost, two, three] = [await charged(1), await charged(8 + third), await charged(third * 2), await charged(8 + third * 2), await charged(9 + third * 3)];
    expect([tap, one, two, three].map((x) => x.levels)).toEqual([[], [1], [1, 2], [1, 2, 3]]);
    expect(almost.damage).toBe(one.damage);
    expect(one.damage).toBeGreaterThan(tap.damage * 1.5);
    expect(two.damage).toBeGreaterThan(one.damage * 1.3);
    expect(three.damage).toBe(44 * 3);
  });
  it('llena la espera hasta que se suelta, pero no para siempre', async () => {
    const d = await yugen('meridiana');
    d.hold('heavy');
    d.tick('heavy');
    d.run(ticks(155 + 1150 + 500));
    expect(d.sim.player.charge).toBe(1);
    d.run(ticks(700));
    expect(d.sim.player.fsm.t > ticks(155) || d.sim.player.state !== 'ataque').toBe(true);
  });
  it('al cargar aguanta golpes ligeros y cede ante los pesados', async () => {
    for (const [damage, holds] of [[9, true], [12, true], [16, false]] as const) {
      const d = await yugen('meridiana');
      const e = d.enemy('pabilo', 0, 6);
      d.hold('heavy');
      d.tick('heavy');
      d.run(30);
      d.sim.player.receive(e, damage, 6, true);
      expect(d.sim.player.hp).toBe(100 - damage);
      expect(d.sim.player.state, `${damage} de daño`).toBe(holds ? 'ataque' : 'herida');
    }
  });
});

describe('Vigilia', () => {
  it('todas las rutas conectan de cerca y a media distancia', async () => {
    const routes: ActionName[][] = [[L, L, L, L, L], [L, H, H], [L, L, H], [E, L, L, L], [E, L, L, E, L, L], [E, L, H, L]];
    for (const r of routes) for (const dist of [1.2, 2.5, 4]) {
      const out = await route(r, dist, 0, { weapon: 'vigilia' });
      expect(out.filter((x) => !x.hit).map((x) => x.id), `${r.join(' ')} a ${dist} m`).toEqual([]);
    }
  }, 20000);
  it('las notas corrigen el rumbo con suavidad y mueren en las paredes', async () => {
    const d = await yugen('vigilia');
    const e = d.enemy('pabilo', 0, 9);
    d.run(50);
    d.tick('light');
    d.until(() => d.sim.notes.items.length > 0);
    // Se aparta en pleno vuelo: la onda gira con él.
    e.pos.x += 1.6;
    d.until(() => d.sim.notes.items.length === 0, 90);
    expect(d.count('hit')).toBe(1);

    const wall = await yugen('vigilia', { ...FLAT, solids: [...FLAT.solids, { kind: 'box', c: [0, 2, 4], h: [3, 2, 0.4], surface: 'muro' }] });
    wall.enemy('pabilo', 0, 7);
    wall.run(50);
    wall.tick('light');
    wall.until(() => wall.count('waveEnd') > 0, 90);
    expect(wall.count('hit')).toBe(0);
  });
  it('de cerca, el ligero es un soplo que aparta y aturde', async () => {
    const d = await yugen('vigilia');
    const e = d.enemy('pabilo', 0, 1.5);
    d.run(50);
    d.tick('light');
    expect(d.sim.player.attack!.id).toBe('vsoplo');
    d.until(() => d.count('hit') > 0);
    d.run(20);
    expect(e.state).toBe('aturdido');
    expect(distXZ(e.pos, d.sim.player.pos)).toBeGreaterThan(2.8);
  });
  it('un toque de pesado es la onda; mantenerlo, la nota larga', async () => {
    const tap = await yugen('vigilia');
    tap.tick('heavy');
    tap.run(20);
    expect(tap.sim.player.attack!.id).toBe('vh1');

    const d = await yugen('vigilia');
    const e = d.enemy('muneco', 0, 7);
    d.hold('heavy');
    d.tick('heavy');
    d.run(60);
    const p = d.sim.player;
    expect(p.attack!.id).toBe('vlarga');
    const before = { hp: e.hp, x: p.pos.x };
    d.move = { x: 1, z: 0 };
    d.sim.player.lock = e;
    d.run(30);
    expect(e.hp).toBeLessThan(before.hp);
    expect(p.pos.x - before.x, 'anda mientras toca').toBeGreaterThan(0.6);
    expect(p.speed).toBeLessThan(2.4);
    d.release('heavy');
    d.move = { x: 0, z: 0 };
    d.run(12);
    expect(d.count('release')).toBe(1);
    settle(d);
  });
  it('la nota larga se acaba sola y barre: el rumbo gira hacia el stick', async () => {
    const d = await yugen('vigilia');
    d.hold('heavy');
    d.tick('heavy');
    d.run(30);
    d.move = { x: 1, z: 0 };
    d.run(30);
    expect(d.sim.player.yaw).toBeGreaterThan(0.6);
    expect(d.sim.player.yaw).toBeLessThan(1.2);
    expect(d.until(() => d.count('release') > 0, 200)).toBeLessThan(ticks(2700));
  });
  it('repetir la misma nota baja la Resonancia', async () => {
    const d = await yugen('vigilia');
    const e = d.enemy('muneco', 0, 6);
    d.sim.style.value = 250;
    for (let i = 0; i < 9; i++) {
      e.hp = 400;
      strikes(d, 'v1');
      settle(d);
    }
    expect(d.sim.style.value).toBeLessThan(200);
  });
});

describe('Sellos', () => {
  const marked = async (n: number, kind: 'muneco' | 'pabilo' = 'muneco'): Promise<{ d: Driver; e: Enemy }> => {
    const d = await yugen('vigilia');
    const e = d.enemy(kind, 0, 4);
    d.run(50);
    for (let i = 0; i < n; i++) {
      strikes(d, `v${(i % 3) + 1}`);
      settle(d);
      d.run(10);
    }
    return { d, e };
  };
  it('cada nota que acierta deja uno, hasta tres', async () => {
    for (const n of [1, 2, 3, 5]) {
      const { d, e } = await marked(n);
      expect(e.seals).toBe(Math.min(3, n));
      expect(d.count('seal')).toBe(Math.min(3, n));
    }
  });
  it('se borran solos si nadie los renueva', async () => {
    const { d, e } = await marked(2);
    d.run(ticks(8200));
    expect(e.seals).toBe(0);
  });
  it('Meridiana los detona: más daño y más alcance con cada uno', async () => {
    const dealt: number[] = [];
    for (const n of [0, 1, 2, 3]) {
      const { d, e } = await marked(n);
      d.sim.style.value = 0;
      const near = d.enemy('muneco', 1.9, 4);
      d.sim.player.respawnAt(0, 0.05, 1.6, 0);
      d.sim.player.weapon = 'meridiana';
      e.hp = near.hp = 400;
      // Estrecho: solo toca a quien lleva los sellos.
      strikes(d, 'mlh');
      d.until(() => d.sim.player.state === 'suelo', 200);
      dealt.push(400 - e.hp);
      expect(e.seals).toBe(0);
      const boom = d.log.find((x) => x.type === 'detonate');
      expect(boom?.type === 'detonate' ? boom.count : 0).toBe(n);
      if (n < 2) expect(near.hp, `vecino con ${n}`).toBe(400);
      else expect(near.hp, `vecino con ${n}`).toBeLessThan(400);
    }
    expect(dealt[1]).toBeGreaterThan(dealt[0]!);
    expect(dealt[2]).toBeGreaterThan(dealt[1]!);
    expect(dealt[3]).toBeGreaterThan(dealt[2]!);
    expect(DETONATION.map((x) => x.radius)).toEqual([0, 2.6, 4]);
  });
  it('las armas de la Tañedora ni sellan ni detonan', async () => {
    const d = await Driver.create();
    const e = d.enemy('muneco', 0, 2);
    e.addSeal(1);
    d.tick('light');
    d.until(() => d.count('hit') > 0);
    expect(e.seals).toBe(1);
    expect(d.count('seal') + d.count('detonate')).toBe(0);
  });
});

describe('cancelaciones y relevo', () => {
  it('esquiva y parada cortan cualquier ataque suyo, en cualquier tick', async () => {
    for (const w of ['meridiana', 'vigilia'] as const) {
      for (const a of Object.values(WEAPONS[w].attacks)) {
        for (const act of ['dodge', 'parry'] as const) for (const at of [1, 5, 11, 18]) {
          const d = await yugen(w);
          if (a.aerial) {
            d.tick('jump');
            d.run(8);
          }
          strikes(d, a.id);
          for (let i = 0; i < at && d.sim.player.attack?.id === a.id; i++) d.tick();
          if (d.sim.player.attack?.id !== a.id) continue;
          d.tick(act);
          expect(d.sim.player.state, `${a.id} con ${act} en t${at}`).toBe(act === 'dodge' ? 'esquiva' : 'parada');
          expect(d.log.at(-1)!.type === 'attackEnd' || d.count('attackEnd') > 0).toBe(true);
        }
      }
    }
  }, 60000);
  it('la carga y la nota larga también se cortan sin soltar el botón', async () => {
    for (const w of ['meridiana', 'vigilia'] as const) for (const act of ['dodge', 'parry'] as const) {
      const d = await yugen(w);
      d.hold('heavy');
      d.tick('heavy');
      d.run(50);
      expect(d.sim.player.state).toBe('ataque');
      d.tick(act);
      expect(d.sim.player.state).toBe(act === 'dodge' ? 'esquiva' : 'parada');
    }
  });
  it('cambiar de arma en mitad del combo enlaza con un ataque propio, en tierra y en el aire', async () => {
    const seen = async (r: ActionName[], weapon: WeaponId): Promise<string[]> => {
      const out = await route(r, 2.6, 0, { weapon });
      expect(out.filter((x) => !x.hit).map((x) => x.id), `${weapon}: ${r.join(' ')}`).toEqual([]);
      return out.map((x) => x.id);
    };
    expect(await seen([L, L, S, L, L], 'meridiana')).toEqual(['m1', 'm2', 'vrel', 'v3']);
    expect(await seen([L, L, S, L, L], 'vigilia')).toEqual(['v1', 'v2', 'mrel', 'm3']);
    expect(await seen([E, L, S, L, S, L], 'meridiana')).toEqual(['mlaunch', 'ma1', 'varel', 'marel']);
  });
  it('fuera de un combo, el primer golpe es el normal', async () => {
    const d = await yugen('meridiana');
    d.tick('swap');
    d.tick('light');
    expect(d.sim.player.attack!.id).toBe('v1');
  });
  it('responde al destello con las mismas ventanas', async () => {
    for (const ms of [260, 300, 350]) {
      expect(await react(0, 'parry', ms, undefined, 'pabilo', 'yugen')).toBe(true);
      expect(await react(0, 'dodge', ms, undefined, 'pabilo', 'yugen')).toBe(true);
    }
  });
});

describe('Repique y movilidad', () => {
  it('el espadón espectral repite cada golpe con más retardo', async () => {
    const d = await yugen('meridiana');
    const e = d.enemy('muneco', 0, 3);
    d.sim.repique.charge = 1;
    d.tick('burst');
    d.run(90);
    d.sim.player.respawnAt(e.pos.x, 0.05, e.pos.z - 2, 0);
    e.hp = 400;
    const from = d.log.length;
    d.tick('light');
    d.run(50);
    const mine = d.log.slice(from);
    const hit = mine.find((x) => x.type === 'hit')!;
    const echo = mine.find((x) => x.type === 'echo')!;
    expect(echo.tick - hit.tick).toBeGreaterThanOrEqual(14);
  });
  it('salta, corre por la pared y vuela con el lazo tan lejos como la Tañedora', async () => {
    const tour = async (who: 'tanedora' | 'yugen'): Promise<number[]> => {
      const d = await Driver.create({ ...FLAT, anchors: [{ x: 4, y: 8, z: 8 }] }, 7, who);
      const p = d.sim.player;
      const out: number[] = [];
      d.hold('jump');
      d.tick('jump');
      d.run(20);
      d.tick('jump');
      let top = 0;
      for (let i = 0; i < 60; i++) {
        d.tick();
        top = Math.max(top, p.pos.y);
      }
      out.push(top);
      p.respawnAt(-8.9, 0.05, -10, 0);
      d.move = { x: -0.3, z: 0.95 };
      d.run(20);
      d.tick('jump');
      const z = p.pos.z;
      let wall = 0;
      for (let i = 0; i < 90; i++) {
        d.tick();
        if (p.state === 'pared') wall = p.pos.z - z;
      }
      out.push(wall);
      d.move = { x: 0, z: 0 };
      p.respawnAt(4, 0.05, 0, 0);
      d.tick('hook');
      top = 0;
      for (let i = 0; i < 90; i++) {
        d.tick();
        top = Math.max(top, p.pos.y);
      }
      out.push(top);
      return out;
    };
    const [a, b] = [await tour('tanedora'), await tour('yugen')];
    // El peso no le quita ni altura ni alcance.
    b.forEach((x, i) => expect(x / a[i]!).toBeGreaterThan(0.98));
    expect(a[1]).toBeGreaterThan(3);
    expect(a[2]).toBeGreaterThan(8.5);
  });
});

describe('equilibrio entre personajes', () => {
  it('superan las mismas oleadas en tiempos parecidos', async () => {
    const mean = async (who: CharacterId): Promise<{ time: number; hits: number }> => {
      const all = await Promise.all([101, 202, 303].map((s) => campaign('dos armas', 'normal', s, 400, who)));
      expect(all.every((r) => r.done && r.deaths === 0)).toBe(true);
      return { time: all.reduce((a, r) => a + r.time, 0) / 3, hits: all.reduce((a, r) => a + r.hits, 0) / 3 };
    };
    const [t, y] = [await mean('tanedora'), await mean('yugen')];
    if (process.env['VER']) console.log(t, y);
    expect(y.time / t.time).toBeGreaterThan(0.8);
    expect(y.time / t.time).toBeLessThan(1.25);
  }, 90000);
});
