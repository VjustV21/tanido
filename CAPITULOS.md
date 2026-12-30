# Capítulos de personaje

Un capítulo propio para cada personaje, aparte de la historia principal. Lista viva: se actualiza al cerrar cada uno.

## Encargo

Historias, escenarios, jefes, textos y música originales. Se reutilizan los sistemas y generadores actuales, sin tocar
la historia principal ni el equilibrio.

### Reglas comunes

- Dura entre 10 y 15 minutos: entrada, mecánica propia, combate fuerte, jefe y final breve.
- Se desbloquea al vencer al primer jefe con ese personaje. Se entra desde el nodo central y puede repetirse.
- La mecánica se enseña jugando, se complica una vez y vuelve en el jefe.
- Jefe con 2 fases, remate especial y música propia.
- Premio: un movimiento nuevo y un aspecto original.
- Diálogos cortos, que se puedan saltar, en un archivo fácil de editar.

### Los cinco

1. **Mario: «¿Dónde está el gato?»** Su gato favorito desaparece en un pueblo de tejados. Sigue maullidos y usa
   Habladurías para que los gatos abran caminos. Jefe: **la Marquesa**, una gata colosal de bronce que colecciona gatos.
   Tono cómico y final tierno.
2. **Pano: «El fondo de la mina».** Baja a rescatar a sus compañeros. Casi a oscuras, su lámpara revela paredes débiles y
   enemigos ocultos. Jefe: **el Derrumbe**, una bestia de roca que hunde la arena. Tono duro y noble.
3. **Yugen: «Concierto para nadie».** Un teatro congelado en plena función. Sus notas despiertan luces, decorados y
   plataformas. Jefe: **el Director**, que roba los sonidos y deja el combate en silencio. Tono elegante y melancólico.
4. **Ina: «La última ronda».** Una ciudad vacía de noche, con duelos uno contra uno donde premia esperar y responder.
   Jefe: **su propio Oni**, que ya no quiere obedecer. Tono seco y tenso.
5. **La Tañedora: «La primera grieta».** Revive el instante en que se rompió la campana y alterna entre tiempo detenido y en
   marcha. Jefe: **la Mano que Tañó**, una mano gigante de bronce. Tono épico; explica el origen de su brazo.

### Orden

- Uno por uno, en el orden de arriba, con un commit y parando al acabar cada uno.
- El siguiente no se empieza hasta que quien encarga juegue el anterior y lo apruebe.

### Límites y comprobación

- Cada capítulo debe verse, sonar y jugarse distinto, no ser otra arena con otro color.
- Completarlo entero con mando simulado: morir, salir, volver, saltar diálogos y repetir.
- 60 fps y las partidas guardadas intactas.
- Leer solo lo necesario, sin subagentes y con 3 capturas por capítulo, fuera del repositorio.
- Tests afectados, subida a GitHub y resumen de 5 líneas.

## Estado

- [ ] 1. Mario — en marcha
- [ ] 2. Pano
- [ ] 3. Yugen
- [ ] 4. Ina
- [ ] 5. La Tañedora
