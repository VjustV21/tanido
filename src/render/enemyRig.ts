import { BufferAttribute, BufferGeometry, Euler, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import { ticks } from '../core/time';
import type { SimEvent } from '../sim/events';
import { DEBRIS_LIFE, type DebrisField, type DebrisKind } from '../sim/debris';
import { glintAt, type EnemyId } from '../sim/enemies/defs';
import type { Projectile } from '../sim/projectiles';
import { WAVES } from '../sim/waves';
import type { Enemy } from '../sim/enemies/enemy';
import { boneMatrix, solveTwoBone } from './anim/ik';
import { Batches, type Flash } from './batch';
import { Geo } from './geo';
import { stylized } from './materials';
import { PAL } from './palette';

const RAD = Math.PI / 180;
const ARM = 0.42;

function buildParts() {
  const g = () => new Geo();
  const parts = {
    // --- Pábilo: cera y tela alrededor de una mecha, máscara de bronce sin boca.
    robe: g()
      .lathe([[0.16, 1], [0.24, 0.82], [0.33, 0.5], [0.46, 0.16], [0.52, 0.02]], 7, PAL.cloth, { vary: 0.22 })
      .lathe([[0.17, 1.02], [0.26, 0.84], [0.29, 0.66]], 7, PAL.clothLight, { vary: 0.2 })
      .box(0.09, 0.5, 0.02, PAL.waxDark, { at: [0.12, 0.62, 0.31], rot: [-0.3, 0.2, 0.1] })
      .box(0.06, 0.34, 0.02, PAL.wax, { at: [-0.1, 0.74, 0.27], rot: [-0.3, -0.2, -0.06] }),
    torso: g()
      .cyl(0.2, 0.2, 0.34, 7, PAL.wax, { at: [0, 0.16, 0], scale: [1.1, 1, 0.85], vary: 0.14 })
      .ico(0.13, 0, PAL.waxDark, { at: [0.24, 0.3, 0] })
      .ico(0.13, 0, PAL.waxDark, { at: [-0.24, 0.3, 0] })
      .torus(0.21, 0.035, 8, PAL.bronzeDark, { at: [0, 0.02, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 }),
    mask: g()
      .cyl(0.13, 0.17, 0.3, 7, PAL.wax, { at: [0, 0.14, -0.04], vary: 0.1 })
      .lathe([[0.02, 0.17], [0.1, 0.14], [0.155, 0.04], [0.16, -0.06], [0.11, -0.16], [0.03, -0.2]], 8, PAL.bronze, {
        at: [0, 0.13, 0.06], rot: [0, 0, 0], scale: [1, 1.05, 0.8], vary: 0.2,
      })
      .box(0.075, 0.022, 0.03, PAL.coral, { at: [0.062, 0.17, 0.172], rot: [0, 0.35, 0.28], glow: 2.6 })
      .box(0.075, 0.022, 0.03, PAL.coral, { at: [-0.062, 0.17, 0.172], rot: [0, -0.35, -0.28], glow: 2.6 })
      .box(0.012, 0.09, 0.02, PAL.bronzeDark, { at: [0, 0.03, 0.18] })
      .cyl(0.012, 0.018, 0.12, 4, PAL.abyss, { at: [0, 0.34, -0.02] }),
    flame: g()
      .cone(0.055, 0.2, 5, PAL.coralHot, { at: [0, 0.1, 0], glow: 3 })
      .ico(0.055, 0, PAL.coral, { at: [0, 0.02, 0], glow: 3 }),
    limb: g().cyl(0.05, 0.036, ARM, 5, PAL.waxDark, { at: [0, -ARM / 2, 0], vary: 0.16 }),
    claw: g()
      .cyl(0.04, 0.075, ARM * 0.8, 5, PAL.clothLight, { at: [0, -ARM * 0.4, 0], vary: 0.2 })
      .cone(0.03, 0.34, 4, PAL.bronze, { at: [0.05, -ARM - 0.1, 0.02], rot: [Math.PI, 0, 0.12] })
      .cone(0.03, 0.4, 4, PAL.bronze, { at: [0, -ARM - 0.13, 0.04], rot: [Math.PI - 0.1, 0, 0] })
      .cone(0.03, 0.34, 4, PAL.bronze, { at: [-0.05, -ARM - 0.1, 0.02], rot: [Math.PI, 0, -0.12] }),
    // --- Celador: media campana por escudo. Ancho, bajo y pesado.
    celRobe: g()
      .lathe([[0.2, 0.98], [0.34, 0.8], [0.42, 0.5], [0.5, 0.16], [0.54, 0.02]], 6, PAL.patina, { vary: 0.22 })
      .torus(0.44, 0.04, 6, PAL.bronzeDark, { at: [0, 0.42, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 }),
    celTorso: g()
      .cyl(0.3, 0.26, 0.4, 6, PAL.bronzeDark, { at: [0, 0.16, 0], scale: [1.15, 1, 0.9], vary: 0.2 })
      .lathe([[0.02, 0.2], [0.13, 0.14], [0.19, 0], [0.2, -0.06]], 6, PAL.bronze, { at: [0.36, 0.3, 0], rot: [0, 0, -0.5], vary: 0.2 })
      .lathe([[0.02, 0.2], [0.13, 0.14], [0.19, 0], [0.2, -0.06]], 6, PAL.bronze, { at: [-0.36, 0.3, 0], rot: [0, 0, 0.5], vary: 0.2 }),
    celMask: g()
      .cyl(0.17, 0.2, 0.26, 6, PAL.bronzeDark, { at: [0, 0.12, -0.02], vary: 0.2 })
      .cyl(0.2, 0.2, 0.06, 6, PAL.bronze, { at: [0, 0.27, -0.02], vary: 0.2 })
      .box(0.24, 0.03, 0.05, PAL.coral, { at: [0, 0.14, 0.16], glow: 2.8 })
      .cyl(0.012, 0.018, 0.1, 4, PAL.abyss, { at: [0, 0.33, -0.02] }),
    // La boca de la campana mira al frente: el escudo se ve desde cualquier ángulo.
    shield: g()
      .lathe([[0.05, 0.5], [0.24, 0.46], [0.36, 0.3], [0.44, 0.06], [0.6, -0.2], [0.72, -0.42]], 9, PAL.bronze, { rot: [0.12, 0, 0], scale: [1, 1.12, 0.42], vary: 0.24, glow: 0.16 })
      .torus(0.44, 0.04, 9, PAL.patina, { at: [0, 0.04, 0], rot: [Math.PI / 2, 0, 0], scale: [1.02, 0.46, 1], vary: 0.2 })
      .box(0.05, 0.5, 0.03, PAL.coral, { at: [0.1, 0.02, 0.24], rot: [0.12, 0, 0.35], glow: 0.9 }),
    club: g()
      .cyl(0.03, 0.035, 0.7, 5, PAL.wood, { at: [0, -0.35, 0] })
      .torus(0.17, 0.06, 7, PAL.bronze, { at: [0, -0.82, 0], vary: 0.25 }),
    // --- Goterón: vela alta y torcida con ala de cera; pálido, se ve de lejos.
    gotRobe: g()
      .lathe([[0.15, 1.24], [0.2, 0.9], [0.24, 0.5], [0.36, 0.14], [0.46, 0.02]], 7, PAL.wax, { vary: 0.16 })
      .cyl(0.05, 0.02, 0.5, 5, PAL.waxDark, { at: [0.2, 0.7, 0.12], rot: [0, 0, 0.1] })
      .cyl(0.045, 0.02, 0.36, 5, PAL.waxDark, { at: [-0.18, 0.86, 0.12], rot: [0, 0, -0.1] })
      .cyl(0.045, 0.02, 0.42, 5, PAL.waxDark, { at: [0.02, 0.8, -0.2] }),
    gotTorso: g().cyl(0.17, 0.17, 0.44, 7, PAL.wax, { at: [0, 0.16, 0], vary: 0.14 }).torus(0.19, 0.035, 8, PAL.bronzeDark, { at: [0, 0.06, 0], rot: [Math.PI / 2, 0, 0] }),
    gotMask: g()
      .cyl(0.13, 0.15, 0.28, 7, PAL.wax, { at: [0, 0.1, 0], vary: 0.1 })
      .lathe([[0.03, 0.36], [0.12, 0.33], [0.4, 0.2], [0.44, 0.1], [0.38, 0.13], [0.12, 0.2]], 9, PAL.wax, { vary: 0.16 })
      .cone(0.045, 0.24, 5, PAL.waxDark, { at: [0.36, 0.04, 0.12], rot: [Math.PI, 0, 0] })
      .cone(0.04, 0.18, 5, PAL.waxDark, { at: [-0.34, 0.06, -0.14], rot: [Math.PI, 0, 0] })
      .cone(0.04, 0.2, 5, PAL.waxDark, { at: [-0.12, 0.05, 0.37], rot: [Math.PI, 0, 0] })
      .ico(0.055, 0, PAL.coral, { at: [0, 0.1, 0.14], glow: 3 }),
    drop: g()
      .ico(0.3, 1, PAL.coral, { glow: 2.2, vary: 0.1 })
      .ico(0.2, 0, PAL.coralHot, { scale: [1.25, 1.25, 1.25], glow: 3 }),
    // --- Polilla: máscara con alas de tela y nervios de bronce.
    moth: g()
      .cyl(0.15, 0.04, 0.6, 6, PAL.clothLight, { at: [0, 0.5, -0.12], rot: [0.5, 0, 0], vary: 0.24 })
      .ico(0.2, 0, PAL.cloth, { at: [0, 0.76, 0.04], vary: 0.2 })
      .lathe([[0.02, 0.17], [0.1, 0.14], [0.155, 0.04], [0.16, -0.06], [0.11, -0.16], [0.03, -0.2]], 8, PAL.bronze, { at: [0, 0.84, 0.17], scale: [1.05, 1.05, 0.8], vary: 0.2 })
      .box(0.09, 0.024, 0.03, PAL.coral, { at: [0.068, 0.88, 0.29], rot: [0, 0.35, 0.4], glow: 2.8 })
      .box(0.09, 0.024, 0.03, PAL.coral, { at: [-0.068, 0.88, 0.29], rot: [0, -0.35, -0.4], glow: 2.8 })
      .cone(0.02, 0.5, 4, PAL.bronze, { at: [0.12, 1.16, 0.18], rot: [0.5, 0, -0.35] })
      .cone(0.02, 0.5, 4, PAL.bronze, { at: [-0.12, 1.16, 0.18], rot: [0.5, 0, 0.35] }),
    // Ala izquierda (+X); la derecha es la misma girada.
    wing: g()
      .add(fan([[0, 0.12], [0.62, 0.5], [1.18, 0.34], [1.02, -0.1], [0.66, -0.3], [0, -0.12]]), PAL.clothLight, { vary: 0.22 })
      .add(fan([[0.05, -0.1], [0.62, -0.32], [0.7, -0.72], [0.36, -0.7]]), PAL.coralDeep, { vary: 0.2 })
      .box(0.68, 0.025, 0.03, PAL.bronze, { at: [0.33, 0, 0.3], rot: [0, -0.5, 0] })
      .box(0.56, 0.02, 0.03, PAL.bronze, { at: [0.88, 0, 0.42], rot: [0, 0.27, 0] })
      .ico(0.09, 0, PAL.coral, { at: [0.78, 0.02, 0.12], scale: [1, 0.3, 1], glow: 1.6 }),
    // --- Sacristán: el doble de alto que nadie, mitra partida y maza de campana.
    sacRobe: g()
      .lathe([[0.2, 1.02], [0.3, 0.84], [0.36, 0.5], [0.5, 0.14], [0.6, 0.01]], 8, PAL.abyss, { vary: 0.35 })
      .box(0.17, 0.8, 0.02, PAL.coralDeep, { at: [0, 0.5, 0.42], rot: [-0.28, 0, 0], vary: 0.1 })
      .box(0.09, 0.09, 0.03, PAL.coral, { at: [0, 0.34, 0.485], rot: [-0.28, 0, 0.78], glow: 2 }),
    sacTorso: g()
      .cyl(0.27, 0.22, 0.42, 8, PAL.cloth, { at: [0, 0.16, 0], scale: [1.15, 1, 0.85], vary: 0.2 })
      .lathe([[0.1, 0.46], [0.24, 0.42], [0.36, 0.26], [0.42, 0.1]], 8, PAL.bronzeDark, { scale: [1.1, 1, 0.9], vary: 0.25 })
      .torus(0.4, 0.028, 8, PAL.coral, { at: [0, 0.12, 0], rot: [Math.PI / 2, 0, 0], scale: [1.08, 0.9, 1], glow: 0.8 }),
    sacMask: g()
      .cyl(0.13, 0.16, 0.3, 7, PAL.abyss, { at: [0, 0.12, -0.03] })
      .lathe([[0.02, 0.2], [0.11, 0.15], [0.155, 0.03], [0.14, -0.1], [0.03, -0.24]], 8, PAL.bronze, { at: [0, 0.13, 0.07], scale: [1, 1.1, 0.8], vary: 0.2 })
      .box(0.09, 0.024, 0.03, PAL.coral, { at: [0.066, 0.17, 0.18], rot: [0, 0.35, -0.3], glow: 3 })
      .box(0.09, 0.024, 0.03, PAL.coral, { at: [-0.066, 0.17, 0.18], rot: [0, -0.35, 0.3], glow: 3 })
      .cone(0.12, 0.5, 4, PAL.bronze, { at: [0.09, 0.5, -0.04], rot: [0, 0.4, -0.22], vary: 0.25 })
      .cone(0.12, 0.4, 4, PAL.bronze, { at: [-0.1, 0.44, -0.04], rot: [0, 0.2, 0.34], vary: 0.25 }),
    mace: g()
      .cyl(0.028, 0.034, 1.15, 5, PAL.wood, { at: [0, -0.4, 0] })
      .lathe([[0.02, 0.2], [0.1, 0.17], [0.16, 0.02], [0.21, -0.16], [0.29, -0.28], [0.26, -0.29]], 8, PAL.bronze, { at: [0, -1.05, 0], vary: 0.25 })
      .ico(0.09, 0, PAL.coral, { at: [0, -1.33, 0], glow: 2.6 }),
    // --- El Campanero Hueco: ropa de campanero sobre aros de bronce, y dentro nadie. Por cabeza, una campana vacía.
    camRobe: g()
      .lathe([[0.24, 1.04], [0.33, 0.8], [0.37, 0.52], [0.48, 0.2]], 9, PAL.coat, { vary: 0.3 })
      // Bajos en jirones, y por la abertura se ve la luz.
      .cone(0.13, 0.44, 4, PAL.coat, { at: [0.34, 0.16, 0.2], rot: [Math.PI, 0.3, 0.1], vary: 0.25 })
      .cone(0.13, 0.5, 4, PAL.coat, { at: [-0.34, 0.14, 0.18], rot: [Math.PI, -0.3, -0.1], vary: 0.25 })
      .cone(0.14, 0.42, 4, PAL.coatLight, { at: [0.3, 0.17, -0.26], rot: [Math.PI, 0, 0], vary: 0.25 })
      .cone(0.14, 0.52, 4, PAL.coat, { at: [-0.24, 0.13, -0.32], rot: [Math.PI, 0, 0], vary: 0.25 })
      .cone(0.13, 0.4, 4, PAL.coatLight, { at: [0.02, 0.17, -0.42], rot: [Math.PI, 0, 0], vary: 0.25 })
      .box(0.13, 0.62, 0.03, PAL.coral, { at: [0, 0.62, 0.36], rot: [-0.16, 0, 0], glow: 0.9 })
      .box(0.1, 0.78, 0.05, PAL.coatLight, { at: [0.12, 0.6, 0.37], rot: [-0.16, 0, 0.05], vary: 0.2 })
      .box(0.1, 0.78, 0.05, PAL.coatLight, { at: [-0.12, 0.6, 0.37], rot: [-0.16, 0, -0.05], vary: 0.2 })
      .torus(0.35, 0.035, 9, PAL.straw, { at: [0, 0.78, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 }),
    camTorso: g()
      .torus(0.24, 0.03, 9, PAL.bronze, { at: [0, 0.02, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 })
      .torus(0.3, 0.035, 9, PAL.bronze, { at: [0, 0.16, 0], rot: [Math.PI / 2, 0, 0], scale: [1.1, 0.85, 1], vary: 0.2 })
      .torus(0.31, 0.035, 9, PAL.bronze, { at: [0, 0.3, 0], rot: [Math.PI / 2, 0, 0], scale: [1.15, 0.85, 1], vary: 0.2 })
      .ico(0.13, 0, PAL.coral, { at: [0, 0.18, 0], scale: [0.9, 1.6, 0.9], glow: 1.8 })
      // Capa corta de lluvia y hombreras de campana.
      .lathe([[0.1, 0.52], [0.26, 0.47], [0.42, 0.33], [0.46, 0.2]], 8, PAL.coat, { scale: [1.12, 1, 0.9], vary: 0.3 })
      .box(0.05, 0.42, 0.04, PAL.bronzeDark, { at: [0, 0.18, -0.27], vary: 0.2 })
      .lathe([[0.02, 0.2], [0.11, 0.15], [0.17, 0], [0.22, -0.1]], 7, PAL.bronze, { at: [0.42, 0.36, 0], rot: [0, 0, -0.6], vary: 0.25 })
      .lathe([[0.02, 0.2], [0.11, 0.15], [0.17, 0], [0.22, -0.1]], 7, PAL.patina, { at: [-0.42, 0.36, 0], rot: [0, 0, 0.6], vary: 0.25 }),
    camMask: g()
      .lathe([[0.02, 0.5], [0.11, 0.48], [0.17, 0.36], [0.2, 0.14], [0.27, -0.02], [0.31, -0.08], [0.27, -0.06]], 11, PAL.bronze, { vary: 0.24 })
      .torus(0.205, 0.018, 11, PAL.patina, { at: [0, 0.14, 0], rot: [Math.PI / 2, 0, 0] })
      .torus(0.06, 0.02, 7, PAL.bronzeDark, { at: [0, 0.54, 0] })
      // Grieta: por ahí se escapa lo que queda dentro.
      .box(0.025, 0.17, 0.02, PAL.coral, { at: [0.05, 0.02, 0.265], rot: [-0.42, 0.2, 0.3], glow: 2.6 })
      .box(0.02, 0.18, 0.02, PAL.coral, { at: [0.035, 0.18, 0.2], rot: [-0.1, 0.1, -0.35], glow: 2.6 }),
    // Pértiga de tocar: madera larga con una campana rajada en la punta.
    pole: g()
      .cyl(0.032, 0.038, 2.15, 6, PAL.wood, { at: [0, -0.2, 0], vary: 0.2 })
      .torus(0.05, 0.02, 7, PAL.bronze, { at: [0, -0.35, 0], rot: [Math.PI / 2, 0, 0] })
      .torus(0.05, 0.02, 7, PAL.bronze, { at: [0, 0.3, 0], rot: [Math.PI / 2, 0, 0] })
      .cone(0.05, 0.2, 5, PAL.bronze, { at: [0, 0.95, 0] })
      .lathe([[0.02, 0.24], [0.1, 0.22], [0.16, 0.08], [0.2, -0.14], [0.3, -0.27], [0.27, -0.28]], 10, PAL.bronze, { at: [0, -1.26, 0], vary: 0.25 })
      .torus(0.19, 0.018, 10, PAL.patina, { at: [0, -1.34, 0], rot: [Math.PI / 2, 0, 0] })
      .box(0.03, 0.3, 0.02, PAL.coral, { at: [0, -1.38, 0.21], rot: [0.2, 0, 0.25], glow: 2.4 })
      .ico(0.09, 0, PAL.coral, { at: [0, -1.52, 0], glow: 2.4 }),
    // --- Muñecos
    dummy: g()
      .cyl(0.05, 0.06, 0.9, 6, PAL.wood, { at: [0, 0.45, 0] })
      .cyl(0.42, 0.5, 0.12, 8, PAL.stoneDark, { at: [0, 0.06, 0] })
      .cyl(0.26, 0.2, 0.62, 8, PAL.straw, { at: [0, 1.12, 0], vary: 0.25 })
      .torus(0.25, 0.028, 9, PAL.wood, { at: [0, 0.98, 0], rot: [Math.PI / 2, 0, 0] })
      .torus(0.27, 0.028, 9, PAL.wood, { at: [0, 1.28, 0], rot: [Math.PI / 2, 0, 0] })
      .cyl(0.045, 0.045, 1.15, 5, PAL.wood, { at: [0, 1.28, 0], rot: [0, 0, Math.PI / 2] })
      .ico(0.17, 1, PAL.straw, { at: [0, 1.62, 0], vary: 0.25 })
      .box(0.14, 0.03, 0.03, PAL.coral, { at: [0, 1.64, 0.16], glow: 0.8 }),
    plates: g()
      .cyl(0.33, 0.27, 0.66, 6, PAL.bronze, { at: [0, 1.13, 0], vary: 0.25 })
      .torus(0.33, 0.03, 6, PAL.patina, { at: [0, 1.44, 0], rot: [Math.PI / 2, 0, 0] })
      .torus(0.29, 0.03, 6, PAL.patina, { at: [0, 0.84, 0], rot: [Math.PI / 2, 0, 0] })
      .box(0.34, 0.3, 0.08, PAL.bronzeDark, { at: [0.46, 1.42, 0], rot: [0, 0, -0.4], vary: 0.2 })
      .box(0.34, 0.3, 0.08, PAL.bronzeDark, { at: [-0.46, 1.42, 0], rot: [0, 0, 0.4], vary: 0.2 })
      .lathe([[0.02, 0.26], [0.13, 0.2], [0.2, 0.04], [0.23, -0.06]], 7, PAL.bronze, { at: [0, 1.62, 0], vary: 0.2 }),
    metroBase: g()
      .cyl(0.3, 0.62, 1.9, 4, PAL.bronzeDark, { at: [0, 0.95, 0], rot: [0, Math.PI / 4, 0], vary: 0.2 })
      .box(0.08, 1.5, 0.05, PAL.coral, { at: [0, 0.95, 0.35], rot: [-0.165, 0, 0], glow: 0.35 })
      .cyl(0.36, 0.36, 0.1, 4, PAL.bronze, { at: [0, 1.95, 0], rot: [0, Math.PI / 4, 0] })
      .ico(0.13, 0, PAL.patina, { at: [0, 2.1, 0] }),
    metroArm: g()
      .box(0.08, 0.06, 2.7, PAL.bronze, { at: [0, 0, 1.35] })
      .cyl(0.2, 0.3, 0.42, 6, PAL.bronze, { at: [0, 0, 2.7], rot: [Math.PI / 2, 0, 0], vary: 0.2 })
      .box(0.34, 0.05, 0.05, PAL.coral, { at: [0, 0.1, 2.5], glow: 1.6 }),
    bellFrame: g()
      .cyl(0.07, 0.1, 2.5, 5, PAL.stone, { at: [0.75, 1.25, 0], vary: 0.2 })
      .cyl(0.07, 0.1, 2.5, 5, PAL.stone, { at: [-0.75, 1.25, 0], vary: 0.2 })
      .box(1.9, 0.14, 0.2, PAL.stoneDark, { at: [0, 2.5, 0] })
      .box(2, 0.12, 0.7, PAL.stoneDark, { at: [0, 0.06, 0] }),
    bell: g()
      .lathe([[0.02, 0], [0.14, -0.02], [0.23, -0.12], [0.28, -0.4], [0.36, -0.68], [0.48, -0.86], [0.46, -0.9]], 10, PAL.bronze, { vary: 0.18 })
      .torus(0.3, 0.02, 10, PAL.patina, { at: [0, -0.46, 0], rot: [Math.PI / 2, 0, 0] })
      .ico(0.09, 0, PAL.coral, { at: [0, -0.92, 0], glow: 1.6 }),
    ember: g().ico(0.07, 0, PAL.coral, { glow: 2.2 }),
    // --- Restos
    scrapWax: g().ico(0.16, 0, PAL.wax, { scale: [1, 0.7, 1], vary: 0.2 }),
    scrapCloth: g().box(0.4, 0.04, 0.34, PAL.clothLight, { rot: [0.1, 0, 0.2], vary: 0.2 }),
    scrapClaw: g()
      .cone(0.03, 0.36, 4, PAL.bronze, { at: [0.05, 0, 0], rot: [0, 0, 0.12] })
      .cone(0.03, 0.4, 4, PAL.bronze, { rot: [0.1, 0, 0] })
      .cone(0.03, 0.36, 4, PAL.bronze, { at: [-0.05, 0, 0], rot: [0, 0, -0.12] }),
    scrapPlate: g().lathe([[0.3, 0.1], [0.36, -0.16], [0.42, -0.24]], 4, PAL.bronze, { scale: [1, 1, 0.3], vary: 0.25 }),
    scrapMask: g().lathe([[0.02, 0.17], [0.1, 0.14], [0.155, 0.04], [0.16, -0.06], [0.11, -0.16], [0.03, -0.2]], 8, PAL.bronze, { scale: [1, 1.05, 0.6], vary: 0.2 }),
  };
  return Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.build()])) as Record<keyof typeof parts, ReturnType<Geo['build']>>;
}
type PartKey = keyof ReturnType<typeof buildParts>;

/** Polígono plano de dos caras en el plano XZ, en abanico desde el primer punto. */
function fan(p: readonly (readonly [number, number])[]): BufferGeometry {
  const v: number[] = [];
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[0]!, p[i]!, p[i + 1]!];
    v.push(a[0], 0.01, a[1], b[0], 0.01, b[1], c[0], 0.01, c[1], a[0], -0.01, a[1], c[0], -0.01, c[1], b[0], -0.01, b[1]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(v.length), 3));
  return g;
}

