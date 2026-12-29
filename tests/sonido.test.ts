import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../src/audio/audio';
import { BEAR, BLOWS, DEATHS, Deck, FORCES, MATERIALS, ONI, ROAR, SHOT, SHOT_ECHO, STEPS, WEIGHT, forceOf, layersFor, materialOf, strike, type Material, type Part } from '../src/audio/blows';
import { LAYERS, LAYER_NAMES, VARIANTS, renderLayer, type LayerDef, type LayerName } from '../src/audio/layers';
import { MAX_VOICES, PRIORITY, VoicePool } from '../src/audio/pool';
import { SOUNDS, render, type SoundName } from '../src/audio/synth';
import { contactOf } from '../src/audio/voices';
import { loadSettings } from '../src/core/settings';
import { ticks } from '../src/core/time';
import { WEAPONS } from '../src/sim/combat/arsenal';
import { CHARACTERS, type CharacterId } from '../src/sim/characters';
import type { WeaponId } from '../src/sim/combat/types';
import { LEVELS } from '../src/sim/level';
import { floorAt } from '../src/sim/level/floor';
import type { EnemyId } from '../src/sim/enemies/defs';
import type { SimEvent } from '../src/sim/events';
import { Driver, FLAT } from './helpers';

// --- Un reloj de audio de mentira: apunta qué se lanza y cuándo -----------------------

interface Launch { name: string; at: number; skip: number; rate: number; gain: number; stopped: number | null; from: number }
class Param {
  value = 1;
  setTargetAtTime(v: number, t: number): void { this.log.push([v, t]); }
  readonly log: [number, number][] = [];
  setValueAtTime(): void {}
  linearRampToValueAtTime(): void {}
  cancelScheduledValues(): void {}
}
let ctx: FakeContext;
const launches: Launch[] = [];
class Node {
  gain = new Param(); pan = new Param(); frequency = new Param(); Q = new Param(); playbackRate = new Param(); detune = new Param();
  threshold = new Param(); ratio = new Param(); attack = new Param(); release = new Param();
  buffer: { name: string; duration: number } | null = null;
  type = ''; curve: unknown;
  to: Node[] = [];
  private mine: Launch | null = null;
  connect(n: Node): Node { this.to.push(n); return n; }
  disconnect(): void {}
  addEventListener(): void {}
  start(at = ctx.currentTime, skip = 0): void {
    if (!this.buffer) return;
    this.mine = { name: this.buffer.name, at, skip, rate: this.playbackRate.value, gain: this.to[0]?.gain.value ?? 1, stopped: null, from: ctx.currentTime };
    launches.push(this.mine);
  }
  stop(t = ctx.currentTime): void { if (this.mine) this.mine.stopped = Math.min(this.mine.stopped ?? Infinity, t); }
}
class FakeContext {
  currentTime = 0; sampleRate = 8000; state = 'running'; destination = new Node();
  constructor() { ctx = this as FakeContext; }
  resume(): Promise<void> { return Promise.resolve(); }
  createOscillator() { return new Node(); }
  createBuffer(_: number, n: number, rate: number) { return { name: '', duration: n / rate, getChannelData: () => new Float32Array(n), copyToChannel() {} }; }
}
for (const k of ['DynamicsCompressor', 'Gain', 'BiquadFilter', 'Convolver', 'WaveShaper', 'Oscillator', 'BufferSource', 'StereoPanner']) {
  Object.defineProperty(FakeContext.prototype, `create${k}`, { value: () => new Node() });
}
type Guts = { ctx: FakeContext; sheets: Map<string, { name: string }>; bank: Map<string, { name: string }>; ducker: Node; keep(k: string, s: unknown): { name: string }; brew(): void; pool: VoicePool };
const isLayer = (n: string): boolean => n.startsWith('·');
const layerOf = (n: string): LayerName => n.slice(1, -1) as LayerName;

