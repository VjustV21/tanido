// Láminas de animación: cada golpe de un arma en sus fases, de frente, de lado y de espaldas.
// Uso: npm run golpes -- <carpeta> [lámina... | arma]   (compila antes). Armas: cuerdas, meridiana, vigilia. Mario: `m-*`, láminas resumen. Ina: `i-*`
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { OUT, launch, manual } from './lib.mjs';

const [folder = 'golpes', ...only] = process.argv.slice(2);
const dir = path.join(OUT, folder);
mkdirSync(dir, { recursive: true });

const WHIPS = ['c1', 'c2', 'c3', 'c4', 'ch1', 'ch2', 'ch3', 'clh', 'cllh', 'claunch', 'cestela', 'ccontra', 'ca1', 'ca2', 'ca3', 'ca4', 'crelift', 'pesca'];
const YUGEN = {
  meridiana: ['m1', 'm2', 'm3', 'm4', 'mh1', 'mh2', 'mh3', 'mlh', 'mllh', 'mlaunch', 'mdodge', 'mcontra', 'mrel', 'ma1', 'ma2', 'ma3', 'mrelift', 'marel', 'mplunge'],
  vigilia: ['v1', 'v2', 'v3', 'v4', 'vsoplo', 'vh1', 'vh2', 'vlarga', 'vlh', 'vllh', 'vlaunch', 'vdodge', 'vcontra', 'vrel', 'va1', 'va2', 'va3', 'vrelift', 'vpica', 'varel'],
};
const YUGEN_SCENES = ['y-rostro', 'y-boca', 'y-reposo', 'y-espalda', 'y-carrera', 'y-carrera-saxo', 'y-relevo', 'y-carga', 'y-cancela', 'y-cancela-saxo', 'y-gancho', 'y-gancho-saxo', 'y-sellos', 'y-repique', 'y-repique-saxo', 'y-paso', 'y-paso-saxo', 'y-tambaleo', 'y-caida', 'y-esquiva', 'y-esquiva-saxo', 'y-pared', 'y-pared-saxo'];
const SCENES = ['reposo', 'carrera', 'saque', 'combo', 'combo-aereo', 'atraccion', 'gancho-trae', 'gancho-va', 'relevo', 'cancelaciones'];
const MARIO = ['m-andares', 'm-tierra', 'm-aire', 'm-gatos', 'm-cadena', 'm-eructo', 'm-pelajes'];
const INA = ['i-armas', 'i-oni'];
const all = [...SCENES, ...MARIO, ...INA, ...WHIPS, ...YUGEN_SCENES, ...YUGEN.meridiana, ...YUGEN.vigilia];
const wanted = only.length ? all.filter((n) => only.some((o) => n === o || YUGEN[o]?.includes(n) || (o === 'cuerdas' && (SCENES.includes(n) || WHIPS.includes(n))) || (o.endsWith('*') && n.startsWith(o.slice(0, -1))))) : all;

