# Capítulos de personaje

Un capítulo propio para cada personaje, aparte de la historia principal. Lista viva: se actualiza al cerrar cada uno.

## Encargo

Historias, escenarios, jefes, textos y música originales. Se reutilizan los sistemas y generadores actuales, sin tocar la
historia principal, el equilibrio ni el capítulo de Mario, que es la referencia de estructura y calidad, no de tono ni de
mecánicas.

### Reglas comunes

- Dura entre 10 y 15 minutos, con enemigos, ritmo y ambiente propios. No se repite la misma sucesión de salas y arenas.
- Se desbloquea al vencer al primer jefe con ese personaje y puede repetirse.
- La mecánica se enseña jugando, se complica una vez y vuelve en el jefe. Ninguna deja atascado: si algo sale mal, se
  reinicia cerca.
- Jefe con 2 fases, remate especial y música propia.
- Premio: un movimiento nuevo y un aspecto original.
- Diálogos cortos, que se puedan saltar, todos en `src/textos/capitulos.ts`.
- 60 fps y las partidas guardadas intactas.

### Los cinco

1. **Mario: «¿Dónde está el gato?»** Su gato favorito desaparece en un pueblo de tejados. Sigue maullidos y usa
   Habladurías para que los gatos abran caminos. Jefe: **la Marquesa**, una gata colosal de bronce que colecciona gatos.
   Tono cómico y final tierno.
2. **Pano: «El fondo de la mina».** Casi a oscuras, su lámpara revela paredes débiles y enemigos ocultos. La Pala abre
   caminos y rescata a tres compañeros, que ayudan en el jefe. **El Derrumbe**, una bestia de roca, hunde partes de la
   arena y se esconde en la oscuridad. Tono duro y noble.
3. **Yugen: «Concierto para nadie».** Un teatro congelado en plena función. Cada tipo de nota despierta luces, decorados o
   plataformas. **El Director** roba los sonidos: en su segunda fase no hay música y sus ataques se leen solo por los
   gestos, siempre claros. Tono elegante y melancólico.
4. **Ina: «La última ronda».** Cinco duelos en una ciudad nocturna, cada uno contra un estilo distinto; premia esperar y
   responder. **Su propio Oni** usa cuatro brazos y copia sus ataques. Al final hacen un pacto. Tono seco y tenso.
5. **La Tañedora: «La primera grieta».** Revive el instante en que se rompió la campana. Un botón alterna entre tiempo
   detenido y en marcha para cruzar, esquivar y atacar. **La Mano que Tañó** golpea, agarra y chasquea los dedos para
   cambiar el tiempo. Tono épico; explica el origen de su brazo.

### Orden

- Los cinco seguidos, sin esperar aprobación entre uno y otro.
- Cada uno: recorrido con formas simples que se pueda terminar; mecánica y jefe; aspecto, luz, música, sonidos, diálogos y
  premio; completarlo entero con mando simulado (morir, salir, volver, saltar diálogos y repetir); tests, commit, subida a
  GitHub, publicar la página y marcarlo aquí.
- Si algo falla dos veces, solución más simple y apuntada abajo. `main` siempre funciona.
- Sin subagentes, leyendo solo lo necesario y con 3 capturas por capítulo como mucho, fuera del repositorio.

## Cómo está hecho

- Un capítulo es una `RegionDef` más en `src/sim/level/`, con su `ChapterId` en `level/index.ts` (`CHAPTERS`, `CHAPTER_SKILL`),
  pero fuera de `REGION_IDS`: no entra en el camino de la historia ni en su guardado (`chapters` y `won`, aparte de `regions`).
- Escenario propio en `src/render/chapters/` (`Stage`), elegido en `render/chapters/index.ts`. Jefe, en su propio archivo.
- Música en `src/audio/chapterScores.ts`, que se prepara al entrar. Sonidos nuevos, al final de `SOUNDS`.
- Movimiento ganado en `src/sim/combat/premios.ts`; aspecto en `CHAPTER_ITEMS` y, si lleva bulto, en `render/chapters/dress.ts`.
- La mecánica propia, en `src/sim/chapters/` (`Own`): la región solo le pregunta. Las «dianas» son lo golpeable del escenario.
- Luz, niebla y piezas móviles comunes en `render/chapters/stage.ts`; la gente, en `folk.ts`.
- Pruebas: `tests/capitulos.test.ts` (lo común), `tests/capituloX.test.ts` con su piloto y `npm run e2e -- capituloX`.

## Estado

- [x] 1. Mario — hecho y publicado
- [x] 2. Pano — hecho y publicado
- [x] 3. Yugen — hecho y publicado
- [x] 4. Ina — hecho y publicado
- [x] 5. La Tañedora — hecho y publicado

## Apuntes y simplificaciones

- A los capítulos se entra desde el menú principal, donde están los cinco con su estado, su mejor nota y su mejor tiempo. El de quien se
  está jugando sale también en «Viajar» (en la pausa) y en la pantalla final de La Caída.
- El recorrido con mando de cada capítulo se puede correr en dos mitades a la vez: `capituloXA` y `capituloXB`.
- Pano: los compañeros no pelean ni se mueven solos; ayudan desde los balcones (foco, barriles y losas).
- Yugen: el público no se mueve ni pelea; es atrezo. En el silencio se callan de verdad la música, la sala y los avisos de los
  enemigos; de lo propio queda un roce. La nota larga sobre el Director devuelve el sonido 11 segundos.
- Ina: esperar sin atacar llena el «temple»; con él lleno, el rival que falla queda abierto y la respuesta duele de verdad.
  Tirar de la cuerda no trae al Oni: solo cura. El Oni copia la clase del último ataque (corte, disparo, salto), no el golpe
  exacto. Los cuatro duelos de la plaza se juegan en cualquier orden. Las calles laterales son fachada.
- La Tañedora: el botón es el de la definitiva; el Repique no se puede usar en este capítulo y su medidor enseña el aliento. Fuera de
  las peleas el tiempo se puede parar sin límite. Lo parado es el escenario, los enemigos y lo que vuela: los trozos sueltos que dejan
  los golpes siguen cayendo. Los golpes guardados salen de uno en uno, muy seguidos. Las grietas del jefe son dibujo: no quitan suelo.
