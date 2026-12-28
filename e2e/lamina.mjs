// Lámina de un personaje quieto con luz de estudio: varias vistas en una sola imagen, y junto a los demás.
// Sale de las fuentes, así que sirve antes de meterlo en el reparto. Uso: TANIDO_QUIEN=ina node e2e/lamina.mjs <nombre> [vista...]
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { OUT, launch, manual } from './lib.mjs';

const who = process.env.TANIDO_QUIEN ?? 'ina';
const [name = 'lamina', ...only] = process.argv.slice(2);
/** Tamaño en la lámina, rumbo de la cámara, altura a la que mira, distancia, campo y postura. */
const VIEWS = {
  frente: { w: 560, h: 900 }, perfil: { w: 640, h: 900, ang: 90 }, espalda: { w: 560, h: 900, ang: 180 }, rostro: { w: 640, h: 900, ang: 20, y: 1.74, dist: 3, fov: 8.6 },
  desenvaina: { w: 800, h: 900, ang: 22, pose: 'desenvaina' }, listo: { w: 800, h: 900, pose: 'listo' }, 'listo-perfil': { w: 800, h: 900, ang: -90, pose: 'listo' },
  saca: { w: 800, h: 900, ang: 215, pose: 'saca' }, apunta: { w: 800, h: 900, ang: -40, pose: 'apunta' }, juntos: { w: 1680, h: 900, all: true, dist: 9.4, fov: 19, y: 1.05 },
};
const g = await launch({ width: 900, height: 900, live: true });
const { page } = g;
await manual(page);
await page.waitForFunction(() => window.tanido?.foyer, null, { timeout: 60000 });
const url = await page.evaluate(async ({ who, views }) => {
  const g = window.tanido, f = g.foyer, D = Math.PI / 180;
  g.settings.quality = 'alta'; g.view.configure(g.camera);
  const [looks, { Performer }] = await Promise.all([import(`/src/render/characters/${who}/look.ts`), import('/src/render/performer.ts')]);
  const quiet = () => {}, first = f.actors[0];
  const look = looks[`${who.toUpperCase()}_LOOK`];
  const old = f.actors.filter((a) => a.who.def.id !== who);
  const me = { sim: await first.sim.constructor.create(first.sim.level, 7, 'tanedora'), performer: new Performer(f.scene, look, { shake: quiet, kick: quiet, jolt: quiet, screenFlash: quiet }), look };
  me.performer.present(0.1);
  const all = [...old.slice(0, 2), me, ...old.slice(2)];
  const lights = [];
  f.scene.traverse((o) => { if (o.isLight) lights.push(o); });
  const [hemi, key, rim] = [lights.find((l) => l.isHemisphereLight), ...lights.filter((l) => l.isDirectionalLight)];
  const keep = new Set([...all.map((a) => a.performer.group), ...lights]);
  for (const o of f.scene.children) if (!keep.has(o) && !lights.some((l) => l.target === o)) o.visible = false;
  for (const l of lights) if (l.isPointLight) l.intensity = 0;
  const C = hemi.color.constructor;
  key.castShadow = false; hemi.intensity = 1.5; hemi.color.set(0xe4e6ff); hemi.groundColor.set(0x584a5c); key.color.set(0xfff4e8);
  f.scene.background = new C(0x3a3d55);
  const still = { mx: 0, mz: 0, pressed: 0, held: 0, camYaw: 0 };
  const shoot = ({ w, h, ang = 0, y = 1.02, dist = 7.2, fov = 17, all: duo, pose = null }) => {
    all.forEach((a, i) => {
      a.performer.group.visible = duo || a === me;
      const x = duo ? (i - 2) * 0.98 : a === me ? 0 : 40 + i * 3;
      if (a === me) a.performer.rig.hold(pose);
      a.sim.player.respawnAt(x, 0.02, 0, 0);
      if (a.performer.rig.footing) {
        // Los pies nacen donde los pide el reposo.
        const o = a === me ? a.performer.rig.held.pose : a.who.look.rest[a.who.look.shows];
        a.performer.rig.footing.feet.forEach((ft, k) => { ft.lock.set(x + (k ? o.fx : o.rx), 0.06, k ? o.fz : o.rz); ft.at.copy(ft.lock); ft.planted = true; });
      }
      a.sim.player.weapon = a === me ? look.shows : a.who.look.shows;
      for (let n = 0; n < (a.performer.group.visible ? 110 : 0); n++) a.sim.step(still), a.performer.update(a.sim.player, { alpha: 1, dt: 1 / 60, sdt: 1 / 60, rank: 0 });
    });
    g.view.resize(w, h);
    const c = f.camera, a = ang * D;
    c.clearViewOffset(); c.fov = fov; c.aspect = w / h; c.up.set(0, 1, 0);
    c.position.set(Math.sin(a) * dist, y + 0.12, Math.cos(a) * dist); c.lookAt(0, y, 0); c.updateProjectionMatrix(); c.updateMatrixWorld();
    key.intensity = 2.9; key.position.set(Math.sin(a - 0.7) * 6, 6, Math.cos(a - 0.7) * 6); key.target.position.set(0, 1, 0); key.target.updateMatrixWorld();
    rim.intensity = 2.4; rim.position.set(Math.sin(a + 2.5) * 6, 4, Math.cos(a + 2.5) * 6); rim.color.set(0xa99cff); rim.target.position.set(0, 1, 0);
    f.scene.updateMatrixWorld(true);
    g.view.render(c, f.scene);
    const cv = document.querySelector('#lienzo'), o = document.createElement('canvas');
    o.width = w; o.height = h; o.getContext('2d').drawImage(cv, 0, 0, w, h);
    return o;
  };
  // En filas de hasta 2400 píxeles.
  const rows = [[]];
  let x = 0;
  for (const v of views) {
    if (x + v.w > 2400) rows.push([]), (x = 0);
    rows.at(-1).push(shoot(v)); x += v.w;
  }
  const out = document.createElement('canvas');
  out.width = Math.max(...rows.map((r) => r.reduce((s, c) => s + c.width, 0))); out.height = rows.reduce((s, r) => s + Math.max(...r.map((c) => c.height)), 0);
  const ctx = out.getContext('2d');
  let top = 0;
  for (const r of rows) { let left = 0; for (const c of r) ctx.drawImage(c, left, top), (left += c.width); top += Math.max(...r.map((c) => c.height)); }
  return out.toDataURL('image/jpeg', 0.9);
}, { who, views: (only.length ? only : Object.keys(VIEWS)).map((n) => VIEWS[n]) });
const file = path.join(OUT, `${name}.jpg`);
writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
console.log(file, g.errors);
await g.close();
process.exit(0);