function engine(): { audio: AudioEngine; guts: Guts } {
  vi.stubGlobal('window', { setInterval: () => 0, setTimeout: () => 0 });
  vi.stubGlobal('AudioContext', FakeContext);
  const audio = new AudioEngine();
  const guts = audio as unknown as Guts;
  guts.brew = () => {};
  const keep = guts.keep.bind(audio);
  guts.keep = (k, s) => Object.assign(keep(k, s), { name: `·${k}` });
  audio.start();
  for (const [k, b] of guts.bank) b.name = k;
  return { audio, guts };
}
const ARMS = Object.keys(BLOWS) as WeaponId[];
const ownerOf = (w: WeaponId): CharacterId => Object.values(CHARACTERS).find((c) => c.weapons.includes(w))!.id;
/** Alguien en una losa, con el sonido enchufado como en el juego: eventos, fin de tick y reloj. */
let shared: ReturnType<typeof engine> | null = null;
async function fight(weapon: WeaponId, height = 0) {
  const d = await Driver.create(FLAT, 7, ownerOf(weapon));
  // El mismo motor para todos: hacer cada vez todos los sonidos era casi todo lo que tardaba.
  const { audio, guts } = (shared ??= engine());
  audio.reset();
  ctx = guts.ctx;
  ctx.currentTime += 20;
  guts.ducker.gain.log.length = 0;
  const { player } = d.sim;
  player.weapon = weapon;
  d.sim.debug.freezeAi = d.sim.debug.invincible = true;
  if (height) {
    player.pos.y = height;
    player.vel.y = 2;
    player.fsm.go('aire');
    d.tick();
  }
  launches.length = 0;
  const tick = (...press: Parameters<Driver['tick']>): readonly SimEvent[] => {
    ctx.currentTime += 1 / 60;
    d.tick(...press);
    for (const e of d.sim.events) audio.onEvent(e);
    audio.flush();
    return d.sim.events;
  };
  /** Ataca ya: fuera del tick, el aviso de arranque hay que pasarlo a mano. */
  const go = (id: string): void => {
    d.sim.events.length = 0;
    player.yaw = 0;
    player.startAttack(id);
    for (const e of d.sim.events) audio.onEvent(e);
  };
  return { d, audio, guts, player, tick, go };
}

// --- Medir lo que se oye ---------------------------------------------------------------

const RATE = 24000;
/** Mezcla de verdad, con la versión que toque. */
function mixdown(parts: readonly Part[], v = 0, over?: SoundName): Float32Array {
  const out = new Float32Array(RATE * 4);
  if (over) render(SOUNDS[over], RATE, 1).forEach((x, i) => i < out.length && (out[i] = x * SOUNDS[over].gain));
  for (const p of parts) {
    const { data, rate } = renderLayer(p.layer, v, RATE);
    const step = (p.rate * rate) / RATE;
    for (let i = 0; i * step < data.length - 1; i++) {
      const u = i * step;
      const k = Math.floor(u);
      out[i + Math.round((p.delay ?? 0) * RATE)]! += (data[k]! + (data[k + 1]! - data[k]!) * (u - k)) * p.gain * (LAYERS[p.layer] as LayerDef).gain;
    }
  }
  return out;
}
/** Energía, segundos hasta apagarse 30 dB por debajo de lo más fuerte, parte de graves y brillo. */
function listen(x: Float32Array) {
  const [energy, block] = [x.reduce((n, v) => n + v * v, 0), RATE / 100];
  const env = Array.from({ length: Math.floor(x.length / block) }, (_, i) => Math.sqrt(x.subarray(i * block, (i + 1) * block).reduce((n, v) => n + v * v, 0) / block));
  const top = Math.max(...env);
  let [lo, last, bright] = [0, 0, 0];
  let low = 0;
  x.forEach((v) => {
    lo += (v - lo) * (1 - Math.exp((-2 * Math.PI * 130) / RATE));
    low += lo * lo;
    bright += (v - last) ** 2;
    last = v;
  });
  return { energy, seconds: env.findLastIndex((v) => v > top * 0.03) / 100, low: low, bright: Math.sqrt(bright / energy) };
}

