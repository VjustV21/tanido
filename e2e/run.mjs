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
/** Abre el selector desde el inicio, con las caras a la vista. */
const faces = async (page) => {
  await page.waitForFunction(() => window.tanido.foyer);
  await pick(page, /^Personajes/);
  assert.ok(await st(page, 'g.selector.open && g.selector.phase === "elegir"'));
  await advance(page, 25);
};
/** Y hasta el equipo de quien esté señalado. */
const kit = async (page) => {
  await faces(page);
  await page.keyboard.press('Enter');
  assert.equal(await st(page, 'g.selector.phase'), 'equipo');
  await advance(page, 25);
};
const LEAD = 'g.foyer.lead.performer';
const focused = (page) => page.locator('#personajes .linea.activa .nombre').textContent();
/** Toca los movimientos de la lista uno a uno y dice qué ataques han salido. */
const playAll = (page) => page.evaluate(() => {
  const g = window.tanido;
  const p = g.foyer.lead.sim.player;
  return [...document.querySelectorAll('.mov')].map((row, i) => {
    if (i) g.selector.key('ArrowDown');
    if (document.querySelectorAll('.mov.activa').length !== 1) throw new Error('el foco se ha perdido');
    g.selector.key('Enter');
    const ids = [];
    let { attackSerial } = p;
    let n = 0;
    for (; g.foyer.busy && n < 900; n++) {
      g.frame(1 / 60 + 1e-9);
      if (p.attackSerial !== attackSerial) ids.push(p.attack.id);
      ({ attackSerial } = p);
    }
    for (let k = 0; k < 30; k++) g.frame(1 / 60 + 1e-9);
    const rest = p.state === 'suelo' && Math.hypot(p.pos.x, p.pos.z) < 0.5 && !document.querySelector('.sonando');
    // Lo que se gana en un capítulo está en la lista, pero sin ganarlo no se toca.
    if (row.classList.contains('cerrado')) return ids.length ? `${row.textContent}: bloqueado y suena` : null;
    return `${row.querySelector('.nombre').textContent}: ${ids.join(' ')}${rest ? '' : ' (no vuelve al reposo)'}`;
  }).filter((x) => x !== null);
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
/** Prepara la página para medir memoria, sonidos y todo lo que podría acumularse. */
const meter = async (page) => {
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
  await page.waitForFunction(() => window.tanido?.foyer);
  await manual(page);
  await page.evaluate(() => {
    const { audio } = window.tanido;
    const play = audio.play.bind(audio);
    audio.play = (name, o) => (window.live.sounds.push(name), play(name, o));
  });
  const cdp = await page.context().newCDPSession(page);
  const measure = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const heap = (await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6;
    return { heap, ...(await page.evaluate(() => {
      const g = window.tanido;
      const { memory, programs } = g.view.renderer.info;
      return { geometries: memory.geometries, textures: memory.textures, programs: programs.length, nodes: document.querySelectorAll('*').length, listeners: window.live.listeners, wasm: window.live.wasm.reduce((n, m) => n + m.buffer.byteLength, 0) / 1e6, children: g.foyer.scene.children.length };
    })) };
  };
  return measure;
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
  const [first, second] = { tanedora: ['badajo', 'cuerdas'], yugen: ['meridiana', 'vigilia'], mario: ['barra', 'trigo'], pano: ['pala', 'manos'], ina: ['penultima', 'ultima'] }[id];
  // Está justo al lado en el selector: encima, salvo para la primera.
  const other = { tanedora: 'yugen', yugen: 'tanedora', mario: 'yugen', pano: 'mario', ina: 'pano' }[id];
  const saved = { chosen: other, games: { [other]: { weapon: { tanedora: 'cuerdas', yugen: 'vigilia', mario: 'trigo', pano: 'manos', ina: 'ultima' }[other] } } };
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
  await press(id === 'tanedora' ? 'up' : 'down');
  assert.equal(await page.locator('#personajes .cara.activa').count(), 1, 'foco visible');
  assert.match(await page.locator('#personajes .carta').textContent(), /Sin partida empezada/);
  await advance(page, 60);
  await press('ok');
  await advance(page, 40);
  assert.equal(await focused(page), 'Nueva partida', 'sin partida, el foco empieza en la nueva');
  await press('back');
  await press('back');
  assert.equal(await st(page, '!g.selector.open && g.who.def.id'), id);
  await advance(page, 40);
  assert.equal(await st(page, 'g.foyer.shown'), id, 'sale en la portada');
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
  // En la pausa ya no hay Equipo.
  if (usePad) await press('start');
  if (!(await st(page, 'g.menu.open'))) await pause(page);
  await advance(page, 3);
  assert.equal((await page.locator('.fila').allTextContents()).some((t) => /Equipo|Personajes/.test(t)), false);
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
  // Salir y empezar con la otra arma.
  await pause(page);
  while (!/Salir al inicio/.test(await line())) await press('down');
  await press('ok');
  await page.evaluate(() => window.tanido.ready);
  await advance(page, 5);
  while (!/^Personajes/.test(await line())) await press('down');
  await press('ok');
  await press('ok');
  await advance(page, 20);
  while ((await focused(page)) !== (await st(page, `(document.querySelectorAll('.linea.arma .nombre')[1].textContent)`))) await press('down');
  await until(page, `${LEAD}.rig.weapon === '${second}'`, 60);
  await press('ok');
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
    // Lo que quedó a medias al recargar se cuenta antes que nada.
    if (await st(page, 'g.summary.open')) await summed(page, 'Resumen de la partida', 'inicio');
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
  await summed(page, 'Mundo completado', 'final');
  await shot(`region-${id}-final`);
  await pick(page, /Seguir por el barrio/);
  await page.evaluate(() => window.tanido.ready);
  await play('salida');
  const { caida } = (await saveOf(page, id)).regions;
  assert.deepEqual([caida.done, caida.boss, caida.cleared.length], [true, 3, 6]);
  await load();
  assert.match(await page.locator('.fila.activa').textContent(), /Continuar.*terminada/);
  console.log(`    ${id}: ${seconds} s de juego, ${caida.deaths} muertes, caídas: ${fell.join(', ') || 'ninguna'}`);
  assert.deepEqual(errors, []);
};
/** El resumen de una sesión de historia: ya está cobrada; una pulsación lo completa y otra sigue. */
const summed = async (page, title, next) => {
  await page.evaluate(() => window.tanido.ready);
  await until(page, 'g.summary.open', 5);
  assert.equal(await page.locator('.resumen h2').textContent(), title);
  assert.deepEqual(await st(page, '[g.ledger.paid.includes(g.ledger.open.session.id), g.ledger.open.session.mode]'), [true, 'mundo']);
  if (next === 'final') console.log(`    ${await page.locator('.resumen .hoja').evaluate((n) => [...n.querySelectorAll('.renglon, .datos > div, .suma')].map((r) => r.textContent).join(' | '))}`);
  await page.keyboard.press('Enter');
  assert.deepEqual(await st(page, '[g.summary.open, g.summary.busy]'), [true, false]);
  await page.keyboard.press('Enter');
  await advance(page, 2);
  assert.deepEqual(await st(page, '[g.summary.open, g.menu.open, g.menu.page, g.ledger.open]'), [false, true, next, null]);
};
/** La Colmena entera, desde el final de La Caída y con una recarga a mitad. */
const HIVE_TOURS = [
  [['muelle', 'mechas', 'oeste', 'celda'], ['pared', 'obrador', 'atajoNorte', 'puerta', 'esteDesdeElPie', 'atajoEste', 'puerta', 'jefa']],
  [['muelle', 'este'], ['gancho', 'obrador', 'atajoNorte', 'puerta', 'oesteDesdeElPie', 'atajoOeste', 'puerta', 'jefa']],
];
const fullHive = (id, tour) => async ({ page, shot, errors }) => {
  const caida = { checkpoint: 'cima', cleared: ['patio', 'plaza', 'cera', 'telas', 'atrio'], rung: ['gradas', 'oeste', 'este'], echoes: [], learned: [], boss: 3, done: true, time: 700, deaths: 0 };
  await page.evaluate((v) => (localStorage.clear(), localStorage.setItem('tanido.partidas.v2', JSON.stringify(v))), { chosen: id, games: { [id]: { weapon: { tanedora: 'badajo', yugen: 'meridiana', mario: 'barra', pano: 'pala', ina: 'penultima' }[id], regions: { caida } } } });
  const load = async () => {
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    await manual(page);
    // Lo que quedó a medias al recargar se cuenta antes que nada.
    if (await st(page, 'g.summary.open')) await summed(page, 'Resumen de la partida', 'inicio');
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
  await summed(page, 'Mundo completado', 'final');
  await shot(`colmena-${id}-final`);
  const { colmena } = (await saveOf(page, id)).regions;
  assert.deepEqual([colmena.done, colmena.boss, ['velas', 'panal', 'obrador'].every((c) => colmena.rung.includes(c))], [true, 3, true]);
  console.log(`    ${id}: ${seconds} s de juego, ${colmena.deaths} muertes, caídas: ${fell.join(', ') || 'ninguna'}`);
  assert.deepEqual(errors, []);
};
const pilotCode = build({ configFile: false, logLevel: 'error', build: { write: false, target: 'es2022', minify: false, lib: { entry: new URL('./pilot.ts', import.meta.url).pathname, formats: ['es'] } } }).then((r) => `${[r].flat()[0].output[0].code}\nwindow.leg = leg;`);

/**
 * Un capítulo de personaje entero, con mando: se entra desde su fila del menú, se saltan los diálogos,
 * se muere, se sale a mitad, se vuelve, se termina, se cobra el premio y se repite. La historia no se toca.
 */
/** `half`: 1, hasta la puerta del jefe; un objeto, desde ahí con ese progreso. Las dos mitades se pueden correr a la vez. */
const fullChapter = (id, who, first, rest, fight, again, half = 0) => async ({ page, shot, errors }) => {
  const caida = { checkpoint: 'cima', cleared: ['patio', 'plaza', 'cera', 'telas', 'atrio'], rung: ['gradas', 'oeste', 'este'], echoes: [], learned: [], boss: 3, done: true, time: 700, deaths: 0 };
  const weapon = { tanedora: 'badajo', yugen: 'meridiana', mario: 'barra', pano: 'pala', ina: 'penultima' }[who];
  const story = { caida, colmena: { ...caida, checkpoint: 'postigo', cleared: [], rung: [], boss: 0, done: false, time: 40 } };
  await page.evaluate((v) => (localStorage.clear(), localStorage.setItem('tanido.partidas.v2', JSON.stringify(v))), { chosen: who, games: { [who]: { weapon, last: 'caida', regions: story, ...(half && half !== 1 && { chapters: { [id]: { echoes: [], learned: [], boss: 0, done: false, time: 300, deaths: 0, ...half } } }) } } });
  let press;
  const load = async () => {
    await page.reload();
    await page.waitForFunction(() => window.tanido?.foyer);
    await manual(page);
    press = await hands(page, true);
    if (await st(page, 'g.summary.open')) await summed(page, 'Resumen de la partida', 'inicio');
    await page.addScriptTag({ content: await pilotCode, type: 'module' });
    await page.waitForFunction(() => window.leg);
  };
  const line = () => page.locator('.fila.activa').textContent();
  const choose = async (name) => {
    for (let i = 0; !name.test(await line()); i++) {
      assert.ok(i < 16, `no está en el menú: ${name}`);
      await press('down');
    }
    await press('ok');
    await page.evaluate(() => window.tanido.ready);
  };
  const travel = async () => {
    await press('right');
    for (let i = 0; (await st(page, 'g.menu.spotted')) !== id; i++) {
      assert.ok(i < 5, `no está el capítulo ${id}`);
      await press('down');
    }
    await press('ok');
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 2);
  };
  let seconds = 0;
  const fell = [];
  const play = async (legs) => {
    for (const name of legs) {
      const r = await page.evaluate((n) => { const r = window.leg(window.tanido, n); window.tanido.draw(); return r; }, name);
      seconds += r.seconds;
      fell.push(...r.fell);
      await shot(`capitulo-${id}-${name}`);
    }
  };
  await load();
  await travel();
  if (!half || half === 1) {
  assert.deepEqual(await st(page, '[g.level, g.talk.open]'), [id, true], 'entra hablando');
  // Un renglón con A y lo demás de golpe con B.
  const said = await page.locator('.charla p').textContent();
  await advance(page, 25);
  await press('ok');
  assert.notEqual(await page.locator('.charla p').textContent(), said);
  await advance(page, 25);
  await press('back');
  await advance(page, 2);
  assert.equal(await st(page, 'g.talk.open'), false);
  await play(first);
  const before = await saveOf(page, who);
  assert.deepEqual(before.regions, story, 'la historia queda como estaba');
  // Salir a mitad, recargar y volver: sigue donde estaba.
  await pause(page);
  await advance(page, 2);
  await choose(/^Salir al inicio/);
  await advance(page, 5);
  assert.deepEqual(await st(page, '[g.menu.page, g.menu.spotted]'), ['inicio', id], 'al salir, el foco se queda en él');
  await load();
  await travel();
  assert.deepEqual(await st(page, '[...g.sim.region.progress.cleared].sort()'), [...before.chapters[id].cleared].sort(), 'lo vencido no vuelve');
  assert.equal(await st(page, 'g.sim.region.checkpoint.id'), before.chapters[id].checkpoint);
  await play(rest.slice(0, rest.indexOf(fight)));
  }
  if (half === 1) {
    console.log(`    ${id}, primera mitad: ${seconds} s de juego, caídas: ${fell.join(', ') || 'ninguna'}`);
    return assert.deepEqual(errors, []);
  }
  const i = rest.indexOf(fight);
  // Morir: se vuelve al último punto con todo lo hecho.
  const deaths = await st(page, 'g.sim.region.progress.deaths');
  await page.evaluate(() => { const { sim } = window.tanido; const { player: p } = sim; const e = sim.spawn('pabilo', { ...p.pos }, 0); p.hp = 1; p.receive(e, 50, 3, false); e.hp = 0; e.die(0); });
  await until(page, `(g.talk.open && (g.talk.age = 1, g.talk.skip())), g.sim.region.progress.deaths === ${deaths + 1}`, 700);
  await until(page, '(g.talk.open && (g.talk.age = 1, g.talk.skip())), g.sim.player.alive && g.sim.player.grounded', 700);
  await play(rest.slice(i));
  await until(page, '(g.talk.open && (g.talk.age = 1, g.talk.skip())), g.menu.open || g.summary.open', 1500);
  await advance(page, 5);
  assert.equal(await st(page, 'g.menu.page'), 'capitulo');
  await shot(`capitulo-${id}-final`);
  let s = await saveOf(page, who);
  assert.deepEqual([s.chapters[id].done, s.won, s.regions], [true, [id], story]);
  assert.equal(await st(page, `g.ledger.owned.some((o) => o.endsWith('-${id}'))`), true, 'el aspecto es suyo');
  assert.ok(s.marks[id].best > 60, 'queda el tiempo');
  console.log(`    ${id}: marca ${JSON.stringify({ ...s.marks[id], sheet: undefined })}`);
  const { deaths: died } = s.chapters[id];
  // Repetirlo: de cero, sin perder el premio.
  await choose(again);
  await advance(page, 3);
  s = await saveOf(page, who);
  assert.deepEqual([s.chapters[id].done, s.chapters[id].cleared, s.won], [false, [], [id]]);
  assert.equal(await st(page, 'g.talk.open'), true, 'y vuelve a contarse');
  assert.equal(await st(page, 'g.sim.learned.size'), 1, 'lo aprendido vale desde el principio');
  await play(first.slice(0, 1));
  console.log(`    ${id}: ${seconds} s de juego, ${died} muertes, caídas: ${fell.join(', ') || 'ninguna'}`);
  assert.deepEqual(errors, []);
};

/** La lista de caras, entera: bajar hasta la última, elegirla, jugar, volver y subir hasta la primera. */
const roster = (usePad) => async ({ page, shot, errors }) => {
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.tanido?.foyer);
  await manual(page);
  const press = await hands(page, usePad);
  const line = () => page.locator('.fila.activa').textContent();
  const open = async () => {
    while (!/^Personajes/.test(await line())) await press('down');
    await press('ok');
    await advance(page, 25);
  };
  await open();
  const names = await page.locator('.cara .nombre').allTextContents();
  assert.deepEqual(names, await st(page, 'g.foyer.actors.map((a) => a.who.def.name)'), 'salen todos los de los datos');
  assert.deepEqual(names, ['La Tañedora', 'Yugen', 'Mario', 'Pano', 'Ina']);
  /** Quién está señalado, si todo es suyo, qué caras se ven enteras dentro del borde y qué flechas. */
  const state = () => page.evaluate(() => {
    const { foyer: f, selector: s } = window.tanido;
    const on = document.querySelector('.cara.activa');
    const { who } = f.lead;
    const name = (n) => n.querySelector('.nombre').textContent;
    const edge = document.querySelector('.ventana').getBoundingClientRect();
    const out = document.querySelector('#personajes .mandos').getBoundingClientRect().top;
    const faces = [...document.querySelectorAll('.cara')].filter((n) => getComputedStyle(n).visibility !== 'hidden');
    const box = (n) => { const [a, b] = [n.getBoundingClientRect(), n.querySelector('img').getBoundingClientRect()]; return [Math.min(a.top, b.top), a.bottom]; };
    return {
      now: name(on),
      same: document.querySelector('.carta h2').textContent === name(on) && who.def.name === name(on)
        && f.actors.filter((a) => a.performer.group.visible).map((a) => a.who.def.id).join() === who.def.id
        && getComputedStyle(document.querySelector('#personajes')).getPropertyValue('--acento') === who.accent.base
        && on.style.getPropertyValue('--suyo') === who.accent.base,
      seen: faces.map(name),
      whole: faces.every((n) => { const [a, b] = box(n); return a >= edge.top - 1 && b <= edge.bottom + 1; }) && edge.bottom < out,
      big: faces.every((n) => n === on || n.getBoundingClientRect().height < on.getBoundingClientRect().height * 0.85),
      more: [...document.querySelectorAll('.mas')].map((n) => n.classList.contains('hay')),
      still: !s.wheel.moving,
    };
  });
  const check = async (i, top, how) => assert.deepEqual(await state(), { now: names[i], same: true, seen: names.slice(top, top + 4), whole: true, big: true, more: [top > 0, top + 4 < names.length], still: true }, `${how}: ${names[i]}`);
  await check(0, 0, 'al abrir');
  if (!usePad) await shot('37-lista-arriba');
  const picks = await page.evaluateHandle(() => {
    const f = window.tanido.foyer, pick = f.pick.bind(f), log = { n: 0 };
    f.pick = (...a) => (log.n++, pick(...a));
    return log;
  });
  const picked = () => picks.evaluate((l) => { const { n } = l; l.n = 0; return n; });
  // Despacio, con dos pulsaciones de más: se queda en la última.
  for (let i = 1; i <= 6; i++) {
    await press('down');
    await advance(page, 14);
    await check(Math.min(4, i), i < 4 ? 0 : 1, 'bajando');
  }
  if (!usePad) await shot('38-lista-ina');
  assert.equal(await picked(), 4, 'en el extremo no pasa nada');
  for (let i = 3; i >= -1; i--) {
    await press('up');
    await advance(page, 14);
    await check(Math.max(0, i), i > 0 ? 1 : 0, 'subiendo');
  }
  await picked();
  // Mientras corre, la que sale se corta en el borde: nunca pisa ni las flechas ni las ayudas.
  for (let i = 0; i < 3; i++) await press('down');
  await advance(page, 14);
  await press('down');
  assert.ok(await page.evaluate(() => {
    const v = document.querySelector('.ventana');
    const [r, foot] = [v.getBoundingClientRect(), document.querySelector('#personajes .mandos').getBoundingClientRect()];
    return getComputedStyle(v).overflow === 'hidden' && r.top > 0 && r.bottom < foot.top;
  }));
  await advance(page, 14);
  await check(4, 1, 'deprisa');
  if (!usePad) {
    // Mantenida, sube hasta arriba y solo monta a la que para durante la espera y a la última.
    await picked();
    await page.keyboard.down('ArrowUp');
    await advance(page, 90);
    await page.keyboard.up('ArrowUp');
    await advance(page, 14);
    await check(0, 0, 'mantenida');
    assert.equal(await picked(), 2);
    // Un clic señala, también dos más allá.
    await page.locator('.cara').nth(3).click();
    await advance(page, 18);
    await check(3, 0, 'clic');
    const ms = await page.evaluate(() => {
      const g = window.tanido, n = 120, t = performance.now();
      for (let i = 0; i < n; i++) {
        if (i % 7 === 0) g.selector.key(i % 56 < 28 ? 'ArrowUp' : 'ArrowDown');
        g.frame(1 / 60 + 1e-9);
        document.querySelector('.cara.activa').getBoundingClientRect();
      }
      return (performance.now() - t) / n;
    });
    console.log(`    un cuadro con la lista en marcha: ${ms.toFixed(2)} ms`);
    assert.ok(ms < 6);
    for (let i = 0; i < 4; i++) await press('up');
    await advance(page, 14);
    // Confirmar en marcha vale la cara a la que va.
    for (let i = 0; i < 4; i++) await press('down');
  }
  await press('ok');
  assert.deepEqual([await page.locator('.plan h2').textContent(), await st(page, 'g.foyer.lead.who.def.name')], ['Ina', 'Ina']);
  assert.deepEqual(await page.locator('.linea.arma .nombre').allTextContents(), ['Penúltima', 'Última', 'Frenetismo']);
  await advance(page, 30);
  await press('back');
  await advance(page, 20);
  await check(4, 1, 'de vuelta del equipo');
  await press('ok');
  await advance(page, 5);
  assert.equal(await focused(page), 'Nueva partida');
  await press('ok');
  await page.evaluate(() => window.tanido.ready);
  await advance(page, 30);
  assert.deepEqual(await st(page, '[g.menu.open, g.level, g.who.def.id, g.sim.player.weapon]'), [false, 'caida', 'ina', 'penultima'], 'empieza partida');
  if (usePad) await press('start');
  if (!(await st(page, 'g.menu.open'))) await pause(page);
  await advance(page, 3);
  while (!/Salir al inicio/.test(await line())) await press('down');
  await press('ok');
  await page.evaluate(() => window.tanido.ready);
  await page.waitForFunction(() => window.tanido.foyer);
  await advance(page, 5);
  await open();
  await check(4, 1, 'de vuelta de la partida');
  for (let i = 0; i < 4; i++) await press('up');
  await advance(page, 16);
  await check(0, 0, 'arriba otra vez');
  assert.deepEqual(errors, []);
};

/** Un arma en plena pelea, con el sonido de verdad. `ids`: sus ataques; el cuarto, un remate. */
const loudCase = (who, weapon, ids, pair, memory = false) => async ({ page }) => {
    // Con el sonido de verdad y en tiempo real, sin dibujar: uno contra veinte, a todo volumen.
    await page.evaluate(([w, a]) => localStorage.setItem('tanido.partidas.v2', JSON.stringify({ chosen: w, games: { [w]: { weapon: a } } })), [who, weapon]);
    await page.reload();
    await page.waitForFunction(() => window.tanido?.foyer);
    await enter(page, 'g.sim.debug.invincible = true; g.settings.volume = g.settings.fx = g.settings.music = g.settings.ambient = 1; g.applySettings(); g.sim.player.respawnAt(0, 0.05, 6, Math.PI);');
    await page.evaluate(() => window.tanido.audio.ctx.resume());
    await page.waitForFunction(() => window.tanido.audio.todo.length === 0 && window.tanido.audio.sheets.size > 60, null, { timeout: 30000 });
    const sheets = await st(page, 'g.audio.sheets.size');
    const r = await page.evaluate(async (ids) => {
      const g = window.tanido;
      const { audio: a, sim } = g;
      const { player: p } = sim;
      const wait = (ms) => new Promise((k) => setTimeout(k, ms));
      // Lo que cuesta el sonido en cada cuadro, medido en sus propias entradas.
      let spent = 0;
      for (const k of ['onEvent', 'flush', 'step', 'setCombat']) {
        const own = a[k].bind(a);
        a[k] = (...x) => { const t = performance.now(); own(...x); spent += performance.now() - t; };
      }
      const probe = (node) => { const n = a.ctx.createAnalyser(); n.fftSize = 2048; node.connect(n); return n; };
      const [out, fx, music] = [probe(a.out), probe(a.room), probe(a.ducker)];
      const buf = new Float32Array(2048);
      const rms = (n) => (n.getFloatTimeDomainData(buf), Math.sqrt(buf.reduce((k, v) => k + v * v, 0) / buf.length));
      sim.callEnemies(20);
      const m = { peak: 0, hot: 0, n: 0, voices: 0, hits: 0, frames: [], sound: [] };
      const go = (id) => {
        sim.events.length = 0;
        p.fsm.go('suelo');
        p.startAttack(id);
        for (const e of sim.events) a.onEvent(e);
      };
      const play = async (n, each) => {
        for (let i = 0; i < n; i++) {
          if (i % each === 0) go(ids[(i / each) % ids.length]);
          const t = performance.now();
          spent = 0;
          g.frame(1 / 60 + 1e-9);
          m.frames.push(performance.now() - t);
          m.sound.push(spent);
          m.hits += sim.events.filter((e) => e.type === 'hit').length;
          m.voices = Math.max(m.voices, a.voices);
          out.getFloatTimeDomainData(buf);
          for (const v of buf) { const x = Math.abs(v); m.peak = Math.max(m.peak, x); m.hot += x > 0.97; m.n++; }
          await wait(8);
        }
      };
      await play(300, 34);
      sim.repique.charge = 1;
      sim.events.length = 0;
      p.fsm.go('suelo');
      sim.toggleRepique();
      for (const e of sim.events) a.onEvent(e);
      await play(260, 30);
      const loud = rms(fx);
      const cost = (list) => list.slice().sort((x, y) => x - y)[Math.floor(list.length * 0.95)];
      const [busy, own] = [cost(m.frames), cost(m.sound)];
      const keep = { ...m };
      // Pausa en mitad de un remate.
      go(ids[3]);
      for (let i = 0; i < 40; i++) { g.frame(1 / 60 + 1e-9); await wait(12); }
      const before = rms(fx);
      g.manual = false; g.pause(); g.manual = true;
      const left = a.voices;
      await wait(260);
      return { ...keep, frames: 0, sound: 0, own, loud, before, left, after: rms(fx), busy, sheets: a.sheets.size, music: rms(music) };
    }, ids);
    console.log(`    ${who}, ${weapon}: pico ${r.peak.toFixed(3)}, cerca del techo ${(100 * r.hot / r.n).toFixed(3)} %, ${r.hits} golpes, voces ${r.voices}; cuadro (p95) ${r.busy.toFixed(2)} ms; el sonido, ${r.own.toFixed(2)}; pausa ${r.before.toFixed(4)} → ${r.after.toFixed(6)}`);
    assert.ok(r.hits > 20 && r.peak > 0.2, 'suena');
    assert.ok(r.peak < 0.995 && r.hot / r.n < 0.001, 'no satura');
    assert.ok(r.voices <= 36);
    assert.ok(r.busy < 8 && r.own < 1.2, 'no quita cuadros');
    assert.ok(r.left === 0 && r.after < 1e-4, 'en pausa calla');
    assert.equal(r.sheets, sheets, 'las versiones se hacen una vez');
    if (!memory) return;
    // Memoria: nodos de audio y montón, antes y después de cien golpes más.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const weigh = async () => {
      await page.waitForTimeout(3200);
      for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage');
      const { metrics } = await cdp.send('Performance.getMetrics');
      const of = (k) => metrics.find((x) => x.name === k).value;
      return { nodes: of('AudioHandlers'), mb: of('JSHeapUsedSize') / 1e6 };
    };
    const many = () => page.evaluate(async (ws) => {
      const { audio: a } = window.tanido;
      for (let i = 0; i < 100; i++) {
        a.rehearse(ws[i % ws.length], { force: ['ligero', 'pesado', 'remate'][i % 4 % 3] }, 'cera');
        await new Promise((k) => setTimeout(k, 30));
      }
      a.hush();
    }, pair);
    // La primera ronda calienta; si algo se quedara, cada ronda sumaría lo suyo.
    const seen = [];
    for (let i = 0; i < 3; i++) {
      await many();
      seen.push(await weigh());
    }
    const [one, , last] = seen;
    console.log(`    nodos de audio ${seen.map((x) => x.nodes).join(' → ')}, montón ${seen.map((x) => x.mb.toFixed(1)).join(' → ')} MB`);
    assert.ok(last.nodes <= one.nodes + 16 && last.mb < one.mb + 1.5, 'la memoria no sube');
  };


