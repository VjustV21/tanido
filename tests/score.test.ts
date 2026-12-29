import { beforeEach, describe, expect, it } from 'vitest';
import { CATALOG, KINDS, LEVELS_AT, MASTERY, SHOP, boonsOf, levelAt, itemOf, wornOf } from '../src/extras/catalog';
import { CHARACTER_IDS } from '../src/sim/characters';
import { ECOS, buy, ecosFor, forget, owns, wear, xpFor } from '../src/extras/ledger';
import { BOONS, BOON_IDS, boonOf } from '../src/sim/endless/boons';
import { bank, dismiss, emptyLedger, general, loadLedger, repairLedger, worthTelling, writeLedger, type Session } from '../src/extras/ledger';
import { SCORE, Tally, addSheets, gradeOf, newSheet, repairSheet, totalOf } from '../src/sim/score';
import type { SimEvent } from '../src/sim/events';
import { v3 } from '../src/core/math';

const hit = (attack: string, o: Partial<Extract<SimEvent, { type: 'hit' }>> = {}): SimEvent =>
  ({ type: 'hit', targetId: 1, pos: v3(), yaw: 0, power: 'ligero', reaction: 'daño' as never, damage: 5, hitstop: 0, lethal: false, bell: false, attack, ...o });
const swing = (attack: string): SimEvent => ({ type: 'swing', attack, weapon: 'badajo', power: 'ligero' });
const death = (kind: 'pabilo' | 'muneco'): SimEvent => ({ type: 'death', enemyId: 1, kind, pos: v3(), yaw: 0, last: false });
const make = (rank = 0) => {
  const at = { rank };
  return { at, t: new Tally(newSheet(), () => at.rank) };
};
const land = (t: Tally, id: string): number => {
  const before = t.sheet.points.estilo;
  t.hear(swing(id));
  t.hear(hit(id));
  return t.sheet.points.estilo - before;
};

describe('puntuación', () => {
  it('repetir el mismo ataque vale cada vez menos; variar, no', () => {
    const { t } = make();
    const same = [1, 2, 3, 4].map(() => land(t, 'l1'));
    for (let i = 1; i < same.length; i++) expect(same[i]!).toBeLessThan(same[i - 1]!);
    const u = make().t;
    expect(['l1', 'h1', 'a1', 'llh'].map((id) => land(u, id))).toEqual([16, 16, 16, 16]);
  });
  it('la Resonancia multiplica de uno a cinco', () => {
    expect(SCORE.resonance[0]).toBe(1);
    expect(SCORE.resonance.at(-1)).toBe(5);
    const [low, high] = [make(0).t, make(5).t];
    for (const t of [low, high]) (t.hear(death('pabilo')), t.hear({ type: 'parry', pos: v3() }), t.hear({ type: 'perfect', pos: v3() }));
    expect(high.total).toBe(low.total * 5);
  });
  it('dar a varios suma, pero no sin límite, y los muñecos no valen nada', () => {
    const { t } = make();
    t.hear(swing('l1'));
    for (let i = 0; i < 30; i++) t.hear(hit('l1', { targetId: i }));
    expect(t.total).toBeLessThan(SCORE.hit.ligero * 2);
    const before = t.total;
    t.hear(death('muneco'));
    expect(t.total).toBe(before);
  });
  it('el combo se corta al recibir un golpe o al dejar de pegar', () => {
    const { t } = make();
    for (let i = 0; i < 6; i++) land(t, `x${i}`);
    t.hear({ type: 'playerHit', pos: v3(), yaw: 0, damage: 12, staggered: true });
    land(t, 'y');
    expect(t.sheet.stats).toMatchObject({ combo: 6, hurt: 12 });
    for (let i = 0; i < 200; i++) t.tick();
    for (let i = 0; i < 3; i++) land(t, `z${i}`);
    expect(t.sheet.stats.combo).toBe(6);
  });
  it('las oleadas limpias y los secretos valen lo mismo con cualquier Resonancia', () => {
    const totals = [0, 5].map((rank) => {
      const { t } = make(rank);
      t.hear({ type: 'endlessClear', wave: 3, clean: true, boss: false });
      t.hear({ type: 'endlessClear', wave: 4, clean: false, boss: false });
      t.hear({ type: 'echoHeard', id: 'x', text: '', pos: v3() });
      return t.total;
    });
    expect(totals[0]).toBe(totals[1]);
  });
  it('dos sesiones suman puntos y guardan el mejor combo; una hoja rota vale cero', () => {
    const [a, b] = [make().t, make(2).t];
    land(a, 'l1');
    land(b, 'l1');
    land(b, 'l2');
    a.tick();
    b.tick();
    const sum = addSheets(a.sheet, b.sheet);
    expect(sum.stats).toMatchObject({ time: 2, combo: 2, rank: 2 });
    expect(sum.points.estilo).toBe(a.sheet.points.estilo + b.sheet.points.estilo);
    expect(totalOf(repairSheet({ points: { estilo: 'mil', enemigos: -4 }, stats: null }))).toBe(0);
  });
  it('morir baja la nota de un mundo, y nunca se sale de la escala', () => {
    const s = newSheet();
    s.stats.time = 3600;
    s.points.enemigos = 1500;
    const clean = gradeOf(s, 'mundo');
    s.stats.deaths = 1;
    expect(gradeOf(s, 'mundo')).toBe(clean - 1);
    s.points.enemigos = 0;
    s.stats.deaths = 30;
    expect(gradeOf(s, 'mundo')).toBe(0);
  });
});

