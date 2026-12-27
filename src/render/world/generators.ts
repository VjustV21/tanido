import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Rng } from '../../core/rng';

type Face = Vector3[];
/** Corta un sólido convexo por un plano y tapa la herida. Con esto se hacen rocas, sillares y roturas. */
function cut(faces: Face[], n: Vector3, d: number): Face[] {
  const out: Face[] = [];
  const rim: Vector3[] = [];
  for (const f of faces) {
    const keep: Face = [];
    f.forEach((a, i) => {
      const b = f[(i + 1) % f.length]!;
      const [da, db] = [a.dot(n) - d, b.dot(n) - d];
      if (da <= 0) keep.push(a);
      if (da < 0 !== db < 0 && da !== db) {
        const p = a.clone().lerp(b, da / (da - db));
        keep.push(p);
        rim.push(p);
      }
    });
    if (keep.length > 2) out.push(keep);
  }
  if (rim.length > 2) {
    const mid = rim.reduce((s, p) => s.add(p), new Vector3()).divideScalar(rim.length);
    const u = rim[0]!.clone().sub(mid).normalize();
    const v = n.clone().normalize().cross(u);
    const turn = (p: Vector3): number => Math.atan2(p.clone().sub(mid).dot(v), p.clone().sub(mid).dot(u));
    const cap = rim.sort((a, b) => turn(a) - turn(b)).filter((p, i, all) => p.distanceTo(all[(i + 1) % all.length]!) > 1e-4);
    if (cap.length > 2) out.push(cap);
  }
  return out;
}
function brick(x: number, y: number, z: number): Face[] {
  const p = (a: number, b: number, c: number): Vector3 => new Vector3(a * x, b * y, c * z);
  return [
    [p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1)], [p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), p(-1, -1, -1)],
    [p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)], [p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)],
    [p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)], [p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1)],
  ];
}
function build(faces: Face[]): BufferGeometry {
  const pos = faces.flatMap((f) => f.slice(2).flatMap((c, i) => [f[0]!, f[i + 1]!, c])).flatMap((v) => v.toArray());
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}
const any = (rng: Rng): Vector3 => new Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize();

/** Roca de radio 1: planos al azar y las aristas entre ellos, rebajadas. */
export function rock(rng: Rng, bevel: number, flat = 0.75): BufferGeometry {
  let f = brick(1, flat, 1);
  const planes = Array.from({ length: 9 }, () => ({ n: any(rng), d: rng.range(0.62, 0.9) }));
  for (const { n, d } of planes) f = cut(f, n, d * Math.hypot(n.x, n.y * flat, n.z));
  for (const a of planes) for (const b of planes) {
    const k = a.n.dot(b.n);
    if (a === b || k < 0.2 || k > 0.9) continue;
    // Bisel: el plano medio, un poco más adentro que la arista que forman.
    const n = a.n.clone().add(b.n).normalize();
    f = cut(f, n, Math.max(...f.flat().map((p) => p.dot(n))) - bevel * 0.7);
  }
  return build(f);
}

/** Sillar o losa de esas medidas, biselado, con esquinas comidas según `damage`. */
export function ruin(rng: Rng, [w, h, d]: readonly [number, number, number], bevel: number, damage: number): BufferGeometry {
  const half = new Vector3(w, h, d).multiplyScalar(0.5);
  let f = brick(half.x, half.y, half.z);
  const b = Math.min(bevel, w * 0.3, h * 0.3, d * 0.3);
  for (const [i, j] of [[0, 1], [1, 2], [0, 2]] as const) for (const s of [-1, 1]) for (const t of [-1, 1]) {
    const n = new Vector3().setComponent(i, s).setComponent(j, t).normalize();
    f = cut(f, n, (half.getComponent(i) + half.getComponent(j) - b * rng.range(0.7, 1.5)) / Math.SQRT2);
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    if (rng.next() > damage) continue;
    const n = new Vector3(x * rng.range(0.4, 1), y * rng.range(0.4, 1), z * rng.range(0.4, 1)).normalize();
    f = cut(f, n, n.x * x * half.x * x * x + n.y * half.y * y + n.z * half.z * z - Math.min(w, d) * rng.range(0.05, 0.2));
  }
  return build(f);
}

/** Losa en cuña: de ancho `w0` a `w1` a lo largo de Z, que empieza en 0. */
export function wedge(rng: Rng, w0: number, w1: number, h: number, d: number, bevel: number, damage: number): BufferGeometry {
  const wide = ruin(rng, [Math.max(w0, w1), h, d], bevel, damage);
  const p = wide.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = p.getZ(i) / d + 0.5;
    p.setX(i, (p.getX(i) / Math.max(w0, w1)) * (w0 + (w1 - w0) * k));
    p.setZ(i, p.getZ(i) + d / 2);
  }
  wide.computeVertexNormals();
  return wide;
}

