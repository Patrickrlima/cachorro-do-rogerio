import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useCart } from '@/store/CartProvider';
import { formatBRL } from '@/lib/money';

/** Barra flutuante no rodapé do celular quando há itens no carrinho. */
export function CartBar() {
  const { count, subtotal } = useCart();
  if (!count) return null;
  return (
    <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 px-3 pt-2 lg:hidden">
      <Link to="/carrinho" className="flex h-[60px] items-center justify-between rounded-2xl bg-ink pl-4 pr-2 text-white shadow-[0_6px_18px_rgba(18,18,18,0.28)]">
        <span className="flex flex-col leading-tight">
          <span className="text-xs text-zinc-300">{count} {count === 1 ? 'item' : 'itens'}</span>
          <span className="text-[17px] font-extrabold">{formatBRL(subtotal)}</span>
        </span>
        <span className="flex h-11 items-center gap-2 rounded-xl bg-accent px-4 text-[15px] font-extrabold text-ink">
          Ver carrinho <ArrowRight className="h-[18px] w-[18px]" strokeWidth={2.6} />
        </span>
      </Link>
    </div>
  );
}
