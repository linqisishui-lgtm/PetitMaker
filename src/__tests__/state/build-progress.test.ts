// @vitest-environment jsdom
/** Build ticks: what counts as built, kept per planet, and what the stored record may hold. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BuildChecklist } from '../../state/build-checklist';
import { builtOn, checklistProgress, layerTickKey, useBuildProgress } from '../../state/build-progress';
import { PREFS } from '../../platform/storage/prefs';

const name = { en: 'x', zh: 'x' };
const list = {
  groups: [{ category: 'tree', total: 5, items: [{ catalogId: 'tree-a', name, count: 5 }] }],
  roads: [{ catalogId: 'road-a', name, count: 12 }], roadTotal: 12,
  layers: [{ layer: 1, blocks: 8, water: 2 }],
  placedTotal: 5, objectTotal: 18, landmarks: [{ catalogId: 'plaza', name, count: 1 }], landmarkTotal: 1, unresolved: 0,
} as unknown as BuildChecklist;
const progress = (planet: string) => checklistProgress(list, builtOn(useBuildProgress.getState(), planet));

beforeEach(() => { localStorage.clear(); useBuildProgress.setState({ planets: {} }); });

describe('build progress', () => {
  it('counts every line a player builds and none of the fixed buildings', () => {
    expect(progress('a')).toEqual({ done: 0, total: 3 });
    useBuildProgress.getState().toggle('a', 'tree-a', 5);
    useBuildProgress.getState().toggle('a', layerTickKey(1), 10);
    expect(progress('a')).toEqual({ done: 2, total: 3 });
  });

  it('takes a tick away on the second press and keeps planets apart', () => {
    const { toggle, clear } = useBuildProgress.getState();
    toggle('a', 'tree-a', 5);
    toggle('b', 'tree-a', 5);
    toggle('a', 'tree-a', 5);
    expect(progress('a').done).toBe(0);
    expect(progress('b').done).toBe(1);
    clear('b');
    expect(useBuildProgress.getState().planets).toEqual({});
  });

  it('shows an item undone again once the map asks for more of it', () => {
    const { toggle } = useBuildProgress.getState();
    toggle('a', 'tree-a', 3);
    expect(progress('a').done).toBe(0);
    toggle('a', 'tree-a', 5);
    expect(progress('a').done).toBe(1);
  });

  it('survives a reload and drops what it cannot read', async () => {
    useBuildProgress.getState().toggle('a', 'tree-a', 5);
    const stored = JSON.parse(localStorage.getItem(PREFS.buildProgress.key)!) as Record<string, unknown>;
    localStorage.setItem(PREFS.buildProgress.key, JSON.stringify({ ...stored, b: { bad: 'x', low: -1 }, c: 4 }));
    vi.resetModules();
    const fresh = await import('../../state/build-progress');
    expect(fresh.useBuildProgress.getState().planets).toEqual({ a: { 'tree-a': 5 }, b: {}, c: {} });
  });
});
