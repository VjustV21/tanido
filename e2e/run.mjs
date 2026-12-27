// Verificación en navegador real. Uso: npm run build && npm run e2e [-- nombre ...]
import assert from 'node:assert/strict';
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
const enter = async (page, setup = '') => {
  await manual(page);
  await page.keyboard.press('Enter');
  await advance(page, 4);
  if (setup) await page.evaluate((s) => new Function('g', s)(window.tanido), setup);
};
const click = async (page, button = 'left') => {
  await page.mouse.down({ button });
  await page.mouse.up({ button });
};

const cases = {
  async tiempoReal({ page, shot }) {
    // Sin modo manual: el bucle de verdad, con teclas sostenidas.
    await page.keyboard.press('Enter');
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
    await page.evaluate(() => {
      const pad = { connected: true, mapping: 'standard', id: 'prueba', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => [pad];
      window.pad = (b, on) => (pad.buttons[b] = { pressed: on, value: on ? 1 : 0 });
      window.stick = (i, v) => (pad.axes[i] = v);
      window.buzz = [];
      pad.vibrationActuator = { playEffect: async (_, p) => window.buzz.push(p), reset: async () => window.buzz.push(null) };
    });
    const tap = async (b, hold = 2) => {
      await page.evaluate((k) => window.pad(k, true), b);
      await advance(page, hold);
      await page.evaluate((k) => window.pad(k, false), b);
      await advance(page, 1);
    };
    await manual(page);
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

  async menus({ page, shot }) {
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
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
