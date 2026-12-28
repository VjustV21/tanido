import type { Settings } from '../core/settings';
import { keyName, padName, type Control } from '../input/bindings';
import type { InputManager } from '../input/input';
import type { WeaponId } from '../sim/combat/types';

/** Entrada de la interfaz que no es una acción del juego. */
export type Hint = { key: readonly string[]; pad: readonly PadHint[] };
export type PadHint = number | 'LS' | 'RS' | 'dpad';

const NS = 'http://www.w3.org/2000/svg';
function svg(box: string, draw: string, cls = ''): SVGSVGElement {
  const n = document.createElementNS(NS, 'svg');
  n.setAttribute('viewBox', box);
  n.setAttribute('aria-hidden', 'true');
  if (cls) n.setAttribute('class', cls);
  n.innerHTML = draw;
  return n;
}
const badge = (cls: string, label: string, body: string | Node): HTMLElement => {
  const n = document.createElement('kbd');
  n.className = cls;
  n.setAttribute('aria-label', label);
  n.append(body);
  return n;
};

const LETTERS = ['A', 'B', 'X', 'Y'];
const SHAPES = [
  '<path d="M6 6 18 18M18 6 6 18"/>', '<circle cx="12" cy="12" r="7"/>', '<rect x="5.5" y="5.5" width="13" height="13"/>', '<path d="M12 4.5 20 18.5H4z"/>',
];
const SHOULDER = [['LB', 'RB', 'LT', 'RT'], ['L1', 'R1', 'L2', 'R2']] as const;

function padGlyph(b: PadHint, shapes: boolean): HTMLElement {
  if (b === 'dpad' || (typeof b === 'number' && b >= 12 && b <= 15)) {
    const arm = b === 12 ? 'M9.5 3h5v6h-5z' : b === 13 ? 'M9.5 15h5v6h-5z' : b === 14 ? 'M3 9.5h6v5H3z' : b === 15 ? 'M15 9.5h6v5h-6z' : '';
    return badge('boton suelto', b === 'dpad' ? 'Cruceta' : padName(b), svg('0 0 24 24', `<path class="hueco" d="M9 2.5h6V9h6.5v6H15v6.5H9V15H2.5V9H9z"/><path class="lleno" d="${arm}"/>`));
  }
  if (b === 'LS' || b === 'RS') return badge('boton suelto', b === 'LS' ? 'Stick izquierdo' : 'Stick derecho', svg('0 0 24 24', `<circle class="hueco" cx="12" cy="12" r="10"/><circle class="lleno" cx="12" cy="12" r="6.4"/><text x="12" y="15.6">${b === 'LS' ? 'L' : 'R'}</text>`));
  const name = padName(b);
  if (b < 4) return badge('boton', name, shapes ? svg('0 0 24 24', SHAPES[b]!, 'trazo') : LETTERS[b]!);
  if (b < 8) return badge('boton hombro', name, SHOULDER[shapes ? 1 : 0][b - 4]!);
  if (b === 10 || b === 11) return badge('boton', name, b === 10 ? 'L3' : 'R3');
  return badge('boton hombro', name, name);
}

const MOUSE: Record<string, string> = {
  Mouse0: '<path class="lleno" d="M11.2 2.6V10H5.5V8.4a5.8 5.8 0 0 1 5.7-5.8z"/>',
  Mouse2: '<path class="lleno" d="M12.8 2.6V10h5.7V8.4a5.8 5.8 0 0 0-5.7-5.8z"/>',
  Mouse1: '<rect class="lleno" x="10.6" y="4.4" width="2.8" height="5.4" rx="1.4"/>',
  Wheel: '<rect class="lleno" x="10.6" y="4.4" width="2.8" height="5.4" rx="1.4"/><path class="trazo" d="M1.5 9 3 6.5 4.5 9M1.5 14 3 16.5 4.5 14"/>',
  Drag: '<path class="lleno" d="M11.2 2.6V10H5.5V8.4a5.8 5.8 0 0 1 5.7-5.8z"/><path class="trazo" d="M3 13 .8 15.2 3 17.4M21 13l2.2 2.2L21 17.4"/>',
};
const MOUSE_LABEL: Record<string, string> = { Wheel: 'Rueda del ratón', Drag: 'Arrastrar con el ratón' };

function keyGlyph(code: string): HTMLElement {
  const mouse = MOUSE[code];
  if (mouse) return badge('boton suelto', MOUSE_LABEL[code] ?? keyName(code), svg('0 0 24 24', `<rect class="hueco" x="5.5" y="2.5" width="13" height="19" rx="6.5"/>${mouse}`));
  return badge('tecla', keyName(code), keyName(code));
}

/** Iconos de una acción de la interfaz en el dispositivo que se está usando. */
export const hintGlyphs = (h: Hint, input: InputManager): HTMLElement[] =>
  input.device === 'mando' ? h.pad.map((b) => padGlyph(b, input.shapes)) : h.key.map(keyGlyph);

/** Icono de una acción del juego, con la asignación actual. */
export function controlGlyph(c: Control, s: Settings, input: InputManager): HTMLElement {
  const { key, pad } = s.bindings[c];
  if (input.device !== 'mando') return key ? keyGlyph(key) : badge('tecla', 'Sin asignar', '—');
  return pad >= 0 ? padGlyph(pad, input.shapes) : badge('boton', 'Sin asignar', '—');
}

