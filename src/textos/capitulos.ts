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

// ─── YUGEN · «Concierto para nadie» ───────────────────────────────────────────
export const YUGEN_TEXT: ChapterText = {
  title: 'Concierto para nadie',
  intro: 'Un teatro parado en mitad de un compás. Las lámparas no se apagan. Nadie tose.',
  hook: 'Durante dos inviernos, Yugen tocó en la puerta de este teatro. Hoy la puerta está abierta.',

  talks: {
    inicio: [
      ['Yugen', 'Dos inviernos tocando en esa acera. Nunca vi el vestíbulo por dentro.'],
      ['Una voz', 'Chist. Más bajo. Están en mitad de un compás.'],
      ['Yugen', '¿Quién habla?'],
      ['El apuntador', 'El apuntador. Yo solo digo lo que falta. Y aquí falta música.'],
    ],
    ensayo: [
      ['El apuntador', 'Los acomodadores no dejan pasar a nadie con la función empezada.'],
      ['Yugen', '¿Y cuándo empezó?'],
      ['El apuntador', 'Esa es la cuestión. No me acuerdo.'],
    ],
    telar: [
      ['El apuntador', 'El telar. De aquí cuelga todo lo que el público cree que es cielo.'],
      ['Yugen', 'Desde la calle se oía crujir. Yo pensaba que era el viento.'],
    ],
    mar: [
      ['El apuntador', 'Segundo acto. Una tormenta. Seis hombres daban a la manivela para hacer las olas.'],
      ['Yugen', '¿Dónde están?'],
      ['El apuntador', 'Se fueron a cenar. Dijeron que volvían para los aplausos.'],
    ],
    bosque: [
      ['El apuntador', 'Tercer acto. Un bosque de noche. Aquí se perdía la soprano, todas las veces.'],
      ['Yugen', 'Hay trajes moviéndose. No hay nadie dentro.'],
      ['El apuntador', 'Se saben el papel. Es más de lo que puedo decir de algunos tenores.'],
    ],
    camerino: [
      ['El apuntador', 'El escenario está detrás de ese telón. Está él. Está la sala llena.'],
      ['Yugen', 'Llena no se oye así. Llena se oye aunque callen.'],
      ['El apuntador', '…Ya. Yo también llevo un rato pensándolo.'],
      ['El apuntador', 'No le dejes solo en el último compás. Es lo único que te apunto.'],
    ],
    entrada: [
      ['El Director', 'Llega tarde. La entrada de solista era hace once años.'],
      ['Yugen', 'Estaba en la puerta. Bastaba con abrir.'],
    ],
    silencio: [
      ['El Director', 'Basta. Ni una nota más. Mientras no suene la última, no se acaba.'],
      ['El apuntador', 'Se ha llevado el sonido. ¡Mírale las manos! ¡Un director no sabe mentir con las manos!'],
    ],
    rendido: [
      ['El Director', 'Si toca la última nota, se levantarán. Y se irán.'],
      ['Yugen', 'Ya se fueron. Dejaron los abrigos para que no te dieras cuenta.'],
      ['El Director', 'Entonces… ¿para quién he dirigido todo este tiempo?'],
      ['Yugen', 'Para mí. Se oía desde la acera.'],
    ],
    final: [
      ['El Director', 'Ha entrado medio tiempo tarde.'],
      ['Yugen', 'Lo sé.'],
      ['El Director', 'No lo cambie nunca.'],
      ['El apuntador', 'Y ahora… telón.'],
    ],
  },

  goals: {
    vestibulo: 'Enciende las dos lámparas del vestíbulo',
    ensayo: 'Sube al telar desde la sala de ensayo',
    telar: 'Cruza el telar por los decorados colgados',
    mar: 'Atraviesa el mar pintado',
    bosque: 'Cruza el bosque del tercer acto',
    llaves: 'Toca las tres voces y abre el camerino',
    director: 'Sal al escenario',
  },

  tips: {
    clara: 'Con Vigilia ({swap}), las notas sueltas dan luz: {light} hacia cada lámpara.',
    foco: 'Un foco apagado. Dale una nota clara ({light}) cuando los tengas debajo: se quedan en blanco.',
    grave: 'Las notas graves mueven las tarimas: {heavy} junto al timbal. No se guardan mientras estés encima.',
    larga: 'La nota larga corre los decorados: mantén {heavy} apuntando al tubo hasta que la nube llegue.',
    marea: 'Cada grave cambia la marea: suben unas olas y bajan las otras.',
    luna: 'Dale luz a la luna ({light}) y cruza por su reflejo antes de que se apague.',
    llaves: 'Oro, notas sueltas. Rojo, graves. Azul, la nota larga.',
    jefe: 'Los focos y los contrapesos siguen oyéndote. Llévalo debajo y tócales su nota.',
    silencio: 'No se oye nada: mírale las manos. La nota larga ({heavy} mantenido), sobre él, le quita el sonido.',
  },

  finds: {
    programa: 'Un programa de mano: «Concierto en la noche de gala. Solista: por confirmar». La fecha está arrancada.',
    abrigo: 'Un abrigo de pie, solo. En el bolsillo, dos entradas sin cortar.',
    cuerda: 'Un nudo con una nota: «No soltar hasta los aplausos». La cuerda está blanca de polvo.',
    concha: 'Una concha de cartón. Al oído se oye cartón.',
    espejo: 'En el espejo del camerino, a carmín: «El de la puerta toca mejor que nosotros. Que alguien le abra».',
  },

  places: {
    vestibulo: 'El vestíbulo',
    telar: 'El telar',
    mar: 'El mar pintado',
    bosque: 'El bosque del tercer acto',
    camerino: 'El camerino',
  },

  boss: { name: 'El Director', title: 'La última nota no se toca', mercy: 'Toca el último compás: {light}' },

  ending: {
    title: 'Un solo aplauso',
    text: 'La función terminó once años tarde. En la sala no quedaba nadie, y aun así alguien aplaudió desde la concha del apuntador.',
    rest: 'Quedarse un rato en el escenario',
    rematch: 'Volver a pedir la vez',
  },

  prize: {
    move: 'Movimiento nuevo: «Coda». Con Meridiana, esquiva y golpe fuerte.',
    look: 'Aspecto nuevo: «Noche de gala». Se pone en «Sin Campana», Maestría, Yugen.',
  },
};