const cases = {
  sonido: loudCase('pano', 'pala', ['p1', 'p2', 'p3', 'p4', 'plh', 'ph3', 'pcontra', 'plaunch', 'ph1'], ['pala', 'manos', 'oso'], true),
  sonidoManos: loudCase('pano', 'manos', ['n1', 'n2', 'n3', 'n4', 'ncontra', 'nlaunch'], ['manos']),
  sonidoBadajo: loudCase('tanedora', 'badajo', ['l1', 'l2', 'l3', 'l4', 'llh', 'lllh', 'h3', 'contra', 'launcher'], ['badajo', 'cuerdas'], true),
  sonidoCuerdas: loudCase('tanedora', 'cuerdas', ['c1', 'c2', 'c3', 'c4', 'cllh', 'ch3', 'ccontra', 'claunch'], ['cuerdas']),
  sonidoMeridiana: loudCase('yugen', 'meridiana', ['m1', 'm2', 'm3', 'm4', 'mllh', 'mh3', 'mcontra', 'mlaunch'], ['meridiana', 'vigilia'], true),
  sonidoVigilia: loudCase('yugen', 'vigilia', ['v1', 'v2', 'v3', 'v4', 'vllh', 'vh2', 'vcontra', 'vlaunch'], ['vigilia']),
  sonidoBarra: loudCase('mario', 'barra', ['b1', 'b2', 'b3', 'b4', 'bllh', 'bh3', 'bcontra', 'blaunch'], ['barra', 'trigo'], true),
  sonidoTrigo: loudCase('mario', 'trigo', ['t1', 't2', 't3', 't4', 'th2', 'tllh', 'tcontra', 'tlaunch'], ['trigo']),
  sonidoPenultima: loudCase('ina', 'penultima', ['k1', 'k2', 'kraf', 'k3', 'klh', 'kh1', 'kcontra', 'klaunch'], ['penultima', 'ultima'], true),
  sonidoUltima: loudCase('ina', 'ultima', ['r1', 'r2', 'rh1', 'r6', 'rfan', 'rcontra', 'rlaunch'], ['ultima']),
  async salaSonido({ page }) {
    await enter(page, 'g.sim.debug.invincible = true;');
    await page.keyboard.press('F1');
    await page.keyboard.press('KeyU');
    await page.evaluate(() => window.tanido.audio.ctx.resume());
    const tick = await st(page, 'g.sim.tick');
    await advance(page, 5);
    assert.equal(await st(page, 'g.sim.tick'), tick, 'el juego espera quieto');
    const box = await page.locator('.sala-sonido').boundingBox();
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 960 && box.y + box.height <= 540);
    const r = await page.evaluate(async () => {
      const { audio: a } = window.tanido;
      const all = [...document.querySelectorAll('.sala-sonido .grupo button')];
      const mute = [];
      for (const b of all) {
        a.reset();
        b.click();
        // Los que van en fila empiezan un instante después.
        await new Promise((k) => setTimeout(k, 4));
        if (!a.voices) mute.push(b.textContent);
        if (/fila|seguidas/.test(b.textContent)) [...document.querySelectorAll('.mandos-sonido button')].at(-1).click();
      }
      return { n: all.length, mute, wide: document.querySelector('.sala-sonido .cuerpo').scrollWidth <= document.querySelector('.sala-sonido .cuerpo').clientWidth };
    });
    assert.ok(r.n > 130, `${r.n} botones`);
    assert.deepEqual(r.mute, [], 'todos suenan');
    assert.ok(r.wide);
    await page.locator('.sala-sonido select').first().selectOption('escudo');
    await page.locator('.sala-sonido input').check();
    assert.ok(await st(page, 'g.audio.layers.filter(Boolean).length') > 2, 'con música');
    await page.keyboard.press('KeyU');
    await advance(page, 5);
    assert.ok(await st(page, 'g.sim.tick') > tick, 'al cerrar sigue');
    assert.equal(await st(page, 'g.audio.rehearsal'), false);
  },
  regionTanedora: fullRegion('tanedora'),
  regionYugen: fullRegion('yugen'),
  regionMario: fullRegion('mario'),
  regionPano: fullRegion('pano'),
  regionIna: fullRegion('ina'),

  capituloMario: fullChapter('tejados', 'mario', ['gateras', 'palomar', 'tejados'], ['contrapesos', 'toldos', 'mercado', 'palacio', 'jefa'], 'jefa', /^Volver a buscar/),
  capituloPanoA: fullChapter('mina', 'pano', ['entrada', 'pozo'], ['vias', 'lago', 'huida', 'jefe'], 'jefe', null, 1),
  capituloPanoB: fullChapter('mina', 'pano', ['entrada'], ['jefe'], 'jefe', /^Volver a bajar/, { checkpoint: 'refugio', cleared: ['entrada', 'pozo', 'vias', 'lago'], rung: ['primera', 'telmo', 'vias', 'bruna', 'huida', 'carrera', 'nico'] }),
  capituloPano: fullChapter('mina', 'pano', ['entrada', 'pozo'], ['vias', 'lago', 'huida', 'jefe'], 'jefe', /^Volver a bajar/),
  capituloYugenA: fullChapter('teatro', 'yugen', ['vestibulo', 'ensayo'], ['telar', 'mar', 'bosque', 'jefe'], 'jefe', null, 1),
  capituloYugenB: fullChapter('teatro', 'yugen', ['vestibulo'], ['jefe'], 'jefe', /^Volver a pedir/, { checkpoint: 'camerino', cleared: ['ensayo', 'telar', 'bosque'], rung: ['lampara1', 'lampara2', 'llave1', 'llave2', 'llave3'] }),
  capituloYugen: fullChapter('teatro', 'yugen', ['vestibulo', 'ensayo'], ['telar', 'mar', 'bosque', 'jefe'], 'jefe', /^Volver a pedir/),
  capituloInaA: fullChapter('ronda', 'ina', ['calle', 'canal'], ['azotea', 'casino', 'hotel', 'jefe'], 'jefe', null, 1),
  capituloInaB: fullChapter('ronda', 'ina', ['calle'], ['jefe'], 'jefe', /^Volver a jugar/, { checkpoint: 'plaza', cleared: ['sereno', 'canal', 'casino', 'hotel', 'azotea'], rung: [] }),
  capituloIna: fullChapter('ronda', 'ina', ['calle', 'canal'], ['azotea', 'casino', 'hotel', 'jefe'], 'jefe', /^Volver a jugar/),
  capituloTanedoraA: fullChapter('grieta', 'tanedora', ['calle', 'torre', 'esquirlas'], ['badajos', 'aire', 'campanario', 'tejas', 'jefe'], 'jefe', null, 1),
  capituloTanedoraB: fullChapter('grieta', 'tanedora', ['calle'], ['jefe'], 'jefe', /^Volver a aquella/, { checkpoint: 'labio', cleared: ['esquirlas', 'campanario'], rung: [] }),
  capituloTanedora: fullChapter('grieta', 'tanedora', ['calle', 'torre', 'esquirlas'], ['badajos', 'aire', 'campanario', 'tejas', 'jefe'], 'jefe', /^Volver a aquella/),
  colmenaTanedora: fullHive('tanedora', 0),
  colmenaYugen: fullHive('yugen', 1),
  colmenaMario: fullHive('mario', 0),
  colmenaPano: fullHive('pano', 1),
  colmenaIna: fullHive('ina', 0),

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
    await summed(page, 'Mundo completado', 'final');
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

  async sinCampana({ page, shot, errors }) {
    // El modo entero con mando: entrar, pelear, elegir carta, cambiar de arena, pausar y terminar. Sin tocar la historia.
    await page.evaluate(() => localStorage.removeItem('tanido.partidas.v2'));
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
    };
    /** Vence lo que quede de la oleada y espera a la carta. */
    const beat = () => page.evaluate(() => {
      const g = window.tanido;
      for (let i = 0; i < 1500 && !g.cards.open; i++) {
        for (const e of g.sim.enemies) if (e.alive && !g.sim.endless.boss) e.die(0);
        const { boss } = g.sim.endless;
        if (boss) ((boss.hp = 0), boss.die(0));
        g.frame(1 / 60 + 1e-9);
      }
      g.draw();
      return g.cards.open;
    });
    await choose(/Sin Campana/);
    await choose(/Entrar/);
    await advance(page, 10);
    assert.deepEqual(await st(page, '[g.level, g.menu.open, g.sim.endless.phase]'), ['brocal', false, 'calma']);
    assert.ok(await beat(), 'llega la carta');
    assert.equal(await page.locator('.naipe').count(), 3);
    assert.equal(await st(page, 'g.input.enabled'), false);
    const tick = await st(page, 'g.sim.tick');
    await advance(page, 40);
    assert.equal(await st(page, 'g.sim.tick'), tick, 'con las cartas a la vista no pasa el tiempo');
    await press('right');
    await shot('sin-campana-cartas');
    const offer = await st(page, 'g.sim.endless.offer[2]');
    await press('ok');
    await advance(page, 5);
    assert.deepEqual(await st(page, '[Object.keys(g.sim.endless.state.boons), g.cards.open, g.input.enabled]'), [[offer], false, true]);
    // De la décima a la undécima se cambia de arena con todo puesto.
    await page.evaluate(() => { const r = window.tanido.sim.endless; r.state.wave = 9; });
    assert.ok(await beat());
    await advance(page, 40);
    await press('ok');
    await advance(page, 3);
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 5);
    assert.deepEqual(await st(page, '[g.level, g.sim.endless.state.wave, Object.values(g.sim.endless.state.boons).reduce((a, b) => a + b)]'), ['aljibe', 10, 2]);
    await advance(page, 150);
    await pause(page);
    await advance(page, 3);
    await choose(/Mis mejoras/);
    assert.ok(await page.locator('.fila').count() >= 2);
    await press('back');
    // El resumen: ya está cobrado antes de verse, una pulsación lo completa y otra sigue.
    await choose(/Terminar la partida/);
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 10);
    const best = "JSON.parse(localStorage.getItem('tanido.sincampana.v1')).best.tanedora";
    assert.deepEqual(await st(page, `[g.summary.open, g.summary.busy, ${best}.length, ${best}[0].score === g.ledger.open.receipt.total]`), [true, true, 1, true]);
    await press('ok');
    assert.deepEqual(await st(page, '[g.summary.open, g.summary.busy]'), [true, false]);
    // Se cierra con el resumen a la vista: al volver sigue ahí, sin cobrar otra vez.
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    await manual(page);
    const again = await hands(page, true);
    await advance(page, 260);
    assert.deepEqual(await st(page, `[g.summary.open, g.summary.busy, ${best}.length]`), [true, false, 1]);
    await again('right');
    await again('ok');
    await advance(page, 5);
    assert.deepEqual(await st(page, '[g.summary.open, g.menu.open, g.menu.page, g.ledger.open]'), [false, true, 'campana', null]);
    assert.equal(await st(page, "localStorage.getItem('tanido.partidas.v2')"), null, 'la historia no se entera');
    assert.deepEqual(errors, []);
  },

  async tienda({ page, errors }) {
    // Comprar con mando: hace falta confirmar, se cobra una vez, se pone y sigue puesto al volver.
    await page.evaluate(() => (localStorage.clear(), localStorage.setItem('tanido.sincampana.v1', JSON.stringify({ ecos: 500 }))));
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    await manual(page);
    const press = await hands(page, true);
    await advance(page, 5);
    const choose = async (name) => {
      for (let i = 0; !name.test(await page.locator('.fila.activa').textContent()); i++) {
        assert.ok(i < 16, `no está en el menú: ${name}`);
        await press('down');
      }
      await press('ok');
    };
    const tints = "g.foyer.lead.performer.rig.skin.mesh.material.userData.wear.map((v) => v.w > 0)";
    assert.deepEqual(await st(page, tints), [false, false, false], 'sin comprar nada, los colores de siempre');
    await choose(/Sin Campana/);
    await choose(/Tienda/);
    await choose(/Tintes de ropa/);
    assert.deepEqual(await st(page, tints), [true, false, false], 'al pasar por encima se lo prueba');
    await choose(/Vino/);
    assert.equal(await st(page, 'g.ledger.ecos'), 500, 'la primera pulsación solo pregunta');
    await press('ok');
    assert.deepEqual(await st(page, "[g.ledger.ecos, g.ledger.worn.tanedora]"), [320, { ropa: 'ropa-vino' }]);
    await press('back');
    await press('back');
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    assert.deepEqual(await st(page, `[g.ledger.ecos, ...${tints}]`), [320, true, false, false]);
    assert.equal(await st(page, "localStorage.getItem('tanido.partidas.v2')"), null);
    assert.deepEqual(errors, []);
  },

  async trabas({ page, errors }) {
    // Trabas y contrarreloj con mando: se combinan, se recuerdan, suben los puntos; el reloj deja marca.
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    await manual(page);
    const press = await hands(page, true);
    await advance(page, 5);
    const choose = async (name) => {
      for (let i = 0; !name.test(await page.locator('.fila.activa').textContent()); i++) {
        assert.ok(i < 16, `no está en el menú: ${name}`);
        await press('down');
      }
      await press('ok');
      await page.evaluate(() => window.tanido.ready);
    };
    await choose(/Sin Campana/);
    await choose(/Trabas/);
    await choose(/Traca/);
    await choose(/Baraja corta/);
    assert.deepEqual(await st(page, 'g.ledger.mods'), ['traca', 'baraja']);
    assert.match(await page.locator('.panel').first().textContent(), /×1,6/);
    await press('back');
    await choose(/Entrar/);
    await advance(page, 260);
    assert.deepEqual(await st(page, '[g.sim.endless.state.mods, g.sim.endless.tally.factor]'), [['traca', 'baraja'], 1.6]);
    await page.evaluate(() => { for (const e of window.tanido.sim.enemies) if (e.alive) e.die(0); });
    await advance(page, 12);
    assert.ok(await st(page, 'g.sim.endless.fuses.length') > 0, 'los caídos van a reventar');
    await advance(page, 60);
    await pause(page);
    await advance(page, 3);
    await choose(/Terminar la partida/);
    await advance(page, 10);
    await press('ok');
    await press('right');
    await press('ok');
    // Contrarreloj: sin trabas, un jefe tras otro.
    await advance(page, 5);
    await choose(/Contrarreloj/);
    assert.deepEqual(await st(page, '[g.sim.endless.state.mode, g.sim.endless.state.mods]'), ['jefes', []]);
    await page.evaluate(() => {
      const g = window.tanido;
      for (let i = 0; i < 2500 && g.sim.endless && !g.summary.open; i++) {
        const { boss } = g.sim.endless;
        if (boss && g.sim.endless.state.time % 200 > 150) ((boss.hp = 0), boss.die(0));
        g.frame(1 / 60 + 1e-9);
      }
    });
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 5);
    assert.deepEqual(await st(page, '[g.summary.open, g.ledger.trial.tanedora > 0, g.ledger.open.receipt.record, g.ledger.open.session.won]'), [true, true, true, true]);
    assert.equal(await st(page, "localStorage.getItem('tanido.partidas.v2')"), null);
    assert.deepEqual(errors, []);
  },

  async resumen({ page, errors }) {
    // Sesiones de historia: cerrar de golpe, salir, viajar y terminar. Con teclado y con mando, y se cobra una vez.
    const base = { echoes: [], learned: [], deaths: 0, checkpoint: 'cima', cleared: ['patio'], rung: [], boss: 0 };
    const regions = { caida: { ...base, done: true, time: 700 }, colmena: { ...base, checkpoint: 'postigo', cleared: [], done: false, time: 10 } };
    await page.evaluate((v) => (localStorage.clear(), localStorage.setItem('tanido.partidas.v2', JSON.stringify(v))), { chosen: 'tanedora', games: { tanedora: { weapon: 'badajo', last: 'colmena', regions } } });
    const load = async () => {
      await page.reload();
      await page.waitForFunction(() => window.tanido);
      await manual(page);
      await advance(page, 3);
    };
    /** Puntos de verdad para el marcador, sin pelearlos. */
    const earn = async () => {
      await page.evaluate(() => { for (let i = 0; i < 9; i++) window.tanido.tally.hear({ type: i % 3 ? 'parry' : 'perfect' }); });
      await advance(page, 5);
    };
    const title = () => page.locator('.resumen h2').textContent();
    await load();
    await pick(page, /Continuar/);
    await advance(page, 30);
    await pause(page);
    await pick(page, /Salir al inicio/);
    await advance(page, 5);
    assert.deepEqual(await st(page, '[g.summary.open, g.menu.page, g.ledger.ecos]'), [false, 'inicio', 0], 'sin nada que contar no hay resumen');
    // Se cierra de golpe en plena partida.
    await pick(page, /Continuar/);
    await earn();
    await load();
    assert.deepEqual([await st(page, 'g.summary.open'), await title()], [true, 'Resumen de la partida']);
    const ecos = await st(page, 'g.ledger.ecos');
    assert.ok(ecos > 0);
    await load();
    assert.deepEqual(await st(page, '[g.summary.open, g.ledger.ecos]'), [true, ecos], 'recargar con el resumen a la vista no cobra otra vez');
    await summed(page, 'Resumen de la partida', 'inicio');
    // En pausa no pasa el tiempo; se sale con mando.
    const press = await hands(page, true);
    const choose = async (name) => {
      for (let i = 0; !name.test(await page.locator('.fila.activa').textContent()); i++) {
        assert.ok(i < 16, `no está en el menú: ${name}`);
        await press('down');
      }
      await press('ok');
      await page.evaluate(() => window.tanido.ready);
    };
    await choose(/Continuar/);
    await earn();
    await pause(page);
    const time = await st(page, 'g.tally.sheet.stats.time');
    await advance(page, 90);
    assert.equal(await st(page, 'g.tally.sheet.stats.time'), time, 'la pausa no suma');
    await choose(/Viajar/);
    await choose(/La Caída/);
    await advance(page, 3);
    assert.deepEqual([await title(), await page.locator('.salida').allTextContents()], ['Resumen de la partida', ['Ir a La Caída', 'Volver al menú']]);
    await advance(page, 240);
    assert.equal(await st(page, 'g.summary.busy'), false, 'entero en menos de cuatro segundos');
    await press('ok');
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 5);
    assert.deepEqual(await st(page, '[g.level, g.menu.open, g.summary.open, g.tally.total]'), ['caida', false, false, 0], 'cada mundo, su sesión');
    assert.equal(await st(page, 'g.ledger.ecos'), ecos * 2);
    // Mundo completado: dos columnas, lo que falta y repetir, que pide confirmación.
    await earn();
    await page.evaluate(() => { window.tanido.depart(null, true); return window.tanido.ready; });
    await advance(page, 3);
    assert.equal(await title(), 'Mundo completado');
    assert.equal(await page.locator('.puntuacion.doble').count(), 1);
    assert.match(await page.locator('.avisos').textContent(), /Te queda por encontrar: \d+ secretos/);
    await press('ok');
    await press('right');
    await press('ok');
    assert.equal(await st(page, 'g.menu.page'), 'borrar');
    assert.match(await page.locator('.fila.activa').textContent(), /No, volver/);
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
  partidaIna: fullGame('ina', false),
  partidaInaMando: fullGame('ina', true),

  async frenetismo({ page, shot, errors }) {
    // La definitiva de Ina con teclado: despertar, tambor en pantalla, pausa, final y reaparecer sin Oni.
    await page.evaluate(() => localStorage.setItem('tanido.partidas.v2', JSON.stringify({ chosen: 'ina', games: {} })));
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    await enter(page, 'g.sim.debug.invincible = true; g.sim.player.respawnAt(0, 0.05, 4, Math.PI); g.sim.summon({ pabilo: 12, celador: 3, goteron: 3, polilla: 2 }); g.sim.repique.charge = 1;');
    await advance(page, 50);
    const spent = () => page.locator('#vida .tambor i.gastada').count();
    assert.deepEqual([await page.locator('#vida .tambor').isVisible(), await spent()], [true, 0]);
    await page.keyboard.press('KeyV');
    await advance(page, 1);
    assert.equal(await st(page, 'g.sim.player.state'), 'frenetismo');
    await until(page, 'g.sim.oni.on', 70);
    await advance(page, 20);
    assert.equal(await st(page, 'g.performer.flair.oni.k'), 1);
    await page.keyboard.press('KeyR');
    await advance(page, 12);
    if ((await st(page, 'g.sim.player.weapon')) !== 'ultima') throw new Error('no ha cambiado a Última');
    await page.mouse.click(640, 360);
    await advance(page, 3);
    assert.ok((await spent()) >= 1, 'la bala se apaga en el tambor');
    await advance(page, 25);
    await shot('34-oni');
    // Con la cámara a la espalda y veinte enemigos se le ve entero salvo delante de Ina: cuánto cambia la imagen al quitarlo.
    const seen = await page.evaluate(() => {
      const g = window.tanido, { mesh } = g.performer.flair.oni.body, { root } = g.performer.rig, src = document.querySelector('canvas');
      const c = Object.assign(document.createElement('canvas'), { width: 960, height: 540 }).getContext('2d', { willReadFrequently: true });
      const grab = () => (g.draw(), c.drawImage(src, 0, 0, 960, 540), c.getImageData(0, 0, 960, 540).data);
      const on = grab();
      mesh.visible = false;
      const off = grab();
      mesh.visible = true;
      const at = root.clone().setY(root.y + 0.95).project(g.camera.cam);
      const [x0, y0] = [(at.x + 1) * 480, (1 - at.y) * 270];
      const r = { px: 0, sum: 0, ina: 0, n: 0 };
      for (let i = 0; i < on.length; i += 4) {
        const d = Math.abs(on[i] - off[i]) + Math.abs(on[i + 1] - off[i + 1]) + Math.abs(on[i + 2] - off[i + 2]);
        if (d > 30) r.px++, (r.sum += d);
        if (Math.hypot((i / 4) % 960 - x0, Math.floor(i / 3840) - y0) < 14) (r.ina += d), r.n++;
      }
      return { px: r.px, mean: r.sum / r.px, ina: r.ina / r.n };
    });
    console.log(`    el Oni pinta ${seen.px} píxeles (${seen.mean.toFixed(0)} de contraste); encima de Ina, ${seen.ina.toFixed(0)}`);
    assert.ok(seen.px > 3000 && seen.mean > 2 * seen.ina, JSON.stringify(seen));
    const left = () => st(page, 'JSON.stringify([g.sim.oni.left, g.sim.repique.charge])');
    await pause(page);
    await advance(page, 5);
    const before = await left();
    await advance(page, 90);
    assert.equal(await left(), before, 'la pausa lo para');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await until(page, `g.sim.player.state === 'final'`, 700);
    await until(page, `g.sim.player.state === 'suelo'`, 120);
    await advance(page, 60);
    assert.deepEqual(await st(page, '[g.sim.oni.on, g.sim.repique.charge < 0.2, g.performer.flair.oni.k]'), [false, true, 0]);
    // Morir con el Oni fuera también se lo lleva.
    await page.evaluate(() => { window.tanido.sim.repique.charge = 1; });
    await page.keyboard.press('KeyV');
    await until(page, 'g.sim.oni.on', 90);
    await page.evaluate(() => { const { player } = window.tanido.sim; player.respawnAt(0, 0.05, 4, 0); });
    await advance(page, 60);
    assert.deepEqual(await st(page, '[g.sim.oni.on, g.performer.flair.oni.k]'), [false, 0]);
    assert.deepEqual(errors, []);
  },

  async lluvia({ page, shot, errors }) {
    // La definitiva de Yugen con teclado: frase intocable, cielo abierto, meteoritos, pausa, final y reaparecer a cielo cerrado.
    await asYugen(page, 'meridiana');
    await enter(page, 'g.sim.debug.invincible = true; g.sim.player.respawnAt(0, 0.05, 4, Math.PI); g.sim.summon({ pabilo: 12, celador: 3, goteron: 3, polilla: 2 }); g.sim.repique.charge = 1;');
    await advance(page, 50);
    await page.keyboard.press('KeyV');
    await advance(page, 1);
    assert.deepEqual(await st(page, '[g.sim.player.state, document.querySelector("#grito").textContent]'), ['solo', 'Lluvia de Notas']);
    // Con la hoja a la espalda y la boquilla en la boca, aunque llevara Meridiana.
    await advance(page, 40);
    assert.deepEqual(await st(page, '[g.performer.rig.weapon, g.performer.rig.blowing, g.sim.player.weapon]'), ['vigilia', true, 'meridiana']);
    await until(page, 'g.sim.rain.on', 70);
    assert.ok((await st(page, 'g.performer.flair.downpour.k')) > 0.5, 'el cielo se abre');
    const heard = await page.evaluate(() => {
      const g = window.tanido;
      const n = { mark: 0, hit: 0, most: 0 };
      for (let i = 0; i < 90; i++) {
        g.frame(1 / 60 + 1e-9);
        for (const e of g.sim.events) if (e.type === 'meteor') n.mark++; else if (e.type === 'meteorHit') n.hit++;
        n.most = Math.max(n.most, g.performer.flair.downpour.falling.length);
      }
      g.draw();
      return n;
    });
    assert.ok(heard.mark >= 6 && heard.hit >= 4 && heard.most >= 2, JSON.stringify(heard));
    await shot('36-lluvia');
    const left = () => st(page, 'JSON.stringify([g.sim.rain.left, g.sim.repique.charge])');
    await pause(page);
    await advance(page, 5);
    const before = await left();
    await advance(page, 30);
    assert.equal(await left(), before, 'la pausa la para');
    await page.getByRole('button', { name: 'Continuar' }).click();
    const quick = (cond, max) => page.evaluate(([c, m]) => { const g = window.tanido; const f = new Function('g', `return ${c}`); let n = 0; while (!f(g) && n++ < m) g.frame(1 / 60 + 1e-9); return n < m; }, [cond, max]);
    assert.ok(await quick('!g.sim.rain.out', 600));
    assert.ok(await quick('g.performer.flair.downpour.k === 0', 120), 'el cielo se cierra');
    assert.ok(await st(page, 'g.sim.enemies.every((e) => !e.foe || e.seals === 0)'), 'no queda ningún sello');
    // Reaparecer en plena lluvia también la apaga.
    await page.evaluate(() => { window.tanido.sim.repique.charge = 1; });
    await page.keyboard.press('KeyV');
    assert.ok(await quick('g.sim.rain.on', 90));
    await page.evaluate(() => window.tanido.sim.player.respawnAt(0, 0.05, 4, 0));
    assert.ok(await quick('g.performer.flair.downpour.k === 0', 120));
    assert.deepEqual(await st(page, '[g.sim.rain.out, g.performer.flair.downpour.falling.length]'), [false, 0]);
    assert.deepEqual(errors, []);
  },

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
    assert.match(await st(page, `document.querySelector('.llamada').textContent`), /^WeloPeste: /);
    await page.keyboard.press('KeyV');
    await advance(page, 1);
    assert.equal(await st(page, `document.querySelector('#grito').textContent`), 'WeloPeste');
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
    // En el selector se puede ver tocado.
    await pause(page);
    await page.getByText('Salir al inicio').click();
    await page.evaluate(() => window.tanido.ready);
    await kit(page);
    await page.getByRole('button', { name: /^WeloPeste/ }).click();
    await until(page, `${LEAD}.flair.fumes.cloud`, 200);
    await until(page, `g.foyer.lead.sim.player.state === "suelo" && !${LEAD}.flair.fumes.cloud`, 300);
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

  async selector({ page, errors }) {
    // Recorrido completo con teclado y ratón de verdad: caras, equipo, armas, movimientos y vuelta.
    await manual(page);
    await faces(page);
    assert.deepEqual(await page.locator('.cara .nombre').allTextContents(), ['La Tañedora', 'Yugen', 'Mario', 'Pano', 'Ina']);
    assert.equal(await page.evaluate(() => new Set([...document.querySelectorAll('.cara img')].map((i) => i.src)).size), 5, 'cinco retratos distintos');
    const name = () => page.locator('.carta h2').textContent();
    for (const [key, who] of [['ArrowDown', 'Yugen'], ['ArrowDown', 'Mario'], ['ArrowDown', 'Pano'], ['ArrowDown', 'Ina'], ['ArrowDown', 'Ina'], ['ArrowUp', 'Pano'], ['ArrowUp', 'Mario']]) {
      await page.keyboard.press(key);
      // La cara responde ya; nombre y figura, cuando la lista para.
      assert.equal(await page.locator('.cara.activa .nombre').textContent(), who);
      await advance(page, 12);
      assert.deepEqual([await name(), await st(page, 'g.foyer.lead.who.def.name')], [who, who]);
    }
    await page.mouse.move(400, 260);
    await page.mouse.wheel(0, 100);
    await page.waitForFunction(() => document.querySelector('.cara.activa .nombre').textContent === 'Pano');
    await advance(page, 14);
    assert.equal(await name(), 'Pano', 'la rueda también');
    await page.locator('.cara').nth(1).click();
    await advance(page, 20);
    assert.equal(await name(), 'Yugen', 'un clic la señala');
    await page.keyboard.press('ArrowUp');
    await advance(page, 20);
    assert.equal(await name(), 'La Tañedora');
    await page.locator('.cara').nth(0).click();
    assert.equal(await st(page, 'g.selector.phase'), 'equipo', 'y otro confirma');
    assert.equal(await focused(page), 'Nueva partida');
    await advance(page, 40);

    const turn = () => st(page, 'g.foyer.yaw');
    const dist = () => st(page, 'g.foyer.camera.position.distanceTo(g.foyer.look)');
    await page.mouse.move(150, 230);
    const [yaw, far] = [await turn(), await dist()];
    await page.mouse.down();
    await page.mouse.move(250, 230, { steps: 4 });
    await page.mouse.up();
    assert.ok(Math.abs(await turn() - yaw) > 0.5, 'arrastrar gira');
    await page.mouse.wheel(0, -400);
    await page.waitForFunction((d) => window.tanido.foyer.dist < d - 0.6, far);
    await until(page, `g.foyer.camera.position.distanceTo(g.foyer.look) < ${far - 0.6}`, 60);
    await page.keyboard.press('KeyR');
    await advance(page, 60);
    assert.ok(Math.abs(await turn() - yaw) < 0.01 && Math.abs(await dist() - far) < 0.05, 'R centra');

    for (const [id, list] of [['badajo', BADAJO], ['cuerdas', CUERDAS]]) {
      await page.keyboard.press('ArrowDown');
      await until(page, `${LEAD}.rig.weapon === '${id}'`, 60);
      await advance(page, 30);
      await page.keyboard.press('KeyF');
      await advance(page, 40);
      assert.ok(await dist() < far - 2, 'inspeccionar acerca');
      await page.keyboard.press('Escape');
      await advance(page, 30);
      assert.equal(await st(page, 'g.selector.phase === "equipo" && !g.foyer.inspecting'), true, 'Esc deja primero de inspeccionar');
      await page.keyboard.press('KeyE');
      assert.deepEqual(await playAll(page), list);
      await page.keyboard.press('KeyQ');
    }
    // Un clic en un movimiento también lo toca, y cambiar de arma a medias no se atasca.
    await page.locator('.mov').nth(1).click();
    await advance(page, 25);
    assert.equal(await st(page, 'g.foyer.acting'), true);
    await page.locator('.linea.arma').nth(0).click();
    await until(page, `!g.foyer.busy && ${LEAD}.rig.weapon === 'badajo'`, 300);
    // La definitiva se ve y se apaga sola.
    await page.locator('.linea.arma').nth(2).click();
    assert.match(await page.locator('.ficha').textContent(), /Definitiva/);
    await until(page, 'g.foyer.lead.sim.repique.active', 60);
    await until(page, '!g.foyer.busy && !g.foyer.lead.sim.repique.active', 700);
    // Arma inicial: un clic la mira y otro la deja puesta.
    await page.locator('.linea.arma').nth(1).click();
    assert.equal(await page.locator('.en-uso .nombre').textContent(), 'Badajo');
    await page.locator('.linea.arma').nth(1).click();
    assert.equal(await page.locator('.en-uso .nombre').textContent(), 'Cuerdas');
    assert.equal((await saveOf(page, 'tanedora')).weapon, 'cuerdas');
    await page.keyboard.press('Escape');
    assert.deepEqual([await st(page, 'g.selector.phase'), await name()], ['elegir', 'La Tañedora'], 'vuelve a las caras, con la misma');
    await page.keyboard.press('Escape');
    assert.deepEqual([await st(page, 'g.selector.open'), await page.locator('.fila.activa').textContent()].map(String), ['false', 'PersonajesEquipo, movimientos y partida.La Tañedora']);
    assert.equal(await page.getByRole('button', { name: /^Equipo/ }).count(), 0, 'ya no hay pantalla de Equipo');
    await pick(page, /Sala de pruebas/);
    await advance(page, 3);
    assert.equal(await st(page, 'g.sim.player.weapon'), 'cuerdas', 'se entra con ella');
    assert.deepEqual(errors, []);
  },

  async selectorMedidas({ page, errors }) {
    // Nada se sale ni se corta, y todo se lee de lejos, a las dos resoluciones y con todos.
    await manual(page);
    const bad = [];
    for (const [width, height] of [[1920, 1080], [1280, 720]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => {
        const g = window.tanido;
        g.selector.game = (id) => (id === 'yugen' ? null : { status: 'La Colmena, La cámara de la Madre · 2 h 14 min', regions: 'La Caída y La Colmena' });
        g.menu.show('inicio', 'Personajes');
        g.menu.key('Enter');
      });
      bad.push(...await page.evaluate(async () => {
        const s = window.tanido.selector;
        const out = [];
        const settle = async () => { for (const a of document.getAnimations()) a.finish(); };
        const look = async (where) => {
          await settle();
          const foot = document.querySelector('#personajes .mandos').getBoundingClientRect().top;
          for (const n of document.querySelectorAll('#personajes *')) {
            const c = getComputedStyle(n);
            if (c.visibility === 'hidden' || !n.getClientRects().length || n.matches('.equipo') || n.closest('svg, .losa') || c.opacity === '0') continue;
            if (n.closest(s.phase === 'elegir' ? '.equipo' : '.carta, .caras')) continue;
            const r = n.getBoundingClientRect();
            const id = `${where} ${n.className} «${n.textContent.slice(0, 24)}»`;
            const inList = n.closest('.movimientos');
            if (r.left < -1 || r.right > innerWidth + 1 || (!inList && (r.top < -1 || r.bottom > innerHeight + 1))) out.push(`${id} fuera: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
            if (!inList && !n.closest('.mandos') && r.bottom > foot + 1 && !n.closest('.cara')) out.push(`${id} pisa las ayudas`);
            if (n.scrollWidth > n.clientWidth + 2 && n.clientWidth && c.overflow !== 'visible' && !n.closest('.cara')) out.push(`${id} se corta: ${n.scrollWidth} > ${n.clientWidth}`);
            if (n.childNodes.length && [...n.childNodes].some((t) => t.nodeType === 3 && t.data.trim()) && parseFloat(c.fontSize) < innerHeight / 52) out.push(`${id} pequeño: ${c.fontSize}`);
          }
          // Lo señalado se lee siempre: texto oscuro sobre el color del personaje.
          const on = document.querySelector('#personajes .linea.activa, #personajes .mov.activa');
          if (s.phase === 'equipo') {
            const lum = (v) => { const [r, g, b] = v.match(/[\d.]+/g).map((x) => (x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
            const { backgroundColor, color } = getComputedStyle(on);
            const [a, b] = [lum(backgroundColor), lum(color)].sort((x, y) => y - x);
            if (!/^rgb\(/.test(backgroundColor) || (a + 0.05) / (b + 0.05) < 4.5) out.push(`${where} contraste: ${backgroundColor} ${color} ${((a + 0.05) / (b + 0.05)).toFixed(1)}`);
            const other = document.querySelector('.plan > .linea:not(.activa)');
            if (other.getClientRects().length && getComputedStyle(other).backgroundColor === 'rgba(0, 0, 0, 0)') out.push(`${where} fila sin fondo`);
          }
          // Las filas de movimientos caben en una línea y el nombre no choca con los botones.
          for (const m of document.querySelectorAll('.mov')) if (s.phase === 'equipo' && m.querySelector('.nombre').getBoundingClientRect().right > m.querySelector('.pulsa').getBoundingClientRect().left) out.push(`${where} choca «${m.textContent}»`);
          const list = document.querySelector('.movimientos');
          if (s.phase === 'equipo' && list && list.clientHeight < innerHeight * 0.2) out.push(`${where} lista baja: ${list.clientHeight}`);
        };
        for (let i = 0; i < 5; i++) s.key('ArrowUp');
        for (let i = document.querySelectorAll('.cara').length; i--; ) {
          if (i < 4) s.key('ArrowDown');
          for (let f = 0; f < 14; f++) window.tanido.frame(1 / 60 + 1e-9);
          const who = `${innerHeight} ${document.querySelector('.carta h2').textContent}`;
          await look(who);
          s.key('Enter');
          await look(`${who}, equipo`);
          const n = document.querySelectorAll('.plan > .linea').length;
          for (let k = 1; k < n; k++) { s.key('ArrowDown'); await look(`${who}, fila ${k}`); }
          s.key('ArrowDown');
          if (n > 4 || document.querySelector('.aviso .linea')) { s.key('ArrowDown'); s.key('Enter'); await look(`${who}, pregunta`); s.key('Escape'); }
          s.key('Escape');
        }
        s.key('Escape');
        return [...new Set(out)];
      }));
    }
    assert.deepEqual(bad, []);
    assert.deepEqual(errors, []);
  },

  async selectorPartidas({ page, errors }) {
    // Continuar, empezar de nuevo con confirmación, y que nadie pierda lo suyo.
    await manual(page);
    await pick(page, /Empezar/);
    await advance(page, 30);
    const real = (await saveOf(page, 'tanedora')).regions.caida;
    const saved = {
      chosen: 'yugen',
      games: {
        tanedora: { weapon: 'cuerdas', last: 'caida', regions: { caida: { ...real, time: 754 } }, nota: 'se conserva' },
        yugen: { weapon: 'vigilia' },
        mario: { weapon: 'trigo', last: 'caida', regions: { caida: { ...real, time: 1300 } } },
      },
    };
    const load = async () => {
      // Al salir de la página la partida en curso se guarda: se escribe después.
      await page.evaluate(() => { window.tanido.sim.region = null; });
      await page.evaluate((v) => localStorage.setItem('tanido.partidas.v2', JSON.stringify(v)), saved);
      await page.reload();
      await page.waitForFunction(() => window.tanido?.foyer);
      await manual(page);
      await faces(page);
    };
    await load();
    const press = async (...keys) => { for (const k of keys) await page.keyboard.press(k); };
    const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('tanido.partidas.v2')));
    // Solo mirar no cambia nada.
    for (let n = 0; n < 6; n++) await press('ArrowDown');
    for (let n = 0; n < 3; n++) await press('ArrowUp');
    assert.deepEqual(await store(), saved);
    // Yugen tiene arma, pero no partida.
    await press('Enter');
    assert.equal(await focused(page), 'Nueva partida');
    assert.equal(await page.locator('.en-uso .nombre').textContent(), 'Vigilia');
    await press('Escape', 'ArrowUp', 'Enter');
    assert.equal(await focused(page), 'Continuar', 'con partida, el foco empieza ahí');
    assert.match(await page.locator('.linea.activa').textContent(), /La Caída.*12 min/);
    // Preguntar, dudar y volver: no se pierde nada.
    await press('ArrowDown', 'Enter');
    assert.equal(await focused(page), 'No, conservarla');
    assert.match(await page.locator('.aviso p').textContent(), /Tañedora lleva hecho en La Caída/);
    await press('KeyE', 'Enter');
    assert.equal(await focused(page), 'Nueva partida');
    await press('Enter', 'Escape');
    assert.equal(await st(page, 'g.selector.phase'), 'equipo', 'Esc solo retira la pregunta');
    assert.deepEqual((await store()).games, saved.games);
    // Continuar entra donde estaba.
    await press('ArrowUp', 'Enter');
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 5);
    assert.deepEqual(await st(page, '[g.menu.open, g.level, g.who.def.id, g.sim.player.weapon, Math.floor(g.sim.region.progress.time)]'), [false, 'caida', 'tanedora', 'cuerdas', 754]);
    assert.ok(await st(page, 'g.foyer === null && g.performer.look === g.who.look'));
    // Borrar y empezar: solo la suya, y con su arma.
    await load();
    await press('ArrowUp', 'Enter', 'ArrowDown', 'Enter', 'ArrowDown', 'Enter');
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 5);
    const after = await store();
    assert.deepEqual([after.games.mario, after.games.yugen], [saved.games.mario, saved.games.yugen], 'las demás, intactas');
    assert.deepEqual([after.games.tanedora.weapon, after.games.tanedora.nota, after.games.tanedora.regions.caida.time < 1], ['cuerdas', 'se conserva', true]);
    assert.deepEqual(errors, []);
  },

  async selectorRapido({ page, errors }) {
    // Recorrer las caras a toda velocidad, en tiempo real y con sonido: nada se mezcla.
    await page.waitForFunction(() => window.tanido.foyer);
    // Sin dibujar: por software, cada cuadro tarda más que la propia pulsación. El sonido sí va en tiempo real.
    await manual(page);
    await faces(page);
    await page.evaluate(() => window.tanido.audio.ctx.resume());
    const r = await page.evaluate(async () => {
      const g = window.tanido;
      const { audio: a, foyer: f, selector: s } = g;
      await a.sax.ready;
      const wait = (ms) => new Promise((k) => setTimeout(k, ms));
      const mix = a.ctx.createAnalyser();
      // Solo lo que tocan los personajes: la campana de la música del menú va aparte.
      const lane = a.newLane.bind(a);
      a.newLane = (c) => { const l = lane(c); l.dry.connect(mix); return l; };
      a.lane = a.newLane(a.ctx);
      for (const x of Object.values(a.sax.parts)) x.bus.connect(mix);
      const buf = new Float32Array(2048);
      const loud = () => (mix.getFloatTimeDomainData(buf), Math.sqrt(buf.reduce((n, v) => n + v * v, 0) / buf.length));
      const heard = [];
      const play = a.play.bind(a);
      a.play = (n, o) => (heard.push([f.shown, n]), play(n, o));
      const phrase = a.phrase.bind(a);
      a.phrase = (l) => (heard.push([f.shown, 'saxo']), phrase(l));
      const bad = [];
      const check = () => {
        const shown = f.actors.filter((x) => x.performer.group.visible).map((x) => x.who.def.id);
        const ui = document.querySelector('.carta h2').textContent;
        if (shown.length !== 1 || f.lead.who.def.name !== ui || document.querySelectorAll('.cara.activa').length !== 1) bad.push([shown, ui]);
      };
      for (let i = 0; i < 160; i++) {
        s.key((i >> 2) % 2 !== (i % 9 === 0 ? 1 : 0) ? 'ArrowUp' : 'ArrowDown');
        // A veces se entra y se sale del equipo sin esperar a nada.
        if (i % 13 === 0) {
          s.key('Enter');
          s.key('ArrowDown');
          s.key('KeyE');
          if (i % 2) s.key('Enter');
          if (s.asking) s.key('Escape');
          await wait(i % 3 ? 0 : 60);
          const kit = [document.querySelector('.plan h2').textContent, ...[...document.querySelectorAll('.linea.arma .nombre')].slice(0, 2).map((n) => n.textContent)];
          if (kit[0] !== f.lead.who.def.name) bad.push(kit);
          while (s.phase === 'equipo') s.key('Escape');
        }
        await wait(i % 5 === 0 ? 30 : 0);
        g.frame(1 / 60);
        check();
      }
      for (let i = 0; i < 20; i++) g.frame(1 / 60);
      check();
      if (document.querySelector('.cara.activa .nombre').textContent !== f.lead.who.def.name) bad.push('la cara no es la suya');
      // Lo último que suena es lo del último, y dura poco.
      const last = heard.at(-1);
      s.onHush();
      const others = heard.slice();
      s.onFocus('mario');
      await wait(120);
      const loudest = loud();
      s.onHush();
      await wait(260);
      const [quiet, voices] = [loud(), a.saxVoices];
      return { bad, last, loudest, quiet, voices, mine: others.filter(([w, n]) => (/eructo/.test(n) && w !== 'mario') || (n === 'saxo' && w !== 'yugen') || (n === 'dig' && w !== 'pano')) };
    });
    assert.deepEqual(r.bad, []);
    assert.deepEqual(r.mine, [], 'cada voz con su dueño');
    console.log(`    al callar: ${r.loudest.toFixed(4)} → ${r.quiet.toFixed(6)}`);
    assert.ok(r.loudest > 0.01 && r.quiet < 0.0005 && r.voices === 0, JSON.stringify(r));
    assert.deepEqual(errors, []);
  },

  async selectorMario({ page, errors }) {
    await asPlayer(page, 'mario', 'barra');
    await manual(page);
    await kit(page);
    for (const id of ['barra', 'trigo']) {
      await page.keyboard.press('ArrowDown');
      await until(page, `${LEAD}.rig.weapon === '${id}'`, 90);
      await page.keyboard.press('KeyE');
      const list = await playAll(page);
      assert.ok(list.length > 8 && list.every((l) => !/no vuelve/.test(l)), JSON.stringify(list));
      await page.keyboard.press('KeyQ');
    }
    // Un eructo no estorba: se navega a la vez, y tocar un movimiento lo corta.
    await until(page, '!g.foyer.busy', 300);
    await advance(page, 40);
    await page.evaluate(() => { window.tanido.foyer.lead.performer.lounge.next = 0; });
    await until(page, `${LEAD}.rig.swell > 0.5`, 120);
    await page.keyboard.press('ArrowUp');
    await until(page, `${LEAD}.rig.weapon === 'barra'`, 30);
    await page.locator('.mov').first().click();
    await until(page, 'g.foyer.acting', 60);
    await until(page, `${LEAD}.rig.swell < 0.01`, 60);
    // Y con otro delante no se le oye.
    await page.keyboard.press('Escape');
    await page.keyboard.press('ArrowDown');
    await advance(page, 14);
    const said = await page.evaluate(() => {
      const g = window.tanido;
      const out = [];
      g.audio.cue = (c) => out.push(c);
      g.foyer.actors.find((a) => a.who.def.id === 'mario').performer.lounge.next = 0;
      for (let i = 0; i < 400; i++) g.frame(1 / 60 + 1e-9);
      return out;
    });
    assert.deepEqual(said, []);
    assert.deepEqual(errors, []);
  },
  async selectorYugen({ page }) {
    await asYugen(page, 'meridiana');
    await manual(page);
    await kit(page);
    for (const [id, list] of [['meridiana', MERIDIANA], ['vigilia', VIGILIA]]) {
      await page.keyboard.press('ArrowDown');
      await until(page, `${LEAD}.rig.weapon === '${id}'`, 90);
      await advance(page, 40);
      await page.keyboard.press('KeyE');
      assert.deepEqual(await playAll(page), list);
      await page.keyboard.press('KeyQ');
    }
  },
  async selectorPano({ page }) {
    await asPlayer(page, 'pano', 'pala');
    await manual(page);
    await kit(page);
    for (const id of ['pala', 'manos']) {
      await page.keyboard.press('ArrowDown');
      await until(page, `${LEAD}.rig.weapon === '${id}'`, 90);
      await page.keyboard.press('KeyE');
      const list = await playAll(page);
      assert.ok(list.length > 8 && list.every((l) => !/no vuelve/.test(l)), JSON.stringify(list));
      await page.keyboard.press('KeyQ');
    }
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await until(page, 'g.foyer.lead.sim.bear.on', 200);
    await until(page, '!g.foyer.busy && !g.foyer.lead.sim.bear.on', 700);
  },

  selectorLista: roster(false),
  selectorListaMando: roster(true),

  async selectorIna({ page, shot }) {
    await asPlayer(page, 'ina', 'penultima');
    await manual(page);
    await faces(page);
    await advance(page, 40);
    assert.equal(await st(page, `${LEAD}.rig.weapon`), 'ultima', 'se presenta con el revólver');
    await shot('36-ina-cara');
    await page.keyboard.press('Enter');
    await advance(page, 70);
    await shot('35-ina-equipo');
    assert.deepEqual(await page.locator('.linea.arma .nombre').allTextContents(), ['Penúltima', 'Última', 'Frenetismo']);
    for (const id of ['penultima', 'ultima']) {
      await page.keyboard.press('ArrowDown');
      await until(page, `${LEAD}.rig.weapon === '${id}'`, 90);
      await page.keyboard.press('KeyE');
      const list = await playAll(page);
      assert.ok(list.length > 6 && list.every((l) => !/no vuelve/.test(l)), JSON.stringify(list));
      await page.keyboard.press('KeyQ');
    }
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await until(page, 'g.foyer.lead.sim.oni.on', 200);
    await until(page, '!g.foyer.busy && !g.foyer.lead.sim.oni.on', 900);
  },

  async personajes({ page, errors }) {
    // Partida antigua conservada; entrar, salir y volver.
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem('tanido.partida.v1', '{"weapon":"cuerdas"}');
    });
    await page.reload();
    await page.waitForFunction(() => window.tanido?.foyer);
    await manual(page);
    await advance(page, 30);
    assert.match(await page.locator('.fila').first().textContent(), /Empezar/);
    assert.equal(await st(page, 'g.who.def.id'), 'tanedora');
    // Los retratos se hacen una vez y se guardan.
    const kept = await page.evaluate(() => localStorage.getItem('tanido.caras'));
    assert.ok(kept.length < 200000, `los retratos ocupan ${kept.length}`);
    await page.reload();
    await page.waitForFunction(() => window.tanido);
    await page.evaluate(() => { window.shots = 0; const { view } = window.tanido; const { snapshot } = view; view.snapshot = (...a) => (window.shots++, snapshot.apply(view, a)); });
    await page.waitForFunction(() => window.tanido.foyer);
    assert.deepEqual([await page.evaluate(() => localStorage.getItem('tanido.caras')) === kept, await page.evaluate(() => window.shots)], [true, 0]);
    await manual(page);
    await kit(page);
    assert.equal(await page.locator('.en-uso .nombre').textContent(), 'Cuerdas', 'la partida de antes sigue ahí');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.getByText('Sala de pruebas').click();
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 5);
    assert.equal(await st(page, 'g.sim.player.weapon'), 'cuerdas');
    assert.ok(await st(page, 'g.foyer === null'), 'el inicio se desmonta al jugar');
    await pause(page);
    await page.getByText('Salir al inicio').click();
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 5);
    assert.ok(await st(page, 'g.foyer !== null && g.menu.home === "inicio"'));
    assert.deepEqual(errors, []);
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

  async selectorMando({ page, errors }) {
    // Todo, sin tocar teclado ni ratón: hasta empezar a jugar.
    await page.waitForFunction(() => window.tanido.foyer);
    const tap = await fakePad(page);
    await manual(page);
    await tap(13);
    assert.match(await page.locator('.fila.activa').textContent(), /^Personajes/);
    await tap(0);
    await advance(page, 30);
    const push = async (i, v, n) => {
      await page.evaluate(([k, x]) => window.stick(k, x), [i, v]);
      await advance(page, n);
      await page.evaluate((k) => window.stick(k, 0), i);
      await advance(page, 1);
    };
    const who = () => st(page, 'g.foyer.shown');
    await tap(13);
    await advance(page, 14);
    assert.equal(await who(), 'yugen');
    await push(1, 1, 2);
    await advance(page, 14);
    assert.equal(await who(), 'mario', 'también con el stick izquierdo');
    // Mantenerlo pulsado las recorre una a una, sin saltarse ni quedarse.
    await push(1, 1, 90);
    await advance(page, 14);
    assert.equal(await who(), 'ina', 'mantenido baja hasta la última y ahí se queda');
    while ((await who()) !== 'tanedora') {
      await tap(12);
      await advance(page, 14);
    }
    await tap(0);
    assert.equal(await focused(page), 'Nueva partida');
    await advance(page, 60);
    const get = () => st(page, '({ yaw: g.foyer.yaw, d: g.foyer.camera.position.distanceTo(g.foyer.look) })');
    const a = await get();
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
    assert.ok(Math.abs((await get()).d - a.d) < 0.05 && Math.abs((await get()).yaw - a.yaw) < 0.01, 'R3 centra');
    await tap(13);
    await advance(page, 40);
    await tap(3);
    await advance(page, 40);
    assert.ok((await get()).d < a.d - 2, 'Y inspecciona');
    await tap(1);
    assert.equal(await st(page, 'g.selector.phase'), 'equipo');
    await tap(5);
    assert.deepEqual(await playAll(page), BADAJO);
    await tap(4);
    await push(1, 1, 2);
    await until(page, `${LEAD}.rig.weapon === 'cuerdas'`, 60);
    await tap(5);
    assert.deepEqual(await playAll(page), CUERDAS);
    assert.equal(await page.locator('#personajes .mandos').evaluate((n) => /Intro|Esc/.test(n.textContent)), false, 'ayudas del mando');
    await tap(4);
    await tap(0);
    assert.equal((await saveOf(page, 'tanedora')).weapon, 'cuerdas');
    // La definitiva, y a jugar.
    await tap(13);
    await tap(0);
    await until(page, 'g.foyer.lead.sim.repique.active', 60);
    while ((await focused(page)) !== 'Nueva partida') await tap(12);
    await tap(0);
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 5);
    assert.deepEqual(await st(page, '[g.menu.open, g.level, g.sim.player.weapon]'), [false, 'caida', 'cuerdas']);
    assert.deepEqual(errors, []);
  },

  async selectorMemoria({ page }) {
    // Entrar y salir del selector, y entrar y salir de la partida: nada crece.
    const measure = await meter(page);
    const cycle = () => page.evaluate(() => {
      const g = window.tanido;
      const s = g.selector;
      const run = (n) => { for (let i = 0; i < n; i++) g.frame(1 / 60 + 1e-9); };
      g.menu.show('inicio', 'Personajes');
      g.menu.key('Enter');
      window.live.sounds.length = 0;
      const n = document.querySelectorAll('.cara').length;
      for (let k = 0; k < n; k++) s.key('ArrowUp');
      for (let k = 0; k < n; k++) {
        if (k) s.key('ArrowDown');
        run(4);
        s.key('Enter');
        run(20);
        g.draw();
        s.key('ArrowDown');
        s.key('ArrowDown');
        s.key('KeyE');
        s.key('Enter');
        run(50);
        g.draw();
        s.key('Escape');
        run(4);
      }
      s.key('Escape');
      run(300);
      g.draw();
      return window.live.sounds.filter((n) => !/eructo/.test(n)).length;
    });
    // Las primeras calientan cachés: programas de la gráfica y código compilado.
    for (let i = 0; i < 4; i++) await cycle();
    const a = await measure();
    const first = await cycle();
    let last;
    for (let i = 0; i < 11; i++) last = await cycle();
    const b = await measure();
    console.log(`    12 visitas: ${a.heap.toFixed(1)} → ${b.heap.toFixed(1)} MB; geometrías ${a.geometries} → ${b.geometries}; texturas ${a.textures} → ${b.textures}; programas ${a.programs} → ${b.programs}; física ${a.wasm.toFixed(1)} → ${b.wasm.toFixed(1)} MB; sonidos por visita: ${last}`);
    assert.deepEqual({ ...b, heap: 0 }, { ...a, heap: 0 });
    assert.ok(b.heap - a.heap < 1.5, `la memoria sube ${(b.heap - a.heap).toFixed(1)} MB`);
    assert.ok(Math.abs(last - first) <= 4, `ni sonidos duplicados: ${first} → ${last}`);
  },
  async selectorIdaVuelta({ page }) {
    // Montando y desmontando la portada entera.
    const measure = await meter(page);
    const trip = async () => {
      await page.evaluate(async () => { const g = window.tanido; g.menu.enter('sala'); await g.ready; g.advance(3); g.menu.show('pausa'); g.menu.started = false; g.menu.onLeave(); g.menu.show('inicio'); await g.ready; g.advance(3); });
      assert.ok(await st(page, 'g.foyer !== null'));
    };
    for (let i = 0; i < 2; i++) await trip();
    const c = await measure();
    for (let i = 0; i < 4; i++) await trip();
    const d = await measure();
    console.log(`    4 idas y vueltas: ${c.heap.toFixed(1)} → ${d.heap.toFixed(1)} MB; geometrías ${c.geometries} → ${d.geometries}; texturas ${c.textures} → ${d.textures}`);
    assert.deepEqual([d.geometries, d.textures, d.nodes, d.listeners, d.wasm], [c.geometries, c.textures, c.nodes, c.listeners, c.wasm]);
    assert.ok(d.heap - c.heap < 3, `la memoria sube ${(d.heap - c.heap).toFixed(1)} MB`);
  },

  async capitulosMenu({ page, shot, errors }) {
    // Los cinco, desde el inicio, con teclado, mando y ratón: ni quien juega la historia ni nada guardado cambia.
    const IDS = { tejados: 'mario', mina: 'pano', teatro: 'yugen', ronda: 'ina', grieta: 'tanedora' };
    const weapon = { tanedora: 'cuerdas', yugen: 'vigilia', mario: 'trigo', pano: 'manos', ina: 'ultima' };
    const base = { rung: [], echoes: [], learned: [], deaths: 2 };
    const caida = { ...base, checkpoint: 'cima', cleared: ['patio', 'plaza', 'cera', 'telas', 'atrio'], boss: 3, done: true, time: 700 };
    const load = async (games) => {
      await page.evaluate((v) => (localStorage.removeItem('tanido.sincampana.v1'), localStorage.setItem('tanido.partidas.v2', JSON.stringify(v))), { chosen: 'yugen', games });
      await page.reload();
      await page.waitForFunction(() => window.tanido?.foyer);
      await manual(page);
      await advance(page, 5);
    };
    const line = () => page.locator('.fila.activa').textContent();
    const spotted = () => st(page, 'g.menu.spotted');
    const seen = async (what) => {
      const r = await page.evaluate(() => [...document.querySelectorAll('.panel .fila.activa')].map((n) => { const b = n.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth && b.width > 0; }));
      assert.deepEqual(r, [true], `un foco y a la vista: ${what}`);
    };
    // Sin haber terminado La Caída con nadie: se ven, se explican y no se abren.
    await load({ yugen: { weapon: 'vigilia', regions: { caida: { ...caida, done: false, boss: 0 } } } });
    const labels = await page.locator('.doble > .lista .fila').allTextContents();
    assert.ok(!labels.some((l) => /Controles|golpes/.test(l)), 'ni controles ni movimientos');
    for (const must of [/Continuar/, /Personajes/, /Sin Campana/, /Sala de pruebas/, /Opciones/, /Créditos/]) assert.ok(labels.some((l) => must.test(l)), String(must));
    assert.deepEqual(await page.locator('.tomo .titulo small').allTextContents(), ['Mario', 'Pano', 'Yugen', 'Ina', 'La Tañedora']);
    assert.deepEqual(await page.locator('.pie .mandato').allTextContents(), ['↑↓←→Elegir', 'IntroConfirmar', 'EscVolver']);
    await page.keyboard.press('ArrowRight');
    for (const id of Object.keys(IDS)) {
      assert.equal(await spotted(), id);
      await advance(page, 30);
      await seen(id);
      assert.deepEqual(await st(page, '[g.foyer.shown, g.foyer.backdrop.full]'), [IDS[id], true], 'detrás, su dueño sobre su color');
      const said = await page.locator('.frase').textContent();
      assert.match(said, /Bloqueado\. Termina La Caída con /);
      assert.doesNotMatch(said, /Marquesa|Derrumbe|Director|Oni ya|Mano|Campanero/);
      await page.keyboard.press('Enter');
      assert.deepEqual(await st(page, '[g.menu.front, g.level]'), [true, 'sala'], 'bloqueado: no entra');
      await page.keyboard.press('ArrowDown');
    }
    assert.equal(await spotted(), 'tejados', 'la lista da la vuelta');
    await page.keyboard.press('ArrowUp');
    assert.equal(await spotted(), 'grieta');
    await page.keyboard.press('ArrowRight');
    assert.equal(await spotted(), 'grieta', 'más a la derecha no hay nada');
    await page.keyboard.press('Escape');
    assert.match(await line(), /Continuar/);
    await advance(page, 30);
    assert.deepEqual(await st(page, '[g.foyer.shown, g.foyer.backdrop.full]'), ['yugen', false]);
    // Cada lista recuerda por dónde iba.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    assert.equal(await spotted(), 'grieta');
    await page.keyboard.press('ArrowLeft');
    assert.match(await line(), /Personajes/);

    // Abiertos los cinco.
    const games = Object.fromEntries(Object.entries(weapon).map(([who, w]) => [who, { weapon: w, last: 'caida', regions: { caida, colmena: { ...base, checkpoint: 'postigo', cleared: [], boss: 0, done: false, time: 41 } }, regalo: who }]));
    await load(games);
    const file = () => page.evaluate(() => JSON.parse(localStorage.getItem('tanido.partidas.v2')));
    const kept = async (when) => {
      const f = await file();
      assert.equal(f.chosen, 'yugen', `${when}: la historia sigue siendo de quien era`);
      for (const [who, g] of Object.entries(games)) {
        const { chapters: _, marks: __, won: ___, ...rest } = f.games[who];
        assert.deepEqual(rest, g, `${when}: ${who}`);
      }
      return f;
    };
    const tap = await fakePad(page);
    const ways = ['teclado', 'mando', 'raton', 'teclado', 'mando'];
    for (const [i, [id, who]] of Object.entries(IDS).entries()) {
      const way = ways[i];
      const row = page.locator('.tomo').nth(i);
      if (way === 'raton') {
        const b = await row.boundingBox();
        await page.mouse.move(b.x + 40, b.y + 10);
        await page.mouse.move(b.x + 90, b.y + 30, { steps: 3 });
        assert.equal(await spotted(), id, 'el ratón señala');
        await advance(page, 2);
        await seen('raton');
        await page.mouse.down();
        await page.mouse.up();
      } else {
        const go = way === 'mando' ? { right: () => tap(15), down: () => tap(13), ok: () => tap(0) } : Object.fromEntries([['right', 'ArrowRight'], ['down', 'ArrowDown'], ['ok', 'Enter']].map(([k, c]) => [k, () => page.keyboard.press(c)]));
        await go.right();
        if (way === 'mando') assert.deepEqual(await page.locator('.pie .mandato').allTextContents().then((l) => l.map((t) => t.replace(/^[AB]/, ''))), ['Elegir', 'Confirmar', 'Volver']);
        for (let n = 0; (await spotted()) !== id; n++) (assert.ok(n < 5), await go.down());
        await go.ok();
      }
      await page.evaluate(() => window.tanido.ready);
      await advance(page, 3);
      assert.deepEqual(await st(page, '[g.level, g.sim.player.def?.id ?? g.saves.chosen, g.sim.player.weapon, g.menu.open, g.performer.look === g.who.look]'), [id, who, weapon[who], false, true]);
      await until(page, '(g.talk.open && (g.talk.age = 1, g.talk.skip())), !g.talk.open', 60);
      await advance(page, 40);
      await kept(`dentro de ${id}`);
      await pause(page);
      await advance(page, 1);
      const paused = await page.locator('.panel .fila').allTextContents();
      assert.ok(['Lista de golpes', 'Controles'].every((l) => paused.includes(l)), 'siguen en la pausa');
      await page.getByRole('button', { name: /^Salir al inicio/ }).click();
      await page.evaluate(() => window.tanido.ready);
      await advance(page, 20);
      assert.deepEqual(await st(page, '[g.menu.page, g.menu.spotted, g.saves.chosen, g.foyer.shown]'), ['inicio', id, 'yugen', who], 'vuelve, señalado, y el sitio es de quien era');
      await seen(`vuelta de ${id}`);
      const f = await kept(`fuera de ${id}`);
      assert.ok(f.games[who].chapters[id].time > 0.3);
      assert.match(await page.locator('.frase').textContent(), /Sigue donde lo dejaste|\w/);
      await page.keyboard.press('ArrowLeft');
    }
    // Terminarlo con otro elegido: el premio es de su dueño y se vuelve al menú con él señalado.
    await page.keyboard.press('ArrowRight');
    for (let n = 0; (await spotted()) !== 'mina'; n++) (assert.ok(n < 5), await page.keyboard.press('ArrowDown'));
    await page.keyboard.press('Enter');
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 60);
    await page.evaluate(() => { const g = window.tanido; g.talk.hide(); const p = g.sim.region.progress; p.done = true; g.dispatch({ type: 'regionDone' }); return g.ready; });
    await advance(page, 20);
    assert.deepEqual(await st(page, '[g.menu.page, g.who.def.id]'), ['capitulo', 'pano']);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    assert.equal(await st(page, 'g.menu.page'), 'golpes');
    await page.keyboard.press('Escape');
    assert.equal(await st(page, 'g.menu.page'), 'capitulo');
    await page.keyboard.press('Enter');
    await advance(page, 20);
    assert.deepEqual(await st(page, '[g.menu.page, g.menu.spotted, g.saves.chosen]'), ['inicio', 'mina', 'yugen']);
    assert.match(await page.locator('.tomo.activa .estado').textContent(), /^Completado\S+ · 0:0\d$/);
    const f = await kept('terminado');
    assert.deepEqual([f.games.pano.won, f.games.yugen.won], [['mina'], undefined]);
    await shot('menu-capitulos');
    // Y la historia arranca con quien era.
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    while (!/^Continuar/.test(await line())) await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await page.evaluate(() => window.tanido.ready);
    await advance(page, 5);
    assert.deepEqual(await st(page, '[g.level, g.who.def.id, g.sim.player.weapon]'), ['caida', 'yugen', 'vigilia']);
    assert.deepEqual(errors, []);
  },

  async menuMedidas({ page, errors }) {
    // Nada se corta ni se pisa, en el peor caso: todas las filas, notas largas y horas de más.
    const caida = { checkpoint: 'cima', cleared: [], rung: [], echoes: [], learned: [], boss: 3, done: true, time: 5000, deaths: 0 };
    const games = Object.fromEntries(Object.entries({ mario: 'tejados', pano: 'mina', yugen: 'teatro', ina: 'ronda', tanedora: 'grieta' }).map(([who, id]) => [who, { weapon: { mario: 'barra', pano: 'pala', yugen: 'meridiana', ina: 'penultima', tanedora: 'badajo' }[who], regions: { caida, colmena: { ...caida, checkpoint: 'postigo', done: false, boss: 0 } }, last: 'colmena', won: [id], marks: { [id]: { best: 3599, grade: 5 } } }]));
    await page.evaluate((v) => localStorage.setItem('tanido.partidas.v2', JSON.stringify(v)), { chosen: 'tanedora', games });
    await page.reload();
    await page.waitForFunction(() => window.tanido?.foyer);
    await manual(page);
    await page.evaluate(() => { window.escritorio = { salir() {} }; window.tanido.menu.show('inicio'); });
    for (const [width, height] of [[1280, 720], [1920, 1080], [1366, 768], [1600, 900], [2560, 1440]]) {
      await page.setViewportSize({ width, height });
      for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown']) {
        await page.keyboard.press(k);
        const bad = await page.evaluate(() => {
          const out = [];
          const box = (n) => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()].filter((b) => b.width > 1); };
          // Cada trozo de texto, con su sitio: dos no pueden pisarse ni salirse de la pantalla.
          const walk = document.createTreeWalker(document.querySelector('.panel'), NodeFilter.SHOW_TEXT);
          const all = [];
          for (let t = walk.nextNode(); t; t = walk.nextNode()) if (t.data.trim() && !t.parentElement.closest('svg')) for (const b of box(t)) all.push([t.data.slice(0, 24), b]);
          for (const [i, [a, p]] of all.entries()) {
            if (p.left < 0 || p.top < 0 || p.right > innerWidth || p.bottom > innerHeight) out.push(`fuera: ${a}`);
            for (const [b, q] of all.slice(i + 1)) if (a !== b && Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 6) out.push(`${a} pisa ${b}`);
          }
          for (const l of document.querySelectorAll('.doble .lista')) if (l.scrollHeight > l.clientHeight + 1) out.push(`no cabe: ${l.className} ${l.scrollHeight}/${l.clientHeight}`);
          return out;
        });
        assert.deepEqual(bad, [], `${width}×${height}`);
      }
      await page.keyboard.press('ArrowLeft');
    }
    assert.deepEqual(errors, []);
  },

  async menus({ page, shot }) {
    // Controles y movimientos se consultan en la pausa.
    await enter(page);
    await pause(page);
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
