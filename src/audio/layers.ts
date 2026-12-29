import { TAU, bell, env, sweep, type Voice } from './synth';

/** Azar propio de una versión: la misma versión sale siempre igual. */
type Dice = (from: number, to: number) => number;
interface Kit {
  /** Versión: 0, 1, 2… */
  v: number;
  dice: Dice;
  /** Ruido por debajo de `hz`. Da lo mismo a cualquier frecuencia de muestreo. */
  low: () => (hz: number, x: number) => number;
}
export interface LayerDef {
  length: number;
  gain: number;
  /** Envío a la reverberación. */
  wet: number;
  /** Segundos hasta lo más fuerte: el aire se adelanta esto para que coincida con el golpe. */
  peak: number;
  /** Muestras por segundo, si le bastan pocas: las colas son solo graves. */
  rate?: number;
  make: (k: Kit) => Voice;
}
/** Versiones de cada capa. Nunca suena la misma dos veces seguidas. */
export const VARIANTS = 3;

const layer = (length: number, gain: number, wet: number, make: LayerDef['make'], extra: Partial<LayerDef> = {}): LayerDef => ({ length, gain, wet, peak: 0, make, ...extra });

/** Lo que queda por encima: chasquidos, polvo y gravilla. */
const high = (): ((x: number) => number) => {
  let last = 0;
  return (x) => {
    const y = x - last;
    last = x;
    return y;
  };
};
/** Una pieza rígida golpeada: cada modo, con su tono, su fuerza y lo que tarda en apagarse. */
const modes = (f: number, list: readonly (readonly [ratio: number, amp: number, decay: number])[], k: Kit): ((t: number) => number) => {
  const m = list.map(([r, a, d]) => [f * r * k.dice(0.985, 1.015), a * k.dice(0.8, 1.2), d * k.dice(0.85, 1.15)] as const);
  return (t) => {
    let s = 0;
    for (const [hz, a, d] of m) s += Math.sin(TAU * hz * t) * a * Math.exp(-t / d);
    return s * Math.min(1, t * 2500);
  };
};
/** Golpecitos sueltos: gravilla, remaches, uñas. */
const taps = (n: number, from: number, to: number, decay: number, k: Kit): ((t: number) => number) => {
  const at = Array.from({ length: n }, (_, i) => [from + ((to - from) * (i + k.dice(0, 0.9))) / n, k.dice(0.35, 1) * (1 - (0.6 * i) / n)] as const);
  return (t) => {
    let s = 0;
    for (const [u, a] of at) if (t > u) s += Math.exp(-(t - u) / decay) * a;
    return s;
  };
};
/** Garganta: pulsos que raspan, a `hz` por segundo, con el tono que diga `pitch`. */
const throat = (k: Kit, pitch: (t: number) => number, rasp: number): Voice => {
  const chest = k.low();
  let ph = 0;
  let last = 0;
  return (t, n) => {
    const w = chest(160, n());
    ph += pitch(t) * (1 + w * 1.6) * (t - last);
    last = t;
    return Math.tanh((1 - 2 * (ph % 1)) * 2 + w * rasp) * (0.72 + 0.28 * Math.sin(TAU * 26 * t)) + Math.sin(TAU * ph * 0.5) * 0.45;
  };
};

/** Placa de hierro ancha: ni campana ni espada, una pala. */
const PLATE = [[1, 1, 1], [1.71, 0.8, 0.8], [2.83, 0.55, 0.55], [4.4, 0.35, 0.4], [6.1, 0.22, 0.25]] as const;
const plate = (f: number, len: number, k: Kit): ((t: number) => number) => modes(f, PLATE.map(([r, a, d]) => [r, a, d * len] as const), k);

