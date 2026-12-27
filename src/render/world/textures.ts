import { DataArrayTexture, DataTexture, EquirectangularReflectionMapping, FloatType, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping, type Color } from 'three';
import { Rng } from '../../core/rng';
import type { WorldLook } from './looks';

const N = 256;
type Field = (u: number, v: number) => number;
const mod = (a: number, n: number): number => ((a % n) + n) % n;
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Ruido de valor que casa por los bordes: `fx` y `fy` son celdas enteras. */
function noise(rng: Rng, fx: number, fy = fx): Field {
  const g = Float32Array.from({ length: fx * fy }, () => rng.next());
  return (u, v) => {
    const [x, y] = [u * fx, v * fy];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [a, b] = [smooth(0, 1, x - i), smooth(0, 1, y - j)];
    const at = (p: number, q: number): number => g[mod(q, fy) * fx + mod(p, fx)]!;
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}
function fbm(rng: Rng, fx: number, fy = fx, octaves = 4): Field {
  const f = Array.from({ length: octaves }, (_, k) => noise(rng, fx << k, fy << k));
  return (u, v) => f.reduce((s, n, k) => s + n(u, v) / 2 ** (k + 1), 0) / (1 - 0.5 ** octaves);
}
/** Celdas: distancia al punto más cercano y a la frontera entre dos. */
function cells(rng: Rng, n: number): (u: number, v: number) => [near: number, border: number] {
  const p = Array.from({ length: n * n }, () => [rng.next(), rng.next()] as const);
  return (u, v) => {
    const [i, j] = [Math.floor(u * n), Math.floor(v * n)];
    let [a, b] = [9, 9];
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
      const q = p[mod(j + y, n) * n + mod(i + x, n)]!;
      const d = Math.hypot(i + x + q[0] - u * n, j + y + q[1] - v * n);
      if (d < a) [a, b] = [d, a];
      else if (d < b) b = d;
    }
    return [a, b - a];
  };
}

/** Cada material: altura (0..1), aspereza y cuánto relieve se ve. */
function recipes(): { height: Field; rough: (h: number) => number; bump: number }[] {
  const r = new Rng(404);
  const [s1, s2, crack] = [fbm(r, 4, 4, 5), noise(r, 3), cells(r, 6)];
  const [e1, pebble] = [fbm(r, 8, 8, 4), cells(r, 11)];
  // Tuerce las celdas: sin esto se ven panales.
  const [wx, wy] = [fbm(r, 5, 5, 3), fbm(r, 5, 5, 3)];
  const warp = (f: ReturnType<typeof cells>, k: number, u: number, v: number) => f(mod(u + (wx(u, v) - 0.5) * k, 1), mod(v + (wy(u, v) - 0.5) * k, 1));
  const [b1, dent] = [fbm(r, 6, 6, 4), cells(r, 9)];
  const [w1, w2] = [fbm(r, 24, 2, 3), noise(r, 5, 1)];
  const [fold, run] = [fbm(r, 3, 3, 4), fbm(r, 9, 2, 3)];
  return [
    // Piedra: grano, desconchones y grietas finas que aparecen y se pierden.
    { height: (u, v) => 0.25 + s1(u, v) * 0.75 - (1 - smooth(0, 0.06, warp(crack, 0.22, u, v)[1])) * 0.26 * smooth(0.55, 0.75, s2(u, v)), rough: (h) => 0.95 - h * 0.28, bump: 5 },
    // Tierra: polvo con guijarros.
    { height: (u, v) => e1(u, v) * 0.8 + (1 - smooth(0.05, 0.4, warp(pebble, 0.16, u, v)[0])) * 0.2, rough: () => 0.97, bump: 4 },
    // Bronce: martillado; lo hundido guarda el óxido.
    { height: (u, v) => smooth(0, 0.75, dent(u, v)[0]) * 0.35 + b1(u, v) * 0.65, rough: (h) => 0.62 - h * 0.34, bump: 2.6 },
    // Madera: veta a lo alto.
    { height: (u, v) => 0.5 + 0.28 * Math.sin((u * 9 + w2(u, v) * 1.6) * Math.PI * 2) * 0.6 + (w1(u, v) - 0.5) * 0.8, rough: (h) => 0.92 - h * 0.2, bump: 3.2 },
    // Tela: hilos cruzados sobre arrugas anchas.
    { height: (u, v) => 0.25 + fold(u, v) * 0.5 + Math.max(Math.sin(u * Math.PI * 80) * Math.sign(Math.sin((u + v) * Math.PI * 40)), Math.sin(v * Math.PI * 80) * -Math.sign(Math.sin((u + v) * Math.PI * 40))) * 0.13, rough: () => 0.94, bump: 2.2 },
    // Cera: chorreones blandos.
    { height: (u, v) => 0.3 + run(u, v) * 0.6, rough: (h) => 0.6 - h * 0.2, bump: 3 },
  ];
}

let shared: DataArrayTexture | null = null;
/** Una sola textura para todo el mundo: normal (RG), aspereza (B) y altura (A), una capa por material. */
export function surfaceMaps(): DataArrayTexture {
  if (shared) return shared;
  const list = recipes();
  const data = new Uint8Array(N * N * 4 * list.length);
  list.forEach(({ height, rough, bump }, l) => {
    const h = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = Math.min(1, Math.max(0, height(x / N, y / N)));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const at = (i: number, j: number): number => h[mod(j, N) * N + mod(i, N)]!;
      const [dx, dy] = [(at(x - 1, y) - at(x + 1, y)) * bump, (at(x, y - 1) - at(x, y + 1)) * bump];
      const k = 1 / Math.hypot(dx, dy, 1);
      const o = (l * N * N + y * N + x) * 4;
      data.set([dx * k, dy * k].map((n) => Math.round((n * 0.5 + 0.5) * 255)), o);
      data[o + 2] = rough(at(x, y)) * 255;
      data[o + 3] = at(x, y) * 255;
    }
  });
  const t = new DataArrayTexture(data, N, N, list.length);
  t.format = RGBAFormat;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return (shared = t);
}

/** Entorno suave: cielo, horizonte, suelo y el resplandor de la Campana al norte. Three lo filtra por aspereza. */
export function environment({ sky, horizon, glow, ground }: WorldLook['env']): DataTexture {
  const [w, h] = [64, 32];
  const data = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const el = ((y + 0.5) / h - 0.5) * Math.PI;
    const a = ((x + 0.5) / w - 0.5) * Math.PI * 2;
    const up = Math.sin(el);
    // Norte es -Z: en una equirrectangular, a = atan(z, x).
    const north = Math.max(0, -Math.sin(a) * Math.cos(el));
    const mix = (k: keyof Color & ('r' | 'g' | 'b')): number => {
      const base = up > 0 ? horizon[k] + (sky[k] - horizon[k]) * smooth(0, 0.7, up) : horizon[k] + (ground[k] - horizon[k]) * smooth(0, 0.35, -up);
      return base + glow[k] * north ** 6 * 1.6 * smooth(-0.5, 0.05, up);
    };
    data.set([mix('r'), mix('g'), mix('b'), 1], (y * w + x) * 4);
  }
  const t = new DataTexture(data, w, h, RGBAFormat, FloatType);
  t.mapping = EquirectangularReflectionMapping;
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
