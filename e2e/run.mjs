// Verificación en navegador real. Uso: npm run build && npm run e2e [-- nombre ...]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'vite';
import { advance, launch, manual } from './lib.mjs';

const st = (page, expr) => page.evaluate((s) => new Function('g', `return ${s}`)(window.tanido), expr);
/** Avanza tick a tick hasta que se cumpla `cond`; falla si no ocurre. */
const until = async (page, cond, max = 600) => {
  const n = await page.evaluate(([s, m]) => {
    const g = window.tanido;
    const f = new Function('g', `return ${s}`);
    for (let i = 0; i <= m; i++) {
      if (f(g)) return (g.draw(), i);
      g.frame(1 / 60 + 1e-9);
    }
    return -1;
  }, [cond, max]);
  assert.ok(n >= 0, `no se cumplió: ${cond}`);
  return n;
};
/** Lleva el foco a una fila del menú con las flechas y la acepta. */
const pick = async (page, name) => {
  for (let i = 0; !name.test(await page.locator('.fila.activa').textContent()); i++) {
    assert.ok(i < 16, `no está en el menú: ${name}`);
    await page.keyboard.press('ArrowDown');
  }
  await page.keyboard.press('Enter');
  await page.evaluate(() => window.tanido.ready);
};
const saveOf = (page, id) => st(page, `JSON.parse(localStorage.getItem('tanido.partidas.v2'))?.games?.${id}`);
/** Entra en la sala de pruebas desde el inicio. */
const enter = async (page, setup = '') => {
  await manual(page);
  await pick(page, /Sala de pruebas/);
  await advance(page, 4);
  if (setup) await page.evaluate((s) => new Function('g', s)(window.tanido), setup);
};
const click = async (page, button = 'left') => {
  await page.mouse.down({ button });
  await page.mouse.up({ button });
};