const session = (id: string, score: number, o: Partial<Session> = {}): Session => {
  const sheet = newSheet();
  sheet.points.enemigos = score;
  sheet.stats.time = 7200;
  return { id, mode: 'oleadas', who: 'tanedora', where: 'brocal', difficulty: 'normal', mods: [], sheet, wave: 7, won: false, ...o };
};

describe('marcas', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    globalThis.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } as unknown as Storage;
  });
  it('cada personaje guarda sus cinco mejores, y la general las mezcla', () => {
    const l = emptyLedger();
    [300, 900, 100, 700, 500, 800].forEach((n, i) => bank(l, session(`a${i}`, n)));
    bank(l, session('b', 850, { who: 'mario' }));
    expect(l.best.tanedora!.map((e) => e.score)).toEqual([900, 800, 700, 500, 300]);
    expect(general(l).slice(0, 3).map((e) => [e.who, e.score])).toEqual([['tanedora', 900], ['mario', 850], ['tanedora', 800]]);
  });
  it('solo es récord si supera lo mejor', () => {
    const l = emptyLedger();
    expect([500, 400, 600].map((n, i) => bank(l, session(`${i}`, n))!.record)).toEqual([true, false, true]);
  });
  it('una sesión se cobra una vez, aunque se recargue a mitad del resumen', () => {
    const l = emptyLedger();
    const first = bank(l, session('x', 400))!;
    writeLedger(l);
    const back = loadLedger();
    expect(bank(back, session('x', 400))).toEqual(first);
    expect(back.best.tanedora).toHaveLength(1);
    dismiss(back);
    expect(bank(back, session('x', 400))).toBeNull();
    expect(back.best.tanedora).toHaveLength(1);
  });
  it('el contrarreloj guarda el mejor tiempo, y solo si se termina', () => {
    const l = emptyLedger();
    bank(l, session('1', 10, { mode: 'jefes', won: false }));
    expect(l.trial.tanedora).toBeUndefined();
    expect(bank(l, session('2', 10, { mode: 'jefes', won: true }))!.record).toBe(true);
    const slow = session('3', 10, { mode: 'jefes', won: true });
    slow.sheet.stats.time = 9000;
    expect(bank(l, slow)!.record).toBe(false);
    expect(l.trial.tanedora).toBe(7200);
  });
  it('va en su propia clave y sobrevive a un guardado roto', () => {
    localStorage.setItem('tanido.partidas.v2', 'intacta');
    const l = emptyLedger();
    bank(l, session('x', 400));
    writeLedger(l);
    expect(localStorage.getItem('tanido.partidas.v2')).toBe('intacta');
    expect(repairLedger({ best: { tanedora: [null, { score: 'x' }, { score: 5 }], nadie: 3 }, paid: 'no', open: { session: { id: 3 } } })).toMatchObject({ best: { tanedora: [{ score: 5 }] }, paid: [], open: null });
  });
  it('menos de medio minuto y sin puntos no merece resumen', () => {
    const s = session('x', 0);
    s.sheet.stats.time = 60 * 29;
    expect(worthTelling(s)).toBe(false);
    s.sheet.stats.time = 60 * 31;
    expect(worthTelling(s)).toBe(true);
    s.sheet.stats.time = 60;
    s.sheet.points.estilo = 5;
    expect(worthTelling(s)).toBe(true);
  });
});