const g = await launch({ width: 960, height: 640 });
const { page } = g;
await manual(page);
const who = wanted.some((n) => SCENES.includes(n) || WHIPS.includes(n)) ? 'tanedora' : wanted.some((n) => MARIO.includes(n)) ? 'mario' : wanted.some((n) => INA.includes(n)) ? 'ina' : 'yugen';
if (who !== 'tanedora') {
  await page.evaluate((chosen) => localStorage.setItem('tanido.partidas.v2', JSON.stringify({ chosen, games: {} })), who);
  await page.reload();
  await page.waitForFunction(() => window.tanido, null, { timeout: 30000 });
  await manual(page);
}
await page.evaluate(() => window.tanido.go('sala'));
await page.evaluate(() => {
  const g = window.tanido;
  document.querySelectorAll('#ayuda,#aviso').forEach((n) => (n.style.visibility = 'hidden'));
  const { sim, camera } = g;
  const cv = document.querySelector('#lienzo');
  sim.debug.freezeAi = sim.debug.invincible = true;
  camera.shakeScale = 0;
  const real = camera.update.bind(camera);
  camera.update = (...a) => real(...a);
  const Z = 6;
  const L = (window.lam = {
    cells: [], cols: 0,
    dist: 6.2, high: 1.15, views: [['frente', 0.35], ['lado', Math.PI / 2], ['espaldas', Math.PI - 0.35]],
    step(n = 1) { for (let i = 0; i < n; i++) g.frame(1 / 60 + 1e-9); },
    press(...acts) {
      const own = g.input.frame.bind(g.input);
      let used = false;
      g.input.frame = (y) => {
        const f = own(y);
        if (!used) { for (const a of acts) f.pressed |= L.act[a]; used = true; if (!L.held && !L.move) g.input.frame = own; }
        if (L.held) f.held |= L.act[L.held];
        if (L.move) [f.mx, f.mz] = L.move;
        return f;
      };
    },
    act: {},
    /** Dibuja el instante actual desde cada vista: una columna de la lámina. */
    snap(label) {
      const p = sim.player;
      const at = L.focus ?? { x: p.pos.x, y: p.pos.y, z: p.pos.z };
      L.views.forEach(([name, a], row) => {
        const yaw = Math.PI + a;
        camera.cam.position.set(at.x + Math.sin(yaw) * L.dist, at.y + L.high + 0.5, at.z + Math.cos(yaw) * L.dist);
        camera.cam.up.set(0, 1, 0);
        camera.cam.lookAt(at.x, at.y + L.high, at.z);
        camera.cam.fov = L.fov ?? 42;
        camera.cam.updateProjectionMatrix();
        camera.cam.updateMatrixWorld();
        g.draw();
        const c = document.createElement('canvas');
        c.width = 420; c.height = 280;
        const x = c.getContext('2d');
        x.drawImage(cv, 0, 0, 420, 280);
        x.fillStyle = '#fff'; x.font = '15px sans-serif';
        if (row === 0) x.fillText(label, 8, 18);
        if (L.cells.length < 1) x.fillText(name, 8, 270);
        (L.cells[row] ??= []).push(c);
      });
    },
    sheet() {
      const rows = L.cells.length; const n = L.cells[0].length; const wide = Math.min(L.wide ?? 5, n); const bands = Math.ceil(n / wide);
      const c = document.createElement('canvas'); c.width = 420 * wide; c.height = (280 * rows + 6) * bands;
      const x = c.getContext('2d');
      L.cells.forEach((r, j) => r.forEach((k, i) => x.drawImage(k, (i % wide) * 420, Math.floor(i / wide) * (280 * rows + 6) + j * 280)));
      L.cells = [];
      return c.toDataURL('image/jpeg', 0.86);
    },
    /** Escena limpia: ella mira hacia -Z con un Pábilo inmóvil delante. */
    reset({ dist = 3, h = 0, foe = 'pabilo', y = h, w = 'cuerdas' } = {}) {
      sim.clearHostiles();
      for (const d of sim.debris.items) d.life = Math.min(d.life, 1);
      L.held = L.move = L.focus = L.fov = null;
      L.dist = 6.2; L.high = h ? 0.9 : 1.15;
      const p = sim.player;
      p.weapon = w;
      p.respawnAt(0, 0.05, Z, Math.PI);
      camera.snap({ x: 0, y: 0, z: Z }, Math.PI);
      L.foe = foe ? sim.spawn(foe, { x: 0, y: 0.05, z: Z - dist }, 0) : null;
      if (L.foe) { L.foe.hp = 9999; L.step(45); } else L.step(20);
      if (h) {
        p.respawnAt(0, h, Z, Math.PI); p.grounded = false; p.fsm.go('aire'); p.vel.y = 3;
        if (L.foe && y) { L.foe.pos.y = y; L.foe.grounded = false; L.foe.fsm.go('aire'); L.foe.vel.y = 3; }
        L.step(2);
      }
    },
    phase() {
      const p = sim.player; const d = p.attack; if (!d) return 9;
      const k = (n) => Math.max(1, Math.round((n * 60) / 1000)); const t = p.fsm.t;
      const s = k(d.startup), a = k(d.active);
      return t < s ? t / s : t < s + a ? 1 + (t - s) / a : 2 + (t - s - a) / k(d.recovery);
    },
    until(f, max = 120) { let n = 0; while (!f() && n++ < max) L.step(); return n; },
  });
});
// Las máscaras de acción se leen del código para no duplicarlas.
const act = Object.fromEntries([...readFileSync(new URL('../src/input/actions.ts', import.meta.url), 'utf8').matchAll(/^  (\w+): (\d+),$/gm)].map((m) => [m[1], Number(m[2])]));
await page.evaluate((m) => (window.lam.act = m), act);

