import { Euler, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import { ticks } from '../core/time';
import type { SimEvent } from '../sim/events';
import { DEBRIS_LIFE, type DebrisField, type DebrisKind } from '../sim/debris';
import { glintAt, type EnemyId } from '../sim/enemies/defs';
import type { Projectile } from '../sim/projectiles';
import { WAVES } from '../sim/waves';
import { SKIN } from '../sim/physics';
import type { Enemy } from '../sim/enemies/enemy';
import { boneMatrix, solveTwoBone } from './anim/ik';
import { Batches, type Flash } from './batch';
import { dissolveShadow } from './materials';
import { Spring } from './anim/life';
import { Ragdoll, zoneOf } from './anim/ragdoll';
import { Recoil } from './anim/recoil';
import { ContactShadows } from './fx/contact';
import { cached } from './geo';
import { ARM, VARIANTS, VARIED, buildParts, type PartKey } from './enemyParts';
import type { MineRun } from '../sim/chapters/mina';
import { DirectorRig } from './chapters/director';
import { OniRig } from './chapters/oni';
import { DerrumbeRig } from './chapters/derrumbe';
import { ManoRig } from './chapters/mano';
import { MarquesaRig } from './chapters/marquesa';
import { wornMaterial } from './world/material';

const RAD = Math.PI / 180;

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
  /** Mano libre, si no es la garra de todos. */
  hand?: PartKey;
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
  tiznado: { robe: 'tizRobe', torso: 'tizTorso', mask: 'tizMask', waist: 0.9, neck: 0.36, size: 1, tool: 'pick', light: 0.36 },
  cascajo: { robe: 'casRobe', torso: 'casTorso', mask: 'casMask', waist: 0.86, neck: 0.42, size: 1.5, tool: 'casFist', hand: 'casFist', light: 0.3 },
  acomodador: { robe: 'acoRobe', torso: 'acoTorso', mask: 'acoMask', waist: 0.94, neck: 0.44, size: 1.08, tool: 'linterna', light: 0.32 },
  figurin: { robe: 'figRobe', torso: 'figTorso', mask: 'figMask', waist: 0.98, neck: 0.4, size: 1.05, tool: 'estoque', light: 0.5 },
  tramoyista: { robe: 'traRobe', torso: 'traTorso', mask: 'traMask', waist: 0.9, neck: 0.46, size: 1.48, tool: 'traFist', hand: 'traFist', light: 0.32 },
  sereno: { robe: 'serRobe', torso: 'serTorso', mask: 'serMask', waist: 0.94, neck: 0.44, size: 1.3, tool: 'chuzo', both: true, light: 0.34 },
  esgrimista: { robe: 'esgRobe', torso: 'esgTorso', mask: 'esgMask', waist: 0.98, neck: 0.42, size: 1.1, tool: 'florete', hand: 'guante', light: 0.24 },
  crupier: { robe: 'cruRobe', torso: 'cruTorso', mask: 'cruMask', waist: 0.96, neck: 0.44, size: 1.16, tool: 'mazo', hand: 'guante', light: 0.26 },
  portero: { robe: 'porRobe', torso: 'porTorso', mask: 'porMask', waist: 0.94, neck: 0.48, size: 1.42, tool: 'guanton', hand: 'guanton', light: 0.5 },
  sombra: { robe: 'somRobe', torso: 'somTorso', mask: 'somMask', waist: 0.94, neck: 0.4, size: 1.04, tool: 'daga', hand: 'daga', light: 0.26 },
  esquirla: { robe: 'esqRobe', torso: 'esqTorso', mask: 'esqMask', waist: 0.94, neck: 0.4, size: 1.02, tool: 'esqFilo', hand: 'esqFilo', light: 0.22 },
  fuelle: { robe: 'fueRobe', torso: 'fueTorso', mask: 'fueMask', waist: 0.74, neck: 0.56, size: 1.34, light: 0.06 },
  yunque: { robe: 'yunRobe', torso: 'yunTorso', mask: 'yunMask', waist: 0.86, neck: 0.5, size: 1.56, tool: 'yunMaza', hand: 'casFist', light: 0.3 },
  madre: { robe: 'madRobe', torso: 'madTorso', mask: 'madMask', waist: 1.12, neck: 0.5, size: 1.5, tool: 'ladle', hand: 'madHand', both: true, light: 0.5 },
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
  farolazo: {
    wind: { pitch: -10, twist: -34, r: [-0.6, 1.5, -0.1], l: [0.4, 0.9, 0.3] },
    coil: { pitch: -18, twist: -54, sink: 0.05, r: [-0.6, 1.75, -0.35], l: [0.4, 0.9, 0.3] },
    hit: { pitch: 24, twist: 18, sink: 0.1, r: [-0.05, 1, 0.95], l: [0.5, 0.8, 0] },
    end: { pitch: 28, twist: 40, sink: 0.12, r: [0.35, 0.7, 0.8], l: [0.5, 0.8, 0] },
  },
  chiton: {
    // Un dedo a los labios que no tiene; luego, el farol.
    wind: { pitch: -4, r: [-0.5, 1.1, 0.2], l: [0.02, 1.36, 0.3] },
    coil: { pitch: -14, twist: -20, r: [-0.6, 1.7, -0.2], l: [0.02, 1.36, 0.3] },
    hit: { pitch: 20, twist: 14, r: [-0.05, 1.3, 1], l: [0.3, 1, 0.2] },
    end: { pitch: 24, twist: 24, r: [0.15, 1, 0.9], l: [0.4, 0.8, 0.1] },
  },
  salto: {
    wind: { pitch: 12, sink: 0.24, r: [-0.7, 1.2, -0.5], l: [0.7, 1.2, -0.5] },
    coil: { pitch: 18, sink: 0.38, r: [-0.5, 1.9, -0.2], l: [0.5, 1.9, -0.2] },
    hit: { pitch: 34, sink: -0.5, r: [-0.08, 1.2, 1.1], l: [0.7, 1.4, -0.6] },
    end: { pitch: 26, sink: 0.05, r: [0, 0.9, 1.05], l: [0.7, 1.1, -0.5] },
  },
  arañazo: {
    wind: { pitch: -8, twist: -40, sink: 0.1, r: [-0.6, 1.6, -0.2], l: [0.5, 0.9, 0.3] },
    coil: { pitch: -16, twist: -62, sink: 0.18, r: [-0.5, 1.75, -0.4], l: [0.5, 0.9, 0.3] },
    hit: { pitch: 30, twist: 20, sink: 0.16, r: [-0.05, 0.8, 0.85], l: [0.6, 0.8, -0.1] },
    end: { pitch: 34, twist: 46, sink: 0.2, r: [0.35, 0.5, 0.7], l: [0.6, 0.8, -0.2] },
  },
  asalto: {
    wind: { pitch: 26, sink: 0.3, r: [-0.6, 1.4, -0.4], l: [0.4, 0.4, 0.4] },
    coil: { pitch: 38, sink: 0.42, r: [-0.5, 1.6, -0.55], l: [0.4, 0.3, 0.4] },
    hit: { pitch: 46, sink: 0, r: [-0.15, 1.2, 1], l: [0.5, 1, -0.3] },
    end: { pitch: 40, sink: 0.1, r: [0, 0.6, 0.95], l: [0.6, 0.9, -0.3] },
  },
  mazo: {
    wind: { pitch: -12, twist: -44, r: [-0.75, 1.5, -0.3], l: [0.6, 0.7, 0.5] },
    coil: { pitch: -20, twist: -64, sink: 0.08, r: [-0.7, 1.7, -0.5], l: [0.6, 0.7, 0.5] },
    hit: { pitch: 30, twist: 14, sink: 0.12, r: [-0.05, 0.9, 1], l: [0.7, 0.7, 0] },
    end: { pitch: 34, twist: 42, sink: 0.14, r: [0.4, 0.7, 0.85], l: [0.7, 0.7, 0] },
  },
  piedra: {
    wind: { pitch: -14, twist: -30, r: [-0.4, 2, -0.1], l: [0.5, 1, 0.5] },
    coil: { pitch: -24, twist: -46, r: [-0.35, 2.1, -0.35], l: [0.4, 1.1, 0.6] },
    hit: { pitch: 26, twist: 22, r: [0, 1.3, 0.95], l: [0.6, 0.8, 0] },
    end: { pitch: 34, twist: 34, r: [0.2, 0.7, 0.8], l: [0.6, 0.8, 0] },
  },
  hundir: {
    wind: { pitch: -20, r: [-0.4, 1.9, 0], l: [0.4, 1.9, 0] },
    coil: { pitch: -32, sink: -0.16, r: [-0.36, 2.1, -0.15], l: [0.36, 2.1, -0.15] },
    hit: { pitch: 44, sink: 0.3, r: [-0.36, 0.3, 0.8], l: [0.36, 0.3, 0.8] },
    end: { pitch: 48, sink: 0.36, r: [-0.36, 0.22, 0.75], l: [0.36, 0.22, 0.75] },
  },
  carga: {
    wind: { pitch: 26, twist: -30, sink: 0.12, r: [-0.7, 1, -0.6], l: [0.4, 0.9, 0.5] },
    coil: { pitch: 40, twist: -44, sink: 0.26, r: [-0.7, 1.1, -0.75], l: [0.3, 0.8, 0.6] },
    hit: { pitch: 46, twist: -20, sink: 0.12, r: [-0.6, 0.9, -0.3], l: [0.2, 0.9, 0.8] },
    end: { pitch: 30, twist: 50, sink: 0.12, r: [0.2, 0.9, 0.9], l: [0.6, 0.9, 0.1] },
  },
};
/** Esgrima: el cuerpo de perfil, la izquierda atrás y todo en la punta. */
const LUNGE: Act = {
  wind: { pitch: -4, twist: -52, sink: 0.06, r: [-0.5, 1.25, -0.2], l: [0.4, 1.5, -0.5] },
  coil: { pitch: -8, twist: -72, sink: 0.16, r: [-0.46, 1.3, -0.45], l: [0.42, 1.65, -0.5] },
  hit: { pitch: 20, twist: -30, sink: 0.24, r: [-0.05, 1.2, 1.12], l: [0.5, 0.9, -0.7] },
  end: { pitch: 22, twist: -26, sink: 0.26, r: [0, 1.15, 1.14], l: [0.5, 0.85, -0.7] },
};
const FLICK: Act = {
  wind: { pitch: -2, twist: 26, sink: 0.08, r: [0.35, 1.5, 0.2], l: [0.45, 1.3, -0.5] },
  coil: { pitch: -6, twist: 44, sink: 0.12, r: [0.45, 1.65, 0], l: [0.45, 1.4, -0.5] },
  hit: { pitch: 14, twist: -10, sink: 0.16, r: [0, 1.2, 1.05], l: [0.5, 1, -0.6] },
  end: { pitch: 16, twist: -34, sink: 0.16, r: [-0.5, 1, 0.8], l: [0.5, 1, -0.6] },
};
/** Una carta sale de la muñeca, con el brazo estirado. */
const DEAL: Act = {
  wind: { pitch: -4, twist: 24, r: [0.25, 1.25, 0.25], l: [0.35, 0.95, 0.4] },
  coil: { pitch: -8, twist: 42, r: [0.38, 1.35, 0.05], l: [0.35, 0.95, 0.4] },
  hit: { pitch: 8, twist: -16, r: [-0.35, 1.25, 0.98], l: [0.35, 1, 0.3] },
  end: { pitch: 8, twist: -26, r: [-0.55, 1.2, 0.85], l: [0.35, 1, 0.3] },
};
const SPREAD: Act = {
  wind: { pitch: -8, r: [-0.2, 1.1, 0.35], l: [0.2, 1.1, 0.35] },
  coil: { pitch: -16, sink: -0.05, r: [-0.06, 1.35, 0.3], l: [0.06, 1.35, 0.3] },
  hit: { pitch: 12, r: [-0.75, 1.3, 0.65], l: [0.75, 1.3, 0.65] },
  end: { pitch: 14, r: [-0.95, 1.2, 0.35], l: [0.95, 1.2, 0.35] },
};
/** Dos hojas: una entra, la otra ya viene. */
const SLIT: Act = {
  wind: { pitch: 10, twist: -40, sink: 0.14, r: [-0.7, 1.3, -0.3], l: [0.3, 1, 0.45] },
  coil: { pitch: 16, twist: -64, sink: 0.24, r: [-0.62, 1.45, -0.5], l: [0.25, 1, 0.5] },
  hit: { pitch: 26, twist: 16, sink: 0.18, r: [-0.05, 1.05, 0.95], l: [0.6, 0.9, -0.2] },
  end: { pitch: 28, twist: 50, sink: 0.18, r: [0.5, 0.9, 0.7], l: [0.6, 0.9, -0.4] },
};
const SLIT2: Act = {
  wind: { pitch: 10, twist: 40, sink: 0.14, r: [-0.3, 1, 0.45], l: [0.7, 1.3, -0.3] },
  coil: { pitch: 16, twist: 66, sink: 0.24, r: [-0.25, 1, 0.5], l: [0.62, 1.45, -0.5] },
  hit: { pitch: 28, twist: -16, sink: 0.2, r: [-0.6, 0.9, -0.2], l: [0.05, 1.05, 0.95] },
  end: { pitch: 30, twist: -54, sink: 0.2, r: [-0.6, 0.9, -0.4], l: [-0.5, 0.9, 0.7] },
};
/** El amago lo enseña todo de golpe: demasiado. */
const LIE: Act = {
  wind: { pitch: -20, twist: -60, sink: -0.06, r: [-0.7, 2, -0.3], l: [0.7, 1.9, -0.2] },
  coil: { pitch: -24, twist: -70, sink: -0.06, r: [-0.7, 2.05, -0.4], l: [0.7, 1.95, -0.3] },
  hit: SLIT.hit, end: SLIT.end,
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
/** La cera sale del cazo de un latigazo, de abajo arriba. */
const FLING: Act = {
  wind: { pitch: -4, twist: -40, sink: 0.06, r: [-0.7, 0.85, -0.35], l: [0, 1, 0] },
  coil: { pitch: 6, twist: -66, sink: 0.16, r: [-0.62, 0.7, -0.6], l: [0, 1, 0] },
  hit: { pitch: -8, twist: 14, r: [-0.2, 1.35, 0.85], l: [0, 1, 0] },
  end: { pitch: -14, twist: 34, r: [0.12, 1.8, 0.6], l: [0, 1, 0] },
};
/** Abre los brazos y se echa encima. */
const EMBRACE: Act = {
  wind: { pitch: -10, sink: 0.06, r: [-0.95, 1.25, 0.1], l: [0.95, 1.25, 0.1] },
  coil: { pitch: -18, sink: 0.2, r: [-1, 1.35, -0.25], l: [1, 1.35, -0.25] },
  hit: { pitch: 34, sink: 0.14, r: [-0.4, 1.05, 0.95], l: [0.4, 1.05, 0.95] },
  end: { pitch: 40, sink: 0.2, r: [-0.05, 0.95, 0.75], l: [0.05, 0.95, 0.75] },
};
/** El cazo en alto: llama a lo que cuelga arriba. */
const CALL: Act = {
  wind: { pitch: -16, r: [-0.3, 1.9, 0.2], l: [0, 1, 0] },
  coil: { pitch: -26, sink: -0.14, r: [-0.2, 2.15, 0.05], l: [0, 1, 0] },
  hit: { pitch: -20, sink: -0.1, r: [-0.2, 2.1, 0.1], l: [0, 1, 0] },
  end: { pitch: -10, r: [-0.4, 1.8, 0.3], l: [0, 1, 0] },
};
/** Coge aire hasta doblarse hacia atrás y lo suelta de golpe. */
const PUFF: Act = {
  wind: { pitch: -18, sink: -0.06, r: [-0.7, 0.9, -0.2], l: [0.7, 0.9, -0.2] },
  coil: { pitch: -34, sink: -0.14, r: [-0.8, 1.1, -0.3], l: [0.8, 1.1, -0.3] },
  hit: { pitch: 26, sink: 0.16, r: [-0.4, 0.7, 0.5], l: [0.4, 0.7, 0.5] },
  end: { pitch: 20, sink: 0.12, r: [-0.45, 0.7, 0.4], l: [0.45, 0.7, 0.4] },
};
const DUEL: Record<string, readonly Act[]> = {
  pertiga: [ACTS['mazazo']!], ronda: [CROSS, BACK], chuzo: [THRUST],
  estocada: [LUNGE], doblete: [FLICK, LUNGE], triplete: [FLICK, LUNGE, FLICK], fondo: [LUNGE],
  reparto: [DEAL, DEAL, DEAL], color: [SPREAD], corte: [SLIT], farol: [ACTS['hundir']!],
  portazo: [ACTS['hundir']!], placaje: [ACTS['carga']!], nombre: [ACTS['mazo']!, ACTS['empellon']!],
  amago: [LIE], tajo: [SLIT], verdades: [SLIT, SLIT2], espalda: [SLIT2],
  punzada: [LUNGE], gotas: [PUFF], soplo: [PUFF], martillo: [FALL], repicar: [CROSS, BACK, FALL], caer: [STOMP],
  pirueta: [CROSS, BACK], sacos: [CROSS, BACK], bajada: [STOMP],
  cucharon: [CROSS, BACK], hervor: [CROSS, BACK, CROSS, FALL], goteo: [FLING, FLING, FLING], abanico: [FLING, FLING], vertido: [FALL], derrame: [STOMP], abrazo: [EMBRACE], lluvia: [CALL],
  maitines: [FALL], vaiven: [CROSS, BACK, FALL], cuerda: [THRUST], rebato: [STOMP], ras: [STOMP],
  quebrado: [CROSS, BACK, FALL], arrebato: [CROSS, BACK, CROSS, BACK, FALL], doble_ras: [STOMP, STOMP],
};
const SCRAP: Record<DebrisKind, PartKey> = { bronce: 'scrapPlate', mascara: 'scrapMask', garra: 'scrapClaw', cera: 'scrapWax', tela: 'scrapCloth' };

/** Estado visual suavizado de un enemigo. */
interface Look {
  /** Segundos que ha pasado parado. */
  lag: number;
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
  /** Lo que el último golpe le ha hecho al cuerpo. */
  recoil: Recoil;
  /** Cómo cae cuando deja de mandar en su cuerpo. */
  fall: Ragdoll;
  /** El faldón se entera tarde de por dónde va: cabeceo y alabeo. */
  hem: [Spring, Spring];
  /** De quién es, para seguir dibujándolo cuando la simulación ya no lo tiene. */
  body: Enemy;
  /** Escudo o alas: 0..1. */
  open: number;
}

/** Segundos que tarda un Mudo en deshacerse, y cuántos a la vez. */
export const GONE = 0.75;
const MAX_FALLEN = 14;
/** Ticks finales de cada resto, en los que también se deshace. */
const CRUMBLE = 40;
/** Fuerza de un golpe sobre un cuerpo: lo que pega, lo que detiene el tiempo, y lo que pesa quien lo recibe. */
export function strength(e: Extract<SimEvent, { type: 'hit' }>, rank: Enemy['def']['rank']): number {
  const base = e.power === 'ligero' ? 0.42 : e.power === 'pesado' ? 0.8 : 1.15;
  const weight = rank === 'jefe' ? 0.4 : rank === 'élite' ? 0.6 : 1;
  return (base + Math.min(0.2, e.hitstop / 900)) * weight * (e.reaction === 'guardia' ? 0.4 : 1);
}

/** Estados en los que el cuerpo no manda. */
const LIMP: ReadonlySet<Enemy['state']> = new Set(['aire', 'caido']);

export class EnemyRigs {
  private readonly parts: Batches<PartKey>;
  private readonly looks = new Map<number, Look>();
  /** Los que acaban de caer: se deshacen donde estaban. */
  private readonly fallen: { l: Look; age: number }[] = [];
  private readonly root = new Matrix4();
  private readonly m = new Matrix4();
  private readonly m2 = new Matrix4();
  private readonly torso = new Matrix4();
  private readonly q = new Quaternion();
  private readonly q2 = new Quaternion();
  private readonly e = new Euler();
  private readonly v = Array.from({ length: 8 }, () => new Vector3());
  private readonly one = new Vector3(1, 1, 1);
  private batch = 0;
  private readonly flash: Flash = { r: 0, g: 0, b: 0, boost: 0 };
  /** Rumbo del latigazo respecto al frente, o `null` con el Badajo. */
  lash: number | null = null;
  /** Punta del arma que golpea, en el mundo: dice en qué parte del cuerpo ha entrado. `null`, al centro. */
  tip: Vector3 | null = null;
  /** Cuántos caen a la vez con peso y brazos sueltos, empezando por los más cercanos; el resto, con la postura de siempre. */
  heavy = 10;
  private far = Infinity;
  private readonly ranks: number[] = [];
  private readonly shadows: ContactShadows;
  /** 0..1, de las opciones de accesibilidad. */
  flashScale = 1;
  /** Posición dibujada (interpolada) de cada enemigo, para interfaz y cámara. */
  readonly drawn = new Map<number, Vector3>();

  /** Solo existe donde hace falta. */
  private cat: MarquesaRig | null = null;
  private rubble: DerrumbeRig | null = null;
  private maestro: DirectorRig | null = null;
  private spirit: OniRig | null = null;
  private palm: ManoRig | null = null;

  constructor(private readonly scene: Object3D) {
    this.parts = new Batches(scene, cached('enemigos', buildParts), wornMaterial({ rim: 0.8, veil: true, dissolve: true }), 72, true, dissolveShadow());
    this.shadows = new ContactShadows(scene, 72);
  }

  private look(e: Enemy): Look {
    let l = this.looks.get(e.id);
    if (!l) {
      l = {
        flash: 0, cold: 0, warn: false, flame: 1, pitch: 0, twist: 0, roll: 0, sink: 1.6, tumble: 0,
        hand: [new Vector3(-0.4, 0.8, 0.3), new Vector3(0.4, 0.8, 0.3)],
        lag: 0, recoil: new Recoil(), fall: new Ragdoll(), hem: [new Spring(), new Spring()], body: e, open: 0,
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
      const { body } = l;
      const force = strength(e, body.def.rank);
      const zone = this.tip ? zoneOf((this.tip.y - body.pos.y) / body.height) : 'tronco';
      l.recoil.take(e.yaw + (this.lash ?? 0), force, zone);
      const a = e.yaw - body.yaw;
      l.fall.knock(Math.cos(a), Math.sin(a), force, zone);
    } else if (e.type === 'crash') {
      // Alguien ha dado contra un muro: el que esté volando ahí.
      for (const l of this.looks.values()) if (LIMP.has(l.body.state) && Math.hypot(l.body.pos.x - e.pos.x, l.body.pos.z - e.pos.z) < 1) l.fall.slam();
    } else if (e.type === 'glint') {
      const l = this.looks.get(e.enemyId);
      if (l) {
        l.cold = 1;
        l.warn = !e.parryable;
      }
    } else if (e.type === 'death') {
      const l = this.looks.get(e.enemyId);
      if (l) {
        if (this.fallen.length >= MAX_FALLEN) this.fallen.shift();
        l.recoil.take(e.yaw, 0.8);
        this.fallen.push({ l, age: 0 });
      }
      this.looks.delete(e.enemyId);
      this.drawn.delete(e.enemyId);
    }
  }

  reset(): void {
    this.fallen.length = 0;
    this.looks.clear();
    this.drawn.clear();
  }

  private rot(x: number, y: number, z: number): Quaternion {
    return this.q.setFromEuler(this.e.set(x * RAD, y * RAD, z * RAD, 'YXZ'));
  }

  update(enemies: readonly Enemy[], debris: DebrisField, shots: readonly Projectile[], alpha: number, dt: number, slowed: boolean, now: number, near?: Vector3): void {
    this.rank(enemies, near);
    for (const e of enemies) {
      const l = this.look(e);
      const p = this.v[0]!.set(lerp(e.prevPos.x, e.pos.x, alpha), lerp(e.prevPos.y, e.pos.y, alpha) - SKIN, lerp(e.prevPos.z, e.pos.z, alpha));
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
      // Con el tiempo parado no respira nadie: el reloj de cada uno se queda atrás.
      const still = e.sim.region?.own?.frozen?.(e) ?? false;
      if (still) l.lag += dt;
      const ldt = e.freeze > 0 || still ? 0 : slowed ? dt * 0.18 : dt;
      l.flash = damp(l.flash, 0, e.freeze > 0 ? 9 : 18, dt);
      l.cold = damp(l.cold, 0, 7, ldt);
      l.body = e;
      l.recoil.update(ldt);
      l.recoil.face(yaw);
      // Solo se mueve el dibujo: la caja de golpe y la etiqueta de vida siguen en su sitio.
      p.x += l.recoil.offset.x;
      p.z += l.recoil.offset.z;
      const fl = this.flash;
      const w = l.flash * this.flashScale;
      const c = l.cold * (0.35 + 0.65 * this.flashScale);
      fl.r = w * 0.6 + c * (l.warn ? 0.8 : 0.36) + (slowed ? 0.02 : 0);
      fl.g = w * 0.3 + c * (l.warn ? 0.14 : 0.42) + (slowed ? 0.07 : 0);
      fl.b = w * 0.22 + c * (l.warn ? 0.1 : 0.48) + (slowed ? 0.16 : 0);
      fl.boost = l.cold * 1.2;
      if (e.poison) {
        // Un velo verdoso que late. Se aparta en cuanto hay un aviso que enseñar.
        const k = (1 - Math.min(1, l.cold * 2)) * Math.min(1, e.poison.left / 40) * (0.8 + 0.2 * Math.sin(now * 6 + e.seed * 6));
        fl.r += 0.075 * k;
        fl.g += 0.085 * k;
        fl.b -= 0.02 * k;
      }

      if (still) (fl.g += 0.04), (fl.b += 0.13);
      this.figure(e, l, p, yaw, alpha, ldt, now - l.lag);
      this.shadow(e, l, p);
    }
    this.shadows.flush();
    this.vanish(dt, now);

    const fl = this.flash;
    fl.r = fl.g = fl.b = fl.boost = 0;
    for (const d of debris.items) {
      fl.boost = d.life < CRUMBLE ? d.life / CRUMBLE - 1 : 0;
      const t = d.body.translation();
      const r = d.body.rotation();
      const s = d.life > DEBRIS_LIFE - 2 ? 0.8 : 1;
      this.v[0]!.set(lerp(d.prev.p.x, t.x, alpha), lerp(d.prev.p.y, t.y, alpha), lerp(d.prev.p.z, t.z, alpha));
      this.q.set(d.prev.q.x, d.prev.q.y, d.prev.q.z, d.prev.q.w).slerp(this.q2.set(r.x, r.y, r.z, r.w), alpha);
      this.parts.push(SCRAP[d.kind], this.m.compose(this.v[0]!, this.q, this.v[1]!.setScalar(s)), fl);
    }
    fl.boost = 0;
    this.drops(shots, alpha, now);
    this.parts.flush();
    this.cat?.flush();
    this.rubble?.flush();
    this.maestro?.flush();
    this.spirit?.flush();
    this.palm?.flush();
  }

  /** Hasta qué distancia de quien juega caen con peso: la del último que cabe en el cupo. */
  private rank(enemies: readonly Enemy[], near?: Vector3): void {
    this.far = this.heavy > 0 ? Infinity : -1;
    if (!near || enemies.length <= this.heavy || this.heavy <= 0) return;
    this.ranks.length = 0;
    for (const e of enemies) this.ranks.push(this.away(e, near));
    this.ranks.sort((a, b) => a - b);
    this.far = this.ranks[this.heavy - 1]!;
    this.focus.copy(near);
  }
  private readonly focus = new Vector3();
  private away(e: Enemy, from: Vector3): number {
    return (e.pos.x - from.x) ** 2 + (e.pos.y - from.y) ** 2 + (e.pos.z - from.z) ** 2;
  }
  private shadow(e: Enemy, l: Look, p: Vector3): void {
    if (e.def.id === 'diana' || (e.def.chapter && e.immune && e.state === 'rito') || (e.def.lurks && ((e.sim.region?.own as MineRun | undefined)?.shade?.(e) ?? 1) < 0.5)) return;
    if (e.state === 'enterrado' || e.state === 'aparecer' || e.def.id === 'gatera') return;
    const flies = e.def.id === 'polilla';
    const floor = e.grounded && !flies ? p.y : ContactShadows.floor(e.sim.physics, p.x, p.y, p.z);
    if (floor === null) return;
    // Tumbado ocupa más suelo a lo largo.
    const lie = Math.min(1, Math.abs(l.tumble) / 88);
    const r = e.radius * 1.35;
    this.shadows.push(p.x, floor, p.z, p.y - floor, r * (1 + lie * 0.15), r * (1 + lie * 0.9), e.yaw, flies ? 0.42 : 0.62);
  }

  private figure(e: Enemy, l: Look, p: Vector3, yaw: number, alpha: number, dt: number, now: number): void {
    // Gateras y paredes flojas las dibuja el decorado; a quien se esconde, solo cuando le da la luz.
    if (e.def.id === 'gatera' || e.def.id === 'diana') return;
    if (e.def.lurks) {
      const seen = (e.sim.region?.own as MineRun | undefined)?.shade?.(e) ?? 1;
      if (seen < 0.03) return;
      if (seen < 1 && this.flash.boost >= 0) this.flash.boost = -(1 - seen) * 0.9;
    }
    if (e.def.id === 'marquesa') (this.cat ??= new MarquesaRig(this.scene)).draw(e, p, yaw, dt, now, this.flash, l.recoil);
    else if (e.def.id === 'derrumbe') (this.rubble ??= new DerrumbeRig(this.scene)).draw(e, p, yaw, dt, now, this.flash, l.recoil);
    else if (e.def.id === 'director') (this.maestro ??= new DirectorRig(this.scene)).draw(e, p, yaw, dt, now, this.flash, l.recoil);
    else if (e.def.id === 'oni') (this.spirit ??= new OniRig(this.scene)).draw(e, p, yaw, dt, now, this.flash, l.recoil);
    else if (e.def.id === 'mano') (this.palm ??= new ManoRig(this.scene)).draw(e, p, yaw, dt, now, this.flash, l.recoil);
    else if (e.def.id === 'polilla') this.moth(e, l, p, yaw, dt, now);
    else if (e.def.brain === 'acoso' || e.def.brain === 'duelo') this.humanoid(e, l, p, yaw, dt, now);
    else if (e.def.brain === 'metronomo') this.metronome(e, l, p, yaw, alpha);
    else if (e.def.brain === 'campana') this.bell(e, l, p, yaw, now);
    else this.dummy(e, l, p, yaw, dt);
  }

  /** Se vencen hacia donde los echó el último golpe mientras se van a jirones. */
  private vanish(dt: number, now: number): void {
    const fl = this.flash;
    for (let i = this.fallen.length - 1; i >= 0; i--) {
      const o = this.fallen[i]!;
      o.age += dt;
      if (o.age >= GONE) {
        this.fallen.splice(i, 1);
        continue;
      }
      const { l } = o;
      const e = l.body;
      l.recoil.update(dt);
      l.recoil.face(e.yaw);
      l.flash = damp(l.flash, 0, 14, dt);
      const w = l.flash * this.flashScale;
      fl.r = w * 0.6;
      fl.g = w * 0.3;
      fl.b = w * 0.22;
      fl.boost = -Math.max(0.001, (o.age / GONE) ** 0.8);
      const p = this.v[0]!.set(e.pos.x + l.recoil.offset.x, e.pos.y - SKIN, e.pos.z + l.recoil.offset.z);
      this.figure(e, l, p, e.yaw, 1, dt, now);
    }
  }

  private humanoid(e: Enemy, l: Look, p: Vector3, yaw: number, dt: number, now: number): void {
    this.batch = e.id % VARIANTS;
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
          const tense = clamp((t - ticks(a.shot || a.rain ? s.from - 360 : glintAt(a, n))) / 8, 0, 1);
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
        // De frente se dobla hacia atrás; por la espalda, se arquea hacia delante; de lado, gira y se vence.
        const { along, aside, force } = l.recoil;
        const k = (1 - clamp(t / 24, 0, 1)) * lerp(0.75, 1.25, clamp(force, 0, 1));
        pitch = (along < 0 ? 36 : 30) * along * k;
        twist = aside * 52 * k;
        roll = -aside * 26 * k;
        const reel = e.reeling;
        if (reel !== null) {
          // Un golpe de mucho peso: no sale despedido, pero da tumbos de un lado a otro buscando el suelo.
          const left = 1 - reel;
          pitch = -30 * left * Math.cos(reel * 5);
          roll = Math.sin(reel * 11 + e.seed * 6) * 26 * left;
          twist = Math.sin(reel * 8) * 30 * left;
          sink = 0.12 * left;
        }
        // Los brazos se quedan atrás: van al lado contrario del empujón.
        goR.set(-0.6 - aside * 0.3, 1.1, 0.12 - along * 0.42);
        goL.set(0.6 - aside * 0.3, 1.1, 0.12 - along * 0.42);
        rate = 30;
        flame = 0.4;
        break;
      }
      case 'muerto': {
        const { along, aside } = l.recoil;
        pitch = 44 * along;
        roll = -aside * 40;
        twist = aside * 30;
        sink = 0.3;
        goR.set(-0.5 - aside * 0.3, 0.7, -along * 0.4);
        goL.set(0.5 - aside * 0.3, 0.7, -along * 0.4);
        rate = 9;
        flame = 0;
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
        roll = -l.recoil.aside * 28;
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
      case 'enterrado': {
        // Hasta la cintura: forcejea, y más cuanto menos le queda.
        const t = e.fsm.t;
        const fight = 0.4 + 0.6 * clamp(t / 150, 0, 1);
        sink = (body.waist - 0.06) * clamp(t / 4, 0, 1);
        roll = Math.sin(t * 0.21 + e.seed * 6) * 15 * fight;
        twist = Math.sin(t * 0.13 + e.seed * 4) * 24 * fight;
        pitch = 10 + Math.sin(t * 0.29) * 9 * fight;
        // Las manos, en el borde del hoyo, empujando.
        goR.set(-0.52, body.waist + 0.06, 0.3);
        goL.set(0.52, body.waist + 0.06, 0.26);
        rate = t < 6 ? 60 : 14;
        flame = 0.45;
        break;
      }
      case 'agarrado':
        // Patas arriba sobre el casco de Pano, braceando.
        tumble = -88;
        roll = Math.sin(now * 17) * 7;
        goR.set(-0.8, 1.2 + Math.sin(now * 21) * 0.2, 0.2);
        goL.set(0.8, 1.2 + Math.cos(now * 19) * 0.2, 0.2);
        rate = 20;
        flame = 0.5;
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
        // Ninguno se planta igual, y el que va herido se vence hacia un lado.
        const worn = clamp(1 - e.hp / (e.def.hp * 0.45), 0, 1);
        const odd = Math.sin(e.seed * 97);
        pitch += worn * 9;
        sink = worn * 0.07;
        roll += odd * (2.5 + worn * 6);
        goR.y += odd * 0.09 - worn * 0.12;
        goL.y -= odd * 0.09 + worn * 0.05;
        goL.z += Math.abs(odd) * 0.1;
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
    const { fall } = l;
    const limp = LIMP.has(e.state);
    const heavy = this.far === Infinity || this.away(e, this.focus) <= this.far;
    if (heavy && (limp || (fall.muscle < 1 && tumble === 0) || e.state === 'levanta')) {
      fall.turn(dt, limp, e.grounded);
      l.tumble = fall.tumble;
    } else {
      l.tumble = damp(l.tumble, tumble, 13, dt);
      fall.tumble = l.tumble;
      fall.roll = damp(fall.roll, 0, 12, dt);
      fall.muscle = 1;
    }
    l.flame = damp(l.flame, flame, 10, dt);
    const f = 1 - Math.exp(-rate * dt);
    hR.lerp(goR, f);
    hL.lerp(goL, f);

    const big = e.def.rooted || e.def.id === 'sacristan' || e.def.id === 'celador';
    if (big && e.guard > 0 && e.state === 'acoso') l.tumble = 0;
    this.root.compose(p, this.rot(0, yaw / RAD, 0), this.v[3]!.setScalar(body.size));
    this.root.multiply(this.m.makeTranslation(0, -l.sink - l.recoil.knee * 0.6, 0));
    if (Math.abs(l.tumble) > 0.5) {
      const h = 0.75;
      this.root.multiply(this.m.makeTranslation(0, h * (1 - Math.abs(l.tumble) / 200), 0)).multiply(this.m.makeRotationZ(l.fall.roll * RAD)).multiply(this.m.makeRotationX(l.tumble * RAD)).multiply(this.m.makeTranslation(0, -h, 0));
    }
    this.shake(l, yaw);

    // El faldón pesa: se queda atrás al arrancar, se pasa al frenar y ondea al caer.
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const hemX = l.hem[0].to(clamp((e.vel.x * s + e.vel.z * c) * 2.1 + l.pitch * 0.18, -26, 26), 11, 0.3, dt);
    const hemZ = l.hem[1].to(clamp((e.vel.x * c - e.vel.z * s) * -1.8 - l.twist * 0.08, -20, 20), 11, 0.3, dt);
    this.m2.compose(this.v[3]!.set(0, 0, 0), this.rot(l.pitch * 0.25, l.twist * 0.2, l.roll * 0.4), this.one);
    // Gira por la cintura: lo que se mueve son los bajos.
    this.m2.multiply(this.m.makeTranslation(0, body.waist, 0)).multiply(this.m.makeRotationFromEuler(this.e.set(hemX * 0.5 * RAD, 0, hemZ * 0.5 * RAD))).multiply(this.m.makeTranslation(0, -body.waist, 0));
    this.push(body.robe, this.m2);
    // La cintura cede antes que los pies y la cabeza llega la última.
    const { bend, tilt, whip } = l.recoil;
    this.torso.compose(this.v[3]!.set(0, body.waist, Math.sin(l.pitch * RAD) * 0.22), this.rot(l.pitch + bend, l.twist, l.roll + tilt), this.one);
    this.push(body.torso, this.torso);
    this.m2.compose(this.v[3]!.set(0, body.neck, 0.05), this.rot(-l.pitch * 0.7 + whip.x + l.fall.neck.x, -l.twist * 0.6 + idle * 3, l.roll * 0.5 + whip.z + Math.sin(now * 0.9 + e.seed * 13) * 5), this.one).premultiply(this.torso);
    if (heavy) {
      const { shoulders } = this;
      shoulders.forEach((v, i) => v.set((i ? 1 : -1) * 0.26, 0.3, 0).applyMatrix4(this.torso));
      l.fall.arms(dt, this.root, shoulders, l.hand, ARM * 2, body.size, e.grounded ? p.y : p.y - 30);
    }
    // Al caer, la máscara y la llama salen despedidas: son sus restos.
    if (e.state === 'muerto') return this.arms(e, l, body);
    this.push(body.mask, this.m2);
    const flick = 1 + Math.sin(now * 23 + e.seed * 50) * 0.12;
    this.m.compose(this.v[3]!.set(0, body.light ?? 0.4, -0.02), this.rot(-l.pitch * 0.2, 0, 0), this.v[4]!.set(0.7 + l.flame * 0.3, body.light === undefined ? l.flame * flick : (0.5 + l.flame * 0.22) * flick, 0.7 + l.flame * 0.3)).premultiply(this.m2);
    this.push('flame', this.m);

    this.arms(e, l, body);
    if (e.def.frontal && e.guard > 0) {
      // El escudo va con la mano izquierda, siempre de cara.
      const reach = e.state === 'ataque' ? hL.z : 0.5;
      this.m2.compose(this.v[3]!.set(hL.x * 0.3, 0.92 + (hL.y - 0.8) * 0.4, 0.2 + reach * 0.62), this.rot(l.pitch * 0.35, l.twist * 0.25, l.roll * 0.5), this.one);
      this.push(e.def.id === 'portero' ? 'hoja' : 'shield', this.m2);
    }
    // La gota crece en la mano hasta que sale: el anuncio dice qué viene.
    const shot = e.state === 'ataque' && e.attack?.shot && !body.both && !body.tool ? ticks(e.attack.strikes[0]!.from) : 0;
    if (shot && t <= shot) {
      const k = clamp(t / shot, 0, 1);
      this.m.compose(this.v[3]!.copy(hR).setY(hR.y + 0.24), this.q.identity(), this.v[4]!.setScalar(0.3 + k * 0.95));
      this.push('drop', this.m);
    }
  }

  private readonly shoulders = [new Vector3(), new Vector3()] as const;

  private arms(e: Enemy, l: Look, body: Body): void {
    const [hR, hL] = l.hand;
    const grip = this.arm(-1, hR, body.tool);
    // La izquierda agarra la pértiga más adelante, salvo cuando ya no puede.
    if (body.both && e.state !== 'aturdido' && e.state !== 'rendido' && !(e.state === 'ataque' && e.attack!.id === 'abrazo')) hL.lerp(grip.multiplyScalar(0.42 / ARM).add(hR), 0.7);
    this.arm(1, hL, undefined, body.hand);
  }

  private moth(e: Enemy, l: Look, p: Vector3, yaw: number, dt: number, now: number): void {
    this.batch = e.id % VARIANTS;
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
        pitch = 42 * l.recoil.along;
        flap = 40;
        rate = 26;
        break;
      case 'enterrado':
        // Una Polilla en tierra: medio cuerpo fuera y las alas batiendo el suelo.
        pitch = -8 + Math.sin(t * 0.3) * 10;
        flap = 12 + Math.sin(t * 0.5) * 20;
        rate = 18;
        flame = 0.4;
        break;
      case 'agarrado':
        pitch = 80;
        flap = 40 + Math.sin(now * 30) * 20;
        break;
      case 'aire':
      case 'arrastrado':
        tumble = t * 13;
        flap = 50;
        flame = 0.5;
        break;
      case 'muerto':
        pitch = 60 * l.recoil.along;
        flap = -30;
        flame = 0;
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
    l.sink = damp(l.sink, e.state === 'enterrado' ? 0.62 : 0, e.state === 'enterrado' ? 40 : 6, dt);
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
      const of = d.owner.def.id;
      if (of === 'fuelle' || of === 'mano') {
        // Gota de bronce fundido: estirada en vuelo, redonda si se queda colgada.
        const v = Math.hypot(d.pos.x - d.prev.x, d.pos.z - d.prev.z);
        const heading = Math.atan2(d.vel.x, d.vel.z) / RAD;
        f.boost = 0.4;
        if (!d.friendly) f.r = f.g = f.b = 0;
        this.parts.push('colada', this.m.compose(this.v[0]!, this.rot(0, heading, 0), this.v[1]!.set(1, 1, v > 0.02 ? 1.7 : 1)), f);
        continue;
      }
      if (of === 'crupier' || of === 'oni') {
        // Naipe que gira de plano, o bala con su cola.
        const heading = Math.atan2(d.vel.x, d.vel.z) / RAD;
        f.boost = 0.7;
        this.parts.push(of === 'oni' ? 'balin' : 'naipe', this.m.compose(this.v[0]!, of === 'oni' ? this.rot(0, heading, 0) : this.rot(90, now * 900 + d.id * 40, 0), this.v[1]!.setScalar(1.15)), f);
        continue;
      }
      const k = 1.1 + Math.sin(now * 30 + d.id) * 0.1;
      this.parts.push('drop', this.m.compose(this.v[0]!, this.rot(now * 500, now * 300, 0), this.v[1]!.set(k, k, k)), f);
    }
  }

  /** Devuelve hacia dónde apunta el antebrazo. */
  private arm(side: 1 | -1, hand: Vector3, tool?: PartKey, own: PartKey = 'claw'): Vector3 {
    const sh = this.v[3]!.set(side * 0.26, 0.3, 0).applyMatrix4(this.torso);
    const end = this.v[4]!.copy(hand);
    const mid = this.v[5]!;
    const pole = this.v[6]!.set(side * 0.9, -0.3, -0.6);
    solveTwoBone(sh, end, ARM, ARM, pole, mid);
    this.push('limb', boneMatrix(sh, mid, pole, this.m2));
    if (!tool) {
      this.push(own, boneMatrix(mid, end, pole.set(0, 0.2, 1), this.m2));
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
    const { lean } = l.recoil;
    if (Math.abs(lean) < 0.002) return;
    const a = l.recoil.yaw - yaw;
    this.root.multiply(this.m.makeRotationAxis(this.v[3]!.set(Math.cos(a), 0, -Math.sin(a)), lean));
  }

  private dummy(e: Enemy, l: Look, p: Vector3, yaw: number, dt: number): void {
    const air = e.state === 'aire' ? -60 : e.state === 'caido' || e.state === 'agarrado' ? -86 : 0;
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
    const swing = l.recoil.lean * 1.6;
    this.push('bellFrame', this.m2.identity());
    const a = l.recoil.yaw - yaw;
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
    // Cada Mudo es de una hornada: mismas formas, otros golpes y jirones.
    this.parts.push(this.batch && VARIED.has(k) ? (`${k}${this.batch}` as PartKey) : k, this.out.multiplyMatrices(this.root, local), this.flash);
  }
}
