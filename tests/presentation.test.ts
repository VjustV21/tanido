import { describe, expect, it } from 'vitest';
import { LAYERS, STEPS, hitNote, mix, notesAt } from '../src/audio/score';
import { DEFAULT_BINDINGS, mergeBindings } from '../src/input/bindings';
import { CLIPS } from '../src/render/anim/pose';
import { WHIP_CLIPS } from '../src/render/anim/whipClips';
import { ATTACKS } from '../src/sim/combat/arsenal';
import { reachOf } from '../src/sim/combat/types';

const all = Array.from({ length: STEPS }, (_, i) => notesAt(i)).flat();

describe('música por capas', () => {
  it('las siete capas tienen algo que decir', () => {
    for (let l = 0; l < LAYERS; l++) expect(all.filter((n) => n.layer === l).length, `capa ${l}`).toBeGreaterThan(7);
  });
  it('todo lo afinado cae en la escala: cualquier capa puede entrar cuando quiera', () => {
    // La menor, con el Si bemol de paso y el Sol sostenido que empuja a volver.
    const scale = new Set([0, 1, 2, 3, 5, 7, 8, 10, 11]);
    for (const n of all.filter((x) => !['bombo', 'parche', 'chapa'].includes(x.voice))) expect(scale.has(((n.semi % 12) + 12) % 12), `${n.voice} ${n.semi}`).toBe(true);
    for (let s = 0; s < STEPS; s++) for (let k = 0; k < 8; k++) expect(scale.has(((hitNote(s, k) % 12) + 12) % 12)).toBe(true);
  });
  it('cada rango añade una capa y nunca quita; el Repique las abre todas', () => {
    let last = 0;
    for (let r = 0; r <= 5; r++) {
      const n = mix(r, true, false).reduce((a, b) => a + b, 0);
      expect(n).toBe(last + 1);
      last = n;
    }
    expect(mix(0, true, true).every(Boolean)).toBe(true);
    expect(mix(0, false, false).some(Boolean)).toBe(false);
  });
});

describe('presentación completa', () => {
  it('cada ataque de cada arma tiene su animación', () => {
    for (const [id, a] of Object.entries(ATTACKS)) expect((a.weapon === 'badajo' ? CLIPS : WHIP_CLIPS)[id], id).toBeDefined();
  });
  it('las Cuerdas llegan más lejos que el Badajo', () => {
    for (const [a, b] of [['c1', 'l1'], ['c4', 'l4'], ['ch1', 'h1'], ['claunch', 'launcher'], ['ca1', 'a1']] as const) expect(reachOf(ATTACKS[a]!)).toBeGreaterThan(reachOf(ATTACKS[b]!) + 0.8);
  });
  it('unas teclas guardadas antes de las Cuerdas no chocan con las nuevas', () => {
    const old = structuredClone(DEFAULT_BINDINGS) as Partial<typeof DEFAULT_BINDINGS>;
    for (const c of ['swap', 'hook', 'burst'] as const) delete old[c];
    old.light = { key: 'KeyR', pad: 7 };
    const b = mergeBindings(old);
    expect(b.light.key).toBe('KeyR');
    expect(b.swap.key).not.toBe('KeyR');
    const all = Object.values(b);
    expect(new Set(all.map((k) => k.key)).size).toBe(all.length);
    const pads = all.map((k) => k.pad).filter((p) => p >= 0);
    expect(new Set(pads).size).toBe(pads.length);
  });
  it('ninguna tecla ni botón de fábrica se repite', () => {
    const keys = Object.values(DEFAULT_BINDINGS);
    expect(new Set(keys.map((k) => k.key)).size).toBe(keys.length);
    const pads = keys.map((k) => k.pad).filter((p) => p >= 0);
    expect(new Set(pads).size).toBe(pads.length);
  });
});
