import { Color, Euler, Group, Matrix4, Mesh, Quaternion, Vector3, type DirectionalLight, type MeshStandardMaterial, type Object3D, type PointLight } from 'three';
import { clamp, damp } from '../core/math';
import { Rng } from '../core/rng';
import type { SimEvent } from '../sim/events';
import type { BoxSolid, LevelDef, RegionDef, Solid } from '../sim/level/types';
import { moverAt } from '../sim/region';
import type { Simulation } from '../sim/sim';
import { Batches, type Flash } from './batch';
import { disposeScene } from './dispose';
import { Geo } from './geo';
import { fogUniforms, stylized } from './materials';
import { WorldKit } from './world/kit';
import { ZONES, zoneAt } from './world/looks';
import { worldMaterial } from './world/material';
import { PAL } from './palette';
import { drawProp } from './props';
import { followSun, greatBell, hookRing, lighting, masonry, pillar, rockGeos, skyDome, spire, SURFACE, trapezoid, type Stage } from './scenery';

/** Lado de los trozos en que se parte lo estático: lo que queda fuera de plano no se dibuja. */
const CELL = 34;
const TILE = 2.4;
const FALL = 17;

interface Rock {
  k: 'a' | 'b' | 'c';
  p: Vector3;
  q: Quaternion;
  axis: Vector3;
  s: number;
  delay: number;
}
interface Shard {
  k: 'slab' | 'plate' | 'mote';
  size: number;
  /** Segundos en el suelo; -1 = aún cae. */
  rest: number;
  p: Vector3;
  v: Vector3;
  q: Quaternion;
  axis: Vector3;
  spin: number;
}

/** El barrio detenido: calles, casas a medio caer, piezas que vuelven a moverse y la campana al fondo. */
export class RegionScenery implements Stage {
  readonly sun: DirectionalLight;
  private readonly root = new Group();
  private readonly back: DirectionalLight;
  private readonly glow: PointLight;
  private readonly far: Mesh;
  private readonly movers: { mesh: Mesh; tilt: Vector3 }[] = [];
  private readonly rocks: Rock[] = [];
  private readonly shards: Shard[] = [];
  private readonly parts: Batches<'a' | 'b' | 'c' | 'slab' | 'plate' | 'mark' | 'lit' | 'echo' | 'mote'>;
  private readonly floor: Mesh;
  private readonly bell: Mesh;
  private readonly bellTop: number;
  /** Cuánto ha bajado, 0..1, y cuánto se balancea. */
  private bellK = 0;
  private swing = 0;
  private readonly lamps: Vector3[];
  private lamp: Vector3;
  private lampK = 0;
  private crumble = -1;
  /** Segundos desde que el instante terminó; -1 = sigue detenido. */
  private freed = -1;
  private dawn = 0;
  private readonly fog = { far: fogUniforms.uFogFar.value.clone(), low: fogUniforms.uFogLow.value.clone(), glow: fogUniforms.uFogGlow.value.clone() };
  private readonly tones = { far: new Color('#6d6fb4'), low: new Color('#2b2f6b'), glow: new Color('#ff9a72').multiplyScalar(0.8) };
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly v = new Vector3();
  private readonly one = new Vector3();
  private readonly flash: Flash = { r: 0, g: 0, b: 0, boost: 0 };

