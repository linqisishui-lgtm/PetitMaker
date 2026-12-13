// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, unknown>();
const full = { on: false };
vi.mock('../../../platform/storage/map-saves-db', () => ({
  readMapSaveMetas: async () => [...store].filter(([k]) => k.startsWith('meta:')).map(([, v]) => v),
  readMapSaveText: async (id: string) => store.get(`map:${id}`),
  writeMapSaveDb: async (id: string, meta: unknown, text?: string) => {
    if (full.on) throw new Error('full');
    store.set(`meta:${id}`, meta);
    if (text !== undefined) store.set(`map:${id}`, text);
  },
  removeMapSaveDb: async (id: string) => { store.delete(`meta:${id}`); store.delete(`map:${id}`); },
  deleteMapSavesDb: async () => { store.clear(); },
}));

import { deleteSave, keepCopy, switchToSave, watchKeptMaps } from '../../../editor/session/map-saves';
import { createAutosave, readRestorableAutosave } from '../../../io/storage/autosave';
import { renameMapSave, useMapSaves, wipeMapSaves } from '../../../io/storage/map-saves';
import { TerrainType } from '../../../core/model/types';
import { createGridState } from '../../../core/model/template';
import { getMapTemplate } from '../../../config/maps';
import { mapIdOf } from '../../../state/map-id';
import { builtOn, useBuildProgress } from '../../../state/build-progress';
import { useEditorStore } from '../../../state/store';
import { createDefaultRegistry } from '../../../rules';
import { setTerrain } from '../../_support/map-state';
import { decodeRecord } from '../../../io/storage/record-codec';
import { resetStore } from '../../_support/store';

const live = () => useEditorStore.getState().gridState!;
const names = () => (useMapSaves.getState().list ?? []).map((m) => m.name);
const progress = () => useBuildProgress.getState();

/** Raises one inland cell clear of the landmarks, a different one for each `n`, behind the rules:
 *  these maps only need telling apart. */
function raise(n: number): { x: number; y: number } {
  const at = { x: 90 + n * 4, y: 110 };
  setTerrain(live(), at.x, at.y, TerrainType.Mountain, 2);
  live().cellsVersion += 1;
  return at;
}
const raised = (at: { x: number; y: number }) => live().cells[at.y]![at.x]!.terrain?.elevation === 2;
const open = () => useEditorStore.getState().loadMap(createGridState(getMapTemplate('hexia')), createDefaultRegistry());

let stop = () => {};
beforeEach(async () => {
  resetStore(); localStorage.clear(); full.on = false;
  await wipeMapSaves();
  useBuildProgress.setState({ planets: {} });
  open();
  stop = watchKeptMaps();
});
afterEach(() => stop());

describe('kept maps', () => {
  it('keeps a copy that stands still, and switching there and back keeps both maps', async () => {
    const first = raise(0);
    const copy = (await keepCopy())!;
    const second = raise(1);
    expect(await switchToSave(copy.id)).toBe(true);
    expect([raised(first), raised(second)]).toEqual([true, false]);
    expect(names()).toHaveLength(2);
    const other = useMapSaves.getState().list!.find((m) => m.id !== copy.id)!;
    expect(await switchToSave(other.id)).toBe(true);
    expect([raised(first), raised(second)]).toEqual([true, true]);
    expect(names()).toHaveLength(2);
  });

  it('goes nowhere when the live map could not be kept', async () => {
    raise(0);
    const copy = (await keepCopy())!;
    const before = live();
    full.on = true;
    expect(await switchToSave(copy.id)).toBe(false);
    expect(live()).toBe(before);
  });

  it('ticks follow the map they were made on', async () => {
    raise(0);
    progress().toggle(mapIdOf(live()), 'tree', 2);
    const copy = (await keepCopy())!;
    const was = mapIdOf(live());
    progress().toggle(was, 'lamp', 1);
    await switchToSave(copy.id);
    expect(builtOn(progress(), mapIdOf(live()))).toEqual({ tree: 2 });
    expect(builtOn(progress(), was)).toEqual({ tree: 2, lamp: 1 });
  });

  it('writes a kept map once more as another map replaces it', async () => {
    raise(0);
    const copy = (await keepCopy())!;
    await switchToSave(copy.id);
    const late = raise(1);
    open();
    await switchToSave(copy.id);
    expect(raised(late)).toBe(true);
  });

  it('renames and deletes, but never deletes the live map', async () => {
    raise(0);
    const copy = (await keepCopy())!;
    await renameMapSave(copy.id, '  海边版  ');
    expect(names()).toEqual(['海边版']);
    await switchToSave(copy.id);
    await deleteSave(copy.id);
    expect(names()).toContain('海边版');
    const other = useMapSaves.getState().list!.find((m) => m.id !== copy.id)!;
    await deleteSave(other.id);
    expect(names()).toEqual(['海边版']);
  });
});

describe('the autosave and the map id', () => {
  const autosave = createAutosave({ camera: () => undefined, history: () => undefined });
  const save = () => { autosave.schedule(live()); autosave.flush(); };

  it('brings a map back as the same map', () => {
    raise(0);
    save();
    const restored = readRestorableAutosave()!;
    expect(restored.state).not.toBe(live());
    expect(mapIdOf(restored.state)).toBe(mapIdOf(live()));
  });

  it('opens an autosave from before maps had ids, which takes over the ticks of its planet', () => {
    const at = raise(0);
    save();
    const { mapId: _id, ...old } = JSON.parse(decodeRecord(localStorage.getItem('petit-planet-autosave')!)) as Record<string, unknown>;
    localStorage.setItem('petit-planet-autosave', JSON.stringify(old));
    open();
    const planet = live().template.id;
    useBuildProgress.setState({ planets: { [planet]: { tree: 2 } } });
    const restored = readRestorableAutosave()!;
    useEditorStore.getState().loadMap(restored.state, createDefaultRegistry());
    expect(raised(at)).toBe(true);
    expect(progress().planets).toEqual({ [mapIdOf(live())]: { tree: 2 } });
  });
});
