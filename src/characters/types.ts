import type { AudioEngine } from '../audio/audio';
import type { Look } from '../render/look';
import type { Portrait } from '../render/showroom/portraits';
import type { CharacterDef } from '../sim/characters';

/** Lo que se lee de un personaje en el selector y en los menús. */
export interface CharacterText {
  /** Frase de presentación, en su voz. */
  phrase: string;
  style: string;
  /** De 1 a 3, y qué significa. */
  difficulty: { level: 1 | 2 | 3; word: string };
  /** Bajo el título, en la portada. */
  intro: string;
  /** Qué pasa al cambiar de arma en mitad del combo. */
  relay: string;
  /** Cómo se llama su definitiva. El medidor que la llena es el Repique, sea de quien sea. */
  ultimate: string;
  /** Qué hace su Repique, para la lista de golpes. */
  repique: string;
}

/**
 * Un personaje entero. Para añadir otro: sus reglas en `sim/characters.ts`, sus armas en
 * `sim/combat/`, un archivo como este y una línea en `index.ts`. Nada más los nombra.
 */
export interface Character {
  def: CharacterDef;
  text: CharacterText;
  /** Color de acento en la interfaz, su tono claro y el del fondo del selector (en luz, ya compensado el revelado). */
  accent: { base: string; light: string; wall: readonly [r: number, g: number, b: number] };
  /** Con qué cara sale en su retrato. */
  portrait: Portrait;
  look: Look;
  /** Prepara lo suyo en cuanto hay sonido, para que lo primero que toque no llegue tarde. */
  tune?(audio: AudioEngine): void;
  /** Lo que suena al señalarlo en el selector: corto, y de nadie más. */
  call(audio: AudioEngine): void;
  /** Se presenta al elegirlo: suena algo suyo y dice cuántos segundos dura el gesto. */
  greet(audio: AudioEngine): number;
}
