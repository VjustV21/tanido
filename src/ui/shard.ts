const NS = 'http://www.w3.org/2000/svg';
let serial = 0;

/** Contorno del fragmento: abajo, el labio de la campana; a los lados, su perfil; arriba, por donde se partió. */
const RIM = 'M12 104Q60 126 110 98L104 82Q97 62 101 42L93 33 96 20 83 24 74 9 62 19 47 5 38 18 22 14 25 32 13 45 21 66Q23 84 12 104Z';
const HOLE = 'M19 99Q60 116 102 94L98 81Q91 62 95 45L87 36 89 27 80 31 72 17 62 27 48 13 41 25 29 21 32 35 20 47 27 66Q29 83 19 99Z';

/** Marco de los retratos: un trozo de campana. `back` va detrás de la cara y `front`, el labio, delante. */
export function shard(): { back: SVGSVGElement; front: SVGSVGElement } {
  const id = `bronce${serial++}`;
  const make = (cls: string, body: string): SVGSVGElement => {
    const n = document.createElementNS(NS, 'svg');
    n.setAttribute('viewBox', '0 0 120 124');
    n.setAttribute('aria-hidden', 'true');
    n.setAttribute('class', cls);
    n.innerHTML = body;
    return n;
  };
  const metal = `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9bd7c"/><stop offset=".3" stop-color="#a8733a"/><stop offset=".55" stop-color="#d9a45f"/><stop offset="1" stop-color="#5b3a22"/></linearGradient>`;
  return {
    back: make('fondo', `<defs>${metal}</defs><path class="sombra" d="${RIM}"/><path fill="url(#${id})" d="${RIM}"/><path class="hueco" d="${HOLE}"/><path class="grieta" d="M74 9 70 24 78 33 71 44M22 14 33 25 30 37"/>`),
    front: make('labio', `<path fill="url(#${id})" d="M12 104Q60 126 110 98L106 87Q60 110 18 91Q16 98 12 104Z"/><path class="cordon" d="M18 95Q60 114 107 90M15 100.500Q60 120.500 109 94.500"/><path class="mella" d="m40 103 3 6-2 5M84 100l-3 5 4 5"/>`),
  };
}