// ─── INA · «La última ronda» ─────────────────────────────────────────────────
export const INA_TEXT: ChapterText = {
  title: 'La última ronda',
  intro: 'Llueve. No hay nadie en la calle. En la plaza, el reloj lleva parado desde las siete.',
  hook: 'Anoche Ina llamó a su Oni y no vino nadie. Esta mañana había una carta bajo la puerta.',

  talks: {
    inicio: [
      ['Ina', '«Última ronda. Cinco mesas. Luego, yo». Sin firma.'],
      ['Ina', 'Tira de la cuerda. Nada. No tira nadie del otro lado.'],
      ['Ina', 'Bien. A pie, entonces.'],
    ],
    sereno: [
      ['El Sereno', 'Las siete. Y lloviendo.'],
      ['Ina', 'Nos vimos una vez. Me fui antes de acabar.'],
      ['El Sereno', 'Se fue usted corriendo. Aquí no corre nadie, señorita.'],
    ],
    serenoFin: [
      ['El Sereno', 'Las ocho. Y sereno.'],
      ['Ina', 'Uno.'],
    ],
    plaza: [
      ['Ina', 'El reloj ha andado una hora.'],
      ['Ina', 'Quedan cuatro. Cinco finales que dejé a medias, y alguien los ha puesto en fila.'],
    ],
    canal: [
      ['La Esgrimista', 'Dijiste «mañana». He venido todas las mañanas.'],
      ['Ina', 'Es de noche.'],
      ['La Esgrimista', 'Por si acaso.'],
    ],
    canalFin: [['La Esgrimista', 'Ya está. Qué descanso.'], ['Ina', 'Sí.']],
    casino: [
      ['El Crupier', 'Señora. Le guardo la mano desde aquella noche. No la he mirado.'],
      ['Ina', '¿Es buena?'],
      ['El Crupier', 'Ese dato va aparte.'],
    ],
    casinoFin: [['El Crupier', 'Pareja de doses.'], ['Ina', 'Hice bien en levantarme.']],
    hotel: [
      ['El Portero', 'Completo.'],
      ['Ina', 'No busco habitación.'],
      ['El Portero', 'Nadie pasa si no me quita de en medio. Lo decía el contrato. Usted se dio la vuelta.'],
    ],
    hotelFin: [['El Portero', 'Pase. No hay nadie dentro. Nunca hubo nadie.'], ['Ina', 'Lo sé.']],
    azotea: [
      ['La Sombra', 'A mí no me dejaste a medias. A mí ni me viste.'],
      ['Ina', 'Te vi.'],
      ['La Sombra', '¿Y por qué no…?'],
      ['Ina', 'Estabas mintiendo. Esperaba a que dejaras de hacerlo.'],
    ],
    azoteaFin: [['La Sombra', 'Eso último iba en serio.'], ['Ina', 'Se notó.']],
    cuerda: [
      ['Ina', 'Nada. No viene.'],
      ['Ina', 'Un respiro, al menos. Y temple para el siguiente.'],
    ],
    entrada: [
      ['El Oni', 'Doce.'],
      ['Ina', 'Fuiste tú. Las cinco cartas.'],
      ['El Oni', 'Me llamas siempre al final. Cuando ya está todo decidido. Diez segundos, y a la vaina.'],
      ['El Oni', 'Hoy no obedezco. Hoy hago lo que hagas tú. A ver si te gusta.'],
    ],
    cuatro: [
      ['El Oni', 'Tú tienes dos manos.'],
      ['Ina', 'Ya.'],
      ['El Oni', 'Yo llevo años usando solo las que me dejas.'],
    ],
    rendido: [
      ['El Oni', 'Acaba. Coleccionas finales.'],
      ['Ina', 'Este no.'],
      ['El Oni', '…'],
      ['Ina', 'Diez segundos. Los pido yo. El último golpe lo eliges tú.'],
      ['El Oni', 'Y si digo que no, no vengo.'],
      ['Ina', 'Si dices que no, no te llamo.'],
    ],
    final: [
      ['El Oni', 'A la vez.'],
      ['Ina', 'A la vez.'],
      ['Ina', '…Ha dejado de llover.'],
      ['El Oni', 'Es la una. Cierran.'],
    ],
  },

  goals: {
    calle: 'Sube por la calle de los Faroles',
    ronda: 'Gana los cuatro duelos que quedan, en el orden que quieras',
    oni: 'Vuelve a la plaza. Son las doce',
  },

  tips: {
    temple: 'Quieta delante de él, se cierra un círculo a tus pies: es el temple. Con prisa se pierde.',
    responder: 'Con el círculo cerrado, deja que falle: para ({parry}) o esquiva ({dodge}). Se abre un hueco. Responde.',
    esgrimista: 'Dos, o tres. Cuenta los destellos antes de responder.',
    crupier: 'Sus cartas se devuelven: {parry} en el destello.',
    portero: 'De frente es una puerta. Solo se descubre al pegar, o por la espalda.',
    sombra: 'Miente con el cuerpo. El destello no miente: espera a verlo.',
    copia: 'Repite lo que hagas tú: corte por corte, bala por bala. Si esperas, espera.',
  },

  finds: {
    paraguas: 'Un paraguas abierto en mitad de la plaza, sin nadie debajo. Por dentro está seco.',
    tranvia: 'Un billete de tranvía picado siete veces. Todas a las siete.',
    ficha: 'Una ficha de cincuenta. Por detrás, a lápiz: «Volverá».',
    llave: 'La llave de la 505. En el casillero hay quinientas cuatro, todas colgadas.',
    veleta: 'Una veleta que señala a la plaza. No hace viento.',
  },

  places: {
    parada: 'La última parada',
    plaza: 'La plaza del Reloj',
    canal: 'El muelle',
    casino: 'El As de Copas',
    hotel: 'Hotel Último',
    azotea: 'Los tejados',
  },

  boss: { name: 'El Oni', title: 'Hoy no obedece', mercy: 'Envaina: {light}' },

  ending: {
    title: 'A la vez',
    text: 'El reloj dio la una. Se encendió una ventana, luego otra. Nadie supo quién había ganado; no se les ocurrió preguntarlo.',
    rest: 'Quedarse un rato en la plaza',
    rematch: 'Volver a jugar la ronda',
  },

  prize: {
    move: 'Movimiento nuevo: «A cuatro manos». Con Penúltima, esquiva y golpe fuerte.',
    look: 'Aspecto nuevo: «Media máscara». Se pone en «Sin Campana», Maestría, Ina.',
  },
};