interface Body {
  robe: PartKey;
  torso: PartKey;
  mask: PartKey;
  /** Altura de cintura y cabeza, y tamaño general. */
  waist: number;
  neck: number;
  size: number;
  /** Lo que empuña la derecha. */
  tool?: PartKey;
  /** Con las dos manos. */
  both?: boolean;
  /** Altura de la llama respecto a la cabeza; por defecto, encima. */
  light?: number;
}
const BODIES: Partial<Record<EnemyId, Body>> = {
  pabilo: { robe: 'robe', torso: 'torso', mask: 'mask', waist: 0.94, neck: 0.4, size: 1 },
  celador: { robe: 'celRobe', torso: 'celTorso', mask: 'celMask', waist: 0.94, neck: 0.42, size: 1.12, tool: 'club' },
  goteron: { robe: 'gotRobe', torso: 'gotTorso', mask: 'gotMask', waist: 1.2, neck: 0.4, size: 1 },
  sacristan: { robe: 'sacRobe', torso: 'sacTorso', mask: 'sacMask', waist: 0.98, neck: 0.44, size: 1.5, tool: 'mace' },
  campanero: { robe: 'camRobe', torso: 'camTorso', mask: 'camMask', waist: 1.02, neck: 0.56, size: 1.42, tool: 'pole', both: true, light: -0.1 },
};

