import type { LevelDef, Solid } from './types';

const R = 27;
const solids: Solid[] = [
  { kind: 'cyl', c: [0, -1.5, 0], r: R, hh: 1.5, surface: 'losa' },
  // Muros corribles y repisas: subida hasta la campana mayor.
  { kind: 'box', c: [-22, 4, -1], h: [0.6, 5.5, 8.5], surface: 'muro', runnable: true },
  { kind: 'box', c: [-20, 1.7, -13], h: [2.6, 1.7, 2.6], surface: 'muro' },
  { kind: 'box', c: [-14.6, 5.6, -20.4], h: [6.2, 5.4, 0.6], ry: 0.55, surface: 'muro', runnable: true },
  { kind: 'box', c: [-7.4, 3.2, -20.6], h: [2.5, 3.2, 2.5], ry: 0.2, surface: 'muro' },
];

// Pretil roto: huecos para despeñar enemigos y para ver el abismo.
const GAPS = new Set([4, 5, 6, 12, 13, 19, 27, 28]);
for (let i = 0; i < 32; i++) {
  if (GAPS.has(i)) continue;
  const a = (i / 32) * Math.PI * 2;
  solids.push({
    kind: 'box',
    c: [Math.sin(a) * (R - 0.5), 0.45, Math.cos(a) * (R - 0.5)],
    h: [2.45, 0.45 + (i % 3) * 0.08, 0.35],
    ry: a,
    surface: 'muro',
  });
}

// Columnas del antiguo campanario, a distintas alturas de rotura.
const COLUMNS: readonly [number, number][] = [
  [0.55, 6.5], [1.2, 3.2], [1.75, 8], [2.35, 4.4], [4.9, 7.2], [5.7, 5],
];
for (const [a, h] of COLUMNS) {
  const x = Math.sin(a) * 23;
  const z = Math.cos(a) * 23;
  solids.push({ kind: 'cyl', c: [x, h / 2, z], r: 0.95, hh: h / 2, surface: 'columna' });
  solids.push({ kind: 'cyl', c: [x, 0.25, z], r: 1.35, hh: 0.25, surface: 'columna' });
}

export const TEST_ROOM: LevelDef = {
  name: 'Sala de pruebas',
  solids,
  spawn: { x: 0, y: 0.05, z: 15, yaw: Math.PI },
  roamRadius: 23,
  voidY: -16,
  residents: [
    { id: 'muneco', x: 10, y: 0, z: 4, yaw: -Math.PI / 2 },
    { id: 'muneco_blindado', x: 14, y: 0, z: -2, yaw: -Math.PI / 2 },
    { id: 'metronomo', x: 11, y: 0, z: -9.5, yaw: -Math.PI / 2 },
    { id: 'campanilla', x: -8, y: 0, z: 10, yaw: Math.PI / 2, calls: { pabilo: 1 } },
    { id: 'campanilla', x: -12, y: 0, z: 6, yaw: Math.PI / 2, calls: { pabilo: 4 } },
    { id: 'campanilla', x: -7.4, y: 6.4, z: -20.6, yaw: 0, calls: { pabilo: 12 } },
    // Una campana por cada Mudo nuevo, para conocerlos de uno en uno.
    { id: 'campanilla', x: -15, y: 0, z: 2, yaw: Math.PI / 2, calls: { celador: 1 } },
    { id: 'campanilla', x: -15.5, y: 0, z: -1.8, yaw: Math.PI / 2, calls: { goteron: 1 } },
    { id: 'campanilla', x: -15, y: 0, z: -5.6, yaw: Math.PI / 2, calls: { polilla: 1 } },
    { id: 'campanilla', x: -12.6, y: 0, z: -9.2, yaw: Math.PI / 3, calls: { sacristan: 1 } },
    { id: 'campanilla', x: 2, y: 0, z: -17, yaw: 0, waves: true },
  ],
  // Cruzan la sala por lo alto y acaban sobre la repisa de la campana mayor.
  anchors: [
    { x: 15, y: 6.5, z: 9 },
    { x: 7, y: 8, z: -4 },
    { x: 0.5, y: 9.5, z: -14 },
    { x: -16, y: 8.5, z: 8 },
  ],
};
