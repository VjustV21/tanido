# TAÑIDO — plan por fases

Estado: **fase 2 construida y verificada en navegador, pendiente de que una persona juzgue la sensación**. La fase 3 no ha empezado.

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

## Añadido tras la fase 2: pantalla de Equipo

- En la pausa siempre, y en el menú principal si hay partida guardada. Las dos armas, su ficha y los 22 movimientos en vivo.
- Queda para la fase 4: movimientos por desbloquear (el soporte está hecho) y reliquias (no se muestran).

## Añadido tras la fase 2: personajes y Yugen

- **Personajes** en el menú de inicio: quién juega, con partida propia cada cual. Las partidas de antes pasan a la Tañedora.
- **Yugen**, con Meridiana (espadón, 20 ataques) y Vigilia (saxofón, 20). Sellos: las notas los dejan y Meridiana los detona.
- **Peso de Yugen**: más lento, más fuerte y más robusto con Meridiana; Vigilia sigue ágil. Valores de antes y de ahora en `docs/yugen-peso.md`.
- **Aspecto de Yugen**: músico callejero y antiguo fundidor, con cuerpo, ropa y enganches nuevos. Mismos ataques, tiempos y daño. Antes y después en `docs/yugen-aspecto/`.
- Pendiente porque su sistema no existe todavía, y no se simula:
  - **Fase 3 y 4, jefes**: cuando exista El Último Eco debe imitar también las armas de Yugen (sus ataques ya son datos). Cada jefe define su `steady`, y hay que comprobar que la esquiva de Yugen le basta.
  - **Fase 4, habilidades**: un árbol por personaje. `Move.locked` está listo; ningún movimiento lo usa.
  - **Fase 4, reliquias**: las generales sirven a todos; la que dependa de un arma lo dirá. `ownerOf(arma)` da su dueño.

## Reparto de lo que el encargo no asigna a una fase

- **Fase 1**: doble salto, carrera por paredes, reaparición, reasignación de controles, opciones de
  sacudida y destellos, dificultad y límite de atacantes simultáneos. Son la base sobre la que se
  juzga el combate y salen más caros si se añaden después.
- **Fase 2**: el gancho, porque comparte lógica con las Cuerdas (atraer / ir hacia el enemigo).
- **Fase 3**: guardado de partida. Por ahora se guardan opciones, controles, quién juega y el arma elegida de cada personaje.
- **Fase 4**: árbol de habilidades, reliquias, atajos y secretos.