type Hand = readonly [number, number, number];
interface Stance {
  pitch: number;
  twist?: number;
  sink?: number;
  r: Hand;
  l: Hand;
}
/** Tres poses por ataque: armada, tensa (tras el destello) y contacto; más el final del recorrido. */
interface Act {
  wind: Stance;
  coil: Stance;
  hit: Stance;
  end: Stance;
}
const ACTS: Record<string, Act> = {
  empellon: {
    wind: { pitch: -14, twist: 20, sink: 0.06, r: [-0.6, 0.8, -0.3], l: [0.2, 0.9, 0.3] },
    coil: { pitch: -26, twist: 34, sink: 0.2, r: [-0.6, 0.8, -0.4], l: [0.1, 0.8, 0.22] },
    hit: { pitch: 24, twist: -18, sink: 0.1, r: [-0.6, 0.8, -0.3], l: [0.05, 0.95, 0.85] },
    end: { pitch: 30, twist: -20, sink: 0.14, r: [-0.6, 0.7, -0.1], l: [0.05, 0.9, 0.8] },
  },
  badajazo: {
    wind: { pitch: -14, twist: -34, r: [-0.6, 1.7, -0.1], l: [0.4, 0.9, 0.4] },
    coil: { pitch: -24, twist: -52, r: [-0.45, 1.85, -0.3], l: [0.42, 0.9, 0.4] },
    hit: { pitch: 34, twist: 16, sink: 0.12, r: [-0.05, 0.7, 0.85], l: [0.5, 0.8, 0.1] },
    end: { pitch: 40, twist: 24, sink: 0.16, r: [0.1, 0.4, 0.75], l: [0.5, 0.8, 0.1] },
  },
  gota: {
    wind: { pitch: -10, twist: -30, r: [-0.5, 1.9, -0.15], l: [0.3, 1.2, 0.6] },
    coil: { pitch: -20, twist: -52, r: [-0.4, 2.05, -0.4], l: [0.2, 1.3, 0.7] },
    hit: { pitch: 22, twist: 26, r: [-0.05, 1.4, 0.85], l: [0.5, 0.9, 0] },
    end: { pitch: 34, twist: 40, r: [0.2, 0.8, 0.7], l: [0.5, 0.8, -0.1] },
  },
  barrido: {
    wind: { pitch: -4, twist: -62, r: [-0.8, 1.35, -0.4], l: [-0.3, 1.2, 0.5] },
    coil: { pitch: -10, twist: -92, sink: 0.05, r: [-0.7, 1.45, -0.6], l: [-0.4, 1.2, 0.4] },
    hit: { pitch: 20, twist: -10, sink: 0.08, r: [-0.45, 0.95, 0.75], l: [0.2, 1, 0.5] },
    end: { pitch: 24, twist: 80, sink: 0.1, r: [0.6, 0.85, 0.6], l: [0.6, 0.9, 0.1] },
  },
  mazazo: {
    wind: { pitch: -16, r: [-0.24, 1.85, 0.1], l: [0.2, 1.75, 0.1] },
    coil: { pitch: -30, sink: -0.12, r: [-0.16, 2, -0.15], l: [0.14, 1.9, -0.1] },
    hit: { pitch: 48, sink: 0.24, r: [-0.1, 0.5, 0.9], l: [0.1, 0.55, 0.8] },
    end: { pitch: 52, sink: 0.28, r: [-0.1, 0.42, 0.85], l: [0.1, 0.5, 0.75] },
  },
  carga: {
    wind: { pitch: 26, twist: -30, sink: 0.12, r: [-0.7, 1, -0.6], l: [0.4, 0.9, 0.5] },
    coil: { pitch: 40, twist: -44, sink: 0.26, r: [-0.7, 1.1, -0.75], l: [0.3, 0.8, 0.6] },
    hit: { pitch: 46, twist: -20, sink: 0.12, r: [-0.6, 0.9, -0.3], l: [0.2, 0.9, 0.8] },
    end: { pitch: 30, twist: 50, sink: 0.12, r: [0.2, 0.9, 0.9], l: [0.6, 0.9, 0.1] },
  },
};
/** Golpes de la pértiga. El de arriba siempre cierra la frase: es el que se hace esperar. */
const CROSS: Act = {
  wind: { pitch: -6, twist: -58, r: [-0.75, 1.2, -0.3], l: [0, 1, 0] },
  coil: { pitch: -14, twist: -86, sink: 0.06, r: [-0.65, 1.35, -0.55], l: [0, 1, 0] },
  hit: { pitch: 20, twist: -8, sink: 0.1, r: [-0.35, 0.95, 0.8], l: [0, 1, 0] },
  end: { pitch: 24, twist: 72, sink: 0.12, r: [0.55, 0.85, 0.6], l: [0, 1, 0] },
};
const BACK: Act = {
  wind: { pitch: -4, twist: 56, r: [0.5, 1.15, 0.1], l: [0, 1, 0] },
  coil: { pitch: -10, twist: 84, sink: 0.06, r: [0.55, 1.3, -0.2], l: [0, 1, 0] },
  hit: { pitch: 18, twist: 8, sink: 0.1, r: [0.15, 1, 0.85], l: [0, 1, 0] },
  end: { pitch: 20, twist: -66, sink: 0.12, r: [-0.7, 0.95, 0.5], l: [0, 1, 0] },
};
const FALL: Act = ACTS['mazazo']!;
const THRUST: Act = {
  wind: { pitch: 12, twist: -66, sink: 0.2, r: [-0.5, 1, -0.55], l: [0, 1, 0] },
  coil: { pitch: 20, twist: -86, sink: 0.34, r: [-0.45, 0.95, -0.75], l: [0, 1, 0] },
  hit: { pitch: 32, twist: 18, sink: 0.24, r: [-0.1, 1.05, 1.05], l: [0, 1, 0] },
  end: { pitch: 30, twist: 24, sink: 0.24, r: [-0.05, 1, 1.05], l: [0, 1, 0] },
};
const STOMP: Act = {
  wind: { pitch: -18, r: [-0.2, 1.9, 0.1], l: [0, 1, 0] },
  coil: { pitch: -30, sink: -0.16, r: [-0.12, 2.1, 0], l: [0, 1, 0] },
  hit: { pitch: 38, sink: 0.34, r: [-0.1, 0.55, 0.55], l: [0, 1, 0] },
  end: { pitch: 42, sink: 0.4, r: [-0.1, 0.45, 0.55], l: [0, 1, 0] },
};
const DUEL: Record<string, readonly Act[]> = {
  maitines: [FALL], vaiven: [CROSS, BACK, FALL], cuerda: [THRUST], rebato: [STOMP], ras: [STOMP],
  quebrado: [CROSS, BACK, FALL], arrebato: [CROSS, BACK, CROSS, BACK, FALL], doble_ras: [STOMP, STOMP],
};
const SCRAP: Record<DebrisKind, PartKey> = { bronce: 'scrapPlate', mascara: 'scrapMask', garra: 'scrapClaw', cera: 'scrapWax', tela: 'scrapCloth' };

