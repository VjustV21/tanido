/** Síntesis pura: cada sonido es una función que rellena muestras. Sin archivos externos. */
export type Voice = (t: number, noise: () => number) => number;

export const TAU = Math.PI * 2;
export const env = (t: number, attack: number, decay: number): number => (t < attack ? t / attack : Math.exp(-(t - attack) / decay));
export const sweep = (t: number, f0: number, f1: number, k: number): number => Math.sin(TAU * (f1 * t + ((f0 - f1) * (1 - Math.exp(-k * t))) / k));

/** Ruido filtrado paso bajo de un polo con corte variable. */
function lowNoise(): (cut: number, n: number) => number {
  let y = 0;
  return (cut, n) => (y += (n - y) * cut);
}

/** Parciales inarmónicos de una campana de bronce, con la tercera menor característica. */
const BELL: readonly [number, number, number][] = [
  [0.5, 0.5, 1.6], [1, 1, 1], [1.19, 0.7, 0.85], [1.5, 0.45, 0.6], [2, 0.6, 0.5], [2.66, 0.35, 0.32], [3.01, 0.3, 0.24], [4.1, 0.2, 0.15],
];
export const bell = (f: number, len: number) => (t: number): number => {
  let s = 0;
  for (const [r, a, d] of BELL) s += Math.sin(TAU * f * r * t + r) * a * Math.exp(-t / (len * d));
  return s * 0.3 * Math.min(1, t * 900);
};

/** Eructo: pulsos graves e irregulares que pasan por una boca que se abre. `gap`: un corte a mitad. */
const belch = (len: number, pitch: readonly [number, number, number], mouth: readonly [number, number, number], flap: number, gap = 0) => (): Voice => {
  let phase = 0;
  let last = 0;
  let wobble = 0;
  const [slow, air] = [lowNoise(), lowNoise()];
  const at = (v: readonly [number, number, number], k: number): number => (k < 0.4 ? v[0] + (v[1] - v[0]) * (k / 0.4) : v[1] + (v[2] - v[1]) * ((k - 0.4) / 0.6));
  return (t, n) => {
    const k = Math.min(1, t / len);
    const x = n();
    wobble = slow(0.004, x) * 5;
    phase += at(pitch, k) * (1 + wobble) * (t - last);
    last = t;
    const f1 = at(mouth, k);
    let s = 0;
    for (let h = 1; h <= 18; h++) {
      const f = at(pitch, k) * h;
      s += Math.sin(TAU * phase * h) * (Math.exp(-(((f - f1) / 170) ** 2)) + 0.4 * Math.exp(-(((f - f1 * 2.3) / 260) ** 2)) + 0.35 / h);
    }
    // El gorgoteo: la garganta se abre y se cierra a trompicones.
    const gurgle = 0.55 + 0.45 * Math.max(-1, Math.min(1, Math.sin(TAU * flap * t + wobble * 6) * 1.8));
    const cut = gap && Math.abs(t - gap) < 0.07 ? 0.12 : 1;
    return (s * gurgle + air(0.25, x) * 0.7 * gurgle) * cut * Math.min(1, t * 45) * Math.min(1, Math.max(0, (len - t) * 7));
  };
};

/**
 * Maullido: una voz de garganta corta que abre la boca y la cierra, «mi-a-u». Los formantes se deslizan
 * por `mouth`, y `pitch` es la curva del tono: con eso basta para que cada gato tenga la suya.
 */
export const meow = (len: number, pitch: readonly [number, number, number], mouth: readonly [number, number], rasp: number) => (): Voice => {
  let phase = 0;
  let last = 0;
  const lp = lowNoise();
  return (t, n) => {
    const k = Math.min(1, t / len);
    const bump = Math.sin(Math.min(1, k * 1.5) * Math.PI * 0.5);
    const f0 = (k < 0.35 ? pitch[0] + (pitch[1] - pitch[0]) * (k / 0.35) : pitch[1] + (pitch[2] - pitch[1]) * ((k - 0.35) / 0.65)) * (1 + 0.012 * Math.sin(TAU * 27 * t));
    phase += f0 * (t - last);
    last = t;
    const open = Math.sin(Math.min(1, Math.max(0, (k - 0.08) / 0.86)) * Math.PI) ** 0.7;
    const f1 = 340 + (mouth[0] - 340) * open;
    const f2 = 2300 + (mouth[1] - 2300) * bump;
    let s = 0;
    for (let h = 1; h <= 11; h++) {
      const f = f0 * h;
      s += Math.sin(TAU * phase * h) * (Math.exp(-(((f - f1) / 260) ** 2)) + 0.62 * Math.exp(-(((f - f2) / 420) ** 2)) + 0.05 / h);
    }
    const air = lp(0.4, n()) * rasp;
    return (s + air * (0.4 + open)) * Math.min(1, t * 34) * Math.min(1, (len - t) * 9 > 0 ? (len - t) * 9 : 0);
  };
};

export interface SoundDef {
  length: number;
  gain: number;
  /** Variación aleatoria de tono al reproducir. */
  vary: number;
  /** Envío a la reverberación. */
  wet: number;
  make: () => Voice;
}

const def = (length: number, gain: number, vary: number, wet: number, make: () => Voice): SoundDef => ({ length, gain, vary, wet, make });

