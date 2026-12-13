/** The heat map's switch over the region grid, with what each colour stands for while it is on. */
import { useT } from '../../../../i18n/context';
import { useEditorStore } from '../../../../state/store';
import { HEAT_STEPS, heatPercent } from '../../../../view/shared/overlay/load-heat';
import { radii } from '../../../design/styles';
import { roleFont } from '../../../design/text-weight';
import { PLATE_INK } from '../../../design/tokens';
import { Switch } from '../../../primitives/Switch';

const SWATCH_PX = 14;

export function LoadHeatRow() {
  const t = useT();
  const on = useEditorStore((s) => s.showLoadHeat);
  const toggle = () => {
    const s = useEditorStore.getState();
    s.setShowLoadHeat(!on);
    // Only the 2D view draws it, so turning it on shows that view.
    if (!on && s.viewMode !== '2d') s.setViewMode('2d');
  };
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px', marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ ...roleFont('body'), color: PLATE_INK }}>{t('load.heat')}</span>
        <Switch on={on} onClick={toggle} label={t('load.heat')} />
      </div>
      {on ? (
        <div data-testid="load-heat-legend" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}>
          {HEAT_STEPS.map((step, i) => {
            const next = HEAT_STEPS[i + 1];
            return (
              <span key={step.color} style={{ ...roleFont('small'), color: PLATE_INK, display: 'flex', alignItems: 'center', gap: 5 }}>
                <span aria-hidden style={{ width: SWATCH_PX, height: SWATCH_PX, borderRadius: radii.sm, background: step.color }} />
                {next ? `${heatPercent(step.from)}–${heatPercent(next.from)}` : `${heatPercent(step.from)}+`}
              </span>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
