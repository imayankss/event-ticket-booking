import { FormEvent, ReactNode, useState } from 'react';

interface Props {
  label: string;
  max?: number;
  submitLabel: string;
  summary?: (value: number) => ReactNode;
  onSubmit: (value: number) => Promise<unknown>;
}

/** Asks for a whole number (tickets to book, seats to add) and shows the API's error if it fails. */
export function NumberPrompt({ label, max, submitLabel, summary, onSubmit }: Props) {
  const [value, setValue] = useState(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit(value);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block">
        <span className="label">{label}</span>
        <input className="input" type="number" min={1} max={max} step={1} required value={value}
          onChange={(e) => setValue(Number(e.target.value))} />
      </label>
      {summary?.(value)}
      {error && <p className="text-sm text-danger">{error}</p>}
      <button className="btn-primary w-full" disabled={busy}>{submitLabel}</button>
    </form>
  );
}