const run = {
  reposo: `L.reset({foe:null}); L.dist=3.4; L.high=1; L.snap('reposo'); L.step(40); L.snap('reposo +40'); g.sim.player.weapon='badajo'; L.step(30); L.snap('con el Badajo');`,
  carrera: `L.reset({foe:null}); L.dist=4; L.high=1; L.move=[0,-1]; L.press(); L.step(24); for(let i=0;i<4;i++){L.step(5);L.snap('carrera '+i);} L.press('jump'); L.step(6); L.snap('salto'); L.step(12); L.snap('en el aire'); L.step(14); L.snap('caída'); L.press('dodge'); L.step(5); L.snap('esquiva');`,
  saque: `L.reset({}); L.dist=4.6; L.press('light'); for(let i=0;i<9;i++){L.step(1); L.snap('tick '+(i+1));}`,
  combo: `L.reset({dist:3.2}); L.dist=7; for(const n of ['c1','c2','c3','c4']){L.press('light'); L.until(()=>g.sim.player.attack?.id===n,60); for(const f of [0.6,1.02,1.9]){L.until(()=>L.phase()>=f||g.sim.player.attack?.id!==n,60); L.snap(n+' '+f);} } L.until(()=>L.phase()>=2.9,60); L.snap('final'); L.step(8); L.snap('recogida +8'); L.step(10); L.snap('+18');`,
  'combo-aereo': `L.reset({h:3.2,dist:2.8}); L.dist=7; for(const n of ['ca1','ca2','ca3','ca4']){L.press('light'); L.until(()=>g.sim.player.attack?.id===n,60); for(const f of [0.6,1.02,1.9]){L.until(()=>L.phase()>=f||g.sim.player.attack?.id!==n,60); L.snap(n+' '+f);} } L.until(()=>g.sim.player.grounded,90); L.step(4); L.snap('al caer');`,
  atraccion: `L.reset({dist:6}); L.dist=9; L.press('heavy'); L.until(()=>g.sim.player.attack?.id==='ch1',30); for(const f of [0.4,0.8,1.02]){L.until(()=>L.phase()>=f,60);L.snap('ch1 '+f);} L.until(()=>g.sim.player.freeze<=0,20); for(let i=0;i<6;i++){L.step(4);L.snap('tirón +'+(i+1)*4);}`,
  'gancho-trae': `L.reset({dist:7}); L.dist=9; L.press('hook'); for(let i=0;i<9;i++){L.step(i<4?3:4);L.snap('t '+g.sim.player.state+' '+i);}`,
  'gancho-va': `L.reset({dist:9}); L.dist=8; L.held='hook'; L.press('hook'); for(let i=0;i<9;i++){L.step(3);L.snap('t '+(g.sim.player.hook?.mode??g.sim.player.state)+' '+i);}`,
  relevo: `L.reset({}); L.dist=4.6; L.press('light'); L.step(1); L.until(()=>L.phase()>=1.5,60); L.snap('c1'); L.press('swap'); L.step(1); L.snap('cambio +1'); L.step(3); L.snap('+4'); L.step(5); L.snap('+9'); L.step(8); L.snap('+17'); L.step(14); L.snap('+31'); L.press('swap'); L.step(3); L.snap('vuelta +3'); L.step(9); L.snap('+12'); L.press('light'); L.step(4); L.snap('ataque +4');`,
  cancelaciones: `for(const [a,n] of [['dodge','esquiva'],['parry','parada'],['jump','salto'],['swap','cambio']]){L.reset({}); L.dist=5; L.press('light'); L.step(1); L.until(()=>L.phase()>=(a==='jump'?2:1.5),60); if(a==='jump')L.step(4); L.press(a); L.step(2); L.snap(n+' +2'); L.step(5); L.snap('+7'); L.step(8); L.snap('+15');}`,
};
for (const [w, ids] of Object.entries(YUGEN)) {
  for (const id of ids) {
    const air = /^[mv](a\d|relift|arel|plunge|pica)/.test(id);
    run[id] = `L.reset({w:'${w}',dist:${id === 'vsoplo' ? 1.6 : id === 'vlarga' ? 6 : w === 'vigilia' ? 4 : 2.6},h:${air ? 3.2 : 0}}); L.dist=${w === 'vigilia' ? 6 : 6.8}; const p=g.sim.player; ${id === 'vlarga' ? "p.attackButton=L.held='heavy'; L.press();" : ''} p.startAttack('${id}');
  for(const f of ${id === 'vlarga' ? '[0.5,1.02]' : '[0.05,0.35,0.65,0.86,1.02,1.4,1.95,2.3,2.7]'}){L.until(()=>L.phase()>=f||p.attack?.id!=='${id}',${id === 'mplunge' ? 12 : 90}); L.snap('${id} '+f.toFixed(2));} ${id === 'vlarga' ? "for(let i=0;i<5;i++){ if(i===2) L.move=[1,0]; L.step(14); L.snap('sostenida '+i);} L.held=null; L.step(8); L.snap('suelta');" : ''} L.until(()=>p.state!=='ataque',60); L.step(8); L.snap('después +8');`;
  }
}
const near = "L.dist=5; L.fov=16; L.high=1.32;";
Object.assign(run, {
  'y-rostro': `L.reset({w:'vigilia',foe:null}); L.dist=4.5; L.fov=14; L.high=1.5; L.step(30); L.snap('en las manos'); L.reset({w:'meridiana',foe:null}); L.dist=4.5; L.fov=14; L.high=1.5; L.step(30); L.snap('Meridiana');`,
  'y-boca': `for (const id of ['v1','v3','v4','vh1','vlaunch','vlarga']) { L.reset({w:'vigilia',foe:null}); ${near} if(id==='vlarga'){g.sim.player.attackButton=L.held='heavy';L.press();} g.sim.player.startAttack(id); for(const f of [1.02,1.7]){L.until(()=>L.phase()>=f||L.phase()>=9,70); L.snap(id+' '+f);} L.held=null; }`,
});
const yw = (n) => (n.endsWith('saxo') ? 'vigilia' : 'meridiana');
Object.assign(run, {
  'y-reposo': `L.dist=3.6; for (const w of ['meridiana','vigilia']) { L.reset({w,foe:null}); L.dist=3.6; L.high=1; L.step(40); L.snap(w); } L.reset({w:'meridiana',foe:null}); L.dist=3.6; L.high=1; L.step(230); L.snap('guardada'); L.press('light'); L.step(3); L.snap('saca +3'); L.step(4); L.snap('+7');`,
  'y-espalda': `L.reset({w:'meridiana',foe:null}); L.dist=4.4; L.high=1; L.step(230); L.move=[0,-1]; L.press(); for(let i=0;i<5;i++){L.step(7);L.snap('guardada, corre '+i);} L.press('jump'); L.step(10); L.snap('salto'); L.step(16); L.snap('caída');`,
  'y-relevo': `L.reset({w:'meridiana',dist:2.6}); L.dist=5; L.press('light'); L.step(1); L.until(()=>L.phase()>=1.6,60); L.snap('m1'); L.press('swap'); L.step(2); L.snap('cambio +2'); L.press('light'); for (const n of [3,3,4,5]) { L.step(n); L.snap((g.sim.player.attack?.id??'-')+' +'+n); } L.until(()=>L.phase()>=2.4,60); L.press('swap'); L.step(2); L.snap('vuelta +2'); L.press('light'); for (const n of [3,4,4,5]) { L.step(n); L.snap((g.sim.player.attack?.id??'-')+' +'+n); }`,
  'y-carga': `L.reset({w:'meridiana',dist:2.6}); L.dist=5.6; L.held='heavy'; L.press('heavy'); for(const n of [8,24,24,24]){L.step(n);L.snap('carga '+g.sim.player.charge.toFixed(2));} L.held=null; for(const n of [3,3,3,4,10]){L.step(n);L.snap('suelta +'+n);}`,
  'y-sellos': `L.reset({w:'vigilia',dist:4}); L.dist=6.5; for(const n of [1,2,3]){g.sim.player.startAttack('v'+n); L.until(()=>L.foe.seals>=n,60); L.step(14); L.snap(n+' sellos');} g.sim.player.weapon='meridiana'; L.step(12); g.sim.player.respawnAt(L.foe.pos.x,0.05,L.foe.pos.z+2.4,Math.PI); L.step(4); g.sim.player.startAttack('mlh'); L.until(()=>!L.foe.seals,60); for(const n of [0,3,5,6]){L.step(n);L.snap('detona +'+n);}`,
});
for (const s of ['', '-saxo']) {
  const w = yw(s);
  run['y-carrera' + s] = `L.reset({w:'${w}',foe:null}); L.dist=4; L.high=1; L.move=[0,-1]; L.press(); L.step(24); for(let i=0;i<4;i++){L.step(5);L.snap('carrera '+i);} L.press('jump'); L.step(6); L.snap('salto'); L.step(12); L.snap('en el aire'); L.press('jump'); L.step(8); L.snap('doble'); L.step(20); L.snap('caída'); L.until(()=>g.sim.player.grounded,60); L.press('dodge'); L.step(5); L.snap('esquiva'); L.step(6); L.snap('esquiva +11');`;
  run['y-cancela' + s] = `for(const [a,n] of [['dodge','esquiva'],['parry','parada'],['swap','cambio']]){L.reset({w:'${w}'}); L.dist=4.6; L.press('light'); L.step(1); L.until(()=>L.phase()>=1.5,60); L.press(a); L.step(2); L.snap(n+' +2'); L.step(4); L.snap('+6'); L.step(6); L.snap('+12'); L.step(12); L.snap('+24');}`;
  run['y-gancho' + s] = `L.reset({w:'${w}',dist:7}); L.dist=8; L.press('hook'); for(let i=0;i<5;i++){L.step(3);L.snap('trae '+i);} L.reset({w:'${w}',dist:9}); L.dist=8; L.held='hook'; L.press('hook'); for(let i=0;i<5;i++){L.step(4);L.snap('va '+i);}`;
  run['y-repique' + s] = `L.reset({w:'${w}',dist:2.8,foe:'muneco'}); L.dist=7; g.sim.repique.charge=1; L.press('burst'); L.step(40); L.snap('repique'); g.sim.player.respawnAt(0,0.05,6,Math.PI); L.foe.hp=400; L.press('light'); for(let i=0;i<9;i++){L.step(5);L.snap('+'+(i+1)*5);}`;
}
for (const s of ['', '-saxo']) {
  const w = yw(s);
  // Andando despacio, corriendo, frenada y media vuelta.
  run['y-paso' + s] = `L.reset({w:'${w}',dist:-30}); L.dist=4.2; L.high=0.95; L.move=[0,-0.35]; L.press(); L.step(40); for(let i=0;i<5;i++){L.step(8);L.snap('anda '+g.sim.player.speed.toFixed(1));} L.move=[0,-1]; L.step(30); for(let i=0;i<5;i++){L.step(5);L.snap('corre '+g.sim.player.speed.toFixed(1));} L.move=[0,1]; for(let i=0;i<3;i++){L.step(5);L.snap('media vuelta '+g.sim.player.speed.toFixed(1));} L.move=[0,0]; for(let i=0;i<2;i++){L.step(5);L.snap('frena '+g.sim.player.speed.toFixed(1));}`;
  // Carrera por el muro del patio, y salto desde él.
  run['y-pared' + s] = `L.reset({w:'${w}',foe:null}); L.views=[['frente',-0.5],['lado',-1.5],['espalda',-2.5]]; const p=g.sim.player; p.respawnAt(-19.5,0.05,7,Math.PI); L.dist=4; L.high=1; L.move=[-0.7,-0.7]; L.press(); L.step(6); L.held='jump'; L.press('jump'); L.until(()=>p.state==='pared',60); for(let i=0;i<4;i++){L.step(7);L.snap(p.state+' '+(i+1)*7);} L.press('jump'); L.step(5); L.snap('salta '+p.state);`;
  run['y-esquiva' + s] = `L.reset({w:'${w}',foe:null}); L.dist=4.6; L.high=0.95; L.move=[0,-1]; L.press('dodge'); for(let i=0;i<8;i++){L.step(3);L.snap('esquiva '+(i+1)*3);} L.reset({w:'${w}'}); L.dist=4.6; L.high=0.95; L.press('dodge'); for(let i=0;i<7;i++){L.step(3);L.snap('atrás '+(i+1)*3);}`;
}
run['y-tambaleo'] = `for (const foe of ['sacristan','celador']) { L.reset({w:'meridiana',dist:2.4,foe}); L.dist=7.5; const p=g.sim.player; if(foe==='celador') L.foe.guard=0; p.startAttack('mh1'); L.until(()=>p.freeze>0,60); L.snap(foe+' golpe'); L.until(()=>p.freeze<=0,30); for(let i=0;i<4;i++){L.step(7);L.snap(L.foe.state+' +'+(i+1)*7);} }`;
run['y-caida'] = `for (const h of [1.6,5]) { L.reset({w:'meridiana',foe:null}); g.sim.player.respawnAt(0,h,6,Math.PI); L.dist=4.6; L.high=0.95; L.step(6); L.until(()=>g.sim.player.grounded,90); for(const n of [1,3,4,6,10]){L.step(n);L.snap(h+' m, +'+n);} }`;
for (const id of WHIPS) {
  const air = id.startsWith('ca') || id === 'crelift' || id === 'pesca';
  const isAir = air && !['claunch', 'cllh'].includes(id);
  run[id] = `L.reset({dist:${id.startsWith('ch') || id === 'clh' ? 4.4 : 3},h:${isAir ? 3.2 : 0}${id === 'pesca' ? ',y:0' : ''}}); L.dist=7.4; const p=g.sim.player; p.startAttack('${id}');
  for(const f of [0.3,0.65,0.86,1.02,1.4,1.8,2.2,2.6]){L.until(()=>L.phase()>=f,90); if(L.phase()>=9)break; L.snap('${id} '+f.toFixed(2));} L.until(()=>g.sim.player.state!=='ataque',60); L.step(8); L.snap('después +8');`;
}
// Mario: varios golpes por lámina, una sola vista de tres cuartos.
const sample = (ids, air) => `L.wide=8; L.views=[['',1.15]]; const p=g.sim.player; for(const id of ${JSON.stringify(ids)}){ L.reset({w:'barra',dist:id==='bplunge'?1:2.3,h:${air ? 3.2 : 0},y:id==='bplunge'?0:${air ? 3.2 : 0}}); L.dist=5.2; p.startAttack(id); for(const f of [0.55,1.02,1.5,2.3]){L.until(()=>L.phase()>=f||p.attack?.id!==id,90); L.snap(id+' '+f);} }`;
run['m-tierra'] = sample(['b1', 'b2', 'b3', 'b4', 'bh1', 'bh2', 'bh3', 'blh', 'bllh', 'blaunch', 'bdodge', 'bcontra'], false);
run['m-aire'] = sample(['ba1', 'ba2', 'ba3', 'ba4', 'brelift', 'bplunge'], true);
run['m-gatos'] = `L.wide=6; L.views=[['',1.2]]; const p=g.sim.player; for(const [id,dist,h,frames] of [['t1',5,0,[7,5,8]],['t4',5,0,[12,5,6]],['th1',7,0,[16,8,8]],['tagarra',5,0,[14,12,40]],['tlaunch',3.4,0,[8,5,12]],['tllh',4.5,0,[14,6,7]],['ta3',2.6,3.2,[8,5,12]],['tcontra',2.4,0,[8,6,16]]]){ L.reset({w:'trigo',dist,h,y:h}); L.dist=6.4; L.focus={x:0,y:h*0.7,z:6-dist*0.45}; p.startAttack(id); for(const n of frames){L.step(n); L.snap(id+' '+L.foe.seals);} }`;
run['m-cadena'] = `L.wide=4; L.views=[['',1.2]]; const p=g.sim.player; L.reset({w:'trigo',dist:7}); L.focus={x:0,y:0.3,z:3}; L.dist=8; L.press('hook'); L.step(5); L.snap('lanza'); L.step(7); L.snap('trae '+p.state);
  L.reset({w:'barra',dist:9,foe:'muneco'}); L.focus={x:0,y:0.3,z:2}; L.dist=8.5; L.held='hook'; L.press('hook'); L.step(10); L.snap('va '+p.state); L.step(8); L.snap('va +8'); L.held=null;
  L.reset({w:'trigo',dist:4}); L.focus={x:0,y:0.2,z:4.2}; L.dist=5.5; for(let i=0;i<3;i++){p.startAttack('t'+(1+i%2)); L.step(34);} L.snap('marcas '+L.foe.seals); p.weapon='barra'; p.respawnAt(L.foe.pos.x,0.05,L.foe.pos.z+1.7,Math.PI); L.step(12); p.startAttack('b1'); L.step(7); L.snap('cobra');`;