describe('Sonido: capas', () => {
  it('cada capa tiene tres versiones distintas, sin números rotos y con el pico donde debe', () => {
    for (const n of LAYER_NAMES) {
      const all = Array.from({ length: VARIANTS }, (_, v) => renderLayer(n, v, 16000).data);
      expect(all.length).toBeGreaterThanOrEqual(3);
      for (const d of all) {
        expect(d.every(Number.isFinite), n).toBe(true);
        expect(Math.abs(d.at(-1)!), `${n} acaba en silencio`).toBeLessThan(0.01);
      }
      for (const [a, b] of [[0, 1], [1, 2], [0, 2]] as const) {
        const diff = all[a]!.reduce((s, v, i) => s + (v - all[b]![i]!) ** 2, 0) / all[a]!.reduce((s, v) => s + v * v, 0);
        expect(diff, `${n}: ${a} y ${b}`).toBeGreaterThan(0.05);
      }
    }
  });

  it('nunca repite versión dos veces seguidas, y varía ±6 % de tono y ±10 % de volumen', () => {
    const deck = new Deck();
    let was = -1;
    const seen = new Set<number>();
    const [rates, gains]: [number[], number[]] = [[], []];
    for (let i = 0; i < 600; i++) {
      const v = deck.pick('a', 3);
      expect(v).not.toBe(was);
      seen.add((was = v));
      const s = deck.shade();
      rates.push(s.rate);
      gains.push(s.gain);
    }
    expect(seen.size).toBe(3);
    expect(Math.min(...rates)).toBeGreaterThanOrEqual(0.94);
    expect(Math.max(...rates)).toBeLessThanOrEqual(1.06);
    expect(Math.max(...rates) - Math.min(...rates)).toBeGreaterThan(0.1);
    expect(Math.min(...gains)).toBeGreaterThanOrEqual(0.9);
    expect(Math.max(...gains)).toBeLessThanOrEqual(1.1);
  });

  it('ligero, pesado, remate y definitiva: cada escalón dura más, pesa más y tiene más graves', () => {
    const top = (v: number): Record<CharacterId, ReturnType<typeof listen>> => ({
      tanedora: listen(mixdown(WEIGHT, v, 'burst')), yugen: listen(mixdown(WEIGHT, v, 'burst')), mario: listen(mixdown(WEIGHT, v, 'eructazo')), pano: listen(mixdown(ROAR, v)), ina: listen(mixdown(ONI, v)),
    });
    const tops = Array.from({ length: VARIANTS }, (_, v) => top(v));
    const bad: string[] = [];
    for (const [name, voice, who] of [...ARMS.map((w) => [w, BLOWS[w], ownerOf(w)] as const), ['oso', BEAR, 'pano'] as const]) for (let v = 0; v < VARIANTS; v++) {
      const heard = FORCES.map((f) => (f === 'definitiva' ? tops[v]![who] : listen(mixdown([...(name === 'ultima' ? [SHOT[f], SHOT_ECHO[f]] : []), ...strike(voice, { force: f, materials: ['cera'], ground: false, count: 1 })], v))));
      if (process.env['VER']) console.log(name, v, heard.map((h) => `${h.seconds.toFixed(2)} s e${h.energy.toFixed(0)} g${h.low.toFixed(0)} b${h.bright.toFixed(2)}`).join(' | '));
      heard.slice(1).forEach((h, i) => {
        const was = heard[i]!;
        const step = `${name} ${v}, ${FORCES[i + 1]}`;
        if (h.seconds <= was.seconds * 1.25) bad.push(`${step}: dura ${h.seconds} tras ${was.seconds}`);
        if (h.energy <= was.energy * 1.5) bad.push(`${step}: energía ${h.energy.toFixed(0)} tras ${was.energy.toFixed(0)}`);
        if (h.low <= was.low * 1.5) bad.push(`${step}: graves ${h.low.toFixed(0)} tras ${was.low.toFixed(0)}`);
      });
    }
    expect(bad).toEqual([]);
  }, 60000);

  it('cada arma suena a sí misma: ninguna se confunde con otra ni al golpear ni en el aire', () => {
    const heard = ARMS.map((w) => ({ w, ...listen(mixdown([...(w === 'ultima' ? [SHOT.pesado] : []), BLOWS[w].body.pesado])) }));
    if (process.env['VER']) console.table(heard);
    for (const a of heard) for (const b of heard) {
      if (a.w >= b.w) continue;
      const apart = (['seconds', 'bright', 'low'] as const).reduce((n, k) => n + Math.abs(Math.log2(a[k] / b[k])), 0);
      expect(apart, `${a.w} y ${b.w}`).toBeGreaterThan(0.5);
      expect(BLOWS[a.w].body.ligero.layer).not.toBe(BLOWS[b.w].body.ligero.layer);
    }
  });

  it('cada material se distingue de los otros cuatro en brillo, duración o cuerpo', () => {
    const heard = MATERIALS.map((m) => ({ m, ...listen(mixdown([{ layer: m, gain: 1, rate: 1 }])) }));
    if (process.env['VER']) console.table(heard);
    for (const a of heard) for (const b of heard) {
      if (a.m >= b.m) continue;
      const apart = Math.max(...(['seconds', 'bright', 'low'] as const).map((k) => Math.abs(Math.log2((a[k] + 1e-4) / (b[k] + 1e-4)))));
      expect(apart, `${a.m} y ${b.m}`).toBeGreaterThan(0.6);
    }
    expect((['pabilo', 'celador', 'polilla'] as EnemyId[]).map((k) => materialOf(k, false))).toEqual(['cera', 'bronce', 'tela']);
    expect([materialOf('pabilo', true), materialOf('pabilo', false, 'ph1')]).toEqual(['escudo', 'piedra']);
  });

  it('con el aire son cuatro capas como mucho, peguen a quien peguen', () => {
    for (const voice of [...Object.values(BLOWS), BEAR]) for (const force of ['ligero', 'pesado', 'remate'] as const) for (const ground of [false, true]) for (const count of [0, 1, 20]) {
      const materials: Material[] = Array.from({ length: count }, (_, i) => MATERIALS[i % 5]!);
      expect(1 + strike(voice, { force, materials, ground, count }).length).toBeLessThanOrEqual(4);
    }
    for (const all of [ROAR, ONI, WEIGHT]) expect(1 + all.length).toBeLessThanOrEqual(4);
  });
});

