import type { WeaponId } from '../sim/combat/types';
import type { SimEvent } from '../sim/events';
import { Music } from './music';
import { SOUNDS, render, type SoundName } from './synth';

/** Motor de sonido: capas pregeneradas, reverberación de nave de piedra y compresor final. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private fxBus!: GainNode;
  private musicBus!: GainNode;
  private wet!: GainNode;
  private readonly bank = new Map<SoundName, AudioBuffer>();
  private readonly last = new Map<SoundName, number>();
  private listener = { x: 0, z: 0, yaw: 0 };
  private volumes = { fx: 0.8, music: 0.6 };
  private slow = false;
  private filter!: BiquadFilterNode;
  private music: Music | null = null;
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
    this.musicBus.connect(this.filter);
    this.filter.connect(this.master).connect(comp).connect(ctx.destination);
    this.setVolume(this.volumes.fx, this.volumes.music);
    (Object.keys(SOUNDS) as SoundName[]).forEach((name, i) => {
      const data = render(SOUNDS[name], ctx.sampleRate, i + 1);
      const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
      buf.copyToChannel(data, 0);
      this.bank.set(name, buf);
    });
    this.drone(ctx);
    this.music = new Music(ctx, this.musicBus, this.bank);
    this.setCombat(this.state.rank, this.state.fighting, this.state.repique);
  }

  /** Qué capas de música tocan ahora. */
  setCombat(rank: number, fighting: boolean, repique: boolean): void {
    this.state = { rank, fighting, repique };
    this.music?.set(rank, fighting, repique);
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
      src.connect(s).connect(this.wet);
    }
    src.start(ctx.currentTime + delay);
  }

  play(name: SoundName, opts: { at?: { x: number; z: number }; gain?: number; rate?: number; delay?: number } = {}): void {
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
    this.playRaw(name, d.gain * (opts.gain ?? 1) * near, rate, pan, this.fxBus, opts.delay);
  }

  private weapon: WeaponId = 'badajo';
  /** Arma cuyo timbre llevan los próximos impactos. */
  setWeapon(w: WeaponId): void {
    this.weapon = w;
  }

  onEvent(e: SimEvent): void {
    switch (e.type) {
      case 'swap':
        this.play(e.weapon === 'badajo' ? 'drawHammer' : 'drawWhip', { gain: e.combo ? 1.3 : 1 });
        break;
      case 'hookCast':
        this.play('whip', { rate: 1.3 });
        break;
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
        if (e.weapon === 'cuerdas') this.play('whip', { gain: e.power === 'ligero' ? 0.85 : 1.2, rate: e.power === 'ligero' ? 1.1 : 0.8 });
        else this.play(e.power === 'ligero' ? 'whooshL' : 'whooshH');
        break;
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
        if (this.weapon === 'cuerdas') {
          this.play('snap', { at, gain: e.power === 'ligero' ? 0.8 : 1.2, rate: e.power === 'ligero' ? 1.1 : 0.85 });
          this.play('thump', { at, gain: e.power === 'ligero' ? 0.4 : 0.8, rate: 1.3 });
          if (e.power === 'ligero') break;
          this.play('boom', { at, gain: 0.4, rate: 1.3 });
          if (e.power === 'devastador') this.play('bigToll', { at, rate: 1.7 });
          break;
        }
        this.play('thump', { at, gain: e.power === 'ligero' ? 0.75 : 1 });
        this.play('crack', { at, gain: e.power === 'ligero' ? 0.8 : 1.1 });
        if (e.power !== 'ligero') {
          this.play('boom', { at, gain: 0.75 });
          this.play('crush', { at });
          this.play('clang', { at });
        }
        if (e.power === 'devastador') this.play('bigToll', { at, rate: 1.5 });
        break;
      }
      case 'shock':
        this.play('boom', { at: e.pos, gain: 0.9, rate: 1.25 - e.radius * 0.07 });
        this.play('clang', { at: e.pos, gain: 0.7, rate: 0.55 });
        break;
      case 'charge':
        this.play(e.full ? 'charged' : 'charge');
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
        this.play('land', { gain: Math.min(1.4, 0.4 + e.speed * 0.04) });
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
    }
  }
}
