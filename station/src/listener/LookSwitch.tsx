import { applyLook, type Look } from "./look.ts";

const LOOKS: { id: Look; label: string }[] = [
  { id: "afterglow", label: "Afterglow" },
  { id: "theset", label: "The Set" },
];

/** Per-browser choice of look, for listener and owner alike. Native radios give arrow-key and screen-reader behaviour. */
export function LookSwitch({ look, onChange, compact }: { look: Look; onChange: (next: Look) => void; compact?: boolean }) {
  const choose = (next: Look) => {
    onChange(next);
    applyLook(next);
  };
  if (compact) {
    return (
      <label className="select-field">
        <span>Look</span>
        <select name="look" value={look} onChange={(e) => choose(e.target.value as Look)}>
          {LOOKS.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <fieldset className="look-switch">
      <legend>Look</legend>
      {LOOKS.map((l) => (
        <label key={l.id} className={look === l.id ? "on" : undefined}>
          <input type="radio" name="look" value={l.id} checked={look === l.id} onChange={() => choose(l.id)} />
          <span>{l.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
