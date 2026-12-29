import { describe, expect, it } from 'vitest';
import { CAST } from '../src/characters';
import { CHARACTERS, CHARACTER_IDS } from '../src/sim/characters';
import { Repeater, ROSTER, Roster } from '../src/ui/roster';

const DT = 1 / 60;
const settle = (r: Roster, dt = DT, each = (): void => {}): number => {
  for (let n = 1; n < 200; n++) {
    const done = r.update(dt);
    each();
    if (done) return n;
  }
  throw new Error('no para');
};
/** Las que se ven, de arriba abajo. */
const shown = (r: Roster): number[] => Array.from({ length: r.size }, (_, i) => i).filter((i) => r.row(i) > -1 && r.row(i) < r.rows);

describe('Lista de caras', () => {
  it('todos los personajes de los datos salen en la lista, en su orden, y se puede llegar a cada uno', () => {
    expect(CHARACTER_IDS.map((id) => CHARACTERS[id].name)).toEqual(['La Tañedora', 'Yugen', 'Mario', 'Pano', 'Ina']);
    expect(CHARACTER_IDS).toEqual(Object.keys(CHARACTERS));
    // Cada uno con la ficha de la que salen cara, nombre, color y equipo.
    for (const id of CHARACTER_IDS) {
      expect(CAST[id].def).toBe(CHARACTERS[id]);
      expect([CAST[id].accent.base.length, CAST[id].portrait.tugs.length > 0, CAST[id].def.weapons.length], id).toEqual([7, true, 2]);
    }
    const r = new Roster(CHARACTER_IDS.length);
    r.set(0);
    const [met, seen] = [new Set([CHARACTER_IDS[r.index]]), new Set(shown(r))];
    while (r.step(1)) {
      settle(r);
      met.add(CHARACTER_IDS[r.index]);
      shown(r).forEach((i) => seen.add(i));
      expect(shown(r)).toContain(r.index);
    }
    expect([...met]).toEqual(CHARACTER_IDS);
    expect(seen.size).toBe(CHARACTER_IDS.length);
  });

  it('el marcador baja por las cuatro; a la quinta corre la lista, y al subir, al revés', () => {
    const r = new Roster(6);
    r.set(0);
    const trip = (d: 1 | -1): string[] => Array.from({ length: 6 }, () => (r.step(d) && settle(r), `${r.index}:${shown(r).join('')}${r.above ? '↑' : ''}${r.below ? '↓' : ''}`));
    expect(trip(1)).toEqual(['1:0123↓', '2:0123↓', '3:0123↓', '4:1234↑↓', '5:2345↑', '5:2345↑']);
    expect(trip(-1)).toEqual(['4:2345↑', '3:2345↑', '2:2345↑', '1:1234↑↓', '0:0123↓', '0:0123↓']);
  });

  it('en los extremos no hace nada: ni se mueve ni da la vuelta', () => {
    const r = new Roster(5);
    r.set(0);
    expect([r.step(-1), r.moving, r.index]).toEqual([0, false, 0]);
    expect([r.step(9), r.index]).toEqual([4, 4]);
    settle(r);
    expect([r.step(1), r.moving, r.index, r.below]).toEqual([0, false, 4, false]);
  });

  it('una pulsación, 0,2 s y un rebote leve; igual a 30, 60 y 144 cuadros', () => {
    const r = new Roster(5);
    r.set(0);
    r.step(1);
    let over = 0;
    expect(settle(r, DT, () => (over = Math.max(over, -r.away(1)))) * DT).toBeCloseTo(0.2, 5);
    expect(over).toBeGreaterThan(0.015);
    expect(over).toBeLessThan(0.08);
    for (const hz of [30, 60, 144]) {
      r.set(0);
      r.step(4);
      expect(settle(r, 1 / hz) / hz).toBeLessThan(0.3);
      expect([r.away(4), r.row(4)]).toEqual([0, 3]);
    }
  });

  it('con pocas no hay ventana que mover, y al abrir se ve al último usado', () => {
    for (const n of [1, 2, 4]) {
      const r = new Roster(n);
      r.set(n - 1);
      expect([r.top, r.above, r.below, shown(r).length]).toEqual([0, false, false, n]);
    }
    const r = new Roster(9);
    r.set(7);
    expect(shown(r)).toEqual([4, 5, 6, 7]);
    r.set(1);
    expect(shown(r)).toEqual([0, 1, 2, 3]);
  });

  it('no pierde ni una pulsación, vayan como vayan', () => {
    const r = new Roster(5);
    r.set(0);
    let at = 0;
    for (let i = 0; i < 500; i++) {
      const d = (i * 7) % 11 < 6 ? 1 : -1;
      at = Math.min(4, Math.max(0, at + d));
      r.step(d);
      expect(r.index).toBe(at);
      if (i % 3 === 0) r.update(DT);
    }
    settle(r);
    expect(shown(r).length).toBe(4);
  });

  it('al mantener espera 0,35 s y avanza una cada 0,12 s', () => {
    const r = new Repeater();
    const at: number[] = [];
    r.update(1, DT);
    for (let f = 1; f <= 120; f++) for (let n = r.update(1, DT); n--; ) at.push(f * DT);
    expect(at[0]).toBeGreaterThanOrEqual(ROSTER.wait - 1e-6);
    expect(at[0]).toBeLessThan(ROSTER.wait + DT);
    expect((at.at(-1)! - at[0]!) / (at.length - 1)).toBeCloseTo(ROSTER.every, 2);
    // Cambiar de sentido o soltar vuelve a esperar.
    expect(r.update(-1, DT) + r.update(-1, 0.3)).toBe(0);
    expect(r.update(0, DT) + r.update(-1, DT) + r.update(-1, 0.3)).toBe(0);
  });
});
