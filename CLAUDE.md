# TAÑIDO

Action RPG hack and slash 3D en navegador. TypeScript estricto, Vite, Three.js y Rapier. Todo en español.
Prioridad absoluta: la sensación de combate. Si hay que recortar, se recorta contenido.
Plan y estado por fases: `docs/PLAN.md`. Licencias: `CREDITS.md` (actualízalo al añadir cualquier recurso).

## Comandos

- `npm run dev` — desarrollo
- `npm test` — Vitest: datos de combate, simulación completa sin navegador y bots de equilibrio
- `VER=1 npx vitest run tests/waves.test.ts --disable-console-intercept` — partidas enteras de oleadas con tres maneras de jugar
- `npm run build` — comprueba tipos y genera `dist/`
- `npm run build:single` — un único HTML autocontenido en `dist-single/`
- `npm run e2e [-- caso...]` — Playwright contra `dist/` (compila antes). Capturas en `e2e/out/`: hay que mirarlas
- `npm run golpes -- <carpeta> [lámina... | prefijo*]` — láminas por fases (frente, lado y espaldas) en `e2e/out/<carpeta>/`: las Cuerdas (`cuerdas`), Yugen (`meridiana`, `vigilia`, `y-*`; `y-pared` es la carrera por la pared). Mario: `m-*`, láminas resumen. Ina: `i-*` (`i-oni`, la definitiva). Cada personaje va en una llamada distinta. Con `TANIDO_DIST=<dist>` se compara con otra compilación
- `npm run retrato -- <carpeta> [vista...]` — Yugen (o la Tañedora o Mario, con `TANIDO_QUIEN=tanedora` o `mario`) quieto con luz de estudio: frente, perfil, espalda, silueta, rostro, brazo y junto a la Tañedora. Dice su alto y sus triángulos
- `VER=1 npx vitest run tests/balance.test.ts --disable-console-intercept` — cifras de los bots (medias de diez semillas; una sola engaña)

`npm run e2e -- regionTanedora regionYugen regionMario regionPano regionIna` juega La Caída entera en el navegador con el piloto de los tests (`e2e/pilot.ts`), unos cinco minutos. Con `colmenaTanedora`, `colmenaYugen`, `colmenaMario`, `colmenaPano` y `colmenaIna`, La Colmena.

Playwright no es dependencia del proyecto: `e2e/lib.mjs` usa la instalación global si no hay local.

## Arquitectura

- `src/sim/` — el juego. 60 Hz fijos, determinista, sin Three.js, DOM ni `Math.random` (usa `Rng`).
  - `characters.ts` — personajes jugables: nombre, dos armas, cómo se mueve con cada una (`Handling`) y su esquiva. El orden es el del selector; el primero, el de por defecto.
  - `combat/badajo.ts`, `cuerdas.ts`, `meridiana.ts`, `vigilia.ts`, `barra.ts`, `trigo.ts`, `pala.ts`, `manos.ts`, `penultima.ts`, `ultima.ts` — ataques como datos; `arsenal.ts` los reúne con las raíces de cada arma. `resonance.ts` — estilo y Repique. `cancel.ts`, `damage.ts`, `defense.ts`, `shapes.ts` — reglas puras, con tests. `profile.ts` — cifras de la ficha de cada arma, calculadas de sus ataques.
  - `player/player.ts`, `enemies/enemy.ts` — máquinas de estados (`core/fsm.ts`). `enemies/director.ts` — turnos de ataque y agenda de impactos.
  - `notes.ts` — ondas de Vigilia en vuelo. `sim.ts` lleva los sellos y su detonación.
  - `cats.ts` — los gatos de Habladurías (`HitWindow.cats`).
  - `burp.ts` — WeloPeste, la definitiva de Mario: nube, muros y contagio. Todas sus cifras, y las del veneno, en `combat/eructo.ts`; el veneno en sí lo lleva cada `Enemy` (`poison`).
  - `bear.ts` — Os Mataré, la definitiva de Pano: rugido y oso.
  - `rain.ts` — la de Yugen: frase, meteoritos y final; cifras en `combat/lluvia.ts`. Se dibuja en `yugen/downpour.ts`.
  - `oni.ts` — la de Ina: cortes repetidos, tiros y final; cifras en `combat/frenetismo.ts`. Tambor, ecos y vaina, en `combat/tambor.ts`.
  - `wax.ts` — charcos (frenan, no hieren) y goterones que caen: `sim.wax`.
  - `projectiles.ts` — gotas de cera, devolvibles. `waves.ts` — oleadas.
  - `level/` — un nivel es una lista de sólidos; de ella salen la física y el dibujo. `index.ts` los reúne: `caida`, `colmena` y `sala` (la de pruebas), y dice cuándo se abre cada región (`isOpen`). `build.ts`, las piezas con que se escriben. Una región añade en `region` sus puntos de reunión, encuentros, campanas, piezas móviles, ecos, consejos y destinos, todo por identificador.
  - `region.ts` — `RegionRun`: lo hecho (`Progress`, lo que se guarda), encuentros, puertas, reapariciones y destino. `boss.ts` — el duelo por etapas; `enemies/duel.ts`, cómo decide el jefe; `rings.ts`, ondas por el suelo.
  - `endless/` — «Sin Campana»: `data.ts` (oleadas, formaciones, presión, jefes, variantes de maestro), `boons.ts` (mejoras, como datos), `modifiers.ts` (trabas), `kit.ts` (lo que hacen las mejoras: oye los eventos y responde un tick después) y `run.ts` (`EndlessRun`, la marcha; `EndlessState`, lo que pasa de una arena a otra). `level/arenas.ts`, las cuatro arenas.
  - `score.ts` — puntuación: `Tally` oye los eventos y llena una `Sheet`. Sirve a cualquier modo; todas las cifras, en `SCORE` y `GRADE`.
  - `events.ts` — la simulación solo anuncia lo que pasa; render, audio e interfaz escuchan.
