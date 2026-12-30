import type { ChapterText } from './tipos';

/*
 * Todo lo que se lee en los capítulos de personaje, uno detrás de otro.
 * Se puede cambiar cualquier frase, añadir renglones o quitarlos.
 * Cada renglón de una conversación es: ['quién habla', 'lo que dice'].
 */

// ─── MARIO · «¿Dónde está el gato?» ───────────────────────────────────────────
export const MARIO_TEXT: ChapterText = {
  title: '¿Dónde está el gato?',
  intro: 'Un pueblo de tejados. Son las cuatro de la tarde desde hace mucho.',
  hook: 'Chupito, su gato favorito, no ha venido a cenar. Y Chupito no perdona una cena.',

  talks: {
    inicio: [
      ['Mario', 'Chupito. Chupitooo. Que hay boquerones.'],
      ['Mario', 'Nada. Tres días sin venir a cenar. Este gato ha faltado a mi boda, pero a una cena, nunca.'],
      ['Chupito', '¿Miau?'],
      ['Mario', '¡Ahí! No te muevas. Bueno, muévete, que eres un gato. Pero poco.'],
    ],
    bifurcacion: [
      ['Mario', 'A ver. Por aquí maúllan dos. O tres.'],
      ['Mario', 'El de Chupito es el que suena a que le debes algo.'],
    ],
    contrapesos: [
      ['Mario', 'Gatos en una gatera. Un puente que baja. Ingeniería.'],
      ['Mario', 'Lo malo es la hora: a las cuatro, un gato quieto es un gato dormido.'],
    ],
    mercado: [
      ['Mario', 'El mercado. Aquí huele a sardina de la buena.'],
      ['Mario', 'Y a Mudo. Vaya por Dios. ¿Nadie duerme la siesta en este pueblo?'],
    ],
    porton: [
      ['Mario', '«Palacio de la Marquesa. Se admiten gatos. Dueños, no».'],
      ['Mario', 'Pues hoy sí.'],
    ],
    entrada: [
      ['La Marquesa', '¿Quién osa? ¿Y por qué huele a cerveza?'],
      ['Mario', 'Buenas. Busco un gato. Naranja, con cara de haber pagado él la ronda.'],
      ['La Marquesa', 'Tengo cuarenta y uno. Son mi colección. No se tocan, no se prestan y no se acarician a contrapelo.'],
      ['Mario', 'Señora, los gatos no se coleccionan. Se les abre la puerta y ya vienen ellos.'],
      ['La Marquesa', 'Qué ordinariez. Me quedaré también con los tuyos.'],
    ],
    enfado: [
      ['La Marquesa', '¡Me has despeinado! ¡Soy de bronce y me has despeinado!'],
      ['Mario', 'Uy. Las tres de la mañana. Conozco esos ojos.'],
    ],
    rendida: [
      ['La Marquesa', 'Está bien. Llévatelos. Todos se van siempre.'],
      ['Chupito', 'Miau.'],
      ['Mario', '¿Cómo que detrás de la oreja? …Ah. Que a la señora no la ha rascado nadie. Nunca.'],
    ],
    final: [
      ['La Marquesa', 'Doscientos años en este tejado… y nadie había dado con el sitio.'],
      ['Mario', 'Detrás de la oreja izquierda. Es siempre ahí. Me lo ha dicho Chupito.'],
      ['Chupito', 'Prrr.'],
      ['Mario', 'O sea, que no te había robado. Que te quedaste tú, para que no estuviera sola.'],
      ['Mario', '…La cena es a las nueve. Tráela, si cabe por la puerta.'],
    ],
  },

  goals: {
    maullido: 'Sigue los maullidos de Chupito',
    azotea: 'Quítate de encima a los Mudos',
    contrapesos: 'Cruza antes de que los gatos se duerman',
    mercado: 'Cruza el mercado de la sardina',
    palacio: 'Entra en el palacio de la Marquesa',
    marquesa: 'Habla con la Marquesa. O lo que surja',
  },

  tips: {
    gatera: 'Una gatera. Saca Habladurías con {swap} y manda un gato con {light}: abrirá desde dentro.',
    puente: 'Las gateras de lejos también valen: mírala y pulsa {light}. Llegan a once metros.',
    pesos: 'Esta pide dos gatos a la vez: {light} {light}. Cuando se duermen, el puente se va.',
    toldos: 'Tres gatos y salen los toldos. Una estampida con {heavy} los mete de golpe. Sube sin entretenerte.',
    ovillo: 'Hay una gatera de lana en la torre: acércate y manda un gato con {light}. Caerá un ovillo que se lleva por delante a quien pille.',
    gancho: 'La veleta aguanta tu peso: salta y engánchala con {hook}.',
    porton: 'Un portón de cuatro gatos. {heavy} los manda en estampida.',
    jefa: 'Un ovillo y se olvida de todo: dos gatos a una gatera de lana y aprovecha.',
  },

  finds: {
    impostor1: 'Un gato gris te mira. No es Chupito. Este te debe dinero.',
    impostor2: 'Una gata negra te mira. No es Chupito. Chupito no juzga tanto.',
    cartel1: 'Un cartel: «Se busca gato. Responde al nombre de Alcalde. Era el alcalde».',
    cartel2: 'Un cartel: «Se busca gato. Y a este otro. Y a los del número doce, también».',
    cartel3: 'Una placa: «Gata de bronce, regalo del marqués. Va arriba del todo, donde no moleste».',
  },

  places: {
    azotea: 'La azotea de la siesta',
    palomar: 'El palomar',
    contrapesos: 'La calle de los contrapesos',
    toldos: 'Los toldos',
    mercado: 'El mercado de la sardina',
    antesala: 'La puerta del palacio',
  },

  boss: { name: 'La Marquesa', title: 'Coleccionista de gatos', mercy: 'Ráscale detrás de la oreja: {light}' },

  ending: {
    title: 'El gato estaba bien',
    text: 'Chupito vuelve a cenar todas las noches, a las nueve. Desde entonces hay que dejar abierta también la puerta grande.',
    rest: 'Quedarse un rato en el tejado',
    rematch: 'Volver a buscar al gato',
  },

  prize: {
    move: 'Movimiento nuevo: «El ovillo de la Marquesa». Con Habladurías, esquiva y golpe fuerte.',
    look: 'Aspecto nuevo: «Marqués de los tejados». Se pone en «Sin Campana», Maestría, Mario.',
  },
};