/** La definitiva: una campana que suena. */
export const ULTIMATE_ICON = (): SVGSVGElement => svg('0 0 48 48', '<path class="lleno" d="M24 7c-7 0-9.500 5.500-9.800 13-.2 6-1.500 10-5.200 14h30c-3.700-4-5-8-5.200-14C33.500 12.500 31 7 24 7z"/><path d="M24 7V3M20 38.500a4.200 4.200 0 0 0 8 0M6 12c-2 3-2.700 6-2.500 9.500M42 12c2 3 2.700 6 2.500 9.500"/><path class="grieta" d="m26 34-3-6 4-4-2.500-5"/>');

/** Siluetas de las armas, para la lista. */
export const WEAPON_ICON: Record<WeaponId, () => SVGSVGElement> = {
  badajo: (): SVGSVGElement => svg('0 0 48 48', '<path d="M8 43 28 17"/><path class="lleno" d="M27 20.5C24.5 14 28 7.5 34.5 4.5l3-2 1.6 3 3 2.4-1.2 3.3C39.5 17.5 34.5 22.5 27 20.5z"/><path class="grieta" d="m31 17 3-3.6-.6-2.4 4-4.5"/>'),
  meridiana: (): SVGSVGElement => svg('0 0 48 48', '<path d="m4 44 8-8M8.5 32.5l7 7"/><path class="lleno" fill-rule="evenodd" d="M12 31C15 20 26 9 44 4c-3 17-13 29-27 32zm8.5-1C27 26.5 33 20 36.5 11.5 28 15.5 22.5 21.5 18.5 28z"/><circle class="grieta" cx="26.5" cy="21.5" r="2.2"/>'),
  vigilia: (): SVGSVGElement => svg('0 0 48 48', '<path d="M5 9.5c3-2.5 6-3.5 8.5-1.5L20 31c1.5 6 4 9.5 8 9 4-.5 5-4 5-9"/><path class="lleno" d="m29 31 1-7-5.5-8.5c6 2 12 2 18.5-1L37.5 25l-.5 6.5c-.5 7-3.5 11.5-9 12-6 .5-10-4-11.5-10.5L11.5 11l3.5-1 5.5 21.5c1.2 4.5 3 7 5.5 6.5 2-.3 2.8-3 3-7z"/><path class="grieta" d="m17 20 2.5-.7M18.5 25.5l2.5-.7M30 21l4-1.5"/>'),
  cuerdas: (): SVGSVGElement => svg('0 0 48 48', '<ellipse cx="17" cy="19" rx="11" ry="13"/><ellipse cx="17" cy="19" rx="6.5" ry="8.5"/><path d="M27.5 23c6 2 9.5 6 6.5 10-2 3-6 2-5 6"/><path class="lleno" d="m26.5 38.5 5 .5-1.5 6.5h-2.5z"/><path class="grieta" d="M17 6V2.5M13.5 3h7"/>'),
  barra: (): SVGSVGElement => svg('0 0 48 48', '<path class="lleno" d="M6.5 38.5 37 6.5l4.5 4.2L11 43z"/><ellipse class="grieta" cx="39.3" cy="8.6" rx="3.2" ry="2.1" transform="rotate(43 39.3 8.6)"/><path class="grieta" d="m17.5 30 3.6 1M27 19.5l1.2 4.2"/>'),
  pala: (): SVGSVGElement => svg('0 0 48 48', '<path d="M5.5 42.5 27 21"/><path d="m3.5 38.5 6 6"/><path class="lleno" d="M23.5 18.5 29 13c5-5 10-7.5 15.500-9-1.500 5.500-4 10.500-9 15.500L30 25z"/><path class="grieta" d="m28.500 19.500 8-8"/>'),
  manos: (): SVGSVGElement => svg('0 0 48 48', '<path class="lleno" d="M10 23c-1-5 0-9 3-9s3.500 3 3.500 3c0-5 1-8 4-8s3.500 3 3.500 7c.5-4 2-6.500 4.500-6s3 3.500 2.500 7.500c1-3 2.500-4.500 4.500-4 2.500.6 2.500 4 2 8-.8 6-1.500 10-4.500 14.500L31 44H18l-2-6c-3.500-4-5.200-9.500-6-15z"/><path class="grieta" d="M16.500 18v7M24 17v7M30.500 18.500 30 25M14 31c5-3 10-3 15 0"/>'),
  penultima: (): SVGSVGElement => svg('0 0 48 48', '<path d="M4 44.500 12.500 35.500"/><path d="m9.500 32.500 6 6"/><path class="lleno" d="M13.500 35C24 26 34 16 43.500 3.500 41.500 17 31 28.500 16 37.500z"/><path class="grieta" d="M18.500 33.500C27 27 34 19.500 39.500 11.500"/>'),
  ultima: (): SVGSVGElement => svg('0 0 48 48', '<path class="lleno" d="M3.500 13H45v5H31l-1.500 6H19l-2 3.500C14.500 32 13 37 12 43.500H4.500C5.500 35 7 29.500 10 24.500L5 18.500z"/><path class="grieta" d="M20 13v11M29.500 13v11M23 27.500c0 4 3 5.500 6.500 3.500"/>'),
  trigo: (): SVGSVGElement => {
    // Una espiga: tallo, granos a pares y barbas.
    const grain = (x: number, y: number, a: number): string => `<path class="lleno" style="stroke-width:.5" transform="translate(${x} ${y}) rotate(${a})" d="M0 0c-3.2-2-3.2-6 0-8.5 3.2 2.5 3.2 6.5 0 8.5z"/>`;
    const pairs = [28, 21, 14].map((y) => grain(22.5, y, -38) + grain(25.5, y, 38)).join('');
    return svg('0 0 48 48', `<g transform="rotate(34 24 24)"><path d="M24 50V12"/>${pairs}${grain(24, 9.5, 0)}<path class="grieta" d="M16 11 13 3M32 11l3-8M24 0v-6"/></g>`);
  },
};