/** Estado visual suavizado de un enemigo. */
interface Look {
  flash: number;
  cold: number;
  /** El destello es coral: no se puede parar. */
  warn: boolean;
  flame: number;
  pitch: number;
  twist: number;
  roll: number;
  sink: number;
  tumble: number;
  hand: [Vector3, Vector3];
  wobble: number;
  wobbleV: number;
  wobbleYaw: number;
  /** El último golpe fue de cuerda: el cuerpo gira hacia donde barría. */
  lashed: boolean;
  /** Escudo o alas: 0..1. */
  open: number;
}

export class EnemyRigs {
  private readonly parts: Batches<PartKey>;
  private readonly looks = new Map<number, Look>();
  private readonly root = new Matrix4();
  private readonly m = new Matrix4();
  private readonly m2 = new Matrix4();
  private readonly torso = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly v = Array.from({ length: 8 }, () => new Vector3());
  private readonly one = new Vector3(1, 1, 1);
  private readonly flash: Flash = { r: 0, g: 0, b: 0, boost: 0 };
  /** Rumbo del latigazo respecto al frente, o `null` con el Badajo. */
  lash: number | null = null;
  /** 0..1, de las opciones de accesibilidad. */
  flashScale = 1;
  /** Posición dibujada (interpolada) de cada enemigo, para interfaz y cámara. */
  readonly drawn = new Map<number, Vector3>();

