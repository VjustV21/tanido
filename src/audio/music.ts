import { LAYERS, type Score, type Voice } from './score';
import type { SoundName } from './synth';

const VOICES: Record<Voice, { sound: SoundName; gain: number }> = {
  bombo: { sound: 'mBombo', gain: 0.75 },
  parche: { sound: 'mParche', gain: 0.4 },
  bajo: { sound: 'mBajo', gain: 0.5 },
  chapa: { sound: 'mChapa', gain: 0.13 },
  cuerda: { sound: 'mCuerda', gain: 0.34 },
  coro: { sound: 'mCoro', gain: 0.12 },
  campana: { sound: 'mCampana', gain: 0.36 },
  toque: { sound: 'mToque', gain: 0.5 },
  // De los capítulos de personaje.
  pizz: { sound: 'mPizz', gain: 0.42 },
  fuelle: { sound: 'mFuelle', gain: 0.26 },
  silbo: { sound: 'mSilbo', gain: 0.2 },
  palma: { sound: 'mPalma', gain: 0.3 },
  pico: { sound: 'mPico', gain: 0.26 },
  tarareo: { sound: 'mTarareo', gain: 0.3 },
  piano: { sound: 'mPiano', gain: 0.42 },
  arco: { sound: 'mArco', gain: 0.2 },
  shami: { sound: 'mShami', gain: 0.4 },
  clave: { sound: 'mClave', gain: 0.26 },
  metal: { sound: 'mMetal', gain: 0.24 },
  timbal: { sound: 'mTimbal', gain: 0.6 },
};
/** Se programa con esta antelación: el reloj del audio no depende de los cuadros. */
const AHEAD = 0.14;

/** Toca una partitura. Las siete capas corren siempre a la vez; el juego solo sube y baja faders. */
export class Music {
  private readonly faders: GainNode[];
  private step = 0;
  private next = 0;
  private levels = new Array<number>(LAYERS).fill(0);
  private streak = 0;
  private lastHit = 0;

  constructor(
    private readonly ctx: AudioContext,
    out: AudioNode,
    private readonly bank: ReadonlyMap<SoundName, AudioBuffer>,
    private readonly score: Score,
  ) {
    this.faders = Array.from({ length: LAYERS }, () => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(out);
      return g;
    });
    window.setInterval(() => this.pump(), 30);
  }

  /** Capas que suenan ahora mismo, para depurar. */
  get active(): readonly number[] {
    return this.levels;
  }

  /** Volumen de cada capa. */
  set(levels: readonly number[]): void {
    levels.forEach((v, i) => {
      if (v === this.levels[i]) return;
      this.levels[i] = v;
      // Entra rápido, para que se note el mérito; se va despacio, sin castigo brusco.
      this.faders[i]!.gain.setTargetAtTime(v, this.ctx.currentTime, v ? 0.09 : 0.7);
    });
  }

  /** Semitono con el que afinar un golpe: la racha sube por el acorde. `null` = ya ha sonado este mismo golpe. */
  tune(): number | null {
    const now = this.ctx.currentTime;
    if (now - this.lastHit < 0.03) return null;
    this.streak = now - this.lastHit < 1.2 ? this.streak + 1 : 0;
    this.lastHit = now;
    return this.score.hitNote(this.step, this.streak);
  }

  /** Acorde que sonará dentro de `ahead` segundos: lo programado va siempre un poco por delante. */
  chord(ahead = 0): readonly number[] {
    return this.score.chordAt(this.step - Math.ceil((this.next - this.ctx.currentTime - ahead) / this.score.stepSeconds));
  }
  /** Segundos hasta el próximo tiempo fuerte. */
  get beat(): number {
    const left = (4 - (this.step % 4)) % 4;
    return Math.max(0, this.next - this.ctx.currentTime + left * this.score.stepSeconds);
  }

  private pump(): void {
    const { ctx } = this;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    // Tras una pestaña dormida, no recupera lo perdido de golpe.
    if (this.next < now - 0.05) this.next = now + 0.03;
    while (this.next < now + AHEAD) {
      for (const n of this.score.notesAt(this.step)) {
        if (this.faders[n.layer]!.gain.value < 0.01 && !this.levels[n.layer]) continue;
        const v = VOICES[n.voice];
        const buffer = this.bank.get(v.sound);
        if (!buffer) continue;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.playbackRate.value = 2 ** (n.semi / 12);
        const g = ctx.createGain();
        g.gain.value = v.gain * n.gain;
        src.connect(g).connect(this.faders[n.layer]!);
        src.start(this.next);
      }
      this.step++;
      this.next += this.score.stepSeconds;
    }
  }
}
