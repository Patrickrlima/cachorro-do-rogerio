import { Link } from 'react-router-dom';
import { ShoppingCart, Trash2 } from 'lucide-react';
import { cartLineTotal, useCart } from '@/store/CartProvider';
import { formatBRL } from '@/lib/money';
import { QuantityStepper } from '@/components/ui/QuantityStepper';

/** Carrinho lateral no computador. */
export function CartPanel() {
  const { items, subtotal, setQuantity, remove, count } = useCart();
  return (
    <aside aria-label="Seu pedido" className="sticky top-20 hidden self-start max-h-[calc(100vh-6rem)] flex-col rounded-2xl bg-white shadow-card lg:flex">
      <h2 className="flex items-center gap-2 border-b border-zinc-100 px-4 py-3 font-display text-2xl font-normal">
        <ShoppingCart className="h-5 w-5 text-brand" aria-hidden /> Seu pedido
      </h2>
      {count === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-zinc-600">Seu carrinho está vazio. Escolha um lanche ao lado.</p>
      ) : (
        <>
          <ul className="flex-1 divide-y divide-zinc-100 overflow-y-auto px-4">
            {items.map((i) => (
              <li key={i.key} className="py-3">
                <div className="flex justify-between gap-2">
                  <Link to={`/produto/${i.slug}?editar=${i.key}`} className="font-bold leading-snug hover:underline">
                    {i.name}
                    {i.variant_name ? ` (${i.variant_name})` : ''}
                  </Link>
                  <span className="shrink-0 font-semibold">{formatBRL(cartLineTotal(i))}</span>
                </div>
                {(i.addons.length > 0 || i.removed.length > 0) && (
                  <p className="mt-0.5 text-xs text-zinc-600">
                    {[...i.addons.map((a) => `+ ${a.quantity > 1 ? `${a.quantity}x ` : ''}${a.name}`), ...i.removed.map((r) => `sem ${r.name.toLowerCase()}`)].join(' · ')}
                  </p>
                )}
                <div className="mt-2 flex items-center justify-between">
                  <QuantityStepper size="sm" value={i.quantity} onChange={(q) => setQuantity(i.key, q)} />
                  <button onClick={() => remove(i.key)} aria-label={`Remover ${i.name}`} className="flex h-9 w-9 items-center justify-center rounded-lg text-red-700 hover:bg-red-50">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="border-t border-zinc-100 p-4">
            <div className="mb-3 flex justify-between text-[15px]">
              <span className="text-zinc-700">Subtotal</span>
              <span className="font-extrabold">{formatBRL(subtotal)}</span>
            </div>
            <Link to="/carrinho" className="flex h-12 w-full items-center justify-center rounded-xl bg-btn font-extrabold text-white hover:brightness-95">
              Ver carrinho e finalizar
            </Link>
          </div>
        </>
      )}
    </aside>
  );
}