  constructor(parent: Object3D, level: LevelDef, private readonly def: RegionDef, sim: Simulation) {
    const { root } = this;
    parent.add(root);
    const rng = new Rng(77);
    const mat = stylized({ instanced: false, rim: 0.12, roughness: 0.88 });

    // --- Lo que no se mueve, por trozos.
    const cells = new Map<string, Geo>();
    const cell = (x: number, z: number): Geo => {
      const key = `${zoneAt(x, z)?.id ?? ''}:${Math.round(x / CELL)},${Math.round(z / CELL)}`;
      const g = cells.get(key) ?? new Geo();
      cells.set(key, g);
      return g;
    };
    // Zonas con aspecto propio: mismo código para todas, solo cambian sus datos.
    const worlds = new Map(ZONES.map((z) => [z.id, { mat: worldMaterial(z.look), kit: new WorldKit(z.look) }]));
    const worldAt = (x: number, z: number) => worlds.get(zoneAt(x, z)?.id ?? '');
    const walk = def.goals.flatMap((g) => g.path);
    const clear = (x: number, y: number, z: number): boolean => !walk.some((q) => Math.abs(q.y - y) < 3 && Math.hypot(q.x - x, q.z - z) < 4.5) && !def.movers.some(({ solid: m }) => Math.abs(m.c[0] - x) < m.h[0] + 1.5 && Math.abs(m.c[2] - z) < m.h[2] + 2.5);
    for (const s of level.solids) {
      const kit = s.kind === 'box' && s.surface !== 'madera' ? worldAt(s.c[0], s.c[2])?.kit : undefined;
      const g = cell(s.c[0], s.c[2]);
      // Lo de antes se sigue echando a suertes, aunque no se use, para que el resto de la región no cambie.
      this.solid(kit ? new Geo() : g, s, rng);
      if (!kit || s.kind !== 'box') continue;
      if (s.surface === 'losa' || s.surface === 'roca') {
        kit.deck(g, s);
        kit.litter(s, clear);
      } else kit.wall(g, s);
    }
    for (const p of def.props) if (p.kind !== 'campana') drawProp(cell(p.x, p.z), p, rng);
    for (const a of level.anchors ?? []) hookRing(cell(a.x, a.z), a);
    this.clues(cell);
    for (const [key, g] of cells) this.mesh(g, worlds.get(key.split(':')[0]!)?.mat ?? mat);
    for (const { mat: m, kit } of worlds.values()) kit.mount(root, m);

    // --- Lo que se mueve: puertas y trozos de barrio.
    for (const d of def.movers) {
      const g = new Geo();
      const local: BoxSolid = { ...d.solid, c: [0, 0, 0] };
      if (d.look === 'puerta') door(g, local);
      else {
        slabs(g, local, rng);
        roots(g, local, rng);
        edge(g, local);
      }
      this.movers.push({ mesh: this.mesh(g, worldAt(d.solid.c[0], d.solid.c[2])?.mat ?? mat), tilt: new Vector3(rng.range(-0.5, 0.5), rng.range(-0.6, 0.6), rng.range(-0.5, 0.5)) });
    }
    const f = new Geo();
    for (const s of def.boss.floor) bossFloor(f, s, rng);
    this.floor = this.mesh(f, mat);

    // La última campana cuelga sobre el duelo: baja con el suelo y se rompe con él.
    const last = def.props.find((p) => p.kind === 'campana')!;
    const b = new Geo();
    drawProp(b, { ...last, x: 0, y: 0, z: 0 }, rng);
    this.bell = this.mesh(b, mat);
    this.bell.position.set(last.x, last.y, last.z);
    this.bellTop = last.y;

    // --- Horizonte: acompaña un poco a quien juega, y así la campana crece despacio al acercarse.
    const h = new Geo();
    greatBell(h, rng);
    for (let i = 0; i < 54; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(78, 170);
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r - 40;
      if (z < -80 && Math.abs(x) < 58) continue;
      spire(h, rng, x, z);
    }
    this.far = new Mesh(h.build(), stylized({ instanced: false, rim: 0.05, roughness: 0.95, haze: 0.2 }));
    this.far.frustumCulled = false;
    root.add(this.far, skyDome());

    // --- Cascotes detenidos a los lados del camino.
    this.parts = new Batches(
      root,
      {
        ...rockGeos(),
        slab: new Geo().box(1, 0.16, 1, PAL.stone, { vary: 0.25 }).build(),
        plate: new Geo().lathe([[0.9, 0.6], [1.05, 0], [1.4, -0.6]], 4, PAL.bronze, { at: [0, 0, -1], scale: [1, 1, 0.9], vary: 0.25 }).build(),
        mark: this.beacon(0.25),
        lit: this.beacon(1.5),
        echo: new Geo().ico(0.2, 0, PAL.coralHot, { scale: [0.7, 1.5, 0.5], glow: 1.7 }).box(0.03, 0.9, 0.03, PAL.coral, { rot: [0, 0, 0.5], glow: 1.4 }).build(),
        mote: new Geo().ico(0.07, 0, PAL.coral, { glow: 1.6 }).build(),
      },
      stylized({ instanced: true, rim: 0.3 }),
      200,
    );
    const path = def.goals.flatMap((g) => g.path);
    for (let i = 0; i < 170; i++) {
      const at = path[i % path.length]!;
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(9, 30);
      const p = new Vector3(at.x + Math.sin(a) * r, at.y + rng.range(-6, 17), at.z + Math.cos(a) * r);
      // Nada flota donde se pisa ni se salta.
      if (path.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 6 && p.y - q.y < 8) || this.inside(level.solids, p)) continue;
      this.rocks.push({
        k: rng.pick(['a', 'a', 'b', 'c'] as const), p, s: rng.range(0.4, 1.5), delay: rng.range(0, 3.5),
        q: new Quaternion().setFromEuler(new Euler(rng.range(0, 6), rng.range(0, 6), rng.range(0, 6))), axis: new Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize(),
      });
    }

