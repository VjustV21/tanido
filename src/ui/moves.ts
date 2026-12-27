import type { Control } from '../input/bindings';
import { attackById } from '../sim/combat/arsenal';

interface Move {
  name: string;
  input: (n: (c: Control) => string) => string;
  note: string;
}
const nm = (id: string): string => attackById(id).name;
type N = (c: Control) => string;
const seq = (...c: Control[]) => (n: N): string => c.map(n).join('  ›  ');

/** Lista de golpes de la pausa. Los nombres salen de los datos de combate. */
export const MOVES: readonly Move[] = [
  { name: 'Cadena de cuatro', input: seq('light', 'light', 'light', 'light'), note: `${nm('l1')}, ${nm('l2')}, ${nm('l3')} y ${nm('l4')}. El último derriba.` },
  { name: nm('lh'), input: seq('light', 'heavy'), note: 'Embestida que cruza la sala.' },
  { name: nm('llh'), input: seq('light', 'light', 'heavy'), note: 'Tres giros que atraen al grupo y lo dispersan.' },
  { name: nm('lllh'), input: seq('light', 'light', 'light', 'heavy'), note: 'Levanta a todos. Mantén el botón para subir con ellos.' },
  { name: 'Cadena pesada', input: seq('heavy', 'heavy', 'heavy'), note: `${nm('h1')}, ${nm('h2')} y ${nm('h3')}. Rompe guardias y aguanta golpes.` },
  { name: `${nm('h1')} cargado`, input: (n) => `mantén ${n('heavy')}`, note: 'Hasta 2,2 veces más daño y más alcance.' },
  { name: nm('launcher'), input: (n) => n('launcher'), note: 'Lanza al aire. Mantén el botón para subir, o salta al conectar.' },
  { name: 'Cadena aérea', input: (n) => `en el aire: ${n('light')} ×4`, note: `${nm('a4')} estrella al enemigo y lo hace rebotar.` },
  { name: nm('relift'), input: (n) => `en el aire: ${n('launcher')}`, note: 'Vuelve a elevar. Una vez por vuelo.' },
  { name: nm('plunge'), input: (n) => `en el aire: ${n('heavy')}`, note: 'Picado con onda de choque.' },
  { name: 'Pisotón', input: (n) => `${n('jump')} sobre un enemigo`, note: 'Rebota y recupera el salto, la esquiva y el Repunte.' },
  { name: nm('estela'), input: seq('dodge', 'light'), note: 'Barrido largo al salir de la esquiva.' },
  { name: 'Esquiva perfecta', input: (n) => `${n('dodge')} al ver el destello`, note: 'Ralentiza a los enemigos un segundo. Cancela cualquier ataque.' },
  { name: nm('contra'), input: seq('parry', 'light'), note: 'Para justo cuando llega el golpe y contraataca. Rompe toda guardia.' },
  { name: 'Carrera por la pared', input: (n) => `${n('jump')} junto a un muro con banda coral`, note: 'Avanza pegada al muro. Salta para despegarte.' },
];