describe('Sonido: en combate', () => {
  beforeEach(() => void (launches.length = 0));

  it('cada ataque suena en el mismo instante en que pega, con su fuerza y su material', async () => {
    const bad: string[] = [];
    for (const w of ARMS) for (const def of Object.values(WEAPONS[w].attacks)) {
      if (def.id === 'nh1' || def.id === 'nlanza') continue; // Agarrar y lanzar van juntos, aparte.
      const h = def.aerial ? 3 : 0;
      const { d, tick, go } = await fight(w, h);
      d.sim.spawn('muneco', { x: 0, y: def.plunge ? 0.05 : h || 0.05, z: def.plunge ? 0.7 : 1.5 }, Math.PI);
      launches.length = 0;
      const from = ctx.currentTime;
      go(def.id);
      let hit = -1;
      for (let i = 0; i < ticks(Math.min(1200, def.startup + def.active)) + 60 && hit < 0; i++) {
        if (tick().some((e) => e.type === 'hit' && e.attack === def.id)) hit = ctx.currentTime;
      }
      const force = forceOf(def.id, def.hits[0]!.power);
      if (process.env['VER']) console.log(def.id, force, hit < 0 ? 'no llega' : '');
      const body = launches.filter((l) => l.name === launches.find((x) => layerOf(x.name) === BLOWS[w].body[force].layer)?.name);
      if (hit < 0) bad.push(`${def.id}: no llega`);
      else if (!body.some((l) => l.at === hit && l.skip === 0)) bad.push(`${def.id}: ${force} no suena en el golpe`);
      const stuff = launches.filter((l) => l.at === hit && isLayer(l.name)).map((l) => layerOf(l.name));
      if (!stuff.includes(def.id === 'ph1' ? 'piedra' : 'tela')) bad.push(`${def.id}: material ${stuff.join()}`);
      if (stuff.length > (w === 'ultima' ? 4 : 3)) bad.push(`${def.id}: ${stuff.length} capas de golpe`);
      // El aire llega a lo más alto en el contacto, no antes ni después.
      const air = launches.find((l) => isLayer(l.name) && layerOf(l.name) === BLOWS[w].air[force].layer);
      if (contactOf(def.id)) {
        if (!air) bad.push(`${def.id}: sin aire`);
        else {
          const peak = air.at + (LAYERS[layerOf(air.name)].peak - air.skip) / air.rate;
          // El gato tarda en llegar a la víctima; la paja acompaña al gesto de Mario.
          if (w === 'trigo') hit = from + contactOf(def.id);
          if (!def.plunge && Math.abs(peak - hit) > 0.035) bad.push(`${def.id}: el aire llega ${Math.round((peak - hit) * 1000)} ms tarde`);
        }
      }
    }
    expect(bad).toEqual([]);
  }, 60000);

  it('agarrar y lanzar suenan al coger y al soltar', async () => {
    const { d, player, tick, go } = await fight('manos');
    const e = d.sim.spawn('pabilo', { x: 0, y: 0.05, z: 1.5 }, Math.PI)!;
    const heard = (): string[] => launches.filter((l) => isLayer(l.name) && l.at === ctx.currentTime).map((l) => layerOf(l.name));
    go('nh1');
    for (let i = 0; i < 40 && !tick().some((x) => x.type === 'grab'); i++);
    expect(player.carried).toBe(e);
    expect(heard()).toEqual(expect.arrayContaining(['puñoSeco', 'tela']));
    let thrown: string[] = [];
    for (let i = 0; i < 60 && !thrown.length; i++) if (tick().some((x) => x.type === 'hit' && x.attack === 'nlanza')) thrown = heard();
    expect(thrown).toEqual(expect.arrayContaining(['puñoHondo', 'cera']));
  });

  it('veinte a la vez suenan como un golpe, no como veinte', async () => {
    const { d, tick, go, audio } = await fight('pala');
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      d.sim.spawn(i % 2 ? 'pabilo' : 'celador', { x: Math.sin(a) * 1.9, y: 0.05, z: Math.cos(a) * 1.9 }, a + Math.PI);
    }
    go('plh');
    let hits = 0;
    for (let i = 0; i < 90 && !hits; i++) {
      const was = launches.length;
      hits = tick().filter((e) => e.type === 'hit').length;
      if (hits) expect(launches.slice(was).filter((l) => isLayer(l.name)).length).toBeLessThanOrEqual(3);
    }
    expect(hits).toBeGreaterThan(8);
    expect(audio.voices).toBeLessThan(MAX_VOICES);
  });

  it('una onda que cruza a diez en ticks seguidos es un golpe y su rastro, no diez golpes', async () => {
    const { audio } = await fight('vigilia');
    const loud = (): number => launches.reduce((n, l) => n + l.gain ** 2, 0);
    const hit = (power: 'ligero' | 'pesado'): void => {
      ctx.currentTime += 1 / 60;
      audio.onEvent({ type: 'hit', targetId: 1, pos: { x: 0, y: 0, z: 2 }, yaw: 0, power, reaction: 'retroceso', damage: 1, hitstop: 0, lethal: false, bell: false, kind: 'pabilo', attack: 'v4' });
      audio.flush();
    };
    hit('pesado');
    const one = loud();
    for (let i = 0; i < 9; i++) hit('pesado');
    expect(loud()).toBeLessThan(one * 2.6);
    ctx.currentTime += 0.3;
    launches.length = 0;
    hit('pesado');
    expect(loud()).toBeGreaterThan(one * 0.6);
  });

  it('con el oso fuera todo suena a zarpa, y al irse vuelve la Pala', async () => {
    const { d, player, tick, go } = await fight('pala');
    d.sim.repique.charge = 1;
    tick('burst');
    const names = (): string[] => launches.filter((l) => isLayer(l.name)).map((l) => layerOf(l.name));
    expect(names()).toEqual(expect.arrayContaining(['rugido', 'pecho', 'colaDefinitiva']));
    for (let i = 0; i < 75; i++) tick();
    d.sim.spawn('muneco', { x: 0, y: 0.05, z: 1.5 }, Math.PI);
    const swing = (): string[] => {
      launches.length = 0;
      player.fsm.go('suelo');
      go('p1');
      for (let i = 0; i < 40; i++) tick();
      return names();
    };
    expect(swing()).toEqual(expect.arrayContaining(['aireOso', 'zarpa', 'gruñido']));
    tick('burst');
    expect(d.sim.bear.on).toBe(false);
    d.sim.clearHostiles();
    d.sim.spawn('muneco', { x: player.pos.x, y: 0.05, z: player.pos.z + 1.5 }, Math.PI);
    const after = swing();
    expect(after).toContain('palaSeca');
    expect(after).not.toContain('zarpa');
  });

  it('un disparo truena al apretar, el eco no se amontona en la ráfaga, y la vaina hace clic', async () => {
    const { tick, go, d } = await fight('ultima');
    const at = (layer: string): Launch[] => launches.filter((l) => isLayer(l.name) && layerOf(l.name) === layer);
    go('r1');
    expect(at('tiroSeco').length + (tick(), at('tiroSeco').length)).toBeGreaterThan(0);
    expect(ctx.currentTime - at('tiroSeco')[0]!.at).toBeLessThan(0.02);
    for (let i = 0; i < 60; i++) tick();
    launches.length = 0;
    d.sim.player.ammo = 6;
    go('rfan');
    for (let i = 0; i < 40; i++) tick();
    expect(at('tiroSeco').length).toBeGreaterThanOrEqual(4);
    expect(at('ecoTiro').length).toBeLessThanOrEqual(2);
    const k = await fight('penultima');
    k.go('k1');
    for (let i = 0; i < 150; i++) k.tick();
    expect(at('clic').length).toBeGreaterThan(0);
  });

  it('Vigilia conserva el saxofón: cada ataque toca su frase, además del golpe', async () => {
    const { guts, go } = await fight('vigilia');
    const played = vi.fn();
    (guts as unknown as { horn: unknown }).horn = { play: played, cut: () => {} };
    go('v1');
    expect(played).toHaveBeenCalledTimes(1);
    (guts as unknown as { horn: unknown }).horn = null;
  });

  it('las definitivas de los demás también pesan y apartan la música', async () => {
    for (const [w, layer] of [['badajo', 'colaDefinitiva'], ['meridiana', 'colaDefinitiva'], ['barra', 'colaDefinitiva'], ['penultima', 'rugidoOni']] as const) {
      const { d, tick, guts } = await fight(w);
      d.sim.repique.charge = 1;
      tick('burst');
      for (let i = 0; i < 90; i++) tick();
      expect(launches.map((l) => l.name.slice(1, -1)), w).toContain(layer);
      expect(guts.ducker.gain.log[0]![0], w).toBeLessThan(0.3);
      expect(guts.ducker.gain.log.at(-1)![0], w).toBe(1);
    }
  });

  it('los que caen a la vez suenan una vez por materia; quien recibe un golpe, por encima de todo', async () => {
    const { audio } = await fight('badajo');
    for (let i = 0; i < 20; i++) audio.onEvent({ type: 'death', enemyId: i, kind: (['pabilo', 'celador', 'polilla'] as const)[i % 3]!, pos: { x: i, y: 0, z: 0 }, yaw: 0, last: false });
    audio.flush();
    expect(launches.map((l) => layerOf(l.name)).sort()).toEqual(['muerteBronce', 'muerteCera', 'muerteTela']);
    launches.length = 0;
    audio.onEvent({ type: 'playerHit', pos: { x: 0, y: 0, z: 0 }, yaw: 0, damage: 1, staggered: true });
    audio.onEvent({ type: 'parry', pos: { x: 0, y: 0, z: 0 } });
    audio.onEvent({ type: 'perfect', pos: { x: 0, y: 0, z: 0 } });
    audio.onEvent({ type: 'dodge', pos: { x: 0, y: 0, z: 0 }, yaw: 0, air: false });
    expect(launches.map((l) => layerOf(l.name))).toEqual(['heridaHonda', 'parada', 'esquivaPerfecta', 'esquiva']);
  });

  it('cada suelo tiene su paso, y el nivel dice cuál se pisa', async () => {
    const { audio } = await fight('badajo');
    audio.floor = () => 'cera';
    audio.step(false);
    audio.floor = () => 'losa';
    audio.step(false);
    expect(launches.map((l) => layerOf(l.name))).toEqual(['pasoCera', 'pasoPiedra']);
    const { solids } = LEVELS.colmena;
    expect(floorAt(solids, 0, 2, -28)).toBe('losa');
    expect(floorAt(solids, 7.4, 4.6, -14.8)).toBe('madera');
    expect(floorAt(solids, -21.5, 3.2, -36)).toBe('roca');
    expect(floorAt(solids, 0, 60, 0)).toBeNull();
    const steps = Object.values(STEPS).map((p) => p.layer);
    expect(new Set(steps).size).toBe(6);
  });

  it('un ataque cortado antes de llegar se calla; en la pausa y al morir no queda nada colgando', async () => {
    const { player, tick, go, audio } = await fight('pala');
    go('p4');
    for (let i = 0; i < 6; i++) tick();
    const air = launches.find((l) => layerOf(l.name) === 'aireAncho')!;
    expect(air.stopped).toBeNull();
    tick('dodge');
    tick();
    expect(player.state).toBe('esquiva');
    expect(air.stopped).not.toBeNull();
    expect(air.stopped! - ctx.currentTime).toBeLessThan(0.1);
    // En pausa.
    audio.rehearse('pala', { force: 'remate' }, 'cera');
    audio.play('telegraph');
    expect(audio.voices).toBeGreaterThan(3);
    audio.hush();
    expect(audio.voices).toBe(0);
    expect(launches.filter((l) => l.at + 0.3 > ctx.currentTime && isLayer(l.name)).every((l) => l.stopped !== null)).toBe(true);
    // Al caer se corta lo suyo, y suena la caída.
    audio.rehearse('oso', { force: 'definitiva' }, 'cera');
    audio.onEvent({ type: 'playerDeath', pos: { x: 0, y: 0, z: 0 } });
    expect(audio.voices).toBe(1);
    expect(launches.at(-1)!.name).toBe('death');
  });

  it('la música se aparta en el remate y en el rugido, y vuelve', async () => {
    const { d, player, tick, go, guts } = await fight('pala');
    d.sim.spawn('muneco', { x: 0, y: 0.05, z: 1.5 }, Math.PI);
    const { log } = guts.ducker.gain;
    go('p1');
    for (let i = 0; i < 40; i++) tick();
    expect(log).toEqual([]);
    go('p4');
    for (let i = 0; i < 90; i++) tick();
    expect(log.length).toBeGreaterThanOrEqual(2);
    expect(log[0]![0]).toBeLessThan(0.6);
    expect(log.at(-1)![0]).toBe(1);
    log.length = 0;
    player.fsm.go('suelo');
    d.sim.repique.charge = 1;
    tick('burst');
    expect(log[0]![0]).toBeLessThan(0.3);
    expect(log.at(-1)![0]).toBe(1);
  });
});