    const { sun, back, glow } = lighting(root);
    this.sun = sun;
    this.back = back;
    this.glow = glow;
    this.lamps = def.props.filter((p) => p.kind === 'farol' || p.kind === 'velas' || p.kind === 'cuba').map((p) => new Vector3(p.x, p.y + (p.kind === 'farol' ? 3 : 2.4), p.z));
    // Bajo la última campana la luz viene de su grieta.
    for (const z of def.boss.zones) this.lamps.push(new Vector3(z.x, z.y + 7, z.z));
    this.lamp = this.lamps[0]!;

    const run = sim.region!;
    this.floor.visible = run.floor.length > 0;
    this.bellK = this.floor.visible ? 0 : 1;
    this.bell.visible = !run.progress.done;
    if (run.progress.done) {
      this.freed = 99;
      this.dawn = 1;
    }
  }

  private mesh(g: Geo, mat: MeshStandardMaterial): Mesh {
    const m = new Mesh(g.build(mat.envMap !== null), mat);
    m.castShadow = m.receiveShadow = true;
    this.root.add(m);
    return m;
  }
  private inside(solids: readonly Solid[], p: Vector3): boolean {
    return solids.some((s) => {
      const [hx, hy, hz] = s.kind === 'cyl' ? [s.r, s.hh, s.r] : s.h;
      return Math.abs(p.x - s.c[0]) < hx + 1.5 && Math.abs(p.z - s.c[2]) < hz + 1.5 && p.y > s.c[1] - hy - 1.5 && p.y < s.c[1] + hy + (hy > 2 ? 1 : 6);
    });
  }

  private solid(g: Geo, s: Solid, rng: Rng): void {
    if (s.kind === 'cyl') {
      if (s.bare) return;
      if (s.r > 10) return plaza(g, s.c[0], s.c[1] + s.hh, s.c[2], s.r, rng);
      if (s.hh > 1) return pillar(g, s);
      g.cyl(s.r * 0.96, s.r, s.hh * 2, 14, SURFACE[s.surface], { at: [...s.c], vary: 0.18 });
      g.torus(s.r * 0.98, 0.07, 14, PAL.bronze, { at: [s.c[0], s.c[1] + s.hh - 0.05, s.c[2]], rot: [Math.PI / 2, 0, 0], vary: 0.2 });
      return;
    }
    if (s.surface === 'losa' || s.surface === 'roca') {
      slabs(g, s, rng);
      if (s.h[0] * s.h[2] > 2) roots(g, s, rng);
      return;
    }
    if (s.surface === 'madera') {
      const [hx, hy, hz] = s.h;
      for (const [x, y, z, k] of [[-0.45, -0.5, -0.4, 1], [0.5, -0.5, 0.4, 0.95], [0, 0.5, 0, 1]] as const) {
        const [w, h, d] = [hx * (y > 0 ? 2 : 1.04) * k, hy * 0.98, hz * (y > 0 ? 2 : 2) * k];
        g.box(w, h, d, PAL.wood, { at: [s.c[0] + x * hx, s.c[1] + y * hy, s.c[2] + (y > 0 ? 0 : z * 0)], vary: 0.24 });
        g.box(w + 0.06, 0.12, d + 0.06, PAL.bronzeDark, { at: [s.c[0] + x * hx, s.c[1] + y * hy, s.c[2]], vary: 0.2 });
      }
      return;
    }
    masonry(g, s);
    // Azotea: sin ella, cornisa y bloque comparten plano y parpadean.
    const [hx, hy, hz] = s.h;
    if (Math.min(hx, hz) > 1) g.box(hx * 2 + 0.24, 0.05, hz * 2 + 0.24, PAL.stoneDark, { at: [s.c[0], s.c[1] + hy, s.c[2]], rot: [0, s.ry ?? 0, 0], vary: 0.1 });
  }

  /** Grieta coral por el camino: siempre lleva a la siguiente cosa que hacer. */
  private clues(cell: (x: number, z: number) => Geo): void {
    const rng = new Rng(5);
    const line = (x0: number, y: number, z0: number, x1: number, z1: number): void => {
      const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.4);
      let [px, pz] = [x0, z0];
      for (let i = 1; i <= n; i++) {
        const k = i / n;
        const off = i < n ? 0.5 : 0;
        const nx = x0 + (x1 - x0) * k + rng.range(-off, off);
        const nz = z0 + (z1 - z0) * k + rng.range(-off, off);
        cell(px, pz).box(rng.range(0.05, 0.13), 0.03, Math.hypot(nx - px, nz - pz) + 0.04, PAL.coral, { at: [(px + nx) / 2, y + 0.012, (pz + nz) / 2], rot: [0, Math.atan2(nx - px, nz - pz), 0], glow: 1.3 });
        [px, pz] = [nx, nz];
      }
    };
    line(0, 0, 0.5, 0.5, -6.8);
    line(0.4, 0, -10.7, -0.4, -20.8);
    line(0, 3, -21.2, 0, -29.8);
    line(0, 2, -35.4, 0, -62);
    line(0, 2, -64.4, -1.6, -69);
    line(0, 8, -93, 0, -111.5);
    line(-4, 8, -116, -22, -116);
    line(4, 8, -116, 22, -116);
    line(0, 8, -120.5, 0, -146.6);
    line(0, 10, -153.4, 0, -184);
    line(-49, 8, -116, -70, -116);
    line(57, 14, -119, 78, -120);
    line(-17, 34, -211, -24, -211);
  }

  /** Punto de reunión: un cuenco de bronce en el suelo con un trozo de campana. */
  private beacon(glow: number) {
    return new Geo()
      .torus(1.1, 0.07, 20, PAL.bronze, { at: [0, 0.05, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 })
      .torus(0.8, 0.03, 20, PAL.gold, { at: [0, 0.05, 0], rot: [Math.PI / 2, 0, 0], glow })
      .box(0.14, 0.5, 0.05, PAL.gold, { at: [0, 3.15, 0], rot: [0, 0, 0.3], glow })
      .box(0.1, 0.36, 0.05, PAL.gold, { at: [0.13, 2.87, 0], rot: [0, 0, -0.35], glow })
      .build();
  }

  dispose(): void {
    disposeScene(this.root);
    this.root.removeFromParent();
    fogUniforms.uFogFar.value.copy(this.fog.far);
    fogUniforms.uFogLow.value.copy(this.fog.low);
    fogUniforms.uFogGlow.value.copy(this.fog.glow);
  }

  onEvent(e: SimEvent): void {
    if (e.type === 'crumble') {
      this.crumble = 0;
      this.floor.visible = false;
      const [z] = this.def.boss.zones;
      const [{ h }] = this.def.boss.floor as readonly [BoxSolid];
      for (let x = -h[0] + 1; x < h[0]; x += 2) for (let y = -h[2] + 1; y < h[2]; y += 2) {
        // Salen por delante de quien cae: nunca lo tapan.
        this.shard('slab', new Vector3(z!.x + x, z!.y - 0.4, z!.z + y), new Vector3((Math.random() - 0.5) * 2, -4 - Math.random() * 5, (Math.random() - 0.5) * 2), 1.7);
      }
    }
    if (e.type === 'bossPhase' || e.type === 'bossEnter') this.swing = 1;
    if (e.type === 'finale') {
      this.freed = 0;
      this.swing = 1.6;
    }
    if (e.type === 'death' && e.kind === this.def.boss.id && this.bell.visible) {
      this.bell.visible = false;
      this.crumble = 0;
      const at = this.bell.position;
      for (let i = 0; i < 46; i++) {
        const a = (i / 46) * Math.PI * 2;
        const r = 1.5 + Math.random() * 2.6;
        const out = 2 + Math.random() * 6;
        this.shard(i % 3 ? 'plate' : 'mote', new Vector3(at.x + Math.sin(a) * r, at.y + Math.random() * 5, at.z + Math.cos(a) * r), new Vector3(Math.sin(a) * out, Math.random() * 4, Math.cos(a) * out), i % 3 ? 0.6 + Math.random() * 1.2 : 2.5);
      }
    }
  }

  private shard(k: Shard['k'], p: Vector3, v: Vector3, size: number): void {
    this.shards.push({ k, p, v, size, rest: -1, q: new Quaternion(), axis: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin: Math.random() * 5 });
  }

  update(focus: Vector3, now: number, sim: Simulation, alpha: number, dt: number): void {
    const { parts, m, q, v, one, flash } = this;
    const run = sim.region;
    if (!run) return;
    followSun(this.sun, focus);
    this.back.position.set(focus.x + 4, focus.y + 9, focus.z - 30);
    this.back.target.position.copy(focus);
    this.back.target.updateMatrixWorld();
    this.far.position.set(focus.x * 0.35, focus.y * 0.42 - 4, focus.z * 0.52 - 50);

    // Una sola luz de lugar: la de la lámpara más cercana, que se enciende y se apaga sin saltos.
    const near = this.lamps.reduce((a, b) => (a.distanceToSquared(focus) <= b.distanceToSquared(focus) ? a : b));
    if (near !== this.lamp && near.distanceTo(focus) < this.lamp.distanceTo(focus) - 1.5) {
      this.lampK = Math.max(0, this.lampK - dt * 5);
      if (this.lampK === 0) this.lamp = near;
    } else this.lampK = Math.min(1, this.lampK + dt * 3);
    this.glow.position.copy(this.lamp);
    this.glow.intensity = (30 + Math.sin(now * 1.3) * 5) * this.lampK;

    for (const [i, { mesh, tilt }] of this.movers.entries()) {
      const s = run.movers[i]!;
      const k = s.prev + (s.k - s.prev) * alpha;
      const at = moverAt(s, k);
      mesh.position.set(at.x, at.y, at.z);
      if (s.def.look === 'escombro') {
        const off = (1 - k) ** 0.7;
        mesh.rotation.set(tilt.x * off, tilt.y * off + (k < 1 && s.goal === 0 ? Math.sin(now * 0.3 + i) * 0.04 : 0), tilt.z * off);
      }
      mesh.visible = s.def.look !== 'puerta' || k > 0.02;
    }

    if (this.freed >= 0) {
      this.freed += dt;
      this.dawn = damp(this.dawn, 1, 0.5, dt);
    }
    const u = fogUniforms;
    u.uFogFar.value.copy(this.fog.far).lerp(this.tones.far, this.dawn);
    u.uFogLow.value.copy(this.fog.low).lerp(this.tones.low, this.dawn);
    u.uFogGlow.value.copy(this.fog.glow).lerp(this.tones.glow, this.dawn);
    for (const r of this.rocks) {
      const t = this.freed < 0 ? 0 : Math.max(0, this.freed - r.delay);
      if (t > 4) continue;
      v.copy(r.p).setY(r.p.y - (FALL * t * t) / 2);
      q.setFromAxisAngle(r.axis, t * 2).multiply(r.q);
      parts.push(r.k, m.compose(v, q, one.setScalar(r.s)));
    }

    if (this.bell.visible) {
      // Con el suelo cae un tramo de cadena y se frena de golpe.
      const to = this.floor.visible ? 0 : 1;
      this.bellK = to ? Math.min(1, this.bellK + dt * (0.35 + this.bellK * 2.4)) : 0;
      if (to && this.bellK === 1 && this.swing > 0) this.swing = Math.max(this.swing, 0.4);
      this.swing = damp(this.swing, 0, 0.45, dt);
      this.bell.position.y = this.bellTop - 16.5 * this.bellK;
      this.bell.rotation.set(Math.sin(now * 3.1) * 0.16 * this.swing, 0, Math.cos(now * 2.7) * 0.1 * this.swing);
    }
    if (this.crumble >= 0) {
      this.crumble += dt;
      const low = this.def.boss.zones[1]!.y;
      for (const s of this.shards) {
        if (s.rest < 0) {
          s.v.y -= 24 * dt;
          s.p.addScaledVector(s.v, dt);
          s.q.premultiply(q.setFromAxisAngle(s.axis, s.spin * dt));
          if (s.p.y < low + 0.1) s.rest = 0;
        } else s.rest += dt;
        // En el suelo se deshacen enseguida: ahí se pelea.
        const k = s.size * clamp(1 - (s.rest - 0.15) / 0.5, 0, 1);
        if (k > 0) parts.push(s.k, m.compose(s.p, s.q, one.setScalar(k)));
      }
      if (this.crumble > 4.6) {
        this.crumble = -1;
        this.shards.length = 0;
      }
    }

    for (const c of this.def.checkpoints) {
      if (Math.abs(c.z - focus.z) > 70) continue;
      const on = c.id === run.progress.checkpoint;
      parts.push(on ? 'lit' : 'mark', m.compose(v.set(c.x, c.y - 0.05, c.z), q.setFromAxisAngle(UP, on ? now * 0.5 : 0), one.setScalar(1)));
    }
    for (const e of this.def.echoes) {
      if (run.progress.echoes.includes(e.id) || (e.after && !run.progress.cleared.includes(e.after)) || Math.abs(e.z - focus.z) > 70) continue;
      flash.boost = 0.4 + Math.sin(now * 2.6) * 0.4;
      parts.push('echo', m.compose(v.set(e.x, e.y + 1.25 + Math.sin(now * 1.4) * 0.12, e.z), q.setFromAxisAngle(UP, now * 0.8), one.setScalar(1)), flash);
    }
    // Una campana muda tiene el polvo quieto alrededor.
    flash.boost = 0;
    for (const c of this.def.chimes) {
      if (run.progress.rung.includes(c.id) || Math.abs(c.z - focus.z) > 70) continue;
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        parts.push('mote', m.compose(v.set(c.x + Math.sin(a) * (0.9 + (i % 3) * 0.35), c.y + 0.5 + i * 0.36, c.z + Math.cos(a) * (0.9 + (i % 3) * 0.35)), q.identity(), one.setScalar(1)), flash);
      }
    }
    parts.flush();
  }
}
const UP = new Vector3(0, 1, 0);