- `src/render/` — lee la simulación e interpola. Nunca la modifica.
  - `anim/pose.ts` — poses por claves; brazos y piernas por cinemática inversa. `anim/footing.ts` — pies plantados en el suelo del mundo (solo si el cuerpo define `gait`). `anim/flow.ts` — mezcla entre posturas (`Blender`) y anticipación y seguimiento (`accent`). `anim/recoil.ts` — cómo encaja un enemigo el golpe, por dirección, fuerza y zona. `anim/life.ts` — lo que se suma a cualquier postura: respiración, cansancio, peso e inercia (`Temper`, uno por personaje). `anim/face.ts` — párpados, mirada, cejas y mandíbula (`FaceDef`). `anim/ragdoll.ts` — cómo caen los enemigos.
  - `whips/` — las Cuerdas. `whipRig.ts` decide qué hace cada una (colgada, en la mano, enrollada en alguien, recogiéndose); `lash.ts` es la física (Verlet, 240 pasos por segundo); `clips.ts`, posturas y puntería; `ropeMesh.ts`, la malla trenzada y el rollo; `lashTrail.ts`, la estela.
  - `bodyRig.ts` — cuerpo común: posturas, zancada, cinemática inversa, reposos. `characters/` — lo de cada uno (`tanedoraRig.ts`, `yugen/`: `body.ts` el cuerpo y su ropa, `parts.ts` las armas, `clips.ts`, `fit.ts` cómo libra el instrumento la ropa, `rig.ts` el manejo, `flair.ts` los efectos). `anim/slack.ts` — tela suelta: cada vértice dice cuánto cede y un muelle por pieza lo mueve.
  - `look.ts` — lo que un personaje enseña al dibujo: cuerpo, colores, telas, reposos, efectos.
  - `performer.ts` — el personaje con todo lo suyo (cuerpo, estela, telas, efectos). Lo comparten la partida y el selector.
  - `showroom/` — portada y selector. `foyer.ts` (`Foyer`: todos los personajes montados, uno a la vista; cámara, giro, arma, movimientos), `demo.ts` (toca un movimiento con pulsaciones), `bellRoom.ts` (la losa y, solo en la portada, la campana rota), `backdrop.ts` (fondo del color de cada uno), `portraits.ts` (retratos: se hacen una vez y se guardan).
  - `fx/strips.ts` — cintas de luz en modo inmediato. `fx/rubble.ts` — grietas, tajos y arañazos del suelo, losas y cascotes, para los tres. `fx/trail.ts` — estela de las armas. `fx/scarf.ts` — bufandas y coletas. `fx/contact.ts` — sombras de contacto. `grade.ts` — oclusión ambiental y color final. `pace.ts` — baja y recupera calidad según vaya el equipo. `anim/fingers.ts` — los dedos.
  - `scenery.ts` (sala) y `regionScenery.ts` (región) cumplen `Stage`; `props.ts` dibuja casas, faroles y demás. `fx/groundRings.ts` — ondas del jefe. `fx/waxPools.ts` — charcos y goterones. `fx/drafts.ts` — tiros de aire.
  - `world/` — aspecto del mundo por zonas: `looks.ts` (datos: una zona nueva es una entrada en las de su región; una región, una entrada en `REGION_LOOKS`: zonas, niebla, luz y si hay lago), `generators.ts` (rocas, ruinas, bronce), `textures.ts` (una textura común por capas y el entorno), `material.ts` (triplanar, tierra, óxido, niebla posada), `kit.ts` (viste sólidos con piezas instanciadas, sin salirse de ellos).
  - `geo.ts` — une primitivas. `Finish` les da cantos, desgaste y suavizado (`WROUGHT`, armas y enemigos); `cached` guarda las mallas por sesión. `enemyParts.ts` — piezas de los Mudos, tres hornadas por semilla.
  - `clay.ts` — cuerpos: volúmenes en el espacio de cada hueso que se funden en una malla con pesos; `skinned.ts` la dibuja con las mismas matrices que las piezas sueltas. Yugen: `yugen/flesh.ts` (volúmenes) y `body.ts` (medidas, y lo duro prendido encima). Tañedora: `tanedoraBody.ts`, todo junto. Ina: `ina/`; su Oni, `ina/oni.ts`. Mario: `mario/body.ts`; Diavlo se apoya sola en la espalda que tenga (`sling`, en `mario/rig.ts`) y `tests/mario.test.ts` mide que no la atraviese. Gatos: `mario/catBody.ts` (una malla, cuatro pelajes), `catTroupe.ts` (posturas y dibujo por lotes), `flair.ts` (marcas y cadena del gancho), `fumes.ts` (nube, ondas y burbujas del eructo). `lounge.ts`, lo que hace en los menús (`Look.lounge`: gato dormido y eructos). `VOLUME` sigue midiendo la ropa: si cambian los cortes, cambia todo.
  - `batch.ts` — piezas instanciadas en modo inmediato. `materials.ts` — material único, niebla, contorno y disolución.
- `src/input/` — teclado, ratón y mando → `InputFrame`. `buffer.ts` — 150 ms de memoria. `rumble.ts` — vibración del mando.
- `src/characters/` — ficha completa de cada personaje (textos, colores, `Look`). Uno nuevo: entrada en `sim/characters.ts`, sus dos armas, su ficha y su cuerpo; nada de la lógica general.
- `src/extras/` — lo que se gana y no es historia: `ledger.ts` (marcas, Ecos, maestría, compras; clave propia, `tanido.sincampana.v1`), `catalog.ts` (tienda y premios de maestría, como datos) y `poses.ts`. `ui/endlessMenu.ts`, sus páginas; `ui/cards.ts`, las cartas; `ui/summary.ts`, el resumen.
- `src/audio/` — sonido sintetizado al arrancar. `sax.ts` toca ocho muestras CC0; `phrases.ts` son las frases, en grados del acorde que suena. Golpes por capas: `layers.ts`, las capas sintetizadas, tres versiones de cada una; `blows.ts`, qué capas lleva cada arma según fuerza y material, y también pasos, muertes, disparos y definitivas; `voices.ts`, lo que un arma suena fuera de los golpes (sacarla, gancho); `pool.ts`, voces y prioridades. `score.ts` — partituras como datos (combate, y paseo y duelo de cada región en `REGION_SCORES`); `music.ts` toca una y sube o baja capas. `src/ui/` — menús, HUD (`regionHud.ts`: destino, consejos, ecos y jefe) y panel debug (`soundRoom.ts`: la sala de sonido). `moves.ts` — lista de golpes: de ella salen el texto, los iconos (`glyphs.ts`) y las demostraciones del selector. `selector.ts` — caras, equipo y entrada a la partida; `roster.ts`, el movimiento de la lista de caras; `sheet.ts`, la ficha del arma; `shard.ts`, el marco de las caras.
- `src/game.ts` — bucle: entrada → ticks → animación interpolada → dibujo.

