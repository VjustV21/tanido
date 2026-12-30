import { ticks } from '../core/time';
import type { EnemyId } from '../sim/enemies/defs';
import { attackById } from '../sim/combat/arsenal';
import type { WeaponId } from '../sim/combat/types';
import type { SimEvent } from '../sim/events';
import { BEAR, BLOWS, DEATHS, Deck, ONI, ROAR, ROAR_AT, SHOT, SHOT_ECHO, STEPS, WEIGHT, forceOf, layersFor, madeOf, materialOf, strike, type BlowVoice, type Floor, type Force, type Material, type Part, type Strike } from './blows';
import { LAYERS as SHEETS, VARIANTS, drawLayer, renderLayer, type LayerDef, type LayerName, type Sheet } from './layers';
import { Music } from './music';
import { CHAPTER_SCORES } from './chapterScores';
import { COMBAT, LAYERS, REGION_SCORES, mix, type Score } from './score';
import { PRIORITY, VoicePool, type Sounding } from './pool';
import { type Note, CHORD_OF_SEALS, GREETING_LINE, GREETING_SECONDS, degree, longNote, phraseOf, rainCall, rainChord, rainNote, ringingPhrase } from './phrases';
import { Sax } from './sax';
import { SOUNDS, render, type SoundName } from './synth';
import { VOICES, contactOf, type PlayOptions } from './voices';

/** Dónde estamos: en la sala de pruebas nada suena al pasear; en la región, sí. */
export type Scene = 'sala' | 'paseo' | 'jefe';
const SILENT = new Array<number>(LAYERS).fill(0);

/** Lo que calla el Director: todo lo que hacen los demás. */
const HEARD_NOT: ReadonlySet<SimEvent['type']> = new Set<SimEvent['type']>(['enemySwing', 'telegraph', 'glint', 'enemyShock', 'wave', 'waveOut', 'crash']);
/** Segundo, nota, duración y fuerza. */
const LAST_BAR = [[0, 60, 0.9, 0.7], [1, 65, 0.9, 0.75], [2, 64, 1.1, 0.7], [3.2, 61, 0.7, 0.6], [4, 60, 2.6, 0.85]] as const;

export interface Volumes {
  general: number;
  music: number;
  fx: number;
  ambient: number;
}
/** Cuánto se aparta la música, y durante cuántos segundos, antes de volver poco a poco. */
const DUCK = { remate: { to: 0.45, hold: 0.14 }, definitiva: { to: 0.22, hold: 1.1 } } as const;

/** Lo que hay que oír pase lo que pase, y lo que hace quien juega. Todo lo demás va detrás. */
const WARNINGS: ReadonlySet<SimEvent['type']> = new Set(['telegraph', 'glint', 'playerHit', 'playerDeath']);
const MINE: ReadonlySet<SimEvent['type']> = new Set([
  'swing', 'hit', 'shock', 'swap', 'hookCast', 'hookGrab', 'parryStart', 'parry', 'perfect', 'dodge', 'blink', 'jump', 'land', 'charge', 'guardBreak',
  'burpStart', 'burp', 'bearStart', 'bear', 'oniStart', 'oni', 'oniCut', 'oniShot', 'oniFinale', 'oniStrike', 'rainStart', 'rain', 'meteor', 'meteorHit', 'buried', 'grab', 'waveEnd', 'collect',
  'gunshot', 'reload', 'sheathe', 'echoBurst', 'just', 'farCut', 'seal', 'detonate', 'reflect', 'repique', 'echo', 'cat',
]);

interface Place {
  x: number;
  y?: number;
  z: number;
}
/** Un golpe por capas pendiente de sonar: se juntan los del mismo tick. */
interface Struck {
  voice: BlowVoice;
  force: Strike['force'];
  material: Material | null;
  ground: boolean;
  at: Place;
  /** Los ecos del Repique y lo que choca de rebote suenan detrás del golpe, no encima. */
  soft?: boolean;
}