export const LAYERS = {
  // --- Aire: lo que se oye antes de tocar nada. Crece hasta el contacto.
  aireAncho: layer(0.5, 0.5, 0.05, (k) => {
    const [a, b] = [k.low(), k.low()];
    const flap = k.dice(13, 21);
    return (t, n) => {
      const u = Math.min(1, t / 0.46);
      const swell = Math.sin(Math.PI * u ** 1.25) ** 2;
      const y = a(240 + 1050 * swell, n());
      return (y - b(150, y)) * swell * (1 + 0.3 * Math.sin(TAU * flap * t)) * 3 + Math.sin(TAU * (78 - 26 * u) * t) * swell * 0.22;
    };
  }, { peak: 0.264 }),
  airePuño: layer(0.27, 0.34, 0.03, (k) => {
    const a = k.low();
    const d = k.dice(0.9, 1.1);
    return (t, n) => {
      const swell = Math.sin(Math.PI * Math.min(1, t / 0.25) ** d) ** 2;
      return a(500 + 1500 * swell, n()) * swell * 2.2;
    };
  }, { peak: 0.125 }),
  aireOso: layer(0.5, 0.55, 0.08, (k) => {
    const a = k.low();
    const growl = throat(k, (t) => k.v * 4 + 52 - 20 * t, 3);
    return (t, n) => {
      const swell = Math.sin(Math.PI * Math.min(1, t / 0.47) ** 1.2) ** 2;
      return (a(260 + 900 * swell, n()) * 2.6 + growl(t, n) * 0.42) * swell;
    };
  }, { peak: 0.264 }),

  // --- Impacto: con qué se pega y cuánto. Ligero, corto y arriba; pesado, hondo; remate, el doble de todo.
  palaSeca: layer(0.22, 0.62, 0.08, (k) => {
    const [iron, hp] = [plate(430 * k.dice(0.95, 1.05), 0.045, k), high()];
    return (t, n) => Math.tanh((iron(t) * 0.5 + hp(n()) * env(t, 0.0004, 0.005) * 0.8 + sweep(t, 175, 74, 34) * env(t, 0.001, 0.05) * 0.8) * 1.5);
  }),
  palaHonda: layer(0.46, 0.92, 0.12, (k) => {
    const [iron, hp, lp] = [plate(292 * k.dice(0.95, 1.05), 0.11, k), high(), k.low()];
    return (t, n) => {
      const x = n();
      return Math.tanh((iron(t) * 0.42 + hp(x) * env(t, 0.0004, 0.007) * 0.7 + lp(1900, x) * env(t, 0.001, 0.04) * 1.5 + sweep(t, 135, 44, 22) * env(t, 0.001, 0.12) * 1.25) * 1.5);
    };
  }),
  palaRemate: layer(1, 1.12, 0.26, (k) => {
    const [iron, hp, lp] = [plate(206 * k.dice(0.96, 1.04), 0.32, k), high(), k.low()];
    const again = k.dice(0.045, 0.062);
    return (t, n) => {
      const x = n();
      const second = t > again ? env(t - again, 0.001, 0.05) : 0;
      return Math.tanh((iron(t) * 0.5 + hp(x) * (env(t, 0.0004, 0.009) + second * 0.3) + lp(1500, x) * (env(t, 0.001, 0.085) * 1.7 + second * 1.1) + sweep(t, 128, 34, 14) * env(t, 0.001, 0.2) * 1.5) * 1.6);
    };
  }),
  puñoSeco: layer(0.17, 0.6, 0.04, (k) => {
    const [lp, f] = [k.low(), k.dice(290, 350)];
    return (t, n) => Math.tanh((lp(3200, n()) * env(t, 0.0006, 0.011) * 1.7 + sweep(t, 215, 82, 42) * env(t, 0.001, 0.04) + Math.sin(TAU * f * t) * env(t, 0.001, 0.014) * 0.5) * 1.4);
  }),
  puñoHondo: layer(0.34, 0.95, 0.08, (k) => {
    const [lp, hp, bones] = [k.low(), high(), taps(3, 0.004, 0.026, 0.0025, k)];
    return (t, n) => {
      const x = n();
      return Math.tanh((lp(1900, x) * env(t, 0.0008, 0.026) * 1.9 + hp(x) * bones(t) * 0.55 + sweep(t, 172, 52, 27) * env(t, 0.001, 0.1) * 1.2) * 1.5);
    };
  }),
  puñoRemate: layer(0.66, 1.14, 0.2, (k) => {
    const [lp, hp] = [k.low(), high()];
    const both = k.dice(0.009, 0.017);
    return (t, n) => {
      const x = n();
      const slap = env(t, 0.0005, 0.03) + (t > both ? env(t - both, 0.0005, 0.045) : 0);
      return Math.tanh((lp(2500, x) * slap * 1.5 + hp(x) * env(t, 0.0004, 0.008) * 0.8 + sweep(t, 190, 38, 17) * env(t, 0.001, 0.19) * 1.5) * 1.6);
    };
  }),
  zarpa: layer(0.34, 0.86, 0.1, (k) => {
    const [lp, hp, claws] = [k.low(), high(), taps(4, 0, 0.06, 0.024, k)];
    return (t, n) => {
      const x = n();
      return Math.tanh(((lp(2600, x) * 1.5 + hp(x) * 0.5) * claws(t) * Math.min(1, t * 900) + sweep(t, 158, 54, 28) * env(t, 0.001, 0.08) * 1.2) * 1.4);
    };
  }),
  zarpaHonda: layer(0.72, 1.12, 0.18, (k) => {
    const [lp, hp, claws, snarl] = [k.low(), high(), taps(5, 0, 0.13, 0.036, k), throat(k, (t) => 74 - 40 * t, 3)];
    return (t, n) => {
      const x = n();
      return Math.tanh(((lp(1900, x) * 1.6 + hp(x) * 0.4) * claws(t) * Math.min(1, t * 900) + snarl(t, n) * env(t, 0.02, 0.16) * 0.55 + sweep(t, 142, 36, 17) * env(t, 0.001, 0.18) * 1.5) * 1.5);
    };
  }),

  // --- Material: qué se ha golpeado. Bronce canta, el escudo traquetea, la cera se chafa, la tela se traga el golpe y la piedra salta.
  bronce: layer(1.1, 0.4, 0.4, (k) => {
    const [ring, hp] = [bell(540 * k.dice(0.94, 1.06), 0.24), high()];
    return (t, n) => ring(t) + hp(n()) * env(t, 0.0004, 0.006) * 0.4;
  }),
  cera: layer(0.36, 0.62, 0.06, (k) => {
    const [body, hp] = [k.low(), high()];
    const drops = [0.03, 0.075, 0.13].map((at) => [at * k.dice(0.7, 1.3), k.dice(170, 330)] as const);
    return (t, n) => {
      const x = n();
      let s = body(900, x) * env(t, 0.004, 0.045) * 2.2 + hp(x) * env(t, 0.0004, 0.004) * 0.35;
      for (const [at, f] of drops) if (t > at) s += Math.sin(TAU * (f + 1500 * (t - at)) * (t - at)) * env(t - at, 0.003, 0.02) * 0.5;
      return s;
    };
  }),
  tela: layer(0.3, 0.6, 0.02, (k) => {
    const [lp, f] = [k.low(), k.dice(31, 45)];
    return (t, n) => lp(1300, n()) * (0.35 + 0.65 * Math.abs(Math.sin(TAU * f * t + 1))) * env(t, 0.007, 0.065) * 2.4;
  }),
  piedra: layer(0.62, 0.62, 0.18, (k) => {
    const [clack, lp, grit] = [modes(1180 * k.dice(0.92, 1.08), [[1, 1, 0.014], [1.62, 0.8, 0.011], [2.7, 0.6, 0.008]], k), k.low(), taps(9, 0.03, 0.42, 0.011, k)];
    return (t, n) => {
      const x = n();
      return clack(t) * 0.8 + lp(3400, x) * (env(t, 0.0005, 0.02) * 1.3 + grit(t) * 0.75);
    };
  }),
  escudo: layer(0.5, 0.66, 0.16, (k) => {
    const list = [[1, 1, 0.075], [1.62, 0.85, 0.055], [2.44, 0.7, 0.04], [3.66, 0.5, 0.028]] as const;
    const f = 640 * k.dice(0.94, 1.06);
    // La plancha rebota contra el brazo: tres golpes cada vez más flojos.
    const hits = [0, k.dice(0.034, 0.046), k.dice(0.075, 0.095), k.dice(0.12, 0.14)].map((at, i) => [at, 0.62 ** i, modes(f * (1 + i * 0.03), list, k)] as const);
    const hp = high();
    return (t, n) => {
      const x = hp(n());
      let s = 0;
      for (const [at, a, m] of hits) if (t >= at) s += (m(t - at) + x * env(t - at, 0.0004, 0.006)) * a;
      return Math.tanh(s * 0.9);
    };
  }),

  // --- Cola: el peso que queda. Solo la llevan los fuertes, y es lo que más los separa.
  colaPesada: layer(0.85, 0.7, 0.16, (k) => {
    const lp = k.low();
    return (t, n) => sweep(t, 74, 36, 9) * env(t, 0.01, 0.17) + lp(150, n()) * env(t, 0.016, 0.16) * 3;
  }, { rate: 16000 }),
  colaRemate: layer(2, 1, 0.34, (k) => {
    const [lp, toll] = [k.low(), bell(73.4 * k.dice(0.99, 1.01), 0.9)];
    return (t, n) => sweep(t, 84, 27, 5) * env(t, 0.012, 0.42) * 1.1 + lp(130, n()) * env(t, 0.03, 0.4) * (3.2 + 1.4 * Math.sin(TAU * 9 * t)) + toll(t) * 0.42;
  }, { rate: 16000 }),
  colaTierra: layer(1.8, 1, 0.26, (k) => {
    const [lp, grit, debris] = [k.low(), k.low(), taps(16, 0.07, 1.15, 0.018, k)];
    return (t, n) => {
      const x = n();
      return sweep(t, 88, 28, 6) * env(t, 0.008, 0.36) * 1.15 + lp(140, x) * env(t, 0.02, 0.34) * 3.6 + grit(2600, x) * debris(t) * 0.55;
    };
  }, { rate: 24000 }),
  gruñido: layer(0.9, 0.62, 0.14, (k) => {
    const v = throat(k, (t) => 66 + k.v * 5 - 26 * t, 3);
    return (t, n) => v(t, n) * Math.min(1, t / 0.05) * Math.exp(-Math.max(0, t - 0.2) / 0.19);
  }, { rate: 24000 }),

  // --- La definitiva: nada más en el juego dura tanto ni baja tanto.
  pecho: layer(0.8, 1, 0.2, (k) => {
    const lp = k.low();
    const two = k.dice(0.15, 0.19);
    return (t, n) => {
      const x = lp(700, n());
      const beat = (u: number): number => (u < 0 ? 0 : sweep(u, 150, 40, 22) * env(u, 0.001, 0.13) + x * env(u, 0.001, 0.03) * 1.4);
      return beat(t) * 0.8 + beat(t - two);
    };
  }),
  rugido: layer(2.1, 1.2, 0.5, (k) => {
    const lift = k.dice(0.94, 1.08);
    const [a, b] = [throat(k, (t) => (58 + 40 * Math.min(1, t / 0.28) - 30 * Math.min(1, Math.max(0, t - 0.6))) * lift, 4), throat(k, (t) => (41 + 26 * Math.min(1, t / 0.3) - 18 * Math.min(1, Math.max(0, t - 0.7))) * lift, 5)];
    const [mouth, lips, air] = [k.low(), k.low(), k.low()];
    return (t, n) => {
      const open = Math.min(1, t / 0.14) * Math.exp(-Math.max(0, t - 0.75) / 0.36);
      // La boca se abre y se cierra: el tono de «rroOAR».
      const jaw = 420 + 1500 * Math.sin(Math.PI * Math.min(1, t / 1.5)) ** 1.4;
      const x = a(t, n) + b(t, n) * 0.8;
      const y = mouth(jaw, x);
      return Math.tanh(((y - lips(jaw * 0.3, y) * 0.45) * 2.4 + air(2400, n()) * 0.7) * 1.2) * open;
    };
  }),
  colaDefinitiva: layer(3.2, 1.15, 0.4, (k) => {
    const lp = k.low();
    return (t, n) => sweep(t, 68, 23, 2.2) * env(t, 0.05, 0.85) * 1.2 + lp(110, n()) * env(t, 0.08, 0.8) * (4 + 2.4 * Math.sin(TAU * 7 * t));
  }, { rate: 16000 }),
} satisfies Record<string, LayerDef>;
export type LayerName = keyof typeof LAYERS;
export const LAYER_NAMES = Object.keys(LAYERS) as LayerName[];