// El eructo: el gesto de cerca y la nube desde la cámara de la partida.
run['m-eructo'] = `L.wide=4; L.views=[['',1.1]]; const p=g.sim.player; L.reset({w:'trigo',dist:4,foe:'sacristan'}); L.dist=3.6; L.high=0.95; L.step(20); p.startAttack('th1'); L.step(26); g.sim.repique.charge=1; L.press('burst'); for(const [n,s] of [[6,'alza'],[5,'clava'],[20,'coge aire'],[6,'suelta']]){L.step(n);L.snap(s);} L.step(12); L.snap('+12'); L.step(18); L.snap('acaba '+p.state);`;
run['m-pelajes'] = `L.wide=4; L.views=[['',0.9]]; const p=g.sim.player; L.reset({w:'trigo',foe:null}); L.dist=3.4; L.high=0.9; L.step(30); L.snap('en la mano'); L.step(200); L.snap('en la boca'); p.weapon='trigo';
  for(const k of [0,1,2,3]){ p.startAttack('t1'); L.until(()=>g.sim.cats.items.some(c=>c.act==='posa'&&c.t>8),90); const c=g.sim.cats.items.find(c=>c.act==='posa'); if(!c) continue; L.focus={x:c.pos.x,y:c.pos.y,z:c.pos.z}; L.views=[['',Math.PI+c.yaw-Math.PI+0.7+Math.PI]]; L.dist=1.5; L.high=0.2; L.snap('pelaje '+c.coat); L.step(60); }
  p.startAttack('th1'); L.step(16); const c=g.sim.cats.items[2]; L.focus={x:c.pos.x,y:c.pos.y,z:c.pos.z}; L.dist=2; L.high=0.25; L.views=[['',1.2]]; L.snap('galope'); L.step(4); const e=g.sim.cats.items[2]; L.focus={x:e.pos.x,y:e.pos.y,z:e.pos.z}; L.snap('galope +4');`;
