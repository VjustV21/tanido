import { describe, expect, it } from 'vitest';
import { REGION_IDS } from '../src/sim/level';
import { BOSS, HIVE, LAYERS, MOTHER, REGION_SCORES, STEPS, STEPS_PER_BAR, chordAt, hitNote, mix, notesAt, WALK } from '../src/audio/score';
import { DEFAULT_BINDINGS, mergeBindings } from '../src/input/bindings';
import { CLIPS, STANCE, sampleClip } from '../src/render/anim/pose';
import { PLAYED, degree, longNote, phraseOf, ringingPhrase } from '../src/audio/phrases';
import { GUN_CLIPS, KATANA_CLIPS } from '../src/render/characters/ina/clips';
import { MANOS_CLIPS, PALA_CLIPS } from '../src/render/characters/pano/clips';
import { BAR_CLIPS, WHEAT_CLIPS } from '../src/render/characters/mario/clips';
import { HORN_CLIPS, SWORD_CLIPS } from '../src/render/characters/yugen/clips';
import { WHIP_CLIPS } from '../src/render/whips/clips';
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

describe('paseo y duelo', () => {
  const bars = Array.from({ length: 600 }, (_, i) => i);
  it('el duelo usa las siete capas; el paseo, una sola', () => {
    for (const id of REGION_IDS) {
      const { walk, duel } = REGION_SCORES[id]!;
      expect(new Set(bars.flatMap((i) => duel.notesAt(i).map((n) => n.layer))).size).toBe(LAYERS);
      expect(new Set(bars.flatMap((i) => walk.notesAt(i).map((n) => n.layer)))).toEqual(new Set([0]));
    }
  });
  it('se repiten sin fin y afinan los golpes en su propio acorde', () => {
    for (const score of [BOSS, WALK, HIVE, MOTHER]) {
      for (const i of bars) {
        const chord = score.chordAt(i).map((n) => ((n % 12) + 12) % 12);
        for (let n = 0; n < 8; n++) expect(chord).toContain(((score.hitNote(i, n) % 12) + 12) % 12);
        for (const n of score.notesAt(i)) expect(n.gain > 0 && n.gain <= 1 && Number.isFinite(n.semi)).toBe(true);
      }
      const loop = bars.slice(1).find((k) => bars.slice(0, 200).every((i) => JSON.stringify(score.notesAt(i)) === JSON.stringify(score.notesAt(i + k))));
      expect(loop).toBeGreaterThan(0);
    }
  });
});

describe('frases del saxofón', () => {
  it('cada ataque de Vigilia tiene la suya, menos la nota larga, que se elige al sostenerla', () => {
    const own = Object.values(ATTACKS).filter((a) => a.weapon === 'vigilia' && !a.sustain).map((a) => a.id);
    expect([...PLAYED].sort()).toEqual(own.sort());
  });
  it('caen en el acorde que suena, se pueden tocar y ninguna tapa el contacto', () => {
    let seed = 1;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let bar = 0; bar < STEPS / STEPS_PER_BAR; bar++) {
      const chord = chordAt(bar * STEPS_PER_BAR);
      const inChord = (m: number): boolean => chord.some((n) => (57 + n - m) % 12 === 0);
      for (const id of PLAYED) for (let rank = 0; rank <= 5; rank++) for (let k = 0; k < 4; k++) {
        const notes = phraseOf(id, chord, rank, rnd);
        // Con la apoyatura y la respuesta, la frase crece; el contacto sigue en su sitio.
        expect(notes.some((n) => Math.abs(n.at) < 0.026), id).toBe(true);
        expect(notes.length, id).toBeLessThan(11);
        for (const n of notes) {
          expect(inChord(n.midi), `${id} ${n.midi}`).toBe(true);
          expect(n.midi).toBeGreaterThanOrEqual(44);
          expect(n.midi).toBeLessThanOrEqual(82);
        }
      }
      const next = chordAt((bar + 1) * STEPS_PER_BAR);
      expect(inChord(longNote(chord, next))).toBe(true);
    }
  });
  it('con más Resonancia, frases más ricas', () => {
    let seed = 5;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const mean = (rank: number): number => Array.from({ length: 200 }, (_, i) => phraseOf(`v${(i % 3) + 1}`, [0, 3, 7], rank, rnd).length).reduce((a, b) => a + b, 0) / 200;
    expect(mean(3)).toBeGreaterThan(mean(1) + 1);
    expect(mean(5)).toBeGreaterThan(mean(3) + 0.8);
  });
  it('el Repique toca sobre los acordes que vendrán y cabe en sus ocho segundos', () => {
    const at = (s: number): readonly number[] => chordAt(Math.floor(s / (60 / 126 / 4)));
    const notes = ringingPhrase(at, 0);
    for (const n of notes) expect([0, 1, 2, 3, 4, 5, 6].some((d) => degree(at(n.at + 0.02), d) === n.midi)).toBe(true);
    const last = notes[notes.length - 1]!;
    expect(last.at + last.len).toBeLessThan(8);
  });
});

describe('presentación completa', () => {
  it('cada ataque de cada arma tiene su animación', () => {
    const clips = { badajo: CLIPS, cuerdas: WHIP_CLIPS, meridiana: SWORD_CLIPS, vigilia: HORN_CLIPS, barra: BAR_CLIPS, trigo: WHEAT_CLIPS, pala: PALA_CLIPS, manos: MANOS_CLIPS, penultima: KATANA_CLIPS, ultima: GUN_CLIPS };
    for (const [id, a] of Object.entries(ATTACKS)) expect(clips[a.weapon][id], id).toBeDefined();
  });
  it('mientras Yugen ataca con Vigilia, la boquilla está en la boca en el contacto', () => {
    for (const [id, c] of Object.entries(HORN_CLIPS)) {
      const pose = { ...STANCE };
      sampleClip(c, 1, pose);
      expect(pose.horn, id).toBe(2);
    }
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
