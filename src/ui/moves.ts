import type { Control } from '../input/bindings';
import type { Character } from '../characters';
import { LEVELS, type ChapterId } from '../sim/level';
import { WEAPONS, attackById } from '../sim/combat/arsenal';
import type { WeaponId } from '../sim/combat/types';

/** Pulsaciones de un golpe. De aquí salen el texto de la lista, los iconos y la demostración. */
export interface Combo {
  seq: readonly Control[];
  /** Empieza con un salto. */
  air?: boolean;
  /** El botón se mantiene pulsado. */
  hold?: boolean;
  /** Antes de la última pulsación se espera a que pase la pausa del golpe. */
  pause?: boolean;
}
export interface Move {
  name: string;
  input: (n: (c: Control) => string) => string;
  note: string;
  combo?: Combo;
  /** Arma con la que empieza, si no es la suya: los relevos llegan de la otra. */
  from?: WeaponId;
  /** Presente solo si aún no se tiene: dice cómo conseguirlo. */
  locked?: string;
  /** Se gana en este capítulo. */
  won?: ChapterId;
}
export interface MoveGroup {
  title: string;
  moves: readonly Move[];
}
const nm = (id: string): string => attackById(id).name;
type N = (c: Control) => string;
const seq = (...c: Control[]) => (n: N): string => c.map(n).join('  ›  ');
const keys = (seq: Control[], o: Omit<Combo, 'seq'> = {}): Pick<Move, 'input' | 'combo'> => ({
  combo: { seq, ...o },
  input: (n) => (o.air ? `en el aire: ${seq.length > 1 && seq.every((c) => c === seq[0]) ? `${n(seq[0]!)} ×${seq.length}` : seq.map(n).join('  ›  ')}` : o.hold ? `mantén ${n(seq[0]!)}` : seq.map(n).join('  ›  ')),
});
/** La definitiva de cada uno. La que es un rato se enseña con unos golpes dentro. */
export const ultimateOf = ({ def, text }: Character): Move =>
  def.echo
    ? { name: text.ultimate, input: (n) => n('burst'), combo: { seq: ['burst', 'light', 'light', 'light', 'light'] }, note: `Ocho segundos con el medidor lleno: ${text.repique}. Púlsalo otra vez para guardar lo que quede.` }
    : def.bear || def.oni || def.rain
      ? { name: text.ultimate, input: (n) => n('burst'), combo: { seq: def.rain ? ['burst', 'light', 'light', 'light', 'light'] : ['burst', 'light', 'light'] }, note: text.repique }
      : { name: text.ultimate, ...keys(['burst']), note: text.repique };
/** Lo que hace cualquiera, lleve el arma que lleve. */
const SHARED = (c: Character): readonly Move[] => [
  { name: 'Relevo', input: seq('light', 'swap', 'light'), note: c.text.relay },
  ...(c.def.blink
    ? [{ name: 'Disparo y salto', input: (n: N) => n('hook'), note: 'Dispara a un enemigo o a una argolla y aparece allí. Llega a los mismos sitios que un gancho.' }]
    : c.def.hauls
    ? [{ name: 'Gancho', input: (n: N) => n('hook'), note: 'Clava la Pala, atada a la toga, en un enemigo o en una argolla y tira de sí mismo. Se puede atacar, saltar o esquivar en pleno vuelo.' }]
    : [
        { name: 'Gancho', input: (n: N) => n('hook'), note: 'Trae a un enemigo ligero. A los pesados, a los que tienen guardia y a las argollas vas tú.' },
        { name: 'Gancho hacia él', input: (n: N) => `mantén ${n('hook')}`, note: 'Vuela hasta cualquier enemigo. Se puede atacar, saltar o esquivar en pleno vuelo.' },
      ]),
  { name: 'Esquiva perfecta', input: (n) => `${n('dodge')} al ver el destello`, note: 'Ralentiza a los enemigos un segundo. Cancela cualquier ataque.' },
  { name: 'Parada', input: (n) => `${n('parry')} al ver el destello`, note: 'Abre el contraataque. Devuelve la cera al Goterón. Un destello coral no se para: esquívalo o sáltalo.' },
  ultimateOf(c),
  { name: 'Pisotón', input: (n) => `${n('jump')} sobre un enemigo`, note: 'Rebota y recupera el salto, la esquiva y el segundo lanzamiento.' },
  { name: 'Carrera por la pared', input: (n) => `${n('jump')} junto a un muro con banda coral`, note: 'Avanza por el muro. Salta para despegarte.' },
];

