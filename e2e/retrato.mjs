// Retratos de un cuerpo quieto: frente, tres cuartos, perfil y espalda con luz de estudio, silueta y
// comparación con la Tañedora. Uso: npm run retrato -- <carpeta> [vista...]   (compila antes)
// Con TANIDO_QUIEN=tanedora, mario o pano se retrata a ese; los dos últimos salen de las fuentes, no de la compilación. Con TANIDO_DIST=<dist> se retrata otra compilación.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { OUT, launch, manual } from './lib.mjs';

const [folder = 'retrato', ...only] = process.argv.slice(2);
const dir = path.join(OUT, folder);
mkdirSync(dir, { recursive: true });
const who = process.env.TANIDO_QUIEN ?? 'yugen';
const g = await launch({ width: 900, height: 1200, scale: 2, live: who === 'mario' || who === 'pano' });
const { page } = g;
await manual(page);
await page.evaluate(() => localStorage.setItem('tanido.partidas.v2', JSON.stringify({ chosen: 'yugen', games: {} })));
await page.reload();
await page.waitForFunction(() => window.tanido?.foyer, null, { timeout: 30000 });
await manual(page);
await page.evaluate(async (who) => {
  const [mario, solo] = [who === 'mario' || who === 'pano', who !== 'yugen'];
  const g = window.tanido, f = g.foyer, D = Math.PI / 180;
  g.settings.quality = 'alta'; g.view.configure(g.camera);
  const [tan, yug] = ['tanedora', 'yugen'].map((id) => f.actors.find((a) => a.who.def.id === id));
  // Ocupa el sitio de la Tañedora: puede no estar aún en el reparto.
  if (mario) {
    const [looks, { Performer }] = await Promise.all([import(`/src/render/characters/${who}/look.ts`), import('/src/render/performer.ts')]);
    const quiet = () => {};
    tan.performer.group.visible = false;
    tan.performer = new Performer(f.scene, looks[`${who.toUpperCase()}_LOOK`], { shake: quiet, kick: quiet, jolt: quiet, screenFlash: quiet });
  }
  const mine = who === 'pano' ? 'pala' : mario ? 'barra' : 'badajo';
  const V = f.look.constructor;
  // Solo personajes y luces: el decorado estorba para juzgar la figura.
  const lights = [];
  f.scene.traverse((o) => { if (o.isLight) lights.push(o); });
  const [hemi, key, rimL] = [lights.find((l) => l.isHemisphereLight), ...lights.filter((l) => l.isDirectionalLight)];
  const keep = new Set([tan.performer.group, yug.performer.group, ...lights]);
  for (const o of f.scene.children) if (!keep.has(o) && !(o.isObject3D && lights.includes(o.target))) o.visible = false;
  for (const l of lights) if (l.isPointLight) l.intensity = 0;
  const C = hemi.color.constructor;
  const Basic = yug.performer.rig.ghost.parts.head.mesh.material.constructor;
  const flat = new Basic({ color: 0x05060c, side: 2 });
  key.castShadow = false; hemi.intensity = 1.5; hemi.color.set(0xe4e6ff); hemi.groundColor.set(0x584a5c); key.color.set(0xfff4e8);
  f.walk = () => {};
  const place = (a, x, weapon, rest) => {
    const p = a.sim.player, r = a.performer.rig;
    p.weapon = weapon; if (Math.abs(p.pos.x - x) > 0.05) { p.respawnAt(x, 0.02, 0, 0); if (r.footing) r.footing.feet.forEach((ft, i) => { ft.lock.set(x + (i ? 0.17 : -0.17), 0.06, i ? 0.05 : -0.03); ft.at.copy(ft.lock); ft.planted = true; }); }
    r.rest = { [weapon]: rest };
    a.performer.shade(1);
    if (r.sheathe) { r.sheathe = () => { r.stowed = true; r.stowK = 1; }; }
  };
  const calm = { hy: -0.02, hp: 0, hw: 0, hr: 0, cp: 0, cw: 0, cr: 0, kp: 0, kw: 0, two: 0, lhx: 0.1, lhy: -0.6, lhz: 0.12, rx: -0.17, rz: -0.03, fx: 0.17, fz: 0.05 };
  const still = { mx: 0, mz: 0, pressed: 0, held: 0, camYaw: 0 };
  window.R = {
    /** quién: 'yugen' | 'juntos'; ang: grados alrededor; look/dist/fov: encuadre. */
    shot({ duo = false, ang = 0, y = 1.13, dist = 7.8, fov = 20, w = 900, h = 1200, dark = false, rank = 0, dx = 0, pose = {}, stowed = false }) {
      place(yug, duo ? 0.62 : solo ? 40 : 0, 'meridiana', { ...calm, ...pose });
      place(tan, duo ? -0.62 : solo ? 0 : 40, mine, stowed && mario ? { ...tan.performer.look.rest[mine], ...{ hx: 0, hr: 0, cr: 0, rhx: -0.07, rhy: -0.6, rhz: 0.1, lhy: -0.6 } } : tan.performer.look.rest[mine]);
      if (mario) tan.performer.rig.keep = stowed;
    tan.performer.group.visible = duo || solo;
      yug.performer.group.visible = duo || !solo;
      for (let i = 0; i < 150; i++) for (const a of [tan, yug]) a.sim.step(still), a.performer.update(a.sim.player, { alpha: 1, dt: 1 / 60, sdt: 1 / 60, rank: a === yug ? rank : 0 });
      g.view.resize(w, h);
      const c = f.camera, a = ang * D;
      c.clearViewOffset(); c.fov = fov; c.aspect = w / h; c.up.set(0, 1, 0);
      c.position.set(Math.sin(a) * dist + dx * Math.cos(a), y + 0.1, Math.cos(a) * dist - dx * Math.sin(a));
      c.lookAt(dx * Math.cos(a), y, -dx * Math.sin(a)); c.updateProjectionMatrix(); c.updateMatrixWorld();
      key.intensity = 2.7; key.position.set(Math.sin(a - 0.7) * 6, 6, Math.cos(a - 0.7) * 6); key.target.position.set(0, 1, 0); key.target.updateMatrixWorld();
      rimL.intensity = 2.2; rimL.position.set(Math.sin(a + 2.5) * 6, 4, Math.cos(a + 2.5) * 6); rimL.color.set(0x8fa0ff); rimL.target.position.set(0, 1, 0);
      f.scene.background = new C(dark ? 0xd9dce6 : 0x2c2f45);
      f.scene.overrideMaterial = dark ? flat : null;
      // En silueta solo cuentan los cuerpos y las armas: fuera chispas, halos y ondas.
      const hidden = [];
      if (dark) f.scene.traverse((o) => { if (o.visible && o.material && (o.material.transparent || o.isPoints)) { o.visible = false; hidden.push(o); } });
      f.scene.updateMatrixWorld(true);
      g.view.render(c, f.scene);
      for (const o of hidden) o.visible = true;
      const cv = document.querySelector('#lienzo');
      const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; o.getContext('2d').drawImage(cv, 0, 0);
      return o.toDataURL('image/jpeg', 0.9);
    },
    /** Alto y ancho del cuerpo sin armas ni telas. */
    size() {
      const r = (solo ? tan : yug).performer.rig, skip = /hammer|pala|barra|trigo|sword|horn|ring|pendulum|cord/, v = new V();
      let [x0, x1, y0, y1] = [9, -9, 9, -9];
      R.shot({});
      for (const { part, id, m } of r.frame.slice(0, r.frameN)) {
        if (skip.test(part)) continue;
        const p = r.ghost.parts[id].mesh.geometry.getAttribute('position');
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      }
      let tris = (r.skin?.mesh.geometry.index.count ?? 0) / 3; for (const k in r.solid.parts) tris += (r.skin?.has(k) ? r.ghost : r.solid).parts[k].mesh.geometry.getAttribute('position').count / 3;
      const end = r.hands[0].clone().lerp(r.tip, r.shaft / (r.shaft + 0.2));
      if (mario) { const b = r.solid.parts[mine].mesh; const at = b.matrix.clone(); b.getMatrixAt(0, at); end.set(0, r.shaft, 0).applyMatrix4(at); }
      return { punta: +end.y.toFixed(3), alto: +(y1 - y0).toFixed(3), suelo: +y0.toFixed(3), ancho: +(x1 - x0).toFixed(3), triangulos: tris };
    },
  };
}, who);
const solo = who !== 'yugen';
const VIEWS = {
  frente: {}, 'tres-cuartos': { ang: 38 }, 'tres-cuartos-2': { ang: -38 }, perfil: { ang: 90 }, 'perfil-2': { ang: -90 }, espalda: { ang: 180 }, 'espalda-tres-cuartos': { ang: 218 },
  silueta: { dark: true }, 'silueta-perfil': { dark: true, ang: 90 },
  juntos: { duo: true, w: 1200, h: 1200, dist: 7.6, y: 1.12, fov: 22 }, 'juntos-silueta': { duo: true, dark: true, w: 1200, h: 1200, dist: 7.6, y: 1.12, fov: 22 },
  rostro: { y: 1.83, dist: 3.2, fov: 12, w: 1000, h: 1000, ang: 14 }, 'rostro-perfil': { y: 1.83, dist: 3.2, fov: 12, w: 1000, h: 1000, ang: 88 },
  brazo: { y: 1.25, dist: 3.4, fov: 14, w: 1000, h: 1000, ang: -50, dx: 0.1 }, 'brazo-encendido': { y: 1.25, dist: 3.4, fov: 14, w: 1000, h: 1000, ang: -50, dx: 0.1, rank: 5 },
};
for (const [name, v] of Object.entries(VIEWS)) {
  if (only.length && !only.includes(name)) continue;
  const url = await page.evaluate((x) => window.R.shot(x), solo ? { ...v, w: 1280, h: 720, stowed: /perfil|espalda/.test(name) } : v);
  writeFileSync(path.join(dir, `${name}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
}
console.log(dir, JSON.stringify(await page.evaluate(() => window.R.size())), g.errors);
await g.close();
process.exit(0);
