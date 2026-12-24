"use client";

import { useId } from "react";

const INPUT = "mt-1 min-h-12 w-full rounded-xl border border-line bg-raised px-4 tabular-nums";

interface NumberFieldProps {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  min?: number;
  decimal?: boolean;
  placeholder?: string;
}

export function NumberField({ label, value, onChange, min = 0, decimal, placeholder }: NumberFieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-sm text-muted">
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode={decimal ? "decimal" : "numeric"}
        step={decimal ? "any" : 1}
        min={min}
        placeholder={placeholder}
        value={value ?? ""}
        onChange={(e) => {
          const next = e.target.valueAsNumber;
          if (Number.isNaN(next)) onChange(null);
          else if (next >= min) onChange(next);
        }}
        className={INPUT}
      />
    </div>
  );
}

interface DateFieldProps {
  label: string;
  value: string | null;
  max: string;
  onChange: (value: string | null) => void;
}

export function DateField({ label, value, max, onChange }: DateFieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-sm text-muted">
        {label}
      </label>
      <input id={id} type="date" max={max} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} className={INPUT} />
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}

export function TextField({ label, value, placeholder, onChange }: TextFieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-sm text-muted">
        {label}
      </label>
      <input id={id} maxLength={60} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className={INPUT} />
    </div>
  );
}
