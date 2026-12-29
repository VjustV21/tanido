import type { Note } from './phrases';

const FILES = import.meta.glob<string>('./sax/*.mp3', { eager: true, query: '?url', import: 'default' });

interface Take {
  midi: number;
  buffer: AudioBuffer;
  /** Donde empieza la nota: el MP3 añade silencio delante. */
  start: number;
}
interface Sounding {
  src: AudioBufferSourceNode;
  /** La octava de abajo del solista: casi no se oye, pero se nota si falta. */
  under: OscillatorNode | null;
  env: GainNode;
  end: number;
}
/** El solista solo puede dar una nota a la vez, como un saxofón. El coro acompaña a las detonaciones. */
export type Part = 'solo' | 'melodía' | 'coro';
const LEVEL: Record<Part, number> = { solo: 0.48, melodía: 0.4, coro: 0.34 };

async function bytes(url: string): Promise<ArrayBuffer> {
  if (!url.startsWith('data:')) return (await fetch(url)).arrayBuffer();
  // En la versión de un solo archivo las muestras van dentro, y ahí `fetch` puede estar vedado.
  const raw = atob(url.slice(url.indexOf(',') + 1));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out.buffer;
}

/** Saxofón tenor hecho con ocho notas grabadas. Las voces están contadas: por mucho que se toque, no satura. */
export class Sax {
  private takes: Take[] = [];
  private readonly parts = {} as Record<Part, { bus: GainNode; now: Sounding[] }>;
  private readonly vibrato: GainNode;
  readonly ready: Promise<void>;

