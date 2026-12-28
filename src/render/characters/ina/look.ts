import { Color } from 'three';
import type { WeaponId } from '../../../sim/combat/types';
import type { Look } from '../../look';
import { STANCES } from './poses';
import { InaRig } from './rig';

const VIOLET = new Color(0.46, 0.26, 1.0);
const HOT = new Color(0.72, 0.56, 1.25);
const SILVER = new Color(1.05, 1.08, 1.2);

export const INA_LOOK: Look = {
  rig: (scene) => new InaRig(scene),
  tones: { main: VIOLET, hot: HOT, gold: SILVER, flare: 0.4, snap: new Color(0.5, 0.4, 0.9), spark: new Color(0.85, 0.8, 1.3), rank: [VIOLET, VIOLET, HOT, HOT, SILVER, SILVER] },
  trail: { rank: [VIOLET, VIOLET, HOT, HOT, SILVER, SILVER], ringing: HOT },
  cloth: [],
  lamp: 12,
  shows: 'penultima' as WeaponId,
  rest: { penultima: STANCES.quieto.pose, ultima: STANCES.listo.pose } as Look['rest'],
};