// ─── LA TAÑEDORA · «La primera grieta» ───────────────────────────────────────
/** Lo que dice el botón de la definitiva en este capítulo: con el tiempo en marcha y con el tiempo parado. */
export const TIME_BUTTON = { run: 'Parar', hold: 'Seguir' };
export const TANEDORA_TEXT: ChapterText = {
  title: 'La primera grieta',
  intro: 'La noche en que se rompió la Campana. Otra vez.',
  hook: 'Todo el barrio recuerda el silencio. Ella es la única que recuerda el ruido.',

  talks: {
    inicio: [
      ['La Tañedora', 'La calle de los Fundidores. Con luces en las ventanas.'],
      ['La Tañedora', 'Esto ya ha pasado. Está pasando. Se cae y se vuelve a caer.'],
      ['La Tañedora', 'Un recuerdo no sabe seguir. Pero este me hace caso: si digo «para», para.'],
    ],
    oria: [
      ['Oria, la fundidora', '¡Niña! ¡La Mano no se detiene!'],
      ['Oria, la fundidora', 'La hicimos para dar las horas, porque la Campana pesaba demasiado para nadie. ¡Y está dando una que no existe!'],
      ['La Tañedora', 'Maestra. Esa noche no te contesté.'],
      ['La Tañedora', 'Subo yo.'],
    ],
    esquirlas: [
      ['La Tañedora', 'Trozos de Campana que ya no quieren ser Campana.'],
    ],
    badajo: [
      ['La Tañedora', 'Los badajos. Se soltaron todos, y siguieron tocando el aire.'],
      ['La Tañedora', 'Tenía doce años. Pasé por aquí corriendo, con los ojos cerrados.'],
    ],
    respiradero: [
      ['La Tañedora', 'El aire del horno sube. El sonido se queda.'],
      ['La Tañedora', 'Uno me lleva y el otro me sujeta. Nunca a la vez.'],
    ],
    campanario: [
      ['Oria, la fundidora', '¡Si da una más, la Campana cae sobre el barrio!'],
      ['La Tañedora', 'Lo sé, maestra. La oí.'],
    ],
    instante: [
      ['La Tañedora', 'Las tejas. Hay un momento en que hacen escalera.'],
      ['La Tañedora', 'Entonces fue suerte. Hoy no me hace falta.'],
    ],
    labio: [
      ['La Tañedora', 'Aquí estaba la grieta. Aún no llega al borde.'],
      ['La Tañedora', 'Tiene el ancho de un brazo. Del mío, con doce años.'],
    ],
    entrada: [
      ['La Tañedora', 'Ya has tocado bastante.'],
      ['La Mano que Tañó', '…'],
      ['La Tañedora', 'No es una pregunta.'],
    ],
    chasquido: [
      ['La Tañedora', 'Un chasquido. Y se para… lo mío también.'],
      ['La Tañedora', 'Claro. ¿Quién si no iba a saber de horas?'],
    ],
    rendido: [
      ['La Tañedora', 'Te hicieron para no parar. No es culpa tuya.'],
      ['La Tañedora', 'Pero la grieta sigue abriéndose. Alguien tiene que sujetarla desde dentro.'],
      ['La Tañedora', 'Ya sé cómo acaba esta parte.'],
    ],
    final: [
      ['Oria, la fundidora', '¡Saca el brazo, niña! ¡El bronce aún está caliente!'],
      ['La Tañedora', 'Si lo saco, suena. Y si suena, cae.'],
      ['La Tañedora', 'Por eso nadie la oyó romperse. Se rompió conmigo dentro.'],
      ['La Tañedora', 'Ella se quedó mi brazo. Yo me quedé su voz. Y el barrio, a medio caer: que es otra forma de estar de pie.'],
    ],
  },

  goals: {
    calle: 'Sube por la calle de los Fundidores',
    torre: 'Trepa por la torre partida',
    esquirlas: 'Acalla las esquirlas',
    badajos: 'Cruza el paso de los badajos',
    respiradero: 'Sube con el aire del horno',
    campanario: 'Despeja el campanario',
    tejas: 'Encuentra el instante en que las tejas hacen escalera',
    mano: 'Que la Mano no dé una más',
  },

  tips: {
    para: '{burst} para el tiempo. {burst} otra vez, y sigue. Páralo con los cascotes en alto.',
    sube: 'En marcha, los trozos de torre te llevan. Parados, esperan.',
    onda: 'La campanada se ve cuando el tiempo está parado. Y si se ve, se pisa.',
    guarda: 'Con el tiempo parado, tus golpes se guardan. {burst}: suenan todos juntos. En la pelea hay que coger aliento entre una vez y otra.',
    fuelle: 'Sus gotas se quedan en el aire si paras el tiempo. Golpéalas y vuelven a él al soltarlo.',
    badajo: 'Un badajo parado en medio es una pared. Suelta el tiempo y prueba en otro momento.',
    aire: 'El aire solo sube con el tiempo en marcha; la campanada solo sujeta parada. Cambia arriba, en pleno salto.',
    yunque: 'En marcha, el Yunque suena y no le duele. Parado, no puede sonar.',
    tejas: 'Páralas cuando la primera te quede a mano.',
    mano: 'Párala a mitad de un golpe y colócate donde no esté.',
    agarra: 'Si te coge: {burst} o {dodge}, y se abre.',
    chasquido: 'El tiempo lo ha parado ella. Apártate de las gotas, o golpéalas: al soltarlo, van a donde apunten.',
  },

  finds: {
    molde: 'Un molde de campana pequeña, con un nombre rascado por dentro: el de la aprendiza.',
    guante: 'Un guante de fundidora, del brazo derecho. Le queda grande a una niña de doce años.',
    planos: 'Los planos de la Mano. Al margen, con otra letra: «¿Y cómo se le dice basta?»',
    cuerda: 'La cuerda de la Campana, sin usar. Desde que estaba la Mano, nadie subía a tocar.',
    reloj: 'Un reloj de bolsillo parado a las doce. El minutero sigue empujando.',
  },

  places: {
    calle: 'Calle de los Fundidores, aquella noche',
    torre: 'La torre partida',
    plataforma: 'El piso de las esquirlas',
    respiradero: 'El respiradero del horno',
    campanario: 'El campanario, entero',
    labio: 'El labio de la Campana',
  },

  boss: { name: 'La Mano que Tañó', title: 'Da una hora que no existe', mercy: 'Sujeta la grieta: {light}' },

  ending: {
    title: 'Con la grieta dentro',
    text: 'Bajó de la torre sin hacer ruido. En la calle, alguien preguntó qué hora era. Nadie supo decirlo, y ella no quiso.',
    rest: 'Quedarse un rato arriba',
    rematch: 'Volver a aquella noche',
  },

  prize: {
    move: 'Movimiento nuevo: «El instante». Con el Badajo, esquiva y golpe fuerte.',
    look: 'Aspecto nuevo: «Aprendiza de fundición». Se pone en «Sin Campana», Maestría, La Tañedora.',
  },
};
