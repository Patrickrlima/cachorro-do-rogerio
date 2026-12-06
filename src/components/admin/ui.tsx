import { useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { uploadImage } from '@/lib/image';
import { errorMessage } from '@/lib/supabase';
import { useToast } from '@/components/ui/Feedback';

export function PageTitle({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-zinc-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, children, actions, className = '' }: { title?: string; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-zinc-200 bg-white ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3">
          {title && <h2 className="font-extrabold">{title}</h2>}
          {actions}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, tone = 'default' }: { label: string; value: ReactNode; hint?: string; tone?: 'default' | 'brand' | 'ok' | 'warn' }) {
  const color = tone === 'brand' ? 'text-brand' : tone === 'ok' ? 'text-ok' : tone === 'warn' ? 'text-amber-700' : 'text-ink';
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4">
      <p className="text-[13px] font-semibold text-zinc-600">{label}</p>
      <p className={`mt-1 text-2xl font-extrabold ${color}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>}
    </div>
  );
}

export function SortButtons({ onUp, onDown, first, last }: { onUp: () => void; onDown: () => void; first: boolean; last: boolean }) {
  return (
    <span className="inline-flex">
      <button type="button" onClick={onUp} disabled={first} aria-label="Subir" className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-zinc-100 disabled:opacity-25"><ArrowUp className="h-4 w-4" /></button>
      <button type="button" onClick={onDown} disabled={last} aria-label="Descer" className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-zinc-100 disabled:opacity-25"><ArrowDown className="h-4 w-4" /></button>
    </span>
  );
}

/** Botão de excluir com confirmação em dois toques (sem diálogos do navegador). */
export function DeleteButton({ onConfirm, label = 'Excluir' }: { onConfirm: () => void | Promise<void>; label?: string }) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        if (armed) {
          setArmed(false);
          void onConfirm();
        } else {
          setArmed(true);
          setTimeout(() => setArmed(false), 3500);
        }
      }}
      className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-bold ${armed ? 'bg-red-700 text-white' : 'text-red-700 hover:bg-red-50'}`}
    >
      <Trash2 className="h-4 w-4" aria-hidden /> {armed ? 'Confirmar' : label}
    </button>
  );
}

/** Envio de imagem com compressão para WebP antes do upload. */
export function ImageUpload({ label, value, onChange, folder, maxSize = 1200, aspect = 'aspect-[4/3]' }: { label: string; value: string | null; onChange: (url: string | null) => void; folder: string; maxSize?: number; aspect?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <div>
      <span className="label">{label}</span>
      <div className={`relative w-full overflow-hidden rounded-xl border border-dashed border-zinc-300 bg-zinc-50 ${aspect}`}>
        {value ? <img src={value} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center text-sm text-zinc-500">Sem imagem</span>}
        {busy && <span className="absolute inset-0 flex items-center justify-center bg-white/70"><Loader2 className="h-6 w-6 animate-spin" /></span>}
      </div>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => input.current?.click()} disabled={busy} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-bold hover:bg-zinc-50">
          <ImagePlus className="h-4 w-4" /> {value ? 'Trocar' : 'Enviar foto'}
        </button>
        {value && <button type="button" onClick={() => onChange(null)} className="h-10 rounded-lg px-3 text-sm font-bold text-red-700 hover:bg-red-50">Remover</button>}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          try {
            onChange(await uploadImage(f, folder, maxSize));
          } catch (err) {
            toast(errorMessage(err), 'error');
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

export function Pill({ on, children }: { on: boolean; children: ReactNode }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-bold ${on ? 'bg-green-100 text-green-800' : 'bg-zinc-200 text-zinc-700'}`}>{children}</span>;
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded-xl bg-zinc-100 p-1">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={`h-9 rounded-lg px-3 text-sm font-bold ${value === o.value ? 'bg-white shadow-sm' : 'text-zinc-600'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
