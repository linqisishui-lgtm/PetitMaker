// @vitest-environment jsdom
/** The heat map's switch: what it stores, the view it shows and the legend it brings. */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { I18nProvider } from '../../../../../i18n/context';
import { readPref } from '../../../../../platform/storage/prefs';
import { useEditorStore } from '../../../../../state/store';
import { LoadHeatRow } from '../../../../../ui/chrome/modals/load/LoadHeatRow';
import { resetStore } from '../../../../_support/store';

beforeEach(() => { localStorage.clear(); resetStore(); useEditorStore.setState({ locale: 'en', showLoadHeat: false, viewMode: '3d' }); });
afterEach(cleanup);

it('turns the heat map on in the 2D view with its legend, remembers it, and turns it off again', () => {
  render(<I18nProvider><LoadHeatRow /></I18nProvider>);
  expect(screen.queryByTestId('load-heat-legend')).toBeNull();
  fireEvent.click(screen.getByRole('switch'));
  expect(useEditorStore.getState()).toMatchObject({ showLoadHeat: true, viewMode: '2d' });
  expect(readPref('showLoadHeat')).toBe(true);
  expect(screen.getByTestId('load-heat-legend').textContent).toBe('0%–50%50%–75%75%–90%90%+');
  fireEvent.click(screen.getByRole('switch'));
  expect(readPref('showLoadHeat')).toBe(false);
  expect(screen.queryByTestId('load-heat-legend')).toBeNull();
});
