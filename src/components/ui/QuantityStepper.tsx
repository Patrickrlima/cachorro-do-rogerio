import { Minus, Plus } from 'lucide-react';

export function QuantityStepper({ value, onChange, min = 1, max = 50, size = 'md' }: { value: number; onChange: (v: number) => void; min?: number; max?: number; size?: 'sm' | 'md' }) {
  const h = size === 'sm' ? 'h-9 w-9' : 'h-12 w-11';
  return (
    <div className="inline-flex items-center rounded-xl border border-zinc-300 bg-white">
      <button type="button" aria-label="Diminuir quantidade" disabled={value <= min} onClick={() => onChange(value - 1)} className={`${h} flex items-center justify-center disabled:opacity-30`}>
        <Minus className="h-4 w-4" strokeWidth={2.6} />
      </button>
      <span className="min-w-6 text-center font-extrabold" aria-live="polite">
        {value}
      </span>
      <button type="button" aria-label="Aumentar quantidade" disabled={value >= max} onClick={() => onChange(value + 1)} className={`${h} flex items-center justify-center disabled:opacity-30`}>
        <Plus className="h-4 w-4" strokeWidth={2.6} />
      </button>
    </div>
  );
}
