/**
 * What the player has already built in the game, ticked off the build checklist. Kept in this browser
 * apart from the map, one set per map (`state/map-id.ts`), so a save file carries none of it.
 *
 * A tick remembers how many were standing when it was made: a map that later asks for more of an
 * item shows it undone again, with what is left to build.
 */
import { create } from 'zustand';
import { jsonObject, jsonPref, writeJsonPref } from '../platform/storage/prefs';
import type { BuildChecklist, ChecklistLayer } from './build-checklist';

/** Built counts by tick key: a catalog id, or a terrain layer's `layerTickKey`. */
type Built = Readonly<Record<string, number>>;

interface BuildProgress {
  /** By map id; a set made before maps had ids stands under its planet's until a map adopts it. */
  readonly planets: Readonly<Record<string, Built>>;
  /** Ticks `key` off at `count`, or takes the tick away when `count` are already built. */
  toggle(planet: string, key: string, count: number): void;
  clear(planet: string): void;
  /** Gives map `to` the ticks of `from` as well. */
  copy(from: string, to: string): void;
  /** Moves the ticks under `from` to map `to`, unless that map has its own. */
  adopt(from: string, to: string): void;
}

const NOTHING: Built = {};

export const layerTickKey = (layer: number): string => `layer:${layer}`;
/** A layer's size as a tick counts it. */
export const layerTickCount = (layer: ChecklistLayer): number => layer.blocks + layer.water;

function readBuilt(data: unknown): Built {
  return Object.fromEntries(Object.entries(jsonObject(data) ?? {})
    .filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1]) && entry[1] > 0));
}

function readPlanets(): Record<string, Built> {
  const stored = jsonPref('buildProgress', jsonObject) ?? {};
  return Object.fromEntries(Object.entries(stored).map(([planet, built]) => [planet, readBuilt(built)]));
}

export const useBuildProgress = create<BuildProgress>((set, get) => {
  const keep = (planet: string, built: Built) => {
    const { [planet]: _, ...others } = get().planets;
    const planets = Object.keys(built).length > 0 ? { ...others, [planet]: built } : others;
    set({ planets });
    writeJsonPref('buildProgress', planets);
  };
  return {
    planets: readPlanets(),
    toggle: (planet, key, count) => {
      const built = builtOn(get(), planet);
      const { [key]: before = 0, ...others } = built;
      keep(planet, before >= count ? others : { ...built, [key]: count });
    },
    clear: (planet) => keep(planet, NOTHING),
    copy: (from, to) => keep(to, builtOn(get(), from)),
    adopt: (from, to) => {
      const built = builtOn(get(), from);
      if (built === NOTHING || builtOn(get(), to) !== NOTHING) return;
      keep(to, built);
      keep(from, NOTHING);
    },
  };
});

export function builtOn(progress: Pick<BuildProgress, 'planets'>, planet: string): Built {
  return Object.prototype.hasOwnProperty.call(progress.planets, planet) ? progress.planets[planet]! : NOTHING;
}

/** How many of the list's lines are built, of all a player can tick: the fixed buildings come with
 *  the planet and are not counted. */
export function checklistProgress(list: BuildChecklist, built: Built): { done: number; total: number } {
  const lines: [string, number][] = [
    ...[...list.groups.flatMap((g) => g.items), ...list.roads].map((i): [string, number] => [i.catalogId, i.count]),
    ...list.layers.map((l): [string, number] => [layerTickKey(l.layer), layerTickCount(l)]),
  ];
  return { done: lines.filter(([key, count]) => (built[key] ?? 0) >= count).length, total: lines.length };
}
