import { Bike, Store } from 'lucide-react';
import { useStore } from '@/store/StoreProvider';
import { formatBRL } from '@/lib/money';
import type { CheckoutDraft } from '@/store/checkoutDraft';

/** Delivery x Retirada + escolha do bairro (a taxa é calculada automaticamente). */
export function FulfillmentPicker({ draft, update, error }: { draft: CheckoutDraft; update: (p: Partial<CheckoutDraft>) => void; error?: string | null }) {
  const { catalog } = useStore();
  if (!catalog) return null;
  const s = catalog.settings;
  const options = [
    s.delivery_enabled && { k: 'delivery' as const, icon: Bike, title: 'Delivery', sub: 'Receber em casa' },
    s.pickup_enabled && { k: 'pickup' as const, icon: Store, title: 'Retirada no balcão', sub: s.address ? `Buscar em ${s.address}` : 'Buscar no local' }
  ].filter(Boolean) as { k: 'delivery' | 'pickup'; icon: typeof Bike; title: string; sub: string }[];

  const cities = [...new Set(catalog.zones.map((z) => z.city))];

  return (
    <div>
      <div role="radiogroup" aria-label="Como deseja receber" className="grid gap-2.5">
        {options.map(({ k, icon: Icon, title, sub }) => {
          const on = draft.fulfillment === k;
          return (
            <label key={k} className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 ${on ? 'border-brand bg-brand/5' : 'border-zinc-200 bg-white'}`}>
              <Icon className="h-7 w-7 shrink-0 text-brand" aria-hidden />
              <span className="flex flex-1 flex-col leading-tight">
                <span className="text-base font-extrabold">{title}</span>
                <span className="text-[13px] text-zinc-600">{sub}</span>
              </span>
              <input type="radio" name="receber" checked={on} onChange={() => update({ fulfillment: k })} className="h-5 w-5 accent-[rgb(var(--c-primary))]" />
            </label>
          );
        })}
        {options.length === 0 && <p className="text-sm text-zinc-700">A loja não está recebendo pedidos no momento.</p>}
      </div>
      {draft.fulfillment === 'delivery' && s.delivery_enabled && (
        <div className="mt-3">
          <label htmlFor="bairro" className="label">Bairro</label>
          <select id="bairro" className={`field ${error ? 'border-red-600' : ''}`} value={draft.zone_id} onChange={(e) => update({ zone_id: e.target.value })} aria-invalid={!!error}>
            <option value="">Selecione o bairro</option>
            {cities.map((c) => (
              <optgroup key={c} label={c}>
                {catalog.zones.filter((z) => z.city === c).map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.neighborhood} — {z.fee_cents ? formatBRL(z.fee_cents) : 'grátis'}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {error && <p className="mt-1 text-[13px] font-semibold text-red-700">{error}</p>}
          {catalog.zones.length === 0 && <p className="mt-1 text-[13px] text-zinc-600">Nenhum bairro cadastrado ainda. Escolha retirada ou fale com a loja.</p>}
        </div>
      )}
    </div>
  );
}