## Convenciones

- Datos en ms, m y grados; lógica en ticks (`ticks(ms)`). Rumbo 0 = +Z y crece hacia +X; en local, +X es la izquierda.
- Un golpe está activo si `t > from && t <= to`. Los enemigos ralentizados tienen `t` fraccionario.
- La fase 1.0 de un clip de animación debe ser la pose de contacto: ahí congela el hitstop.
- La esquiva cancela todo: es regla en `canCancel`, no dato.
- Código en inglés; estados, eventos visibles, textos y comentarios en español.

## Descargas

- `npm run empaquetar` (`scripts/empaquetar.mjs`) hace los dos ZIP. Los dos llevan el mismo `index.html`; `escritorio/` es solo la ventana de Electron. `descargas/` no va al repositorio.
- El juego no sabe dónde corre: lo único que mira es `window.escritorio`, que solo existe en la aplicación, para enseñar «Salir».
- La aplicación guarda en `Partidas/`, junto al ejecutable; si ahí no puede escribir, en la carpeta de datos del usuario. Cambiar el nombre de esa carpeta, o la forma de cargar la página, dejaría sin partidas a quien ya juega.
- Ni la ventana ni el juego piden nada a internet: `onBeforeRequest` corta lo que no sea la propia página.

## Git

- Después de cada commit, sube los cambios a GitHub (`git push`). Si la subida falla, dilo: un commit sin subir no está guardado.
- El repositorio es privado y no lleva claves, datos personales ni nada generado (`.gitignore`).

## Nombres

Los identificadores internos no cambian nunca: van en las partidas guardadas. Lo que se lee sale de `WEAPONS[id].name` y de `text.ultimate`.

| Personaje | Armas (identificador) | Definitiva (archivo) |
|---|---|---|
| La Tañedora | Badajo (`badajo`), Cuerdas (`cuerdas`) | Repique |
| Yugen | Meridiana (`meridiana`), Vigilia (`vigilia`) | **Lluvia de Notas** |
| Mario | **Diavlo** (`barra`), **Habladurías** (`trigo`) | **WeloPeste** (`burp.ts`, eructo) |
| Pano | La Pala (`pala`), Las manos (`manos`) | **Os Mataré** (`bear.ts`, oso) |
| Ina | Penúltima (`penultima`), Última (`ultima`) | Frenetismo (`oni.ts`) |

«Repique» es también el medidor que llena la definitiva de cualquiera. `opensUltimate` (`sim/events.ts`) dice cuándo se suelta una: su nombre sale un segundo arriba (`Hud.shoutUltimate`). `tests/nombres.test.ts` busca nombres antiguos en todo lo que se lee.

## Depurar

F1 abre el panel (generador por tipo, subir rango, llenar Repique, volúmenes, invencible, congelar IA, cámara lenta, avanzar un tick, y con U la sala de sonido: cada sonido por separado).
Con `?prueba` en la URL existe `window.tanido`; `tanido.manual = true` y `tanido.advance(n)` avanzan ticks exactos.

## Decisiones