  constructor(scene: Object3D) {
    this.parts = new Batches(scene, buildParts(), stylized({ instanced: true, rim: 0.8, veil: true }), 72);
  }

  private look(e: Enemy): Look {
    let l = this.looks.get(e.id);
    if (!l) {
      l = {
        flash: 0, cold: 0, warn: false, flame: 1, pitch: 0, twist: 0, roll: 0, sink: 1.6, tumble: 0,
        hand: [new Vector3(-0.4, 0.8, 0.3), new Vector3(0.4, 0.8, 0.3)],
        wobble: 0, wobbleV: 0, wobbleYaw: 0, lashed: false, open: 0,
      };
      this.looks.set(e.id, l);
    }
    return l;
  }

  onEvent(e: SimEvent): void {
    if (e.type === 'hit') {
      const l = this.looks.get(e.targetId);
      if (!l) return;
      // El destello de la víctima no debe comerse la cuerda que la golpea.
      l.flash = e.reaction === 'guardia' ? 0.45 : this.lash !== null ? 0.32 : 1;
      l.wobbleV += e.power === 'ligero' ? 6 : 11;
      l.wobbleYaw = e.yaw + (this.lash ?? 0);
      l.lashed = this.lash !== null;
    } else if (e.type === 'glint') {
      const l = this.looks.get(e.enemyId);
      if (l) {
        l.cold = 1;
        l.warn = !e.parryable;
      }
    } else if (e.type === 'death') {
      this.looks.delete(e.enemyId);
      this.drawn.delete(e.enemyId);
    }
  }

  reset(): void {
    this.looks.clear();
    this.drawn.clear();
  }

  private rot(x: number, y: number, z: number): Quaternion {
    return this.q.setFromEuler(this.e.set(x * RAD, y * RAD, z * RAD, 'YXZ'));
  }