run['m-andares'] = `L.wide=7; L.views=[['lado',1.4],['espaldas',2.7]]; const p=g.sim.player; const near=()=>{L.dist=4;L.high=0.95;};
  L.reset({w:'barra',foe:null}); near(); L.step(200); L.snap('quieto'); L.move=[0,-0.35]; L.press(); L.step(40); for(let i=0;i<3;i++){L.step(9);L.snap('anda '+p.speed.toFixed(1));} L.move=[0,-1]; L.step(30); for(let i=0;i<3;i++){L.step(6);L.snap('corre '+p.speed.toFixed(1));}
  L.reset({w:'barra',dist:-9}); near(); L.step(30); L.snap('en guardia'); L.move=[0,-0.35]; L.press(); L.step(50); L.snap('al hombro'); L.move=[0,-1]; L.press('dodge'); L.step(4); L.snap('esquiva +4'); L.step(5); L.snap('+9'); L.move=[0,0]; L.step(30); L.press('parry'); L.step(4); L.snap('parada'); L.step(40); L.press('jump'); L.step(9); L.snap('salto'); L.step(16); L.snap('caída');`;
// Ina: las dos armas y cómo se mueve, en una sola lámina.
run['i-armas'] = `L.wide=6; const p=g.sim.player; const near=(w=2.3,y=0.98)=>{L.dist=9;L.fov=2*Math.atan(w/2/9)*57.3;L.high=y;}; const look=(a)=>{L.views=[['',a]];};
  const mid=()=>{L.focus=L.foe?{x:(p.pos.x+L.foe.pos.x)/2,y:Math.min(p.pos.y,L.foe.pos.y+1),z:(p.pos.z+L.foe.pos.z)/2}:null;};
  const hit=(id,f,o={},a=1.1,w=3)=>{L.reset({w:id[0]==='r'?'ultima':'penultima',dist:2.4,...o}); look(a); p.startAttack(id); for(const k of f){L.until(()=>L.phase()>=k,90); mid(); near(w,1.1); L.snap(id+' '+k);} };
  look(2.75); L.reset({w:'penultima',foe:null}); L.step(30); near(2.2); L.snap('espalda');
  hit('k1',[0.15,1.3],{},0.9); hit('k3',[1.02]); L.until(()=>p.sheathing>0.75,60); L.focus=null; look(0.6); near(2.2); L.snap('envaina');
  hit('kraf',[1.79]); hit('kh1',[1.2],{dist:4.6},1.2,4.2);
  L.reset({w:'penultima',dist:6}); L.held='heavy'; L.press('heavy'); L.until(()=>p.charge>=1,90); L.focus=null; look(-0.7); near(2.2); L.snap('carga'); L.held=null; L.until(()=>L.phase()>=1.05,30); L.step(3); look(1.2); mid(); near(5); L.snap('corte a distancia');
  hit('kplunge_land',[0.4]); L.reset({w:'penultima',foe:null}); L.move=[0,-1]; L.press(); L.step(40); L.focus=null; look(1.3); near(2.3); L.snap('corre'); L.move=null; L.step(30);
  look(2.5); near(2.2); L.press('swap'); L.step(9); L.snap('a la espalda'); L.step(5); L.snap('saca'); look(0.5); L.step(40); L.snap('lista');
  L.move=[0,-1]; L.press(); L.step(40); look(1.3); near(2.3); L.snap('corre, arma arriba'); L.move=null;
  L.reset({w:'ultima',dist:4.4,foe:'sacristan'}); L.step(30); look(1.2); L.press('light'); L.step(1); mid(); near(3.6,1.2); L.snap('tiro'); L.step(4); L.snap('retroceso');
  for(let i=0;i<5;i++){L.step(8);L.press('light');L.step(4);} mid(); L.snap('ecos '+L.foe.seals); L.step(30); L.press('swap'); L.step(10); L.press('light'); for(let i=0;i<90&&L.foe.seals;i++)L.step(); L.step(4); mid(); near(4,1.3); L.snap('estallan');
  hit('rfan',[1.5],{dist:4},0.9,3.6); hit('rlaunch',[1.5]);
  L.reset({w:'penultima',foe:null}); L.move=[0,-1]; L.press('dodge'); L.step(6); look(1.3); near(3); L.snap('esquiva'); L.move=null;
  L.reset({w:'penultima',dist:9,foe:'muneco'}); L.press('hook'); L.until(()=>p.pos.z<3,60); L.step(2); look(1.3); L.focus={x:0,y:0,z:2.5}; near(5.5); L.snap('aparece');`;
