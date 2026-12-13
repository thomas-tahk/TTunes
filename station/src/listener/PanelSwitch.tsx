import { applyPanel, type Panel, PANELS } from "./panel.ts";

/** Phone selects have room for about six characters, so two long names go short there (the radios keep the full text). */
const SHORT: Partial<Record<Panel, string>> = { dark: "Dark", black: "Black" };

/** Per-browser choice of the Afterglow panel colour; same radio pattern as the Look and Layout switches. */
export function PanelSwitch({ panel, onChange, compact }: { panel: Panel; onChange: (next: Panel) => void; compact?: boolean }) {
  const choose = (next: Panel) => {
    onChange(next);
    applyPanel(next);
  };
  if (compact) {
    return (
      <label className="select-field">
        <span>Panel</span>
        <select name="panel" value={panel} onChange={(e) => choose(e.target.value as Panel)}>
          {PANELS.map((o) => (
            <option key={o.id} value={o.id}>{SHORT[o.id] ?? o.label}</option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <fieldset className="look-switch panel-switch">
      <legend>Panel</legend>
      {PANELS.map((p) => (
        <label key={p.id} className={panel === p.id ? "on" : undefined}>
          <input type="radio" name="panel" value={p.id} checked={panel === p.id} onChange={() => choose(p.id)} />
          <span>{p.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
