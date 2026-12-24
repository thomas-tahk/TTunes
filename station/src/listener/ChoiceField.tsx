export interface Choice<T extends string> {
  id: T;
  label: string;
  /** Phone selects have room for about six characters; long labels go short there. */
  short?: string;
}

interface Props<T extends string> {
  legend: string;
  name: string;
  options: readonly Choice<T>[];
  value: T;
  onChange: (next: T) => void;
  compact?: boolean;
}

/** One Settings choice: native radios (arrow keys and screen readers work as is), or a native select on phones (`compact`). */
export function ChoiceField<T extends string>({ legend, name, options, value, onChange, compact }: Props<T>) {
  if (compact) {
    return (
      <label className="select-field">
        <span>{legend}</span>
        <select name={name} value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map((o) => (
            <option key={o.id} value={o.id}>{o.short ?? o.label}</option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <fieldset className={`look-switch ${name}-switch`}>
      <legend>{legend}</legend>
      {options.map((o) => (
        <label key={o.id} className={value === o.id ? "on" : undefined}>
          <input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
