/**
 * The load heat map: every region that holds something filled by how full it is
 * (`shared/overlay/load-heat.ts`), its share of the limit written in its middle. It stands in the
 * overlay layer, which no capture bakes, so an exported picture never carries it.
 */
import * as PIXI from 'pixi.js-legacy';
import { APP_FONT_FAMILY } from '../../../assets/fonts/family';
import { mapChunkAxes } from '../../../core/grid/map-chunks';
import type { GridState } from '../../../core/model/types';
import { allChunkLoads, getMapStats } from '../../../state/map-stats';
import { heatOf, heatPercent } from '../../shared/overlay/load-heat';
import { TILE_SIZE } from '../geometry/world';

/** The figure's raster size and its height on the map, in cells of a region's 16. */
const FIGURE = { raster: 96, cells: 3.4 } as const;
/** The gap between two regions' fills, in cells. */
const GAP_CELLS = 0.25;

export class HeatLayer {
  readonly container = new PIXI.Container();
  private readonly fills = new PIXI.Graphics();
  private readonly figures = new Map<string, PIXI.Text>();
  /** What the last draw showed, so an edit that moves no figure draws nothing. */
  private drawn = '';

  constructor() {
    this.container.addChild(this.fills);
  }

  /** Draws `state`'s regions, or with null none. Whether anything changed. */
  draw(state: GridState | null): boolean {
    const regions = state ? allChunkLoads(getMapStats(state), state.template).filter((r) => r.value > 0) : [];
    const origin = state?.template.chunkGrid?.origin;
    const key = `${origin?.x ?? 0},${origin?.y ?? 0}|${regions.map((r) => `${r.name}:${r.value}`).join('|')}`;
    if (key === this.drawn) return false;
    this.drawn = key;
    this.fills.clear();
    const kept = new Set(regions.map((r) => r.name));
    for (const [name, text] of this.figures) if (!kept.has(name)) { text.destroy(); this.figures.delete(name); }
    if (!state) return true;
    const { columns, rows } = mapChunkAxes(state.template);
    for (const region of regions) {
      const column = columns[region.cx]!, row = rows[region.cy]!;
      const { share, color, alpha } = heatOf(region.value);
      this.fills.beginFill(PIXI.utils.string2hex(color), alpha);
      this.fills.drawRect((column.start + GAP_CELLS / 2) * TILE_SIZE, (row.start + GAP_CELLS / 2) * TILE_SIZE,
        (column.end - column.start - GAP_CELLS) * TILE_SIZE, (row.end - row.start - GAP_CELLS) * TILE_SIZE);
      this.fills.endFill();
      const text = this.figure(region.name);
      text.text = heatPercent(share);
      text.position.set(column.center * TILE_SIZE, row.center * TILE_SIZE);
    }
    return true;
  }

  private figure(name: string): PIXI.Text {
    const had = this.figures.get(name);
    if (had) return had;
    const text = new PIXI.Text('', {
      fontSize: FIGURE.raster, fontFamily: APP_FONT_FAMILY, fontWeight: 'bold', fill: 0xffffff, stroke: 0x3a3227, strokeThickness: FIGURE.raster / 6, lineJoin: 'round',
    });
    text.anchor.set(0.5);
    text.scale.set((FIGURE.cells * TILE_SIZE) / FIGURE.raster);
    this.figures.set(name, text);
    this.container.addChild(text);
    return text;
  }
}
