/*
 * Ticks on the build checklist: each line is a checkbox the player presses once it stands in the
 * game (`state/build-progress.ts`). Outside `ChecklistTicks` the lines draw as plain rows, which is
 * what the blueprint window and the Help figures show.
 */
import { createContext, useContext, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useT } from '../../../../i18n/context';
import type { BuildChecklist } from '../../../../state/build-checklist';
import { builtOn, checklistProgress, useBuildProgress } from '../../../../state/build-progress';
import { radii } from '../../../design/styles';
import { roleFont } from '../../../design/text-weight';
import { skin } from '../../../design/window-skin';
import { ActionButton } from '../../../primitives/ActionButton';
import { ControlConfirm } from '../../../primitives/ControlConfirm';
import { CheckIcon } from '../../../primitives/line-glyphs';
import { Pill } from '../../../primitives/Pill';

/** The map (`state/map-id.ts`) whose ticks the lines below read; null draws them without ticks. */
const TickPlanet = createContext<string | null>(null);

export function ChecklistTicks({ planet, children }: { planet: string | null; children: ReactNode }) {
  return <TickPlanet.Provider value={planet}>{children}</TickPlanet.Provider>;
}

const BOX_PX = 20;
const box: CSSProperties = {
  width: BOX_PX, height: BOX_PX, flex: 'none', boxSizing: 'border-box', borderRadius: radii.sm,
  display: 'flex', alignItems: 'center', justifyContent: 'center', color: skin.onDark,
};
const pressable: CSSProperties = { border: 'none', background: 'transparent', padding: '4px 0', margin: 0, textAlign: 'start', font: 'inherit', color: 'inherit' };
const leftText: CSSProperties = { ...roleFont('small'), color: skin.muted, fontVariantNumeric: 'tabular-nums', flex: 'none' };

/** One line of the list, drawn in `style`: a checkbox under `ChecklistTicks`, a plain row elsewhere. */
export function TickLine({ tickKey, count, style, testId, children }: {
  tickKey?: string; count?: number; style: CSSProperties; testId?: string; children: ReactNode;
}) {
  const planet = useContext(TickPlanet);
  const built = useBuildProgress((s) => (planet === null || tickKey === undefined ? 0 : builtOn(s, planet)[tickKey] ?? 0));
  const toggle = useBuildProgress((s) => s.toggle);
  if (planet === null || tickKey === undefined || count === undefined) return <div style={style} data-testid={testId}>{children}</div>;

  const done = built >= count;
  return (
    <ActionButton interaction="row" role="checkbox" aria-checked={done} data-testid={testId} onClick={() => toggle(planet, tickKey, count)}
      style={{ ...pressable, ...style, alignItems: 'center' }}>
      <span aria-hidden style={{ ...box, background: done ? skin.ink : 'transparent', border: `2px solid ${done ? skin.ink : skin.muted}` }}>
        {done && <CheckIcon size={14} />}
      </span>
      <span style={{ ...style, padding: 0, background: 'transparent', flex: '1 1 auto', opacity: done ? 0.5 : 1 }}>{children}</span>
      {built > 0 && !done && <span style={leftText}>+{count - built}</span>}
    </ActionButton>
  );
}

const barRow: CSSProperties = { display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 auto', minWidth: 0 };
const barLabel: CSSProperties = { ...roleFont('label'), color: skin.ink, fontVariantNumeric: 'tabular-nums', flex: 'none' };
const groove: CSSProperties = { flex: '1 1 auto', minWidth: 40, height: 8, borderRadius: radii.pill, background: skin.track, overflow: 'hidden' };

/** How much of the list is built, and the button that takes every tick away. */
export function ChecklistProgress({ list, planet }: { list: BuildChecklist; planet: string }) {
  const t = useT();
  const built = useBuildProgress((s) => builtOn(s, planet));
  const clear = useBuildProgress((s) => s.clear);
  const [asking, setAsking] = useState(false);
  const clearRef = useRef<HTMLButtonElement>(null);
  const { done, total } = checklistProgress(list, built);
  if (total === 0) return null;

  return (
    <div style={barRow} data-testid="checklist-progress">
      <span style={barLabel}>{t('checklist.built', { done, total })}</span>
      <div style={groove} aria-hidden>
        <div style={{ width: `${(done / total) * 100}%`, height: '100%', borderRadius: radii.pill, background: skin.active }} />
      </div>
      {Object.keys(built).length > 0 && (
        <Pill ref={clearRef} style={{ color: skin.ink }} onClick={() => setAsking(true)} data-testid="checklist-clear-ticks">{t('checklist.clear_ticks')}</Pill>
      )}
      <AnimatePresence>
        {asking && (
          <ControlConfirm anchor={clearRef} floor={false} helpTarget={{ page: 'checklist' }}
            title={t('checklist.clear_ticks_q')} cancelLabel={t('delete.cancel')} confirmLabel={t('checklist.clear_ticks')}
            onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); clear(planet); }} />
        )}
      </AnimatePresence>
    </div>
  );
}
