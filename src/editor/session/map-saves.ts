/**
 * Keeping several maps and switching between them. The live map is one of them once it was ever
 * switched away from: every switch writes it first, and goes nowhere when that write fails. A copy
 * (`keepCopy`) stands still while the live map goes on being edited.
 */
import type { GridState } from '../../core/model/types';
import { translate } from '../../i18n/context';
import { persistedCamera } from '../../io/save/camera';
import { autosaveWorthy } from '../../io/storage/facts';
import type { RestoredAutosave } from '../../io/storage/autosave';
import { adoptInstalledPlanet } from '../../io/storage/planet-library';
import {
  mapSaveOf, openMapSave, readMapSaves, removeMapSave, useMapSaves, writeMapSave, type MapSave,
} from '../../io/storage/map-saves';
import { showToast } from '../../platform/channels/toast-bus';
import { generateRecordId } from '../../core/model/object-id';
import { useBuildProgress } from '../../state/build-progress';
import { mapHeld } from '../../state/frame-pose';
import { mapIdOf } from '../../state/map-id';
import { useEditorStore } from '../../state/store';
import { host } from '../host/host';
import { loadMap } from '../operations/map';
import { editorPort } from './context';
import { openThroughRepair } from './landmark-repair';
import { shownPlanetName } from './planet-names';
import { declineRestoreOffer, restoreOffer, subscribeRestoreOffer } from './restore';

export { MAP_SAVE_NAME_MAX, readMapSaves, renameMapSave, useMapSaves, type MapSave } from '../../io/storage/map-saves';

const live = (): GridState | null => useEditorStore.getState().gridState;

/** The first "Save N" no kept map is called. */
function nextName(): string {
  const taken = new Set((useMapSaves.getState().list ?? []).map((m) => m.name));
  for (let n = 1; ; n++) {
    const name = translate('saves.default_name', { n });
    if (!taken.has(name)) return name;
  }
}

const factsOf = (state: GridState) => ({ planet: shownPlanetName(state.template, useEditorStore.getState().locale) });
const liveCamera = () => persistedCamera(host.camera.get2d(), host.camera.get3d());

/** The writes of maps just left (`watchKeptMaps`), which run on their own. Whatever reads, copies or
 *  deletes a kept map waits for them, so none meets the map as it was before. */
let leaving: Promise<unknown> = Promise.resolve();

async function keep(id: string, state: GridState, withCamera: boolean): Promise<MapSave> {
  await readMapSaves();
  const camera = withCamera ? liveCamera() : undefined;
  return writeMapSave(id, nextName(), state, { ...factsOf(state), ...(camera ? { camera } : {}) });
}

/** Keeps the live map as it stands now as one more map, with its ticks, and stays on the live one.
 *  Null, with a toast, where the browser did not take it. */
export async function keepCopy(): Promise<MapSave | null> {
  const state = live();
  if (!state || mapHeld(useEditorStore.getState())) return null;
  const id = generateRecordId('map-');
  await leaving;
  try {
    const save = await keep(id, state, true);
    useBuildProgress.getState().copy(mapIdOf(state), id);
    showToast(translate('saves.kept', { name: save.name }), 'info');
    return save;
  } catch {
    showToast(translate('saves.failed'), 'error');
    return null;
  }
}

let switching = false;

/** Switches to kept map `id`, keeping the live one first; whether it opened or the landmark repair
 *  now asks about it. The view stays where it is between two versions of one planet. */
export async function switchToSave(id: string): Promise<boolean> {
  const from = live();
  if (switching || !from || mapHeld(useEditorStore.getState()) || mapIdOf(from) === id) return false;
  switching = true;
  try {
    await leaving;
    const opened = await openMapSave(id).catch(() => null);
    if (!opened) { showToast(translate('saves.unreadable'), 'error'); return false; }
    let left: MapSave | null = null;
    if (autosaveWorthy(from) || mapSaveOf(mapIdOf(from))) {
      left = await keep(mapIdOf(from), from, true).catch(() => null);
      if (!left) { showToast(translate('saves.failed'), 'error'); return false; }
    }
    // The map moved on while the store worked: the press was about a map no longer open.
    if (live() !== from || mapHeld(useEditorStore.getState())) return false;
    const { state, cleared, text } = opened;
    const name = mapSaveOf(id)?.name ?? '';
    declineRestoreOffer();
    openThroughRepair(cleared.report, state, () => {
      const camera = state.template.id === from.template.id ? liveCamera() : opened.camera;
      loadMap(editorPort, state);
      adoptInstalledPlanet(state);
      host.camera.queue(camera ?? null);
      showToast(left ? translate('saves.opened_left', { name, left: left.name }) : translate('saves.opened', { name }), 'info');
    }, { kind: 'file', file: new Blob([text], { type: 'application/json' }), name: `${name}.json`, format: 'json' });
    return true;
  } finally {
    switching = false;
  }
}

/** Kept map `id` decoded to look at, the open map untouched; rejects where it does not read. */
export async function savedMap(id: string): Promise<GridState> {
  await leaving;
  return (await openMapSave(id)).state;
}

export async function deleteSave(id: string): Promise<void> {
  const name = mapSaveOf(id)?.name ?? '';
  const state = live();
  if (state && mapIdOf(state) === id) return;
  await leaving;
  try {
    await removeMapSave(id);
    useBuildProgress.getState().clear(id);
    showToast(translate('blueprint.deleted_named', { name }), 'info');
  } catch {
    showToast(translate('saves.failed'), 'error');
  }
}

/** Keeps a kept map current as the visitor leaves it by another way than a switch: a file opened, a
 *  new map, or the saved session turned down at the start. A map never kept is let go as ever. Also
 *  hands ticks made when they were still held by planet to the first map with work on it that opens
 *  on that planet. Returns the stop. */
export function watchKeptMaps(): () => void {
  const refresh = (state: GridState): void => {
    leaving = leaving.then(readMapSaves).then(() => (mapSaveOf(mapIdOf(state)) ? keep(mapIdOf(state), state, false) : null)).catch(() => {});
  };
  let own: GridState | null = null;
  const follow = (): void => {
    const { gridState, planetSession, repairSession } = useEditorStore.getState();
    // A planet canvas or a repair stands in for the map, which may yet come back.
    if (!gridState || planetSession || repairSession || gridState === own) return;
    if (own) refresh(own);
    own = gridState;
    if (autosaveWorthy(own)) useBuildProgress.getState().adopt(own.template.id, mapIdOf(own));
  };
  let offered: RestoredAutosave | null = restoreOffer();
  const offOffer = subscribeRestoreOffer(() => {
    const was = offered;
    offered = restoreOffer();
    // By the next task a restore has installed its map, so one still off the page was turned down.
    // One the landmarks changed stays as last kept: its state here is no longer what was saved.
    if (was && was !== offered && was.source === undefined) {
      setTimeout(() => { if (live() !== was.state) refresh(was.state); }, 0);
    }
  });
  const offStore = useEditorStore.subscribe(follow);
  follow();
  return () => { offStore(); offOffer(); };
}
