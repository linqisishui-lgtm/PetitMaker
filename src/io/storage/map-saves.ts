/**
 * The maps kept in this browser beside the one being edited: the list the saves page shows, and the
 * reads and writes behind it. A kept map is an ordinary save file's text, read back through the same
 * parse and migration as a file, so a save kept by an older build still opens. Writes reject when
 * the browser did not take them.
 */
import { create } from 'zustand';
import type { GridState } from '../../core/model/types';
import type { PersistedCamera } from '../save/format';
import { deleteMapSavesDb, readMapSaveMetas, readMapSaveText, removeMapSaveDb, writeMapSaveDb } from '../../platform/storage/map-saves-db';
import { jsonObject } from '../../platform/storage/prefs';
import { keepStorage } from '../../platform/storage/keep';
import { bindMapId } from '../../state/map-id';
import { loadParsedSave } from '../import/open-save';
import { readParsedSaveCamera } from '../save/camera';
import { serialize } from '../save/json-codec';
import { parseSave } from '../save/parse';

export const MAP_SAVE_NAME_MAX = 40;

export interface MapSave {
  readonly id: string;
  readonly name: string;
  /** The planet's shown name when the map was last written. */
  readonly planet: string;
  readonly objects: number;
  readonly createdAt: number;
  readonly savedAt: number;
}

interface MapSaves {
  /** The kept maps, the newest made first; null until the first read. */
  readonly list: readonly MapSave[] | null;
}

export const useMapSaves = create<MapSaves>(() => ({ list: null }));

function admit(value: unknown): MapSave | null {
  const m = jsonObject(value);
  if (!m || typeof m.id !== 'string' || typeof m.name !== 'string') return null;
  const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return {
    id: m.id, name: m.name, planet: typeof m.planet === 'string' ? m.planet : '',
    objects: count(m.objects), createdAt: count(m.createdAt), savedAt: count(m.savedAt),
  };
}

const publish = (list: readonly MapSave[]): void =>
  useMapSaves.setState({ list: [...list].sort((a, b) => b.createdAt - a.createdAt) });

let reading: Promise<void> | null = null;

/** Reads the list once; a failed read is tried again by the next caller. */
export function readMapSaves(): Promise<void> {
  reading ??= readMapSaveMetas().then(
    (metas) => publish(metas.map(admit).filter((m): m is MapSave => m !== null)),
    (err: unknown) => { reading = null; throw err; },
  );
  return reading;
}

const others = (id: string): MapSave[] => (useMapSaves.getState().list ?? []).filter((m) => m.id !== id);

export const mapSaveOf = (id: string): MapSave | undefined => useMapSaves.getState().list?.find((m) => m.id === id);

/** What a write says about a map beside the map itself. */
interface MapSaveFacts { planet: string; camera?: PersistedCamera }

/** Keeps `text`, the map `id`, under the name it already has or else `name`. */
async function write(id: string, name: string, planet: string, objects: number, text: string): Promise<MapSave> {
  await readMapSaves();
  const now = Date.now();
  const was = mapSaveOf(id);
  const meta: MapSave = { id, name: was?.name ?? name, planet, objects, createdAt: was?.createdAt ?? now, savedAt: now };
  await writeMapSaveDb(id, meta, text);
  publish([...others(id), meta]);
  keepStorage();
  return meta;
}

/** Keeps `state` as the map `id`. The map is written out before this returns, so an edit made while
 *  the store is busy is not half in it. */
export function writeMapSave(id: string, name: string, state: GridState, { planet, camera }: MapSaveFacts): Promise<MapSave> {
  const objects = [...state.objects.values()].filter((o) => !o.locked).length;
  return write(id, name, planet, objects, serialize(state, camera));
}

export async function renameMapSave(id: string, name: string): Promise<void> {
  const was = mapSaveOf(id);
  const trimmed = name.trim().slice(0, MAP_SAVE_NAME_MAX);
  if (!was || !trimmed || trimmed === was.name) return;
  const meta = { ...was, name: trimmed };
  await writeMapSaveDb(id, meta);
  publish([...others(id), meta]);
}

export async function removeMapSave(id: string): Promise<void> {
  await removeMapSaveDb(id);
  publish(others(id));
}

/** Map `id` decoded, with its save text as kept; throws where it is missing or unreadable. */
export async function openMapSave(id: string): Promise<{ state: GridState; camera?: PersistedCamera; text: string } & Pick<ReturnType<typeof loadParsedSave>, 'cleared'>> {
  const text = await readMapSaveText(id);
  if (typeof text !== 'string') throw new Error('No such kept map.');
  const parsed = parseSave(JSON.parse(text));
  const { state, cleared } = loadParsedSave(parsed);
  bindMapId(state, id);
  const camera = readParsedSaveCamera(parsed.raw as Parameters<typeof readParsedSaveCamera>[0]);
  return { state, cleared, text, ...(camera ? { camera } : {}) };
}

export async function wipeMapSaves(): Promise<void> {
  await deleteMapSavesDb();
  reading = null;
  useMapSaves.setState({ list: null });
}
