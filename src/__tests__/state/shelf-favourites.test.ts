// @vitest-environment jsdom
/** Hearts and the last laid: what is kept, how the 常用 tab and a road strip order it. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemCategory } from '../../config/catalog/categories';
import type { PlacedObject } from '../../core/model/types';
import { PREFS } from '../../platform/storage/prefs';
import { getCatalogByCategory, getRoadMaterials } from '../../state/catalog';
import { objectShelfView, openingTab, tabHolds, tabItems } from '../../state/object-shelf-view';
import { laidOf, oftenFirst, oftenItems, RECENT_MOST, useShelfFavourites } from '../../state/shelf-favourites';

const trees = getCatalogByCategory(ItemCategory.Tree).map((i) => i.id);
const flowers = getCatalogByCategory(ItemCategory.Flora).map((i) => i.id);
const roads = getRoadMaterials();
const { toggleHeart, used } = useShelfFavourites.getState();
const often = () => oftenItems().map((i) => i.id);

beforeEach(() => { localStorage.clear(); useShelfFavourites.setState({ hearts: [], items: [], roads: [] }); });

describe('shelf favourites', () => {
  it('holds the hearted items, then the last placed, each once and no road', () => {
    used(trees[0]!);
    used(flowers[0]!);
    used(roads[3]!.id);
    toggleHeart(trees[1]!);
    toggleHeart(trees[0]!);
    toggleHeart(roads[5]!.id);
    expect(often()).toEqual([trees[1], trees[0], flowers[0]]);
    toggleHeart(trees[1]!);
    expect(often()).toEqual([trees[0], flowers[0]]);
  });

  it('keeps only the latest, and writes nothing for the same item again', () => {
    for (const id of flowers.slice(0, RECENT_MOST.items + 3)) used(id);
    expect(useShelfFavourites.getState().items).toHaveLength(RECENT_MOST.items);
    const before = useShelfFavourites.getState().items;
    used(before[0]!);
    expect(useShelfFavourites.getState().items).toBe(before);
  });

  it('starts a road strip with the hearted and the last laid, losing none', () => {
    toggleHeart(roads[7]!.id);
    used(roads[4]!.id);
    const row = oftenFirst(roads);
    expect(row.slice(0, 3)).toEqual([roads[7], roads[4], roads[0]]);
    expect(row).toHaveLength(roads.length);
  });

  it('counts only what the player armed as laid', () => {
    const added = [{ catalogId: trees[0] }, { catalogId: trees[1] }] as PlacedObject[];
    expect(laidOf([trees[1]!, flowers[0]!], added)).toEqual([trees[1]]);
    expect(laidOf([trees[1]!], undefined)).toEqual([]);
  });

  it('opens the shelf on it only while it holds something, and all items stay in All', () => {
    const none = { itemId: null, macro: null };
    const all = tabItems('all').length;
    expect(openingTab(none, () => null, 'often')).toBe('all');
    toggleHeart(trees[0]!);
    expect(openingTab(none, () => null, 'often')).toBe('often');
    expect(tabHolds('often', trees[0]!)).toBe(true);
    expect(tabHolds('often', trees[1]!)).toBe(false);
    expect(openingTab({ itemId: trees[1]!, macro: null }, () => null, 'often')).toBe(ItemCategory.Tree);
    expect(tabItems('all')).toHaveLength(all);
    const view = (shows: boolean) => objectShelfView({ query: '', tab: 'often', all: tabItems('often'), chooser: false, sourced: false, patchOf: () => null, often: shows });
    expect(view(true).tabs[0]!.id).toBe('often');
    expect(view(false).tabs[0]!.id).toBe('all');
  });

  it('reads back what it stored and drops what it cannot', async () => {
    toggleHeart(trees[0]!);
    vi.resetModules();
    expect((await import('../../state/shelf-favourites')).useShelfFavourites.getState().hearts).toEqual([trees[0]]);
    localStorage.setItem(PREFS.shelfFavourites.key, JSON.stringify({ hearts: [3, 'gone', 'gone'], items: 'x' }));
    vi.resetModules();
    const again = await import('../../state/shelf-favourites');
    expect(again.useShelfFavourites.getState()).toMatchObject({ hearts: ['gone'], items: [], roads: [] });
    expect(again.oftenItems()).toEqual([]);
  });
});
