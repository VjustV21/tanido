import { Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SOUNDS, render } from '../src/audio/synth';
import { Rng } from '../src/core/rng';
import { BURPS, MarioLounge } from '../src/render/characters/mario/lounge';
import { MARIO_LOOK } from '../src/render/characters/mario/look';
import { BURP, MarioRig } from '../src/render/characters/mario/rig';
import { NO_INPUT } from '../src/input/actions';
import { Driver, FLAT } from './helpers';

async function room() {
  const d = await Driver.create(FLAT, 7, 'mario');
  const scene = new Scene();
  const rig = new MarioRig(scene);
  rig.present(MARIO_LOOK.rest, 0.28);
  const rng = new Rng(5);
  const said: { at: number; sound: string }[] = [];
  let clock = 0;
  const lounge = new MarioLounge(scene, rig, (sound) => said.push({ at: clock, sound }), () => rng.next());
  const p = d.sim.player;
  p.respawnAt(0, 0.02, 0, 0);
  p.weapon = 'barra';
  const step = (n: number, free = true, input = NO_INPUT): void => {
    for (let i = 0; i < n; i++) {
      d.sim.step(input);
      clock += 1 / 60;
      rig.update(p, 1, 1 / 60, [], new Map<number, Vector3>());
      lounge.update(p, 1 / 60, free);
    }
  };
  return { d, p, rig, lounge, said, step };
}

describe('Mario en los menús', () => {
  it('eructa cada 20-40 s, nunca dos veces seguidas igual, y usa los cuatro', async () => {
    const { said, step } = await room();
    step(60 * 600);
    expect(said.length).toBeGreaterThan(12);
    const gaps = said.slice(1).map((s, i) => s.at - said[i]!.at);
    // De un sonido al siguiente cuenta también lo que tarda en terminar.
    for (const g of gaps) expect(g).toBeGreaterThanOrEqual(20);
    for (const g of gaps) expect(g).toBeLessThanOrEqual(40 + BURP.end + 0.1);
    expect(new Set(gaps.map((g) => Math.round(g))).size).toBeGreaterThan(5);
    said.slice(1).forEach((s, i) => expect(s.sound).not.toBe(said[i]!.sound));
    expect(new Set(said.map((s) => s.sound)).size).toBe(BURPS.length);
  });

  it('se hincha, suena, y el gato se despierta después y se vuelve a dormir', async () => {
    const { said, step, rig, lounge } = await room();
    while (rig.swell < 0.02) step(1);
    expect(said.length).toBe(0);
    expect(lounge.awake).toBe(0);
    let top = 0;
    while (!said.length) {
      step(1);
      top = Math.max(top, rig.swell);
    }
    expect(top).toBeGreaterThan(0.9);
    expect(lounge.awake).toBeLessThan(0.05);
    step(40);
    expect(lounge.awake).toBeGreaterThan(0.95);
    step(60 * 6);
    expect(rig.swell).toBeLessThan(0.01);
    expect(lounge.awake).toBeLessThan(0.1);
  });

  it('si está ocupado espera, y si lo interrumpen se calla', async () => {
    const { said, step, rig } = await room();
    step(60 * 60, false);
    expect(said.length).toBe(0);
    step(20);
    expect(rig.swell).toBeGreaterThan(0);
    step(30, false);
    expect(rig.swell).toBeLessThan(0.02);
    expect(said.length).toBe(0);
  });

  it('el gato lo sigue cuando cambia de sitio y se vuelve a tumbar a su lado', async () => {
    const { p, lounge, step } = await room();
    step(5);
    const near = (): number => Math.hypot(lounge.at.x - p.pos.x, lounge.at.z - p.pos.z);
    const from = near();
    step(90, true, { ...NO_INPUT, mz: 0.4 });
    expect(p.pos.z).toBeGreaterThan(1.5);
    step(240);
    expect(near()).toBeCloseTo(from, 0);
    expect(near()).toBeGreaterThan(0.45);
    expect(lounge.up).toBe(0);
  });

  it('los cuatro eructos suenan, duran lo suyo y son distintos', () => {
    const all = BURPS.map((b) => render(SOUNDS[b], 24000, 3));
    for (const a of all) {
      expect(a.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.001)).toBe(true);
      expect(Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length)).toBeGreaterThan(0.05);
    }
    expect(new Set(all.map((a) => a.length)).size).toBe(BURPS.length);
    // Caben entre que empieza a salir y que se queda tan ancho.
    for (const b of BURPS) expect(SOUNDS[b].length).toBeLessThan(BURP.end - BURP.out);
  });

  it('el de verdad es más largo, más fuerte y más grave que todos ellos, y resuena', () => {
    const rate = 24000;
    const power = (a: Float32Array): number => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
    /** Parte de la energía por debajo de unos 120 Hz. */
    const low = (a: Float32Array): number => {
      let y = 0;
      let e = 0;
      for (const v of a) e += (y += (v - y) * 0.031) ** 2;
      return e / a.reduce((s, v) => s + v * v, 0);
    };
    const big = render(SOUNDS.eructazo, rate, 3);
    expect(big.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.001)).toBe(true);
    const body = big.slice(0, rate * 1.5);
    for (const b of BURPS) {
      const other = render(SOUNDS[b], rate, 3);
      expect(SOUNDS.eructazo.length).toBeGreaterThan(SOUNDS[b].length * 1.8);
      expect(power(body) * SOUNDS.eructazo.gain).toBeGreaterThan(power(other) * SOUNDS[b].gain * 1.4);
      expect(low(body)).toBeGreaterThan(low(other));
    }
    // Después de callarse sigue el eco, cada vez más flojo.
    const tail = [1.9, 2.3, 2.7].map((t) => power(big.slice(rate * t, rate * (t + 0.15))));
    expect(tail[0]!).toBeGreaterThan(0.01);
    expect(tail[2]!).toBeLessThan(tail[0]!);
  });
});