  update(enemies: readonly Enemy[], debris: DebrisField, shots: readonly Projectile[], alpha: number, dt: number, slowed: boolean, now: number): void {
    for (const e of enemies) {
      const l = this.look(e);
      const p = this.v[0]!.set(lerp(e.prevPos.x, e.pos.x, alpha), lerp(e.prevPos.y, e.pos.y, alpha), lerp(e.prevPos.z, e.pos.z, alpha));
      let d = this.drawn.get(e.id);
      if (!d) this.drawn.set(e.id, (d = new Vector3()));
      d.copy(p);
      // Vibración de hitstop: la víctima tiembla, el golpe se siente sólido.
      if (e.freeze > 0 && e.sinceHit < 3) {
        const k = 0.05;
        p.x += Math.sin(now * 190 + e.seed * 9) * k;
        p.z += Math.cos(now * 170 + e.seed * 5) * k;
      }
      const yaw = e.prevYaw + wrapAngle(e.yaw - e.prevYaw) * alpha;
      const ldt = e.freeze > 0 ? 0 : slowed ? dt * 0.18 : dt;
      l.flash = damp(l.flash, 0, e.freeze > 0 ? 9 : 18, dt);
      l.cold = damp(l.cold, 0, 7, ldt);
      l.wobbleV += (-l.wobble * 260 - l.wobbleV * 11) * Math.min(ldt, 0.02);
      l.wobble += l.wobbleV * Math.min(ldt, 0.02);
      const fl = this.flash;
      const w = l.flash * this.flashScale;
      const c = l.cold * (0.35 + 0.65 * this.flashScale);
      fl.r = w * 0.6 + c * (l.warn ? 0.8 : 0.36) + (slowed ? 0.02 : 0);
      fl.g = w * 0.3 + c * (l.warn ? 0.14 : 0.42) + (slowed ? 0.07 : 0);
      fl.b = w * 0.22 + c * (l.warn ? 0.1 : 0.48) + (slowed ? 0.16 : 0);
      fl.boost = l.cold * 1.2;

      if (e.def.id === 'polilla') this.moth(e, l, p, yaw, ldt, now);
      else if (e.def.brain === 'acoso' || e.def.brain === 'duelo') this.humanoid(e, l, p, yaw, ldt, now);
      else if (e.def.brain === 'metronomo') this.metronome(e, l, p, yaw, alpha);
      else if (e.def.brain === 'campana') this.bell(e, l, p, yaw, now);
      else this.dummy(e, l, p, yaw, ldt);
    }

    const fl = this.flash;
    fl.r = fl.g = fl.b = fl.boost = 0;
    for (const d of debris.items) {
      const t = d.body.translation();
      const r = d.body.rotation();
      const s = clamp(d.life / 30, 0, 1) * (d.life > DEBRIS_LIFE - 2 ? 0.8 : 1);
      this.v[0]!.set(lerp(d.prev.p.x, t.x, alpha), lerp(d.prev.p.y, t.y, alpha), lerp(d.prev.p.z, t.z, alpha));
      this.q.set(d.prev.q.x, d.prev.q.y, d.prev.q.z, d.prev.q.w).slerp(new Quaternion(r.x, r.y, r.z, r.w), alpha);
      this.parts.push(SCRAP[d.kind], this.m.compose(this.v[0]!, this.q, this.v[1]!.setScalar(s)));
    }
    this.drops(shots, alpha, now);
    this.parts.flush();
  }

