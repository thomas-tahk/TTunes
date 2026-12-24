import { ChoiceField } from "./ChoiceField.tsx";
import { applyPanel, type Panel, PANELS } from "./panel.ts";


/** Per-browser choice of the Afterglow panel colour. */
export function PanelSwitch({ panel, onChange, compact }: { panel: Panel; onChange: (next: Panel) => void; compact?: boolean }) {
  const choose = (next: Panel) => {
    onChange(next);
    applyPanel(next);
  };
  return <ChoiceField legend="Panel" name="panel" options={PANELS} value={panel} onChange={choose} compact={compact} />;
}