describe('Ecos y tienda', () => {
  it('se ganan según los puntos, también al perder, y una vez por sesión', () => {
    const l = emptyLedger();
    const r = bank(l, session('x', 60000, { won: false }))!;
    expect(r.ecos).toBe(60000 / ECOS.every);
    expect(l.ecos).toBe(r.ecos);
    bank(l, session('x', 60000));
    expect(l.ecos).toBe(r.ecos);
    expect(ecosFor(3)).toBe(ECOS.least);
    expect(ecosFor(0)).toBe(0);
  });
  it('hay algo de cada clase, con nombre y precio propios, y las seis mejoras de tienda', () => {
    for (const k of KINDS) expect(SHOP.filter((i) => i.kind === k.id).length, k.id).toBeGreaterThanOrEqual(5);
    expect(new Set(CATALOG.map((i) => i.id)).size).toBe(CATALOG.length);
    expect(new Set(CATALOG.map((i) => i.kind + i.name)).size).toBe(CATALOG.length);
    for (const i of SHOP) expect(i.price, i.id).toBeGreaterThan(0);
    expect(SHOP.map((i) => i.boon).filter(Boolean).sort()).toEqual(BOON_IDS.filter((id) => boonOf(id).shop).sort());
    expect(Object.keys(BOONS).length).toBe(36);
  });
  it('comprar cuesta lo que dice, no fía y no cobra dos veces', () => {
    const l = emptyLedger();
    const item = SHOP[0]!;
    l.ecos = item.price! - 1;
    expect(buy(l, item)).toBe(false);
    expect([l.ecos, l.owned]).toEqual([item.price! - 1, []]);
    l.ecos = item.price! * 2;
    expect(buy(l, item)).toBe(true);
    expect(buy(l, item)).toBe(false);
    expect(l.ecos).toBe(item.price);
    expect(owns(l, item)).toBe(true);
  });
  it('se pone y se quita, por personaje, y solo lo comprado', () => {
    const l = emptyLedger();
    const [a, b] = SHOP.filter((i) => i.kind === 'ropa');
    wear(l, 'pano', a!);
    expect(l.worn.pano).toBeUndefined();
    l.owned = [a!.id, b!.id];
    wear(l, 'pano', a!);
    wear(l, 'pano', b!);
    expect(l.worn).toEqual({ pano: { ropa: b!.id } });
    wear(l, 'pano', b!);
    expect(l.worn.pano).toEqual({});
  });
  it('sin nada puesto, nada cubre los colores de siempre', () => {
    for (const t of wornOf().tints) expect(t.w).toBe(0);
    expect(wornOf()).toMatchObject({ trail: null, gesture: null, phrase: null });
    const w = wornOf({ ropa: 'ropa-vino', estela: 'estela-brea' });
    expect(w.tints[0].w).toBeGreaterThan(0.5);
    expect(w.trail).toHaveLength(6);
  });
  it('lo guardado se arregla: ni ropa sin comprar ni saldo imposible', () => {
    const l = repairLedger({ ecos: -5, owned: ['ropa-vino', 7], worn: { mario: { ropa: 'ropa-vino', arma: 'arma-oro', pose: 'ropa-vino' } } });
    expect(l).toMatchObject({ ecos: 0, owned: ['ropa-vino'], worn: { mario: { ropa: 'ropa-vino' } } });
    expect(Object.keys(l.worn.mario!)).toEqual(['ropa']);
  });
  it('las mejoras compradas entran en la baraja', () => {
    expect(boonsOf(['mejora-vuelta', 'ropa-vino'])).toEqual(['vuelta']);
    expect(itemOf('mejora-vuelta')?.boon).toBe('vuelta');
  });
});

