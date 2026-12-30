/** Quién habla y qué dice. Una frase por renglón: cuanto más corta, mejor. */
export type Line = readonly [who: string, text: string];

/** Todo lo que se lee en un capítulo. Para cambiar un texto solo hay que tocar su archivo. */
export interface ChapterText {
  title: string;
  /** Debajo del título, al entrar. */
  intro: string;
  /** En el menú, antes de haberlo jugado. */
  hook: string;
  /** Conversaciones, por nombre. */
  talks: Readonly<Record<string, readonly Line[]>>;
  /** Qué toca hacer, arriba a la izquierda. */
  goals: Readonly<Record<string, string>>;
  /** Consejos. `{light}`, `{heavy}`, `{swap}`, `{jump}`, `{hook}`… se cambian por la tecla o el botón de quien juega. */
  tips: Readonly<Record<string, string>>;
  /** Lo que se encuentra por el camino. */
  finds: Readonly<Record<string, string>>;
  places: Readonly<Record<string, string>>;
  boss: { name: string; title: string; mercy: string };
  ending: { title: string; text: string; rest: string; rematch: string };
  prize: { move: string; look: string };
}
