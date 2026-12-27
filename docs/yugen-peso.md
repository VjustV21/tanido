# Peso de Yugen

Valores de Yugen antes de darle más peso (commit `b72c202`). Sirven para comparar y para volver atrás.
Las cifras de combate salen de `VER=1 npx vitest run tests/peso.test.ts --disable-console-intercept`.

## Antes: movimiento

| Dato | Valor |
| --- | --- |
| Carrera / esprint | 8,8 / 12 m/s con las dos armas |
| Arranque / frenada | 95 / 75 m/s² |
| Giro (amortiguación) | 20 |
| Esquiva | 280 ms, 5,2 m, 200 ms de invulnerabilidad |
| Salto / doble salto | 12 / 11,2 m/s de impulso |

## Antes: ataques de Meridiana

Tiempos en ms: anticipación, golpe activo, recuperación, total y momento en que enlaza el siguiente.

| Ataque | Anticip. | Activo | Recup. | Total | Enlaza | Daño | Guardia | Hitstop | Empuje |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| m1 Alba | 120 | 90 | 240 | 450 | 220 | 15 | 9 | 50 | 3.5 |
| m2 Horizonte | 115 | 100 | 240 | 455 | 225 | 15 | 9 | 50 | 3.5 |
| m3 Vuelta de esfera | 130 | 170 | 250 | 550 | 310 | 21 | 13 | 50 | 4 |
| m4 Medianoche | 220 | 90 | 360 | 670 | 430 | 40 | 52 | 110 | 10 |
| mh1 Hora en punto | 240 | 90 | 330 | 660 | 390 | 34 | 48 | 110 | 6 |
| mh2 Segundero | 200 | 150 | 310 | 660 | 400 | 38 | 52 | 110 | 6 |
| mh3 Doce campanadas | 300 | 100 | 420 | 820 | 580 | 58 | 85 | 110 | 10 |
| mlh Minutero | 160 | 130 | 270 | 560 | 350 | 29 | 38 | 110 | 14 |
| mllh Rueda de escape | 160 | 440 | 280 | 880 | 650 | 12 + 12 + 27 | 14 + 14 + 35 | 50 + 50 + 110 | -5 + -5 + 11 |
| mlaunch Amanecer | 130 | 100 | 270 | 500 | 310 | 20 | 26 | 70 | 0.6 |
| mdodge Sombra | 80 | 120 | 230 | 430 | 220 | 20 | 12 | 60 | 5 |
| mcontra Contratiempo | 120 | 110 | 310 | 540 | 320 | 115 | 999 | 170 | 16 |
| mrel Cadencia | 170 | 120 | 250 | 540 | 320 | 30 | 39 | 90 | 7 |
| ma1 Cuarto | 90 | 90 | 220 | 400 | 200 | 14 | 8 | 50 | 1 |
| ma2 Media | 100 | 180 | 220 | 500 | 290 | 18 | 11 | 50 | 0.5 |
| ma3 Tres cuartos | 160 | 100 | 270 | 530 | 350 | 36 | 47 | 110 | 5 |
| mrelift Contraluz | 100 | 100 | 230 | 430 | 220 | 16 | 10 | 60 | 0.5 |
| marel Cadencia en vuelo | 130 | 110 | 220 | 460 | 250 | 24 | 31 | 80 | 1 |
| mplunge Caída de la aguja | 120 | 4000 | 0 | hasta el suelo | — | 14 | 18 | 35 | 1 |
| mland Hora cero | 0 | 70 | 340 | 410 | 240 | 34 | 55 | 110 | 6 |

## Antes: ataques de Vigilia

| Ataque | Total | Enlaza | Daño |
| --- | --- | --- | --- |
| v1 Primera voz | 380 | 190 | 9 |
| v2 Segunda voz | 370 | 180 | 9 |
| v3 Tercera voz | 380 | 190 | 10 |
| v4 Voz grave | 580 | 370 | 26 |
| vsoplo Soplo | 390 | 210 | 10 |
| vh1 Pedal | 640 | 380 | 28 |
| vh2 Pedal abierto | 790 | 520 | 44 |
| vlarga Nota larga | 480 | 330 | 7 |
| vlh Glosa | 510 | 300 | 24 |
| vllh Trémolo | 770 | 540 | 8 + 8 + 12 |
| vlaunch Escala | 530 | 330 | 16 |
| vdodge Fuga | 370 | 200 | 9 |
| vcontra Contravoz | 550 | 330 | 85 |
| vrel Respuesta | 460 | 260 | 12 |
| va1 Llovizna | 400 | 200 | 9 |
| va2 Aguacero | 550 | 340 | 7 + 8 |
| va3 Granizo | 520 | 350 | 26 |
| vrelift Arpegio | 430 | 230 | 13 |
| vpica Octava baja | 530 | 330 | 28 |
| varel Respuesta en vuelo | 450 | 240 | 14 |

## Antes: combates

Seis oleadas completas en Normal, media de seis semillas, con los bots de `tests/bots.ts`.

| Quién y cómo | Duración | Daño/s | Ataques | Impactos | Daño por impacto | Golpes recibidos |
| --- | --- | --- | --- | --- | --- | --- |
| Tañedora, dos armas | 74,2 s | 117 | 134 | 405 | 21,1 | 4,0 |
| Yugen, dos armas | 71,0 s | 129 | 130 | 294 | 31,0 | 3,3 |
| Tañedora, solo Badajo | 79,3 s | 113 | 166 | 297 | 30,1 | 5,3 |
| Yugen, solo Meridiana | 76,1 s | 120 | 138 | 278 | 32,7 | 6,5 |