/** Motor de sonido: capas pregeneradas, reverberación de nave de piedra y compresor final. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  /** Lo que llega a los altavoces. */
  out!: AudioNode;
  private fxBus!: GainNode;
  /** Por aquí sale todo lo que no es música: `hush` corta lo que esté sonando sin tocar lo que venga después. */
  private lane!: { dry: GainNode; wet: GainNode };
  /** Cuántas veces se ha mandado callar: lo que se preparaba para antes ya no suena. */
  private hushes = 0;
  private musicBus!: GainNode;
  /** Se cierra un instante en remates y definitivas. */
  private ducker!: GainNode;
  private ambientBus!: GainNode;
  /** Los avisos van por fuera, y mientras suenan apartan un poco a los demás efectos. */
  private room!: GainNode;
  private wet!: GainNode;
  private readonly bank = new Map<SoundName, AudioBuffer>();
  private readonly last = new Map<string, number>();
  private readonly pool = new VoicePool();
  private readonly deck = new Deck();
  private readonly sheets = new Map<string, AudioBuffer>();
  private priority: number = PRIORITY.resto;
  /** El aire del ataque en marcha, golpe a golpe: si algo lo corta antes de llegar, se calla. */
  private windup: { voices: Sounding[]; contact: number }[] = [];
  /** Los que han caído en este tick. */
  private fallen: { kind: EnemyId; at: Place }[] = [];
  /** Qué se está pisando. Lo dice quien lleva la partida. */
  floor: () => Floor = () => 'losa';
  private struck: Struck[] = [];
  /** El último golpe que ha sonado. */
  private blow = { at: -1, rank: 0 };
  private bear = false;
  private attack: string | undefined;
  /** La sala de sonido pide música para oír cómo se aparta. */
  rehearsal = false;
  private listener = { x: 0, y: 0, z: 0, yaw: 0 };
  private volumes: Volumes = { general: 1, fx: 0.8, music: 0.6, ambient: 0.6 };
  private slow = false;
  private filter!: BiquadFilterNode;
  private combat: Music | null = null;
  /** Paseo y duelo de cada región. */
  private readonly places = new Map<string, { walk: Music; duel: Music; fight?: Music }>();
  private place = '';
  private scene: Scene = 'sala';
  /** Solo lo tiene quien lo toca: las muestras se preparan la primera vez que hacen falta. */
  private horn: Sax | null = null;
  private state = { rank: 0, fighting: false, repique: false };

  /** Debe llamarse desde un gesto del usuario. Repetir la llamada reanuda. */
  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    let ctx: AudioContext;
    try {
      ctx = new AudioContext({ latencyHint: 'interactive' });
    } catch {
      return; // Sin salida de audio el juego sigue siendo jugable.
    }
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    comp.attack.value = 0.002;
    comp.release.value = 0.16;
    this.master = ctx.createGain();
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 20000;
    this.fxBus = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.8;
    const conv = ctx.createConvolver();
    conv.buffer = this.impulse(ctx, 2.4);
    this.wet.connect(conv).connect(this.fxBus);
    this.fxBus.connect(this.filter);
    this.room = ctx.createGain();
    this.room.connect(this.fxBus);
    this.lane = this.newLane(ctx);
    this.ducker = ctx.createGain();
    this.under = ctx.createBiquadFilter();
    this.under.type = 'lowpass';
    this.under.frequency.value = 20000;
    this.musicBus.connect(this.ducker).connect(this.under).connect(this.filter);
    this.ambientBus = ctx.createGain();
    this.ambientBus.connect(this.filter);
    // Techo: por debajo de 0,9 no toca nada; por encima dobla sin llegar a 1. El compresor solo no frena los picos cortos.
    const [into, ceiling] = [ctx.createGain(), ctx.createWaveShaper()];
    into.gain.value = 0.5;
    ceiling.curve = Float32Array.from({ length: 4001 }, (_, i) => {
      const x = (i / 2000 - 1) * 2;
      const a = Math.abs(x);
      return a < 0.9 ? x : Math.sign(x) * (0.9 + 0.09 * Math.tanh((a - 0.9) / 0.09));
    });
    this.out = ceiling;
    this.filter.connect(this.master).connect(comp).connect(into).connect(ceiling).connect(ctx.destination);
    this.setVolume(this.volumes);
    (Object.keys(SOUNDS) as SoundName[]).forEach((name, i) => {
      const data = render(SOUNDS[name], ctx.sampleRate, i + 1);
      const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
      buf.copyToChannel(data, 0);
      this.bank.set(name, buf);
    });
    this.drone(ctx);
    this.combat = new Music(ctx, this.musicBus, this.bank, COMBAT);
    for (const [id, s] of Object.entries(REGION_SCORES)) this.places.set(id, { walk: new Music(ctx, this.musicBus, this.bank, s.walk), duel: new Music(ctx, this.musicBus, this.bank, s.duel) });
    this.setCombat(this.state.rank, this.state.fighting, this.state.repique);
    this.brew();
  }
  private readonly todo: { name: LayerName; v: number }[] = [];
  private brewing = false;
  /** Lo que necesitan estas armas, por delante de lo que quedara. Se llama al elegir personaje, antes incluso de haber sonido. */
  prepare(weapons: readonly WeaponId[]): void {
    const wanted = layersFor(weapons).flatMap((name) => Array.from({ length: VARIANTS }, (_, v) => ({ name, v })));
    this.todo.splice(0, this.todo.length, ...wanted.filter(({ name, v }) => !this.sheets.has(name + v)));
    this.brew();
  }
  /** Hace las capas pedidas a ratos de 3 ms, para no parar el juego. La que haga falta antes se hace en el momento. */
  private brew(): void {
    if (this.brewing || !this.ctx || !this.todo.length) return;
    this.brewing = true;
    let now: { key: string; made: ReturnType<typeof drawLayer> } | null = null;
    const work = (): void => {
      const from = performance.now();
      while (this.todo.length && performance.now() - from < 3) {
        const { name, v } = this.todo[0]!;
        const key = name + v;
        if (this.sheets.has(key)) {
          this.todo.shift();
          continue;
        }
        if (now?.key !== key) now = { key, made: drawLayer(name, v, this.ctx!.sampleRate) };
        const r = now.made.next();
        if (r.done) this.keep(key, r.value);
      }
      this.brewing = this.todo.length > 0;
      if (this.brewing) setTimeout(work, 12);
    };
    work();
  }
  private keep(key: string, { data, rate }: Sheet): AudioBuffer {
    const buf = this.ctx!.createBuffer(1, data.length, rate);
    buf.copyToChannel(data, 0);
    this.sheets.set(key, buf);
    return buf;
  }
  private sheet(name: LayerName, v: number): AudioBuffer {
    return this.sheets.get(name + v) ?? this.keep(name + v, renderLayer(name, v, this.ctx!.sampleRate));
  }

  /** Qué capas de música tocan ahora. */
  setCombat(rank: number, fighting: boolean, repique: boolean): void {
    this.state = { rank, fighting, repique };
    const levels = this.rehearsal ? mix(4, true, false) : mix(rank, fighting, repique);
    const boss = this.scene === 'jefe';
    this.combat?.set(boss || (this.scene === 'paseo' && this.places.get(this.place)?.fight) ? SILENT : levels);
    // En el duelo, pulso, bajo y parche suenan siempre: el estilo suma encima.
    for (const [id, { walk, duel, fight }] of this.places) {
      const here = id === this.place;
      fight?.set(here && this.scene === 'paseo' ? levels : SILENT);
      duel.set(here && boss ? levels.map((v, i) => (i < 3 ? 1 : v)) : SILENT);
      walk.set(SILENT.map((_, i) => (here && i === 0 && this.scene === 'paseo' && !levels[0] ? 1 : 0)));
    }
  }
  private score(s: Score): Music {
    return new Music(this.ctx!, this.musicBus, this.bank, s);
  }
  /** Qué partitura manda, y de qué región. */
  setScene(scene: Scene, place = ''): void {
    this.scene = scene;
    if (place !== 'teatro') this.mute(false);
    if (place !== 'grieta') this.sink(false);
    this.place = place;
    if (place === 'ronda' && this.ctx && !this.pouring) this.pour();
    // La música de un capítulo se prepara al entrar en él.
    const own = CHAPTER_SCORES[place];
    if (own && this.ctx && !this.places.has(place)) this.places.set(place, { walk: this.score(own.walk), duel: this.score(own.duel), ...(own.fight && { fight: this.score(own.fight) }) });
  }
  /** La que está sonando: afina los golpes y da el acorde al saxofón. */
  private get music(): Music | null {
    const here = this.places.get(this.place);
    return (this.scene === 'jefe' && here?.duel) || (this.scene === 'paseo' && here?.fight) || this.combat;
  }
  get layers(): readonly number[] {
    return this.music?.active ?? [];
  }

  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  setVolume(v: Volumes): void {
    this.volumes = { general: v.general, music: v.music, fx: v.fx, ambient: v.ambient };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(0.9 * v.general, now, 0.03);
    // Sin sonido en la sala: de lo propio queda un roce; de lo demás, nada.
    const mute = this.muted;
    this.fxBus.gain.setTargetAtTime(v.fx * (mute ? 0.09 : 1), now, mute ? 0.12 : 0.03);
    this.musicBus.gain.setTargetAtTime(mute ? 0 : v.music, now, mute ? 0.05 : 0.1);
    this.ambientBus.gain.setTargetAtTime(mute ? 0 : v.ambient, now, 0.1);
  }
  private under!: BiquadFilterNode;
  private hushed = false;
  /** Con el tiempo parado, la música se oye como desde el fondo del agua. */
  private sink(on: boolean): void {
    if (this.hushed === on || !this.ctx) return;
    this.hushed = on;
    this.under.frequency.cancelScheduledValues(this.ctx.currentTime);
    this.under.frequency.setTargetAtTime(on ? 210 : 20000, this.ctx.currentTime, on ? 0.05 : 0.09);
  }
  private muted = false;
  private quietNow = false;
  /** Se llevan el sonido, o vuelve. */
  private mute(on: boolean): void {
    if (this.muted === on) return;
    this.muted = on;
    this.setVolume(this.volumes);
  }
  /** La música se aparta y vuelve con suavidad. */
  private duck(force: keyof typeof DUCK, delay = 0): void {
    if (!this.ctx) return;
    const { gain } = this.ducker;
    const { to, hold } = DUCK[force];
    const t = this.ctx.currentTime + delay;
    gain.cancelScheduledValues(t);
    gain.setTargetAtTime(to, t, 0.015);
    gain.setTargetAtTime(1, t + hold, 0.3);
  }

  private impulse(ctx: AudioContext, len: number): AudioBuffer {
    const n = Math.floor(len * ctx.sampleRate);
    const buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let y = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        // La cola se oscurece con el tiempo, como en piedra.
        y += (Math.random() * 2 - 1 - y) * (0.55 - 0.45 * k);
        d[i] = y * (1 - k) ** 3.2;
      }
    }
    return buf;
  }

  /** Fondo: quinta grave que respira y campanas lejanas. La música de combate va encima. */
  /** Si ya ha dejado de llover en la ronda. Lo dice el juego al entrar. */
  dry = false;
  private pouring = false;
  /** La lluvia de la ronda: tramos que se solapan. Bajo techo suena lejos. */
  private pour(): void {
    this.pouring = this.place === 'ronda';
    if (!this.pouring) return;
    const { x, z } = this.listener;
    const roof = x > 25.4 || (x > 5 && z < -117.4);
    if (this.ctx?.state === 'running' && !this.dry) this.playRaw('lluvia', roof ? 0.16 : 0.5, roof ? 0.55 : 0.95 + Math.random() * 0.1, (Math.random() - 0.5) * 0.8, this.ambientBus);
    window.setTimeout(() => this.pour(), roof ? 3300 : 1750);
  }
  private drone(ctx: AudioContext): void {
    const out = ctx.createGain();
    out.gain.value = 0.11;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 240;
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 0.06;
    depth.gain.value = 110;
    lfo.connect(depth).connect(lp.frequency);
    lfo.start();
    for (const [f, d] of [[55, -5], [55, 6], [82.4, 3], [110, -4], [130.8, 5]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = d;
      const g = ctx.createGain();
      g.gain.value = f > 100 ? 0.22 : 0.5;
      o.connect(g).connect(lp);
      o.start();
    }
    lp.connect(out).connect(this.ambientBus);
    const far = (): void => {
      if (this.ctx?.state === 'running') this.playRaw('bigToll', 0.1, 0.5 + Math.random() * 0.12, (Math.random() - 0.5) * 1.2, this.ambientBus);
      window.setTimeout(far, 11000 + Math.random() * 12000);
    };
    window.setTimeout(far, 4000);
  }

  setListener(x: number, z: number, camYaw: number, y = 0): void {
    this.listener = { x, y, z, yaw: camYaw };
  }
  /** De dónde viene: lado, cuánto llega y hasta qué agudo. Lo lejano suena flojo y sordo, y lo de la espalda, algo tapado. */
  private spot(at: Place): { pan: number; near: number; cut: number } {
    const { x, y, z, yaw } = this.listener;
    const [dx, dz] = [at.x - x, at.z - z];
    const flat = Math.hypot(dx, dz);
    const dist = Math.hypot(flat, at.y === undefined ? 0 : at.y - y);
    const right = -dx * Math.cos(yaw) + dz * Math.sin(yaw);
    const ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    const back = flat > 3 && ahead < 0 ? 1 - 0.45 * (-ahead / flat) : 1;
    return {
      pan: flat > 0.5 ? (right / flat) * Math.min(1, flat / 6) * 0.7 : 0,
      near: Math.min(1, Math.max(0, (62 - dist) / 14)) / (1 + Math.max(0, dist - 5) * 0.09),
      cut: Math.min(20000, (20000 * back) / (1 + Math.max(0, dist - 8) * 0.22)),
    };
  }
  /** Lo que hay entre un sonido y el bus: su sitio. */
  private stand(at: Place | undefined, bus: AudioNode, gain = 1): { into: GainNode; near: number } | null {
    const ctx = this.ctx!;
    const { pan, near, cut } = at ? this.spot(at) : { pan: 0, near: 1, cut: 20000 };
    if (near <= 0.001) return null;
    const into = ctx.createGain();
    into.gain.value = gain * near;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    if (cut < 16000) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = cut;
      lp.Q.value = 0.3;
      into.connect(lp).connect(p);
    } else into.connect(p);
    p.connect(bus);
    return { into, near: near * gain };
  }

  /** Con el tiempo enemigo detenido, el mundo suena bajo el agua. */
  setSlow(on: boolean): void {
    if (on === this.slow || !this.ctx) return;
    this.slow = on;
    this.filter.frequency.setTargetAtTime(on ? 1300 : 20000, this.ctx.currentTime, on ? 0.04 : 0.15);
  }

  /** La campana lejana del fondo: sin sitio y sin contar entre las voces. */
  private playRaw(name: SoundName, gain: number, rate: number, pan: number, bus: AudioNode): void {
    const ctx = this.ctx;
    const buf = this.bank.get(name);
    if (!ctx || !buf || ctx.state !== 'running') return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const [g, p] = [ctx.createGain(), ctx.createStereoPanner()];
    g.gain.value = gain;
    p.pan.value = pan;
    src.connect(g).connect(p).connect(bus);
    src.start();
  }
  /** Una voz: muestra → volumen → su sitio, con su parte de reverberación. `skip`: segundos que se salta del principio. */
  private voice(buffer: AudioBuffer, stand: { into: GainNode; near: number }, o: { gain: number; rate: number; wet: number; delay?: number; skip?: number }): Sounding | null {
    const ctx = this.ctx!;
    const { priority } = this;
    const start = ctx.currentTime + (o.delay ?? 0);
    if (!this.pool.room(priority, ctx.currentTime)) return null;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = o.rate;
    const g = ctx.createGain();
    g.gain.value = o.gain;
    src.connect(g).connect(stand.into);
    let send: GainNode | null = null;
    if (o.wet > 0) {
      send = ctx.createGain();
      send.gain.value = o.wet * stand.near;
      g.connect(send).connect(priority === PRIORITY.aviso ? this.wet : this.lane.wet);
    }
    src.start(start, o.skip ?? 0);
    src.addEventListener('ended', () => (g.disconnect(), send?.disconnect()));
    const v: Sounding = {
      priority, start, end: start + buffer.duration / o.rate,
      stop: (fade) => {
        const t = ctx.currentTime;
        if (t < start) return src.stop();
        g.gain.setTargetAtTime(0, t, fade / 3);
        src.stop(t + fade * 1.6);
      },
    };
    this.pool.add(v);
    return v;
  }
  /** Capas de un mismo golpe: salen del mismo sitio y se desafinan juntas. */
  private sheaf(parts: readonly Part[], at?: Place, delay = 0): Sounding[] {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running') return [];
    return this.spread(parts, this.deck.shade(), at, delay);
  }
  private spread(parts: readonly Part[], shade: { rate: number; gain: number }, at?: Place, delay = 0, skip = 0): Sounding[] {
    const stand = this.stand(at, this.priority === PRIORITY.aviso ? this.fxBus : this.lane.dry, shade.gain);
    if (!stand) return [];
    return parts.flatMap((p) => {
      const d: LayerDef = SHEETS[p.layer];
      const v = this.voice(this.sheet(p.layer, this.deck.pick(p.layer, VARIANTS)), stand, {
        gain: d.gain * p.gain, rate: p.rate * shade.rate, wet: d.wet, delay: delay + (p.delay ?? 0), skip,
      });
      return v ?? [];
    });
  }
  private newLane(ctx: AudioContext): { dry: GainNode; wet: GainNode } {
    const lane = { dry: ctx.createGain(), wet: ctx.createGain() };
    lane.dry.connect(this.room);
    lane.wet.connect(this.wet);
    return lane;
  }
  /** Calla en el acto lo que suene o esté por sonar, menos la música. En el selector, al cambiar de personaje. */
  hush(): void {
    this.hushes++;
    this.hushSax(0.05);
    this.pool.stop(0.04);
    this.windup = [];
    this.struck = [];
    this.fallen = [];
    const { ctx } = this;
    if (!ctx) return;
    const { dry, wet } = this.lane;
    for (const g of [dry, wet]) g.gain.setTargetAtTime(0, ctx.currentTime, 0.018);
    setTimeout(() => (dry.disconnect(), wet.disconnect()), 200);
    this.lane = this.newLane(ctx);
    this.last.clear();
  }

  /** Se acabó esta partida, o este personaje: calla y olvida en qué andaba. */
  reset(): void {
    this.hush();
    this.bear = false;
    this.attack = undefined;
  }

  play(name: SoundName, opts: PlayOptions = {}): Sounding | null {
    const ctx = this.ctx;
    const buffer = this.bank.get(name);
    if (!ctx || !buffer || ctx.state !== 'running') return null;
    // Varios impactos del mismo tipo en el mismo instante: uno basta y no satura.
    const now = ctx.currentTime + (opts.delay ?? 0);
    if (Math.abs(now - (this.last.get(name) ?? -1)) < 0.028) return null;
    this.last.set(name, now);
    const d = SOUNDS[name];
    const stand = this.stand(opts.at, this.priority === PRIORITY.aviso ? this.fxBus : this.lane.dry);
    if (!stand) return null;
    const rate = (opts.rate ?? 1) * (1 + (Math.random() - 0.5) * 2 * d.vary);
    return this.voice(buffer, stand, { gain: d.gain * (opts.gain ?? 1), rate, wet: d.wet, delay: opts.delay });
  }

  // --- Golpes por capas ---------------------------------------------------------

  private blowOf(w: WeaponId): BlowVoice {
    return this.bear ? BEAR : BLOWS[w];
  }
  /** Una capa suelta. Con `once`, varias iguales en el mismo instante son una. */
  private lone(part: Part, o: { at?: Place; gain?: number; rate?: number; delay?: number; once?: number } = {}): Sounding[] {
    if (!this.ctx) return [];
    const now = this.ctx.currentTime + (o.delay ?? 0);
    if (o.once && Math.abs(now - (this.last.get(part.layer) ?? -9)) < o.once) return [];
    if (o.once) this.last.set(part.layer, now);
    return this.sheaf([{ layer: part.layer, gain: part.gain * (o.gain ?? 1), rate: part.rate * (o.rate ?? 1) }], o.at, o.delay);
  }
  /** Un disparo de Última y la calle que lo devuelve. */
  private shoot(force: Strike['force'], o: { at?: Place; gain?: number; rate?: number } = {}): void {
    this.lone(SHOT[force], o);
    this.lone(SHOT_ECHO[force], { ...o, once: 0.2 });
  }
  /** El aire se adelanta para llegar a lo más alto justo en el contacto. */
  private breeze(voice: BlowVoice, force: Strike['force'], contact: number, at?: Place): Sounding[] {
    if (this.ctx?.state !== 'running') return [];
    const air = voice.air[force];
    const shade = this.deck.shade();
    const rate = air.rate * shade.rate;
    const lead = contact - SHEETS[air.layer].peak / rate;
    return this.spread([air], shade, at, Math.max(0, lead), Math.max(0, -lead) * rate);
  }
  private wind(voice: BlowVoice, id: string, force: Strike['force']): void {
    if (!this.ctx) return;
    const def = attackById(id);
    // En una serie, un silbido por golpe; el último, si es más fuerte, lo dice.
    for (const h of def.hits) {
      const contact = ticks(h.from ?? def.startup) / 60;
      if (!contact) continue;
      const voices = this.breeze(voice, def.hits.length > 1 ? forceOf(id, h.power) : force, contact);
      if (id === 'ph1') {
        const dug = this.play('dig', { delay: 0.11, gain: 0.8 });
        if (dug) voices.push(dug);
      }
      this.windup.push({ voices, contact: this.ctx.currentTime + contact });
    }
  }
  /** Algo ha cortado el ataque: si aún no había llegado, su aire se calla. */
  private unwind(): void {
    for (const w of this.windup) if (this.ctx && this.ctx.currentTime < w.contact - 0.03) for (const v of w.voices) v.stop(0.04);
    this.windup = [];
  }
  /**
   * Fin del tick: lo que ha pegado a la vez suena como un solo golpe, en medio de todos. `bear`: si el oso sigue fuera;
   * a veces se va entre dos ticks (retirada, demostraciones) y nadie lo anuncia.
   */
  flush(bear = this.bear): void {
    this.bear = bear;
    this.mourn();
    const all = this.struck;
    if (!all.length) return;
    this.struck = [];
    const order = ['ligero', 'pesado', 'remate'] as const;
    const force = order[Math.max(...all.map((s) => order.indexOf(s.force)))]!;
    const mean = (k: 'x' | 'y' | 'z'): number => all.reduce((n, s) => n + (s.at[k] ?? 0), 0) / all.length;
    const materials = all.flatMap((s) => s.material ?? []);
    this.priority = PRIORITY.golpe;
    // Una onda cruza a veinte en veinte ticks seguidos: también eso es un golpe, el primero, y los demás van detrás.
    const now = this.ctx?.currentTime ?? 0;
    const rank = order.indexOf(force);
    const trailing = now - this.blow.at < 0.055 && rank <= this.blow.rank;
    this.blow = { at: now, rank: trailing ? this.blow.rank : rank };
    const quiet = (all.every((s) => s.soft) ? 0.5 : 1) * (trailing ? 0.4 : 1);
    this.sheaf(strike(all[0]!.voice, { force, materials, ground: all.some((s) => s.ground), count: materials.length }).slice(0, trailing ? 2 : 3).map((p) => ({ ...p, gain: p.gain * quiet })), { x: mean('x'), y: mean('y'), z: mean('z') });
    this.priority = PRIORITY.resto;
    if (force === 'remate' && !trailing) this.duck('remate');
  }
  /** Los caídos del tick: una voz por materia, en medio de los suyos. */
  private mourn(): void {
    const all = this.fallen;
    if (!all.length) return;
    this.fallen = [];
    for (const m of ['bronce', 'cera', 'tela'] as const) {
      const mine = all.filter((f) => madeOf(f.kind) === m);
      if (!mine.length) continue;
      const mean = (k: 'x' | 'y' | 'z'): number => mine.reduce((n, f) => n + (f.at[k] ?? 0), 0) / mine.length;
      this.lone(DEATHS[m], { at: { x: mean('x'), y: mean('y'), z: mean('z') }, gain: 1 + Math.min(0.4, Math.log2(mine.length) * 0.12) });
    }
  }
  /** La definitiva de cada uno. */
  private climax(who: 'oso' | 'repique' | 'eructo' | 'oni' | 'lluvia'): void {
    if (who === 'oso') return this.roar();
    if (who === 'oni') {
      this.play('inhala', { gain: 0.7, rate: 0.8 });
      this.sheaf(ONI, undefined, 0.12);
      return this.duck('definitiva', 0.12);
    }
    if (who === 'lluvia') {
      this.play('inhala', { gain: 0.6, rate: 1.2 });
      return this.sax?.play(rainCall(this.chordIn));
    }
    this.play(who === 'repique' ? 'burst' : 'eructazo');
    this.sheaf(WEIGHT);
    this.duck('definitiva');
  }
  private roar(delay = 0): void {
    this.play('inhala', { gain: 0.8, rate: 1.4, delay });
    this.sheaf(ROAR, undefined, delay + ROAR_AT);
    this.duck('definitiva', delay + ROAR_AT);
  }

  // --- Sala de sonido -----------------------------------------------------------

  /** Un golpe entero, con su aire delante. `id`: un ataque de verdad, con sus tiempos. */
  rehearse(who: WeaponId | 'oso', what: { id: string } | { force: Force }, material: Material, at?: Place): void {
    const voice = who === 'oso' ? BEAR : BLOWS[who];
    this.priority = PRIORITY.golpe;
    if ('force' in what && what.force === 'definitiva') this.climax(who === 'barra' || who === 'trigo' ? 'eructo' : who === 'penultima' || who === 'ultima' ? 'oni' : who === 'oso' || who === 'pala' || who === 'manos' ? 'oso' : who === 'meridiana' || who === 'vigilia' ? 'lluvia' : 'repique');
    else {
      const id = 'id' in what ? what.id : undefined;
      const force = 'id' in what ? forceOf(what.id, attackById(what.id).hits[0]!.power) : (what.force as Strike['force']);
      const def = id ? attackById(id) : null;
      const contact = id ? contactOf(id) : who === 'ultima' ? 0.02 : 0.3;
      // Solo las balas truenan: el culatazo y el gancho, no.
      if (who === 'ultima' && (!def || def.ammo)) this.shoot(force);
      if (contact && !(who === 'ultima' && !def)) this.breeze(voice, force, contact, at);
      this.sheaf(strike(voice, { force, materials: [materialOf(undefined, false, id) === 'piedra' ? 'piedra' : material], ground: Boolean(def?.hits[0]!.shock), count: 1 }), at, contact);
      if (force === 'remate') this.duck('remate', contact);
    }
    this.priority = PRIORITY.resto;
  }
  /** Un punto visto desde quien escucha: metros a la izquierda y metros por delante. */
  around(left: number, ahead: number): { x: number; y: number; z: number } {
    const { x, y, z, yaw } = this.listener;
    return { x: x + left * Math.cos(yaw) + ahead * Math.sin(yaw), y, z: z - left * Math.sin(yaw) + ahead * Math.cos(yaw) };
  }
  /** Una capa suelta: en la sala, y en las presentaciones. */
  solo(name: LayerName, at?: Place, o: { gain?: number; rate?: number; delay?: number } = {}): void {
    this.lone({ layer: name, gain: 1, rate: 1 }, { ...(at && { at }), ...o });
  }
  /** Voces abiertas ahora mismo. */
  get voices(): number {
    return this.ctx ? this.pool.size(this.ctx.currentTime) : 0;
  }

  /** Saxofón listo para tocar, o `null` si aún no hay sonido. */
  private get sax(): Sax | null {
    if (!this.horn && this.ctx) this.horn = new Sax(this.ctx, this.fxBus, this.wet);
    return this.horn;
  }
  /** Lo prepara con tiempo: la primera nota no puede llegar tarde. */
  tuneSax(): void {
    void this.sax;
  }
  get saxVoices(): number {
    return this.horn?.voices ?? 0;
  }
  /** Frase de presentación. Devuelve los segundos que dura, suene o no. */
  greetSax(): number {
    this.phrase(GREETING_LINE);
    return GREETING_SECONDS;
  }
  /** Una frase suelta en los menús. Si se manda callar antes de tener las muestras, no llega a sonar. */
  phrase(line: readonly Note[]): void {
    const { sax, ctx, hushes } = this;
    if (!sax || !ctx) return;
    const from = ctx.currentTime;
    void sax.ready.then(() => {
      if (hushes !== this.hushes) return;
      const late = ctx.currentTime - from;
      sax.play(late < 0.02 ? line : line.filter((n) => n.at > late), -late);
    });
  }
  hushSax(fade = 0.18): void {
    this.horn?.cut('solo', fade);
    this.horn?.cut('melodía', fade);
  }

  /** Un ataque de instrumento: la frase cae en el acorde de la música y en el instante del contacto. */
  private perform(id: string): void {
    const { sax } = this;
    if (!sax) return;
    const at = contactOf(id) - 0.022;
    const chord = this.chordIn(at);
    if (attackById(id).sustain) {
      sax.play([{ at: 0, midi: longNote(chord, this.chordIn(at + 2.4)), len: 3, gain: 1.05, from: -2 }], at);
      return;
    }
    sax.play(phraseOf(id, chord, this.state.rank, Math.random), at);
  }
  private readonly chordIn = (seconds: number): readonly number[] => this.music?.chord(seconds) ?? [0, 3, 7];

  private weapon: WeaponId = 'badajo';
  /** Cuándo maulló el último. */
  private mewed = 0;
  private bubbled = 0;
  /** Arma cuyo timbre llevan los próximos impactos. */
  setWeapon(w: WeaponId): void {
    this.weapon = w;
  }

  stepOn(floor: Floor, o: { gain?: number; rate?: number } = {}): void {
    this.lone(STEPS[floor], o);
  }
  /** Una pisada. Con carga suena más grave y más llena. */
  step(sprint: boolean, load = 0, gain = 1): void {
    this.stepOn(this.floor(), { gain: (sprint ? 1.4 : 1) * gain * (1 + load * 0.5), rate: 1 - load * 0.22 });
    if (load > 0) this.play('land', { gain: 0.28 * load * gain, rate: 0.7 });
  }

  /** Sonidos que nacen del dibujo: algo vuelve a su funda, la punta contra el suelo. El aire de cada tajo va con el golpe. */
  cue(name: string, gain = 1): void {
    if (name === 'recoger') this.play('whip', { gain: 0.4 * gain, rate: 1.5 });
    else if (name === 'roce') this.play('scrape', { gain });
    else if (name.startsWith('eructo')) this.play(name as SoundName, { gain });
  }

  /** Alguien habla en una conversación: un golpe de voz con su tono, o un maullido. */
  say(who: string): void {
    if (who === 'Chupito') return void this.play('chupito', { gain: 0.6 });
    if (who === 'La Marquesa') return void this.play('miauMarquesa', { gain: 0.35, rate: 1.5 });
    const n = [...who].reduce((a, c) => a + c.charCodeAt(0), 0);
    this.play('hookBite', { gain: 0.35, rate: 0.6 + (n % 7) * 0.09 });
  }

  /** Después de los eventos de cada tick hay que llamar a `flush`. */
  onEvent(e: SimEvent): void {
    // En silencio, ni los avisos: solo quedan los gestos.
    if (this.muted && e.type !== 'hush' && HEARD_NOT.has(e.type)) return;
    this.priority = WARNINGS.has(e.type) ? PRIORITY.aviso : MINE.has(e.type) ? PRIORITY.golpe : PRIORITY.resto;
    this.sound(e);
    this.priority = PRIORITY.resto;
  }
  /** Mientras avisan, los golpes propios bajan un poco: el aviso se tiene que oír. */
  private clear(): void {
    if (!this.ctx) return;
    const { gain } = this.room;
    const t = this.ctx.currentTime;
    gain.cancelScheduledValues(t);
    gain.setTargetAtTime(0.62, t, 0.008);
    gain.setTargetAtTime(1, t + 0.12, 0.07);
  }

  private sound(e: SimEvent): void {
    switch (e.type) {
      case 'swap': {
        this.weapon = e.weapon;
        if (!VOICES[e.weapon].plays) this.horn?.cut('solo', 0.07);
        const { draw } = VOICES[e.weapon];
        if (typeof draw === 'string') this.play(draw, { gain: e.combo ? 1.3 : 1 });
        else this.lone(draw, { gain: e.combo ? 1.3 : 1 });
        break;
      }
      case 'hookCast': {
        const { cast } = VOICES[this.weapon];
        if (cast === 'tiro') this.shoot('ligero', { gain: 0.9 });
        else if (cast) this.play(cast.name, cast);
        else this.play('whip', { rate: 1.3 });
        break;
      }
      case 'hookGrab':
        this.play('hookBite', { at: e.pos });
        if (e.mode === 'ir') this.play('dodge', { gain: 1.4, rate: 0.7, delay: 0.03 });
        break;
      case 'rank':
        if (e.up) this.play('rankUp', { rate: 2 ** ([0, 0, 3, 7, 10, 12][e.rank]! / 12), gain: 0.7 + e.rank * 0.1 });
        else this.play('rankDown');
        break;
      case 'repique':
        if (e.on) this.climax('repique');
        else this.play('toll', { rate: 0.8, gain: 0.7 });
        if (this.horn) {
          if (e.on) this.horn.play(ringingPhrase(this.chordIn, this.music?.beat ?? 0), 0, 'melodía');
          else this.horn.cut('melodía', 0.3);
        }
        break;
      case 'burpStart':
        this.play('clonc', { gain: 0.9, rate: 0.9, delay: 0.15 });
        this.play('inhala', { gain: 1, delay: 0.17 });
        break;
      case 'burp':
        this.climax('eructo');
        break;
      case 'bearStart':
        this.unwind();
        this.roar();
        break;
      case 'bear':
        this.bear = e.on;
        if (e.on) this.struck.push({ voice: BEAR, force: 'remate', material: 'piedra', ground: true, at: e.pos });
        else {
          this.sheaf([{ layer: 'gruñido', gain: 1, rate: 0.72 }], e.pos);
          this.play('toll', { rate: 0.8, gain: 0.5 });
        }
        break;
      case 'oniStart':
        this.unwind();
        this.climax('oni');
        break;
      case 'oni':
        if (e.on) this.play('bigToll', { gain: 0.7, rate: 0.7 });
        else this.play('toll', { rate: 0.7, gain: 0.4 });
        break;
      case 'oniCut':
        this.lone(BLOWS.penultima.body.pesado, { at: e.pos, gain: 0.5, rate: 0.68, once: 0.03 });
        break;
      case 'oniShot':
        this.lone(SHOT.pesado, { at: e.pos, gain: 0.5, rate: 0.8, once: 0.03 });
        break;
      case 'oniFinale':
        this.play('filo', { gain: 1, rate: 0.8 });
        this.play('inhala', { gain: 0.6, rate: 1.5, delay: 0.1 });
        break;
      case 'oniStrike':
        this.sheaf([{ layer: 'corteRemate', gain: 0.62, rate: 0.7 }, { layer: 'tiroSeco', gain: 0.7, rate: 0.6 }, { layer: 'colaDefinitiva', gain: 0.7, rate: 1 }]);
        for (let i = 1; i < 4; i++) this.play('filo', { gain: 1.1, rate: 0.55 + i * 0.12, delay: i * 0.03 });
        this.duck('definitiva');
        break;
      case 'rainStart':
        this.unwind();
        this.climax('lluvia');
        break;
      case 'rain':
        if (!e.on) {
          this.play('toll', { rate: 0.8, gain: 0.5 });
          break;
        }
        this.play('burst', { gain: 0.8 });
        this.sheaf(WEIGHT);
        this.duck('definitiva');
        break;
      case 'meteor':
        if (e.big) this.play('whooshH', { at: e.pos, gain: 1.4, rate: 0.45, delay: 0.1 });
        break;
      case 'meteorHit':
        if (e.big) {
          this.horn?.play(rainChord(this.chordIn(0)), 0, 'coro');
          this.play('bigToll', { gain: 1, rate: 0.6 });
          this.play('shards', { at: e.pos, gain: 1.4, rate: 0.7 });
          this.sheaf(WEIGHT);
          this.duck('definitiva');
          break;
        }
        this.horn?.play([rainNote(this.chordIn(0), e.n)], 0, 'melodía');
        this.play('thump', { at: e.pos, gain: 0.7, rate: 0.9 });
        this.play('shards', { at: e.pos, gain: 0.45, rate: 1.1 });
        break;
      case 'buried':
        // Al entrar, la tierra ya va en la cola del propio golpe.
        if (!e.on) this.play('dig', { at: e.pos, gain: 0.7, rate: 1.15 });
        else if (this.struck[0]) this.struck[0].ground = true;
        else this.play('dig', { at: e.pos, gain: 1.1, rate: 0.85 });
        break;
      case 'grab':
        this.struck.push({ voice: this.blowOf('manos'), force: 'ligero', material: e.dug ? 'piedra' : 'tela', ground: false, at: e.pos });
        break;
      case 'waveEnd':
        if (!e.rock) break;
        this.struck.push({ voice: this.blowOf('pala'), force: 'pesado', material: 'piedra', ground: false, at: e.pos });
        break;
      case 'poisonTick':
        // Con veinte envenenados borbotean por turnos, no a coro.
        if (this.ctx && (e.lethal || this.ctx.currentTime - this.bubbled > 0.09)) {
          this.bubbled = this.ctx.currentTime;
          this.play('eructo0', { at: e.pos, gain: e.lethal ? 0.4 : 0.1, rate: e.lethal ? 1.9 : 3.4 + (e.targetId % 4) * 0.35 });
        }
        break;
      case 'cat':
        // Seis a la vez serían un corral: como mucho, uno cada décima de segundo.
        if (!e.on) this.play('dodge', { at: e.pos, gain: 0.16, rate: 1.9 });
        else if (this.ctx && this.ctx.currentTime - this.mewed > 0.1) {
          this.mewed = this.ctx.currentTime;
          this.play((['miau0', 'miau1', 'miau2', 'miau3'] as const)[e.coat]!, { at: e.pos, gain: 0.75 });
        }
        break;
      case 'collect':
        this.play('clonc', { at: e.pos, gain: 0.5 + e.count * 0.2, rate: 1 - e.count * 0.14 });
        this.play('zarpa', { at: e.pos, gain: 0.8, rate: 0.75 });
        if (e.count >= 3) this.play('boom', { at: e.pos, gain: 0.7 });
        break;
      case 'echo':
        this.play('echo', { at: e.pos });
        break;
      case 'shot':
        this.play('shot', { at: e.pos });
        break;
      case 'reflect':
        this.play('guard', { at: e.pos, rate: 1.2 });
        this.play('shot', { at: e.pos, rate: 1.5 });
        break;
      case 'splash':
        this.play('splash', { at: e.pos });
        break;
      case 'enemyShock':
        this.play('boom', { at: e.pos, gain: 1.1, rate: 0.8 });
        this.play('bigToll', { at: e.pos, gain: 0.6, rate: 1.2 });
        break;
      case 'wave':
        this.play('horn', { rate: 2 ** (e.index / 12) });
        break;
      case 'wavesClear':
        this.play('burst', { gain: 0.7, rate: 0.5 });
        break;
      case 'swing': {
        this.weapon = e.weapon;
        this.attack = e.attack;
        this.unwind();
        this.wind(this.blowOf(e.weapon), e.attack, forceOf(e.attack, e.power));
        if (VOICES[e.weapon].plays) this.perform(e.attack);
        break;
      }
      case 'gunshot':
        this.shoot(e.last ? 'remate' : forceOf(e.attack, attackById(e.attack).hits[0]!.power));
        if (e.last) this.play('toll', { gain: 0.4, rate: 1.9 });
        this.play('casquillo', { gain: 0.7, delay: 0.24 + Math.random() * 0.08 });
        break;
      case 'reload':
        // El giro acompaña a la recarga; el cierre la da por hecha.
        this.lone({ layer: e.on ? 'giroTambor' : 'cierre', gain: 1, rate: 1 });
        break;
      case 'sheathe':
        this.lone({ layer: 'clic', gain: e.echoes > 0 ? 1.4 : 1, rate: e.echoes > 0 ? 0.92 : 1 });
        break;
      case 'echoBurst':
        this.lone(BLOWS.penultima.body.pesado, { at: e.pos, gain: 0.45 + e.count * 0.05, rate: 1.1, once: 0.03 });
        for (let i = 1; i < Math.min(4, e.count); i++) this.play('filo', { at: e.pos, gain: 0.9, rate: 1 + i * 0.12, delay: i * 0.04 });
        this.play('shards', { at: e.pos, gain: 0.35 + e.count * 0.1 });
        if (e.count >= 6) this.play('bigToll', { at: e.pos, gain: 0.55, rate: 1.7 });
        break;
      case 'just':
        this.play('glass', { gain: 0.9, rate: 1.5 });
        break;
      case 'farCut':
        this.play('filo', { at: e.pos, gain: 1.3, rate: e.just ? 0.7 : 0.85 });
        break;
      case 'blink':
        this.play('dodge', { rate: 1.5, gain: 1.1 });
        break;
      case 'attackEnd':
        this.unwind();
        // Lo que corta el ataque corta la nota; si ha acabado solo o sigue la frase, se queda sonando.
        if (e.to !== 'suelo' && e.to !== 'aire' && e.to !== 'ataque') this.horn?.cut('solo', 0.07);
        break;
      case 'release':
        this.horn?.cut('solo', 0.12);
        break;
      case 'seal':
        if (e.echo) {
          this.play('glass', { at: e.pos, gain: 0.28, rate: 1.3 + e.count * 0.13 });
          break;
        }
        if (e.claw) {
          this.play('zarpa', { at: e.pos, gain: 0.5, rate: 1.3 + e.count * 0.2 });
          break;
        }
        this.play('glass', { at: e.pos, gain: 0.55, rate: 2 ** ([0, 4, 7][e.count - 1]! / 12) });
        break;
      case 'detonate': {
        // Al final de la Lluvia de Notas el acorde ya suena: cada sello solo se rompe.
        if (e.last) {
          this.play('glass', { at: e.pos, gain: 0.5, rate: 0.7 + e.count * 0.15 });
          break;
        }
        const notes = CHORD_OF_SEALS[e.count - 1]!;
        const chord = this.chordIn(0);
        this.play('shards', { at: e.pos, gain: 0.8 + e.count * 0.15 });
        this.play('toll', { at: e.pos, gain: 0.4 + e.count * 0.2, rate: 1.7 - e.count * 0.2 });
        if (e.count >= 3) this.play('bigToll', { at: e.pos, gain: 0.7, rate: 1.4 });
        this.horn?.play(notes.map((d) => ({ at: 0, midi: degree(chord, d), len: 0.3 + e.count * 0.16, gain: 0.9, from: -1 })), 0, 'coro');
        break;
      }
      case 'hit': {
        const at = e.pos;
        if (e.bell) this.play('toll', { at });
        const from = e.attack ? attackById(e.attack).weapon : this.weapon;
        // Lo que se lleva por delante quien sale volando es cuerpo contra cuerpo.
        const blow = this.blowOf(!e.attack && (from === 'pala' || from === 'barra') ? 'manos' : from);
        this.struck.push({ voice: blow, force: e.attack ? forceOf(e.attack, e.power) : 'ligero', material: materialOf(e.kind, e.reaction === 'guardia', e.attack), ground: false, at, soft: !e.attack });
        // Con Resonancia, los golpes entran en la armonía: la racha toca.
        const semi = this.state.rank > 0 ? (this.music?.tune() ?? null) : null;
        if (semi !== null) this.play('tone', { at, gain: 0.5 + this.state.rank * 0.12, rate: 2 ** (semi / 12) });
        break;
      }
      case 'shock':
        this.struck.push({ voice: this.blowOf(this.weapon), force: forceOf(this.attack, e.power), material: null, ground: true, at: e.pos });
        break;
      case 'charge':
        if (e.level) this.play('tick', { rate: 2 ** ([0, 4, 7][e.level - 1]! / 12), gain: 0.8 + e.level * 0.2 });
        if (!e.level || e.full) this.play(e.full ? 'charged' : 'charge');
        break;
      case 'dodge':
        this.lone({ layer: 'esquiva', gain: 1, rate: e.air ? 1.15 : 1 });
        break;
      case 'perfect':
        this.lone({ layer: 'esquivaPerfecta', gain: 1, rate: 1 });
        break;
      case 'parryStart':
        this.play('parryUp');
        break;
      case 'parry':
        this.lone({ layer: 'parada', gain: 1, rate: 1 });
        break;
      case 'playerHit':
        this.lone({ layer: e.staggered ? 'heridaHonda' : 'herida', gain: 1, rate: 1 });
        break;
      case 'playerDeath':
        // Lo que estuviera haciendo se corta con quien cae.
        this.unwind();
        this.pool.stop(0.12, (v) => v.priority === PRIORITY.golpe);
        this.play('death');
        this.hushSax();
        break;
      case 'respawn':
        this.play('toll', { gain: 0.5, rate: 1.3 });
        break;
      case 'jump':
        this.play('jump');
        if (e.kind === 'doble') this.play('airJump');
        if (e.kind === 'pisotón') this.play('clang', { rate: 1.5 });
        break;
      case 'land':
        this.play('land', { gain: Math.min(1.4, 0.4 + e.speed * 0.04), rate: 1 - e.load * 0.25 });
        this.lone(STEPS[this.floor()], { gain: Math.min(2.6, 1 + e.speed * 0.09), rate: 0.85 });
        if (e.load > 0 && e.speed > 5) {
          const k = Math.min(1, e.speed / 20) * e.load;
          this.play('thump', { gain: 0.35 + 0.65 * k, rate: 0.62 });
          this.play('quake', { gain: 0.45 * k, rate: 1.3, delay: 0.03 });
        }
        break;
      case 'wallrun':
        this.play('land', { gain: 0.6, rate: 1.5 });
        break;
      case 'telegraph':
        this.clear();
        this.play('telegraph', { at: e.pos });
        break;
      case 'glint':
        this.clear();
        this.play('glint', { at: e.pos });
        break;
      case 'enemySwing':
        this.play('enemySwing', { at: e.pos });
        break;
      case 'crash':
        this.play('land', { at: e.pos, gain: 1.3, rate: 0.8 });
        this.play('crush', { at: e.pos, gain: 0.5 });
        break;
      case 'guardBreak':
        this.play('shatter', { at: e.pos });
        break;
      case 'death':
        this.fallen.push({ kind: e.kind, at: e.pos });
        if (e.last) this.play('toll', { rate: 0.75, delay: 0.12 });
        break;
      case 'spawn':
        this.play('enemyDeath', { at: e.pos, gain: 0.5, rate: 0.6 });
        break;
      case 'bell':
        if (e.calls >= 10) this.play('bigToll', { at: e.pos });
        break;
      case 'hop':
        this.play('gust', { at: e.pos, rate: 1.4 });
        break;
      case 'pour':
        this.play('vertido', { at: e.pos, rate: 1.25 - 0.12 * e.radius });
        break;
      case 'draft':
        this.play('tiro', { at: e.pos });
        break;
      case 'ring':
        this.play('grind', { at: e.pos, gain: 0.8, rate: 1.7 });
        break;
      case 'chime':
        this.play('bigToll', { at: e.pos, gain: 1.1, rate: 1.5 });
        this.play('toll', { at: e.pos, rate: 0.75, delay: 0.18 });
        break;
      case 'mover':
        if (e.look === 'tablon' || e.look === 'toldo' || e.look === 'portillo') {
          this.play(e.end ? 'thump' : 'whooshH', { at: e.pos, gain: 0.8, rate: e.look === 'toldo' ? 1.5 : 0.9 });
          if (e.end) this.play('hookBite', { at: e.pos, rate: 0.6 });
        } else if (e.look === 'puerta') this.play(e.end ? 'boom' : 'grind', { at: e.pos, gain: e.end ? 0.5 : 1 });
        else {
          this.play(e.end ? 'boom' : 'stones', { at: e.pos, gain: 0.9 });
          if (e.end) this.play('stones', { at: e.pos });
        }
        break;
      case 'meow':
        this.play(e.other ? 'miau3' : 'chupito', { at: e.pos, gain: e.other ? 1.4 : 2.2 });
        break;
      case 'gatera':
        if (e.what === 'entra') this.play('trampilla', { at: e.pos, gain: 1.2, rate: 0.9 + 0.12 * e.in });
        else if (e.what === 'llena') this.play('perfect', { at: e.pos, gain: 0.7, rate: 1.2 });
        else if (e.what === 'sueño') this.play('bostezo', { at: e.pos, gain: 1.6 });
        else if (e.what === 'vacía') this.play('trampilla', { at: e.pos, rate: 0.7 });
        else this.play('guard', { at: e.pos, gain: 0.5, rate: 1.4 });
        break;
      case 'yarn':
        this.play('lana', { at: e.pos, gain: e.what === 'fin' ? 1.3 : 1, rate: e.what === 'bota' ? 0.8 : 1.1 });
        break;
      case 'belly':
        this.play('miauMarquesa', { at: e.pos, gain: 0.8, rate: 1.9 });
        this.play('ronroneo', { at: e.pos, gain: 1.1, delay: 0.4 });
        break;
      case 'vein':
        if (e.what === 'asoma') this.play('veta', { at: e.pos, gain: 1.3, rate: e.gas ? 0.7 : 1 });
        else if (e.what === 'golpe') this.play('hueco', { at: e.pos, gain: 1.2 });
        else if (e.what === 'mecha') this.play('mecha', { at: e.pos, gain: 1.5 });
        else if (e.what === 'estalla') {
          this.play('grisu', { at: e.pos, gain: 1.5 });
          this.play('stones', { at: e.pos, delay: 0.25 });
        } else {
          this.play('collapse', { at: e.pos, gain: 0.8, rate: 1.3 });
          this.play('stones', { at: e.pos, delay: 0.12 });
        }
        break;
      case 'freed':
        this.play('perfect', { gain: 0.8, rate: 0.75, delay: 0.3 });
        this.play('toll', { rate: 0.75, gain: 0.6, delay: 0.5 });
        break;
      case 'spotted':
        this.play(e.big ? 'entrañas' : 'tiznado', { at: e.pos, gain: e.big ? 1.6 : 1.2, rate: e.big ? 1.5 : 1.25 });
        if (e.big) this.play('perfect', { gain: 0.7, rate: 0.9 });
        break;
      case 'flight':
        if (e.what === 'empieza') {
          this.play('entrañas', { gain: 1.4, rate: 0.8 });
          this.play('collapse', { at: e.pos, delay: 0.3 });
        } else if (e.what === 'acaba') this.play('collapse', { at: e.pos, rate: 0.7, gain: 1.3 });
        else {
          this.play('stones', { at: e.pos, gain: 1.4, rate: 0.7 + Math.random() * 0.3 });
          if (Math.random() < 0.4) this.play('cruje', { at: e.pos, gain: 1.2 });
        }
        break;
      case 'temple':
        switch (e.what) {
          case 'lleno':
            this.play('temple', { gain: 0.9 });
            break;
          case 'hueco':
            this.play('falla', { at: e.pos, gain: 1.4 });
            this.play('mClave', { gain: 1.3, rate: 0.8, delay: 0.05 });
            break;
          case 'respuesta':
            this.play('mShami', { gain: 1.8, rate: 0.6675 });
            this.play('mShami', { gain: 1.3, rate: 1, delay: 0.02 });
            this.play('filo', { at: e.pos, gain: 1.3, rate: 0.9 });
            this.play('mTimbal', { gain: 0.9, rate: 0.8 });
            break;
          case 'prisa':
            this.play('mClave', { gain: 0.8, rate: 0.5 });
            break;
          case 'amago':
            this.play('mClave', { at: e.pos, gain: 0.9, rate: 1.5 });
            break;
          case 'nadie':
            // La campanilla de llamar, y nadie al otro lado.
            for (let i = 0; i < 3; i++) this.play('glass', { gain: 0.5 - i * 0.12, rate: 0.8, delay: i * 0.22 });
            this.play('falla', { gain: 0.9, rate: 0.6, delay: 0.7 });
            break;
          case 'hora':
            this.duck('definitiva', 0.4);
            for (let i = 0; i < Math.min(3, e.n); i++) this.play('hora', { gain: 1, rate: 1, delay: 0.5 + i * 1.15 });
        }
        break;
      case 'time':
        switch (e.what) {
          case 'para':
            this.sink(true);
            this.play('detiene', { gain: 1 });
            break;
          case 'sigue':
            this.sink(false);
            this.play('reanuda', { gain: 1 });
            break;
          case 'falta':
            this.play('sordo', { gain: 0.9, rate: 1.4 });
            break;
          case 'guarda':
            // El golpe no suena todavía: solo se queda puesto. Cada uno, un poco más agudo.
            this.play('sordo', { at: e.pos, gain: 0.8, rate: 1.1 });
            this.play('glass', { at: e.pos, gain: 0.22, rate: 0.7 + Math.min(16, e.n) * 0.05 });
            break;
          case 'rebota':
            this.play('clang', { at: e.pos, gain: 0.8, rate: 0.5 });
            break;
          case 'chasquido':
            this.play('castaneta', { gain: 1.3 });
            break;
          case 'suelta':
            this.play('castaneta', { gain: 1, rate: 1.3 });
            break;
          case 'coge':
            this.play('hookBite', { gain: 1.4, rate: 0.5 });
            this.play('clang', { gain: 1, rate: 0.4 });
            break;
          case 'libre':
            this.play('shatter', { gain: 0.9, rate: 0.8 });
            this.play('perfect', { gain: 0.7, rate: 0.75 });
            break;
          case 'cae':
            this.play('cascote', { at: e.pos, gain: 1.1, rate: 0.95 + Math.random() * 0.1 });
            break;
          case 'tañe':
            this.play('badajazo', { at: e.pos, gain: 1, rate: 0.95 + Math.random() * 0.1 });
        }
        break;
      case 'cue': {
        const { voice, what } = e;
        if (what === 'despierta') {
          if (voice === 'clara') {
            this.play('mPiano', { at: e.pos, gain: 0.8, rate: 2 });
            this.play('mPiano', { at: e.pos, gain: 0.6, rate: 3, delay: 0.09 });
          } else if (voice === 'grave') {
            this.play('mTimbal', { at: e.pos, gain: 1.6 });
            this.play('tramoya', { at: e.pos, delay: 0.12 });
          } else {
            this.play('mArco', { at: e.pos, gain: 0.9, rate: 1 });
            this.play('mArco', { at: e.pos, gain: 0.7, rate: 1.5, delay: 0.05 });
            this.play('tramoya', { at: e.pos, delay: 0.3, rate: 0.85 });
          }
        } else if (what === 'toca') this.play('mArco', { at: e.pos, gain: 0.3, rate: 0.75 });
        else if (what === 'sordo') this.play('sordo', { at: e.pos });
        else if (what === 'duerme') this.play('tramoya', { at: e.pos, gain: 0.7, rate: 1.2 });
        else if (what === 'foco') this.play('candileja', { at: e.pos, gain: 1.4 });
        else if (what === 'suelta') this.play('tramoya', { at: e.pos, gain: 1.4, rate: 1.7 });
        else {
          this.play('boom', { at: e.pos, gain: 1.2, rate: 0.9 });
          this.play('stones', { at: e.pos, gain: 0.7, rate: 1.4 });
        }
        break;
      }
      case 'hush':
        if (e.on) {
          this.play('robo', { gain: 1.3 });
          window.setTimeout(() => this.place === 'teatro' && this.quietNow && this.mute(true), 650);
          this.quietNow = true;
        } else {
          this.quietNow = false;
          this.mute(false);
          this.play('robo', { gain: 1.1, rate: 1.4 });
          this.play('perfect', { gain: 0.9, rate: 0.8, delay: 0.1 });
          this.play('mMetal', { gain: 0.6, delay: 0.1 });
        }
        break;
      case 'keg':
        this.play('torno', { at: e.pos, gain: 1.3 });
        break;
      case 'slab':
        this.play('cruje', { at: e.pos, gain: 1.5, rate: 0.7 });
        this.play('grind', { at: e.pos, gain: 1.1, rate: 0.7, delay: 0.5 });
        break;
      case 'lair':
        if (e.what === 'esconde') this.play('stones', { at: e.pos, gain: 1.5, rate: 0.6 });
        else if (e.what === 'gruñe') this.play('entrañas', { at: e.pos, gain: 1.7, rate: 1.15 });
        else if (e.what === 'foco') this.play('torno', { gain: 0.9, rate: 1.4 });
        else {
          this.play('entrañas', { at: e.pos, gain: 1.6, rate: 1.7 });
          this.play('quake', { at: e.pos, gain: 0.9 });
        }
        break;
      case 'checkpoint':
        this.play('toll', { rate: 1.5, gain: 0.6 });
        if (e.first) this.play('perfect', { gain: 0.5, rate: 0.75, delay: 0.1 });
        break;
      case 'encounter':
        if (e.on) this.play('horn', { rate: 0.8, gain: 0.7 });
        else this.play('toll', { rate: 0.6, gain: 0.9, delay: 0.3 });
        break;
      case 'echoHeard':
        this.play('whisper');
        this.play('glass', { gain: 0.6, rate: 0.6 });
        break;
      case 'learned':
        this.play('tick', { gain: 0.5, rate: 1.5 });
        break;
      case 'bossEnter':
        if (this.place === 'tejados') {
          this.play('miauMarquesa');
          break;
        }
        if (this.place === 'teatro') {
          // Tres golpes de batuta en el atril, y la orquesta que ya no está.
          for (let i = 0; i < 3; i++) this.play('mClave', { gain: 2.4, rate: 0.7, delay: i * 0.26 });
          for (const r of [0.5, 0.75, 1, 1.2]) this.play('mArco', { gain: 0.8, rate: r, delay: 0.95 });
          this.play('mTimbal', { gain: 1.5, delay: 0.95, rate: 0.8 });
          break;
        }
        if (this.place === 'ronda') {
          // Las doce, deprisa, y una sola cuerda.
          for (let i = 0; i < 4; i++) this.play('hora', { gain: 1.1 - i * 0.1, delay: i * 0.55 });
          this.play('mShami', { gain: 2, rate: 0.6675, delay: 2.3 });
          this.play('horn', { rate: 0.5, gain: 0.7, delay: 0.4 });
          break;
        }
        if (this.place === 'grieta') {
          // Doce, demasiado deprisa, y una más.
          for (let i = 0; i < 6; i++) this.play('hora', { gain: 0.7, rate: 1.5, delay: i * 0.17 });
          this.play('bigToll', { gain: 1.3, rate: 0.6, delay: 1.25 });
          for (const r of [0.5, 0.6, 0.75]) this.play('mCoro', { gain: 0.9, rate: r, delay: 1.25 });
          break;
        }
        if (this.place === 'mina') {
          this.play('entrañas', { gain: 1.8, rate: 0.75 });
          this.play('collapse', { delay: 0.5 });
          break;
        }
        this.play('bigToll', { rate: 0.8 });
        this.play('horn', { rate: 0.6, delay: 0.25 });
        break;
      case 'bossPhase':
        if (this.place === 'tejados') this.play('bufido', { rate: 0.7, gain: 1.3 });
        if (this.place === 'mina') this.play('entrañas', { rate: 0.9, gain: 1.6 });
        if (this.place === 'grieta') this.play('castaneta', { gain: 1.6, rate: 0.7, delay: 1.3 });
        this.play('burst', { rate: 0.7 });
        this.play('quake', { delay: 0.1 });
        break;
      case 'crumble':
        this.play('collapse');
        break;
      case 'bossKneel':
        this.play('shatter', { at: e.pos, rate: 0.7 });
        this.play('bigToll', { rate: 0.6, delay: 0.2 });
        break;
      case 'finale':
        if (e.tender && this.place === 'teatro') {
          // El tema del paseo, por fin acabado: la última nota es la que faltaba.
          this.sax?.play(LAST_BAR.map(([at, midi, len, gain]) => ({ at, midi, len, gain })), 0.7);
          for (const [i, r] of [0.5, 0.594, 0.667, 0.5].entries()) this.play('mPiano', { gain: 0.6, rate: r, delay: 0.7 + i * 1.3 });
          for (const r of [0.75, 0.944]) this.play('mPiano', { gain: 0.45, rate: r, delay: 4.7 });
          this.play('mClave', { gain: 0.5, delay: 7.4, rate: 0.5 });
          break;
        }
        if (e.tender && this.place === 'grieta') {
          // Se rompe, y no se oye: el brazo está dentro. Solo queda un coro, muy abajo, y su propio pulso.
          this.play('detiene', { gain: 1.1, rate: 0.7, delay: 1.5 });
          this.play('cascote', { gain: 0.9, rate: 0.6, delay: 1.55 });
          for (const [i, r] of [0.5, 0.594, 0.749].entries()) this.play('mCoro', { gain: 0.8, rate: r, delay: 2.4 + i * 0.9 });
          for (let i = 0; i < 4; i++) this.play('mTimbal', { gain: 0.7 - i * 0.12, rate: 0.6, delay: 2.4 + i * 1.05 });
          this.play('glass', { gain: 0.5, rate: 0.5, delay: 6.5 });
          break;
        }
        if (e.tender && this.place === 'ronda') {
          // Cuatro notas muy separadas; el resto lo pone la vaina. Después, la una.
          for (const [i, r] of [1, 1.06, 1, 0.75].entries()) this.play('mShami', { gain: 1.1, rate: r * 0.75, delay: 0.5 + i * 1.05 });
          this.play('temple', { gain: 1, delay: 5.15 });
          this.play('hora', { gain: 1.2, delay: 6.6 });
          break;
        }
        if (e.tender && this.place === 'mina') {
          // Un solo golpe, y todo lo que estaba sujeto se suelta.
          this.play('entrañas', { rate: 0.6, gain: 0.8 });
          this.play('mPico', { delay: 2.3, gain: 1.6, rate: 0.6 });
          this.play('shatter', { delay: 2.32, rate: 0.6, gain: 1.2 });
          this.play('collapse', { delay: 2.6, rate: 0.7, gain: 1.2 });
          this.play('toll', { delay: 3.6, rate: 0.75, gain: 0.8 });
          break;
        }
        if (e.tender) {
          for (const [i, r] of [0.9, 1, 0.94].entries()) this.play('ronroneo', { gain: 0.9 + i * 0.2, rate: r, delay: 0.7 + i * 1.7 });
          break;
        }
        this.play('burst', { rate: 0.5, gain: 1.2 });
        this.play('collapse', { delay: 1.4, rate: 0.8 });
        break;
      case 'endlessWave':
        this.play(e.boss ? 'bigToll' : 'toll', { rate: e.boss ? 0.8 : 0.7, gain: 0.8 });
        if (e.boss) this.play('horn', { rate: 0.6, delay: 0.25 });
        break;
      case 'endlessClear':
        this.play('toll', { rate: 0.6, gain: 0.9 });
        if (e.clean) this.play('perfect', { gain: 0.5, rate: 0.75, delay: 0.15 });
        break;
      case 'boon':
        this.play('toll', { rate: 1.7, gain: 0.45 });
        this.play('hookBite', { gain: 0.5 });
        break;
      case 'shield':
        this.play('clang', { at: e.pos, rate: 0.7 });
        this.play('shatter', { at: e.pos, gain: 0.7 });
        break;
      case 'revive':
        this.play('bigToll', { rate: 1.2 });
        break;
      case 'hour':
        this.play('bigToll', { rate: 1, gain: 0.8 });
        break;
      case 'regionDone':
        this.play('bigToll', { rate: 1 });
        break;
    }
  }
}