- Los tiempos se redondean a ticks: 0,28 s = 17, 0,20 s = 12, 0,15 s = 9, 50 ms = 3, 110 ms = 7.
- El hitstop congela solo a atacante y víctimas, y la esquiva puede cortar sus últimos 60 ms. En Yugen, 130 ms y también la parada (`thaw`): el remate para 180.
- Esquiva perfecta: el golpe llega en los primeros 150 ms. También cuenta el sitio desde el que se esquivó; si no, alejarse bien la anularía.
- Esquiva aérea ilimitada, pero solo la primera de cada vuelo sostiene la altura.
- El destello sale 360 ms antes del impacto: pulsar al verlo para el golpe con reacciones de 250 a 380 ms (persona + mando + pantalla). Todo ataque nuevo debe cumplirlo; `tests/feel.test.ts` lo mide.
- Dos golpes de enemigos distintos nunca llegan a menos de 360 ms (Normal). El director agenda impactos, no solo turnos.
- Fuera de plano casi no se ataca: solo si nadie ha tenido turno en 3,5 s. La simulación conoce el rumbo de la cámara por `InputFrame.camYaw`.
- Quien está fuera del alcance del martillo prefiere el Abalanzo: es la respuesta a quien solo machaca.
- Los avances no pasan de 36 m/s: más rápido parecen un teletransporte.
- La cámara abre plano con el grupo, encuadra al rival en combos aéreos y de cerca se ladea para no taparlo.
- La parada cubre 360°. Los ataques con `armor` reciben daño sin interrumpirse.
- Los golpes aéreos hacen flotar al enemigo; el lanzador, no. Así ambos coinciden en altura.
- El Pábilo tiene 135 de vida para sobrevivir a un combo aéreo. Con 85, veinte morían en 10 s sin llegar a atacar.
- La dificultad cambia daño recibido, turnos y pausas; nunca la vida enemiga ni las ventanas de parada.
- Si el equipo no da abasto, baja la resolución; si aun así no llega, el juego se ralentiza en vez de saltar ticks.
- Cuerdas y Badajo comparten entradas. Cada ataque lleva `step`: al cambiar de arma, la otra continúa desde ahí.
- `pull` en un golpe sustituye a `push` y `lift`: arrastra a la víctima a esa distancia y a tu altura.
- Resonancia: cuenta lo fresco entre los últimos ocho movimientos (1, ½, casi nada; a la cuarta resta). Golpear a cinco no son cinco estilos. Los rangos altos se vacían solos: con drenaje suave, los bots vivían en Gloria.
- El Repique dura en proporción a la carga (ocho segundos solo lleno) y se puede cerrar para guardar el resto.
- Guardia: el Celador solo cubre el frente y su escudo no vuelve; el Sacristán cubre todo y se recompone. Una parada desgasta 75, no rompe siempre.
- Destello frío = se puede parar. Destello coral = solo esquivar o saltar. Los proyectiles también destellan a 360 ms de llegar.
- Quien se cruza entre la cámara y la Tañedora se dibuja en trama: con Polillas, si no, se tapaba el combate.
- Las capas de música corren siempre a la vez y comparten armonía; el rango solo mueve faders. Con Resonancia, cada golpe suena en el acorde del momento.
- Frenesí hace 2,2 veces el daño: con 1,6 y dos armas ni siquiera quien machaca un botón corría peligro.
- Morir no reinicia la oleada.
- Cada Cuerda es una sola pieza continua: rollo, enganche, mano, látigo y pesa. Lo que sale por un lado falta en el rollo; por eso nunca aparece duplicada.
- La onda se consigue apuntando cada tramo hacia donde miraba la mano hace `lag` ticks: la mano acaba antes y la punta llega en el tick del golpe. Todo ataque nuevo de Cuerdas necesita clip, `WHIP_FEEL` y pasar `tests/whips.test.ts`, que mide que la cuerda toca a la víctima en ese tick.
- El dibujo se adapta a la hitbox, nunca al revés. Solo hay dos cuerdas: si Corro o Pesca atrapan a más de dos, se enrollan en los más lejanos.
- El golpe de Cuerdas usa efectos propios, más pequeños que los del Badajo, y empuja el cuerpo de la víctima hacia donde barría.
- Se guardan opciones, controles y una partida mínima por personaje (`core/save.ts`): el arma inicial elegida en el selector. La clave antigua se migra a la Tañedora y no se borra; los campos desconocidos se conservan. Cambiar de arma peleando no la toca.
- En el selector cada personaje lleva su propia `Simulation`, sin enemigos: las demostraciones juegan los ataques de verdad y no pueden tocar la partida, que ni avanza ni se dibuja mientras tanto. Un movimiento nuevo en `moves.ts` con `combo` ya se puede ver ahí.
- `Move.locked` bloquea un movimiento y explica cómo conseguirlo. Ninguno lo usa hasta que haya habilidades (fase 4).
- Niebla y luz de contorno son uniformes comunes: la escena del selector los presta solo mientras se dibuja.
- Los tonos, el foco y los reposos de la Tañedora son los de siempre: cualquier cambio general debe dejar sus 4000 ticks de guion idénticos.
- El blanco y el jade queman el resplandor: Yugen rebaja `tones.flare`, `snap`, `spark` y `lamp`. Los destellos no pueden tapar los avisos.
- La nota sale en el instante del contacto y solo la altura depende de la música: grados del acorde que toca. Nunca se retrasa al compás.
- Esquivar, parar o cambiar corta la nota en unos 100 ms (evento `attackEnd`); si el ataque acaba solo, se deja sonar. El solista da una nota a la vez y las voces están contadas.
- Las ondas aciertan después de que empiece el ataque siguiente: el evento `hit` dice de qué ataque es (`attack`); no se deduce del que está en marcha.
- Un ataque con `sustain` repite su fase activa mientras se mantenga el botón y deja girar despacio.
- Sellos: hasta tres por enemigo, ocho segundos. Detona cualquier golpe de Meridiana, y todos a la vez el último meteorito.
- Equilibrio de Yugen: se ajustan sus números contra los bots, nunca los de la Tañedora (`tests/yugen.test.ts`).
- Meridiana se guarda sola a la espalda tras tres segundos de calma (seis si corre, para que se vea arrastrar) y sale en 0,07 s al atacar: nunca retrasa el golpe.
- Yugen pesa, y el peso son datos: antes y ahora en `docs/yugen-peso.md`. Manda el arma equipada, no la que se ve en la mano. El salto llega igual de alto y de lejos que el de la Tañedora; su esquiva dura 0,34 s con los mismos 0,20 de invulnerabilidad.
- Meridiana para 80, 140 y 180 ms (normal, pesado, remate) y no se acumula por víctimas. Lo lento es la preparación y la vuelta: el tajo dura lo mismo y el cuerpo se mueve desde el primer cuadro.
- `heft` en un golpe es su peso: a los ligeros los despide, a los medianos los echa atrás y a los pesados los tambalea. Tras un tambaleo hay un rato en que nada los mueve (`EnemyDef.steady`): un jefe debe definirlo para no quedar en bucle.
- `carry` es el paso con que recupera el equilibrio tras el tajo. `poise` aguanta golpes de hasta ese daño sin interrumpirse.
- La sacudida dirigida (`jolt`) empuja la cámara hacia donde barre la hoja y vuelve en 0,22 s; no se suma y respeta la opción. `Tones.shake` rebaja la general.
- La ropa de Yugen es volumen: `VOLUME` y `sunk` (en `body.ts`) dicen cuánto se hunde algo en chaqueta y pantalón. Armas, puños y codos se apartan con esos mismos volúmenes; si cambia la ropa, se adaptan solos. `tests/yugenCuerpo.test.ts` lo mide en todos sus ataques.
- El saxofón cuelga de una correa de largo fijo: al hacerse sitio gira alrededor del cuerpo, no se aleja de él. La hoja guardada se cruza más cuando las piernas la levantarían de la espalda.
- Un ataque nuevo de Meridiana necesita clip y pasar `tests/pesoDibujo.test.ts`: la hoja toca a la víctima en el tick del golpe y los pies no patinan.
- La sala de pruebas no es un nivel más: ahí se comparan versiones. Un cambio de juego para la región no puede alterarla; el aspecto sí lo comparten desde el rediseño del mundo.
- Vencer un encuentro es para siempre; a medias, los Mudos conservan su vida al morir o huir. Solo el jefe se recupera, hasta el umbral de la fase alcanzada.
- El duelo no reinicia fases: `Progress.boss` guarda la última y se vuelve a ella, ya en el foso si se rompió el suelo.
- La guardia del Campanero cede poco a golpes (`stubborn`): se abre parando. Machacar gana, pero tarda el triple.
- Una Polilla tirada por el borde remonta en vertical hasta el nivel de la pelea y solo entonces vuelve (`sunk`): en línea recta acababa debajo del suelo y la pelea no terminaba.
- Una argolla usada no vuelve a morder hasta pisar suelo o pared (`player.spent`): si no, el gancho se quedaba en bucle.
- El destino marca el siguiente paso, no el final; con dos caminos (`Goal.alt`), el que quede más cerca. Se calla en combate.
- En la región la lista de controles no sale sola (H la enseña): enseñan los consejos, una vez cada uno.
- En el duelo suenan siempre las tres primeras capas; el estilo suma encima.
- Un sonido nuevo va al final de `SOUNDS`: su ruido depende del puesto y moverlo cambia el timbre de los demás. La salida tiene un techo suave desde 0,9.
- `bowl` en un golpe convierte a la víctima en bola: mientras vuela, daña y empuja a cada enemigo que toca (una vez), y el batazo se desvía hasta 40° hacia el que tenga a tiro. Solo Diavlo lo usa.
- Diavlo en un giro completo da una vuelta por golpe: si cambia el ritmo de los golpes, cambia `spin` en el clip. `tests/mario.test.ts` mide contacto, pies y chepa.
- Los gatos no tienen cuerpo físico: siguen un camino medido en tiempo y sueltan lo que hacen al dar con una pared o quedarse sin suelo. Por eso no se atascan. Nunca más de seis: los que ya han acabado ceden el sitio, y el gancho (la cadena) los usa a todos. `tests/gatos.test.ts`.
- Los arañazos usan los mismos `seals` que Yugen (`araña` los deja, `cobra` los gasta con `CLAW_BONUS`), pero sin onda: suman al propio golpe. Los que elevan no cambian su empuje.
- Los gatos colgados frenan el paso, la embestida y el descanso entre ataques, nunca los tiempos del ataque: el destello debe seguir a 360 ms.
- `Performer.present()` pone a un personaje en modo menú (portada y selector) y es lo único que crea su `Lounge`: en la partida no existe. Solo hace de las suyas con `idle`; un golpe de muestra lo corta, y nunca espera a nadie ni toca la entrada.
- Mario se hincha solo hacia delante: así el Diavlo de la espalda no se mueve ni se hunde. `tests/menuMario.test.ts`.
- WeloPeste, la definitiva de Mario, no es un rato, es un golpe: `CharacterDef.echo` es `null` y el botón llama a `burp.start()`. `repique.active` nunca se enciende con él, así que no da eco, armadura, cura doble ni capas de música.
- WeloPeste gasta todo el medidor. Con menos de lleno (desde 0,35, como los demás) el veneno dura en proporción; el empuje y el aturdimiento, no. Si una caída se lo lleva antes de salir, la carga vuelve.
- El veneno va por ticks de juego: no lo paran el hitstop ni la ralentización, y sí la pausa. No baja a un jefe de su umbral de fase ni lo toca mientras es inmune. La clase de cada enemigo es `EnemyDef.rank`: solo el Sacristán es élite y solo el Campanero, jefe.
- `player.respawnAt` y morir llaman a `burp.clear()`: por ahí pasan reaparecer, retirarse y caer. Al dejar atrás un encuentro, los Mudos vuelven sanos.
- El veneno frena paso y embestida (`pace`), nunca los tiempos del ataque ni la espera entre ataques.
- La nube se dibuja con lo que mide la simulación (`reach` y `floor` del evento `burp`): el borde de las ondas es el radio de verdad, cortado en los muros. Lo que se cruza entre cámara y Mario se deshace en el propio sombreador.
- El bot de Mario guarda el eructo para tres enemigos o un élite; soltarlo con uno solo le costaba cinco segundos por partida. `tests/eructo.test.ts`.
- Con el eructo, Mario tarda en las oleadas un 22-26 % más que Yugen (108 partidas): aceptado así. Tres semillas no bastan para comparar tiempos: el azar mueve ±18 s cada partida.
- El barrido de Rapier pierde a veces un suelo cilíndrico y deja pasar la gravedad de ese tick; sobre su eje (x = 0) se repite y hundía a Yugen en el selector. `CharacterBody.held` no deja a nadie por debajo del suelo que pisa.
- `SKIN` son los 3 cm de aire que deja el controlador: la simulación los conserva y el dibujo de personajes y Mudos los descuenta. `tests/pies.test.ts` mide las botas dibujadas en la portada, al elegir y viendo el equipo.
- La bota gira en el tobillo lo justo para no clavar puntera ni talón (`BodyRig.level`). Un pie de otro tamaño lo dice en `BodyDef.foot`.
- La cámara solo se sacude en remates y definitivas: lo decide `isFinisher` (`arsenal.ts`), no cada personaje. El golpe de FOV es proporcional a la opción de sacudida: a 0 %, nada.
- `accent` exagera la preparación y el seguimiento desde el clip, pero vale cero en el contacto y en toda la fase activa: no cambia dónde ni cuándo pega un arma.
- La mano izquierda nunca suelta el asta (`BodyRig.clasp`): se desliza por ella o acerca el arma. `tests/cuerpos.test.ts` mide manos y pies en todos los ataques.
- Los pasos recolocados en un golpe no suenan con `gait.hush` (la Tañedora): suena como siempre.
- El empujón de un golpe a un enemigo es solo dibujo (`Recoil`, 26 cm como mucho): la simulación no se entera.
- `Life` vale cero mientras un golpe pega: se apaga durante el arranque. Así la vida no mueve dónde ni cuándo llega un arma. Se suma a la postura y se quita antes de calcular la siguiente (`lift`): nunca se acumula.
- La cara son cinco huesos en el sitio de la cabeza (`FACE_BONES`). Los retratos los dejan quietos (`Face.posing`): si no, saldría alguien parpadeando. La toga de Pano va justa a los muslos: `shift` bajo.
- Al acertar, el arma se queda unos cuadros clavada (`caught`, solo dibujo) y el arco busca la altura de la víctima (`warp`). La simulación no se entera. Los puños de Pano no tienen arco: se desplaza la mano que va delante (`bare`, `steer`).
- Cada dedo tiene su hueso (`fistR0`… del índice al meñique); el pulgar va con el de la mano. Todas las manos van en la malla del cuerpo y se ve una por lado: `grasp` dice cuál. No pasan por `emit`, para que las copias, el oso y las pruebas sigan viendo una mano entera.
- El cuerpo suelto (`Ragdoll`) es dibujo: la simulación dice dónde está el enemigo. Solo los más cercanos (`EnemyRigs.heavy`: 10, 5 o 0 según la calidad); los demás, con la postura de siempre.
- `steel`, `skin`, `hair`, `leather` y `fabric` no tienen dibujo propio en la textura: lo toman de otra capa (`BORROW`, en `world/material.ts`). El tono se marca con `madeOf`, y ha de ser el mismo objeto `Color`: un tono mezclado al vuelo pierde el material.
- El filo de luz de las figuras sale solo del lado del contraluz (la segunda luz direccional). Al otro lado queda un 14 %, para que no se pierda la silueta.
- La oclusión ambiental sale de la profundidad del cuadro, solo en calidad alta, y es lo primero que se quita si el equipo no llega; vuelve si luego va sobrado, y cada intento fallido dobla la espera (`Pace`). El color final (`graded`) se apaga en los menús: `accent.wall` está medido sin él.
- `iFlash.a` negativo es la parte ya deshecha de un enemigo muerto; su sombra se deshace igual (`dissolveShadow`).
- El resplandor empieza en 1,15 de brillo: magia, bronce caliente e impactos. Ni la ropa clara ni la piedra llegan.
- Cada golpe deja en el suelo lo que salta de la víctima (`Rubble.stain`: cera, bronce, paja o tela) y cada suelo se rompe como lo que es (`Rubble.under`). Cuatro manchas por cuadro como mucho, por los barridos contra veinte.
- Estelas, marcas, cascotes y partículas salen de piscinas con tope (320 marcas, 14 enemigos deshaciéndose): al llenarse se recicla lo más viejo.
- Una unión de tela solo tira al estirarse y reparte el tirón entre los dos nudos. Colocar cada nudo a distancia fija del anterior inventaba impulso: la bufanda daba latigazos hasta parada.
- La talla de un cuerpo es un número (`Build.size`, en `sim/characters.ts`): entra en la raíz del esqueleto (`BodyRig.scale`), y de él salen piezas, zancada, cápsula y cámara. Las medidas de `body.ts`, posturas y clips se escriben siempre a talla 1.
- La toga de Pano son paños, pero se mueven como una sola tela: el muslo empuja al que tiene delante, los vecinos lo acompañan y junto a la cintura resbala por encima (`emitCoat`, solo con `drape.legs`). `tests/pano.test.ts`.
- Los tiempos de la Pala salen de los de Meridiana por 1,1 (`SLOWER`, en `combat/pala.ts`) y los alcances de Pano, de su talla (`arc`, `ahead`, `front`): si cambia `PANO_BUILD.size`, cambian solos. `tests/panoDibujo.test.ts` mide que la hoja y los puños tocan a la víctima.
- `bury` entierra a ligeros y medianos en suelo firme (en el aire, a élites y a jefes solo les pega); `grab` agarra, y el ataque siguiente lo lanza (`toss`). A quien no se deja, cabezazo. Arrancar a un enterrado multiplica por `DUG_BONUS`.
- Quien sale despedido por Pano (`flung`) rebota en el borde de su zona o donde se acaba el suelo, hasta pararse. Por eso nadie cae de una cornisa.
- Os Mataré (`bear.ts`, cifras en `combat/oso.ts`) tampoco enciende `repique.active`: el medidor es su reloj, los golpes no lo llenan y despedirla antes pierde lo que quede. Guardarlo daría varios rugidos invulnerables por medidor.
- `clawed` convierte cualquier golpe con el oso fuera: más alcance y todos vuelan menos los jefes, que se tambalean con su `steady`.
- El oso se dibuja con los huesos de Pano (`BodyRig.lend`), agrandados desde los pies, y se modela al entrar en la partida: hacerlo en el rugido daba un tirón de 250 ms.
- Equilibrio de Pano: acierta menos golpes que nadie y cada uno vale 1,6 veces el de Yugen; tarda como Mario en las oleadas y encaja el doble. Se ajusta su daño, no el de los demás. `tests/panoPelea.test.ts`.
- Una región nueva es datos: su archivo en `level/`, su entrada en `LEVELS` y `REGION_IDS`, en `REGION_LOOKS` y en `REGION_SCORES`. Menú, guardado, HUD y viaje salen de ahí. `Save.last` recuerda dónde se jugó.
- Una región se abre al terminar la anterior y no se vuelve a cerrar: repetir un duelo o borrar La Caída no quita La Colmena.
- `Goal.roads` son caminos alternativos completos: el destino sigue el que quede más cerca y se salta los hechos. `loose` dice que la región no tiene orden: cada punto de reunión cura la primera vez que se pisa.
- Los puntos de reunión de La Colmena cuentan desde más lejos (`r`): corriendo se pasaban de largo y recargar devolvía al muelle.
- `BossDef.seals`: la puerta del jefe no se abre hasta que suenan esas campanas. Los tres cierres dibujados no bastan: con dos quitados se pasaba por debajo del tercero.
- Los tiros de aire (`Region.vents`) suben a quien entra y a quien salta desde arriba le devuelven el salto; uno puede estar apagado hasta que suene su campana (`chime`).
- Un sólido `bare` choca pero no se dibuja: lo pinta un adorno. Las medidas del adorno `cirio` son las de sus muros en `colmena.ts`; si cambian unas, cambian las otras.
- La Madre es `aloof` (tras pegar de cerca salta atrás y tira) y `waxen` (la cera devuelta le gasta la guardia sin rebaja): sin lo primero, quien jugaba bien casi nunca veía su cera. Machacarla gana, pero tarda el doble.
- Un duelista que dispara adelanta el destello si estás tan cerca que la cera llegaría antes de 360 ms. El Goterón queda como siempre.
- El goterón que cae destella solo para quien está debajo a los 360 ms; quien se mete después no recibe daño: no se le pudo avisar.
- Al arrodillarse la Madre se apaga todo lo suyo (`hush`): Pábilos, ondas, gotas y charcos.
- Los charcos frenan por el radio que se ve en cada momento (`WaxField.size`), también mientras se extienden o cuajan.
- Un muro corrible tiene que empezar antes del borde desde el que se salta: el enganche mira en diagonal y, si el muro empieza después, la carrera se suelta al instante. `tests/colmena.test.ts` lo prueba con las ocho armas.
- El selector y Equipo son una sola pantalla con dos fases (`elegir`, `equipo`). Solo se abre desde el inicio: en la pausa no hay ni equipo ni, mientras no existan, reliquias.
- La lista de caras tiene principio y fin (`ui/roster.ts`: ventana de cuatro, muelle, repetición y sus cifras, sin DOM). El marcador va de una en una y la lista solo corre al salirse de la ventana; en los extremos no pasa nada. Lo que sale se corta en `.ventana`, donde cabe justa la señalada. La cara responde en la misma pulsación; nombre, color, modelo y voz cambian juntos al parar (`Selector.land`), y mientras corre no hay nombre en pantalla. Así pasar deprisa no monta a nadie por el camino. Confirmar en marcha vale la cara a la que va. `tests/roster.test.ts`, `selectorLista` y `selectorListaMando`.
- El que sale de escena sigue 30 cuadros sin verse ni oírse, para volver siempre en reposo y con los pies en el suelo.
- `audio.hush()` corta todo lo que no es música cambiando de vía (`lane`), y el saxofón en 0,12 s. Se llama antes de cada sonido de presentación (`Character.call`): por deprisa que se pase, solo se oye al que se ve.
- Confirmar un personaje no rehace la partida: se monta al entrar (`Game.go`). Así el mando nunca se bloquea.
- Hay partida empezada si hay alguna región con progreso; tener solo arma no cuenta. «Nueva partida» borra el progreso de ese personaje y conserva su arma y los campos desconocidos.
- Los retratos (`tanido.caras`) se rehacen solos al cambiar la compilación (`__TIRADA__`): si cambia un modelo, cambia su cara. El gesto de cada uno es `portrait` en su ficha y se deshace al terminar.
- `accent.wall` es luz lineal con el ACES ya descontado: lo que se ve es el color del encargo. Si cambia la exposición, hay que recalcularlo.
- Quien juega lo hace en la página publicada, que sale de `dist-single/`: un cambio que deba verse no está entregado hasta `npm run build:single` y publicarla. Ina «faltaba» en el selector por eso.
- Todo personaje nuevo aparece solo en el selector con su ficha completa (`call`, `portrait`, `accent.wall`). La lista admite cualquier número y enseña cuatro. `portrait.weapon` retrata con otra arma si la de presentarse tapa la cara, y `text.ultimate` da nombre a la definitiva.
- Ina nunca lleva dos armas en las manos: al cambiar, guarda una y saca la otra. El revólver guardado va oculto bajo la chaqueta y el disparo sale en el tick de la pulsación: la animación lo alcanza, no lo retrasa. `tests/inaDibujo.test.ts`.
- Los ecos de Última usan los mismos `seals` que Yugen, pero hasta seis. Estallan al cerrarse la vaina, no al golpear, y salpican a quien esté pegado y no lleve ninguno (`ECO.splash`): sin eso no valían contra grupos.
- El tambor se recarga solo en 0,7 s y una esquiva lo corta. La sexta bala pega el doble; el HUD pinta las seis.
- La esquiva y el gancho de Ina son desplazamientos instantáneos (`blink`) con los tiempos de la Tañedora: la regla de los 36 m/s no va con ellos porque quieren parecer un teletransporte. Llega a los mismos sitios que un gancho.
- `Combo.pause` detiene una demostración del selector a mitad: la Ráfaga sale de una pausa tras el segundo corte.
- Frenetismo tampoco enciende `repique.active`: el medidor es su reloj, como en el oso. Pulsar otra vez adelanta el final y pierde lo que quede.
- El Oni se aclara solo en ventanas, delante de Ina y de los avisos que tape (`WINDOW`, en `ina/oni.ts`). Aclararlo entero lo borraba: la cámara va a la espalda y él también. Se modela al entrar en la partida, como el oso.
- Lluvia de Notas (sustituye al espadón espectral) sigue la misma regla: el medidor es su reloj y `repique.active` no se enciende. Con menos carga, menos meteoritos en menos tiempo; pulsar otra vez no hace nada.
- Sus golpes van como `eco`: ni suman estilo ni crecen con él. El más cercano se lleva el daño entero y los demás, menos (`share`): así rinde parecido a la definitiva antigua tanto contra uno como contra veinte. No llevan parada ni derriban; solo el último pesa, y a un jefe lo tambalea una vez como mucho.
- Los meteoritos vienen del fondo del encuadre (`viewYaw`): cayendo a plomo no se veían hasta el golpe. Bajo techo nacen a 0,8 m de él, y ni la marca ni el golpe pasan de la pared.
- Caen cada dos semicorcheas y cantan el acorde que suena: entre los 24 hacen una melodía.
- Equilibrio de Ina: con precisión (seis balas, cambio y corte cargado al brillar la vaina) hace al menos un 15 % más de daño que nadie; a botonazos, menos que la Tañedora, y encaja más (`frail`). Se ajustan solo sus números. `tests/inaPelea.test.ts`.
- Un golpe por capas son cuatro como mucho: aire, impacto, material y cola. El aire se lanza al empezar el ataque para llegar a lo más alto en el contacto; las otras tres salen en el tick del `hit`, nunca antes. Lo que pega en el mismo tick suena como un solo golpe (`AudioEngine.flush`, después de los eventos de cada tick), y lo que llega a menos de 55 ms de otro igual o mayor, flojo y sin cola: una onda cruza a veinte en veinte ticks. `tests/sonido.test.ts`.
- Un arma nueva necesita su entrada en `BLOWS` y, si usa capas fuera de sus golpes, en `EXTRA`: `layersFor` dice qué se prepara al elegir personaje. Lo que falte se hace en el momento, y eso puede costar un cuadro.
- En una serie de varios golpes solo suena a remate el fuerte (`forceOf`): cuatro remates seguidos no son ninguno. Cada golpe lleva su propio aire.
- En Última la cola es el eco del disparo (`SHOT_ECHO`), y por eso su `tail` está vacío. En una ráfaga suena un solo eco.
- El aire de Habladurías acompaña al gesto de Mario; el zarpazo suena cuando el gato llega.
- El saxofón gana cuerpo con un realce de graves y una octava por debajo (`under`), dentro de la misma nota: sigue siendo una voz.
- El suelo que se pisa lo da `sim/level/floor.ts` a partir de los sólidos; un charco de cera manda sobre él.
- `TRIM` (`blows.ts`) rebaja los golpes grandes en su origen porque daban contra el techo de la salida. Si uno nuevo satura, se baja ahí, no en el compresor común: cambiaría a todos. Lo miden `npm run e2e -- sonido` (Pala), `sonidoManos`, `sonidoBadajo`… uno por arma, con audio de verdad y veinte enemigos.
- Prioridad de voces: avisos, golpes propios y el resto, 36 a la vez. Los avisos no pasan por `room`, que baja los demás efectos mientras suenan.
- `hush()` calla lo que suena; `reset()` además olvida al oso y el ataque: se usa al cambiar de zona, de personaje o salir. La pausa solo calla, menos al terminar una región: su última campana se deja.

