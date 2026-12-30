import { describe, expect, it } from 'vitest';
import { CHAPTER_SCORES } from '../src/audio/chapterScores';
import { LAYERS } from '../src/audio/score';
import { CAST } from '../src/characters';
import { CHAPTER_ITEMS } from '../src/extras/catalog';
import { PREMIOS } from '../src/sim/combat/premios';
import { CHAPTERS, CHAPTER_IDS, CHAPTER_SKILL, LEVELS, REGION_IDS, regionOf } from '../src/sim/level';
import { CHAPTER_TEXT } from '../src/textos';
import { moveList } from '../src/ui/moves';

/** Lo que tiene que cumplir cualquier capítulo de personaje. */
describe.each(CHAPTER_IDS)('capítulo %s', (id) => {
  const def = regionOf(id);
  const text = CHAPTER_TEXT[id];

  it('es una región aparte: ni es de la historia ni está en su camino', () => {
    expect(REGION_IDS as readonly string[]).not.toContain(id);
    expect(def.id).toBe(id);
    expect(CHAPTER_IDS.filter((o) => CHAPTERS[o] === CHAPTERS[id])).toEqual([id]);
  });
  it('todo lo que pide de texto está escrito, y todo lo escrito se usa', () => {
    const asked = new Set<string>([...(def.talks ?? []).map((t) => t.id), ...(def.says ?? []), ...Object.values(def.boss.talks ?? {})]);
    for (const t of asked) expect(text.talks[t]?.length, `falta la conversación «${t}»`).toBeGreaterThan(0);
    for (const t of Object.keys(text.talks)) expect(asked.has(t), `nadie usa la conversación «${t}»`).toBe(true);
    for (const lines of Object.values(text.talks)) {
      expect(lines.length).toBeLessThanOrEqual(6);
      for (const [who, line] of lines) {
        expect(who.length).toBeGreaterThan(0);
        expect(line.length, line).toBeLessThanOrEqual(130);
      }
    }
    for (const s of [text.title, text.hook, text.ending.title, text.ending.text, text.prize.move, text.prize.look]) expect(s.length).toBeGreaterThan(3);
    expect(LEVELS[id].name).toBe(text.title);
  });
  it('el jefe tiene dos fases', () => expect(def.boss.floors?.length ?? 0).toBeGreaterThan(0));
  it('premia con un movimiento y un aspecto, que no se venden', () => {
    const own = CHAPTER_ITEMS.filter((i) => i.won === id);
    expect(own.map((i) => i.who)).toEqual([CHAPTERS[id]]);
    const move = moveList(CAST[CHAPTERS[id]]).flatMap((g) => g.moves).filter((m) => m.won === id);
    expect(move).toHaveLength(1);
    expect(Object.values(PREMIOS).some((a) => a.name === move[0]!.name)).toBe(true);
    expect(CHAPTER_SKILL[id]).toBeTruthy();
  });
  it('su música es solo suya: paseo de una capa y duelo con las siete', () => {
    const { walk, duel, fight } = CHAPTER_SCORES[id]!;
    const steps = Array.from({ length: 700 }, (_, i) => i);
    expect(new Set(steps.flatMap((i) => walk.notesAt(i).map((n) => n.layer)))).toEqual(new Set([0]));
    for (const s of [duel, ...(fight ? [fight] : [])]) expect(new Set(steps.flatMap((i) => s.notesAt(i).map((n) => n.layer))).size).toBe(LAYERS);
    for (const s of [walk, duel, ...(fight ? [fight] : [])]) for (const i of steps) {
      const chord = s.chordAt(i).map((n) => ((n % 12) + 12) % 12);
      for (let n = 0; n < 6; n++) expect(chord).toContain(((s.hitNote(i, n) % 12) + 12) % 12);
      for (const n of s.notesAt(i)) expect(n.gain > 0 && n.gain <= 1 && Number.isFinite(n.semi)).toBe(true);
    }
  });
});
