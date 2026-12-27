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

/** Lista de golpes de la pausa, por apartados. Los nombres salen de los datos de combate. */
export const MOVES: readonly { title: string; moves: readonly Move[] }[] = [
  {
    title: 'Las dos armas',
    moves: [
      { name: 'Relevo', input: seq('light', 'swap', 'light'), note: 'Cambia en mitad del combo: la otra arma sigue desde el mismo paso, y el relevo corta la recuperación.' },
      { name: 'Gancho', input: (n) => n('hook'), note: 'Trae a un enemigo ligero. A los pesados, a los que tienen guardia y a las argollas vas tú.' },
      { name: 'Gancho hacia él', input: (n) => `mantén ${n('hook')}`, note: 'Vuela hasta cualquier enemigo. Se puede atacar, saltar o esquivar en pleno vuelo.' },
      { name: 'Esquiva perfecta', input: (n) => `${n('dodge')} al ver el destello`, note: 'Ralentiza a los enemigos un segundo. Cancela cualquier ataque.' },
      { name: 'Parada', input: (n) => `${n('parry')} al ver el destello`, note: 'Abre el contraataque. Devuelve la cera al Goterón. Un destello coral no se para: esquívalo o sáltalo.' },
      { name: 'Repique', input: (n) => n('burst'), note: 'Ocho segundos con el medidor lleno: cada golpe suena dos veces, nada te interrumpe y curas el doble. Púlsalo otra vez para guardar lo que quede.' },
      { name: 'Pisotón', input: (n) => `${n('jump')} sobre un enemigo`, note: 'Rebota y recupera el salto, la esquiva y el segundo lanzamiento.' },
      { name: 'Carrera por la pared', input: (n) => `${n('jump')} junto a un muro con banda coral`, note: 'Avanza pegada al muro. Salta para despegarte.' },
    ],
  },
  {
    title: 'Badajo: rompe y derriba',
    moves: [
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
      { name: nm('estela'), input: seq('dodge', 'light'), note: 'Barrido largo al salir de la esquiva.' },
      { name: nm('contra'), input: seq('parry', 'light'), note: 'Tras una parada. Rompe toda guardia.' },
    ],
  },
  {
    title: 'Cuerdas: juntan y elevan',
    moves: [
      { name: 'Cadena de cuatro', input: seq('light', 'light', 'light', 'light'), note: `${nm('c1')}, ${nm('c2')}, ${nm('c3')} y ${nm('c4')}. Más alcance, menos daño.` },
      { name: nm('clh'), input: seq('light', 'heavy'), note: 'Atrapa al de delante y te lo deja a mano.' },
      { name: nm('cllh'), input: seq('light', 'light', 'heavy'), note: 'Remolino que arrastra a los cercanos y los levanta.' },
      { name: 'Cadena pesada', input: seq('heavy', 'heavy', 'heavy'), note: `${nm('ch1')} trae una fila lejana, ${nm('ch2')} junta a todos y ${nm('ch3')} los dispersa.` },
      { name: nm('claunch'), input: (n) => n('launcher'), note: 'Lanza al aire desde lejos. Mantén el botón para subir.' },
      { name: 'Cadena aérea', input: (n) => `en el aire: ${n('light')} ×4`, note: `${nm('ca4')} estrella contra el suelo a todo el que alcance.` },
      { name: nm('pesca'), input: (n) => `en el aire: ${n('heavy')}`, note: 'Sube hasta ti a quien esté debajo.' },
      { name: nm('crelift'), input: (n) => `en el aire: ${n('launcher')}`, note: 'Eleva a todo el corro. Una vez por vuelo.' },
      { name: nm('cestela'), input: seq('dodge', 'light'), note: 'Trae a un enemigo al salir de la esquiva.' },
      { name: nm('ccontra'), input: seq('parry', 'light'), note: 'Tras una parada. Menos daño que el Badajo, a todo el corro.' },
    ],
  },
  {
    title: 'Resonancia',
    moves: [
      { name: 'Subirla', input: () => 'varía', note: 'Cada movimiento distinto suma; repetirlo suma cada vez menos, y a la cuarta resta. Parar, esquivar en el último instante, romper guardias y relevar armas suman mucho.' },
      { name: 'Perderla', input: () => 'no te dejes dar', note: 'Un golpe recibido cuesta más de un rango. Dejar de pelear la vacía.' },
      { name: 'Qué da', input: () => 'cinco rangos', note: 'Cada uno añade un 8 % de daño, viste los golpes y suma una capa de música. También llena antes el Repique.' },
    ],
  },
];
