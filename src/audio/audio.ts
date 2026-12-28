import { attackById } from '../sim/combat/arsenal';
import type { WeaponId } from '../sim/combat/types';
import type { SimEvent } from '../sim/events';
import { Music } from './music';
import { COMBAT, LAYERS, REGION_SCORES, mix } from './score';
import { type Note, CHORD_OF_SEALS, GREETING_LINE, GREETING_SECONDS, degree, longNote, phraseOf, ringingPhrase } from './phrases';
import { Sax } from './sax';
import { SOUNDS, render, type SoundName } from './synth';
import { VOICES, contactOf, type PlayOptions } from './voices';

/** Dónde estamos: en la sala de pruebas nada suena al pasear; en la región, sí. */
export type Scene = 'sala' | 'paseo' | 'jefe';
const SILENT = new Array<number>(LAYERS).fill(0);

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
  private wet!: GainNode;
  private readonly bank = new Map<SoundName, AudioBuffer>();
  private readonly last = new Map<SoundName, number>();
  private listener = { x: 0, z: 0, yaw: 0 };
  private volumes = { fx: 0.8, music: 0.6 };
  private slow = false;
  private filter!: BiquadFilterNode;
  private combat: Music | null = null;
  /** Paseo y duelo de cada región. */
  private readonly places = new Map<string, { walk: Music; duel: Music }>();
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
    this.master.gain.value = 0.9;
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
    this.lane = this.newLane(ctx);
    this.musicBus.connect(this.filter);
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
    this.setVolume(this.volumes.fx, this.volumes.music);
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
  }

  /** Qué capas de música tocan ahora. */
  setCombat(rank: number, fighting: boolean, repique: boolean): void {
    this.state = { rank, fighting, repique };
    const levels = mix(rank, fighting, repique);
    const boss = this.scene === 'jefe';
    this.combat?.set(boss ? SILENT : levels);
    // En el duelo, pulso, bajo y parche suenan siempre: el estilo suma encima.
    for (const [id, { walk, duel }] of this.places) {
      const here = id === this.place;
      duel.set(here && boss ? levels.map((v, i) => (i < 3 ? 1 : v)) : SILENT);
      walk.set(SILENT.map((_, i) => (here && i === 0 && this.scene === 'paseo' && !levels[0] ? 1 : 0)));
    }
  }
  /** Qué partitura manda, y de qué región. */
  setScene(scene: Scene, place = ''): void {
    this.scene = scene;
    this.place = place;
  }
  /** La que está sonando: afina los golpes y da el acorde al saxofón. */
  private get music(): Music | null {
    return (this.scene === 'jefe' && this.places.get(this.place)?.duel) || this.combat;
  }
  get layers(): readonly number[] {
    return this.music?.active ?? [];
  }

  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  setVolume(fx: number, music: number): void {
    this.volumes = { fx, music };
    if (!this.ctx) return;
    this.fxBus.gain.setTargetAtTime(fx, this.ctx.currentTime, 0.03);
    this.musicBus.gain.setTargetAtTime(music, this.ctx.currentTime, 0.1);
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
    lp.connect(out).connect(this.musicBus);
    const far = (): void => {
      if (this.ctx?.state === 'running') this.playRaw('bigToll', 0.1, 0.5 + Math.random() * 0.12, (Math.random() - 0.5) * 1.2, this.musicBus);
      window.setTimeout(far, 11000 + Math.random() * 12000);
    };
    window.setTimeout(far, 4000);
  }

  setListener(x: number, z: number, camYaw: number): void {
    this.listener = { x, z, yaw: camYaw };
  }

  /** Con el tiempo enemigo detenido, el mundo suena bajo el agua. */
  setSlow(on: boolean): void {
    if (on === this.slow || !this.ctx) return;
    this.slow = on;
    this.filter.frequency.setTargetAtTime(on ? 1300 : 20000, this.ctx.currentTime, on ? 0.04 : 0.15);
  }

  private playRaw(name: SoundName, gain: number, rate: number, pan: number, bus: AudioNode, delay = 0): void {
    const ctx = this.ctx;
    const buf = this.bank.get(name);
    if (!ctx || !buf || ctx.state !== 'running') return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    src.connect(g).connect(p).connect(bus);
    const wet = SOUNDS[name].wet;
    if (wet > 0) {
      const s = ctx.createGain();
      s.gain.value = wet * gain;
      src.connect(s).connect(bus === this.lane.dry ? this.lane.wet : this.wet);
    }
    src.start(ctx.currentTime + delay);
  }
  private newLane(ctx: AudioContext): { dry: GainNode; wet: GainNode } {
    const lane = { dry: ctx.createGain(), wet: ctx.createGain() };
    lane.dry.connect(this.fxBus);
    lane.wet.connect(this.wet);
    return lane;
  }
  /** Calla en el acto lo que suene o esté por sonar, menos la música. En el selector, al cambiar de personaje. */
  hush(): void {
    this.hushes++;
    this.hushSax(0.05);
    const { ctx } = this;
    if (!ctx) return;
    const { dry, wet } = this.lane;
    for (const g of [dry, wet]) g.gain.setTargetAtTime(0, ctx.currentTime, 0.018);
    setTimeout(() => (dry.disconnect(), wet.disconnect()), 200);
    this.lane = this.newLane(ctx);
    this.last.clear();
  }

  play(name: SoundName, opts: PlayOptions = {}): void {
    const ctx = this.ctx;
    if (!ctx) return;
    // Varios impactos del mismo tipo en el mismo instante: uno basta y no satura.
    const now = ctx.currentTime + (opts.delay ?? 0);
    if (now - (this.last.get(name) ?? -1) < 0.028) return;
    this.last.set(name, now);
    const d = SOUNDS[name];
    let pan = 0;
    let near = 1;
    if (opts.at) {
      const dx = opts.at.x - this.listener.x;
      const dz = opts.at.z - this.listener.z;
      const dist = Math.hypot(dx, dz);
      const right = -dx * Math.cos(this.listener.yaw) + dz * Math.sin(this.listener.yaw);
      pan = dist > 0.5 ? (right / dist) * Math.min(1, dist / 6) * 0.7 : 0;
      near = 1 / (1 + Math.max(0, dist - 5) * 0.09);
    }
    const rate = (opts.rate ?? 1) * (1 + (Math.random() - 0.5) * 2 * d.vary);
    this.playRaw(name, d.gain * (opts.gain ?? 1) * near, rate, pan, this.lane.dry, opts.delay);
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

  private readonly say = (name: SoundName, o?: PlayOptions): void => this.play(name, o);
  private weapon: WeaponId = 'badajo';
  /** Cuándo maulló el último. */
  private mewed = 0;
  private bubbled = 0;
  /** Arma cuyo timbre llevan los próximos impactos. */
  setWeapon(w: WeaponId): void {
    this.weapon = w;
  }

  /** Una pisada. Con carga suena más grave y más llena. */
  step(sprint: boolean, load = 0, gain = 1): void {
    this.play('step', { gain: (sprint ? 1.4 : 1) * gain * (1 + load * 0.5), rate: 1 - load * 0.22 });
    if (load > 0) this.play('land', { gain: 0.28 * load * gain, rate: 0.7 });
  }

  /** Sonidos que nacen del dibujo: algo vuelve a su funda, el aire de un tajo, la punta contra el suelo. */
  cue(name: string, gain = 1): void {
    if (name === 'recoger') this.play('whip', { gain: 0.4 * gain, rate: 1.5 });
    else if (name === 'tajo' || name === 'tajo pesado') VOICES.meridiana.cut!((n, o) => this.play(n, { ...o, gain: (o?.gain ?? 1) * gain }), name === 'tajo pesado');
    else if (name === 'roce') this.play('scrape', { gain });
    else if (name.startsWith('eructo')) this.play(name as SoundName, { gain });
  }

  onEvent(e: SimEvent): void {
    switch (e.type) {
      case 'swap':
        this.weapon = e.weapon;
        if (!VOICES[e.weapon].plays) this.horn?.cut('solo', 0.07);
        this.play(VOICES[e.weapon].draw, { gain: e.combo ? 1.3 : 1 });
        break;
      case 'hookCast': {
        const { cast } = VOICES[this.weapon];
        if (cast) this.play(cast.name, cast);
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
        if (e.on) this.play('burst');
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
        this.play('eructazo');
        break;
      case 'bearStart':
        this.play('inhala', { gain: 0.8, rate: 1.4 });
        this.play('rugido', { delay: 0.26 });
        break;
      case 'bear':
        if (e.on) this.play('quake', { gain: 0.9 });
        else this.play('toll', { rate: 0.8, gain: 0.5 });
        break;
      case 'oniStart':
        this.play('inhala', { gain: 0.7, rate: 0.8 });
        this.play('oni', { delay: 0.12 });
        break;
      case 'oni':
        if (e.on) this.play('bigToll', { gain: 0.7, rate: 0.7 });
        else this.play('toll', { rate: 0.7, gain: 0.4 });
        break;
      case 'oniCut':
        this.play('filo', { at: e.pos, gain: 0.75, rate: 0.62 });
        break;
      case 'oniShot':
        this.play('disparo', { at: e.pos, gain: 0.42, rate: 0.68 });
        break;
      case 'oniFinale':
        this.play('filo', { gain: 1, rate: 0.8 });
        this.play('inhala', { gain: 0.6, rate: 1.5, delay: 0.1 });
        break;
      case 'oniStrike':
        this.play('disparo', { gain: 1, rate: 0.55 });
        for (let i = 0; i < 4; i++) this.play('filo', { gain: 1.1, rate: 0.55 + i * 0.12, delay: i * 0.03 });
        this.play('quake', { gain: 0.8 });
        break;
      case 'buried':
        this.play('dig', { at: e.pos, gain: e.on ? 1.1 : 0.7, rate: e.on ? 0.85 : 1.15 });
        break;
      case 'grab':
        this.play('thump', { at: e.pos, gain: 0.9, rate: 0.8 });
        if (e.dug) this.play('stones', { at: e.pos, gain: 1.1 });
        break;
      case 'waveEnd':
        if (!e.rock) break;
        this.play('crush', { at: e.pos, gain: 0.8, rate: 0.85 });
        this.play('stones', { at: e.pos, gain: 1.1 });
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
      case 'swing':
        this.weapon = e.weapon;
        VOICES[e.weapon].swing(this.say, e);
        if (VOICES[e.weapon].plays) this.perform(e.attack);
        break;
      case 'gunshot':
        this.play('disparo', { gain: e.last ? 1.25 : 0.85, rate: e.last ? 0.74 : 1 });
        if (e.last) this.play('toll', { gain: 0.4, rate: 1.9 });
        this.play('casquillo', { gain: 0.7, delay: 0.24 + Math.random() * 0.08 });
        break;
      case 'reload':
        if (!e.on) this.play('tambor', { gain: 0.9 });
        break;
      case 'sheathe':
        this.play('vaina', { gain: e.echoes > 0 ? 1.2 : 0.8, rate: e.echoes > 0 ? 0.92 : 1 });
        break;
      case 'echoBurst':
        this.play('filo', { at: e.pos, gain: 1.1, rate: 0.95 });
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
        if (e.reaction === 'guardia') {
          this.play('guard', { at });
          this.play('thump', { at, gain: 0.5 });
          break;
        }
        // Con Resonancia, los golpes entran en la armonía: la racha toca.
        const semi = this.state.rank > 0 ? (this.music?.tune() ?? null) : null;
        if (semi !== null) this.play('tone', { at, gain: 0.5 + this.state.rank * 0.12, rate: 2 ** (semi / 12) });
        VOICES[e.attack ? attackById(e.attack).weapon : this.weapon].hit(this.say, e);
        break;
      }
      case 'shock': {
        const { shock } = VOICES[this.weapon];
        if (shock) {
          shock(this.say, e.pos, e.radius);
          break;
        }
        this.play('boom', { at: e.pos, gain: 0.9, rate: 1.25 - e.radius * 0.07 });
        this.play('clang', { at: e.pos, gain: 0.7, rate: 0.55 });
        break;
      }
      case 'charge':
        if (e.level) this.play('tick', { rate: 2 ** ([0, 4, 7][e.level - 1]! / 12), gain: 0.8 + e.level * 0.2 });
        if (!e.level || e.full) this.play(e.full ? 'charged' : 'charge');
        break;
      case 'dodge':
        this.play('dodge');
        break;
      case 'perfect':
        this.play('perfect');
        break;
      case 'parryStart':
        this.play('parryUp');
        break;
      case 'parry':
        this.play('parry');
        break;
      case 'playerHit':
        this.play('hurt');
        break;
      case 'playerDeath':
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
        this.play('telegraph', { at: e.pos });
        break;
      case 'glint':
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
        this.play('enemyDeath', { at: e.pos });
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
        if (e.look === 'puerta') this.play(e.end ? 'boom' : 'grind', { at: e.pos, gain: e.end ? 0.5 : 1 });
        else {
          this.play(e.end ? 'boom' : 'stones', { at: e.pos, gain: 0.9 });
          if (e.end) this.play('stones', { at: e.pos });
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
        this.play('bigToll', { rate: 0.8 });
        this.play('horn', { rate: 0.6, delay: 0.25 });
        break;
      case 'bossPhase':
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
        this.play('burst', { rate: 0.5, gain: 1.2 });
        this.play('collapse', { delay: 1.4, rate: 0.8 });
        break;
      case 'regionDone':
        this.play('bigToll', { rate: 1 });
        break;
    }
  }
}