  private humanoid(e: Enemy, l: Look, p: Vector3, yaw: number, dt: number, now: number): void {
    const body = BODIES[e.def.id]!;
    const t = e.fsm.t;
    const [hR, hL] = l.hand;
    const goR = this.v[1]!;
    const goL = this.v[2]!;
    const idle = Math.sin(now * 2.4 + e.seed * 20);
    let pitch = 10 + idle * 2;
    let twist = 0;
    let roll = idle * 2;
    let sink = 0;
    let flame = 1;
    let tumble = 0;
    let rate = 12;
    goR.set(-0.36, 0.72 + idle * 0.03, 0.34);
    goL.set(0.36, 0.72 - idle * 0.03, 0.34);

    switch (e.state) {
      case 'aparecer':
        sink = 1.7 * (1 - clamp(t / 36, 0, 1)) ** 2;
        goR.set(-0.5, 1.7, 0.1);
        goL.set(0.5, 1.7, 0.1);
        break;
      case 'ataque': {
        const a = e.attack!;
        const set = DUEL[a.id];
        let n = 0;
        if (set) while (n < a.strikes.length - 1 && t > ticks(a.strikes[n]!.to) + 4) n++;
        const act = set?.[n] ?? ACTS[a.id];
        if (act) {
          const s = a.strikes[n]!;
          const from = ticks(s.from);
          const tense = clamp((t - ticks(a.shot ? s.from - 360 : glintAt(a, n))) / 8, 0, 1);
          const k = clamp((t - from) / Math.max(1, ticks(s.to) - from), 0, 1);
          const [x, y, m] = t <= from ? [act.wind, act.coil, tense] : [act.hit, act.end, k];
          pitch = lerp(x.pitch, y.pitch, m);
          twist = lerp(x.twist ?? 0, y.twist ?? 0, m);
          sink = lerp(x.sink ?? 0, y.sink ?? 0, m);
          goR.set(lerp(x.r[0], y.r[0], m), lerp(x.r[1], y.r[1], m), lerp(x.r[2], y.r[2], m));
          goL.set(lerp(x.l[0], y.l[0], m), lerp(x.l[1], y.l[1], m), lerp(x.l[2], y.l[2], m));
          flame = t <= from ? 2.4 + clamp(t / from, 0, 1) * 2.4 + tense * 1.4 : 1.3;
          rate = t <= from ? (n > 0 ? 17 : 11) : t > ticks(s.to) ? 7 : 34;
          break;
        }
        const strikes = a.strikes;
        let i = 0;
        while (i < strikes.length - 1 && t > ticks(strikes[i]!.to) + 4) i++;
        const s = strikes[i]!;
        const k = clamp((t - ticks(s.from)) / Math.max(1, ticks(s.to) - ticks(s.from)), 0, 1);
        const side = i % 2 === 0 ? 1 : -1;
        if (t <= ticks(s.from)) {
          // Anuncio: la mecha crece, el brazo se arma y se queda ahí. Silueta inconfundible.
          const w = clamp(t / ticks(s.from), 0, 1);
          // Tras el destello se tensa un punto más: el golpe se ve venir también en la silueta.
          const coil = clamp((t - ticks(glintAt(a, i))) / 8, 0, 1);
          flame = 2.4 + w * 2.6 + coil * 1.4;
          rate = 13;
          if (a.id === 'abalanzo') {
            pitch = 34 + coil * 8;
            sink = 0.34 + coil * 0.16;
            goR.set(-0.75, 1.25, -0.5);
            goL.set(0.75, 1.25, -0.5);
          } else {
            pitch = -12 - coil * 10;
            twist = (-48 - coil * 22) * side;
            goR.set(side > 0 ? -0.72 : -0.3, side > 0 ? 1.75 : 0.8, side > 0 ? -0.25 : 0.4);
            goL.set(side > 0 ? 0.3 : 0.72, side > 0 ? 0.8 : 1.75, side > 0 ? 0.4 : -0.25);
          }
        } else {
          rate = 34;
          flame = 1.3;
          const over = t > ticks(s.to);
          if (a.id === 'abalanzo') {
            pitch = 48;
            sink = 0.1;
            goR.set(-0.22 + k * 0.1, 0.95 - k * 0.3, 1);
            goL.set(0.22 - k * 0.1, 0.95 - k * 0.3, 1);
          } else {
            pitch = 30;
            twist = lerp(-20, 58, k) * side;
            const reach = goR;
            const other = goL;
            const target = side > 0 ? reach : other;
            target.set(lerp(-0.7, 0.55, k) * side, lerp(1.4, 0.6, k), lerp(0.7, 0.75, k));
          }
          if (over && i === strikes.length - 1) {
            rate = 7;
            pitch = 32;
            sink = 0.1;
          }
        }
        break;
      }
      case 'retroceso': {
        const k = 1 - clamp(t / 24, 0, 1);
        pitch = -34 * k;
        roll = Math.sin(e.seed * 40) * 18 * k;
        if (l.lashed) {
          const aside = Math.sin(l.wobbleYaw - yaw);
          twist = aside * 52 * k;
          roll = -aside * 24 * k;
        }
        const reel = e.reeling;
        if (reel !== null) {
          // Un golpe de mucho peso: no sale despedido, pero da tumbos de un lado a otro buscando el suelo.
          const left = 1 - reel;
          pitch = -30 * left * Math.cos(reel * 5);
          roll = Math.sin(reel * 11 + e.seed * 6) * 26 * left;
          twist = Math.sin(reel * 8) * 30 * left;
          sink = 0.12 * left;
        }
        goR.set(-0.6, 1.1, 0.4);
        goL.set(0.6, 1.1, 0.4);
        rate = 30;
        flame = 0.4;
        break;
      }
      case 'arrastrado':
        pitch = -30;
        goR.set(-0.35, 1.3, 0.8);
        goL.set(0.35, 1.3, 0.8);
        rate = 26;
        flame = 0.5;
        break;
      case 'aire':
        tumble = -70 - (1 - clamp(e.vel.y / 14, -1, 1)) * 40;
        goR.set(-0.75, 1.5, 0.2);
        goL.set(0.75, 1.5, 0.2);
        rate = 14;
        flame = 0.5;
        break;
      case 'caido':
        tumble = -88;
        goR.set(-0.8, 1.2, -0.1);
        goL.set(0.8, 1.2, -0.1);
        rate = 22;
        flame = 0.35;
        break;
      case 'levanta':
        tumble = -88 * (1 - clamp(t / 20, 0, 1));
        pitch = 30;
        break;
      case 'aturdido':
        pitch = 34 + Math.sin(now * 5) * 4;
        roll = Math.sin(now * 3.4) * 12;
        sink = 0.16;
        goR.set(-0.3, 0.42, 0.3);
        goL.set(0.3, 0.42, 0.3);
        flame = 0.25;
        break;
      case 'zafarse':
        pitch = -26;
        sink = 0.1;
        goR.set(-0.45, 1.1, 0.35);
        rate = 20;
        break;
      case 'rito': {
        // Cae del cielo, o alza la pértiga hacia la última campana y la dobla de un golpe.
        const entering = e.sim.region?.boss.stage === 'entrada';
        const struck = entering ? e.grounded : t > ticks(1300);
        const wait = entering && t > ticks(900);
        flame = 5;
        if (wait) {
          pitch = 6 + idle * 2;
          goR.set(-0.42, 1.05, 0.3);
          rate = 5;
        } else if (struck) {
          pitch = 42;
          sink = 0.34;
          goR.set(-0.1, 0.5, 0.6);
          rate = 30;
        } else {
          pitch = -24 + Math.sin(now * 30) * 1.5;
          sink = -0.14;
          goR.set(-0.1, 2.1, 0.05);
          rate = 7;
        }
        break;
      }
      case 'rendido':
        // De rodillas, apoyado en la pértiga: espera el último golpe.
        pitch = 30 + Math.sin(now * 2) * 5;
        roll = Math.sin(now * 1.4) * 5;
        sink = 0.52;
        goR.set(-0.3, 1.25, 0.5);
        goL.set(0.35, 0.6, 0.4);
        flame = 0.6 + Math.sin(now * 9) * 0.35;
        rate = 6;
        break;
      default: {
        const sp = Math.hypot(e.vel.x, e.vel.z);
        pitch += sp * 3.4;
        if (sp > 4) {
          goR.set(-0.5, 0.95, -0.1);
          goL.set(0.5, 0.95, -0.1);
        }
        // En guardia: la pértiga por delante, con la campana hacia ti.
        if (body.both) {
          pitch -= 4;
          twist = -22;
          goR.set(-0.38, 0.98 + idle * 0.03, 0.34);
        }
      }
    }

    l.pitch = damp(l.pitch, pitch, rate, dt);
    l.twist = damp(l.twist, twist, rate, dt);
    l.roll = damp(l.roll, roll, rate, dt);
    l.sink = damp(l.sink, sink, rate, dt);
    l.tumble = damp(l.tumble, tumble, 13, dt);
    l.flame = damp(l.flame, flame, 10, dt);
    const f = 1 - Math.exp(-rate * dt);
    hR.lerp(goR, f);
    hL.lerp(goL, f);

    const big = e.def.rooted || e.def.id === 'sacristan' || e.def.id === 'celador';
    if (big && e.guard > 0 && e.state === 'acoso') l.tumble = 0;
    this.root.compose(p, this.rot(0, yaw / RAD, 0), this.v[3]!.setScalar(body.size));
    this.root.multiply(this.m.makeTranslation(0, -l.sink, 0));
    if (Math.abs(l.tumble) > 0.5) {
      const h = 0.75;
      this.root.multiply(this.m.makeTranslation(0, h * (1 - Math.abs(l.tumble) / 200), 0)).multiply(this.m.makeRotationX(l.tumble * RAD)).multiply(this.m.makeTranslation(0, -h, 0));
    }
    this.shake(l, yaw);

    this.m2.compose(this.v[3]!.set(0, 0, 0), this.rot(l.pitch * 0.25, l.twist * 0.2, l.roll * 0.4), this.one);
    this.push(body.robe, this.m2);
    this.torso.compose(this.v[3]!.set(0, body.waist, Math.sin(l.pitch * RAD) * 0.22), this.rot(l.pitch, l.twist, l.roll), this.one);
    this.push(body.torso, this.torso);
    this.m2.compose(this.v[3]!.set(0, body.neck, 0.05), this.rot(-l.pitch * 0.7, -l.twist * 0.6, l.roll * 0.5), this.one).premultiply(this.torso);
    this.push(body.mask, this.m2);
    const flick = 1 + Math.sin(now * 23 + e.seed * 50) * 0.12;
    this.m.compose(this.v[3]!.set(0, body.light ?? 0.4, -0.02), this.rot(-l.pitch * 0.2, 0, 0), this.v[4]!.set(0.7 + l.flame * 0.3, body.light === undefined ? l.flame * flick : (0.5 + l.flame * 0.22) * flick, 0.7 + l.flame * 0.3)).premultiply(this.m2);
    this.push('flame', this.m);

    const grip = this.arm(-1, hR, body.tool);
    // La izquierda agarra la pértiga más adelante, salvo cuando ya no puede.
    if (body.both && e.state !== 'aturdido' && e.state !== 'rendido') hL.lerp(grip.multiplyScalar(0.42 / ARM).add(hR), 0.7);
    this.arm(1, hL);
    if (e.def.frontal && e.guard > 0) {
      // El escudo va con la mano izquierda, siempre de cara.
      const reach = e.state === 'ataque' ? hL.z : 0.5;
      this.m2.compose(this.v[3]!.set(hL.x * 0.3, 0.92 + (hL.y - 0.8) * 0.4, 0.2 + reach * 0.62), this.rot(l.pitch * 0.35, l.twist * 0.25, l.roll * 0.5), this.one);
      this.push('shield', this.m2);
    }
    // La gota crece en la mano hasta que sale: el anuncio dice qué viene.
    const shot = e.state === 'ataque' && e.attack?.shot ? ticks(e.attack.strikes[0]!.from) : 0;
    if (shot && t <= shot) {
      const k = clamp(t / shot, 0, 1);
      this.m.compose(this.v[3]!.copy(hR).setY(hR.y + 0.24), this.q.identity(), this.v[4]!.setScalar(0.3 + k * 0.95));
      this.push('drop', this.m);
    }
  }