  constructor(private readonly ctx: AudioContext, out: AudioNode, wet: AudioNode) {
    for (const part of ['solo', 'melodía', 'coro'] as const) {
      const bus = ctx.createGain();
      bus.gain.value = LEVEL[part];
      const send = ctx.createGain();
      send.gain.value = 0.34;
      // Cuerpo: la caja del tenor, por debajo de 300 Hz, que las muestras traen flaca.
      const chest = ctx.createBiquadFilter();
      chest.type = 'lowshelf';
      chest.frequency.value = 290;
      chest.gain.value = part === 'solo' ? 3 : 2;
      bus.connect(chest);
      chest.connect(out);
      chest.connect(send).connect(wet);
      this.parts[part] = { bus, now: [] };
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.2;
    this.vibrato = ctx.createGain();
    this.vibrato.gain.value = 13;
    lfo.connect(this.vibrato);
    lfo.start();
    this.ready = this.load();
  }

  private async load(): Promise<void> {
    const takes = await Promise.all(Object.entries(FILES).map(async ([path, url]): Promise<Take | null> => {
      try {
        const buffer = await this.ctx.decodeAudioData(await bytes(url));
        const d = buffer.getChannelData(0);
        let i = 0;
        while (i < d.length && Math.abs(d[i]!) < 0.03) i++;
        return { midi: Number(/(\d+)\.mp3/.exec(path)![1]), buffer, start: Math.max(0, i / buffer.sampleRate - 0.004) };
      } catch {
        return null; // Una nota que falte la cubren las vecinas.
      }
    }));
    this.takes = takes.filter((t) => t !== null).sort((a, b) => a.midi - b.midi);
  }

  /** Voces abiertas ahora mismo, para las pruebas. */
  get voices(): number {
    const t = this.ctx.currentTime;
    return Object.values(this.parts).reduce((n, p) => n + p.now.filter((v) => v.end > t).length, 0);
  }

  /** Toca una frase. Corta la anterior de su parte sin chasquido. */
  play(notes: readonly Note[], delay = 0, part: Part = 'solo'): void {
    if (!this.takes.length || this.ctx.state !== 'running') return;
    if (part !== 'melodía') this.cut(part, 0.03, delay + Math.min(0, notes[0]?.at ?? 0));
    if (part === 'solo') this.duck(notes);
    const p = this.parts[part];
    p.now = p.now.filter((v) => v.end > this.ctx.currentTime);
    for (const n of notes) p.now.push(this.note(n, this.ctx.currentTime + Math.max(0, delay + n.at), p.bus, part === 'solo'));
  }

  /** La melodía del Repique se aparta mientras el solista toca. */
  private duck(notes: readonly Note[]): void {
    const last = notes[notes.length - 1];
    if (!last) return;
    const g = this.parts['melodía'].bus.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(LEVEL['melodía'] * 0.4, t, 0.03);
    g.setTargetAtTime(LEVEL['melodía'], t + last.at + last.len + 0.2, 0.15);
  }

  private note(n: Note, t: number, out: AudioNode, full: boolean): Sounding {
    const { ctx } = this;
    const take = this.takes.reduce((a, b) => (Math.abs(b.midi - n.midi) < Math.abs(a.midi - n.midi) ? b : a));
    const src = ctx.createBufferSource();
    src.buffer = take.buffer;
    src.playbackRate.value = 2 ** ((n.midi - take.midi) / 12);
    const { detune } = src;
    const off = (Math.random() - 0.5) * 14;
    detune.setValueAtTime(off + (n.from ?? 0) * 100, t);
    if (n.from) detune.setTargetAtTime(off, t, 0.022);
    if (n.fall) detune.linearRampToValueAtTime(off, t + n.len * 0.7).linearRampToValueAtTime(off + n.fall * 100, t + n.len + 0.06);
    if (n.len > 0.32) {
      // El vibrato entra tarde, cuando la nota ya está puesta.
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(1, t + 0.5);
      this.vibrato.connect(depth).connect(detune);
      src.addEventListener('ended', () => this.vibrato.disconnect(depth));
    }
    // Fuerte suena más abierto que flojo.
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.Q.value = 0.4;
    tone.frequency.setValueAtTime(1500 + n.gain * 2600, t);
    tone.frequency.setTargetAtTime(1300 + n.gain * 4200, t + 0.01, 0.05);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(n.gain, t + 0.008);
    env.gain.setValueAtTime(n.gain, t + Math.max(0.01, n.len - 0.03));
    env.gain.setTargetAtTime(0, t + Math.max(0.01, n.len - 0.03), n.len > 0.25 ? 0.05 : 0.022);
    src.connect(tone).connect(env).connect(out);
    let under: OscillatorNode | null = null;
    if (full) {
      under = ctx.createOscillator();
      under.type = 'triangle';
      under.frequency.value = 440 * 2 ** ((n.midi - 81) / 12);
      under.detune.setValueAtTime(off + (n.from ?? 0) * 100, t);
      if (n.from) under.detune.setTargetAtTime(off, t, 0.022);
      const level = ctx.createGain();
      level.gain.value = 0.1;
      under.connect(level).connect(env);
      under.start(t);
    }
    src.start(t, take.start);
    const end = t + n.len + (n.len > 0.25 ? 0.3 : 0.15);
    src.stop(end);
    under?.stop(end);
    src.addEventListener('ended', () => env.disconnect());
    return { src, under, env, end };
  }

  /** Se corta como al dejar de soplar: baja en `fade` segundos y cae un poco de tono. */
  cut(part: Part = 'solo', fade = 0.05, delay = 0): void {
    const now = this.ctx.currentTime;
    const t = now + Math.max(0, delay);
    const p = this.parts[part];
    for (const v of p.now) {
      if (v.end <= now) continue;
      v.env.gain.cancelAndHoldAtTime?.(t);
      if (!v.env.gain.cancelAndHoldAtTime) v.env.gain.cancelScheduledValues(t);
      v.env.gain.setTargetAtTime(0, t, fade / 3);
      if (fade > 0.04) v.src.detune.setTargetAtTime(-90, t, fade);
      v.end = Math.min(v.end, t + fade * 2.5);
      v.src.stop(v.end);
      if (fade > 0.04) v.under?.detune.setTargetAtTime(-90, t, fade);
      v.under?.stop(v.end);
    }
  }
}
