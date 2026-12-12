/** Remembers what the player lays by hand, for the shelf's 常用 tab and the road strips. */
import type { KernelEvents } from '../../core/commands/events';
import { armedPicksOf } from '../../state/editing/edit-mode';
import { laidOf, useShelfFavourites } from '../../state/shelf-favourites';
import { useEditorStore } from '../../state/store';

/** Listens for the armed items or road surface reaching the map. Returns its removal. */
export function watchLaidItems(): () => void {
  const bus = useEditorStore.getState().eventBus;
  const note = ({ added }: KernelEvents['objects-changed']): void => {
    const s = useEditorStore.getState();
    const armed = s.editMode.mode === 'object' ? armedPicksOf(s) : s.editMode.mode === 'road' ? [s.tileMaterial] : [];
    for (const id of laidOf(armed, added)) useShelfFavourites.getState().used(id);
  };
  bus.on('objects-changed', note);
  return () => bus.off('objects-changed', note);
}
