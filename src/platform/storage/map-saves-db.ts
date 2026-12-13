/**
 * The kept maps in IndexedDB: for each, a small record the list reads (`meta:<id>`) and its save
 * file's text (`map:<id>`), written in one transaction so neither stands without the other. Values
 * come back as they were handed in; `io/storage/map-saves.ts` admits what it reads. Every operation
 * rejects when the store is unavailable, so a map is never reported kept when it was not.
 */
import { BROWSER_DATABASES } from './prefs';
import { idbStore } from './idb-store';

const STORE = 'v';
const META = 'meta:';
const MAP = 'map:';
const db = idbStore(BROWSER_DATABASES.mapSaves, STORE, 4000);

function read(work: (store: IDBObjectStore) => IDBRequest): Promise<unknown> {
  return db.run<unknown>((idb, done, fail) => {
    const req = work(idb.transaction(STORE, 'readonly').objectStore(STORE));
    req.onsuccess = () => done(req.result);
    req.onerror = fail;
  });
}

function commit(work: (store: IDBObjectStore) => void): Promise<void> {
  return db.run<void>((idb, done, fail) => {
    const tx = idb.transaction(STORE, 'readwrite');
    work(tx.objectStore(STORE));
    tx.oncomplete = () => done();
    tx.onerror = tx.onabort = fail;
  });
}

/** Every kept map's record, in no particular order. */
export const readMapSaveMetas = async (): Promise<unknown[]> =>
  await read((store) => store.getAll(IDBKeyRange.bound(META, `${META}￿`))) as unknown[];

/** The save text of map `id`, undefined where none is kept. */
export const readMapSaveText = (id: string): Promise<unknown> => read((store) => store.get(MAP + id));

/** Writes the record of `id`, and its save text where given. */
export const writeMapSaveDb = (id: string, meta: unknown, text?: string): Promise<void> => commit((store) => {
  store.put(meta, META + id);
  if (text !== undefined) store.put(text, MAP + id);
});

export const removeMapSaveDb = (id: string): Promise<void> => commit((store) => {
  store.delete(META + id);
  store.delete(MAP + id);
});

/** Deletes the database, resolving on completion, failure or the deadline. */
export const deleteMapSavesDb = (): Promise<void> => db.remove();
