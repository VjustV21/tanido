import { describe, expect, it } from 'vitest';
import { CAROUSEL, Carousel, Repeater } from '../src/ui/carousel';

const DT = 1 / 60;
/** Cuadros hasta encajar, y lo más que se pasó. */
const settle = (c: Carousel, dt = DT): { n: number; over: number } => {
  const [i] = [c.index];
  let over = 0;
  let side = 0;
  for (let n = 1; n < 200; n++) {
    side ||= Math.sign(c.offset(i));
    const done = c.update(dt);
    over = Math.max(over, -side * c.offset(i));
    if (done) return { n, over };
  }
  throw new Error('no para');
};

describe('Lista de caras', () => {
  it('una pulsación, una cara: 0,2 s, con un rebote leve y sin quedarse a medias', () => {
    const c = new Carousel(5);
    c.set(0);
    c.step(1);
    expect(c.index).toBe(1);
    const { n, over } = settle(c);
    expect(n * DT).toBeCloseTo(0.2, 5);
    expect(over).toBeGreaterThan(0.015);
    expect(over).toBeLessThan(0.08);
    expect(c.offset(1)).toBe(0);
  });

  it('es circular en los dos sentidos, con cualquier número de caras', () => {
    for (const size of [1, 2, 3, 5, 6, 12]) for (const d of [1, -1]) {
      const c = new Carousel(size);
      c.set(0);
      for (let i = 1; i <= size * 2 + 1; i++) {
        c.step(d);
        settle(c);
        expect(c.index).toBe((((i * d) % size) + size) % size);
        const at = Array.from({ length: size }, (_, k) => c.offset(k)).sort((a, b) => a - b);
        at.slice(1).forEach((v, k) => expect(v - at[k]!).toBeCloseTo(1, 6));
      }
    }
  });

  it('en ningún cuadro hay saltos ni huecos: siempre cinco seguidas, aunque se machaque', () => {
    const c = new Carousel(7);
    c.set(3);
    let was = Array.from({ length: 7 }, (_, i) => c.offset(i));
    for (let f = 0; f < 600; f++) {
      if (f % 7 === 0) c.step(f % 21 ? 1 : -1);
      c.update(DT);
      const now = was.map((_, i) => c.offset(i));
      const seen = now.filter((v) => Math.abs(v) < 2.5).sort((a, b) => a - b);
      expect(seen.length).toBeGreaterThanOrEqual(4);
      seen.slice(1).forEach((v, k) => expect(v - seen[k]!).toBeCloseTo(1, 6));
      // Ninguna a la vista se teletransporta: a lo sumo, media cara por cuadro.
      now.forEach((v, i) => Math.abs(v) < 2 && Math.abs(was[i]!) < 2 && expect(Math.abs(v - was[i]!)).toBeLessThan(0.51));
      was = now;
    }
  });

  it('no pierde ni una pulsación, vayan como vayan', () => {
    const c = new Carousel(5);
    c.set(0);
    let sum = 0;
    for (let i = 0; i < 500; i++) {
      const d = (i * 7) % 5 < 3 ? 1 : -1;
      c.step(d);
      sum += d;
      expect(c.index).toBe(((sum % 5) + 5) % 5);
      if (i % 3 === 0) c.update(DT);
    }
    expect(settle(c).over).toBeLessThan(0.2);
    expect(c.moving).toBe(false);
  });

  it('va igual a 30, 60 y 144 cuadros, y un clic toma el camino corto', () => {
    for (const hz of [30, 60, 144]) {
      const c = new Carousel(5);
      c.step(2);
      expect(settle(c, 1 / hz).n / hz).toBeLessThan(0.27);
    }
    const c = new Carousel(5);
    c.set(4);
    expect([0, 1, 2, 3, 4].map((i) => c.way(i))).toEqual([1, 2, -2, -1, 0]);
  });

  it('al mantener espera 0,35 s y avanza una cada 0,12 s', () => {
    const r = new Repeater();
    const at: number[] = [];
    r.update(1, DT);
    for (let f = 1; f <= 120; f++) for (let n = r.update(1, DT); n--; ) at.push(f * DT);
    expect(at[0]).toBeGreaterThanOrEqual(CAROUSEL.wait - 1e-6);
    expect(at[0]).toBeLessThan(CAROUSEL.wait + DT);
    expect((at.at(-1)! - at[0]!) / (at.length - 1)).toBeCloseTo(CAROUSEL.every, 2);
    // Cambiar de sentido o soltar vuelve a esperar.
    expect(r.update(-1, DT) + r.update(-1, 0.3)).toBe(0);
    expect(r.update(0, DT) + r.update(-1, DT) + r.update(-1, 0.3)).toBe(0);
  });
});
