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
- `npm run golpes -- <carpeta> [lámina... | prefijo*]` — láminas de las Cuerdas (frente, lado y espaldas por fases) en `e2e/out/<carpeta>/`. Con `TANIDO_DIST=<dist>` se compara con otra compilación
- `VER=1 npx vitest run tests/balance.test.ts --disable-console-intercept` — cifras de los bots (medias de diez semillas; una sola engaña)

Playwright no es dependencia del proyecto: `e2e/lib.mjs` usa la instalación global si no hay local.

## Arquitectura

- `src/sim/` — el juego. 60 Hz fijos, determinista, sin Three.js, DOM ni `Math.random` (usa `Rng`).
  - `combat/badajo.ts`, `cuerdas.ts` — ataques como datos; `arsenal.ts` los reúne con las raíces de cada arma. `resonance.ts` — estilo y Repique. `cancel.ts`, `damage.ts`, `defense.ts`, `shapes.ts` — reglas puras, con tests. `profile.ts` — cifras de la ficha de cada arma, calculadas de sus ataques.
  - `player/player.ts`, `enemies/enemy.ts` — máquinas de estados (`core/fsm.ts`). `enemies/director.ts` — turnos de ataque y agenda de impactos.
  - `projectiles.ts` — gotas de cera, devolvibles. `waves.ts` — oleadas.
  - `level/` — un nivel es una lista de sólidos; de ella salen la física y el dibujo.
  - `events.ts` — la simulación solo anuncia lo que pasa; render, audio e interfaz escuchan.
- `src/render/` — lee la simulación e interpola. Nunca la modifica.
  - `anim/pose.ts` — poses por claves; brazos y piernas por cinemática inversa.
  - `whips/` — las Cuerdas. `whipRig.ts` decide qué hace cada una (colgada, en la mano, enrollada en alguien, recogiéndose); `lash.ts` es la física (Verlet, 240 pasos por segundo); `clips.ts`, posturas y puntería; `ropeMesh.ts`, la malla trenzada y el rollo; `lashTrail.ts`, la estela.
  - `performer.ts` — la Tañedora con todo lo suyo (cuerpo, estela, bufandas, efectos). La comparten la partida y la pantalla de Equipo.
  - `showroom/` — escena de Equipo: `bellRoom.ts` (campana rota), `poses.ts` (reposo de cada arma), `demo.ts` (toca un movimiento con pulsaciones), `showroom.ts` (cámara, cambio de arma, ciclo de vida).
  - `batch.ts` — piezas instanciadas en modo inmediato. `materials.ts` — material único, niebla y contorno.
- `src/input/` — teclado, ratón y mando → `InputFrame`. `buffer.ts` — 150 ms de memoria. `rumble.ts` — vibración del mando.
- `src/audio/` — sonido sintetizado al arrancar. `score.ts` — partitura como datos; `music.ts` la toca y sube o baja capas. `src/ui/` — menús, HUD y panel debug. `moves.ts` — lista de golpes: de ella salen el texto, los iconos (`glyphs.ts`) y las demostraciones de `equipment.ts`.
- `src/game.ts` — bucle: entrada → ticks → animación interpolada → dibujo.

## Convenciones

- Datos en ms, m y grados; lógica en ticks (`ticks(ms)`). Rumbo 0 = +Z y crece hacia +X; en local, +X es la izquierda.
- Un golpe está activo si `t > from && t <= to`. Los enemigos ralentizados tienen `t` fraccionario.
- La fase 1.0 de un clip de animación debe ser la pose de contacto: ahí congela el hitstop.
- La esquiva cancela todo: es regla en `canCancel`, no dato.
- Código en inglés; estados, eventos visibles, textos y comentarios en español.

## Depurar

F1 abre el panel (generador por tipo, subir rango, llenar Repique, volúmenes, invencible, congelar IA, cámara lenta, avanzar un tick).
Con `?prueba` en la URL existe `window.tanido`; `tanido.manual = true` y `tanido.advance(n)` avanzan ticks exactos.

## Decisiones

- Los tiempos se redondean a ticks: 0,28 s = 17, 0,20 s = 12, 0,15 s = 9, 50 ms = 3, 110 ms = 7.
- El hitstop congela solo a atacante y víctimas, y la esquiva puede cortar sus últimos 60 ms.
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
- Se guardan opciones, controles y una partida mínima (`core/save.ts`): el arma elegida en Equipo. Cambiar de arma peleando no la toca.
- Equipo lleva su propia `Simulation`, sin enemigos: las demostraciones juegan los ataques de verdad y no pueden tocar la partida, que ni avanza ni se dibuja mientras tanto. Un movimiento nuevo en `moves.ts` con `combo` ya se puede ver ahí.
- `Move.locked` bloquea un movimiento y explica cómo conseguirlo. Ninguno lo usa hasta que haya habilidades (fase 4).
- Niebla y luz de contorno son uniformes comunes: la escena de Equipo los presta solo mientras se dibuja.
