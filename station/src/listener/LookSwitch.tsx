import { ChoiceField, type Choice } from "./ChoiceField.tsx";
import { applyLook, type Look } from "./look.ts";

const LOOKS: Choice<Look>[] = [
  { id: "afterglow", label: "Afterglow" },
  { id: "theset", label: "The Set" },
];

/** Per-browser choice of look, for listener and owner alike. */
export function LookSwitch({ look, onChange, compact }: { look: Look; onChange: (next: Look) => void; compact?: boolean }) {
  const choose = (next: Look) => {
    onChange(next);
    applyLook(next);
  };
  return <ChoiceField legend="Look" name="look" options={LOOKS} value={look} onChange={choose} compact={compact} />;
}
