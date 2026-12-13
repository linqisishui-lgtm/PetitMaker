/**
 * How full a region of the map is, as a colour: the four steps the heat map on the 2D view and the
 * Regional load window both wear, so a region reads the same in either. The figure always stands
 * beside the colour.
 */
import { CHUNK_LOAD_LIMIT } from '../../../core/game/profile';

/** From a share of the limit on, least first. */
export const HEAT_STEPS = [
  { from: 0, color: '#0aac23' },
  { from: 0.5, color: '#fbb315' },
  { from: 0.75, color: '#f18a59' },
  { from: 0.9, color: '#dc3c3d' },
] as const;

/** The fill's opacity over the map: an almost empty region barely shows, a full one stands out. */
const HEAT_ALPHA = { least: 0.16, most: 0.5 } as const;

export function heatOf(load: number): { share: number; color: string; alpha: number } {
  const share = load / CHUNK_LOAD_LIMIT;
  const step = [...HEAT_STEPS].reverse().find(({ from }) => share >= from) ?? HEAT_STEPS[0];
  const depth = Math.min(1, Math.max(0, share));
  return { share, color: step.color, alpha: HEAT_ALPHA.least + (HEAT_ALPHA.most - HEAT_ALPHA.least) * depth };
}

/** A share of the limit as the map writes it: whole percents rounded down, so only a region at its
 *  limit reads 100%, and a region holding anything at least 1%. */
export const heatPercent = (share: number): string => `${Math.max(share > 0 ? 1 : 0, Math.floor(share * 100))}%`;
