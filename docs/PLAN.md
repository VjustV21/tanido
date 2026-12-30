# TAÑIDO — plan por fases

Estado: **fase 3 terminada; fase 4 en marcha**. Lo pendiente de la fase 4 está en `FASE4.md`.

La regla: si hay que recortar, se recorta contenido, nunca la sensación de combate.

| Fase | Entrega | Criterio de cierre |
| --- | --- | --- |
| 1. Sala de pruebas | Movimiento, cámara, fijado, Badajo completo, muñecos, un enemigo (Pábilo), modo debug, tests | Pelear en la sala es divertido (lo juzga una persona) |
| 2. Combate completo | Cuerdas y cambio de arma en combo, gancho, Resonancia, Repique, cinco tipos de enemigo, oleadas, capas musicales | Un combate de 20 enemigos se lee y se expresa |
| 3. Porción vertical | Una región, El Campanero Hueco, menús, audio, guardado de partida | Se juega de principio a fin sin ayuda |
| 4. Contenido | Nodo central, dos regiones más, dos jefes, habilidades y reliquias | Juego completable |
| 5. Pulido | Equilibrio, rendimiento, accesibilidad, errores | 60 fps a 1080p con 20 enemigos en portátil medio |

## Lo que cierra la fase 2

- **Cuerdas**: 19 ataques con las mismas entradas que el Badajo y otra función (juntan, traen y elevan; rompen poca guardia).
- **Relevo**: cambiar de arma en mitad de combo sigue desde el mismo paso y corta la recuperación.
- **Gancho**: un toque trae a los ligeros; mantenido, o contra pesados y argollas, vas tú.
- **Resonancia** y **Repique**: `src/sim/combat/resonance.ts`.
- **Mudos**: Pábilo (masilla), Celador (escudo), Goterón (tirador), Polilla (volador) y Sacristán (élite).
- **Oleadas**: seis, en `src/sim/waves.ts`; la última junta a veinte de los cinco tipos.
- **Música**: siete capas en `src/audio/score.ts`.

## Personajes y equipo, en una sola pantalla

- **Personajes**, en el inicio: caras a la izquierda, figura en el centro y quién es a la derecha. Al confirmar, sus armas, su definitiva, cifras y movimientos en vivo, y desde ahí se continúa o se empieza partida. Sustituye al selector y a la pantalla de Equipo, que ya no existen.
- Queda para la fase 4: movimientos por desbloquear (el soporte está hecho) y reliquias. No existen, así que no se muestran ni aquí ni en la pausa; su sitio es la columna del arma, debajo de la definitiva.

## Añadido tras la fase 2: personajes y Yugen

- **Personajes** en el menú de inicio: quién juega, con partida propia cada cual. Las partidas de antes pasan a la Tañedora.
- **Yugen**, con Meridiana (espadón, 20 ataques) y Vigilia (saxofón, 20). Sellos: las notas los dejan y Meridiana los detona.
- **Peso de Yugen**: más lento, más fuerte y más robusto con Meridiana; Vigilia sigue ágil. Valores de antes y de ahora en `docs/yugen-peso.md`.
- **Aspecto de Yugen**: músico callejero y antiguo fundidor, con cuerpo, ropa y enganches nuevos. Mismos ataques, tiempos y daño. Antes y después en `docs/yugen-aspecto/`.
- **Mario**, con Diavlo (18 ataques) y Habladurías (hasta seis gatos). Los gatos dejan marcas y Diavlo las cobra. Su definitiva, WeloPeste, es un eructo que envenena a diez metros (`src/sim/combat/eructo.ts`); sustituye al gato gigante. En los menús lo acompaña un gato dormido y, cada 20-40 s, eructa. Sin habilidades: aún no las tiene nadie, así que el eructo no aparece en ningún árbol.
- Pendiente porque su sistema no existe todavía, y no se simula:
  - **Fase 3 y 4, jefes**: cuando exista El Último Eco debe imitar también las armas de Yugen, Mario, Pano e Ina (sus ataques ya son datos; los gatos van en `HitWindow.cats` y hoy solo atacan a enemigos). Cada jefe define su `steady`, y hay que comprobar que la esquiva de Yugen le basta.
  - **Fase 4, habilidades**: un árbol por personaje. `Move.locked` está listo; ningún movimiento lo usa.
  - **Fase 4, reliquias**: las generales sirven a todos; la que dependa de un arma lo dirá. `ownerOf(arma)` da su dueño.

## Añadido: «Sin Campana»

- **Oleadas sin fin** en cuatro arenas, con jefe cada cinco y cambio de arena cada diez; 36 mejoras de partida (30 de siempre y 6 de la tienda). **Contrarreloj** contra todos los jefes que haya: al añadir uno a `ENEMIES` entra solo.
- **Puntuación**, marcas por personaje y general, **Ecos** y tienda, **maestría** de diez niveles con gala y variante de la definitiva, y diez **trabas** combinables.
- **Resumen** al terminar un mundo, al salir y al volver tras un cierre de golpe, con lo hecho en la sesión y, al terminar, en todo el mundo. Los puntos de la historia solo dan Ecos y maestría: no la cambian.
- Medido con bots, no con personas: caen entre la oleada 9 y la 26, con 4-11 min de pelea sin contar cartas ni cambios de arena. El tiempo de una persona es una estimación, de 10 a 20 min.

## Lo que cierra la fase 3

- **La Caída**: el barrio de los campaneros, detenido a medio derrumbe. Calle, patio, plaza, ala oeste, ala este, corro, atrio, subida por fuera del campanario y cima. Seis encuentros (uno opcional, el Corro), cuatro campanas mudas, siete ecos y cinco puntos de reunión.
- **El Campanero Hueco**: tres fases. Enseña a parar (su guardia apenas cede a golpes) y a esquivar o saltar (ondas por el suelo). Al 66 % rompe el suelo y el duelo sigue abajo; remate propio.
- **Menús**: Empezar, Continuar, Empezar de nuevo, Créditos, pausa con recuento y final. La sala de pruebas sigue en el inicio, junto a los cinco capítulos.
- **Audio**: música de paseo, de combate y del duelo; sonidos de puertas, campanas, ecos y derrumbe.
- **Guardado**: progreso de la región por personaje. Las partidas anteriores siguen valiendo.
- Medido con un piloto automático, no con personas: la región son unos 5 min sabiendo el camino; el duelo, de 50 a 70 s sabiendo parar y de 65 a 110 s fallando casi la mitad.
- Fase 4: La Colmena y la Madre de Cera, hechas (bloque B). Quedan la tercera región, su jefe, habilidades y reliquias; nada de eso aparece como disponible.

## Reparto de lo que el encargo no asigna a una fase

- **Fase 1**: doble salto, carrera por paredes, reaparición, reasignación de controles, opciones de
  sacudida y destellos, dificultad y límite de atacantes simultáneos. Son la base sobre la que se
  juzga el combate y salen más caros si se añaden después.
- **Fase 2**: el gancho, porque comparte lógica con las Cuerdas (atraer / ir hacia el enemigo).
- **Fase 3**: guardado de partida, y los atajos y secretos de La Caída.
- **Fase 4**: árbol de habilidades, reliquias y los atajos y secretos de las otras regiones.
