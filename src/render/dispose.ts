import { Light, Mesh, SkinnedMesh, type Material, type Object3D } from 'three';

/** Suelta todo lo que una escena tiene en la gráfica: geometrías, materiales, instancias y sombras. */
export function disposeScene(root: Object3D): void {
  const seen = new Set<{ dispose(): void }>();
  root.traverse((o) => {
    if (o instanceof Mesh) {
      seen.add(o.geometry);
      for (const m of [o.material].flat() as Material[]) seen.add(m);
      if (o instanceof SkinnedMesh) seen.add(o.skeleton);
      if ('isInstancedMesh' in o) seen.add(o as unknown as { dispose(): void });
    } else if (o instanceof Light) seen.add(o);
  });
  for (const d of seen) d.dispose();
  root.clear();
}