// Frenetismo: aparición, brazos, tiros, lo que se aparta y el final.
run['i-oni'] = `L.wide=4; const p=g.sim.player; let clear=true; const S=(n)=>{if(clear)g.performer.flair.oni.uniforms.uVeil.value=0.9; L.snap(n);}; const near=(w=2.6,y=1.7)=>{L.dist=9;L.fov=2*Math.atan(w/2/9)*57.3;L.high=y;}; const look=(a)=>{L.views=[['',a]];};
  const wake=(o={})=>{L.reset({w:'penultima',dist:3.2,...o}); g.sim.repique.charge=1; L.press('burst'); L.until(()=>g.sim.oni.on,90);};
  L.reset({w:'penultima',foe:null}); g.sim.repique.charge=1; L.press('burst'); look(0.45); L.step(36); near(3.6,1.8); S('aparece'); L.until(()=>g.sim.oni.on,60); L.step(40); look(0.35); near(3.8,2); S('de frente'); look(2.6); S('de espaldas'); look(0.12); near(0.5,1.66); S('ojos');
  wake(); L.step(30); look(1); near(5,1.9); L.press('light'); L.until(()=>g.sim.oni.cuts.length>0,40); S('corta Ina'); for(const n of [4,4,3,3]){L.step(n); S('+'+n);}
  clear=false; wake({dist:4}); L.dist=6.6; L.fov=60; L.high=1.35; look(Math.PI); L.step(40); S('desde la cámara'); L.foe.fsm.go('ataque'); L.step(18); S('con aviso');
  clear=true; wake({dist:4}); L.step(140); g.sim.oni.left=2; L.until(()=>p.state==='final',10); look(0.6); near(6,1.9); L.step(33); S('final'); L.step(3); S('+3');`;
for (const name of wanted) {
  const url = await page.evaluate((src) => {
    const L = window.lam;
    new Function('g', 'L', src)(window.tanido, L);
    return L.sheet();
  }, run[name]);
  writeFileSync(path.join(dir, `${name}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
}
console.log(`${wanted.length} láminas en e2e/out/${folder}/`, g.errors.length ? g.errors : '');
await g.close();
process.exit(g.errors.length ? 1 : 0);
