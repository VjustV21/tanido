import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bestTime, chapterOpen, loadSave, record, writeSave } from '../src/core/save';
import { CAIDA } from '../src/sim/level/caida';
import { newProgress } from '../src/sim/region';
import { newSheet, type Sheet } from '../src/sim/score';
import { CHARACTERS, MAIN, type CharacterId } from '../src/sim/characters';

const ALL = Object.keys(CHARACTERS) as CharacterId[];
let store: Record<string, string> = {};
const file = (): { chosen: string; games: Record<string, Record<string, unknown>> } => JSON.parse(store['tanido.partidas.v2']!);

describe('guardado por personaje', () => {
  beforeEach(() => {
    store = {};
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sin nada guardado, la Tañedora y ninguna partida', () => {
    expect(loadSave()).toEqual({ chosen: MAIN, games: {} });
    expect(MAIN).toBe('tanedora');
  });

  it('cada personaje tiene su partida y tocar una no cambia las demás', () => {
    for (const id of ALL) {
      const s = loadSave();
      s.chosen = id;
      s.games[id] = { weapon: CHARACTERS[id].weapons[1] };
      writeSave(s);
    }
    const mario = { weapon: CHARACTERS.mario.weapons[1] };
    const pano = { weapon: CHARACTERS.pano.weapons[1] };
    const ina = { weapon: CHARACTERS.ina.weapons[1] };
    expect(loadSave().games).toEqual({ tanedora: { weapon: 'cuerdas' }, yugen: { weapon: 'vigilia' }, mario, pano, ina });
    const s = loadSave();
    s.games.yugen = { weapon: 'meridiana' };
    writeSave(s);
    expect(loadSave()).toEqual({ chosen: 'ina', games: { tanedora: { weapon: 'cuerdas' }, yugen: { weapon: 'meridiana' }, mario, pano, ina } });
  });

  it('elegir a Yugen sin partida no le presta la de la Tañedora', () => {
    writeSave({ chosen: 'yugen', games: { tanedora: { weapon: 'cuerdas' } } });
    expect(loadSave().games.yugen).toBeUndefined();
  });

  it('una partida de antes pasa a la Tañedora con todo lo que llevaba', () => {
    store['tanido.partida.v1'] = JSON.stringify({ weapon: 'cuerdas', monedas: 12, nivel: { sala: 3 } });
    const s = loadSave();
    expect(s.chosen).toBe('tanedora');
    expect(s.games).toEqual({ tanedora: { weapon: 'cuerdas', monedas: 12, nivel: { sala: 3 } } });
    // Queda escrita en el formato nuevo y la antigua sigue donde estaba.
    expect(file().games['tanedora']).toEqual({ weapon: 'cuerdas', monedas: 12, nivel: { sala: 3 } });
    expect(store['tanido.partida.v1']).toBeDefined();
  });

  it('la migración ocurre una vez: lo antiguo no pisa lo nuevo', () => {
    store['tanido.partida.v1'] = '{"weapon":"badajo"}';
    const s = loadSave();
    s.games.tanedora = { weapon: 'cuerdas' };
    s.games.yugen = { weapon: 'vigilia' };
    writeSave(s);
    expect(loadSave().games).toEqual({ tanedora: { weapon: 'cuerdas' }, yugen: { weapon: 'vigilia' } });
  });

  it('un arma ajena o un personaje desconocido se corrigen sin perder el resto', () => {
    store['tanido.partidas.v2'] = JSON.stringify({ chosen: 'nadie', games: { tanedora: { weapon: 'vigilia', nota: 1 }, yugen: { weapon: 'badajo' }, futura: { weapon: 'x' } } });
    const s = loadSave();
    expect(s.chosen).toBe('tanedora');
    expect(s.games).toMatchObject({ tanedora: { weapon: 'badajo', nota: 1 }, yugen: { weapon: 'meridiana' }, futura: { weapon: 'x' } });
  });

  it('una partida de antes de haber región sigue valiendo, y la región se guarda por personaje', () => {
    store['tanido.partidas.v2'] = JSON.stringify({ chosen: 'yugen', games: { yugen: { weapon: 'vigilia' }, tanedora: { weapon: 'cuerdas' } } });
    const s = loadSave();
    expect(s.games.yugen).toEqual({ weapon: 'vigilia' });
    const p = { ...newProgress(CAIDA.region!), checkpoint: 'plaza', cleared: ['patio', 'plaza'], time: 91.5 };
    s.games.yugen = { ...s.games.yugen!, regions: { caida: p } };
    writeSave(s);
    expect(loadSave().games).toEqual({ tanedora: { weapon: 'cuerdas' }, yugen: { weapon: 'vigilia', regions: { caida: p } } });
  });

  it('una región estropeada no estropea la partida y las que no conoce se quedan', () => {
    store['tanido.partidas.v2'] = JSON.stringify({ chosen: 'tanedora', games: { tanedora: { weapon: 'cuerdas', regions: { caida: { checkpoint: 4 }, futura: { x: 1 } } }, yugen: { weapon: 'vigilia', regions: 7 } } });
    const s = loadSave();
    expect(s.games.tanedora!.regions).toEqual({ caida: newProgress(CAIDA.region!), futura: { x: 1 } });
    expect(s.games.yugen).toEqual({ weapon: 'vigilia' });
  });

  it.each(['', '{', 'null', '3', '"x"', '{"games":null}', '{"games":{"yugen":7}}'])('un guardado estropeado (%s) no impide jugar', (raw) => {
    store['tanido.partidas.v2'] = raw;
    expect(loadSave()).toEqual({ chosen: 'tanedora', games: {} });
  });
});