/** Mando simulado: `tap` pulsa un botón y `stick` mueve un eje. */
const fakePad = async (page) => {
  await page.evaluate(() => {
    const pad = { connected: true, mapping: 'standard', id: 'prueba', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [pad];
    window.pad = (b, on) => (pad.buttons[b] = { pressed: on, value: on ? 1 : 0 });
    window.stick = (i, v) => (pad.axes[i] = v);
    window.buzz = [];
    pad.vibrationActuator = { playEffect: async (_, p) => window.buzz.push(p), reset: async () => window.buzz.push(null) };
  });
  return async (b, hold = 2) => {
    await page.evaluate((k) => window.pad(k, true), b);
    await advance(page, hold);
    await page.evaluate((k) => window.pad(k, false), b);
    await advance(page, 1);
  };
};
/** Pausa desde la partida aunque el tiempo lo lleve la prueba. */
const pause = (page) => page.evaluate(() => { const g = window.tanido; g.manual = false; g.pause(); g.manual = true; });
const room = (page) => page.waitForFunction(() => window.tanido.showroom && document.querySelector('#equipo.lista-ya'));
/** Todo lo que debe seguir igual al volver de Equipo. */
const world = (page) => page.evaluate(() => {
  const { sim, camera } = window.tanido;
  const p = sim.player;
  const c = camera.cam;
  return JSON.stringify({
    tick: sim.tick, pos: p.pos, vel: p.vel, yaw: p.yaw, hp: p.hp, state: p.state, t: p.fsm.t, attack: p.attack?.id, serial: p.attackSerial, freeze: p.freeze,
    cam: [camera.yaw, camera.pitch, ...c.position.toArray(), ...c.quaternion.toArray(), c.fov],
    enemies: sim.enemies.map((e) => [e.id, e.def.id, e.pos, e.hp, e.state, e.fsm.t]),
    style: sim.style, repique: sim.repique,
  });
});
/** Toca los movimientos de la lista uno a uno y dice qué ataques han salido. */
const playAll = (page) => page.evaluate(() => {
  const g = window.tanido;
  const p = g.showroom.sim.player;
  return [...document.querySelectorAll('.mov')].map((row, i, all) => {
    if (i) g.equipment.key('ArrowDown');
    if (document.querySelectorAll('.mov.activa').length !== 1) throw new Error('el foco se ha perdido');
    g.equipment.key('Enter');
    const ids = [];
    let { attackSerial } = p;
    let n = 0;
    for (; g.showroom.busy && n < 900; n++) {
      g.frame(1 / 60 + 1e-9);
      if (p.attackSerial !== attackSerial) ids.push(p.attack.id);
      ({ attackSerial } = p);
    }
    for (let k = 0; k < 30; k++) g.frame(1 / 60 + 1e-9);
    const rest = p.state === 'suelo' && Math.hypot(p.pos.x, p.pos.z) < 0.5 && !document.querySelector('.sonando');
    return `${row.querySelector('.nombre').textContent}: ${ids.join(' ')}${rest ? '' : ' (no vuelve al reposo)'}`;
  });
});
const BADAJO = ['Cadena de cuatro: l1 l2 l3 l4', 'Embate: l1 lh', 'Vuelta de campana: l1 l2 llh', 'Toque de ánimas: l1 l2 l3 lllh', 'Cadena pesada: h1 h2 h3', 'Golpe mayor cargado: h1', 'Alzada: launcher', 'Cadena aérea: a1 a2 a3 a4', 'Repunte: relift', 'Caída a plomo: plunge plunge_land', 'Estela: estela', 'Contracampana: contra'];
const CUERDAS = ['Cadena de cuatro: c1 c2 c3 c4', 'Lazada: c1 clh', 'Molinillo: c1 c2 cllh', 'Cadena pesada: ch1 ch2 ch3', 'Izada: claunch', 'Cadena aérea: ca1 ca2 ca3 ca4', 'Pesca: pesca', 'Tirabuzón: crelift', 'Fleco: cestela', 'Réplica: ccontra'];
const MERIDIANA = ['Cadena de cuatro: m1 m2 m3 m4', 'Detonar sellos: ', 'Hora en punto cargada: mh1', 'Cadena pesada: mh1 mh2 mh3', 'Minutero: m1 mlh', 'Rueda de escape: m1 m2 mllh', 'Amanecer: mlaunch', 'Cadena aérea: ma1 ma2 ma3', 'Contraluz: mrelift', 'Caída de la aguja: mplunge mland', 'Sombra: mdodge', 'Contratiempo: mcontra', 'Cadencia: v1 v2 mrel', 'Cadencia en vuelo: va1 marel'];
const VIGILIA = ['Cadena de cuatro: v1 v2 v3 v4', 'Dejar sellos: ', 'Pedal: vh1', 'Nota larga: vh1 vlarga', 'Soplo: ', 'Glosa: v1 vlh', 'Trémolo: v1 v2 vllh', 'Pedal abierto: vh1 vh2', 'Escala: vlaunch', 'Cadena aérea: va1 va2 va3', 'Arpegio: vrelift', 'Octava baja: vpica', 'Fuga: vdodge', 'Contravoz: vcontra', 'Respuesta: m1 m2 vrel', 'Respuesta en vuelo: ma1 varel'];
const ACT = Object.fromEntries([...readFileSync(new URL('../src/input/actions.ts', import.meta.url), 'utf8').matchAll(/^  (\w+): (\d+),$/gm)].map((m) => [m[1], Number(m[2])]));
const asPlayer = async (page, id, weapon) => {
  await page.evaluate(([id, w]) => localStorage.setItem('tanido.partidas.v2', JSON.stringify({ chosen: id, games: { [id]: { weapon: w } } })), [id, weapon]);
  await page.reload();
  await page.waitForFunction(() => window.tanido);
};
const asYugen = (page, weapon) => asPlayer(page, 'yugen', weapon);
/** Una partida a medias: combo, enemigos cerca y algo de Resonancia. */
const BRAWL = 'g.sim.debug.invincible = true; g.sim.player.respawnAt(0, 0.05, 4, Math.PI); g.camera.snap({ x: 0, y: 0, z: 4 }, Math.PI); g.sim.callEnemies(5);';
const midCombo = async (page) => {
  await page.mouse.move(400, 300);
  await advance(page, 70);
  await click(page);
  await until(page, `g.sim.player.attack?.id === 'l1'`, 30);
  await until(page, 'g.sim.player.fsm.t > 10', 60);
  await click(page);
  await until(page, `g.sim.player.attack?.id === 'l2'`, 60);
  await advance(page, 3);
};

/** Mismas órdenes con teclado y ratón o con mando: así cada partida se juega de las dos maneras. */
const hands = async (page, usePad) => {
  if (usePad) {
    const tap = await fakePad(page);
    const B = { ok: 0, back: 1, down: 13, up: 12, right: 15, next: 5, start: 9, light: 2, heavy: 3, swap: 7, dodge: 1, burst: 10, launcher: 5 };
    return (a, hold) => tap(B[a], hold);
  }
  const K = { ok: 'Enter', back: 'Escape', down: 'ArrowDown', up: 'ArrowUp', right: 'ArrowRight', next: 'KeyE', start: 'Escape', swap: 'KeyR', dodge: 'ShiftLeft', burst: 'KeyV', launcher: 'KeyE' };
  return async (a, hold = 2) => {
    if (a === 'light' || a === 'heavy') {
      const button = a === 'light' ? 'left' : 'right';
      await page.mouse.down({ button });
      await advance(page, hold);
      await page.mouse.up({ button });
    } else {
      await page.keyboard.down(K[a]);
      await advance(page, hold);
      await page.keyboard.up(K[a]);
    }
    await advance(page, 1);
  };
};
/** Una partida entera: elegir, combatir, cambiar de arma, Equipo, morir, guardar, recargar y continuar. */
const fullGame = (id, usePad) => async ({ page, shot, errors }) => {
  const [first, second] = { tanedora: ['badajo', 'cuerdas'], yugen: ['meridiana', 'vigilia'], mario: ['barra', 'trigo'], pano: ['pala', 'manos'] }[id];
  // Está justo a la izquierda en el selector, que da la vuelta.
  const other = { tanedora: 'pano', yugen: 'tanedora', mario: 'yugen', pano: 'mario' }[id];
  const saved = { chosen: other, games: { [other]: { weapon: { tanedora: 'cuerdas', yugen: 'vigilia', mario: 'trigo', pano: 'manos' }[other] } } };
  await page.evaluate((v) => (localStorage.clear(), localStorage.setItem('tanido.partidas.v2', JSON.stringify(v))), saved);
  await page.reload();
  await page.waitForFunction(() => window.tanido);
  await manual(page);
  const press = await hands(page, usePad);
  await advance(page, 20);
  const line = () => page.locator('.fila.activa').textContent();
  assert.match(await line(), /Empezar/, 'una partida de antes de haber región no la tiene empezada');
  // Elegir: el foco no desaparece nunca y la ficha cambia con él.
  await press('down');
  assert.match(await line(), /Personajes/);
  await press('ok');
  assert.ok(await st(page, 'g.selector.open'));
  await press('right');
  assert.equal(await page.locator('#personajes .actor.activa').count(), 1, 'foco visible');
  assert.match(await page.locator('#personajes .ficha').textContent(), /Sin empezar/);
  await advance(page, 60);
  await press('ok');
  assert.equal(await st(page, '!g.selector.open && g.who.def.id'), id);
  await page.evaluate(() => window.tanido.ready);
  await advance(page, 40);
  assert.equal(await st(page, 'g.foyer.picked ?? g.saves.chosen'), id, 'sale en la portada');
  await press('up');
  while (!/Sala de pruebas/.test(await line())) await press('down');
  await press('ok');
  await page.evaluate(() => window.tanido.ready);
  await advance(page, 5);
  assert.deepEqual(await st(page, '[g.menu.open, g.sim.player.weapon]'), [false, first]);
  assert.equal(await st(page, `JSON.parse(localStorage.getItem('tanido.partidas.v2')).games.${other}.weapon`), saved.games[other].weapon, 'la otra partida, intacta');
  // Combatir con las dos armas y enlazarlas.
  await page.mouse.move(400, 300);
  await page.evaluate((s) => new Function('g', s)(window.tanido), BRAWL);
  await advance(page, 70);
  const fought = new Set();
  for (let i = 0; i < 9; i++) {
    if (i === 3 || i === 6) await press('swap');
    await press(i % 3 === 2 ? 'heavy' : 'light');
    await advance(page, 12);
    fought.add(await st(page, `g.sim.player.weapon`));
  }
  assert.ok(await st(page, `g.sim.enemies.some((e) => e.def.brain === 'acoso' && e.hp < e.def.hp) || g.sim.enemies.filter((e) => e.def.brain === 'acoso').length < 5`), 'ha hecho daño');
  assert.deepEqual([...fought].sort(), [first, second].sort());
  await shot(`partida-${id}${usePad ? '-mando' : ''}`);
  // Equipo desde la pausa: su figura, sus dos armas, y dejar puesta la segunda.
  if (usePad) await press('start');
  if (!(await st(page, 'g.menu.open'))) await pause(page);
  await advance(page, 3);
  while (!/Equipo/.test(await line())) await press('down');
  await press('ok');
  await room(page);
  await advance(page, 40);
  assert.equal(await st(page, 'g.showroom.performer.look === g.who.look && g.who.def.id'), id, 'Equipo enseña a quien juega');
  assert.equal(await page.locator('#equipo .arma').count(), 2);
  const at = await st(page, 'g.showroom.performer.rig.weapon');
  await press('down');
  await advance(page, 60);
  if ((await st(page, 'g.showroom.performer.rig.weapon')) !== second) await press('up');
  await until(page, `!g.showroom.busy && g.showroom.performer.rig.weapon === '${second}'`, 200);
  assert.ok(at);
  await press('ok');
  await press('back');
  assert.equal(await st(page, 'g.showroom'), null);
  await press('back');
  await until(page, '!g.menu.open', 5);
  // Morir y volver no cuesta la partida.
  await page.evaluate(() => {
    const { sim } = window.tanido;
    sim.debug.invincible = false;
    sim.callEnemies(4);
    sim.player.hp = 1;
  });
  await until(page, '!g.sim.player.alive', 1500);
  await until(page, 'g.sim.player.alive', 200);
  assert.equal(await st(page, 'g.sim.player.hp'), 100);
  // Guardar, recargar y continuar.
  assert.deepEqual(await st(page, `JSON.parse(localStorage.getItem('tanido.partidas.v2'))`), { chosen: id, games: { ...saved.games, [id]: { weapon: second } } });
  await page.reload();
  await page.waitForFunction(() => window.tanido);
  await manual(page);
  const again = await hands(page, usePad);
  await advance(page, 20);
  while (!/Sala de pruebas/.test(await line())) await again('down');
  await again('ok');
  await page.evaluate(() => window.tanido.ready);
  await advance(page, 5);
  assert.deepEqual(await st(page, '[g.menu.open, g.who.def.id, g.sim.player.weapon]'), [false, id, second], 'continúa donde estaba');
  assert.deepEqual(errors, []);
};

/** La región entera en el juego de verdad, con una recarga a mitad. */
const fullRegion = (id) => async ({ page, shot, errors }) => {
  await page.evaluate((v) => (localStorage.clear(), localStorage.setItem('tanido.partidas.v2', JSON.stringify(v))), { chosen: id, games: {} });
  const load = async () => {
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    await manual(page);
    await page.addScriptTag({ content: await pilotCode, type: 'module' });
    await page.waitForFunction(() => window.leg);
  };
  await load();
  assert.match(await page.locator('.fila.activa').textContent(), /Empezar/);
  await pick(page, /Empezar/);
  await advance(page, 30);
  assert.deepEqual(await st(page, '[g.level, g.menu.open, g.sim.region.checkpoint.id]'), ['caida', false, 'descansillo']);
  assert.match(await page.locator('.region .consejo').textContent(), /W A S D/);
  const play = async (name) => {
    const r = await page.evaluate((n) => { const r = window.leg(window.tanido, n); window.tanido.draw(); return r; }, name);
    await shot(`region-${id}-${name}`);
    return r;
  };
  let seconds = 0;
  for (const name of ['patio', 'gradas']) seconds += (await play(name)).seconds;
  const before = (await saveOf(page, id)).regions.caida;
  assert.deepEqual([before.cleared, before.rung, before.checkpoint], [['patio', 'plaza'], ['gradas'], 'plaza']);
  await load();
  assert.match(await page.locator('.fila.activa').textContent(), /Continuar.*Plaza de la Media Hora/);
  await pick(page, /Continuar/);
  await advance(page, 5);
  assert.equal(await st(page, 'g.sim.region.checkpoint.id'), 'plaza');
  assert.equal(await st(page, 'g.sim.hostiles'), 0, 'los vencidos no vuelven');
  const fell = [];
  for (const name of ['oeste', 'este', 'corro', 'atrio', 'subida', 'jefe']) {
    const r = await play(name);
    seconds += r.seconds;
    fell.push(...r.fell);
  }
  await until(page, `g.menu.open`, 1200);
  assert.equal(await st(page, 'g.menu.page'), 'final');
  await shot(`region-${id}-final`);
  await pick(page, /Seguir por el barrio/);
  await play('salida');
  const { caida } = (await saveOf(page, id)).regions;
  assert.deepEqual([caida.done, caida.boss, caida.cleared.length], [true, 3, 6]);
  await load();
  assert.match(await page.locator('.fila.activa').textContent(), /Continuar.*terminada/);
  console.log(`    ${id}: ${seconds} s de juego, ${caida.deaths} muertes, caídas: ${fell.join(', ') || 'ninguna'}`);
  assert.deepEqual(errors, []);
};
/** La Colmena entera, desde el final de La Caída y con una recarga a mitad. */
const HIVE_TOURS = [
  [['muelle', 'mechas', 'oeste', 'celda'], ['pared', 'obrador', 'atajoNorte', 'puerta', 'esteDesdeElPie', 'atajoEste', 'puerta', 'jefa']],
  [['muelle', 'este'], ['gancho', 'obrador', 'atajoNorte', 'puerta', 'oesteDesdeElPie', 'atajoOeste', 'puerta', 'jefa']],
];
const fullHive = (id, tour) => async ({ page, shot, errors }) => {
  const caida = { checkpoint: 'cima', cleared: ['patio', 'plaza', 'cera', 'telas', 'atrio'], rung: ['gradas', 'oeste', 'este'], echoes: [], learned: [], boss: 3, done: true, time: 700, deaths: 0 };
  await page.evaluate((v) => (localStorage.clear(), localStorage.setItem('tanido.partidas.v2', JSON.stringify(v))), { chosen: id, games: { [id]: { weapon: { tanedora: 'badajo', yugen: 'meridiana', mario: 'barra', pano: 'pala' }[id], regions: { caida } } } });
  const load = async () => {
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    await manual(page);
    await page.addScriptTag({ content: await pilotCode, type: 'module' });
    await page.waitForFunction(() => window.leg);
  };
  const play = async (name) => {
    const r = await page.evaluate((n) => { const r = window.leg(window.tanido, n); window.tanido.draw(); return r; }, name);
    await shot(`colmena-${id}-${name}`);
    return r;
  };
  await load();
  assert.match(await page.locator('.fila.activa').textContent(), /Continuar.*La Caída, terminada/);
  await pick(page, /Viajar/);
  await shot(`colmena-${id}-viajar`);
  await pick(page, /La Colmena/);
  await advance(page, 30);
  assert.deepEqual(await st(page, '[g.level, g.menu.open, g.sim.region.checkpoint.id]'), ['colmena', false, 'postigo']);
  const [first, rest] = HIVE_TOURS[tour];
  let seconds = 0;
  const fell = [];
  const run = async (legs) => {
    for (const name of legs) {
      const r = await play(name);
      seconds += r.seconds;
      fell.push(...r.fell);
    }
  };
  await run(first);
  const before = await saveOf(page, id);
  assert.equal(before.last, 'colmena');
  assert.deepEqual(before.regions.caida, caida, 'La Caída queda como estaba');
  await load();
  assert.match(await page.locator('.fila.activa').textContent(), /Continuar.*La Colmena/);
  await pick(page, /Continuar/);
  await advance(page, 5);
  assert.deepEqual(await st(page, '[...g.sim.region.progress.cleared].sort()'), [...before.regions.colmena.cleared].sort(), 'lo vencido no vuelve');
  await run(rest);
  await until(page, `g.menu.open`, 1200);
  assert.equal(await st(page, 'g.menu.page'), 'final');
  await shot(`colmena-${id}-final`);
  const { colmena } = (await saveOf(page, id)).regions;
  assert.deepEqual([colmena.done, colmena.boss, ['velas', 'panal', 'obrador'].every((c) => colmena.rung.includes(c))], [true, 3, true]);
  console.log(`    ${id}: ${seconds} s de juego, ${colmena.deaths} muertes, caídas: ${fell.join(', ') || 'ninguna'}`);
  assert.deepEqual(errors, []);
};
const pilotCode = build({ configFile: false, logLevel: 'error', build: { write: false, target: 'es2022', minify: false, lib: { entry: new URL('./pilot.ts', import.meta.url).pathname, formats: ['es'] } } }).then((r) => `${[r].flat()[0].output[0].code}\nwindow.leg = leg;`);

const cases = {
  regionTanedora: fullRegion('tanedora'),
  regionYugen: fullRegion('yugen'),
  regionMario: fullRegion('mario'),
  regionPano: fullRegion('pano'),

  colmenaTanedora: fullHive('tanedora', 0),
  colmenaYugen: fullHive('yugen', 1),
  colmenaMario: fullHive('mario', 0),
  colmenaPano: fullHive('pano', 1),

  async viaje({ page, shot, errors }) {
    // Terminar La Caída ofrece la siguiente; se va y se vuelve, y borrar una no toca la otra.
    const base = { echoes: [], learned: [], deaths: 0 };
    const caida = { ...base, checkpoint: 'cima', cleared: ['patio', 'plaza', 'cera', 'telas', 'atrio'], rung: ['gradas', 'oeste', 'este'], boss: 0, done: false, time: 700 };
    await page.evaluate((v) => localStorage.setItem('tanido.partidas.v2', JSON.stringify(v)), { chosen: 'tanedora', games: { tanedora: { weapon: 'badajo', regions: { caida } } } });
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    await manual(page);
    const labels = () => page.locator('.fila').allTextContents();
    assert.ok(!(await labels()).some((l) => /Viajar/.test(l)), 'con una sola región no hay viaje');
    await pick(page, /Continuar/);
    await advance(page, 5);
    await page.addScriptTag({ content: await pilotCode, type: 'module' });
    await page.waitForFunction(() => window.leg);
    await page.evaluate(() => void window.leg(window.tanido, 'jefe'));
    await until(page, 'g.menu.open', 1500);
    assert.equal(await st(page, 'g.menu.page'), 'final');
    await shot('viaje-final-caida');
    await pick(page, /Ir a La Colmena/);
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 30);
    assert.deepEqual(await st(page, '[g.level, g.sim.region.def.id, g.menu.open]'), ['colmena', 'colmena', false]);
    await pause(page);
    await advance(page, 2);
    await pick(page, /Viajar/);
    await pick(page, /La Caída/);
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 10);
    assert.equal(await st(page, 'g.level'), 'caida');
    let s = await saveOf(page, 'tanedora');
    assert.deepEqual([s.last, s.regions.caida.done, s.regions.colmena.checkpoint], ['caida', true, 'postigo']);
    await pause(page);
    await pick(page, /Salir al inicio/);
    await advance(page, 5);
    await pick(page, /Empezar de nuevo/);
    await pick(page, /Sí, borrar/);
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 5);
    s = await saveOf(page, 'tanedora');
    assert.deepEqual([s.regions.caida.done, s.regions.colmena.checkpoint], [false, 'postigo'], 'solo se borra una');
    await pause(page);
    assert.ok((await labels()).some((l) => /Viajar/.test(l)), 'La Colmena, ya pisada, sigue abierta');
    assert.deepEqual(errors, []);
  },

  async regionMenus({ page, shot, errors }) {
    // Con mando: empezar, pausar, volver a reunirse, salir, continuar, sala y borrar.
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    await manual(page);
    const press = await hands(page, true);
    await advance(page, 20);
    const line = () => page.locator('.fila.activa').textContent();
    const choose = async (name) => {
      for (let i = 0; !name.test(await line()); i++) {
        assert.ok(i < 16, `no está en el menú: ${name}`);
        await press('down');
      }
      await press('ok');
      await page.evaluate(() => window.tanido.ready);
      await advance(page, 3);
    };
    await choose(/Empezar/);
    assert.deepEqual(await st(page, '[g.level, g.menu.open]'), ['caida', false]);
    await advance(page, 20);
    assert.match(await page.locator('.region .consejo').textContent(), /Stick izq\./, 'los consejos hablan del mando');
    await page.evaluate(() => { const { sim } = window.tanido; sim.region.skip(); sim.region.skip(); });
    await advance(page, 60);
    const place = await st(page, 'g.sim.region.checkpoint.name');
    await page.evaluate(() => window.tanido.sim.player.respawnAt(8, 8.1, -104, 0));
    await advance(page, 3);
    await pause(page);
    await advance(page, 2);
    assert.match(await page.locator('.panel').first().textContent(), /Encuentros\s\d\sde\s6/);
    await shot('region-pausa');
    await choose(/Volver al punto de reunión/);
    await advance(page, 5);
    assert.ok(await st(page, 'Math.hypot(g.sim.player.pos.x - g.sim.region.checkpoint.x, g.sim.player.pos.z - g.sim.region.checkpoint.z) < 1'));
    await pause(page);
    await choose(/Salir al inicio/);
    await advance(page, 20);
    await shot('region-inicio');
    while (!/Continuar/.test(await line())) await press('up');
    assert.ok((await line()).includes(place));
    await choose(/Continuar/);
    assert.equal(await st(page, 'g.sim.region.checkpoint.name'), place);
    await pause(page);
    await choose(/Salir al inicio/);
    await choose(/Sala de pruebas/);
    assert.deepEqual(await st(page, '[g.level, g.sim.region ?? null]'), ['sala', null]);
    await advance(page, 5);
    await shot('region-sala-despues');
    await pause(page);
    await choose(/Salir al inicio/);
    await choose(/Créditos/);
    await shot('region-creditos');
    await press('back');
    // Borrar pide confirmación y el foco empieza en «No».
    await choose(/Empezar de nuevo/);
    assert.match(await line(), /No, volver/);
    await shot('region-borrar');
    await press('ok');
    assert.equal((await saveOf(page, 'tanedora')).regions.caida.checkpoint, 'plaza');
    await choose(/Empezar de nuevo/);
    await choose(/Sí, borrar/);
    assert.equal(await st(page, 'g.sim.region.checkpoint.id'), 'descansillo');
    assert.deepEqual((await saveOf(page, 'tanedora')).regions.caida.cleared, []);
    assert.deepEqual(errors, []);
  },

  async regionTiempoReal({ page }) {
    // El bucle de verdad, con teclas sostenidas: andar, saltar, pausar y que se guarde solo.
    await pick(page, /Empezar/);
    await page.waitForFunction(() => window.tanido.sim.region && window.tanido.sim.tick > 5);
    await page.keyboard.down('KeyW');
    await page.waitForFunction(() => window.tanido.sim.player.pos.z < -8, null, { timeout: 20000 });
    await page.keyboard.up('KeyW');
    await page.evaluate(() => {
      const g = window.tanido;
      const own = g.dispatch.bind(g);
      g.dispatch = (e) => (e.type === 'jump' && (window.jumped = true), own(e));
    });
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.jumped, null, { timeout: 8000 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.tanido.menu.open);
    assert.ok((await saveOf(page, 'tanedora')).regions.caida.time > 1);
  },

  async regionMemoria({ page }) {
    // Entrar y salir no deja nada en la gráfica ni en la escena.
    await manual(page);
    const cycle = async () => {
      for (const where of ['caida', 'colmena', 'sala']) {
        await page.evaluate(async (w) => { const g = window.tanido; if (!g.menu.open) { g.manual = false; g.pause(); g.manual = true; } await g.go(w); await g.ready; g.advance(12); }, where);
      }
      return page.evaluate(() => { const g = window.tanido; const { memory, programs } = g.view.renderer.info; return { geometries: memory.geometries, textures: memory.textures, programs: programs.length, children: g.view.scene.children.length, nodes: document.querySelectorAll('*').length }; });
    };
    for (let i = 0; i < 2; i++) await cycle();
    const a = await cycle();
    let b;
    for (let i = 0; i < 4; i++) b = await cycle();
    console.log(`    entrar y salir: ${JSON.stringify(b)}`);
    assert.deepEqual(b, a);
  },

  partidaTanedora: fullGame('tanedora', false),
  partidaTanedoraMando: fullGame('tanedora', true),
  partidaYugen: fullGame('yugen', false),
  partidaYugenMando: fullGame('yugen', true),
  partidaMario: fullGame('mario', false),
  partidaMarioMando: fullGame('mario', true),
  partidaPano: fullGame('pano', false),
  partidaPanoMando: fullGame('pano', true),

  async oso({ page, shot }) {
    // El aura de Pano con teclado: rugido, oso, pausa, despedirlo y reaparecer.
    await page.evaluate(() => localStorage.setItem('tanido.partidas.v2', JSON.stringify({ chosen: 'pano', games: {} })));
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    await enter(page, 'g.sim.debug.invincible = true; g.sim.player.respawnAt(0, 0.05, 4, Math.PI); g.sim.summon({ pabilo: 12, celador: 3, goteron: 3, polilla: 2 }); g.sim.repique.charge = 1;');
    await advance(page, 50);
    await page.keyboard.press('KeyV');
    await advance(page, 1);
    assert.equal(await st(page, 'g.sim.player.state'), 'rugido');
    await until(page, 'g.sim.bear.on', 70);
    await advance(page, 20);
    assert.equal(await st(page, 'g.performer.flair.bear.k'), 1);
    await page.mouse.click(640, 360);
    await advance(page, 12);
    await shot('33-oso');
    const left = () => st(page, 'JSON.stringify([g.sim.bear.left, g.sim.repique.charge])');
    await pause(page);
    await advance(page, 5);
    const before = await left();
    await advance(page, 90);
    assert.equal(await left(), before, 'la pausa lo para');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await until(page, `g.sim.player.state === 'suelo'`, 120);
    await page.keyboard.press('KeyV');
    await advance(page, 2);
    assert.equal(await st(page, 'g.sim.bear.on'), false, 'otra pulsación lo despide');
    assert.equal(await st(page, 'g.sim.repique.charge'), 0);
    await advance(page, 40);
    assert.equal(await st(page, 'g.performer.flair.bear.k'), 0);
  },

  async eructo({ page }) {
    // El Repique de Mario con teclado y con mando: gesto, veneno, vibración, pausa y Equipo.
    await page.evaluate(() => localStorage.setItem('tanido.partidas.v2', JSON.stringify({ chosen: 'mario', games: {} })));
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    await enter(page, 'g.sim.debug.invincible = true; g.sim.player.respawnAt(0, 0.05, 4, Math.PI); g.sim.summon({ pabilo: 12, celador: 3, goteron: 3, polilla: 2 }); g.sim.repique.charge = 1;');
    const tap = await fakePad(page);
    await advance(page, 50);
    assert.match(await st(page, `document.querySelector('.llamada').textContent`), /Repique/);
    await page.keyboard.press('KeyV');
    await advance(page, 1);
    assert.equal(await st(page, 'g.sim.player.state'), 'eructo');
    await until(page, 'g.sim.enemies.filter((e) => e.poison).length >= 10', 70);
    await until(page, `g.sim.player.state !== 'eructo'`, 60);
    assert.ok(await st(page, 'g.sim.enemies.filter((e) => e.foe && !e.poison).every((e) => Math.hypot(e.pos.x - g.sim.player.pos.x, e.pos.z - g.sim.player.pos.z) > 8)'), 'los de cerca, todos');
    // En pausa no corre ni el veneno ni la nube.
    const sick = () => st(page, 'JSON.stringify([g.sim.enemies.map((e) => e.poison?.left ?? 0), g.performer.flair.fumes.cloud?.t])');
    await pause(page);
    await advance(page, 5);
    const before = await sick();
    await advance(page, 90);
    assert.equal(await sick(), before, 'la pausa lo para');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await advance(page, 20);
    assert.notEqual(await sick(), before, 'y al volver sigue');
    await advance(page, 60);
    await page.evaluate(() => (window.tanido.sim.repique.charge = 1));
    await tap(10);
    assert.equal(await st(page, 'g.sim.player.state'), 'eructo');
    await advance(page, 40);
    assert.ok((await st(page, 'window.buzz')).some((b) => b && b.strongMagnitude === 1 && b.duration >= 600), 'vibra');
    await page.evaluate(() => window.tanido.sim.respawnPlayer(false));
    await advance(page, 2);
    assert.equal(await st(page, 'g.sim.enemies.some((e) => e.poison) || g.performer.flair.fumes.cloud !== null'), false, 'reaparecer lo limpia');
    // En Equipo se puede ver tocado.
    await pause(page);
    await page.getByRole('button', { name: 'Equipo' }).click();
    await room(page);
    await advance(page, 40);
    await page.getByRole('button', { name: /^Repique/ }).click();
    await until(page, 'g.showroom.performer.flair.fumes.cloud', 200);
    await until(page, 'g.showroom.sim.player.state === "suelo" && !g.showroom.performer.flair.fumes.cloud', 300);
  },

  async tiempoReal({ page, shot }) {
    // Sin modo manual: el bucle de verdad, con teclas sostenidas.
    await pick(page, /Sala de pruebas/);
    await page.waitForFunction(() => window.tanido.sim.tick > 5);
    const z = await st(page, 'g.sim.player.pos.z');
    await page.keyboard.down('KeyW');
    await page.waitForFunction((v) => window.tanido.sim.player.pos.z < v - 2, z, { timeout: 15000 });
    await page.keyboard.up('KeyW');
    await page.mouse.move(400, 300);
    await click(page);
    await page.waitForFunction(() => window.tanido.sim.player.attackSerial > 0, null, { timeout: 8000 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.tanido.menu.open);
    const t = await st(page, 'g.sim.tick');
    await page.waitForTimeout(300);
    assert.equal(await st(page, 'g.sim.tick'), t, 'la pausa detiene la simulación');
    await shot('01-pausa');
  },

  async combate({ page, shot }) {
    await enter(page, 'g.sim.player.respawnAt(8, 0.05, 4, Math.PI / 2); g.camera.snap({ x: 8, y: 0, z: 4 }, Math.PI / 2 + 0.7);');
    await page.mouse.move(400, 300);
    const names = [];
    for (let i = 0; i < 4; i++) {
      await click(page);
      await until(page, `g.sim.player.attackSerial > ${i} && g.sim.player.attack && g.sim.player.attackSerial === ${i + 1}`, 60);
      names.push(await st(page, 'g.sim.player.attack.id'));
      await until(page, `g.sim.events.some((e) => e.type === 'hit')`, 40);
      if (i === 3) await shot('02-mediodia');
      await advance(page, 8);
    }
    assert.deepEqual(names, ['l1', 'l2', 'l3', 'l4']);
    await until(page, `g.sim.player.state === 'suelo' && g.sim.enemies[0].state === 'acoso' && Math.hypot(g.sim.enemies[0].pos.x - g.sim.player.pos.x, g.sim.enemies[0].pos.z - g.sim.player.pos.z) < 3`, 400);
    await page.keyboard.down('KeyE');
    await until(page, 'g.sim.player.pos.y > 1.2', 80);
    await page.keyboard.up('KeyE');
    assert.equal(await st(page, 'g.sim.enemies[0].state'), 'aire');
    for (let i = 0; i < 14; i++) {
      await click(page);
      await advance(page, 6);
      if (i === 5) await shot('03-aereo');
    }
    assert.ok(await st(page, 'g.sim.player.attackSerial') >= 8, 'cadena aérea');
  },

  async defensa({ page, shot }) {
    await enter(page, 'g.sim.player.respawnAt(8, 0.05, -9.5, Math.PI / 2); g.camera.snap({ x: 8, y: 0, z: -9.5 }, Math.PI / 2 + 0.6);');
    const W = `g.sim.enemies.some((e) => e.def.id === 'metronomo' && e.state === 'ataque' && Math.round(e.fsm.t) === 37)`;
    await until(page, W);
    await shot('04-anuncio');
    await page.keyboard.press('KeyQ');
    await until(page, `g.sim.events.some((e) => e.type === 'parry')`, 12);
    await advance(page, 4);
    await shot('05-parada');
    await page.mouse.move(400, 300);
    await click(page);
    await until(page, `g.sim.events.some((e) => e.type === 'hit' && e.power === 'devastador')`, 60);
    await shot('06-contracampana');
    await until(page, W, 900);
    await page.keyboard.press('ShiftLeft');
    await until(page, `g.sim.events.some((e) => e.type === 'perfect')`, 12);
    await advance(page, 10);
    await shot('07-esquiva-perfecta');
    assert.ok(await st(page, 'g.sim.enemySlow') > 30);
  },

  async grupo({ page, shot }) {
    await enter(page, `g.sim.player.respawnAt(-8, 0.05, 12.2, Math.PI); g.camera.snap({ x: -8, y: 0, z: 12.2 }, Math.PI);`);
    await page.mouse.move(400, 300);
    // Campana de uno: golpearla llama a un Pábilo.
    await click(page);
    await until(page, `g.sim.enemies.some((e) => e.def.brain === 'acoso')`, 60);
    await page.keyboard.press('F1');
    await page.keyboard.press('Digit3');
    await advance(page, 90);
    assert.ok(await st(page, `g.sim.enemies.filter((e) => e.def.brain === 'acoso').length`) >= 20);
    await page.keyboard.press('KeyB');
    await advance(page, 2);
    await shot('08-debug');
    await page.keyboard.press('KeyI');
    let peak = 0;
    for (let i = 0; i < 12; i++) {
      await click(page, i % 3 === 2 ? 'right' : 'left');
      await advance(page, 14);
      peak = Math.max(peak, await st(page, `g.sim.enemies.filter((e) => e.def.brain === 'acoso' && e.state === 'ataque').length`));
      if (i === 5) await shot('09-grupo');
    }
    assert.ok(peak <= 3, `atacantes simultáneos: ${peak}`);
    // Coste de CPU por cuadro (simulación + animación + interfaz) con el grupo entero, sin dibujar.
    const ms = await page.evaluate(() => {
      const g = window.tanido;
      g.sim.clearHostiles();
      g.frame(1 / 60);
      g.sim.callEnemies(20);
      const t = performance.now();
      for (let i = 0; i < 300; i++) g.frame(1 / 60 + 1e-9);
      return (performance.now() - t) / 300;
    });
    console.log(`    CPU por cuadro con 20 enemigos: ${ms.toFixed(2)} ms`);
    assert.ok(ms < 8, 'la CPU deja margen dentro de 16,6 ms');
  },

  async muerte({ page, shot }) {
    await enter(page, 'g.sim.callEnemies(4); g.sim.player.hp = 1;');
    await until(page, '!g.sim.player.alive', 1500);
    await advance(page, 60);
    await shot('10-muerte');
    const n = await until(page, 'g.sim.player.alive', 200);
    assert.ok(n + 60 < 180, 'reaparece en menos de 3 s');
    assert.equal(await st(page, 'g.sim.player.hp'), 100);
    assert.equal(await st(page, `g.sim.enemies.filter((e) => e.def.brain === 'acoso').length`), 4);
  },

  async movilidad({ page, shot }) {
    await enter(page, 'g.sim.player.respawnAt(-19.5, 0.05, 7, Math.PI); g.camera.snap({ x: -19.5, y: 0, z: 7 }, Math.PI);');
    await page.keyboard.down('KeyW');
    await page.keyboard.down('KeyA');
    await advance(page, 6);
    await page.keyboard.down('Space');
    await until(page, `g.sim.player.state === 'pared'`, 60);
    await advance(page, 14);
    await shot('11-pared');
    await page.keyboard.up('Space');
    await page.keyboard.press('Space');
    await advance(page, 2);
    assert.equal(await st(page, 'g.sim.player.state'), 'aire');
    for (const k of ['KeyW', 'KeyA']) await page.keyboard.up(k);
    // Caer al vacío devuelve a la sala sin morir.
    await page.evaluate(() => window.tanido.sim.player.respawnAt(40, 2, 0, 0));
    await until(page, 'g.sim.player.grounded && g.sim.player.pos.x < 5', 300);
  },

  async mando({ page, shot }) {
    const tap = await fakePad(page);
    await manual(page);
    while (!/Sala de pruebas/.test(await page.locator('.fila.activa').textContent())) await tap(13);
    await tap(0); // A: entrar
    assert.equal(await st(page, 'g.menu.open'), false);
    const z = await st(page, 'g.sim.player.pos.z');
    await page.evaluate(() => window.stick(1, -1));
    await advance(page, 30);
    assert.ok(await st(page, 'g.sim.player.pos.z') < z - 3, 'el stick mueve');
    await page.evaluate(() => window.stick(1, 0));
    await tap(2);
    assert.equal(await st(page, 'g.sim.player.attack?.id'), 'l1');
    await tap(1);
    assert.equal(await st(page, 'g.sim.player.state'), 'esquiva');
    await advance(page, 40);
    await tap(4);
    assert.equal(await st(page, 'g.sim.player.state'), 'parada');
    await advance(page, 40);
    await tap(11);
    assert.ok(await st(page, 'g.sim.player.lock !== null'), 'R3 fija');
    const first = await st(page, 'g.sim.player.lock.id');
    await page.evaluate(() => window.stick(2, 1));
    await advance(page, 2);
    await page.evaluate(() => window.stick(2, 0));
    await advance(page, 25);
    assert.notEqual(await st(page, 'g.sim.player.lock.id'), first, 'el stick derecho cambia de objetivo');
    await shot('12-fijado');
    // Vibración: el pesado pesa más que el ligero, y a 0 % calla.
    const feel = async (b) => {
      await page.evaluate(() => {
        const p = window.tanido.sim.player;
        p.lock = null;
        p.respawnAt(8, 0.05, 4, Math.PI / 2);
        window.buzz.length = 0;
      });
      await tap(b);
      await advance(page, 26);
      return page.evaluate(() => window.buzz.filter(Boolean).map((x) => x.strongMagnitude));
    };
    const soft = await feel(2);
    await advance(page, 200);
    const hard = await feel(3);
    assert.ok(soft.length && Math.max(...hard) > Math.max(...soft) * 3, `vibración ${soft} / ${hard}`);
    await advance(page, 200);
    await st(page, '(g.settings.rumble = 0)');
    assert.equal((await feel(2)).length, 0, 'vibración desactivada');
  },

  async camara({ page, shot }) {
    // Combo aéreo sin fijar: los dos en plano. Y un grupo grande, con la cámara abierta.
    await enter(page, 'g.sim.player.respawnAt(8, 0.05, 4, Math.PI / 2); g.camera.snap({ x: 8, y: 0, z: 4 }, Math.PI / 2 + 0.7);');
    await page.mouse.move(400, 300);
    await page.keyboard.down('KeyE');
    await until(page, 'g.sim.player.pos.y > 1.2', 80);
    await page.keyboard.up('KeyE');
    for (let i = 0; i < 9; i++) {
      await click(page);
      await advance(page, 6);
    }
    await shot('16-aereo-libre');
    await page.evaluate(() => window.tanido.sim.player.respawnAt(0, 0.05, 0, 0));
    await advance(page, 60);
    await page.evaluate(() => (window.tanido.sim.debug.invincible = true, window.tanido.sim.callEnemies(12)));
    await until(page, `g.sim.enemies.some((e) => e.def.brain === 'acoso' && e.state === 'ataque' && Math.round(e.fsm.t) === 26)`, 900);
    await shot('17-anuncio-grupo');
    // Fuera de plano: flecha en el borde.
    await page.evaluate(() => { window.tanido.camera.yaw += Math.PI; });
    await advance(page, 1);
    await shot('18-fuera-de-plano');
  },

  async armas({ page, shot }) {
    // Relevo en mitad de cadena y gancho, con teclas de verdad.
    await enter(page, 'g.sim.player.respawnAt(8, 0.05, 4, Math.PI / 2); g.camera.snap({ x: 8, y: 0, z: 4 }, Math.PI / 2 + 0.7);');
    await page.mouse.move(400, 300);
    await click(page);
    await until(page, `g.sim.events.some((e) => e.type === 'hit')`, 40);
    await page.keyboard.press('KeyR');
    await click(page);
    await until(page, `g.sim.player.attack?.id === 'c2'`, 40);
    await until(page, `g.sim.events.some((e) => e.type === 'hit')`, 40);
    await shot('19-relevo');
    assert.equal(await st(page, `document.querySelector('#vida .armas .activa').textContent`), 'Cuerdas');
    await advance(page, 60);
    // Gancho a un Pábilo lejano: viene.
    await page.evaluate(() => {
      const g = window.tanido;
      g.sim.debug.freezeAi = true;
      g.sim.player.respawnAt(0, 0.05, 6, Math.PI);
      g.camera.snap({ x: 0, y: 0, z: 6 }, Math.PI);
      g.foe = g.sim.spawn('pabilo', { x: 0.5, y: 0.05, z: -4 }, 0);
    });
    await advance(page, 50);
    await page.keyboard.press('KeyC');
    await until(page, `g.foe.state === 'arrastrado'`, 30);
    await advance(page, 3);
    await shot('20-gancho-trae');
    await until(page, `Math.hypot(g.foe.pos.x - g.sim.player.pos.x, g.foe.pos.z - g.sim.player.pos.z) < 2.6`, 30);
    // A una argolla: sale despedida.
    await page.evaluate(() => {
      const g = window.tanido;
      g.sim.clearHostiles();
      g.sim.player.respawnAt(9, 0.05, 4, Math.PI);
      g.camera.snap({ x: 9, y: 0, z: 4 }, Math.PI + 0.24);
      g.camera.pitch = -0.2;
    });
    await page.keyboard.press('Space');
    await advance(page, 12);
    await page.keyboard.press('KeyC');
    await until(page, `g.sim.player.hook?.mode === 'ir' && g.sim.player.hook.anchor`, 30);
    await advance(page, 3);
    await shot('21-argolla');
    await until(page, 'g.sim.player.pos.y > 8.5', 90);
  },

  async mudos({ page, shot }) {
    // Las campanas nuevas llaman a quien dicen, y cada uno enseña su anuncio.
    await enter(page, 'g.sim.debug.invincible = true;');
    await page.mouse.move(400, 300);
    for (const [id, x, z, attack] of [['celador', -15, 2, 0], ['goteron', -15.5, -1.8, 0], ['polilla', -15, -5.6, 0], ['sacristan', -12.6, -9.2, 1]]) {
      await page.evaluate(([bx, bz]) => {
        const g = window.tanido;
        g.sim.clearHostiles();
        g.sim.player.respawnAt(bx + 1.9, 0.05, bz, -Math.PI / 2);
        g.camera.snap({ x: bx + 1.9, y: 0, z: bz }, -Math.PI / 2);
      }, [x, z]);
      await advance(page, 10);
      if (id === 'celador') await shot('22-campanas');
      await click(page);
      await until(page, `g.sim.enemies.some((e) => e.def.id === '${id}')`, 60);
      await page.evaluate(([k, i]) => {
        const g = window.tanido;
        g.sim.player.respawnAt(0, 0.05, 6, Math.PI);
        g.camera.snap({ x: 0, y: 0, z: 6 }, Math.PI + 0.35);
        g.foe = g.sim.enemies.find((e) => e.def.id === k);
        g.foe.pos.x = 0.6;
        g.foe.pos.z = k === 'goteron' ? -4 : k === 'polilla' ? 0.5 : 2.8;
        g.foe.chooseAttack = () => g.foe.def.attacks[i];
      }, [id, attack]);
      await until(page, `g.sim.events.some((e) => e.type === 'glint')`, 900);
      await advance(page, 5);
      await shot(`23-${id}`);
    }
  },

  async resonancia({ page, shot }) {
    await enter(page, 'g.sim.debug.invincible = true; g.sim.player.respawnAt(0, 0.05, 4, Math.PI); g.camera.snap({ x: 0, y: 0, z: 4 }, Math.PI); g.sim.summon({ pabilo: 8, sacristan: 1 });');
    await page.mouse.move(400, 300);
    await advance(page, 50);
    assert.equal(await st(page, 'g.audio.layers.filter(Boolean).length'), 1, 'con enemigos suena la base');
    // Jugar variado de verdad sube rangos; cada rango abre una capa.
    const moves = ['L', 'L', 'R', 'KeyR', 'L', 'R', 'KeyE', 'L', 'L', 'KeyR', 'L', 'R', 'KeyR', 'R', 'R', 'L', 'KeyC'];
    let best = 0;
    for (let i = 0; i < 110 && best < 4; i++) {
      const m = moves[i % moves.length];
      if (m === 'L') await click(page);
      else if (m === 'R') await click(page, 'right');
      else await page.keyboard.press(m);
      await advance(page, 11);
      best = Math.max(best, await st(page, 'g.sim.style.rank'));
      const [rank, layers, text] = await st(page, `[g.sim.style.rank, g.audio.layers.filter(Boolean).length, document.querySelector('#resonancia b').textContent]`);
      assert.equal(layers, rank + 1, 'una capa por rango');
      assert.equal(text, ['Silencio', 'Murmullo', 'Eco', 'Canto', 'Clamor', 'Gloria'][rank]);
      if (await st(page, 'g.sim.hostiles') < 4) await page.evaluate(() => window.tanido.sim.callEnemies(5));
    }
    assert.ok(best >= 4, `rango alcanzado: ${best}`);
    await shot('24-clamor');
    // Repique con su tecla.
    await page.evaluate(() => (window.tanido.sim.repique.charge = 1));
    await page.keyboard.press('KeyV');
    await advance(page, 6);
    assert.equal(await st(page, 'g.sim.repique.active'), true);
    assert.equal(await st(page, 'g.audio.layers.filter(Boolean).length'), 7);
    await shot('25-repique');
    for (let i = 0; i < 4; i++) {
      await click(page, i === 2 ? 'right' : 'left');
      await advance(page, 12);
    }
    await shot('26-repique-golpes');
    const n = await until(page, '!g.sim.repique.active', 600);
    assert.ok(n > 380, 'dura unos ocho segundos');
  },

  async oleadas({ page, shot }) {
    await enter(page, 'g.sim.player.respawnAt(2, 0.05, -15, Math.PI); g.camera.snap({ x: 2, y: 0, z: -15 }, Math.PI);');
    await page.mouse.move(400, 300);
    await click(page);
    await until(page, 'g.sim.waves.active', 60);
    await advance(page, 40);
    assert.match(await page.locator('#oleada').textContent(), /Oleada 1 de 6/);
    await shot('27-oleada');
    for (let i = 1; i < 6; i++) {
      await page.evaluate(() => window.tanido.sim.enemies.filter((e) => e.def.brain === 'acoso').forEach((e) => e.die(0)));
      await until(page, `g.sim.waves.index === ${i}`, 200);
      await advance(page, 5);
    }
    assert.equal(await st(page, 'g.sim.hostiles'), 20);
    await page.evaluate(() => { const g = window.tanido; g.sim.debug.invincible = true; g.sim.player.respawnAt(0, 0.05, 6, Math.PI); g.camera.snap({ x: 0, y: 0, z: 6 }, Math.PI); });
    await advance(page, 150);
    await shot('28-ultima-oleada');
    const ms = await page.evaluate(() => {
      const g = window.tanido;
      const t = performance.now();
      for (let i = 0; i < 300; i++) g.frame(1 / 60 + 1e-9);
      return (performance.now() - t) / 300;
    });
    console.log(`    CPU por cuadro con los veinte mezclados: ${ms.toFixed(2)} ms`);
    assert.ok(ms < 8);
    await page.evaluate(() => window.tanido.sim.enemies.filter((e) => e.def.brain === 'acoso').forEach((e) => e.die(0)));
    await until(page, '!g.sim.waves.active', 100);
    assert.match(await page.locator('#aviso').textContent(), /Los Mudos callan/);
    await shot('29-fin');
  },

  async equipo({ page, shot }) {
    // Recorrido completo con teclado y ratón de verdad.
    assert.equal(await page.getByRole('button', { name: 'Equipo' }).count(), 0, 'sin partida guardada no sale en el principal');
    await enter(page, BRAWL);
    await midCombo(page);
    await pause(page);
    await advance(page, 5);
    const before = await world(page);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await room(page);
    await advance(page, 40);
    const turn = () => st(page, 'g.showroom.yaw');
    const dist = () => st(page, 'g.showroom.camera.position.distanceTo(g.showroom.look)');

    await page.mouse.move(420, 260);
    const [yaw, far] = [await turn(), await dist()];
    await page.mouse.down();
    await page.mouse.move(520, 260, { steps: 4 });
    await page.mouse.up();
    assert.ok(Math.abs(await turn() - yaw) > 0.5, 'arrastrar gira');
    await page.mouse.wheel(0, -400);
    await page.waitForFunction((d) => window.tanido.showroom.dist < d - 0.6, far);
    await until(page, `g.showroom.camera.position.distanceTo(g.showroom.look) < ${far - 0.6}`, 60);
    await page.keyboard.press('KeyR');
    await advance(page, 60);
    assert.ok(Math.abs(await turn() - yaw) < 0.01 && Math.abs(await dist() - far) < 0.05, 'R restablece');

    for (const [down, id, list] of [[false, 'badajo', BADAJO], [true, 'cuerdas', CUERDAS]]) {
      if (down) await page.keyboard.press('ArrowDown');
      await advance(page, 40);
      assert.equal(await st(page, 'g.showroom.performer.rig.weapon'), id);
      await page.keyboard.press('KeyF');
      await advance(page, 40);
      assert.ok(await dist() < far - 2, 'inspeccionar acerca');
      await shot(`30-inspeccion-${id}`);
      await page.keyboard.press('Escape');
      await advance(page, 30);
      assert.equal(await st(page, 'g.equipment.open && !g.showroom.inspecting'), true, 'Esc deja primero de inspeccionar');
      await page.keyboard.press('KeyE');
      assert.deepEqual(await playAll(page), list);
      await page.keyboard.press('KeyQ');
    }
    // Un clic en un movimiento también lo toca, y cambiar de arma a medias no se atasca.
    await page.locator('.mov').nth(1).click();
    await advance(page, 25);
    assert.equal(await st(page, 'g.showroom.acting'), true);
    await page.locator('.arma').nth(0).click();
    await until(page, `!g.showroom.busy && g.showroom.performer.rig.weapon === 'badajo'`, 300);
    assert.equal(await world(page), before, 'nada de esto toca la partida');

    await page.locator('.arma').nth(1).click();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.en-uso .nombre').textContent(), 'CuerdasEn uso');
    await page.keyboard.press('Escape');
    assert.equal(await st(page, 'g.showroom'), null);
    assert.equal(await page.locator('.fila.activa').textContent(), 'Equipo', 'el foco vuelve a su sitio');
    await advance(page, 3);
    assert.equal(await world(page), before, 'todo sigue igual al volver');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await advance(page, 1);
    assert.equal(await st(page, 'g.sim.tick'), JSON.parse(before).tick + 1);
    assert.equal(await st(page, 'g.sim.player.attack.id'), 'l2', 'el golpe a medias continúa');
    await click(page);
    await until(page, `g.sim.player.attack?.id === 'c3'`, 60); // y el combo sigue con la otra arma

    await page.reload();
    await page.waitForFunction(() => window.tanido);
    assert.equal(await st(page, 'g.sim.player.weapon'), 'cuerdas', 'se conserva al recargar');
    await manual(page);
    await page.getByRole('button', { name: 'Equipo' }).click();
    await room(page);
    assert.equal(await page.locator('.en-uso.elegida .nombre').textContent(), 'CuerdasEn uso');
    await page.keyboard.press('Escape');
    assert.equal(await st(page, 'g.menu.open && g.menu.page'), 'inicio', 'vuelve al menú principal');
    assert.equal(await page.locator('.fila.activa').textContent(), 'Equipo');
  },

  async personajes({ page, shot, errors }) {
    // Selector con teclado, ratón y mando; partida antigua conservada; salir y volver.
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem('tanido.partida.v1', '{"weapon":"cuerdas"}');
    });
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    await manual(page);
    await advance(page, 30);
    assert.match(await page.locator('.fila').first().textContent(), /Empezar/);
    assert.equal(await st(page, 'g.foyer !== null && g.who.def.id'), 'tanedora');
    await shot('personajes-portada');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    assert.ok(await st(page, 'g.selector.open'));
    assert.equal(await page.locator('#personajes .actor.activa').count(), 1, 'foco siempre visible');
    await advance(page, 90);
    await shot('personajes-tanedora');
    await page.keyboard.press('Escape');
    assert.ok(await st(page, '!g.selector.open && g.menu.open'));
    await page.getByText('Personajes', { exact: true }).click();
    assert.ok(await st(page, 'g.selector.open'), 'con ratón');
    await page.locator('#personajes .actor.activa').click();
    assert.ok(await st(page, '!g.selector.open'));
    await page.getByText('Sala de pruebas').click();
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 5);
    assert.equal(await st(page, 'g.sim.player.weapon'), 'cuerdas', 'la partida de antes sigue ahí');
    assert.ok(await st(page, 'g.foyer === null'), 'el inicio se desmonta al jugar');
    await pause(page);
    await page.getByText('Salir al inicio').click();
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 5);
    assert.ok(await st(page, 'g.foyer !== null && g.menu.home === "inicio"'));
    assert.deepEqual(errors, []);
  },
  async equipoMario({ page, errors }) {
    await asPlayer(page, 'mario', 'barra');
    await manual(page);
    await page.getByText('Equipo', { exact: true }).click();
    await room(page);
    await advance(page, 60);
    for (const [down, id] of [[false, 'barra'], [true, 'trigo']]) {
      if (down) await page.keyboard.press('ArrowDown');
      await advance(page, 90);
      assert.equal(await st(page, 'g.showroom.performer.rig.weapon'), id);
      await page.keyboard.press('KeyE');
      const list = await playAll(page);
      console.log(`    ${id}: ${JSON.stringify(list)}`);
      assert.ok(list.length > 8);
      await page.keyboard.press('KeyQ');
    }
    // Un eructo no estorba: se navega a la vez, y tocar un movimiento lo corta.
    const L = 'g.showroom.performer';
    await until(page, '!g.showroom.busy', 300);
    await advance(page, 40);
    await page.evaluate(() => { window.tanido.showroom.performer.lounge.next = 0; });
    await until(page, `${L}.rig.swell > 0.5`, 120);
    await page.keyboard.press('ArrowUp');
    await until(page, `${L}.rig.weapon === 'barra'`, 30);
    await page.locator('.mov').first().click();
    await until(page, 'g.showroom.acting', 60);
    await until(page, `${L}.rig.swell < 0.01`, 60);
    assert.deepEqual(errors, []);
  },
  async equipoYugen({ page, shot }) {
    await asYugen(page, 'meridiana');
    await manual(page);
    await page.getByText('Equipo', { exact: true }).click();
    await room(page);
    await advance(page, 60);
    for (const [down, id, list] of [[false, 'meridiana', MERIDIANA], [true, 'vigilia', VIGILIA]]) {
      if (down) await page.keyboard.press('ArrowDown');
      await advance(page, 90);
      assert.equal(await st(page, 'g.showroom.performer.rig.weapon'), id);
      await shot(`32-equipo-${id}`);
      await page.keyboard.press('KeyE');
      assert.deepEqual(await playAll(page), list);
      await page.keyboard.press('KeyQ');
    }
  },

  async saxo({ page }) {
    // En tiempo real y sin dibujar, para que el ritmo no dependa de la gráfica.
    await asYugen(page, 'vigilia');
    await pick(page, /Sala de pruebas/);
    await page.waitForFunction(() => window.tanido.audio.horn?.takes?.length === 8, null, { timeout: 15000 });
    const r = await page.evaluate(async (A) => {
      const g = window.tanido;
      const { audio: a, sim: s } = g;
      const p = s.player;
      const c = a.ctx;
      const wait = (ms) => new Promise((k) => setTimeout(k, ms));
      g.view.render = () => {};
      s.clearHostiles();
      s.debug.invincible = s.debug.freezeAi = true;
      for (let i = 0; i < 8; i++) s.spawn('pabilo', { x: Math.cos(i) * 4, y: 0.05, z: 6 + Math.sin(i) * 4 }, 0).hp = 1e6;
      const [mix, solo] = [c.createAnalyser(), c.createAnalyser()];
      a.out.connect(mix);
      a.horn.parts.solo.bus.connect(solo);
      const buf = new Float32Array(2048);
      const top = (n) => (n.getFloatTimeDomainData(buf), buf.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
      let press = () => 0;
      let held = 0;
      const own = g.input.frame.bind(g.input);
      g.input.frame = (y) => {
        const f = own(y);
        f.pressed |= press();
        f.held |= held;
        return f;
      };
      const once = (b) => {
        const n = s.tick;
        press = () => (s.tick < n + 3 ? b : 0);
      };
      const out = { peak: 0, solo: 0, voices: 0, cuts: {} };
      s.repique.charge = 1;
      once(A.burst);
      await wait(120);
      let k = 0;
      press = () => (++k % 53 === 0 ? A.heavy : k % 97 === 0 ? A.dodge : k % 2 ? A.light : 0);
      for (const t = performance.now(); performance.now() - t < 5000; await wait(12)) {
        out.voices = Math.max(out.voices, a.saxVoices);
        out.peak = Math.max(out.peak, top(mix));
        out.solo = Math.max(out.solo, top(solo));
      }
      for (const how of ['dodge', 'parry', 'swap', 'suelta']) {
        held = 0;
        press = () => 0;
        await wait(1000);
        if (p.weapon !== 'vigilia') {
          once(A.swap);
          await wait(300);
        }
        p.sustained = 0;
        held = A.heavy;
        once(A.heavy);
        for (let i = 0; p.sustained < 25 && i < 200; i++) await wait(10);
        const loud = top(solo);
        if (how === 'suelta') held = 0;
        else once(A[how]);
        await wait(320);
        out.cuts[how] = [loud, top(solo)];
      }
      return out;
    }, ACT);
    console.log(`    saxofón: ${r.voices} voces, pico ${r.solo.toFixed(2)} solo y ${r.peak.toFixed(2)} en la mezcla`);
    assert.ok(r.solo > 0.2, 'suena');
    assert.ok(r.voices <= 40, `voces contadas: ${r.voices}`);
    assert.ok(r.peak < 1, 'no satura');
    for (const [how, [loud, after]] of Object.entries(r.cuts)) assert.ok(loud > 0.08 && after < 0.02, `${how} corta la nota: ${loud.toFixed(3)} → ${after.toFixed(3)}`);
  },

  async equipoMando({ page, shot }) {
    // Lo mismo, sin tocar teclado ni ratón.
    const tap = await fakePad(page);
    await manual(page);
    await tap(0);
    await page.evaluate((s) => new Function('g', s)(window.tanido), BRAWL);
    await advance(page, 60);
    await tap(2);
    await advance(page, 4);
    await tap(9);
    if (!(await st(page, 'g.menu.open'))) await pause(page); // el modo manual no pausa solo
    await advance(page, 3);
    const before = await world(page);
    await tap(13);
    await tap(0);
    await room(page);
    await advance(page, 40);
    const get = () => st(page, '({ yaw: g.showroom.yaw, d: g.showroom.camera.position.distanceTo(g.showroom.look) })');
    const a = await get();
    const push = async (i, v, n) => {
      await page.evaluate(([k, x]) => window.stick(k, x), [i, v]);
      await advance(page, n);
      await page.evaluate((k) => window.stick(k, 0), i);
      await advance(page, 1);
    };
    await push(2, 1, 30);
    assert.ok(Math.abs((await get()).yaw - a.yaw) > 0.8, 'el stick derecho gira');
    await tap(7, 30);
    await advance(page, 20);
    assert.ok((await get()).d < a.d - 0.8, 'RT acerca');
    const near = (await get()).d;
    await tap(6, 30);
    await advance(page, 20);
    assert.ok((await get()).d > near + 0.8, 'LT aleja');
    await tap(11);
    await advance(page, 60);
    assert.ok(Math.abs((await get()).d - a.d) < 0.05 && Math.abs((await get()).yaw - a.yaw) < 0.01, 'R3 restablece');
    await tap(3);
    await advance(page, 40);
    assert.ok((await get()).d < a.d - 2, 'Y inspecciona');
    await tap(1);
    assert.equal(await st(page, 'g.equipment.open'), true);
    await tap(5);
    assert.deepEqual(await playAll(page), BADAJO);
    await tap(4);
    await push(1, 1, 2); // stick izquierdo: Cuerdas
    await advance(page, 40);
    assert.equal(await st(page, 'g.showroom.performer.rig.weapon'), 'cuerdas');
    await tap(5);
    assert.deepEqual(await playAll(page), CUERDAS);
    await shot('31-equipo-mando');
    assert.equal(await page.locator('#equipo .mandos').evaluate((n) => /Intro|Esc/.test(n.textContent)), false, 'ayudas del mando');
    await tap(4);
    await tap(0);
    assert.equal(await page.locator('.en-uso .nombre').textContent(), 'CuerdasEn uso');
    await tap(1);
    await advance(page, 2);
    assert.equal(await world(page), before);
    assert.equal(await st(page, 'g.sim.player.weapon'), 'cuerdas');
    assert.equal(await st(page, 'g.menu.open && !g.equipment.open'), true);
    assert.equal(await st(page, 'JSON.parse(localStorage.getItem("tanido.partidas.v2")).games.tanedora.weapon'), 'cuerdas');
  },

  async equipoMemoria({ page }) {
    // Veinte aperturas: ni la gráfica, ni el documento, ni el sonido, ni la memoria crecen.
    await page.addInitScript(() => {
      const live = (window.live = { sounds: [], listeners: 0, wasm: [] });
      const { instantiate } = WebAssembly;
      WebAssembly.instantiate = async (...a) => {
        const r = await instantiate(...a);
        for (const x of Object.values((r.instance ?? r).exports)) if (x instanceof WebAssembly.Memory) live.wasm.push(x);
        return r;
      };
      for (const t of [window, document]) {
        const { addEventListener: add, removeEventListener: del } = t;
        t.addEventListener = (...a) => (live.listeners++, add.apply(t, a));
        t.removeEventListener = (...a) => (live.listeners--, del.apply(t, a));
      }
    });
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    await page.evaluate(() => {
      const { audio } = window.tanido;
      const play = audio.play.bind(audio);
      audio.play = (name, o) => (window.live.sounds.push(name), play(name, o));
    });
    await enter(page);
    await pause(page);
    const cdp = await page.context().newCDPSession(page);
    const measure = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = (await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6;
      return { heap, ...(await page.evaluate(() => {
        const g = window.tanido;
        const { memory, programs } = g.view.renderer.info;
        return { geometries: memory.geometries, textures: memory.textures, programs: programs.length, nodes: document.querySelectorAll('*').length, listeners: window.live.listeners, wasm: window.live.wasm.reduce((n, m) => n + m.buffer.byteLength, 0) / 1e6, children: g.view.scene.children.length };
      })) };
    };
    const cycle = async () => {
      await page.evaluate(() => (window.tanido.menu.show('pausa', 'Equipo'), window.tanido.menu.key('Enter')));
      await room(page);
      const sounds = await page.evaluate(() => {
        const g = window.tanido;
        const run = (n) => { for (let i = 0; i < n; i++) g.frame(1 / 60 + 1e-9); };
        run(10);
        g.draw();
        window.live.sounds.length = 0;
        g.equipment.key('ArrowDown');
        run(40);
        g.equipment.key('KeyE');
        g.equipment.key('Enter');
        run(90);
        g.draw();
        return window.live.sounds.join(' ');
      });
      const scene = await st(page, '({ n: g.showroom.scene.children.length, hammers: g.showroom.performer.rig.solid.meshes?.hammer?.count ?? 1 })');
      await page.keyboard.press('Escape');
      await advance(page, 2);
      return { sounds, ...scene };
    };
    // Las primeras calientan cachés: programas de la gráfica y código compilado.
    const first = await cycle();
    for (let i = 0; i < 9; i++) await cycle();
    const a = await measure();
    let last;
    for (let i = 0; i < 20; i++) last = await cycle();
    const b = await measure();
    console.log(`    20 aperturas: ${a.heap.toFixed(1)} → ${b.heap.toFixed(1)} MB; geometrías ${a.geometries} → ${b.geometries}; texturas ${a.textures} → ${b.textures}; programas ${a.programs} → ${b.programs}; física ${a.wasm.toFixed(1)} → ${b.wasm.toFixed(1)} MB; sonidos por ciclo: ${last.sounds}`);
    assert.deepEqual({ ...b, heap: 0 }, { ...a, heap: 0 });
    assert.ok(b.heap - a.heap < 1, `la memoria sube ${(b.heap - a.heap).toFixed(1)} MB`);
    assert.deepEqual(last, first, 'ni armas ni sonidos duplicados');
  },

  async menus({ page, shot }) {
    await pick(page, /Controles/);
    await shot('13-controles');
    // Reasignar «Ataque ligero» a J con ratón y teclado de verdad.
    await page.getByRole('button', { name: /Ataque ligero/ }).click();
    await page.waitForFunction(() => window.tanido.input.capturing);
    await page.keyboard.press('KeyJ');
    assert.equal(await st(page, 'g.settings.bindings.light.key'), 'KeyJ');
    // Una tecla ya usada se intercambia, no se duplica.
    await page.getByRole('button', { name: /Ataque pesado/ }).click();
    await page.waitForFunction(() => window.tanido.input.capturing);
    await page.keyboard.press('KeyE');
    assert.equal(await st(page, 'g.settings.bindings.heavy.key'), 'KeyE');
    assert.equal(await st(page, 'g.settings.bindings.launcher.key'), 'Mouse2');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /Lista de golpes/ }).click();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    assert.ok(await page.locator('.lista').evaluate((n) => n.scrollTop) > 0, 'la lista de golpes se desplaza con teclado');
    await shot('14-golpes');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /Opciones/ }).click();
    await page.keyboard.press('ArrowRight'); // Dificultad → Frenesí
    await page.keyboard.press('ArrowDown');
    for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft'); // Sacudida → 0
    await shot('15-opciones');
    assert.equal(await st(page, 'g.settings.shake'), 0);
    assert.equal(await page.locator('.fila.activa .barra i').evaluate((n) => n.offsetWidth), 0, 'la barra refleja el valor');
    assert.equal(await st(page, 'g.sim.director.rules.name'), 'Frenesí');
    // Persiste tras recargar, y la tecla nueva funciona jugando.
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    assert.equal(await st(page, 'g.settings.bindings.light.key'), 'KeyJ');
    assert.equal(await st(page, 'g.camera.shakeScale'), 0);
    await enter(page);
    await page.keyboard.press('KeyJ');
    await advance(page, 2);
    assert.equal(await st(page, 'g.sim.player.attack?.id'), 'l1');
    // Reiniciar la sala desde la pausa.
    await page.evaluate(() => {
      window.tanido.manual = false;
      window.tanido.sim.player.hp = 40;
    });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.tanido.menu.open);
    await page.getByRole('button', { name: /Reiniciar la sala/ }).click();
    await page.waitForFunction(() => window.tanido.sim.player.hp === 100 && !window.tanido.menu.open);
  },
};

const wanted = process.argv.slice(2);
const names = Object.keys(cases).filter((n) => !wanted.length || wanted.includes(n));
let failed = 0;
// De tres en tres: independientes entre sí, y el dibujo por software ya ocupa varios núcleos.
const queue = [...names];
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let n = queue.shift(); n; n = queue.shift()) {
      const g = await launch({ width: 960, height: 540 });
      try {
        await cases[n](g);
        assert.deepEqual(g.errors, [], 'errores en consola');
        console.log(`  ✓ ${n}`);
      } catch (e) {
        failed++;
        console.log(`  ✗ ${n}: ${e.message}`);
        await g.shot(`error-${n}`).catch(() => {});
      } finally {
        await g.close();
      }
    }
  }),
);
console.log(failed ? `${failed} fallos` : 'Todo correcto. Capturas en e2e/out/');
process.exit(failed ? 1 : 0);