/** Losas encima y bloque debajo, sin salirse del sólido. */
function slabs(g: Geo, s: BoxSolid, rng: Rng): void {
  const [cx, cy, cz] = s.c;
  const [hx, hy, hz] = s.h;
  const rough = s.surface === 'roca';
  const base = rough ? PAL.indigoMid : PAL.stoneDark;
  g.box(hx * 2, hy * 2 - 0.12, hz * 2, base, { at: [cx, cy - 0.06, cz], vary: 0.14 });
  const nx = Math.max(1, Math.round((hx * 2) / TILE));
  const nz = Math.max(1, Math.round((hz * 2) / TILE));
  const [w, d] = [(hx * 2) / nx, (hz * 2) / nz];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const tone = PAL.stoneDark.clone().lerp(rough ? PAL.indigoMid : PAL.stone, rng.range(0.1, 0.75));
    g.box(w - 0.08, 0.16, d - 0.08, tone, { at: [cx - hx + (i + 0.5) * w, cy + hy - 0.08 - rng.range(0, 0.035), cz - hz + (j + 0.5) * d], vary: 0.05 });
  }
}
/** Raíz de roca por debajo: nada flota liso. */
function roots(g: Geo, s: BoxSolid, rng: Rng): void {
  const [hx, hy, hz] = s.h;
  const n = Math.max(1, Math.round((hx * hz) / 26));
  for (let i = 0; i < n; i++) {
    const r = Math.min(hx, hz) * rng.range(0.5, 0.85);
    const h = r * rng.range(1.2, 2.4);
    const x = s.c[0] + (hx - r * 0.8) * rng.range(-1, 1);
    const z = s.c[2] + (hz - r * 0.8) * rng.range(-1, 1);
    g.cone(r, h, 6, PAL.indigo, { at: [x, s.c[1] - hy - h / 2 + 0.2, z], rot: [Math.PI, rng.range(0, 3), 0], vary: 0.3 });
  }
}
/** Canto encendido de lo que se soltó. */
function edge(g: Geo, s: BoxSolid): void {
  const [hx, hy, hz] = s.h;
  for (const z of [-1, 1]) g.box(hx * 2, 0.07, 0.07, PAL.coral, { at: [0, hy - 0.3, z * hz], glow: 1.5 });
  for (const x of [-1, 1]) g.box(0.07, 0.07, hz * 2, PAL.coral, { at: [x * hx, hy - 0.3, 0], glow: 1.5 });
}
function door(g: Geo, s: BoxSolid): void {
  const [hx, hy, hz] = s.h;
  g.box(hx * 2, hy * 2, hz * 1.3, PAL.bronzeDark, { vary: 0.2 });
  const wide = hx > hz;
  const span = wide ? hx : hz;
  const n = Math.max(2, Math.round(span * 1.4));
  for (let i = 0; i <= n; i++) {
    const o = -span + 0.12 + ((span * 2 - 0.24) * i) / n;
    g.box(wide ? 0.2 : hx * 2, hy * 2 + 0.1, wide ? hz * 2 : 0.2, PAL.bronze, { at: wide ? [o, 0, 0] : [0, 0, o], vary: 0.2 });
  }
  for (const y of [-0.62, 0, 0.62]) g.box(hx * 2 + 0.05, 0.16, hz * 2 + 0.05, PAL.bronze, { at: [0, y * hy, 0], vary: 0.2 });
  for (const f of [-1, 1]) g.torus(Math.min(0.9, span * 0.5), 0.09, 14, PAL.coral, { at: wide ? [0, 0, f * (hz + 0.03)] : [f * (hx + 0.03), 0, 0], rot: wide ? [0, 0, 0] : [0, Math.PI / 2, 0], glow: 0.9 });
}
/** Suelo bajo la última campana: grietas que avisan de que no va a aguantar. */
function bossFloor(g: Geo, s: BoxSolid, rng: Rng): void {
  slabs(g, s, rng);
  const y = s.c[1] + s.h[1] + 0.012;
  for (const r of [5, 9.5]) g.torus(r, 0.07, 40, PAL.bronze, { at: [s.c[0], y - 0.03, s.c[2]], rot: [Math.PI / 2, 0, 0], vary: 0.2 });
  for (let i = 0; i < 9; i++) {
    let a = (i / 9) * Math.PI * 2;
    let [x, z] = [s.c[0] + Math.sin(a) * 1.2, s.c[2] + Math.cos(a) * 1.2];
    for (let r = 2.4; r < 13; r += 1.5) {
      a += rng.range(-0.16, 0.16);
      const [nx, nz] = [s.c[0] + Math.sin(a) * r, s.c[2] + Math.cos(a) * r];
      g.box(0.05 + (13 - r) * 0.008, 0.03, Math.hypot(nx - x, nz - z) + 0.04, PAL.coral, { at: [(x + nx) / 2, y, (z + nz) / 2], rot: [0, Math.atan2(nx - x, nz - z), 0], glow: 1.1 });
      [x, z] = [nx, nz];
    }
  }
}
/** Plaza redonda de losas en anillos. */
function plaza(g: Geo, x: number, y: number, z: number, R: number, rng: Rng): void {
  const rings = [0, 3.4, 7, 11, 15, 19, R];
  g.cyl(R, R * 0.88, 3, 40, PAL.indigo, { at: [x, y - 1.6, z], vary: 0.2 });
  for (let k = 1; k < rings.length; k++) {
    const [r0, r1] = [rings[k - 1]!, rings[k]!];
    const n = 5 + k * 6;
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) * 0.5) / n) * Math.PI * 2;
      const w = (r: number): number => Math.max(0.02, 2 * r * Math.tan(Math.PI / n) - 0.07);
      g.add(trapezoid(w(r0), w(r1), r1 - r0 - 0.07), PAL.stoneDark.clone().lerp(PAL.stone, rng.range(0.05, 0.75)), { at: [x + Math.sin(a) * r0, y - rng.range(0, 0.03), z + Math.cos(a) * r0], rot: [0, a, 0], vary: 0.04 });
    }
  }
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2;
    g.box(h % 3 ? 0.26 : 0.55, 0.03, h % 3 ? 1.3 : 2.2, PAL.bronze, { at: [x + Math.sin(a) * 13, y + 0.012, z + Math.cos(a) * 13], rot: [0, a, 0], vary: 0.2 });
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7;
    const r = i ? rng.range(8, 17) : 0;
    const h = i ? rng.range(9, 20) : 26;
    g.cone(i ? rng.range(4, 7) : 14, h, 7, PAL.indigo, { at: [x + Math.sin(a) * r, y - 3 - h / 2, z + Math.cos(a) * r], rot: [Math.PI, a, 0], vary: 0.3 });
  }
}