/** Tambor de columna de esas medidas, facetado y con mordiscos. */
export function drum(rng: Rng, r: number, h: number, bevel: number, damage: number, sides = 11): BufferGeometry {
  let f = brick(r, h / 2, r);
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const n = new Vector3(Math.sin(a), 0, Math.cos(a));
    f = cut(f, n, r * 0.97);
    for (const s of [-1, 1]) f = cut(f, n.clone().setY(s).normalize(), (r * 0.97 + h / 2 - bevel) / Math.SQRT2);
  }
  for (let i = 0; i < 3; i++) if (rng.next() < damage) {
    const a = rng.range(0, 6.3);
    const s = rng.sign();
    f = cut(f, new Vector3(Math.sin(a), s, Math.cos(a)).normalize(), (r + h / 2 - r * rng.range(0.15, 0.4)) / Math.SQRT2);
  }
  return build(f);
}

export interface ShellOpts {
  /** Abolladuras del bronce, 0..1 del radio. */
  dent?: number;
  /** Pliegues de la tela y su fondo, 0..1 del radio en el borde de abajo. */
  folds?: number;
  depth?: number;
  /** Metros que puede colgar o faltar en el borde de abajo: jirones de tela o chorretones de cera. */
  tear?: number;
  drip?: number;
}
/**
 * Cáscara de revolución [radio, altura] de arriba abajo, suavizada entre los puntos dados. Según las opciones es
 * bronce golpeado, tela con pliegues y jirones o cera que chorrea: la base común de armas, enemigos y jefes.
 */
export function shell(rng: Rng, profile: readonly (readonly [number, number])[], seg: number, o: ShellOpts = {}, fine = 2): BufferGeometry {
  const at = (i: number): readonly [number, number] => profile[Math.min(profile.length - 1, Math.max(0, i))]!;
  const rows: [number, number][] = [];
  for (let i = 0; i < profile.length - 1; i++) for (let k = 0; k < fine; k++) {
    const t = k / fine;
    const mid = (j: 0 | 1): number => {
      const [a, b, c, d] = [at(i - 1)[j], at(i)[j], at(i + 1)[j], at(i + 2)[j]];
      const v = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
      return Math.min(Math.max(b, c), Math.max(Math.min(b, c), v));
    };
    rows.push([mid(0), mid(1)]);
  }
  rows.push([...at(profile.length - 1)]);
  const [p1, p2, p3] = [rng.range(0, 6.3), rng.range(0, 6.3), rng.range(0, 6.3)];
  const hang = Array.from({ length: seg }, () => (o.drip ? (rng.next() < 0.4 ? -rng.range(0.3, 1) * o.drip : 0) : 0) + (o.tear ? rng.range(-0.4, 1) * o.tear : 0));
  const down = Math.sign(at(0)[1] - at(profile.length - 1)[1]) || 1;
  const point = (i: number, j: number): number[] => {
    const [r, y] = rows[i]!;
    const c = j % seg;
    const a = (c / seg) * Math.PI * 2;
    const t = i / (rows.length - 1);
    const dent = (o.dent ?? 0) * (Math.sin(a * 2 + p1 + y * 9) * Math.sin(y * 13 + p2 + a) + 0.5 * Math.sin(a * 5 + p3));
    const fold = o.folds ? (o.depth ?? 0.15) * t ** 1.3 * (Math.sin(a * o.folds + p1) + 0.35 * Math.sin(a * (o.folds * 2 + 1) + p2)) : 0;
    const R = r * (1 + dent + fold);
    return [Math.sin(a) * R, y + hang[c]! * down * t ** 6, Math.cos(a) * R];
  };
  const pos: number[] = [];
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < seg; j++) {
    const [a, b, c, d] = [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)];
    if (rows[i + 1]![0] > 1e-5) pos.push(...a, ...b, ...c);
    if (rows[i]![0] > 1e-5) pos.push(...a, ...c, ...d);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

/** Trozo de campana de radio 1: pared con grueso, labio biselado y borde partido. */
export function bronze(rng: Rng, bevel: number, damage: number): BufferGeometry {
  const span = rng.range(0.7, 1.5);
  const n = 7;
  const t = 0.09;
  const b = Math.min(bevel, t * 0.4);
  const ring = Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n - 0.5) * span;
    const top = 1.1 - rng.next() * damage * 1.3;
    // Perfil cerrado: labio abierto abajo, cordón y rotura arriba.
    const out = (y: number): number => 1 + 0.32 * Math.max(0, 0.45 - y) ** 1.5 + (Math.abs(y - 0.32) < 0.01 ? 0.05 : 0);
    const p: [number, number][] = [[out(0) - b, 0], [out(0), b], [out(0.24), 0.24], [out(0.32), 0.32], [out(0.4), 0.4], [1, top - b], [1 - b, top], [1 - t, top - b], [out(0) - t, b], [out(0) - t + b, 0]];
    return p.map(([r, y]) => new Vector3(Math.sin(a) * r, y, Math.cos(a) * r - 1));
  });
  const m = ring[0]!.length;
  const faces: Face[] = [ring[0]!, [...ring[n]!].reverse()];
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
    const l = (k + 1) % m;
    // En dos triángulos: con la rotura, el cuadro no es plano.
    faces.push([ring[i]![k]!, ring[i + 1]![k]!, ring[i + 1]![l]!], [ring[i]![k]!, ring[i + 1]![l]!, ring[i]![l]!]);
  }
  return build(faces);
}