const hash = (s: string): number => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

export interface Sheet {
  data: Float32Array<ArrayBuffer>;
  rate: number;
}
/** Rellena una versión de una capa, con el pico a 1: la mezcla se decide solo con `gain`. Se puede hacer a ratos. */
export function* drawLayer(name: LayerName, v: number, deviceRate: number): Generator<undefined, Sheet> {
  const d: LayerDef = LAYERS[name];
  const rate = d.rate ?? deviceRate;
  let s = (hash(name) + v * 7919) | 0;
  const noise = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return s / 2147483648;
  };
  for (let i = 0; i < 9; i++) noise();
  const low = (): ((hz: number, x: number) => number) => {
    let y = 0;
    return (hz, x) => (y += (x - y) * (1 - Math.exp((-TAU * hz) / rate)));
  };
  const voice = d.make({ v, dice: (a, b) => a + ((b - a) * (noise() + 1)) / 2, low });
  const n = Math.floor(d.length * rate);
  const data = new Float32Array(n);
  const fade = rate * 0.012;
  let peak = 1e-6;
  for (let i = 0; i < n; i++) {
    const x = voice(i / rate, noise) * Math.min(1, (n - i) / fade);
    data[i] = x;
    peak = Math.max(peak, Math.abs(x));
    if (i % 1024 === 1023) yield;
  }
  for (let i = 0; i < n; i++) data[i]! /= peak;
  return { data, rate };
}
/** De una vez. */
export function renderLayer(name: LayerName, v: number, deviceRate: number): Sheet {
  const g = drawLayer(name, v, deviceRate);
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}