### Sin Campana y lo que se gana

- `sim.endless` es `undefined` en la historia: todo lo del modo se consulta con `?.` y su valor por defecto deja la historia igual. Una mejora o una traba nueva es una entrada en sus datos y, si hace algo nuevo, su línea en `kit.ts` o `run.ts`.
- Las mejoras no pegan dentro de un golpe: se apuntan con `later` y pegan al tick siguiente, con `source: 'eco'`. Un eco no provoca ecos, y así no hay cadenas sin fin.
- La dificultad sale de la mezcla (`FORMATIONS`, `LAYERS`, `budget`); la vida enemiga sube poco y con techo. Pasada la oleada 14 el daño crece al cuadrado (`PRESSURE.late`): es lo que impide que una combinación aguante para siempre. Lo comprueba `tests/endlessBalance.test.ts` con el bot.
- Se cobra antes de enseñar (`bank`), con el `id` de la sesión, y el recibo queda en `ledger.open` hasta que se cierra el resumen: recargar a mitad lo vuelve a enseñar sin cobrar otra vez.
- Las trabas no valen en el contrarreloj: los tiempos tienen que poder compararse.
- Los colores comprados van en `uWear` (`world/material.ts`): ropa, metal y vetas. Con `w` a 0 no cubren nada; `new Vector4()` trae `w = 1`.
- Una sesión de historia va desde `go` hasta `depart` (salir, viajar o `regionDone`). `Game.tally` la apunta y la cierra `settle`; volver a montar la misma región (repetir el duelo) no abre otra. `ledger.worlds` suma las sesiones de cada mundo; borrar la región pone su suma a cero.
- Tras `regionDone` se vuelve siempre a la portada: el resumen necesita al personaje en `Foyer`. La página `final` del menú sale de ahí, sin región montada, así que «Seguir por…» vuelve a entrar.
- Capítulos de personaje (`CAPITULOS.md`): una `RegionDef` más, con `ChapterId` propio y fuera de `REGION_IDS`. Se guardan en `chapters` y `won`, aparte de `regions`: la historia no se entera. Escenario en `render/chapters/`, música en `audio/chapterScores.ts` y todo lo que se lee en `src/textos/capitulos.ts`. `tests/capitulos.test.ts` comprueba lo común y falla si sobra o falta un texto.
- El inicio tiene dos listas (`Menu.split`): opciones y capítulos (`Tome`), con un solo foco. Izquierda y derecha cruzan. Al señalar un capítulo, `onSpot` pone detrás a su personaje sobre su color (`Foyer.flood`). Controles y movimientos se consultan en la pausa.
- Entrar en el capítulo de otro no cambia quién juega la historia: `Game.owner` guarda al elegido, lo que se escribe en disco es siempre él (`persist`) y al salir se le devuelve el sitio (`handBack`). `store` guarda un capítulo en la partida de su dueño, no en la del elegido.
- La marca de un capítulo (`SaveGame.marks`: tiempo, nota y puntos de la vuelta en curso) no da Ecos ni maestría. Sin los puntos de toda la vuelta no hay nota. `npm run e2e -- capitulosMenu menuMedidas`.
- Los movimientos ganados viven en `sim/combat/premios.ts` y solo salen con `sim.learned`: ni la ficha del arma ni su equilibrio cambian sin haberlos ganado.
- El e2e `capituloMario` juega con `PadDriver`: botones y palancas de verdad, no pulsaciones metidas en la simulación. Lo lento es cargar la página tres veces, no la partida.