const WEAPON_MOVES: Record<WeaponId, readonly Move[]> = {
  badajo: [
    { name: 'Cadena de cuatro', ...keys(['light', 'light', 'light', 'light']), note: `${nm('l1')}, ${nm('l2')}, ${nm('l3')} y ${nm('l4')}. El último derriba.` },
    { name: nm('lh'), ...keys(['light', 'heavy']), note: 'Embestida que cruza la sala.' },
    { name: nm('llh'), ...keys(['light', 'light', 'heavy']), note: 'Tres giros que atraen al grupo y lo dispersan.' },
    { name: nm('lllh'), ...keys(['light', 'light', 'light', 'heavy']), note: 'Levanta a todos. Mantén el botón para subir con ellos.' },
    { name: 'Cadena pesada', ...keys(['heavy', 'heavy', 'heavy']), note: `${nm('h1')}, ${nm('h2')} y ${nm('h3')}. Rompe guardias y aguanta golpes.` },
    { name: `${nm('h1')} cargado`, ...keys(['heavy'], { hold: true }), note: 'Hasta 2,2 veces más daño y más alcance.' },
    { name: nm('launcher'), ...keys(['launcher']), note: 'Lanza al aire. Mantén el botón para subir, o salta al conectar.' },
    { name: 'Cadena aérea', ...keys(['light', 'light', 'light', 'light'], { air: true }), note: `${nm('a4')} estrella al enemigo y lo hace rebotar.` },
    { name: nm('relift'), ...keys(['launcher'], { air: true }), note: 'Vuelve a elevar. Una vez por vuelo.' },
    { name: nm('plunge'), ...keys(['heavy'], { air: true }), note: 'Picado con onda de choque.' },
    { name: nm('estela'), ...keys(['dodge', 'light']), note: 'Barrido largo al salir de la esquiva.' },
    { name: nm('binstante'), ...keys(['dodge', 'heavy']), won: 'grieta', note: 'Al salir de una esquiva. Un golpe que clava a todo el corro donde esté, y otro que los levanta.' },
    { name: nm('contra'), ...keys(['parry', 'light']), note: 'Tras una parada. Rompe toda guardia.' },
  ],
  cuerdas: [
    { name: 'Cadena de cuatro', ...keys(['light', 'light', 'light', 'light']), note: `${nm('c1')}, ${nm('c2')}, ${nm('c3')} y ${nm('c4')}. Más alcance, menos daño.` },
    { name: nm('clh'), ...keys(['light', 'heavy']), note: 'Atrapa al de delante y te lo deja a mano.' },
    { name: nm('cllh'), ...keys(['light', 'light', 'heavy']), note: 'Remolino que arrastra a los cercanos y los levanta.' },
    { name: 'Cadena pesada', ...keys(['heavy', 'heavy', 'heavy']), note: `${nm('ch1')} trae una fila lejana, ${nm('ch2')} junta a todos y ${nm('ch3')} los dispersa.` },
    { name: nm('claunch'), ...keys(['launcher']), note: 'Lanza al aire desde lejos. Mantén el botón para subir.' },
    { name: 'Cadena aérea', ...keys(['light', 'light', 'light', 'light'], { air: true }), note: `${nm('ca4')} estrella contra el suelo a todo el que alcance.` },
    { name: nm('pesca'), ...keys(['heavy'], { air: true }), note: 'Sube hasta ti a quien esté debajo.' },
    { name: nm('crelift'), ...keys(['launcher'], { air: true }), note: 'Eleva a todo el corro. Una vez por vuelo.' },
    { name: nm('cestela'), ...keys(['dodge', 'light']), note: 'Trae a un enemigo al salir de la esquiva.' },
    { name: nm('ccontra'), ...keys(['parry', 'light']), note: 'Tras una parada. Menos daño que el Badajo, a todo el corro.' },
  ],
  meridiana: [
    { name: 'Cadena de cuatro', ...keys(['light', 'light', 'light', 'light']), note: `${nm('m1')}, ${nm('m2')}, ${nm('m3')} y ${nm('m4')}. El último agrieta el suelo.` },
    { name: 'Detonar sellos', input: () => 'golpea a quien los lleve', note: 'Cualquier golpe suyo los hace sonar: con uno, más daño; con dos, alcanza a los de al lado; con tres, a todo el corro.' },
    { name: `${nm('mh1')} cargada`, ...keys(['heavy'], { hold: true }), note: 'Tres niveles, uno por campanada, hasta el triple de daño. Mientras carga, los golpes ligeros no interrumpen.' },
    { name: 'Cadena pesada', ...keys(['heavy', 'heavy', 'heavy']), note: `${nm('mh1')}, ${nm('mh2')} y ${nm('mh3')}. Rompe guardias.` },
    { name: nm('mlh'), ...keys(['light', 'heavy']), note: 'Estocada larga que atraviesa la fila.' },
    { name: nm('mllh'), ...keys(['light', 'light', 'heavy']), note: 'Tres vueltas que atraen y dispersan.' },
    { name: nm('mlaunch'), ...keys(['launcher']), note: 'Lanza al aire. Mantén el botón para subir, o salta al conectar.' },
    { name: 'Cadena aérea', ...keys(['light', 'light', 'light'], { air: true }), note: `${nm('ma1')}, ${nm('ma2')} y ${nm('ma3')}. Breve: el tercero estrella contra el suelo.` },
    { name: nm('mrelift'), ...keys(['launcher'], { air: true }), note: 'Vuelve a elevar. Una vez por vuelo.' },
    { name: nm('mplunge'), ...keys(['heavy'], { air: true }), note: 'Picado de punta, con onda de choque.' },
    { name: nm('mdodge'), ...keys(['dodge', 'light']), note: 'Barrido largo al salir de la esquiva.' },
    { name: nm('mcoda'), ...keys(['dodge', 'heavy']), won: 'teatro', note: 'Al salir de una esquiva. Un tajo, un silencio, y una segunda vuelta que levanta a todo el corro.' },
    { name: nm('mcontra'), ...keys(['parry', 'light']), note: 'Tras una parada. Rompe toda guardia.' },
    { name: nm('mrel'), ...keys(['light', 'light', 'swap', 'light']), from: 'vigilia', note: 'Relevo desde Vigilia: entra de un salto con la hoja por delante y detona lo que hayas sellado.' },
    { name: nm('marel'), ...keys(['light', 'swap', 'light'], { air: true }), from: 'vigilia', note: 'El mismo relevo en pleno vuelo.' },
  ],
  vigilia: [
    { name: 'Cadena de cuatro', ...keys(['light', 'light', 'light', 'light']), note: `${nm('v1')}, ${nm('v2')}, ${nm('v3')} y ${nm('v4')}. Ondas que buscan al rival; la última golpea en abanico.` },
    { name: 'Dejar sellos', input: () => 'acierta con una nota', note: 'Cada nota deja uno, hasta tres por enemigo. Duran ocho segundos. Meridiana los detona.' },
    { name: nm('vh1'), ...keys(['heavy']), note: 'Nota grave que aparta a todo el corro.' },
    { name: nm('vlarga'), ...keys(['heavy'], { hold: true }), note: 'Rayo de sonido. Puedes andar despacio y barrer con él mientras aguantes el botón.' },
    { name: nm('vsoplo'), input: (n) => `${n('light')} pegado al rival`, note: 'Empuja y aturde. Sale solo cuando tienes a alguien encima.' },
    { name: nm('vlh'), ...keys(['light', 'heavy']), note: 'Una onda que atraviesa a toda la fila.' },
    { name: nm('vllh'), ...keys(['light', 'light', 'heavy']), note: 'Nueve ondas en tres golpes de aire.' },
    { name: nm('vh2'), ...keys(['heavy', 'heavy']), note: 'La onda más ancha. Levanta del suelo.' },
    { name: nm('vlaunch'), ...keys(['launcher']), note: 'Escala que sube al enemigo en una espiral. Mantén el botón para subir con él.' },
    { name: 'Cadena aérea', ...keys(['light', 'light', 'light'], { air: true }), note: `${nm('va1')}, ${nm('va2')} y ${nm('va3')}. Llueve cristal sobre lo que haya debajo.` },
    { name: nm('vrelift'), ...keys(['launcher'], { air: true }), note: 'Vuelve a elevar. Una vez por vuelo.' },
    { name: nm('vpica'), ...keys(['heavy'], { air: true }), note: 'Nota grave que aplasta todo lo que haya bajo tus pies.' },
    { name: nm('vdodge'), ...keys(['dodge', 'light']), note: 'Tres ondas al salir de la esquiva.' },
    { name: nm('vcontra'), ...keys(['parry', 'light']), note: 'Tras una parada. Rompe toda guardia, en todo el corro.' },
    { name: nm('vrel'), ...keys(['light', 'light', 'swap', 'light']), from: 'meridiana', note: 'Relevo desde Meridiana: cinco ondas que sellan a todo el grupo.' },
    { name: nm('varel'), ...keys(['light', 'swap', 'light'], { air: true }), from: 'meridiana', note: 'El mismo relevo en pleno vuelo: sella a quien vuele contigo.' },
  ],
  barra: [
    { name: 'Cadena de cuatro', ...keys(['light', 'light', 'light', 'light']), note: `${nm('b1')}, ${nm('b2')}, ${nm('b3')} y ${nm('b4')}. El último manda al rival volando contra los demás.` },
    { name: nm('blh'), ...keys(['light', 'heavy']), note: 'Empujón de punta. También convierte al rival en bola.' },
    { name: nm('bllh'), ...keys(['light', 'light', 'heavy']), note: 'Cuatro vueltas que atraen al grupo y lo dispersan.' },
    { name: 'Cadena pesada', ...keys(['heavy', 'heavy', 'heavy']), note: `${nm('bh1')}, ${nm('bh2')} y ${nm('bh3')}. Rompe guardias.` },
    { name: `${nm('bh1')}, cargado`, ...keys(['heavy'], { hold: true }), note: 'Arrastra a Diavlo soltando chispas y golpea hacia arriba. Hasta 2,2 veces más daño.' },
    { name: nm('blaunch'), ...keys(['launcher']), note: 'Lanza al aire. Mantén el botón para subir, o salta al conectar.' },
    { name: 'Cadena aérea', ...keys(['light', 'light', 'light', 'light'], { air: true }), note: `${nm('ba1')}, ${nm('ba2')}, ${nm('ba3')} y ${nm('ba4')}, que estrella contra el suelo.` },
    { name: nm('brelift'), ...keys(['launcher'], { air: true }), note: 'Vuelve a elevar. Una vez por vuelo.' },
    { name: nm('bplunge'), ...keys(['heavy'], { air: true }), note: 'Caída en picado con onda de choque.' },
    { name: nm('bdodge'), ...keys(['dodge', 'light']), note: 'Barrido largo al salir de la esquiva.' },
    { name: nm('bcontra'), ...keys(['parry', 'light']), note: 'Tras una parada. Rompe toda guardia.' },
  ],
  trigo: [
    { name: 'Cadena de cuatro', ...keys(['light', 'light', 'light', 'light']), note: `${nm('t1')}, ${nm('t2')}, ${nm('t3')} y ${nm('t4')}. Cada gato salta a lo que señalas y araña.` },
    { name: 'Dejar marcas', input: () => 'acierta con un gato', note: 'Cada llamada deja una, hasta tres por enemigo. Duran ocho segundos. Diavlo las cobra con más daño y empuje.' },
    { name: nm('th1'), ...keys(['heavy']), note: 'Cinco gatos en línea recta, arrollándolo todo.' },
    { name: nm('tagarra'), ...keys(['heavy'], { hold: true }), note: 'Cuatro gatos se cuelgan de un enemigo cuatro segundos: anda y ataca mucho menos.' },
    { name: nm('tlh'), ...keys(['light', 'heavy']), note: 'Cuatro gatos, cada uno a un enemigo distinto.' },
    { name: nm('tllh'), ...keys(['light', 'light', 'heavy']), note: 'Caen del cielo sobre el grupo.' },
    { name: nm('th2'), ...keys(['heavy', 'heavy']), note: 'La estampida vuelve hacia ti y te trae a los de lejos.' },
    { name: nm('tlaunch'), ...keys(['launcher']), note: 'Lo levantan entre todos. Mantén el botón para subir con él.' },
    { name: 'Cadena aérea', ...keys(['light', 'light', 'light'], { air: true }), note: `${nm('ta1')}, ${nm('ta2')} y ${nm('ta3')}. Llueven gatos, que siempre caen de pie.` },
    { name: nm('trelift'), ...keys(['launcher'], { air: true }), note: 'Vuelve a elevar. Una vez por vuelo.' },
    { name: nm('tllueve'), ...keys(['heavy'], { air: true }), note: 'Seis gatos a la vez sobre lo que haya debajo.' },
    { name: nm('tdodge'), ...keys(['dodge', 'light']), note: 'Dos gatos cubren la retirada.' },
    { name: nm('tcontra'), ...keys(['parry', 'light']), note: 'Tras una parada. Rompe toda guardia, en todo el corro.' },
    { name: nm('tovillo'), ...keys(['dodge', 'heavy']), won: 'tejados', note: 'Al salir de una esquiva. Echa a rodar un ovillo que arrolla y levanta a todo el que pilla.' },
  ],
  pala: [
    { name: 'Cadena de cuatro', ...keys(['light', 'light', 'light', 'light']), note: `${nm('p1')}, ${nm('p2')}, ${nm('p3')} y ${nm('p4')}. El último entierra tres segundos a ligeros y medianos.` },
    { name: 'Arrancar', input: (n) => `${n('swap')}  ›  ${n('heavy')} junto a un enterrado`, note: 'Las manos lo sacan del suelo y lo lanzan con daño extra.' },
    { name: nm('ph1'), ...keys(['heavy']), note: 'Arranca un trozo de suelo y lo lanza. Se rompe contra el primero que encuentra.' },
    { name: nm('plh'), ...keys(['light', 'heavy']), note: 'Una vuelta entera que abre hueco. También tras dos golpes ligeros.' },
    { name: nm('pbarreno'), ...keys(['dodge', 'heavy']), won: 'mina', note: 'Al salir de una esquiva. Abre una grieta recta de siete metros que levanta a todo el que pilla.' },
    { name: nm('ph3'), ...keys(['heavy', 'heavy']), note: 'Salto y golpe al suelo: entierra a todo el corro.' },
    { name: nm('plaunch'), ...keys(['launcher']), note: 'Lanza al aire. Mantén el botón para subir, o salta al conectar.' },
    { name: 'Cadena aérea', ...keys(['light', 'light'], { air: true }), note: `${nm('pa1')} y ${nm('pa2')}, que estrella contra el suelo.` },
    { name: nm('prelift'), ...keys(['launcher'], { air: true }), note: 'Vuelve a elevar. Una vez por vuelo.' },
    { name: nm('pplunge'), ...keys(['heavy'], { air: true }), note: 'Cae de pie sobre la Pala, con onda de choque.' },
    { name: nm('pdodge'), ...keys(['dodge', 'light']), note: 'Barrido al salir de la carga de hombro.' },
    { name: nm('pcontra'), ...keys(['parry', 'light']), note: 'Tras una parada. Rompe toda guardia.' },
  ],
  manos: [
    { name: 'Cadena de cuatro', ...keys(['light', 'light', 'light', 'light']), note: `${nm('n1')}, ${nm('n2')}, ${nm('n3')} y ${nm('n4')}. La última lanza una onda que aparta al grupo.` },
    { name: nm('nh1'), ...keys(['heavy']), note: 'Agarra a uno y lo lanza contra los demás, hacia donde señales. A élites y jefes no los levanta: les da con el casco.' },
    { name: 'Arrancar', input: (n) => `${n('heavy')} junto a un enterrado`, note: 'Lo saca del suelo y lo lanza con mucho más daño, a él y a quien se lleve por delante.' },
    { name: 'Golpe y agarrón', ...keys(['light', 'light', 'heavy']), note: 'El agarrón entra desde cualquier punto de la cadena.' },
    { name: nm('nlaunch'), ...keys(['launcher']), note: 'Lanza al aire. Mantén el botón para subir, o salta al conectar.' },
    { name: 'Cadena aérea', ...keys(['light', 'light', 'light'], { air: true }), note: `${nm('na1')}, ${nm('na2')} y ${nm('na3')}, que estrella contra el suelo.` },
    { name: nm('nrelift'), ...keys(['launcher'], { air: true }), note: 'Vuelve a elevar. Una vez por vuelo.' },
    { name: nm('nplunge'), ...keys(['heavy'], { air: true }), note: 'Los dos puños contra el suelo, con onda de choque.' },
    { name: nm('ndodge'), ...keys(['dodge', 'light']), note: 'Sigue la carga y embiste con el hombro.' },
    { name: nm('ncontra'), ...keys(['parry', 'light']), note: 'Tras una parada. Rompe toda guardia.' },
  ],
  penultima: [
    { name: 'Tres y a la vaina', ...keys(['light', 'light', 'light']), note: `${nm('k1')}, ${nm('k2')} y ${nm('k3')}. Al envainar, los ecos de las balas estallan en cortes.` },
    { name: nm('kraf'), combo: { seq: ['light', 'light', 'light'], pause: true }, input: (n) => `${n('light')}  ›  ${n('light')}  ›  espera  ›  ${n('light')}`, note: 'Cinco cortes seguidos, si se hace una pausa tras el segundo.' },
    { name: nm('kh1'), ...keys(['heavy']), note: 'Desenvaina y corta todo lo que haya en línea.' },
    { name: nm('kcarga'), ...keys(['heavy'], { hold: true }), note: 'El corte aparece sobre el objetivo, a distancia. Suelta justo al brillar la vaina para hacer más daño.' },
    { name: nm('klh'), ...keys(['light', 'heavy']), note: 'Dos cortes cruzados. También tras dos golpes ligeros.' },
    { name: nm('klaunch'), ...keys(['launcher']), note: 'Lanza al aire. Mantén el botón para subir, o salta al conectar.' },
    { name: 'Tres en el aire', ...keys(['light', 'light', 'light'], { air: true }), note: `${nm('ka1')}, ${nm('ka2')} y ${nm('ka3')}.` },
    { name: nm('krelift'), ...keys(['launcher'], { air: true }), note: 'Vuelve a elevar. Una vez por vuelo.' },
    { name: nm('kplunge'), ...keys(['heavy'], { air: true }), note: 'Cae en vertical y parte el suelo en línea.' },
    { name: nm('kdodge'), ...keys(['dodge', 'light']), note: 'Corte largo al salir de la esquiva.' },
    { name: nm('kcuatro'), ...keys(['dodge', 'heavy']), won: 'ronda', note: 'Al salir de una esquiva. Una línea de Ina y dos tajos más que pone el Oni, a todo el corro.' },
    { name: nm('kcontra'), ...keys(['parry', 'light']), note: 'Tras una parada. Rompe toda guardia.' },
  ],
  ultima: [
    { name: 'Seis balas', ...keys(['light', 'light', 'light', 'light', 'light', 'light']), note: 'Tiros rápidos que mantienen en el aire a quien ya vuela. La sexta pega el doble. Se recarga sola.' },
    { name: 'Dejar ecos', input: () => 'acierta con una bala', note: 'Cada bala deja uno, hasta seis por enemigo. Duran ocho segundos. Estallan todos al envainar Penúltima.' },
    { name: nm('rh1'), ...keys(['heavy']), note: 'Atraviesa a todos los que haya en línea.' },
    { name: nm('rfan'), ...keys(['heavy'], { hold: true }), note: 'Vacía el tambor en abanico.' },
    { name: nm('rlaunch'), ...keys(['launcher']), note: 'Lanza al aire. Mantén el botón para subir, o salta al conectar.' },
    { name: 'Tiros en el aire', ...keys(['light', 'light', 'light'], { air: true }), note: 'Mientras dispara, casi no cae.' },
    { name: nm('rah'), ...keys(['heavy'], { air: true }), note: 'Perforante, desde arriba.' },
    { name: nm('rrelift'), ...keys(['launcher'], { air: true }), note: 'Dispara hacia abajo y sube con quien tenga cerca. Una vez por vuelo.' },
    { name: nm('rcontra'), ...keys(['parry', 'light']), note: 'Tras una parada. No gasta bala y rompe toda guardia.' },
  ],
};

