// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BuildChecklist } from '../../../../../ui/chrome/modals/export/BuildChecklist';
import { I18nProvider } from '../../../../../i18n/context';
import { createDefaultRegistry } from '../../../../../rules';
import { createExecutor } from '../../../../../state/executor';
import { useBuildProgress } from '../../../../../state/build-progress';
import { TerrainType } from '../../../../../core/model/types';
import { makeState, setTerrain } from '../../../../_support/map-state';
import { resetStore, setStoreState } from '../../../../_support/store';

const W = ({ children }: { children: ReactNode }) => <I18nProvider>{children}</I18nProvider>;

beforeEach(() => { resetStore(); localStorage.clear(); useBuildProgress.setState({ planets: {} }); });

function map() {
  const s = makeState(8, 8);
  setTerrain(s, 2, 2, TerrainType.Mountain, 1);
  return s;
}

describe('build checklist ticks', () => {
  it('ticks a line of the live map, counts it, and clears after asking', async () => {
    const s = map();
    setStoreState({ gridState: s, commandExecutor: createExecutor(s, createDefaultRegistry()), locale: 'en' });
    render(<BuildChecklist />, { wrapper: W });
    const line = screen.getAllByRole('checkbox')[0]!;
    expect(line.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(line);
    expect(screen.getAllByRole('checkbox')[0]!.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('checklist-progress').textContent).toContain('1 of 1 built');
    fireEvent.click(screen.getByTestId('checklist-clear-ticks'));
    const confirm = (await screen.findAllByRole('button', { name: 'Clear ticks' })).at(-1)!;
    expect(useBuildProgress.getState().planets).not.toEqual({});
    fireEvent.click(confirm);
    expect(useBuildProgress.getState().planets).toEqual({});
  });

  it('offers no ticks on a still', () => {
    render(<BuildChecklist subject={map()} />, { wrapper: W });
    expect(screen.queryAllByRole('checkbox')).toEqual([]);
    expect(screen.queryByTestId('checklist-progress')).toBeNull();
  });
});
