// @vitest-environment jsdom
/** The 常用 tab and the hearts on the live shelf and the road strip, and what a placement adds to them. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MotionConfig } from 'framer-motion';
import { ItemCategory } from '../../../../../config/catalog/categories';
import type { PlacedObject } from '../../../../../core/model/types';
import { watchLaidItems } from '../../../../../editor/editing/shelf-favourites';
import { I18nProvider } from '../../../../../i18n/context';
import { translations } from '../../../../../i18n/translations';
import { getCatalogByCategory, getRoadMaterials } from '../../../../../state/catalog';
import { useShelfFavourites } from '../../../../../state/shelf-favourites';
import { useEditorStore } from '../../../../../state/store';
import { ScaleProvider } from '../../../../../ui/design/scale';
import { RoadStyles } from '../../../../../ui/shell/bars/terrain/RoadStyles';
import { ModeBar } from '../../../../../ui/shell/controls/ModeBar';
import { resetStore } from '../../../../_support/store';

const en = (key: string): string => translations.en[key]!;
const s = () => useEditorStore.getState();
const tree = getCatalogByCategory(ItemCategory.Tree)[4]!;
const tabs = () => screen.getAllByRole('tab').map((tab) => tab.textContent);
const arm = (itemId: string | null) => act(() => { s().setEditMode({ mode: 'object', arm: itemId ? { kind: 'item', itemId } : { kind: 'none' } }); });
const show = (what: JSX.Element) => render(
  <MotionConfig reducedMotion="always"><I18nProvider><ScaleProvider value={0.5}>{what}</ScaleProvider></I18nProvider></MotionConfig>,
);

beforeEach(() => {
  localStorage.clear();
  resetStore();
  useShelfFavourites.setState({ hearts: [], items: [], roads: [] });
  useEditorStore.setState({ locale: 'en' });
});
afterEach(cleanup);

describe('hearts on the shelf', () => {
  it('a hearted card brings the tab out first and stands in it, and the shelf then opens on it', () => {
    arm(null);
    show(<ModeBar mode="object" surface={null} />);
    expect(tabs()[0]).toBe(en('shelf.tab_all'));
    expect(screen.queryByTestId('shell-item-heart')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: en('shelf.tab_tree') }));
    arm(tree.id);
    fireEvent.click(screen.getByTestId('shell-item-heart'));
    expect(screen.getByTestId('shell-item-heart').getAttribute('aria-pressed')).toBe('true');
    expect(tabs()[0]).toBe(en('shelf.tab_often'));
    cleanup();
    arm(null);
    show(<ModeBar mode="object" surface={null} />);
    expect(screen.getByRole('tab', { name: en('shelf.tab_often') }).getAttribute('aria-selected')).toBe('true');
    expect([...document.querySelectorAll('[data-catalog-id]')].map((el) => el.getAttribute('data-catalog-id'))).toEqual([tree.id]);
    expect(screen.getByTestId('shell-item-hearted')).toBeTruthy();
  });

  it('an armed item reaching the map is remembered, and nothing a generator lays is', () => {
    const stop = watchLaidItems();
    const lay = (catalogId: string) => s().eventBus.emit('objects-changed', { added: [{ catalogId }] as PlacedObject[] });
    arm(tree.id);
    lay(getCatalogByCategory(ItemCategory.Flora)[0]!.id);
    expect(useShelfFavourites.getState().items).toEqual([]);
    lay(tree.id);
    expect(useShelfFavourites.getState().items).toEqual([tree.id]);
    act(() => { s().setEditMode({ mode: 'generate' }); });
    lay(getCatalogByCategory(ItemCategory.Flora)[0]!.id);
    stop();
    expect(useShelfFavourites.getState().items).toEqual([tree.id]);
  });
});

describe('hearts on the road strip', () => {
  it('hearts the surface in hand, which starts the strip the next time it opens', () => {
    const road = getRoadMaterials()[9]!;
    act(() => s().setTileMaterial(road.id));
    show(<RoadStyles />);
    const strip = () => within(screen.getByRole('group')).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    const before = strip();
    fireEvent.click(within(screen.getByTestId('shell-road-heart')).getByRole('button'));
    expect(strip()).toEqual(before);
    cleanup();
    show(<RoadStyles />);
    expect(strip()[0]).toBe(road.name.en);
    expect(strip()).toHaveLength(before.length);
  });
});
