import { describe, expect, it } from 'vitest';
import { Pace } from '../src/render/pace';

/** Cuadros de `ms` durante `seconds`; devuelve los escalones por los que pasa. */
function run(p: Pace, ms: number, seconds: number, most = 4): number[] {
  const seen: number[] = [];
  for (let t = 0; t < seconds * 1000; t += ms) if (p.tick(ms, most)) seen.push(p.level);
  return seen;
}

describe('ajuste automático de la calidad', () => {
  it('a 60 por segundo no toca nada, y un tirón suelto tampoco', () => {
    const p = new Pace();
    expect(run(p, 16.7, 120)).toEqual([]);
    expect(p.tick(9000, 4)).toBe(false);
    expect(run(p, 16.7, 10)).toEqual([]);
  });

  it('si va corto baja de uno en uno hasta el último, también cuando va muy corto', () => {
    for (const ms of [22, 33, 90, 140]) {
      const p = new Pace();
      expect(run(p, ms, 20), `${ms} ms`).toEqual([1, 2, 3, 4]);
    }
  });

  it('si luego va sobrado recupera lo perdido', () => {
    const p = new Pace();
    run(p, 33, 4);
    expect(p.level).toBe(2);
    expect(run(p, 16.7, 60)).toEqual([1, 0]);
  });

  it('si no puede con más, cada vez tarda más en volver a probar', () => {
    const p = new Pace();
    let changes = 0;
    // Este equipo solo va bien con un escalón menos.
    for (let t = 0; t < 600_000; ) {
      const ms = p.level === 0 ? 24 : 16.7;
      if (p.tick(ms, 4)) changes++;
      t += ms;
    }
    expect(changes).toBeLessThan(12);
    expect(p.level).toBe(1);
  });
});
