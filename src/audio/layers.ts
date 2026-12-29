import { TAU, bell, env, meow, sweep, type Voice } from './synth';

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

/** Barra libre: así vibra una hoja de acero. `twin`, casi afinada con ella: el temblor de algo muy grande. */
const BAR = [[1, 1, 1], [2.756, 0.75, 0.7], [5.404, 0.5, 0.42], [8.933, 0.28, 0.22]] as const;
const slab = (f: number, len: number, k: Kit): ((t: number) => number) => modes(f, BAR.flatMap(([r, a, d]) => [[r, a, d * len], [r * 1.013, a * 0.7, d * len * 0.9]] as const), k);
/** Lo mismo, pero hueco y mal sujeto: el tono baila `sway` al empezar. Eso es lo que hace gracia. */
const pipe = (f: number, len: number, sway: number, k: Kit): ((t: number) => number) => {
  const m = modes(f, [[1, 1, 1], [1.02, 0.5, 0.9], [2.756, 0.7, 1.1], [5.404, 0.35, 0.5]].map(([r, a, d]) => [r!, a!, d! * len] as const), k);
  const w = k.dice(17, 23);
  return (t) => m(t + (sway / (TAU * w)) * Math.sin(TAU * w * t) * Math.exp(-t / (len * 1.4)));
};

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
  // --- Tañedora. El Badajo es el badajo de una campana: cada golpe la hace doblar, más honda cuanto más fuerte.
  campanaSeca: layer(0.42, 0.62, 0.16, (k) => {
    const [toll, lp] = [bell(147 * k.dice(0.98, 1.02), 0.085), k.low()];
    return (t, n) => Math.tanh((toll(t) * 1.5 + lp(2600, n()) * env(t, 0.0005, 0.012) * 1.3 + sweep(t, 185, 70, 32) * env(t, 0.001, 0.05) * 0.8) * 1.4);
  }),
  campanaHonda: layer(1.1, 0.86, 0.32, (k) => {
    const [toll, lp] = [bell(98 * k.dice(0.98, 1.02), 0.24), k.low()];
    return (t, n) => Math.tanh((toll(t) * 1.7 + lp(2000, n()) * env(t, 0.0006, 0.024) * 1.5 + sweep(t, 150, 46, 24) * env(t, 0.001, 0.11) * 1.1) * 1.4);
  }),
  campanaRemate: layer(2.2, 1.06, 0.46, (k) => {
    const f = 65.4 * k.dice(0.985, 1.015);
    // Dos campanas casi iguales: laten entre sí, como una muy grande.
    const [a, b, lp] = [bell(f, 0.62), bell(f * 1.007, 0.5), k.low()];
    return (t, n) => Math.tanh((a(t) * 1.5 + b(t) * 0.9 + lp(1700, n()) * env(t, 0.0006, 0.05) * 1.8 + sweep(t, 130, 33, 15) * env(t, 0.001, 0.19) * 1.4) * 1.4);
  }),
  // Las Cuerdas: el silbido sube y se corta en seco; ahí chasquea la punta.
  silbido: layer(0.24, 0.3, 0.06, (k) => {
    const [a, b] = [k.low(), k.low()];
    const top = k.dice(5200, 6800);
    return (t, n) => {
      const u = Math.min(1, t / 0.18);
      const y = a(1200 + top * u * u, n());
      return (y - b(500 + 1900 * u, y)) * u ** 1.6 * (t < 0.18 ? 1 : Math.exp(-(t - 0.18) / 0.012)) * 3 + sweep(t, 700, 2300, 9) * u ** 3 * (t < 0.18 ? 0.1 : 0);
    };
  }, { peak: 0.18 }),
  chasquidoSeco: layer(0.17, 0.62, 0.16, (k) => {
    const [hp, f] = [high(), k.dice(3000, 3900)];
    return (t, n) => Math.tanh((hp(n()) * env(t, 0.0002, 0.007) * 1.5 + sweep(t, f, 520, 75) * env(t, 0.0002, 0.012) + sweep(t, 230, 90, 40) * env(t, 0.001, 0.032) * 0.65) * 1.6);
  }),
  chasquidoHondo: layer(0.4, 0.8, 0.24, (k) => {
    const [hp, lp, f] = [high(), k.low(), k.dice(2500, 3200)];
    const back = k.dice(0.05, 0.07);
    return (t, n) => {
      const x = n();
      const y = hp(x);
      return Math.tanh((y * env(t, 0.0002, 0.011) * 1.5 + (t > back ? y * env(t - back, 0.0004, 0.02) * 0.4 : 0) + sweep(t, f, 360, 55) * env(t, 0.0002, 0.018) + lp(1500, x) * env(t, 0.001, 0.03) + sweep(t, 170, 54, 26) * env(t, 0.001, 0.1) * 1.1) * 1.5);
    };
  }),
  chasquidoRemate: layer(0.85, 0.98, 0.36, (k) => {
    const [hp, lp, f] = [high(), k.low(), k.dice(2200, 2800)];
    // Las dos cuerdas, una detrás de otra, y el restallido que vuelve de las paredes.
    const cracks = [[0, 1], [k.dice(0.016, 0.026), 0.85], [k.dice(0.13, 0.16), 0.24], [k.dice(0.25, 0.3), 0.12]] as const;
    return (t, n) => {
      const x = n();
      const y = hp(x);
      let s = lp(1300, x) * env(t, 0.001, 0.06) * 1.3 + sweep(t, 150, 38, 16) * env(t, 0.001, 0.18) * 1.5;
      for (const [at, a] of cracks) if (t >= at) s += (y * env(t - at, 0.0002, 0.013) * 1.5 + sweep(t - at, f, 300, 50) * env(t - at, 0.0002, 0.02)) * a;
      return Math.tanh(s * 1.5);
    };
  }),

  // --- Yugen. Meridiana: una plancha de acero enorme que se queda temblando. Vigilia: aire a presión; la nota la pone el saxofón.
  hojaSeca: layer(0.6, 0.62, 0.14, (k) => {
    const [steel, hp] = [slab(158 * k.dice(0.96, 1.04), 0.12, k), high()];
    return (t, n) => Math.tanh((steel(t) * 0.55 + hp(n()) * env(t, 0.0004, 0.012) * 0.8 + sweep(t, 160, 60, 28) * env(t, 0.001, 0.06) * 0.9) * 1.5);
  }),
  hojaHonda: layer(1.3, 0.9, 0.24, (k) => {
    const [steel, hp, lp] = [slab(104 * k.dice(0.96, 1.04), 0.3, k), high(), k.low()];
    return (t, n) => {
      const x = n();
      return Math.tanh((steel(t) * 0.55 + hp(x) * env(t, 0.0004, 0.02) * 0.7 + lp(1500, x) * env(t, 0.001, 0.05) * 1.6 + sweep(t, 125, 38, 20) * env(t, 0.001, 0.14) * 1.3) * 1.5);
    };
  }),
  hojaRemate: layer(2.4, 1.1, 0.34, (k) => {
    const [steel, hp, lp, deep] = [slab(68 * k.dice(0.97, 1.03), 0.62, k), high(), k.low(), k.low()];
    return (t, n) => {
      const x = n();
      const rumble = deep(95, x) * env(t, 0.06, 0.45) * (3.2 + 1.6 * Math.sin(TAU * 8 * t));
      return Math.tanh((steel(t) * 0.6 + hp(x) * env(t, 0.0004, 0.03) * 0.7 + lp(1300, x) * env(t, 0.001, 0.09) * 1.8 + rumble + sweep(t, 118, 29, 12) * env(t, 0.001, 0.24) * 1.5) * 1.4);
    };
  }),
  soplo: layer(0.3, 0.3, 0.06, (k) => {
    const [a, b] = [k.low(), k.low()];
    return (t, n) => {
      const swell = Math.sin(Math.PI * Math.min(1, t / 0.27)) ** 2;
      const y = a(1400 + 2600 * swell, n());
      return (y - b(420, y)) * swell * 2.6;
    };
  }, { peak: 0.135 }),
  ondaSeca: layer(0.24, 0.52, 0.12, (k) => {
    const [lp, f] = [k.low(), k.dice(0.92, 1.08)];
    return (t, n) => Math.tanh((lp(600 + 3200 * Math.exp(-t * 40), n()) * env(t, 0.002, 0.03) * 1.8 + sweep(t, 240 * f, 96, 30) * env(t, 0.001, 0.05)) * 1.3);
  }),
  ondaHonda: layer(0.55, 0.84, 0.2, (k) => {
    const [lp, f] = [k.low(), k.dice(0.94, 1.06)];
    return (t, n) => Math.tanh((lp(380 + 2600 * Math.exp(-t * 22), n()) * env(t, 0.002, 0.07) * 2 + sweep(t, 190 * f, 55, 20) * env(t, 0.001, 0.13) * 1.3) * 1.4);
  }),
  ondaRemate: layer(1.15, 1.04, 0.36, (k) => {
    const [lp, air] = [k.low(), k.low()];
    const two = k.dice(0.055, 0.075);
    return (t, n) => {
      const x = n();
      // La campana del saxofón se abre: un empujón y otro mayor detrás.
      const push = env(t, 0.002, 0.05) + (t > two ? env(t - two, 0.004, 0.12) : 0);
      return Math.tanh((lp(300 + 2400 * Math.exp(-t * 12), x) * push * 1.7 + air(160, x) * env(t, 0.03, 0.26) * 3 + sweep(t, 165, 36, 13) * env(t, 0.001, 0.23) * 1.5) * 1.4);
    };
  }),

  // --- Mario. «¡CLONC!»: un tubo hueco que se dobla y se queda bailando. El Trigo es paja, uñas y gato.
  cloncSeco: layer(0.34, 0.62, 0.12, (k) => {
    const [tube, hp] = [pipe(455 * k.dice(0.94, 1.06), 0.055, 0.03, k), high()];
    return (t, n) => Math.tanh((tube(t) * 0.7 + hp(n()) * env(t, 0.0003, 0.004) * 0.5 + sweep(t, 330, 130, 34) * env(t, 0.001, 0.035) * 0.75) * 1.4);
  }),
  cloncHondo: layer(0.85, 0.84, 0.2, (k) => {
    const [tube, lp] = [pipe(318 * k.dice(0.94, 1.06), 0.17, 0.05, k), k.low()];
    return (t, n) => Math.tanh((tube(t) * 0.75 + lp(2300, n()) * env(t, 0.0005, 0.014) * 1.3 + sweep(t, 250, 76, 26) * env(t, 0.001, 0.09) * 1.25) * 1.4);
  }),
  cloncRemate: layer(1.5, 1.04, 0.32, (k) => {
    const f = 226 * k.dice(0.95, 1.05);
    // Rebota: «clonc» y, al volver, «lonc», una tercera más abajo.
    const [a, b, lp, back] = [pipe(f, 0.3, 0.08, k), pipe(f * 0.8, 0.26, 0.1, k), k.low(), k.dice(0.1, 0.125)];
    return (t, n) => Math.tanh((a(t) * 0.75 + (t > back ? b(t - back) * 0.6 : 0) + lp(2000, n()) * (env(t, 0.0005, 0.03) + (t > back ? env(t - back, 0.0005, 0.02) * 0.6 : 0)) * 1.4 + sweep(t, 210, 44, 15) * env(t, 0.001, 0.18) * 1.5) * 1.4);
  }),
  // El tubo que rueda: botes cada vez más juntos.
  tuboRueda: layer(1.7, 0.5, 0.3, (k) => {
    const hits: (readonly [number, number, (t: number) => number])[] = [];
    let at = k.dice(0.24, 0.3);
    for (let i = 0, gap = 0.27; i < 10; i++, gap *= 0.79) {
      hits.push([at, 0.86 ** i, pipe(300 * (1 + i * 0.012), 0.09, 0.04, k)]);
      at += gap * k.dice(0.94, 1.06);
    }
    return (t) => {
      let s = sweep(t, 92, 38, 7) * env(t, 0.01, 0.3) * 0.9;
      for (const [u, a, m] of hits) if (t > u) s += m(t - u) * a * 0.5;
      return s;
    };
  }, { rate: 24000 }),
  espiga: layer(0.3, 0.26, 0.04, (k) => {
    const [hp, lp, straw] = [high(), k.low(), taps(22, 0.01, 0.26, 0.004, k)];
    return (t, n) => {
      const x = n();
      const swell = Math.sin(Math.PI * Math.min(1, t / 0.27)) ** 2;
      return hp(x) * straw(t) * (0.35 + swell) * 0.9 + lp(3600, x) * swell * 0.7;
    };
  }, { peak: 0.135 }),
  zarpazoSeco: layer(0.19, 0.6, 0.08, (k) => {
    const [hp, claws] = [high(), taps(3, 0, 0.045, 0.012, k)];
    return (t, n) => {
      const x = n();
      return Math.tanh(((hp(x) * 1.1 + x * 0.35) * claws(t) * Math.min(1, t * 1200) + sweep(t, 260, 110, 34) * env(t, 0.001, 0.035) * 0.8) * 1.4);
    };
  }),
  zarpazoHondo: layer(0.56, 0.82, 0.14, (k) => {
    const [hp, lp, claws] = [high(), k.low(), taps(4, 0, 0.17, 0.03, k)];
    return (t, n) => {
      const x = n();
      return Math.tanh(((hp(x) * 0.6 + lp(3000, x) * 1.2) * claws(t) * Math.min(1, t * 1200) + sweep(t, 190, 62, 24) * env(t, 0.001, 0.1) * 1.25) * 1.4);
    };
  }),
  zarpazoRemate: layer(0.95, 1.02, 0.24, (k) => {
    const [hp, lp, claws] = [high(), k.low(), taps(7, 0, 0.2, 0.034, k)];
    return (t, n) => {
      const x = n();
      return Math.tanh(((hp(x) * 1.1 + lp(2600, x)) * claws(t) * Math.min(1, t * 1200) + sweep(t, 160, 42, 15) * env(t, 0.001, 0.2) * 1.6) * 1.4);
    };
  }),
  bufido: layer(0.55, 0.34, 0.12, (k) => {
    const [a, b, f] = [k.low(), k.low(), k.dice(24, 34)];
    return (t, n) => {
      const y = a(6200, n());
      return ((y - b(1300, y)) * 1.7 + sweep(t, 78, 40, 9) * 0.5) * Math.min(1, t / 0.05) * Math.exp(-Math.max(0, t - 0.16) / 0.1) * (0.75 + 0.25 * Math.sin(TAU * f * t));
    };
  }),
  // Un gato furioso, largo, que baja al final.
  maullido: layer(1.35, 0.46, 0.28, (k) => {
    const cry = meow(1.1, [430 + k.v * 45, 800 + k.v * 70, 300 + k.v * 20], [1180, 1900 + k.v * 160], 0.3)();
    return (t, n) => cry(t, n) * 0.4 * (t < 1.1 ? 1 : 0) + sweep(t, 84, 32, 6) * env(t, 0.01, 0.34) * 1.1;
  }),

  // --- Ina. Penúltima: acero fino que sale, corta y vuelve a la vaina. Última: un estampido seco y la calle que lo devuelve.
  desenvaine: layer(0.34, 0.27, 0.12, (k) => {
    const [a, b, f] = [k.low(), k.low(), k.dice(2500, 3100)];
    return (t, n) => {
      const u = Math.min(1, t / 0.16);
      const y = a(9000, n());
      const swell = t < 0.16 ? u ** 1.5 : Math.exp(-(t - 0.16) / 0.03);
      return (y - b(2200 + 2600 * u, y)) * swell * 1.5 + (Math.sin(TAU * f * t) + Math.sin(TAU * f * 1.51 * t) * 0.6) * (t < 0.16 ? u ** 3 : Math.exp(-(t - 0.16) / 0.06)) * 0.16;
    };
  }, { peak: 0.16 }),
  corteSeco: layer(0.24, 0.58, 0.14, (k) => {
    const [hp, edge] = [high(), modes(2350 * k.dice(0.94, 1.06), [[1, 1, 0.034], [1.51, 0.7, 0.026], [2.31, 0.4, 0.016]], k)];
    return (t, n) => Math.tanh((hp(n()) * env(t, 0.0003, 0.016) * 1.4 + edge(t) * 0.3 + sweep(t, 250, 100, 36) * env(t, 0.001, 0.034) * 0.7) * 1.5);
  }),
  corteHondo: layer(0.6, 0.78, 0.24, (k) => {
    const [hp, lp, edge] = [high(), k.low(), modes(2050 * k.dice(0.94, 1.06), [[1, 1, 0.15], [1.51, 0.75, 0.11], [2.31, 0.45, 0.06]], k)];
    return (t, n) => {
      const x = n();
      return Math.tanh((hp(x) * env(t, 0.0003, 0.032) * 1.4 + edge(t) * 0.42 + lp(1700, x) * env(t, 0.001, 0.024) + sweep(t, 180, 58, 25) * env(t, 0.001, 0.1) * 1.2) * 1.5);
    };
  }),
  corteRemate: layer(1.35, 0.98, 0.4, (k) => {
    const [hp, lp, edge] = [high(), k.low(), modes(1290 * k.dice(0.95, 1.05), [[1, 1, 0.3], [1.51, 0.75, 0.22], [2.31, 0.5, 0.12], [3.4, 0.25, 0.07]], k)];
    const two = k.dice(0.022, 0.034);
    return (t, n) => {
      const x = n();
      return Math.tanh((hp(x) * (env(t, 0.0003, 0.02) + (t > two ? env(t - two, 0.002, 0.07) : 0)) * 1.4 + edge(t) * 0.3 + lp(1300, x) * env(t, 0.001, 0.05) * 1.2 + sweep(t, 150, 38, 15) * env(t, 0.001, 0.19) * 1.6) * 1.5);
    };
  }),
  // «Clic»: la guarda contra la boca de la vaina.
  clic: layer(0.42, 0.42, 0.2, (k) => {
    const [first, last, hp, at] = [modes(2900 * k.dice(0.95, 1.05), [[1, 1, 0.006], [1.7, 0.5, 0.004]], k), modes(1680 * k.dice(0.95, 1.05), [[1, 1, 0.014], [2.4, 0.7, 0.01], [4.1, 0.35, 0.07]], k), high(), k.dice(0.036, 0.048)];
    return (t, n) => {
      const x = hp(n());
      return first(t) * 0.35 + x * env(t, 0.0003, 0.003) * 0.3 + (t > at ? last(t - at) + x * env(t - at, 0.0003, 0.004) * 0.8 + sweep(t - at, 260, 140, 40) * env(t - at, 0.0005, 0.018) * 0.5 : 0);
    };
  }),
  tiroSeco: layer(0.34, 0.92, 0.12, (k) => {
    const [body, hp] = [k.low(), high()];
    const snap = k.dice(0.85, 1.15);
    return (t, n) => {
      const x = n();
      return Math.tanh((x * env(t, 0.0002, 0.006 * snap) * 1.7 + hp(x) * env(t, 0.0002, 0.012) * 0.6 + body(1900, x) * env(t, 0.0005, 0.03) * 2.6 + sweep(t, 290, 48, 36) * env(t, 0.0006, 0.07) * 1.5) * 1.7);
    };
  }),
  ecoTiro: layer(1.7, 0.36, 0.3, (k) => {
    const [a, b] = [k.low(), k.low()];
    const walls = [0.11, 0.24, 0.41, 0.66].map((at, i) => [at * k.dice(0.92, 1.08), 0.62 ** i] as const);
    return (t, n) => {
      const x = n();
      let s = 0;
      for (const [at, g] of walls) if (t > at) s += env(t - at, 0.006, 0.05) * g;
      return a(2400 * Math.exp(-t * 2.2) + 200, x) * s * 2.2 + b(170, x) * env(t, 0.03, 0.34) * 2.2;
    };
  }, { rate: 24000 }),
  balazo: layer(0.17, 0.5, 0.06, (k) => {
    const [lp, ping] = [k.low(), modes(1900 * k.dice(0.85, 1.15), [[1, 1, 0.012], [1.8, 0.6, 0.008]], k)];
    return (t, n) => Math.tanh((lp(3600, n()) * env(t, 0.0003, 0.012) * 1.9 + ping(t) * 0.25 + sweep(t, 260, 88, 46) * env(t, 0.001, 0.034)) * 1.4);
  }),
  // El tambor gira suelto y se va frenando; `cierre`, encaja: ya se puede disparar.
  giroTambor: layer(0.46, 0.36, 0.12, (k) => {
    const hp = high();
    const teeth: number[] = [];
    for (let i = 0, at = 0.004; i < 10; i++, at += 0.022 + i * 0.0052) teeth.push(at * k.dice(0.98, 1.02));
    const tooth = modes(3300 * k.dice(0.95, 1.05), [[1, 1, 0.005], [1.6, 0.6, 0.004]], k);
    return (t, n) => {
      const x = hp(n());
      let s = 0;
      for (const at of teeth) if (t > at) s += tooth(t - at) * 0.5 + x * env(t - at, 0.0003, 0.003);
      return s;
    };
  }),
  cierre: layer(0.16, 0.46, 0.14, (k) => {
    const [hp, lock] = [high(), modes(980 * k.dice(0.95, 1.05), [[1, 1, 0.018], [2.3, 0.7, 0.012], [3.9, 0.4, 0.01]], k)];
    return (t, n) => lock(t) + hp(n()) * env(t, 0.0003, 0.006) + sweep(t, 210, 110, 40) * env(t, 0.0005, 0.02) * 0.6;
  }),
  // El Oni: una octava por debajo del oso, con la quinta encima y un coro de metal que se abre detrás.
  rugidoOni: layer(2.7, 1.2, 0.5, (k) => {
    const lift = k.dice(0.95, 1.06);
    const pitch = (t: number): number => (34 + 17 * Math.min(1, t / 0.5) - 14 * Math.min(1, Math.max(0, t - 1.1))) * lift;
    const [a, b, mouth, air] = [throat(k, pitch, 5), throat(k, (t) => pitch(t) * 1.5, 4), k.low(), k.low()];
    return (t, n) => {
      const open = Math.min(1, t / 0.3) ** 1.5 * Math.exp(-Math.max(0, t - 1.2) / 0.42);
      const y = mouth(240 + 900 * Math.sin(Math.PI * Math.min(1, t / 2)) ** 1.5, a(t, n) + b(t, n) * 0.6);
      const choir = (Math.sin(TAU * 293.7 * t) + Math.sin(TAU * 311 * t) * 0.8 + Math.sin(TAU * 440 * t) * 0.5) * Math.min(1, t / 1.1) ** 2;
      return Math.tanh((y * 2.6 + air(1300, n()) * 0.6) * 1.2) * open + choir * open * 0.09;
    };
  }, { rate: 24000 }),

  // --- De todos. Pasos: lo que se pisa.
  pasoPiedra: layer(0.1, 0.12, 0.05, (k) => {
    const [lp, clack] = [k.low(), modes(820 * k.dice(0.85, 1.15), [[1, 1, 0.006], [1.9, 0.5, 0.004]], k)];
    return (t, n) => lp(2100, n()) * env(t, 0.001, 0.014) * 1.7 + clack(t) * 0.35 + sweep(t, 150, 80, 40) * env(t, 0.001, 0.018) * 0.6;
  }),
  pasoRoca: layer(0.2, 0.13, 0.04, (k) => {
    const [lp, grit] = [k.low(), taps(8, 0, 0.12, 0.007, k)];
    return (t, n) => lp(4200, n()) * grit(t) * 1.4 + sweep(t, 130, 70, 40) * env(t, 0.001, 0.02) * 0.6;
  }),
  pasoMadera: layer(0.16, 0.15, 0.05, (k) => {
    const [plank, lp] = [modes(196 * k.dice(0.88, 1.12), [[1, 1, 0.034], [2.4, 0.6, 0.02], [4.3, 0.3, 0.01]], k), k.low()];
    return (t, n) => plank(t) + lp(1500, n()) * env(t, 0.001, 0.012);
  }),
  pasoTeja: layer(0.17, 0.12, 0.06, (k) => {
    const [tile, loose, at] = [modes(1050 * k.dice(0.9, 1.1), [[1, 1, 0.02], [1.6, 0.7, 0.015], [2.9, 0.4, 0.008]], k), modes(1320 * k.dice(0.9, 1.1), [[1, 1, 0.014], [1.7, 0.5, 0.01]], k), k.dice(0.035, 0.06)];
    return (t, n) => tile(t) + (t > at ? loose(t - at) * 0.5 : 0) + n() * env(t, 0.0005, 0.004) * 0.4;
  }),
  pasoBronce: layer(0.34, 0.12, 0.16, (k) => {
    const ring = bell(392 * k.dice(0.92, 1.08), 0.06);
    return (t, n) => ring(t) + n() * env(t, 0.0005, 0.005) * 0.3;
  }),
  pasoCera: layer(0.22, 0.17, 0.03, (k) => {
    const [lp, pull] = [k.low(), k.dice(0.09, 0.12)];
    return (t, n) => {
      const suck = Math.max(0, t - pull);
      return lp(750, n()) * env(t, 0.006, 0.034) * 2.4 + (suck > 0 ? Math.sin(TAU * (190 + 2600 * suck) * suck) * env(suck, 0.004, 0.016) * 0.6 : 0);
    };
  }),
  esquiva: layer(0.32, 0.36, 0.05, (k) => {
    const [a, b, flap] = [k.low(), k.low(), k.dice(26, 38)];
    return (t, n) => {
      const y = a(5200 * Math.exp(-t * 9) + 350, n());
      return (y - b(200, y)) * env(t, 0.014, 0.075) * (1 + 0.35 * Math.sin(TAU * flap * t)) * 2.2;
    };
  }),
  // Parar en el instante justo: choque, campana limpia y una quinta que se abre.
  parada: layer(1.9, 0.92, 0.5, (k) => {
    const f = 587.3 * k.dice(0.995, 1.005);
    const [a, b, c, hp] = [bell(f, 0.42), bell(f * 1.5, 0.3), modes(3520, [[1, 1, 0.12], [1.5, 0.5, 0.08]], k), high()];
    return (t, n) => Math.tanh((a(t) + b(t) * 0.7 + c(t) * 0.12 + hp(n()) * env(t, 0.0003, 0.014) * 1.1 + sweep(t, 230, 48, 22) * env(t, 0.001, 0.13) * 1.1) * 1.3);
  }),
  // El tiempo se abre: aire que se va hacia atrás y una campana lejana.
  esquivaPerfecta: layer(1.6, 0.5, 0.6, (k) => {
    const [ring, a, b] = [bell(659.3 * k.dice(0.995, 1.005), 0.4), k.low(), k.low()];
    return (t, n) => {
      const y = a(400 + 5200 * Math.exp(-t * 4), n());
      return ring(t) * 0.55 + (y - b(300, y)) * env(t, 0.02, 0.22) * 0.8 + sweep(t, 880, 147, 3) * env(t, 0.01, 0.35) * 0.32;
    };
  }),
  // Que te den: hueso y aire que se escapa. Nada de metal, para que no se confunda con dar.
  herida: layer(0.42, 0.72, 0.08, (k) => {
    const [lp, mouth] = [k.low(), k.low()];
    return (t, n) => {
      const x = n();
      return Math.tanh((sweep(t, 165, 54, 18) * env(t, 0.001, 0.1) * 1.2 + lp(1200, x) * env(t, 0.0008, 0.035) * 2 + mouth(700, x) * env(Math.max(0, t - 0.05), 0.02, 0.07) * 0.9) * 1.4);
    };
  }),
  heridaHonda: layer(0.95, 0.95, 0.2, (k) => {
    const [lp, deep] = [k.low(), k.low()];
    return (t, n) => {
      const x = n();
      return Math.tanh((sweep(t, 150, 36, 11) * env(t, 0.001, 0.24) * 1.5 + lp(1000, x) * env(t, 0.0008, 0.06) * 2.2 + deep(140, x) * env(t, 0.02, 0.24) * 3) * 1.4) + Math.sin(TAU * 1480 * t) * env(t, 0.05, 0.22) * 0.05;
    };
  }),
  // Muertes: cada uno se va como lo que es.
  muerteCera: layer(0.85, 0.5, 0.2, (k) => {
    const [body, hiss, b] = [k.low(), k.low(), k.low()];
    const drops = [0.08, 0.16, 0.25, 0.38, 0.52].map((at) => [at * k.dice(0.85, 1.15), k.dice(150, 340)] as const);
    return (t, n) => {
      const x = n();
      const y = hiss(5000, x);
      let s = body(700, x) * env(t, 0.004, 0.09) * 2.4 + (y - b(1800, y)) * env(t, 0.05, 0.16) * 0.7 + sweep(t, 140, 48, 12) * env(t, 0.001, 0.1);
      for (const [at, f] of drops) if (t > at) s += Math.sin(TAU * (f + 1300 * (t - at)) * (t - at)) * env(t - at, 0.003, 0.022) * 0.4;
      return s;
    };
  }),
  muerteBronce: layer(1.4, 0.5, 0.4, (k) => {
    const [crack, hp, bits] = [bell(233 * k.dice(0.95, 1.05), 0.2), high(), Array.from({ length: 5 }, (_, i) => [0.09 + i * k.dice(0.09, 0.13), modes(k.dice(700, 1900), [[1, 1, 0.05], [1.62, 0.6, 0.035]], k)] as const)];
    return (t, n) => {
      // La campana se raja: el tono se cae mientras suena.
      let s = crack(t * (1 - 0.06 * Math.min(1, t * 3))) + hp(n()) * env(t, 0.0004, 0.05) * 0.6 + sweep(t, 150, 44, 14) * env(t, 0.001, 0.11) * 0.8;
      for (const [at, m] of bits) if (t > at) s += m(t - at) * 0.28;
      return s;
    };
  }),
  muerteTela: layer(0.8, 0.5, 0.16, (k) => {
    const [a, b, f] = [k.low(), k.low(), k.dice(17, 26)];
    return (t, n) => {
      const y = a(3400 * Math.exp(-t * 3) + 300, n());
      return (y - b(180, y)) * env(t, 0.006, 0.2) * (0.45 + 0.55 * Math.abs(Math.sin(TAU * f * (t - 0.4 * t * t)))) * 2.2 + sweep(t, 150, 50, 14) * env(t, 0.001, 0.08) * 0.8;
    };
  }),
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
