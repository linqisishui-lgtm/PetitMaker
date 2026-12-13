// @vitest-environment jsdom
/** The load heat map: its steps, the figure it writes, and which regions it draws. */
import '../../../_support/pixi-env';
import * as PIXI from 'pixi.js-legacy';
import { describe, expect, it } from 'vitest';
import { CHUNK_LOAD_LIMIT, CHUNK_SIZE } from '../../../../core/game/profile';
import { bumpObjectsVersion } from '../../../../core/model/grid-model';
import type { GridState, PlacedObject } from '../../../../core/model/types';
import { makeState } from '../../../_support/map-state';
import { HeatLayer } from '../../../../view/map2d/layers/heat-layer';
import { HEAT_STEPS, heatOf, heatPercent } from '../../../../view/shared/overlay/load-heat';

const tree = (id: string, x: number, y: number): PlacedObject => ({ id, catalogId: 'tree-apple', position: { x, y }, rotation: 0, elevation: 0 });
function add(state: GridState, ...added: PlacedObject[]): void {
  for (const o of added) state.objects.set(o.id, o);
  bumpObjectsVersion(state, { added });
}
const figures = (layer: HeatLayer) => layer.container.children.filter((c): c is PIXI.Text => c instanceof PIXI.Text);

describe('heat steps', () => {
  it('turns at half, three quarters and nine tenths of the limit, and deepens with the share', () => {
    const at = (share: number) => heatOf(share * CHUNK_LOAD_LIMIT);
    expect([0.1, 0.5, 0.75, 0.9, 1.3].map((s) => HEAT_STEPS.findIndex((h) => h.color === at(s).color))).toEqual([0, 1, 2, 3, 3]);
    expect(at(0.4).alpha).toBeGreaterThan(at(0.1).alpha);
    expect(at(1.3).alpha).toBe(at(1).alpha);
  });

  it('writes 100% only at the limit and at least 1% for a region holding anything', () => {
    expect([0, 0.001, 0.299, 0.9999, 1, 1.2].map(heatPercent)).toEqual(['0%', '1%', '29%', '99%', '100%', '120%']);
  });
});

describe('heat layer', () => {
  it('writes a figure in the middle of each region holding something, follows an edit and clears', () => {
    const state = makeState(CHUNK_SIZE * 2, CHUNK_SIZE);
    const layer = new HeatLayer();
    add(state, tree('a', 2, 2));
    expect(layer.draw(state)).toBe(true);
    expect(figures(layer)).toHaveLength(1);
    expect(layer.draw(state), 'nothing moved').toBe(false);
    add(state, tree('b', CHUNK_SIZE + 4, 4));
    expect(layer.draw(state)).toBe(true);
    const [a, b] = figures(layer);
    expect(b!.x).toBeGreaterThan(a!.x);
    expect(layer.draw(null)).toBe(true);
    expect(figures(layer)).toHaveLength(0);
  });
});