Cadena ligera sobre un muñeco: Badajo 67,5 de daño/s (vuelta de 1,15 s), Meridiana 64,1 (1,36 s), Cuerdas 50,5, Vigilia 35,1.

# Ahora

Los números viven en dos sitios: `src/sim/characters.ts` (velocidad por arma y esquiva) y `src/sim/combat/meridiana.ts` (ataques).
El cuerpo y el dibujo, en `src/render/characters/yugen/` (`parts.ts`, `clips.ts`, `rig.ts`, `flair.ts`).

## Ahora: movimiento

| Dato | Meridiana | Vigilia |
| --- | --- | --- |
| Carrera / esprint | 7,48 / 10,2 m/s (−15 %) | 8,18 / 11,16 m/s (−7 %) |
| Arranque | ×0,55 | ×0,85 |
| Frenada | ×0,50 | ×0,85 |
| Giro | ×0,55 | ×0,85 |

| Dato | Valor |
| --- | --- |
| Esquiva | 340 ms, 4,4 m, 200 ms de invulnerabilidad. Empuja al principio y frena al final |
| Salto / doble salto | sin cambios: misma altura y mismo alcance |

Manda el arma equipada, aunque Meridiana esté guardada a la espalda.

## Ahora: ataques de Meridiana

| Ataque | Anticip. | Activo | Recup. | Total | Enlaza | Daño | Guardia | Hitstop | Empuje |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| m1 Alba | 160 | 90 | 300 | 550 | 270 | 20 | 16 | 80 | 4.5 |
| m2 Horizonte | 155 | 100 | 300 | 555 | 275 | 20 | 16 | 80 | 4.5 |
| m3 Vuelta de esfera | 185 | 170 | 320 | 675 | 385 | 27 | 21.6 | 80 | 5 |
| m4 Medianoche | 290 | 90 | 440 | 820 | 525 | 52 | 78 | 180 | 12 |
| mh1 Hora en punto | 310 | 90 | 405 | 805 | 475 | 44 | 72 | 140 | 7 |
| mh2 Segundero | 265 | 150 | 385 | 800 | 485 | 49 | 78 | 140 | 7 |
| mh3 Doce campanadas | 390 | 100 | 510 | 1000 | 705 | 75 | 125 | 180 | 12 |
| mlh Minutero | 215 | 130 | 340 | 685 | 430 | 38 | 57 | 140 | 15 |
| mllh Rueda de escape | 235 | 450 | 390 | 1075 | 790 | 16 + 16 + 35 | 22 + 22 + 52.5 | 80 + 80 + 140 | -5 + -5 + 12 |
| mlaunch Amanecer | 170 | 100 | 340 | 610 | 380 | 26 | 39 | 80 | 0.6 |
| mdodge Sombra | 110 | 120 | 295 | 525 | 270 | 26 | 20.8 | 80 | 6 |
| mcontra Contratiempo | 155 | 110 | 390 | 655 | 390 | 150 | 999 | 180 | 18 |
| mrel Cadencia | 220 | 120 | 315 | 655 | 395 | 39 | 58.5 | 140 | 8 |
| ma1 Cuarto | 125 | 90 | 275 | 490 | 250 | 18 | 14.4 | 80 | 1 |
| ma2 Media | 145 | 180 | 285 | 610 | 355 | 23 | 18.400000000000002 | 80 | 0.5 |
| ma3 Tres cuartos | 210 | 100 | 340 | 650 | 430 | 47 | 70.5 | 180 | 5 |
| mrelift Contraluz | 135 | 100 | 290 | 525 | 270 | 21 | 16.8 | 80 | 0.5 |
| marel Cadencia en vuelo | 170 | 110 | 280 | 560 | 305 | 31 | 46.5 | 140 | 1 |
| mplunge Caída de la aguja | 150 | 4000 | 0 | hasta el suelo | — | 18 | 27 | 35 | 1 |
| mland Hora cero | 0 | 70 | 430 | 500 | 295 | 44 | 82 | 140 | 7 |

- El tercero resiste golpes ligeros (hasta 12 de daño) durante la anticipación y el tajo; el cuarto no se interrumpe con nada.
- La esquiva y la parada cortan los últimos 130 ms del hitstop: nunca esperan más de 60 ms.
- Vigilia no cambia: sus ataques son los de la tabla de antes.

## Ahora: combates

Mismas seis oleadas, mismas seis semillas y mismos bots. La Tañedora no cambia.

| Quién y cómo | Duración | Daño/s | Ataques | Daño por impacto | Golpes recibidos |
| --- | --- | --- | --- | --- | --- |
| Tañedora, dos armas | 74,2 s | 117 | 134 | 21,1 | 4,0 |
| Yugen, dos armas | 70,9 s | 129 | 125 | 32,4 | 5,0 |
| Tañedora, solo Badajo | 79,3 s | 113 | 166 | 30,1 | 5,3 |
| Yugen, solo Meridiana | 80,5 s | 113 | 132 | 34,8 | 8,8 |

Con diez semillas: Tañedora 74,4 s y 4,8 golpes recibidos, Yugen 72,7 s y 5,3; solo con Badajo 79,8 s y 9,1, solo con Meridiana 76,4 s y 9,5.
Cadena ligera de Meridiana: 64,8 de daño/s (antes 64,1), con una vuelta de 1,67 s (antes 1,36).
