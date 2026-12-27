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