describe('maestría', () => {
  it('diez niveles por personaje, cada uno con algo a la vista, y el décimo es la gala', () => {
    expect(LEVELS_AT).toHaveLength(10);
    for (const who of CHARACTER_IDS) {
      const list = MASTERY[who];
      expect(list.map((i) => i.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      expect(list.every((i) => i.who === who && i.price === undefined && i.kind !== 'mejora')).toBe(true);
      expect(list[9]!.kind).toBe('gala');
      expect(wornOf({ gala: list[9]!.id }).tints.every((t) => t.w > 0)).toBe(true);
    }
  });
  it('sube al jugar con él, solo él, y da lo de cada nivel', () => {
    const l = emptyLedger();
    const long = session('x', 200000, { who: 'pano' });
    long.sheet.stats.time = 3600 * 12;
    const r = bank(l, long)!;
    expect(l.xp).toEqual({ pano: xpFor(long.sheet) });
    expect(r.level).toEqual([0, levelAt(l.xp.pano!)]);
    expect(r.level[1]).toBeGreaterThan(0);
    expect(l.owned).toEqual(MASTERY.pano.slice(0, r.level[1]).map((i) => i.id));
  });
  it('lo de uno no se lo pone otro', () => {
    const l = emptyLedger();
    l.owned = [MASTERY.ina[1]!.id];
    wear(l, 'mario', MASTERY.ina[1]!);
    expect(l.worn.mario).toBeUndefined();
    wear(l, 'ina', MASTERY.ina[1]!);
    expect(l.worn.ina).toEqual({ ropa: MASTERY.ina[1]!.id });
    expect(repairLedger({ ...l, worn: { mario: { ropa: MASTERY.ina[1]!.id } } }).worn.mario).toEqual({});
  });
  it('recargar da lo que falte para el nivel que se tenga', () => {
    expect(repairLedger({ xp: { mario: LEVELS_AT[2] } }).owned).toEqual(MASTERY.mario.slice(0, 3).map((i) => i.id));
  });
});

describe('sesiones de historia', () => {
  const world = (id: string, points: number, o = {}): Session => ({ ...session(id, points), mode: 'mundo', where: 'caida', won: false, ...o });
  it('suma cada sesión al total del mundo, y solo lo enseña al terminarlo', () => {
    const l = emptyLedger();
    expect(bank(l, world('a', 1000))!.overall).toBeUndefined();
    bank(l, world('a', 1000));
    const r = bank(l, world('b', 500, { won: true }))!;
    expect(totalOf(r.overall!)).toBe(1500);
    expect(l.best).toEqual({});
  });
  it('el récord es de la mejor sesión, y la primera no lo es', () => {
    const l = emptyLedger();
    expect(['a', 'b', 'c'].map((id, i) => bank(l, world(id, [800, 900, 850][i]!))!.record)).toEqual([false, true, false]);
  });
  it('si se jugó antes de contar puntos, lo dice y no se lo inventa', () => {
    expect(bank(emptyLedger(), world('a', 10, { won: true, played: 900 }))!.partial).toBe(true);
    expect(bank(emptyLedger(), world('a', 10, { won: true, played: 1 }))!.partial).toBe(false);
  });
  it('empezar el mundo de nuevo borra su suma, no la mejor sesión ni otros mundos', () => {
    const l = emptyLedger();
    bank(l, world('a', 1000));
    bank(l, world('b', 700, { where: 'colmena' }));
    forget(l, 'tanedora', 'caida');
    const w = repairLedger(JSON.parse(JSON.stringify(l))).worlds.tanedora!;
    expect([totalOf(w.caida!.sheet), w.caida!.best, totalOf(w.colmena!.sheet)]).toEqual([0, 1000, 700]);
  });
});