  private moth(e: Enemy, l: Look, p: Vector3, yaw: number, dt: number, now: number): void {
    const t = e.fsm.t;
    let pitch = 14 + Math.hypot(e.vel.x, e.vel.z) * 3;
    let flap = Math.sin(now * 15 + e.seed * 30) * 34 + 8;
    let sweep = 0;
    let tumble = 0;
    let flame = 1;
    let rate = 10;
    switch (e.state) {
      case 'ataque': {
        const a = e.attack!;
        const from = ticks(a.lunge!.from);
        const to = ticks(a.lunge!.to);
        const coil = clamp((t - ticks(glintAt(a, 0))) / 8, 0, 1);
        if (t <= from) {
          // Se encabrita con las alas arriba y se queda clavada en el aire.
          pitch = -34 - coil * 14;
          flap = 58 + coil * 18 + Math.sin(now * 40) * 3;
          flame = 2.6 + coil * 2;
        } else if (t <= to) {
          pitch = 72;
          flap = 26;
          sweep = 58;
          rate = 30;
          flame = 1.6;
        } else {
          // Agotada en el suelo: el hueco para castigar.
          pitch = 30;
          flap = -14 + Math.sin(now * 9) * 12;
          flame = 0.4;
        }
        break;
      }
      case 'retroceso':
        pitch = -40;
        flap = 40;
        rate = 26;
        break;
      case 'aire':
      case 'arrastrado':
        tumble = t * 13;
        flap = 50;
        flame = 0.5;
        break;
      case 'caido':
      case 'aturdido':
        pitch = 66;
        flap = -22 + Math.sin(now * 7 + e.seed) * 8;
        flame = 0.3;
        break;
    }
    l.pitch = damp(l.pitch, pitch, rate, dt);
    l.flame = damp(l.flame, flame, 10, dt);
    l.open = damp(l.open, flap, 24, dt);
    l.twist = damp(l.twist, sweep, 20, dt);
    l.sink = damp(l.sink, 0, 6, dt);
    l.tumble = tumble > 0 ? tumble : damp(l.tumble % 360, 0, 12, dt);
    this.root.compose(p, this.rot(0, yaw / RAD, 0), this.v[3]!.setScalar(1.15));
    this.root.multiply(this.m.makeTranslation(0, 0.7 - l.sink, 0)).multiply(this.m.makeRotationX((l.pitch + l.tumble) * RAD)).multiply(this.m.makeTranslation(0, -0.7, 0));
    this.shake(l, yaw);
    this.push('moth', this.m2.identity());
    for (const s of [0, 1] as const) {
      // La derecha es la izquierda girada media vuelta sobre su eje largo.
      this.m2.compose(this.v[3]!.set(s ? -0.12 : 0.12, 0.8, 0), this.rot(0, s ? -l.twist : l.twist, s ? -l.open : l.open), this.v[4]!.set(s ? -1 : 1, 1, 1));
      this.push('wing', this.m2);
    }
    this.m2.compose(this.v[3]!.set(0, 1.02, 0.08), this.rot(-l.pitch * 0.5, 0, 0), this.v[4]!.set(0.8, l.flame, 0.8));
    this.push('flame', this.m2);
  }

  /** Gotas en vuelo: coral si vienen, frías si vuelven. */
  private drops(items: readonly Projectile[], alpha: number, now: number): void {
    for (const d of items) {
      const f = this.flash;
      f.r = d.friendly ? 0.1 : 0.25;
      f.g = d.friendly ? 0.7 : 0.05;
      f.b = d.friendly ? 1.1 : 0.02;
      f.boost = 1.4;
      this.v[0]!.set(lerp(d.prev.x, d.pos.x, alpha), lerp(d.prev.y, d.pos.y, alpha), lerp(d.prev.z, d.pos.z, alpha));
      const k = 1.1 + Math.sin(now * 30 + d.id) * 0.1;
      this.parts.push('drop', this.m.compose(this.v[0]!, this.rot(now * 500, now * 300, 0), this.v[1]!.set(k, k, k)), f);
    }
  }

  /** Devuelve hacia dónde apunta el antebrazo. */
  private arm(side: 1 | -1, hand: Vector3, tool?: PartKey): Vector3 {
    const sh = this.v[3]!.set(side * 0.26, 0.3, 0).applyMatrix4(this.torso);
    const end = this.v[4]!.copy(hand);
    const mid = this.v[5]!;
    const pole = this.v[6]!.set(side * 0.9, -0.3, -0.6);
    solveTwoBone(sh, end, ARM, ARM, pole, mid);
    this.push('limb', boneMatrix(sh, mid, pole, this.m2));
    if (!tool) {
      this.push('claw', boneMatrix(mid, end, pole.set(0, 0.2, 1), this.m2));
      return pole;
    }
    this.push('limb', boneMatrix(mid, end, pole.set(0, 0.2, 1), this.m2));
    // El arma prolonga el antebrazo, abierta hacia fuera.
    const tip = this.v[7]!.copy(end).multiplyScalar(2).sub(mid);
    this.push(tool, boneMatrix(end, tip, pole, this.m2));
    return tip.sub(end);
  }

  /** Bamboleo elástico en la dirección del golpe, sobre el espacio raíz. */
  private shake(l: Look, yaw: number): void {
    if (Math.abs(l.wobble) < 0.002) return;
    const a = l.wobbleYaw - yaw;
    this.root.multiply(this.m.makeRotationAxis(this.v[3]!.set(Math.cos(a), 0, -Math.sin(a)), clamp(l.wobble, -0.7, 0.7)));
  }

  private dummy(e: Enemy, l: Look, p: Vector3, yaw: number, dt: number): void {
    const air = e.state === 'aire' ? -60 : e.state === 'caido' ? -86 : 0;
    l.tumble = damp(l.tumble, air, 14, dt);
    const stun = e.state === 'aturdido' ? Math.sin(e.fsm.t * 0.12) * 9 : 0;
    this.root.compose(p, this.rot(0, yaw / RAD, stun), this.one);
    if (Math.abs(l.tumble) > 0.5) {
      this.root.multiply(this.m.makeTranslation(0, 0.7 * (1 - Math.abs(l.tumble) / 180), 0)).multiply(this.m.makeRotationX(l.tumble * RAD)).multiply(this.m.makeTranslation(0, -0.7, 0));
    }
    this.shake(l, yaw);
    this.push('dummy', this.m2.identity());
    if (e.def.guard > 0 && e.guard > 0) this.push('plates', this.m2.identity());
  }

  private metronome(e: Enemy, l: Look, p: Vector3, yaw: number, alpha: number): void {
    this.root.compose(p, this.rot(0, yaw / RAD, 0), this.one);
    this.shake(l, yaw);
    this.push('metroBase', this.m2.identity());
    // Brazo pendular: se arma a la derecha y barre hacia la izquierda.
    const a = e.attack;
    let sweep = Math.sin(performance.now() * 0.002) * 8 - 90;
    let lift = 0;
    if (a && e.state === 'ataque') {
      const t = (e.freeze > 0 ? e.fsm.t : e.fsm.t - 1 + alpha);
      const s = a.strikes[0]!;
      const w = ticks(s.from);
      const k = clamp((t - w) / (ticks(s.to) - w), 0, 1);
      const back = clamp((t - ticks(s.to)) / ticks(a.recovery), 0, 1);
      const arm = clamp(t / (w * 0.5), 0, 1);
      sweep = t < w ? lerp(-90, -128, arm * (2 - arm)) : lerp(lerp(-128, 80, k), -90, back * back * (3 - 2 * back));
      lift = t < w ? arm * 14 : 14 * (1 - k);
    } else if (e.state === 'aturdido') {
      sweep = -100 + Math.sin(e.fsm.t * 0.3) * 30 * Math.exp(-e.fsm.t * 0.03);
      lift = -24;
    }
    this.m2.compose(this.v[3]!.set(0, 1.15, 0), this.rot(-lift, sweep, 0), this.one);
    this.push('metroArm', this.m2);
  }

  private bell(e: Enemy, l: Look, p: Vector3, yaw: number, now: number): void {
    const s = e.waves ? 1.6 : e.calls >= 10 ? 1.35 : e.calls > 1 ? 1.12 : 0.95;
    this.root.compose(p, this.rot(0, yaw / RAD, 0), this.v[3]!.setScalar(s));
    const swing = l.wobble * 1.6;
    this.push('bellFrame', this.m2.identity());
    const a = l.wobbleYaw - yaw;
    this.m2.compose(this.v[3]!.set(0, 2.42, 0), this.q.setFromAxisAngle(this.v[4]!.set(Math.cos(a), 0, -Math.sin(a)), -swing), this.one);
    this.push('bell', this.m2);
    // Tantas brasas como Mudos llama, o como oleadas.
    const n = e.waves ? WAVES.length : e.calls;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * (e.waves ? 0.26 : 0.17);
      this.m2.makeTranslation(x, 2.72 + Math.sin(now * 2 + i) * 0.03, 0);
      this.push('ember', this.m2);
    }
  }

  private readonly out = new Matrix4();
  private push(k: PartKey, local: Matrix4): void {
    this.parts.push(k, this.out.multiplyMatrices(this.root, local), this.flash);
  }
}
