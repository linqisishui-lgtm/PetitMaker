/*
 * The maps kept in this browser (`editor/session/map-saves.ts`): keep a copy of the live map, look at
 * one, switch to one, rename or delete one. The live map's own row is marked and offers neither
 * switching nor deleting.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { AnimatePresence } from 'framer-motion';
import type { GridState } from '../../../../core/model/types';
import { deleteSave, keepCopy, switchToSave } from '../../../../editor/session/map-saves';
import { useLocale, useT } from '../../../../i18n/context';
import { localeTag } from '../../../../i18n/locale-info';
import { MAP_SAVE_NAME_MAX, openMapSave, readMapSaves, renameMapSave, useMapSaves, type MapSave } from '../../../../io/storage/map-saves';
import { showToast } from '../../../../platform/channels/toast-bus';
import { mapIdOf } from '../../../../state/map-id';
import { useEditorStore } from '../../../../state/store';
import { radii } from '../../../design/styles';
import { roleFont } from '../../../design/text-weight';
import { skin } from '../../../design/window-skin';
import { ActionButton } from '../../../primitives/ActionButton';
import { ControlConfirm } from '../../../primitives/ControlConfirm';
import { PlusIcon } from '../../../primitives/line-glyphs';
import { Pill } from '../../../primitives/Pill';
import { TextField } from '../../../primitives/TextField';
import { WindowBody } from '../../../primitives/Window';
import { PlanetPreview } from '../planet/PlanetPreview';

/** The picture's height, in css px. */
const PICTURE_HEIGHT = 240;

const note: CSSProperties = { ...roleFont('note'), color: skin.plateInk, lineHeight: 1.45 };
const card: CSSProperties = { background: skin.inset, borderRadius: radii.md, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 };
const buttons: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8 };
const badge: CSSProperties = { ...roleFont('small'), color: skin.onDark, background: skin.ink, borderRadius: radii.pill, padding: '2px 10px', flex: 'none' };

/** One kept map's picture, decoded when asked for; a save that does not open says so and folds. */
function SavePicture({ id, onFailed }: { id: string; onFailed: () => void }) {
  const t = useT();
  const [state, setState] = useState<GridState | null>(null);
  const failed = useRef(onFailed);
  failed.current = onFailed;
  useEffect(() => {
    let shown = true;
    openMapSave(id).then((save) => { if (shown) setState(save.state); }, () => {
      if (!shown) return;
      showToast(t('saves.unreadable'), 'error');
      failed.current();
    });
    return () => { shown = false; };
  }, [id, t]);
  return (
    <div data-testid="map-save-picture" style={{ position: 'relative', display: 'flex', height: PICTURE_HEIGHT }}>
      {state && <PlanetPreview template={state.template} state={state} />}
    </div>
  );
}

function SaveRow({ save, editing, busy, looking, onLook, onOpen }: {
  save: MapSave; editing: boolean; busy: boolean; looking: boolean; onLook: () => void; onOpen: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const [name, setName] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const when = new Intl.DateTimeFormat(localeTag(locale), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(save.savedAt);
  const rename = () => {
    if (name === null) return;
    setName(null);
    renameMapSave(save.id, name).catch(() => showToast(t('saves.failed'), 'error'));
  };
  return (
    <div data-testid="map-save" style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {name === null
          ? <span style={{ ...roleFont('subhead'), color: skin.ink, flex: '1 1 auto', minWidth: 0, overflowWrap: 'anywhere' }}>{save.name}</span>
          : <TextField value={name} onChange={setName} label={t('saves.name')} on="inset" maxLength={MAP_SAVE_NAME_MAX} autoFocus onEnter={rename} onBlur={rename} style={{ flex: '1 1 auto' }} />}
        {editing && <span style={badge}>{t('saves.editing')}</span>}
      </div>
      <div style={note}>{[save.planet, t('units.objects', { n: save.objects }), when].filter(Boolean).join(' · ')}</div>
      {looking && <SavePicture id={save.id} onFailed={onLook} />}
      <div style={buttons}>
        {!editing && <Pill on="inset" variant="active" disabled={busy} onClick={onOpen} data-testid="map-save-open">{t('saves.open')}</Pill>}
        {!editing && <Pill on="inset" aria-pressed={looking} onClick={onLook} data-testid="map-save-look">{t('saves.preview')}</Pill>}
        <Pill on="inset" onClick={() => setName(save.name)} data-testid="map-save-rename">{t('blueprint.rename')}</Pill>
        {!editing && <Pill ref={deleteRef} on="inset" disabled={busy} onClick={() => setAsking(true)} data-testid="map-save-delete">{t('blueprint.delete')}</Pill>}
      </div>
      <AnimatePresence>
        {asking && (
          <ControlConfirm anchor={deleteRef} floor={false} helpTarget={{ page: 'save' }}
            title={t('saves.delete_q', { name: save.name })} message={t('saves.delete_note')}
            cancelLabel={t('delete.cancel')} confirmLabel={t('blueprint.delete')} confirmTestId="map-save-delete-confirm"
            onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); void deleteSave(save.id); }} />
        )}
      </AnimatePresence>
    </div>
  );
}

/** `onDone` closes the window once a map opened. */
export function MapSavesPanel({ onDone }: { onDone: () => void }) {
  const t = useT();
  const list = useMapSaves((s) => s.list);
  const live = useEditorStore((s) => (s.gridState ? mapIdOf(s.gridState) : null));
  const [busy, setBusy] = useState(false);
  const [looking, setLooking] = useState<string | null>(null);
  useEffect(() => { readMapSaves().catch(() => showToast(t('saves.failed'), 'error')); }, [t]);

  const run = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try { await work(); } finally { setBusy(false); }
  };
  return (
    <WindowBody contentStyle={{ display: 'flex', flexDirection: 'column', gap: 14, paddingBottom: 4 }}>
      <div style={note}>{t('saves.hint')}</div>
      <ActionButton appearance="primary" busy={busy} onClick={() => void run(keepCopy)} data-testid="map-save-keep"
        style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        <PlusIcon size={18} />{t('saves.keep')}
      </ActionButton>
      {list?.length === 0 && <div style={note}>{t('saves.empty')}</div>}
      {list?.map((save) => (
        <SaveRow key={save.id} save={save} editing={save.id === live} busy={busy} looking={looking === save.id}
          onLook={() => setLooking((was) => (was === save.id ? null : save.id))}
          onOpen={() => void run(async () => { if (await switchToSave(save.id)) onDone(); })} />
      ))}
    </WindowBody>
  );
}
