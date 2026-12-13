// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const store = new Map<string, unknown>();
vi.mock('../../../../../platform/storage/map-saves-db', () => ({
  readMapSaveMetas: async () => [...store].filter(([k]) => k.startsWith('meta:')).map(([, v]) => v),
  readMapSaveText: async (id: string) => store.get(`map:${id}`),
  writeMapSaveDb: async (id: string, meta: unknown, text?: string) => {
    store.set(`meta:${id}`, meta);
    if (text !== undefined) store.set(`map:${id}`, text);
  },
  removeMapSaveDb: async (id: string) => { store.delete(`meta:${id}`); store.delete(`map:${id}`); },
  deleteMapSavesDb: async () => { store.clear(); },
}));

import { MapSavesPanel } from '../../../../../ui/chrome/modals/export/MapSavesPanel';
import { getMapTemplate } from '../../../../../config/maps';
import { createGridState } from '../../../../../core/model/template';
import { TerrainType } from '../../../../../core/model/types';
import { I18nProvider } from '../../../../../i18n/context';
import { createDefaultRegistry } from '../../../../../rules';
import { useEditorStore } from '../../../../../state/store';
import { setTerrain } from '../../../../_support/map-state';
import { resetStore, setStoreState } from '../../../../_support/store';

const W = ({ children }: { children: ReactNode }) => <I18nProvider>{children}</I18nProvider>;

beforeEach(() => {
  resetStore(); store.clear();
  setStoreState({ locale: 'en' });
  const s = createGridState(getMapTemplate('hexia'));
  setTerrain(s, 90, 110, TerrainType.Mountain, 2);
  useEditorStore.getState().loadMap(s, createDefaultRegistry());
});

it('keeps a copy, opens it, marks the map being edited and closes', async () => {
  const onDone = vi.fn();
  render(<MapSavesPanel onDone={onDone} />, { wrapper: W });
  await screen.findByText('No saves yet.');
  fireEvent.click(screen.getByTestId('map-save-keep'));
  expect((await screen.findByTestId('map-save')).textContent).toContain('Save 1');
  expect(screen.queryByText('Editing')).toBeNull();
  await waitFor(() => expect((screen.getByTestId('map-save-open') as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByTestId('map-save-open'));
  await waitFor(() => expect(onDone).toHaveBeenCalled());
  const rows = screen.getAllByTestId('map-save').map((row) => row.textContent ?? '');
  expect(rows).toHaveLength(2);
  expect(rows.filter((text) => text.includes('Editing'))).toEqual([expect.stringContaining('Save 1')]);
});
