import { Bike, Clock, CreditCard, MapPin, ShoppingBag } from 'lucide-react';
import { useStore } from '@/store/StoreProvider';
import { formatBRL } from '@/lib/money';

/** Aberto/fechado, horário, tempo de entrega, pagamentos, regiões e pedido mínimo. */
export function StoreInfo() {
  const { catalog, isOpen, todayHours } = useStore();
  if (!catalog) return <div className="mx-4 -mt-10 h-36 rounded-2xl bg-white shadow-card lg:mx-auto lg:max-w-6xl" aria-hidden />;
  const s = catalog.settings;
  const payments = catalog.payments.map((p) => p.label.replace('Cartão de ', '')).join(', ');
  const cities = [...new Set(catalog.zones.map((z) => z.city))];
  const eta =
    s.delivery_time_min && s.delivery_time_max
      ? `${s.delivery_time_min}–${s.delivery_time_max} min`
      : s.delivery_time_max
        ? `até ${s.delivery_time_max} min`
        : null;

  const items = [
    s.delivery_enabled && { icon: Bike, text: eta ? `Entrega em ${eta}` : 'Tele-entrega' },
    s.pickup_enabled && { icon: ShoppingBag, text: s.pickup_time_min ? `Retirada em ${s.pickup_time_min} min` : 'Retirada no local' },
    payments && { icon: CreditCard, text: payments },
    s.delivery_enabled && catalog.zones.length > 0 && { icon: MapPin, text: `${catalog.zones.length} bairros${cities.length === 1 ? ` em ${cities[0]}` : ''}` }
  ].filter(Boolean) as { icon: typeof Bike; text: string }[];

  return (
    <section aria-label="Informações da loja" className="relative z-10 mx-4 -mt-10 rounded-2xl bg-white shadow-card lg:mx-auto lg:max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3">
        <span className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[15px] font-bold text-white ${isOpen ? 'bg-ok' : 'bg-zinc-700'}`}>
          <span className={`h-2.5 w-2.5 rounded-full ${isOpen ? 'bg-green-300' : 'bg-zinc-400'}`} />
          {isOpen ? 'Aberto' : 'Fechado'}
        </span>
        {todayHours && (
          <span className="inline-flex items-center gap-1.5 text-sm text-zinc-700">
            <Clock className="h-4 w-4" aria-hidden /> Hoje: {todayHours}
          </span>
        )}
      </div>
      {!isOpen && s.closed_message && <p className="border-b border-zinc-100 px-4 py-2 text-sm text-zinc-700">{s.closed_message}</p>}
      <ul className="grid grid-cols-2 gap-y-3 px-2 py-3 text-center text-[12.5px] leading-tight text-zinc-700 sm:grid-cols-4">
        {items.map(({ icon: Icon, text }) => (
          <li key={text} className="flex flex-col items-center gap-1.5 px-2">
            <Icon className="h-6 w-6 text-brand" aria-hidden />
            {text}
          </li>
        ))}
      </ul>
      {s.min_order_cents > 0 && (
        <p className="border-t border-zinc-100 px-4 py-2 text-center text-[13px] text-zinc-700">Pedido mínimo: {formatBRL(s.min_order_cents)}</p>
      )}
    </section>
  );
}
