import { ChoiceField, type Choice } from "./ChoiceField.tsx";
import { applyLayout, type Layout } from "./layout.ts";

const LAYOUTS: Choice<Layout>[] = [
  { id: "side", label: "Side" },
  { id: "stacked", label: "Stacked" },
];

/** Per-browser choice of layout. App owns the state because the page's markup depends on it. */
export function LayoutSwitch({ layout, onChange, compact }: { layout: Layout; onChange: (next: Layout) => void; compact?: boolean }) {
  const choose = (next: Layout) => {
    onChange(next);
    applyLayout(next);
  };
  return <ChoiceField legend="Layout" name="layout" options={LAYOUTS} value={layout} onChange={choose} compact={compact} />;
}
