import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { sculptPose } from '../src/render/bodyRig';
import { SKELETON, buildSkin } from '../src/render/characters/mario/body';
import { BAR } from '../src/render/characters/mario/parts';
import { sling } from '../src/render/characters/mario/rig';

describe('Mario', () => {
  it('lleva la Barra pegada a la chepa sin que la atraviese', () => {
    const p = buildSkin().geometry.getAttribute('position');
    const toBar = sculptPose(SKELETON).get('chest')!.clone().multiply(sling()).invert() as Matrix4;
    const v = new Vector3();
    let near = 1;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(toBar);
      if (v.y < BAR.top && v.y > BAR.end) near = Math.min(near, Math.hypot(v.x, v.z) - BAR.r);
    }
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(0.02);
  }, 30_000);
});
