import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import type { Product } from '@/types/db';
import { formatBRL } from '@/lib/money';
import { Skeleton } from '@/components/ui/Feedback';

export function ProductCard({ product, fromPrice }: { product: Product; fromPrice?: number | null }) {
  const sold = !product.is_available;
  const hasPromo = product.promo_price_cents != null && !fromPrice;
  const price = fromPrice ?? product.promo_price_cents ?? product.price_cents;
  const content = (
    <>
      <div className="relative h-[104px] w-[104px] shrink-0 overflow-hidden rounded-xl bg-accent lg:h-auto lg:w-full lg:aspect-[4/3]">
        {product.image_url ? (
          <img src={product.image_url} alt="" loading="lazy" decoding="async" className={`h-full w-full object-cover ${sold ? 'grayscale' : ''}`} />
        ) : (
          <div className="flex h-full w-full items-center justify-center font-display text-3xl text-brand/70" aria-hidden>
            {product.name.charAt(0)}
          </div>
        )}
        {product.is_best_seller && !sold && <span className="absolute left-1.5 top-1.5 rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-ink">MAIS VENDIDO</span>}
        {!product.is_best_seller && hasPromo && !sold && <span className="absolute left-1.5 top-1.5 rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-extrabold text-white">PROMO</span>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className={`text-base font-extrabold leading-snug ${sold ? 'text-zinc-500' : ''}`}>{product.name}</h3>
        {product.short_description && <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-zinc-600">{product.short_description}</p>}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <span className="flex flex-wrap items-baseline gap-x-2">
            {fromPrice && <span className="text-xs text-zinc-600">a partir de</span>}
            <span className={`text-[17px] font-extrabold ${sold ? 'text-zinc-500' : 'text-brand'}`}>{formatBRL(price)}</span>
            {hasPromo && <span className="text-[13px] text-zinc-500 line-through">{formatBRL(product.price_cents)}</span>}
          </span>
          {sold ? (
            <span className="rounded-lg bg-zinc-100 px-2.5 py-1.5 text-xs font-extrabold text-ink">ESGOTADO</span>
          ) : (
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-btn text-white">
              <Plus className="h-5 w-5" strokeWidth={2.8} />
            </span>
          )}
        </div>
      </div>
    </>
  );
  const cls = 'flex gap-3 rounded-2xl border border-zinc-100 bg-white p-2.5 lg:flex-col lg:p-3';
  if (sold) return <div className={cls} aria-label={`${product.name} — esgotado`}>{content}</div>;
  return (
    <Link to={`/produto/${product.slug}`} className={`${cls} transition hover:border-zinc-300 hover:shadow-card`}>
      {content}
    </Link>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="flex gap-3 rounded-2xl bg-white p-2.5 lg:flex-col lg:p-3">
      <Skeleton className="h-[104px] w-[104px] lg:aspect-[4/3] lg:h-auto lg:w-full" />
      <div className="flex flex-1 flex-col gap-2 py-1">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="mt-auto h-5 w-20" />
      </div>
    </div>
  );
}
