import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { CAST } from '../src/characters';
import { loadSave } from '../src/core/save';
import type { CharacterId } from '../src/sim/characters';
import { WEAPONS } from '../src/sim/combat/arsenal';
import { LEVELS } from '../src/sim/level';
import { moveList, ultimateOf } from '../src/ui/moves';

/** Todo lo que se lee de un personaje: ficha, armas, lista de golpes y consejos. */
function read(id: CharacterId): string[] {
  const c = CAST[id];
  const { phrase, style, difficulty, intro, relay, ultimate, repique } = c.text;
  const out = [phrase, style, difficulty.word, intro, relay, ultimate, repique];
  for (const w of c.def.weapons) out.push(WEAPONS[w].name, WEAPONS[w].style, WEAPONS[w].about);
  for (const g of moveList(c)) out.push(g.title, ...g.moves.flatMap((m) => [m.name, m.note, m.input((k) => k)]));
  for (const l of Object.values(LEVELS)) for (const t of l.region?.lessons ?? []) out.push(t.own?.[id] ?? t.text);
  return out;
}

describe('nombres', () => {
  it('cada arma y cada definitiva se llama como debe', () => {
    const names = Object.fromEntries(Object.values(CAST).map((c) => [c.def.id, [...c.def.weapons.map((w) => WEAPONS[w].name), ultimateOf(c).name]]));
    expect(names).toEqual({
      tanedora: ['Badajo', 'Cuerdas', 'Repique'],
      yugen: ['Meridiana', 'Vigilia', 'Lluvia de Notas'],
      mario: ['Diavlo', 'Habladurías', 'WeloPeste'],
      pano: ['La Pala', 'Las manos', 'Os Mataré'],
      ina: ['Penúltima', 'Última', 'Frenetismo'],
    });
  });

  it('los nombres antiguos no se leen en ninguna parte', () => {
    for (const id of Object.keys(CAST) as CharacterId[]) {
      for (const t of read(id)) expect(t, `${id}: ${t}`).not.toMatch(/\bbarra\b|\btrigo\b|aura de oso|espadón espectral/i);
    }
    // Lo que escriben las pantallas por su cuenta.
    for (const f of ['ui/hud.ts', 'ui/menu.ts', 'ui/selector.ts', 'ui/sheet.ts', 'ui/soundRoom.ts', 'ui/regionHud.ts', 'game.ts']) {
      const text = readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8').match(/(['"`])(?:\\.|(?!\1).)*\1/g) ?? [];
      for (const t of text) expect(t, f).not.toMatch(/\bBarra\b|\bTrigo\b|[Aa]ura de Oso/);
    }
  });

  it('una partida de antes conserva su arma y su camino', () => {
    const file = { chosen: 'mario', games: { mario: { weapon: 'trigo', last: 'caida', regalo: 1 }, pano: { weapon: 'manos' }, yugen: { weapon: 'vigilia' } } };
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'tanido.partidas.v2' ? JSON.stringify(file) : null), setItem: () => {} });
    expect(loadSave()).toEqual(file);
    expect(WEAPONS[loadSave().games.mario!.weapon].name).toBe('Habladurías');
  });
  afterEach(() => vi.unstubAllGlobals());
});
