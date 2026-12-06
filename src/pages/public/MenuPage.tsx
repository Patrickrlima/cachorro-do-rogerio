import { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Search, X } from 'lucide-react';
import { Header } from '@/components/menu/Header';
import { Hero } from '@/components/menu/Hero';
import { StoreInfo } from '@/components/menu/StoreInfo';
import { ProductCard, ProductCardSkeleton } from '@/components/menu/ProductCard';
import { CartBar } from '@/components/menu/CartBar';
import { CartPanel } from '@/components/menu/CartPanel';
import { Footer } from '@/components/menu/Footer';
import { Alert, EmptyState } from '@/components/ui/Feedback';
import { useStore } from '@/store/StoreProvider';
import { useCart } from '@/store/CartProvider';
import { setPageMeta, setStructuredData } from '@/lib/seo';
import { effectivePrice } from '@/lib/pricing';

const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function MenuPage() {
  const { catalog, loading, error, reload } = useStore();
  const { notice, dismissNotice } = useCart();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<string | null>(null);
  const chipsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!catalog) return;
    const s = catalog.settings;
    setPageMeta({
      title: `${s.name}${s.city ? ` — ${s.city}` : ''} | Cardápio e pedidos`,
      description: [s.slogan, s.description].filter(Boolean).join('. ') || undefined,
      image: s.og_image_url || s.logo_url,
      path: '/'
    });
    setStructuredData(s, catalog.hours, catalog.categories, catalog.products);
  }, [catalog]);

  const minVariant = useMemo(() => {
    const m = new Map<string, number>();
    catalog?.variants.forEach((v) => m.set(v.product_id, Math.min(m.get(v.product_id) ?? Infinity, effectivePrice(v))));
    return m;
  }, [catalog]);

  const sections = useMemo(() => {
    if (!catalog) return [];
    const q = normalize(query.trim());
    const match = (p: (typeof catalog.products)[number]) =>
      !q || normalize(`${p.name} ${p.short_description ?? ''} ${p.description ?? ''}`).includes(q);
    return catalog.categories
      .map((c) => ({ category: c, products: catalog.products.filter((p) => p.category_id === c.id && match(p)) }))
      .filter((s) => s.products.length > 0);
  }, [catalog, query]);

  const featured = useMemo(
    () => (catalog && !query ? catalog.products.filter((p) => p.is_featured || p.is_best_seller).slice(0, 6) : []),
    [catalog, query]
  );

  // destaca a categoria visível durante a rolagem
  useEffect(() => {
    if (!sections.length) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (vis) setActive(vis.target.id.replace('cat-', ''));
      },
      { rootMargin: '-140px 0px -60% 0px' }
    );
    sections.forEach((s) => {
      const el = document.getElementById(`cat-${s.category.slug}`);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, [sections]);

  useEffect(() => {
    const chip = chipsRef.current?.querySelector<HTMLElement>(`[data-slug="${active}"]`);
    chip?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [active]);

  const goTo = (slug: string) => {
    const el = document.getElementById(`cat-${slug}`);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 130, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen pb-28 lg:pb-0">
      <a href="#cardapio" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Pular para o cardápio</a>
      <Header transparentHero />
      <Hero />
      <StoreInfo />

      <div id="cardapio" className="mx-auto mt-5 max-w-6xl lg:mt-8 lg:grid lg:grid-cols-[200px_minmax(0,1fr)_340px] lg:gap-6 lg:px-6">
        {/* categorias: barra horizontal no celular, lista lateral no computador */}
        <nav aria-label="Categorias" className="sticky top-16 z-20 bg-surface/95 pb-2 pt-2 backdrop-blur lg:top-20 lg:h-fit lg:bg-transparent lg:p-0">
          <div className="px-4 pb-3 lg:px-0">
            <label htmlFor="busca" className="sr-only">Buscar no cardápio</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-zinc-500" aria-hidden />
              <input id="busca" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar lanche…" className="field pl-10 pr-10" autoComplete="off" />
              {query && (
                <button onClick={() => setQuery('')} aria-label="Limpar busca" className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-zinc-500">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          <div ref={chipsRef} className="chips flex gap-2 overflow-x-auto px-4 lg:flex-col lg:overflow-visible lg:px-0">
            {(catalog ? sections : []).map(({ category }) => {
              const on = active === category.slug;
              return (
                <button
                  key={category.id}
                  data-slug={category.slug}
                  onClick={() => goTo(category.slug)}
                  aria-current={on}
                  className={`h-11 shrink-0 rounded-xl border px-4 text-sm font-bold transition lg:w-full lg:text-left ${on ? 'border-brand bg-brand text-white' : 'border-zinc-200 bg-white text-ink hover:border-zinc-400'}`}
                >
                  {category.name}
                </button>
              );
            })}
          </div>
        </nav>

        <main className="px-4 lg:px-0">
          {notice && (
            <div className="mb-4">
              <Alert kind="info" onClose={dismissNotice}>{notice}</Alert>
            </div>
          )}
          {error && !catalog && (
            <div className="mt-2">
              <Alert kind="error">
                Não foi possível carregar o cardápio. {error}{' '}
                <button onClick={() => void reload()} className="font-bold underline">Tentar de novo</button>
              </Alert>
            </div>
          )}

          {loading && !catalog && (
            <div className="grid gap-3 lg:grid-cols-2">
              {Array.from({ length: 6 }, (_, i) => <ProductCardSkeleton key={i} />)}
            </div>
          )}

          {featured.length > 0 && (
            <section aria-labelledby="destaques" className="mb-7">
              <h2 id="destaques" className="mb-3 flex items-center gap-2 font-display text-2xl font-normal">
                <Flame className="h-6 w-6 fill-brand text-brand" aria-hidden /> Mais pedidos
              </h2>
              <div className="grid gap-3 lg:grid-cols-2">
                {featured.map((p) => <ProductCard key={p.id} product={p} fromPrice={minVariant.get(p.id)} />)}
              </div>
            </section>
          )}

          {sections.map(({ category, products }) => (
            <section key={category.id} id={`cat-${category.slug}`} aria-labelledby={`h-${category.slug}`} className="mb-7 scroll-mt-36">
              <h2 id={`h-${category.slug}`} className="mb-1 font-display text-2xl font-normal">{category.name}</h2>
              {category.description && <p className="mb-3 text-sm text-zinc-600">{category.description}</p>}
              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                {products.map((p) => <ProductCard key={p.id} product={p} fromPrice={minVariant.get(p.id)} />)}
              </div>
            </section>
          ))}

          {catalog && sections.length === 0 && (
            <EmptyState
              title={query ? 'Nada encontrado' : 'Cardápio em preparação'}
              text={query ? `Não achamos "${query}". Tente outro nome.` : 'Os produtos aparecem aqui assim que forem cadastrados no painel.'}
            />
          )}
        </main>

        <CartPanel />
      </div>
      <Footer />
      <CartBar />
    </div>
  );
}