describe('marcas de los capítulos', () => {
  const caida = { checkpoint: 'cima', cleared: [], rung: [], echoes: [], learned: [], boss: 3, done: true, time: 700, deaths: 0 };
  const sheet = (seconds: number, points: number, deaths = 0): Sheet => {
    const s = newSheet();
    s.stats.time = seconds * 60;
    s.stats.deaths = deaths;
    s.points.estilo = points;
    return s;
  };
  it('se abre al terminar La Caída con su personaje, y no se cierra', () => {
    expect(chapterOpen(undefined, 'mina')).toBe(false);
    expect(chapterOpen({ weapon: 'pala' }, 'mina')).toBe(false);
    expect(chapterOpen({ weapon: 'pala', regions: { caida: { ...caida, done: false } } }, 'mina')).toBe(false);
    expect(chapterOpen({ weapon: 'pala', regions: { caida } }, 'mina')).toBe(true);
    expect(chapterOpen({ weapon: 'pala', won: ['mina'] }, 'mina')).toBe(true);
  });
  it('queda lo mejor de cada cosa', () => {
    const a = record(undefined, 600, sheet(600, 45000));
    expect(a).toEqual({ best: 600, grade: 3 });
    expect(record(a, 500, sheet(500, 1000))).toEqual({ best: 500, grade: 3 });
    expect(record(a, 900, sheet(900, 200000))).toEqual({ best: 600, grade: 5 });
    expect(record(undefined, 600, sheet(600, 45000, 1)).grade).toBe(2);
  });
  it('sin los puntos de toda la vuelta no hay nota, pero sí tiempo', () => {
    expect(record(undefined, 600, sheet(120, 45000))).toEqual({ best: 600 });
    expect(record(undefined, 600, null)).toEqual({ best: 600 });
  });
  it('lo terminado antes de que hubiera marcas también cuenta', () => {
    expect(bestTime({ weapon: 'pala', chapters: { mina: caida } }, 'mina')).toBe(700);
    expect(bestTime({ weapon: 'pala', chapters: { mina: { ...caida, done: false } } }, 'mina')).toBe(null);
    expect(bestTime({ weapon: 'pala', chapters: { mina: caida }, marks: { mina: { best: 650 } } }, 'mina')).toBe(650);
  });
  it('una marca rota no estropea la partida', () => {
    const file = { chosen: 'pano', games: { pano: { weapon: 'pala', won: ['mina'], marks: { mina: { best: 'x', grade: 99, nuevo: 1 }, futuro: { best: 3 } } } } };
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'tanido.partidas.v2' ? JSON.stringify(file) : null), setItem: () => {} });
    expect(loadSave().games.pano!.marks).toEqual({ mina: { nuevo: 1 }, futuro: { best: 3 } });
    vi.unstubAllGlobals();
  });
});