describe('Sonido: mezcla', () => {
  it('se prepara solo lo del personaje, y con eso no falta nada', () => {
    for (const c of Object.values(CHARACTERS)) {
      const ready = new Set(layersFor(c.weapons));
      const uses = c.weapons.flatMap((w) => Object.values({ ...BLOWS[w].air, ...BLOWS[w].tail }).concat(Object.values(BLOWS[w].body)));
      for (const p of [...uses, ...Object.values(DEATHS), ...Object.values(STEPS)]) expect(ready.has(p.layer), `${c.id}: ${p.layer}`).toBe(true);
      expect(ready.size, c.id).toBeLessThan(LAYER_NAMES.length * 0.65);
    }
  });

  it('si no cabe una voz más, calla la menos importante y más antigua; un aviso siempre entra', () => {
    const pool = new VoicePool(4);
    const gone: string[] = [];
    const add = (id: string, priority: number, start: number): boolean => pool.room(priority, 0) && (pool.add({ priority, start, end: 9, stop: () => void gone.push(id) }), true);
    expect([add('resto1', PRIORITY.resto, 0), add('golpe1', PRIORITY.golpe, 1), add('resto2', PRIORITY.resto, 2), add('golpe2', PRIORITY.golpe, 3)]).toEqual([true, true, true, true]);
    expect(add('aviso', PRIORITY.aviso, 4)).toBe(true);
    expect(add('golpe3', PRIORITY.golpe, 5)).toBe(true);
    expect(gone).toEqual(['resto1', 'resto2']);
    expect(add('resto3', PRIORITY.resto, 6)).toBe(false);
    expect(add('golpe4', PRIORITY.golpe, 7)).toBe(true);
    expect(gone.at(-1)).toBe('golpe1');
    expect(pool.size(0)).toBe(4);
  });

  it('suena donde ocurre: a su lado, más flojo y más sordo cuanto más lejos', () => {
    const { audio } = engine();
    audio.setListener(0, 0, 0);
    const spot = (x: number, z: number) => (audio as unknown as { spot(p: { x: number; z: number }): { pan: number; near: number; cut: number } }).spot({ x, z });
    expect(spot(5, 2).pan).toBeLessThan(-0.3);
    expect(spot(-5, 2).pan).toBeGreaterThan(0.3);
    const far = [2, 10, 25, 50, 70].map((z) => spot(0, z));
    far.slice(1).forEach((s, i) => expect(s.near).toBeLessThan(far[i]!.near));
    expect(far.at(-1)!.near).toBe(0);
    expect(far[2]!.cut).toBeLessThan(far[1]!.cut);
    expect(spot(0, -8).cut).toBeLessThan(spot(0, 8).cut);
    expect(audio.around(5, 2)).toMatchObject({ x: 5, z: 2 });
  });

  it('los cuatro volúmenes se guardan; quien ya había bajado la música no oye el ambiente de golpe', () => {
    const store = new Map([['tanido.opciones.v1', JSON.stringify({ music: 0.2, fx: 0.5 })]]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    const s = loadSettings();
    expect([s.volume, s.music, s.fx, s.ambient]).toEqual([1, 0.2, 0.5, 0.2]);
    vi.unstubAllGlobals();
  });
});
