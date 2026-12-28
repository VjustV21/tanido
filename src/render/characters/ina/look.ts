import { Color } from 'three';
import type { Look } from '../../look';
import { attackById } from '../../../sim/combat/arsenal';
import { InaFlair } from './flair';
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
  flair: (scene, fx, rig) => new InaFlair(scene, fx, rig as InaRig),
  // Solo los remates levantan el impacto grande: una bala o un corte rápido, no.
  sweep: (e) => (e.type === 'hookGrab' ? 0 : e.type === 'hit' && e.power === 'ligero' && e.attack && ['penultima', 'ultima'].includes(attackById(e.attack).weapon) ? 0 : null),
  lamp: 12,
  shows: 'penultima',
  rest: { penultima: STANCES.quieto.pose, ultima: STANCES.listo.pose },
};