export const SOUNDS = {
  // Capas de impacto: cuerpo, crujido y metal. Se combinan según la potencia del golpe.
  thump: def(0.28, 0.9, 0.12, 0.05, () => (t) => sweep(t, 190, 48, 28) * env(t, 0.001, 0.075)),
  boom: def(0.8, 1, 0.08, 0.3, () => {
    const lp = lowNoise();
    return (t, n) => sweep(t, 130, 30, 12) * env(t, 0.002, 0.2) * 1.1 + lp(0.06, n()) * env(t, 0.002, 0.16) * 2.4;
  }),
  crack: def(0.16, 0.5, 0.18, 0.12, () => {
    let last = 0;
    return (t, n) => {
      const x = n();
      const hp = x - last;
      last = x;
      return hp * env(t, 0.0005, 0.022) + x * env(t, 0.001, 0.035) * 0.35;
    };
  }),
  crush: def(0.34, 0.6, 0.14, 0.15, () => {
    const lp = lowNoise();
    return (t, n) => lp(0.3, n()) * env(t, 0.001, 0.07) * (0.7 + 0.6 * Math.sin(TAU * 57 * t));
  }),
  clang: def(0.7, 0.34, 0.09, 0.35, () => bell(410, 0.16)),
  toll: def(2.6, 0.5, 0.03, 0.6, () => bell(174, 0.75)),
  bigToll: def(5, 0.75, 0.01, 0.8, () => bell(82, 1.6)),
  guard: def(0.4, 0.55, 0.08, 0.2, () => {
    const b = bell(720, 0.07);
    return (t, n) => b(t) + n() * env(t, 0.001, 0.012) * 0.5;
  }),
  shatter: def(1, 0.75, 0.05, 0.45, () => {
    const a = bell(530, 0.22);
    const b = bell(797, 0.16);
    return (t, n) => a(t) + b(t) * 0.8 + n() * env(t, 0.001, 0.08) * 0.5;
  }),
  whooshL: def(0.24, 0.3, 0.14, 0.03, () => {
    const lp = lowNoise();
    return (t, n) => lp(0.1 + 0.22 * Math.sin(Math.PI * Math.min(1, t / 0.2)), n()) * Math.sin(Math.PI * Math.min(1, t / 0.22)) ** 2 * 1.5;
  }),
  whooshH: def(0.42, 0.46, 0.1, 0.08, () => {
    const lp = lowNoise();
    return (t, n) => {
      const k = Math.min(1, t / 0.38);
      return lp(0.03 + 0.13 * k * k, n()) * Math.sin(Math.PI * k) ** 1.4 * 2.6 + Math.sin(TAU * 62 * t) * Math.sin(Math.PI * k) * 0.14;
    };
  }),
  dodge: def(0.26, 0.32, 0.08, 0.05, () => {
    const lp = lowNoise();
    return (t, n) => lp(0.42 * Math.exp(-t * 9) + 0.02, n()) * env(t, 0.012, 0.07) * 1.6;
  }),
  perfect: def(1.5, 0.5, 0, 0.6, () => {
    const b = bell(622, 0.5);
    return (t) => b(t) * 0.5 + sweep(t, 900, 160, 3) * env(t, 0.01, 0.35) * 0.35;
  }),
  parryUp: def(0.14, 0.2, 0.06, 0.05, () => (t, n) => Math.sin(TAU * 1250 * t) * env(t, 0.002, 0.03) * 0.5 + n() * env(t, 0.001, 0.01) * 0.3),
  parry: def(2.2, 0.8, 0.02, 0.6, () => {
    const a = bell(523, 0.6);
    const b = bell(1046, 0.35);
    return (t, n) => a(t) + b(t) * 0.7 + n() * env(t, 0.0005, 0.014) + sweep(t, 220, 55, 20) * env(t, 0.001, 0.12) * 0.7;
  }),
  // Aviso: dos notas ascendentes. El destello: un tintineo seco y agudo, siempre el mismo.
  telegraph: def(0.4, 0.2, 0.05, 0.15, () => (t) => {
    const f = t < 0.12 ? 330 : 440;
    return (Math.sin(TAU * f * t) + 0.4 * Math.sin(TAU * f * 2.01 * t)) * env(t < 0.12 ? t : t - 0.12, 0.006, 0.08) * 0.7;
  }),
  glint: def(0.35, 0.36, 0, 0.2, () => (t) => (Math.sin(TAU * 1864 * t) + 0.6 * Math.sin(TAU * 2794 * t)) * env(t, 0.001, 0.055) * 0.6),
  enemySwing: def(0.22, 0.26, 0.15, 0.03, () => {
    const lp = lowNoise();
    return (t, n) => lp(0.3, n()) * Math.sin(Math.PI * Math.min(1, t / 0.2)) ** 2;
  }),
  hurt: def(0.4, 0.7, 0.06, 0.1, () => {
    const lp = lowNoise();
    return (t, n) => sweep(t, 150, 52, 16) * env(t, 0.001, 0.11) + lp(0.2, n()) * env(t, 0.001, 0.05) * 0.9;
  }),
  death: def(2.4, 0.7, 0, 0.7, () => {
    const b = bell(98, 0.9);
    return (t) => b(t) + sweep(t, 180, 32, 2.5) * env(t, 0.02, 0.5) * 0.6;
  }),
  enemyDeath: def(0.6, 0.42, 0.14, 0.3, () => {
    const b = bell(300, 0.14);
    const lp = lowNoise();
    return (t, n) => b(t) * 0.6 + lp(0.24, n()) * env(t, 0.004, 0.13) * 1.1;
  }),
  jump: def(0.16, 0.16, 0.08, 0.02, () => {
    const lp = lowNoise();
    return (t, n) => lp(0.16, n()) * env(t, 0.008, 0.045) * 1.6;
  }),
  airJump: def(0.3, 0.2, 0.05, 0.25, () => bell(880, 0.07)),
  land: def(0.2, 0.34, 0.14, 0.04, () => {
    const lp = lowNoise();
    return (t, n) => sweep(t, 110, 45, 26) * env(t, 0.001, 0.045) + lp(0.1, n()) * env(t, 0.001, 0.05);
  }),
  step: def(0.09, 0.11, 0.2, 0.03, () => {
    const lp = lowNoise();
    return (t, n) => lp(0.22, n()) * env(t, 0.001, 0.02) * 1.6;
  }),
  charge: def(0.5, 0.22, 0, 0.2, () => (t) => (Math.sin(TAU * (120 + 240 * t) * t) + Math.sin(TAU * (181 + 360 * t) * t) * 0.5) * Math.min(1, t * 6) * Math.min(1, (0.5 - t) * 14) * 0.5),
  charged: def(0.6, 0.4, 0, 0.35, () => bell(698, 0.18)),
  // Cuerdas: silbido agudo y chasquido seco. Nada que ver con el peso del Badajo.
  whip: def(0.3, 0.32, 0.12, 0.08, () => {
    let y = 0;
    let z = 0;
    return (t, n) => {
      const k = Math.min(1, t / 0.24);
      y += (n() - y) * (0.2 + 0.6 * k);
      z += (y - z) * 0.12;
      return (y - z) * Math.sin(Math.PI * k) ** 2 * 1.6;
    };
  }),
  snap: def(0.24, 0.5, 0.14, 0.25, () => {
    let last = 0;
    return (t, n) => {
      const x = n();
      const hp = x - last;
      last = x;
      return hp * env(t, 0.0003, 0.012) * 1.3 + sweep(t, 2600, 500, 60) * env(t, 0.0003, 0.018) * 0.8 + hp * env(Math.max(0, t - 0.03), 0.001, 0.05) * 0.12;
    };
  }),
  drawHammer: def(0.4, 0.3, 0.04, 0.2, () => {
    const b = bell(233, 0.1);
    return (t, n) => b(t) + n() * env(t, 0.001, 0.02) * 0.4;
  }),
  drawWhip: def(0.3, 0.26, 0.05, 0.15, () => (t, n) => n() * Math.sin(Math.PI * Math.min(1, t / 0.12)) ** 2 * 0.5 + Math.sin(TAU * (700 + 1600 * t) * t) * env(t, 0.004, 0.06) * 0.6),
  // Yugen: aire antes de la nota, cristal que vibra y hoja de metal claro.
  breath: def(0.2, 0.16, 0.12, 0.05, () => {
    const lp = lowNoise();
    return (t, n) => lp(0.22 + t * 0.9, n()) * Math.sin(Math.PI * Math.min(1, t / 0.2)) ** 1.5 * 1.6;
  }),
  puff: def(0.34, 0.42, 0.1, 0.12, () => {
    const lp = lowNoise();
    return (t, n) => lp(0.5 * Math.exp(-t * 9) + 0.06, n()) * env(t, 0.003, 0.08) * 2.2;
  }),
  glass: def(0.7, 0.2, 0.05, 0.4, () => (t) => (Math.sin(TAU * 1760 * t) + 0.55 * Math.sin(TAU * 2797 * t + 1) + 0.35 * Math.sin(TAU * 4310 * t)) * env(t, 0.001, 0.11) * 0.55),
  shards: def(0.8, 0.34, 0.07, 0.4, () => {
    let last = 0;
    return (t, n) => {
      const x = n();
      const hp = x - last;
      last = x;
      let s = hp * env(t, 0.001, 0.05) * 0.5;
      for (let i = 0; i < 6; i++) {
        const u = t - i * 0.021;
        if (u > 0) s += Math.sin(TAU * (1900 + ((i * 733) % 2100)) * u) * Math.exp(-u / 0.06) * 0.22;
      }
      return s;
    };
  }),
  blade: def(0.9, 0.3, 0.07, 0.3, () => {
    const b = bell(294, 0.2);
    let last = 0;
    return (t, n) => {
      const x = n();
      const hp = x - last;
      last = x;
      return b(t) * 0.8 + hp * env(t, 0.001, 0.03) * 0.5;
    };
  }),
  // Peso de Meridiana: aire que desplaza la hoja, metal grave y retumbo que se queda.
  gust: def(0.5, 0.62, 0.07, 0.1, () => {
    const lp = lowNoise();
    let y = 0;
    return (t, n) => {
      const k = Math.min(1, t / 0.44);
      const swell = Math.sin(Math.PI * k ** 0.8) ** 1.6;
      y += (lp(0.02 + 0.16 * swell, n()) - y) * 0.5;
      return y * swell * 3.4 + Math.sin(TAU * (74 - 30 * k) * t) * swell * 0.3;
    };
  }),
  iron: def(1.3, 0.5, 0.05, 0.3, () => {
    const b = bell(98, 0.36);
    const c = bell(147, 0.18);
    let last = 0;
    return (t, n) => {
      const x = n();
      const hp = x - last;
      last = x;
      return b(t) + c(t) * 0.7 + hp * env(t, 0.0005, 0.02) * 0.55;
    };
  }),
  quake: def(1.5, 0.8, 0.05, 0.25, () => {
    const lp = lowNoise();
    return (t, n) => lp(0.022, n()) * env(t, 0.05, 0.42) * (5 + 2 * Math.sin(TAU * 11 * t)) + sweep(t, 62, 27, 5) * env(t, 0.02, 0.38) * 0.9;
  }),
  stones: def(0.9, 0.3, 0.12, 0.2, () => {
    const lp = lowNoise();
    return (t, n) => {
      let s = 0;
      for (let i = 0; i < 7; i++) {
        const u = t - 0.05 - i * 0.085 - (i % 3) * 0.02;
        if (u > 0) s += Math.exp(-u / 0.018) * (1 - i * 0.11);
      }
      return lp(0.42, n()) * s * 1.8;
    };
  }),
  scrape: def(0.3, 0.16, 0.16, 0.15, () => {
    let last = 0;
    return (t, n) => {
      const x = n();
      const hp = x - last;
      last = x;
      return hp * Math.sin(Math.PI * Math.min(1, t / 0.28)) * (0.5 + 0.5 * Math.sin(TAU * 43 * t)) * 0.5 + Math.sin(TAU * 1730 * t) * env(t, 0.01, 0.07) * 0.2;
    };
  }),
  drawBlade: def(0.6, 0.34, 0.04, 0.25, () => {
    let last = 0;
    return (t, n) => {
      const x = n();
      const hp = x - last;
      last = x;
      return hp * Math.sin(Math.PI * Math.min(1, t / 0.2)) ** 2 * 0.4 + Math.sin(TAU * (900 + 700 * t) * t) * env(t, 0.03, 0.14) * 0.3 + Math.sin(TAU * 1391 * t) * env(t, 0.05, 0.16) * 0.3;
    };
  }),
  tick: def(0.3, 0.42, 0.02, 0.25, () => (t, n) => Math.sin(TAU * 2100 * t) * env(t, 0.0005, 0.012) + Math.sin(TAU * 523 * t) * env(t, 0.001, 0.07) * 0.8 + n() * env(t, 0.0005, 0.004)),
  hookBite: def(0.5, 0.5, 0.05, 0.3, () => {
    const b = bell(620, 0.09);
    return (t, n) => b(t) + n() * env(t, 0.0005, 0.014) + sweep(t, 90, 320, 6) * env(t, 0.02, 0.12) * 0.35;
  }),
  rankUp: def(1, 0.3, 0, 0.5, () => {
    const b = bell(440, 0.24);
    return (t) => b(t) + (t > 0.07 ? b((t - 0.07) * 1.5) * 0.8 : 0);
  }),
  rankDown: def(0.5, 0.2, 0, 0.3, () => (t) => sweep(t, 330, 150, 7) * env(t, 0.004, 0.14)),
  burst: def(4, 1, 0, 0.9, () => {
    const a = bell(110, 1.3);
    const b = bell(220, 0.9);
    const c = bell(330, 0.6);
    const lp = lowNoise();
    return (t, n) => a(t) + b(t) * 0.8 + c(t) * 0.5 + sweep(t, 160, 28, 9) * env(t, 0.001, 0.4) + lp(0.2, n()) * env(t, 0.001, 0.2) * 1.4;
  }),
  echo: def(0.5, 0.26, 0, 0.4, () => bell(880, 0.12)),
  shot: def(0.4, 0.4, 0.08, 0.2, () => {
    const lp = lowNoise();
    return (t, n) => sweep(t, 420, 110, 9) * env(t, 0.004, 0.09) * 0.7 + lp(0.3, n()) * env(t, 0.004, 0.08) * 1.4;
  }),
  splash: def(0.4, 0.4, 0.1, 0.2, () => {
    const lp = lowNoise();
    return (t, n) => lp(0.4 * Math.exp(-t * 9) + 0.03, n()) * env(t, 0.001, 0.09) * 1.8;
  }),
  horn: def(2.2, 0.55, 0, 0.6, () => (t) => {
    let s = 0;
    for (let k = 1; k <= 7; k++) s += (Math.sin(TAU * 110 * k * t + k) + Math.sin(TAU * 164.8 * k * t) * 0.6) / k ** (1.9 - Math.min(0.7, t));
    return s * Math.min(1, t * 9) * Math.min(1, (2.2 - t) * 1.2);
  }),
  /** Golpe afinado: La, para poder transportarlo a la armonía. */
  tone: def(0.7, 0.2, 0, 0.35, () => bell(440, 0.17)),
  // --- Instrumentos de la música, todos en La.
  mBombo: def(0.5, 1, 0, 0, () => {
    const lp = lowNoise();
    return (t, n) => sweep(t, 140, 44, 30) * env(t, 0.001, 0.16) + lp(0.12, n()) * env(t, 0.001, 0.03);
  }),
  mParche: def(0.3, 1, 0, 0, () => {
    const lp = lowNoise();
    return (t, n) => sweep(t, 250, 150, 30) * env(t, 0.001, 0.07) * 0.7 + lp(0.5, n()) * env(t, 0.001, 0.06);
  }),
  mBajo: def(0.42, 1, 0, 0, () => {
    let y = 0;
    return (t) => {
      const saw = ((55 * t) % 1) * 2 - 1 + (((55.3 * t) % 1) * 2 - 1);
      y += (saw - y) * (0.02 + 0.16 * Math.exp(-t * 16));
      return y * env(t, 0.004, 0.16) + Math.sin(TAU * 55 * t) * env(t, 0.004, 0.18) * 0.7;
    };
  }),
  mChapa: def(0.1, 1, 0, 0, () => {
    let last = 0;
    return (t, n) => {
      const x = n();
      const hp = x - last;
      last = x;
      return hp * env(t, 0.0005, 0.018);
    };
  }),
  // Cuerda pulsada (Karplus-Strong).
  mCuerda: def(0.9, 1, 0, 0, () => {
    let buf: Float32Array | null = null;
    let i = 0;
    let dt = 0;
    let last = 0;
    return (t, n) => {
      if (!buf) {
        if (dt === 0 && t === 0) return 0;
        dt = t;
        buf = new Float32Array(Math.round(1 / dt / 220));
        for (let k = 0; k < buf.length; k++) buf[k] = n();
      }
      const x = buf[i]!;
      buf[i] = (x + last) * 0.497;
      last = x;
      i = (i + 1) % buf.length;
      return x;
    };
  }),
  mCoro: def(4, 1, 0, 0, () => (t) => {
    let s = 0;
    for (const d of [0.996, 1, 1.004]) for (const [k, a] of [[1, 1], [2, 0.5], [3, 0.42], [4, 0.12], [5, 0.16]] as const) s += Math.sin(TAU * 220 * d * k * t + k * d * 9) * a;
    return s * Math.min(1, t * 2.4) * Math.min(1, (4 - t) * 0.8) * (1 + 0.12 * Math.sin(TAU * 5 * t));
  }),
  mCampana: def(1.8, 1, 0, 0, () => bell(440, 0.5)),
  mToque: def(3, 1, 0, 0, () => bell(110, 1)),
  ui: def(0.07, 0.14, 0, 0.05, () => (t) => Math.sin(TAU * 620 * t) * env(t, 0.002, 0.018)),
  // Siempre al final: el ruido de cada sonido depende de su puesto en la tabla.
  // Región: piedra que se arrastra, un barrio que cede y la voz que queda en un eco.
  grind: def(1.5, 0.5, 0.06, 0.3, () => {
    const lp = lowNoise();
    return (t, n) => lp(0.05 + 0.03 * Math.sin(TAU * 13 * t), n()) * Math.min(1, t * 7) * Math.min(1, (1.5 - t) * 3) * (2.6 + 1.6 * Math.sin(TAU * 31 * t)) + sweep(t, 70, 38, 3) * env(t, 0.03, 0.5) * 0.35;
  }),
  collapse: def(3.4, 1, 0, 0.5, () => {
    const lp = lowNoise();
    const hp = lowNoise();
    return (t, n) => {
      const x = n();
      let s = 0;
      for (let i = 0; i < 16; i++) {
        const u = t - i * 0.12 - (i % 4) * 0.037;
        if (u > 0) s += Math.exp(-u / (0.03 + (i % 5) * 0.012));
      }
      return lp(0.03, x) * env(t, 0.03, 0.9) * 6 + hp(0.4, x) * s * 0.5 * Math.exp(-t * 0.7) + sweep(t, 90, 24, 3) * env(t, 0.01, 0.7) * 0.9;
    };
  }),
  whisper: def(2.6, 0.34, 0.05, 0.8, () => {
    let a = 0;
    let b = 0;
    return (t, n) => {
      // Dos formantes que se mueven: casi una palabra.
      const f = TAU * (520 + 260 * Math.sin(t * 5.2));
      a += (n() - a) * 0.3;
      b = b * 0.97 + a * 0.2;
      const syll = Math.max(0, Math.sin(t * 9 + Math.sin(t * 3.1) * 2)) ** 0.7;
      return b * Math.sin(f * t) * syll * Math.min(1, t * 3) * Math.min(1, (2.6 - t) * 1.2) * 1.5 + Math.sin(TAU * 440 * t) * 0.05 * Math.exp(-t * 2);
    };
  }),
  // «¡CLONC!»: un tubo hueco. Los parciales de una barra libre, no los de una campana, y un cuerpo que suena a vacío.
  clonc: def(0.95, 0.8, 0.045, 0.28, () => {
    const F = 372;
    const pipe = [[1, 1, 0.16], [2.756, 0.72, 0.2], [2.79, 0.4, 0.17], [5.404, 0.42, 0.09], [8.933, 0.2, 0.045]] as const;
    return (t, n) => {
      let s = 0;
      for (const [r, a, d] of pipe) s += Math.sin(TAU * F * r * (t - 0.004 * Math.exp(-t * 60))) * a * Math.exp(-t / d);
      return s * 0.5 * Math.min(1, t * 1600) + sweep(t, 300, 118, 30) * env(t, 0.001, 0.05) * 0.8 + n() * env(t, 0.0004, 0.006) * 0.6;
    };
  }),
  // Cuatro gatos, cuatro voces: el naranja reclama, el negro es grave y seco, la tricolor chilla y el siamés se queja largo.
  miau0: def(0.42, 0.42, 0.05, 0.16, meow(0.4, [560, 760, 520], [980, 1700], 0.05)),
  miau1: def(0.3, 0.42, 0.05, 0.16, meow(0.28, [390, 470, 330], [820, 1350], 0.12)),
  miau2: def(0.26, 0.38, 0.06, 0.16, meow(0.24, [820, 1120, 900], [1250, 2300], 0.04)),
  miau3: def(0.62, 0.4, 0.04, 0.18, meow(0.6, [470, 610, 640], [1080, 1500], 0.2)),
  // Tres uñas seguidas sobre tela.
  zarpa: def(0.2, 0.5, 0.12, 0.08, () => {
    let last = 0;
    return (t, n) => {
      const x = n();
      const hp = x - last;
      last = x;
      let s = 0;
      for (let i = 0; i < 3; i++) s += t > i * 0.017 ? Math.exp(-(t - i * 0.017) / 0.02) : 0;
      return (hp * 0.8 + x * 0.25) * s * Math.min(1, t * 900) + sweep(t, 900, 260, 22) * env(t, 0.002, 0.03) * 0.25;
    };
  }),
  // Coger aire a lo bestia: un silbido de garganta que sube y se corta. Va en este puesto para no mover el ruido de los demás.
  inhala: def(0.42, 0.5, 0.03, 0.08, () => {
    const [low, high] = [lowNoise(), lowNoise()];
    return (t, n) => {
      const x = n();
      const k = Math.min(1, t / 0.38);
      const breath = high(0.12 + 0.5 * k, x) - low(0.03 + 0.1 * k, x) * 0.8;
      return breath * k * k * (1 + 0.35 * Math.sin(TAU * (19 + 14 * k) * t)) * Math.min(1, (0.42 - t) * 40) + Math.sin(TAU * (70 + 60 * k) * t) * 0.12 * k;
    };
  }),
  // Cuatro eructos: corto, largo, en dos tiempos y el que termina subiendo.
  eructo0: def(0.55, 0.55, 0.04, 0.12, belch(0.5, [78, 96, 62], [420, 760, 380], 23)),
  eructo1: def(1.15, 0.6, 0.03, 0.16, belch(1.1, [62, 84, 46], [360, 820, 330], 17)),
  eructo2: def(0.95, 0.58, 0.04, 0.14, belch(0.9, [88, 70, 58], [520, 640, 400], 21, 0.36)),
  eructo3: def(0.8, 0.52, 0.05, 0.14, belch(0.75, [66, 92, 148], [380, 700, 1050], 26)),
  // El de verdad: dos gargantas desafinadas, el pecho por debajo y tres rebotes que se alejan.
  eructazo: def(3.1, 1.15, 0.02, 0.6, () => {
    const say = belch(1.75, [52, 74, 33], [300, 690, 250], 11)();
    const under = belch(1.6, [39, 50, 27], [210, 420, 180], 8)();
    const chest = lowNoise();
    const past: number[] = [];
    let last = 0;
    return (t, n) => {
      const x = n();
      const air = (): number => x;
      const dry = say(t, air) + under(t, air) * 0.8 + chest(0.03, x) * env(t, 0.03, 0.9) * 3.4 + sweep(t, 74, 31, 2.2) * env(t, 0.03, 0.8) * 1.6;
      // Ecos dentro del propio sonido: se oyen igual con cualquier volumen de reverberación.
      const step = t - last || 1 / 48000;
      last = t;
      past.push(dry);
      const back = (s: number): number => past[past.length - 1 - Math.round(s / step)] ?? 0;
      return dry + back(0.34) * 0.34 + back(0.71) * 0.2 + back(1.12) * 0.11;
    };
  }),
  // La pala entra en la tierra: un golpe sordo y la grava que se aparta.
  dig: def(0.42, 0.7, 0.1, 0.12, () => {
    const low = lowNoise();
    return (t, n) => {
      const x = n();
      const grit = Math.max(0, x) ** 6 * env(t, 0.02, 0.14) * 1.4;
      return sweep(t, 120, 46, 20) * env(t, 0.001, 0.07) + low(0.12, x) * env(t, 0.004, 0.1) * 2.2 + grit;
    };
  }),
  // Dos manos enormes, planas.
  palmada: def(0.5, 0.8, 0.05, 0.3, () => {
    const low = lowNoise();
    return (t, n) => {
      const x = n();
      return x * env(t, 0.0006, 0.016) * 0.9 + low(0.3, x) * env(t, 0.001, 0.06) * 1.6 + sweep(t, 210, 60, 26) * env(t, 0.001, 0.09) * 0.8;
    };
  }),
  // Un oso: garganta rota por debajo, pecho y aire, que se abre y se va cerrando.
  rugido: def(1.7, 1.1, 0.02, 0.5, () => {
    const [chest, breath] = [lowNoise(), lowNoise()];
    let ph = 0;
    let last = 0;
    return (t, n) => {
      const x = n();
      const open = Math.min(1, t / 0.16) * Math.exp(-Math.max(0, t - 0.55) / 0.34);
      const f = 58 + 34 * Math.min(1, t / 0.25) - 26 * Math.min(1, Math.max(0, t - 0.5));
      ph += (f + chest(0.02, x) * 260) * (t - last);
      last = t;
      // Pulsos glóticos irregulares: eso es lo que raspa.
      const g = (1 - 2 * (ph % 1)) * (0.7 + 0.3 * Math.sin(TAU * 27 * t));
      return (Math.tanh(g * 2.2 + chest(0.12, x) * 3) * 0.8 + breath(0.34, x) * 1.3 + Math.sin(TAU * ph * 0.5) * 0.5) * open;
    };
  }),
  // Cera caliente que cae y se extiende: un golpe blando, un siseo y tres burbujas.
  vertido: def(0.9, 0.75, 0.12, 0.2, () => {
    const [body, skin] = [lowNoise(), lowNoise()];
    return (t, n) => {
      const x = n();
      let s = sweep(t, 96, 44, 14) * env(t, 0.006, 0.12) + body(0.16, x) * env(t, 0.012, 0.16) * 2 + skin(0.5, x) * env(t, 0.05, 0.3) * 0.3;
      for (const [at, f] of [[0.16, 210], [0.27, 160], [0.42, 250]] as const) if (t > at) s += Math.sin(TAU * (f + 900 * (t - at)) * (t - at)) * env(t - at, 0.004, 0.028) * 0.28;
      return s;
    };
  }),
  // Tiro de aire caliente que te toma en brazos: soplo que sube de tono.
  tiro: def(1.1, 0.8, 0.05, 0.3, () => {
    const [a, b] = [lowNoise(), lowNoise()];
    return (t, n) => {
      const x = n();
      const rise = Math.min(1, t / 0.5);
      const swell = Math.min(1, t / 0.09) * Math.exp(-Math.max(0, t - 0.3) / 0.26);
      const wind = a(0.05 + 0.3 * rise, x);
      return (wind - b(0.02 + 0.08 * rise, wind)) * swell * 3.4 + Math.sin(TAU * (70 + 60 * rise) * t) * swell * 0.18;
    };
  }),
  // Última: un estampido seco con cuerpo y, detrás, el aire de la sala.
  disparo: def(0.62, 1, 0.05, 0.4, () => {
    const [body, tail] = [lowNoise(), lowNoise()];
    return (t, n) => {
      const x = n();
      return x * env(t, 0.0004, 0.011) * 1.2 + body(0.22, x) * env(t, 0.0008, 0.045) * 3 + sweep(t, 240, 44, 34) * env(t, 0.0008, 0.085) * 1.2 + tail(0.07, x) * env(t, 0.01, 0.17) * 1.8;
    };
  }),
  // La boca de la vaina contra la guarda: dos golpecitos de laca y una cola de campana partida.
  vaina: def(0.7, 0.6, 0.02, 0.35, () => (t, n) => {
    const tick = (at: number, f: number): number => (t < at ? 0 : (Math.sin(TAU * f * (t - at)) * 0.7 + n() * 0.5) * env(t - at, 0.0005, 0.008));
    return tick(0, 1900) * 0.5 + tick(0.038, 1250) + (Math.sin(TAU * 2093 * t) + Math.sin(TAU * 2217 * t) * 0.8 + Math.sin(TAU * 5210 * t) * 0.3) * env(t, 0.002, 0.16) * 0.16;
  }),
  // Una hoja fina que pasa: siseo que sube y se corta de golpe.
  filo: def(0.24, 0.55, 0.12, 0.16, () => {
    const [a, b] = [lowNoise(), lowNoise()];
    return (t, n) => {
      const x = n();
      const open = Math.min(1, t / 0.07);
      return (a(0.35 + 0.4 * open, x) - b(0.14 + 0.2 * open, x)) * Math.sin(Math.min(1, t / 0.13) * Math.PI) ** 1.5 * 2 + Math.sin(TAU * (3300 + 2600 * open) * t) * env(t, 0.03, 0.05) * 0.07;
    };
  }),
  // Casquillos contra la piedra: tres botes cada vez más juntos.
  casquillo: def(0.55, 0.3, 0.14, 0.2, () => (t) => {
    let s = 0;
    for (const [at, f, g] of [[0, 3900, 1], [0.13, 4350, 0.6], [0.21, 4100, 0.4]] as const) if (t > at) s += (Math.sin(TAU * f * (t - at)) + Math.sin(TAU * f * 1.52 * (t - at)) * 0.5) * env(t - at, 0.0005, 0.045) * g;
    return s;
  }),
  // El tambor gira y encaja: seis dientes y un cierre.
  tambor: def(0.36, 0.45, 0.04, 0.12, () => (t, n) => {
    let s = 0;
    for (let i = 0; i < 6; i++) if (t > i * 0.034) s += (n() * 0.6 + Math.sin(TAU * 2600 * (t - i * 0.034)) * 0.5) * env(t - i * 0.034, 0.0004, 0.005) * (0.4 + i * 0.06);
    const k = t - 0.235;
    return k > 0 ? s + (n() + Math.sin(TAU * 900 * k)) * env(k, 0.0005, 0.018) : s;
  }),
  // El Oni: dos gargantas a la vez, una octava por debajo de cualquiera, y un coro de metal que se abre al final.
  oni: def(2, 1.05, 0.02, 0.6, () => {
    const [chest, air] = [lowNoise(), lowNoise()];
    let [a, b, last] = [0, 0, 0];
    return (t, n) => {
      const x = n();
      const open = Math.min(1, t / 0.5) ** 2 * Math.exp(-Math.max(0, t - 0.9) / 0.4);
      const f = 36 + 22 * Math.min(1, t / 0.8) + chest(0.01, x) * 120;
      a += f * (t - last);
      b += f * 1.498 * (t - last);
      last = t;
      const throat = Math.tanh(((1 - 2 * (a % 1)) + (1 - 2 * (b % 1)) * 0.6) * (1.4 + Math.sin(TAU * 19 * t) * 0.6));
      const choir = (Math.sin(TAU * 311 * t) + Math.sin(TAU * 466 * t) * 0.7 + Math.sin(TAU * 739 * t) * 0.4) * Math.min(1, t / 0.9) ** 3;
      return (throat * 0.9 + air(0.2, x) * 1.1 + choir * 0.14) * open;
    };
  }),
  // --- Capítulos de personaje. Lo nuevo, siempre al final: el ruido de cada sonido depende de su puesto.
  /** Cuerda pellizcada con el dedo, sin arco. La = 220. */
  mPizz: def(0.7, 1, 0, 0, () => (t) => {
    let s = 0;
    for (let h = 1; h <= 7; h++) s += (Math.sin(TAU * 220 * h * 1.0006 ** (h * h) * t) / h ** 1.3) * Math.exp(-t * (5 + h * 5));
    return s * Math.min(1, t * 700);
  }),
  /** Fuelle: dos lengüetas mal hermanadas. */
  mFuelle: def(0.62, 1, 0, 0, () => (t) => {
    let s = 0;
    for (const d of [1, 1.009]) for (let h = 1; h <= 9; h++) s += (Math.sin(TAU * 220 * d * h * t + h) * (h % 2 ? 1 : 0.55)) / h;
    return s * Math.min(1, t * 26) * Math.min(1, Math.max(0, 0.6 - t) * 7);
  }),
  /** Quien silba tendiendo la ropa. */
  mSilbo: def(0.6, 1, 0, 0, () => {
    const air = lowNoise();
    return (t, n) => {
      const f = 220 * (1 - 0.05 * Math.exp(-t * 40)) * t + 0.35 * Math.sin(TAU * 5.4 * t) * Math.min(1, t * 3);
      return (Math.sin(TAU * f) + Math.sin(TAU * 2 * f) * 0.12 + air(0.5, n()) * 0.12) * Math.min(1, t * 38) * Math.exp(-Math.max(0, t - 0.22) * 6.5);
    };
  }),
  mPalma: def(0.16, 1, 0, 0, () => {
    const lp = lowNoise();
    let last = 0;
    return (t, n) => {
      const x = lp(0.55, n());
      const hp = x - last * 0.7;
      last = x;
      return hp * (env(t, 0.0006, 0.007) + (t > 0.011 ? env(t - 0.011, 0.0006, 0.03) : 0));
    };
  }),
  // Chupito: nasal, insistente y convencido de tener razón.
  chupito: def(0.75, 0.62, 0.02, 0.3, meow(0.72, [520, 880, 430], [1150, 2050], 0.06)),
  /** Una gata de tres metros. */
  miauMarquesa: def(1.9, 0.95, 0.04, 0.45, meow(1.85, [118, 205, 92], [620, 1250], 0.5)),
  bufido: def(0.8, 0.7, 0.08, 0.2, () => {
    let last = 0;
    return (t, n) => {
      const x = n();
      const hp = x - last * 0.86;
      last = x;
      return hp * Math.min(1, t * 22) * Math.exp(-Math.max(0, t - 0.3) * 6) * (0.75 + 0.25 * Math.sin(TAU * 31 * t));
    };
  }),
  ronroneo: def(3.2, 0.8, 0.02, 0.12, () => {
    const lp = lowNoise();
    return (t, n) => {
      const breath = 0.55 + 0.45 * Math.sin(TAU * 0.62 * t - 0.8);
      const beat = Math.max(0, Math.sin(TAU * 23 * t)) ** 3;
      return (lp(0.09, n()) * 4 * beat + Math.sin(TAU * 46 * t) * beat * 0.7) * breath * Math.min(1, t * 2) * Math.min(1, (3.2 - t) * 2);
    };
  }),
  /** Trampilla de chapa que da dos vueltas. */
  trampilla: def(0.42, 0.45, 0.08, 0.16, () => {
    const b = bell(980, 0.03);
    return (t, n) => {
      let s = 0;
      for (const [at, g] of [[0, 1], [0.13, 0.55], [0.23, 0.3]] as const) if (t > at) s += (b(t - at) + n() * env(t - at, 0.0006, 0.012) * 0.6) * g;
      return s;
    };
  }),
  /** Lana: un golpe blando y ancho. */
  lana: def(0.4, 0.7, 0.12, 0.08, () => {
    const lp = lowNoise();
    return (t, n) => lp(0.1, n()) * env(t, 0.008, 0.1) * 3 + sweep(t, 120, 60, 14) * env(t, 0.004, 0.08) * 0.8;
  }),
  /** Se están durmiendo. */
  bostezo: def(0.9, 0.42, 0.06, 0.2, meow(0.86, [620, 540, 300], [900, 1500], 0.3)),
  // --- Voces de los demás capítulos. La = 220, salvo los golpes.
  /** Pico contra piedra. */
  mPico: def(0.3, 1, 0, 0, () => {
    const b = bell(1650, 0.045);
    return (t, n) => b(t) * 0.9 + n() * env(t, 0.0004, 0.007) * 0.9 + sweep(t, 420, 190, 60) * env(t, 0.001, 0.02) * 0.6;
  }),
  /** Hombres tarareando con la boca cerrada. */
  mTarareo: def(2.6, 1, 0, 0, () => (t) => {
    let s = 0;
    for (const [d, p] of [[0.994, 0], [1.003, 1.7], [1.008, 3.1]] as const) {
      const w = 220 * d * t + 0.3 * Math.sin(TAU * 4.6 * t + p) * Math.min(1, t * 1.5) + p;
      for (const [h, a] of [[1, 1], [2, 0.62], [3, 0.2], [4, 0.09], [6, 0.03]] as const) s += Math.sin(TAU * w * h) * a;
    }
    return s * Math.min(1, t * 6) * Math.min(1, Math.max(0, 2.6 - t) * 1.6);
  }),
  mPiano: def(2.4, 1, 0, 0, () => (t, n) => {
    let s = 0;
    for (let h = 1; h <= 9; h++) for (const d of [0.9994, 1.0006]) s += (Math.sin(TAU * 220 * d * h * Math.sqrt(1 + 0.0004 * h * h) * t) / h ** 1.25) * Math.exp(-t * (1.1 + h * 0.75)) * (h % 7 ? 1 : 0.2);
    return s * Math.min(1, t * 480) + n() * env(t, 0.0006, 0.008) * 0.16;
  }),
  mArco: def(1.6, 1, 0, 0, () => {
    const lp = lowNoise();
    return (t, n) => {
      const w = 220 * t + 0.42 * Math.sin(TAU * 5.6 * t) * Math.min(1, t * 2.4);
      let s = lp(0.3, n()) * 0.22;
      for (let h = 1; h <= 12; h++) s += Math.sin(TAU * w * h + h) / h ** (h < 5 ? 0.85 : 1.4);
      return s * Math.min(1, t * 12) * Math.min(1, Math.max(0, 1.6 - t) * 2.2);
    };
  }),
  /** Tres cuerdas y un parche: la púa se oye tanto como la nota. */
  mShami: def(0.8, 1, 0, 0, () => (t, n) => {
    let s = 0;
    for (let h = 1; h <= 14; h++) s += Math.sin(TAU * 220 * h * 1.0004 ** (h * h) * t + h * 0.6) * Math.exp(-t * (6 + h * 2.2)) * (h % 3 ? 0.5 : 0.9) / h ** 0.7;
    return s * Math.min(1, t * 1400) + (n() * env(t, 0.0004, 0.006) + sweep(t, 340, 170, 50) * env(t, 0.001, 0.035)) * 0.8;
  }),
  mClave: def(0.2, 1, 0, 0, () => (t) => (Math.sin(TAU * 1240 * t) + Math.sin(TAU * 1985 * t) * 0.5) * env(t, 0.0005, 0.028)),
  mMetal: def(1.5, 1, 0, 0, () => (t) => {
    const w = 220 * t + 0.16 * Math.sin(TAU * 5 * t) * Math.max(0, t - 0.25);
    const open = Math.min(1, t * 9) * (0.65 + 0.35 * Math.exp(-t * 4));
    let s = 0;
    for (let h = 1; h <= 14; h++) s += (Math.sin(TAU * w * h + h * 0.3) / h ** 0.75) * Math.exp(-((1 - open) * h * 0.5)) * Math.exp(-h * 0.11);
    return s * Math.min(1, t * 30) * Math.min(1, Math.max(0, 1.5 - t) * 3);
  }),
  mTimbal: def(1.4, 1, 0, 0, () => (t, n) => (sweep(t, 124, 110, 18) + Math.sin(TAU * 165 * t) * 0.45 + Math.sin(TAU * 219 * t) * 0.25) * env(t, 0.003, 0.36) + n() * env(t, 0.001, 0.02) * 0.24),
  // --- La mina.
  /** Un palazo que suena a hueco. */
  hueco: def(0.5, 0.7, 0.06, 0.2, () => {
    const lp = lowNoise();
    return (t, n) => sweep(t, 190, 96, 24) * env(t, 0.001, 0.09) + Math.sin(TAU * 310 * t) * env(t, 0.001, 0.05) * 0.4 + lp(0.35, n()) * env(t, 0.0006, 0.03) * 1.6;
  }),
  /** La luz encuentra algo: cristal y piedra que se quejan. */
  veta: def(0.9, 0.34, 0.03, 0.35, () => {
    const [a, b] = [bell(1320, 0.3), bell(1980, 0.2)];
    return (t) => (a(t) + (t > 0.09 ? b(t - 0.09) * 0.7 : 0)) * Math.min(1, t * 30);
  }),
  /** Mecha: chisporroteo que se acelera. */
  mecha: def(0.9, 0.5, 0.05, 0.08, () => {
    let last = 0;
    return (t, n) => {
      const x = n();
      const hp = x - last;
      last = x;
      return hp * (0.35 + 0.65 * Math.max(0, Math.sin(TAU * (14 + t * 30) * t))) * Math.min(1, t * 20) * (0.5 + t * 0.7);
    };
  }),
  grisu: def(1.7, 1, 0.05, 0.4, () => {
    const [lo, hi] = [lowNoise(), lowNoise()];
    return (t, n) => {
      const x = n();
      return sweep(t, 130, 30, 9) * env(t, 0.002, 0.34) * 1.5 + lo(0.05, x) * 5 * env(t, 0.004, 0.42) + hi(0.5, x) * env(t, 0.001, 0.07);
    };
  }),
  /** Alguien que lleva un turno entero sin ver la luz. */
  tiznado: def(0.7, 0.55, 0.12, 0.2, () => {
    const lp = lowNoise();
    return (t, n) => {
      const f = 190 - 70 * t + 18 * Math.sin(TAU * 34 * t);
      return (Math.sin(TAU * f * t) * 0.5 + lp(0.3, n()) * 1.5) * Math.sin(Math.min(1, t / 0.7) * Math.PI) ** 1.5;
    };
  }),
  /** Gruñe algo muy grande, y muy abajo. */
  entrañas: def(2.2, 0.95, 0.04, 0.4, () => {
    const [lp, slow] = [lowNoise(), lowNoise()];
    return (t, n) => {
      const x = n();
      const f = 46 + 16 * Math.sin(TAU * 0.4 * t) + slow(0.002, x) * 240;
      let s = 0;
      for (let h = 1; h <= 7; h++) s += Math.sin(TAU * f * h * t) / h ** 0.8;
      return (s * (0.5 + 0.5 * Math.sin(TAU * 17 * t) ** 2) + lp(0.05, x) * 5) * Math.sin(Math.min(1, t / 2.2) * Math.PI) ** 0.8;
    };
  }),
  /** Crujen los puntales. */
  cruje: def(0.9, 0.7, 0.1, 0.25, () => {
    let p = 0;
    return (t, n) => {
      const k = 16 + 50 * Math.abs(Math.sin(t * 5.1));
      p += k / 44100;
      const tick = (p % 1) < 0.12 ? 1 : 0;
      return (tick * Math.sin(TAU * 240 * t) + tick * n() * 0.5) * Math.min(1, t * 9) * Math.min(1, (0.9 - t) * 4);
    };
  }),
  torno: def(1.1, 0.5, 0.06, 0.2, () => (t) => {
    const k = (t * 11) % 1;
    return (Math.sin(TAU * 720 * t) * Math.exp(-k * 26) + Math.sin(TAU * 1130 * t) * Math.exp(-k * 40) * 0.5) * Math.min(1, (1.1 - t) * 4);
  }),
  // --- El teatro.
  /** Poleas, cuerdas y tablas: algo grande cambia de sitio. */
  tramoya: def(1.2, 0.6, 0.08, 0.25, () => {
    const lp = lowNoise();
    return (t, n) => {
      const k = (t * (7 + t * 5)) % 1;
      const creak = Math.sin(TAU * (210 + 60 * Math.sin(t * 6)) * t) * Math.max(0, Math.sin(TAU * 23 * t)) ** 6;
      return (Math.exp(-k * 30) * Math.sin(TAU * 480 * t) * 0.5 + creak * 0.5 + lp(0.12, n()) * 1.3) * Math.min(1, t * 14) * Math.min(1, (1.2 - t) * 3) + sweep(t, 150, 70, 20) * env(Math.max(0, t - 0.95), 0.002, 0.06) * (t > 0.95 ? 1.2 : 0);
    };
  }),
  /** Un foco que prende: chasquido y zumbido. */
  candileja: def(0.8, 0.5, 0.04, 0.2, () => (t, n) => n() * env(t, 0.0005, 0.012) * 1.2 + (Math.sin(TAU * 100 * t) * 0.4 + Math.sin(TAU * 300 * t) * 0.25 + Math.sin(TAU * 1400 * t) * 0.05) * Math.min(1, t * 20) * Math.exp(-t * 4)),
  /** No era su nota. */
  sordo: def(0.3, 0.5, 0.08, 0.05, () => {
    const lp = lowNoise();
    return (t, n) => sweep(t, 170, 120, 20) * env(t, 0.002, 0.05) + lp(0.2, n()) * env(t, 0.001, 0.03) * 1.4;
  }),
  /** Todo el sonido de la sala, aspirado hacia un punto. */
  robo: def(0.9, 0.9, 0.02, 0.15, () => {
    const lp = lowNoise();
    return (t, n) => {
      const k = Math.min(1, t / 0.7);
      let s = lp(0.08 + k * 0.5, n()) * (1.6 - k * 0.8);
      for (const f of [220, 330, 415]) s += Math.sin(TAU * f * (1 + k * k * 1.6) * t) * 0.3;
      return s * k ** 2.4 * (t < 0.7 ? 1 : Math.exp(-(t - 0.7) * 70));
    };
  }),
  // --- La ronda.
  /** El temple se cierra: el borde de una copa, y silencio. */
  temple: def(0.7, 0.4, 0.01, 0.3, () => (t) => (Math.sin(TAU * 988 * t) + Math.sin(TAU * 1481 * t) * 0.4) * Math.min(1, t * 22) * Math.exp(-t * 7)),
  /** Falla, y se nota: el aire que deja. */
  falla: def(0.5, 0.6, 0.05, 0.12, () => {
    const lp = lowNoise();
    return (t, n) => lp(0.14 + t * 0.3, n()) * Math.sin(Math.min(1, t / 0.4) * Math.PI) * 2 + Math.sin(TAU * 494 * t) * env(Math.max(0, t - 0.06), 0.004, 0.14) * 0.35;
  }),
  /** Una campanada de torre, vieja y lejana. */
  hora: def(4.5, 0.8, 0.01, 0.7, () => {
    const b = bell(131, 1.5);
    return (t, n) => b(t) + n() * env(t, 0.0006, 0.02) * 0.4;
  }),
  /** Dos segundos de lluvia en la calle; se encadenan. */
  lluvia: def(2.4, 0.5, 0.05, 0.2, () => {
    const [lo, hi] = [lowNoise(), lowNoise()];
    let drop = 0;
    let pitch = 0;
    return (t, n) => {
      const x = n();
      if (n() > 0.9992) (drop = 1), (pitch = 700 + 900 * Math.abs(n()));
      drop *= 0.996;
      return (hi(0.55, x) * 0.5 + lo(0.06, x) * 1.6 + Math.sin(TAU * pitch * t) * drop * 0.22) * Math.min(1, t * 2.4, (2.4 - t) * 2.4);
    };
  }),
  // --- La grieta.
  /** El tiempo se para: todo baja de tono de golpe, y queda un hilo. */
  detiene: def(1, 0.75, 0.01, 0.3, () => {
    const lp = lowNoise();
    let p = 0;
    return (t, n) => {
      p += (620 * Math.exp(-t * 9) + 26) / 44100;
      const fall = (Math.sin(TAU * p) + Math.sin(TAU * p * 2.01) * 0.5 + lp(0.3, n()) * 1.1) * Math.exp(-t * 6.5);
      return fall + (Math.sin(TAU * 1976 * t) + Math.sin(TAU * 2960 * t) * 0.3) * 0.16 * Math.min(1, t * 12) * Math.exp(-t * 3.4);
    };
  }),
  /** Y sigue: lo mismo del revés, más corto. */
  reanuda: def(0.55, 0.75, 0.01, 0.12, () => {
    const lp = lowNoise();
    let p = 0;
    return (t, n) => {
      const k = Math.min(1, t / 0.3);
      p += (40 + 520 * k ** 2.6) / 44100;
      return (Math.sin(TAU * p) + Math.sin(TAU * p * 1.5) * 0.4 + lp(0.1 + k * 0.4, n())) * k ** 1.5 * (t < 0.3 ? 1 : Math.exp(-(t - 0.3) * 26));
    };
  }),
  /** Dos dedos de bronce. */
  castaneta: def(1.4, 1, 0.01, 0.5, () => {
    const b = bell(587, 0.35);
    return (t, n) => n() * env(t, 0.0003, 0.009) * 2.2 + sweep(t, 900, 240, 60) * env(t, 0.0005, 0.03) * 1.4 + b(t) * 0.5;
  }),
  /** Un badajo que pasa: media tonelada de aire y de bronce. */
  badajazo: def(1.6, 0.8, 0.03, 0.4, () => {
    const lp = lowNoise();
    const b = bell(98, 0.6);
    return (t, n) => lp(0.09, n()) * 2.4 * Math.sin(Math.min(1, t / 0.5) * Math.PI) + b(Math.max(0, t - 0.16)) * (t > 0.16 ? 0.7 : 0);
  }),
  /** Media torre contra el suelo. */
  cascote: def(1.1, 0.95, 0.05, 0.25, () => {
    const lp = lowNoise();
    return (t, n) => sweep(t, 110, 38, 14) * env(t, 0.001, 0.16) * 1.5 + lp(0.24, n()) * env(t, 0.001, 0.1) * 2.2 + n() * env(Math.max(0, t - 0.05), 0.01, 0.28) * 0.12;
  }),
} satisfies Record<string, SoundDef>;
export type SoundName = keyof typeof SOUNDS;

export function render(d: SoundDef, rate: number, seed: number): Float32Array<ArrayBuffer> {
  const n = Math.floor(d.length * rate);
  const out = new Float32Array(n);
  let s = seed * 7919 + 1;
  const noise = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return s / 2147483648;
  };
  const v = d.make();
  const fade = rate * 0.008;
  let peak = 1e-6;
  for (let i = 0; i < n; i++) {
    const x = v(i / rate, noise) * Math.min(1, (n - i) / fade);
    out[i] = x;
    peak = Math.max(peak, Math.abs(x));
  }
  // Normaliza: la mezcla se decide solo con `gain`.
  for (let i = 0; i < n; i++) out[i]! /= peak;
  return out;
}
