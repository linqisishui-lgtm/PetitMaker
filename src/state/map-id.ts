/**
 * Which map a `GridState` is. A map keeps its id for as long as it is worked on, through the autosave
 * and every switch between kept maps (`io/storage/map-saves.ts`), so what is remembered beside a map,
 * such as its build ticks, follows that map and not its planet. A map opened from a file or started
 * fresh is a new one.
 */
import type { GridState } from '../core/model/types';
import { generateRecordId } from '../core/model/object-id';

const ids = new WeakMap<GridState, string>();

/** The id of `state`, given on first asking. */
export function mapIdOf(state: GridState): string {
  let id = ids.get(state);
  if (id === undefined) ids.set(state, id = generateRecordId('map-'));
  return id;
}

/** Says `state` is the map `id`, as reading a stored map back does. */
export function bindMapId(state: GridState, id: unknown): void {
  if (typeof id === 'string' && id.length > 0 && id.length <= 80) ids.set(state, id);
}
