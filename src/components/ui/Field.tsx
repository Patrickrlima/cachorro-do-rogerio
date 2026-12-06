import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

interface Base {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
}

function Wrap({ id, label, hint, error, optional, children }: Base & { id: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label} {optional && <span className="font-medium text-zinc-500">(opcional)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-err`} className="mt-1 text-[13px] font-semibold text-red-700">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-[12px] text-zinc-600">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextField({ label, hint, error, optional, className = '', ...rest }: Base & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Wrap id={id} label={label} hint={hint} error={error} optional={optional}>
      <input id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} className={`field ${error ? 'border-red-600' : ''} ${className}`} {...rest} />
    </Wrap>
  );
}

export function TextArea({ label, hint, error, optional, className = '', ...rest }: Base & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Wrap id={id} label={label} hint={hint} error={error} optional={optional}>
      <textarea id={id} className={`field h-auto resize-none py-3 ${className}`} rows={3} {...rest} />
    </Wrap>
  );
}

export function SelectField({ label, hint, error, optional, className = '', children, ...rest }: Base & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Wrap id={id} label={label} hint={hint} error={error} optional={optional}>
      <select id={id} aria-invalid={!!error} className={`field ${className}`} {...rest}>
        {children}
      </select>
    </Wrap>
  );
}

export function Toggle({ label, checked, onChange, hint, disabled }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; hint?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <label htmlFor={id} className="cursor-pointer">
        <span className="block text-[15px] font-semibold">{label}</span>
        {hint && <span className="block text-[13px] text-zinc-600">{hint}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition ${checked ? 'bg-ok' : 'bg-zinc-300'} disabled:opacity-50`}
      >
        <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
    </div>
  );
}

/** Campo de dinheiro: o usuário digita "25,90", o valor é guardado em centavos. */
export function MoneyField({ label, valueCents, onChangeCents, hint, error, optional, allowEmpty }: Base & { valueCents: number | null; onChangeCents: (v: number | null) => void; allowEmpty?: boolean }) {
  const id = useId();
  const display = valueCents == null ? '' : (valueCents / 100).toFixed(2).replace('.', ',');
  return (
    <Wrap id={id} label={label} hint={hint} error={error} optional={optional}>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[15px] text-zinc-500">R$</span>
        <input
          id={id}
          inputMode="numeric"
          className="field pl-10"
          value={display}
          placeholder={allowEmpty ? '—' : '0,00'}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '').slice(0, 9);
            if (!digits) return onChangeCents(allowEmpty ? null : 0);
            onChangeCents(Number(digits));
          }}
        />
      </div>
    </Wrap>
  );
}