const RESONANCE: readonly Move[] = [
  { name: 'Subirla', input: () => 'varía', note: 'Cada movimiento distinto suma; repetirlo suma cada vez menos, y a la cuarta resta. Parar, esquivar en el último instante, romper guardias y relevar armas suman mucho.' },
  { name: 'Perderla', input: () => 'no te dejes dar', note: 'Un golpe recibido cuesta más de un rango. Dejar de pelear la vacía.' },
  { name: 'Qué da', input: () => 'cinco rangos', note: 'Cada uno añade un 8 % de daño, viste los golpes y suma una capa de música. También llena antes el Repique.' },
];

/** Los movimientos propios de un arma. Los nombres salen de los datos de combate. */
/** Los capítulos que ha terminado quien se está mirando. Lo dice el juego. */
export const learnt = { won: [] as readonly string[] };
const earned = (m: Move): Move => (m.won && !learnt.won.includes(m.won) ? { ...m, locked: `Se gana en su capítulo, «${LEVELS[m.won].name}».` } : m);
export const movesOf = (w: WeaponId): readonly Move[] => WEAPON_MOVES[w].map(earned);

/** Lista de golpes de la pausa, por apartados. */
export const moveList = (c: Character): readonly MoveGroup[] => [
  { title: 'Las dos armas', moves: SHARED(c) },
  ...c.def.weapons.map((w) => ({ title: `${WEAPONS[w].name}: ${WEAPONS[w].style}`, moves: movesOf(w) })),
  { title: 'Resonancia', moves: RESONANCE },
];