// ─── PANO · «El fondo de la mina» ────────────────────────────────────────────
export const PANO_TEXT: ChapterText = {
  title: 'El fondo de la mina',
  intro: 'El turno de noche bajó y no ha subido. Falta un turno entero de campanas.',
  hook: 'Tres compañeros siguen abajo. Todos dan la mina por perdida. Pano, no.',

  talks: {
    inicio: [
      ['Pano', 'Telmo. Bruna. Nico. Bajaron con luz para doce horas.'],
      ['Pano', 'Arriba dicen que ya no hay nada que hacer.'],
      ['Pano', 'Arriba se dicen muchas cosas. Se está cómodo, arriba.'],
    ],
    pozo: [
      ['Pano', 'El pozo. Aquí enseñé a Nico a escuchar la piedra.'],
      ['Pano', 'La buena canta. La mala se calla justo antes.'],
    ],
    telmo: [
      ['Telmo', 'Esa forma de picar la conozco. Pega como si pidiera perdón.'],
      ['Pano', '¿Puedes andar, viejo?'],
      ['Telmo', 'Puedo alumbrar. Con el torno te abro la galería y te sigo con el foco.'],
      ['Telmo', 'Hay algo ahí abajo, Pano. No es la mina que se cae. Es algo que la tira.'],
    ],
    lago: [
      ['Pano', 'Aire malo. La llama se encoge.'],
      ['Pano', 'Golpes. Tres, y tres, y tres. Esa es Bruna: siempre contando.'],
    ],
    bruna: [
      ['Bruna', 'Cuatrocientos doce. Cuatrocientos doce golpes, y ya iba a cambiar de brazo.'],
      ['Pano', 'Te he oído desde el primero.'],
      ['Bruna', 'La grúa aún tira. Os tiendo la pasarela, y si queda pólvora, la bajo donde digas.'],
      ['Bruna', 'Nico siguió la galería vieja. Quería avisar arriba. Siempre corre, ese crío.'],
    ],
    huida: [
      ['Pano', 'La galería vieja. Los puntales están podridos.'],
      ['Pano', 'La piedra acaba de callarse.'],
    ],
    nico: [
      ['Nico', '¡Maestro! He aguantado el puntal. Dos turnos. No me he movido.'],
      ['Pano', 'Ya puedes soltarlo.'],
      ['Nico', '…No sé cómo se hace.'],
      ['Pano', 'Primero una mano. Eso es. Ahora estoy yo.'],
    ],
    refugio: [
      ['Telmo', 'Somos cuatro. Hay salida por la cantera. Pero ahí duerme eso.'],
      ['Bruna', 'Le quitamos a la montaña todo lo que tenía dentro, y nadie apuntaló.'],
      ['Nico', '¿Y si esperamos a que se vaya?'],
      ['Pano', 'Una deuda no se va. Se paga o la paga otro.'],
    ],
    entrada: [
      ['Pano', 'Así que eres tú. El hueco que dejamos.'],
      ['Telmo', '¡Cuando se apague, búscalo con la lámpara! ¡Yo te lo marco!'],
    ],
    hundimiento: [
      ['Bruna', '¡Se lleva el suelo! ¡Quédate en el centro!'],
      ['Nico', '¡Si una losa tiembla, sal de ahí! ¡Yo las vuelvo a subir!'],
    ],
    rendido: [
      ['Pano', 'Mira dentro. No es rabia. Está vacío, y le duele.'],
      ['Telmo', 'Acaba, muchacho. Con respeto.'],
    ],
    final: [
      ['Nico', 'Luz. Eso de ahí es luz de fuera.'],
      ['Telmo', 'Treinta años picando hacia abajo, y la salida estaba detrás.'],
      ['Pano', 'Mañana volvemos.'],
      ['Bruna', '¿A picar?'],
      ['Pano', 'A apuntalar.'],
    ],
  },

  goals: {
    bajar: 'Baja a la mina',
    telmo: 'Encuentra a Telmo en el fondo del pozo',
    vias: 'Sigue las vías y encuentra por dónde picar',
    bruna: 'Sigue los golpes de Bruna',
    nico: 'Alcanza a Nico en la galería vieja',
    derrumbe: 'Sácalos por la cantera',
  },

  tips: {
    lampara: 'Tu lámpara alumbra hacia donde miras. A los Tiznados los deslumbra: apúntales con {move} antes de que lleguen.',
    pared: 'La luz enseña la piedra floja. Ábrela con la Pala: {heavy} cuenta el doble.',
    telmo: 'Alguien golpea detrás de una pared. Pasa la luz por la roca hasta que brille.',
    grisu: 'Lo rojo es grisú. Dale un golpe, apártate y que los pille a ellos: a los Cascajos los abre de una vez.',
    tres: 'Azul, piedra floja. Rojo, grisú. Solo una lleva a alguna parte.',
    lago: 'Aire malo: la lámpara casi no alumbra. Los hongos marcan los bordes. {jump} y sigue los golpes.',
    huida: '¡Corre! Salta los escombros con {jump} y tira la pared con {heavy}.',
    jefe: 'Cuando se esconda, búscalo con la lámpara. Si lo alumbras antes de que brote, se queda abierto.',
  },

  finds: {
    placa: 'Una placa: «En esta casa no se da a nadie por perdido». Debajo, a navaja: «Más os vale».',
    casco: 'Un casco pequeño. Por dentro, bordado: «Nico. Si lo encuentras, estoy cerca».',
    tiza: 'Rayas de tiza, de cinco en cinco. Bruna contaba los turnos. Se paran en el de anoche.',
    canario: 'Una jaula abierta. Alguien soltó al canario antes que a sí mismo.',
    carta: 'Un papel doblado: «Queridos padres: hoy he aprendido a escuchar la piedra».',
  },

  places: {
    bocamina: 'La bocamina',
    pozo: 'El pozo',
    vias: 'La galería de vías',
    lago: 'El lago negro',
    huida: 'La galería vieja',
    refugio: 'El refugio',
  },

  boss: { name: 'El Derrumbe', title: 'El hueco que dejaron', mercy: 'Busca el corazón de la piedra: {light}' },

  ending: {
    title: 'Subieron los cuatro',
    text: 'El turno de noche salió por la cantera al amanecer. Desde entonces, nadie baja sin que otro cuente los que suben.',
    rest: 'Quedarse un rato en la cantera',
    rematch: 'Volver a bajar a la mina',
  },

  prize: {
    move: 'Movimiento nuevo: «Barreno». Con la Pala, esquiva y golpe fuerte.',
    look: 'Aspecto nuevo: «Capataz del último turno». Se pone en «Sin Campana», Maestría, Pano.',
  },
};
