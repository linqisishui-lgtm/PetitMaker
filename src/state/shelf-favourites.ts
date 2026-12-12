/**
 * The items and road surfaces the player hearted, and the ones they laid last, kept in this browser
 * apart from any map. The object shelf's 常用 tab holds both kinds of item, hearts first; the road
 * strips start with both kinds of surface.
 */
import { create } from 'zustand';
import type { CatalogItem, PlacedObject } from '../core/model/types';
import { isCoatingItem } from '../core/model/traits';
import { CATEGORY_BY_ID } from '../config/catalog/categories';
import { jsonObject, jsonPref, writeJsonPref } from '../platform/storage/prefs';
import { getCatalogItem } from './catalog';

/** How many of the last laid are kept, latest first. */
export const RECENT_MOST = { items: 12, roads: 6 } as const;

interface Kept {
  /** Catalog ids, the latest hearted last. */
  readonly hearts: readonly string[];
  readonly items: readonly string[];
  readonly roads: readonly string[];
}

interface ShelfFavourites extends Kept {
  toggleHeart(id: string): void;
  /** `id` was just laid by the player's own hand. */
  used(id: string): void;
}

const ids = (data: unknown): string[] =>
  (Array.isArray(data) ? [...new Set(data.filter((id): id is string => typeof id === 'string'))] : []);

function readKept(): Kept {
  const stored = jsonPref('shelfFavourites', jsonObject) ?? {};
  return {
    hearts: ids(stored.hearts),
    items: ids(stored.items).slice(0, RECENT_MOST.items),
    roads: ids(stored.roads).slice(0, RECENT_MOST.roads),
  };
}

export const useShelfFavourites = create<ShelfFavourites>((set, get) => {
  const keep = (change: Partial<Kept>) => {
    set(change);
    const { hearts, items, roads } = get();
    writeJsonPref('shelfFavourites', { hearts, items, roads });
  };
  return {
    ...readKept(),
    toggleHeart: (id) => {
      const { hearts } = get();
      keep({ hearts: hearts.includes(id) ? hearts.filter((h) => h !== id) : [...hearts, id] });
    },
    used: (id) => {
      const row = isCoatingItem(getCatalogItem(id)) ? 'roads' : 'items';
      const was = get()[row];
      // A stroke lays the same item many times over.
      if (was[0] === id) return;
      keep({ [row]: [id, ...was.filter((r) => r !== id)].slice(0, RECENT_MOST[row]) });
    },
  };
});

const shelved = (item: CatalogItem | undefined): item is CatalogItem => !!item && !!CATEGORY_BY_ID.get(item.category)?.placement;

/** The 常用 tab's row: the hearted items, then the last placed ones. An id the catalog has since
 *  dropped, or a road, is left out. */
export function oftenItems({ hearts, items }: Pick<Kept, 'hearts' | 'items'> = useShelfFavourites.getState()): CatalogItem[] {
  return [...new Set([...hearts, ...items])].map((id) => getCatalogItem(id)).filter(shelved);
}

/** `roads` with the hearted ones first and the last laid after them, the rest as they stood. */
export function oftenFirst<T extends { id: string }>(roads: readonly T[], kept: Pick<Kept, 'hearts' | 'roads'> = useShelfFavourites.getState()): T[] {
  const first = [...new Set([...kept.hearts, ...kept.roads])];
  const front = first.flatMap((id) => roads.filter((road) => road.id === id));
  return [...front, ...roads.filter((road) => !first.includes(road.id))];
}

/** Which of `armed` the map change that `added` these objects laid: the player's own choice, where a
 *  generator or an opened map lays what nobody armed. */
export function laidOf(armed: readonly string[], added: readonly PlacedObject[] | undefined): string[] {
  return added ? armed.filter((id) => added.some((o) => o.catalogId === id)) : [];
}
