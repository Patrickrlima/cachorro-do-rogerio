import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Minus, Plus, ShoppingCart, X } from 'lucide-react';
import { Header } from '@/components/menu/Header';
import { QuantityStepper } from '@/components/ui/QuantityStepper';
import { Alert, EmptyState, Skeleton } from '@/components/ui/Feedback';
import { useStore } from '@/store/StoreProvider';
import { useCart } from '@/store/CartProvider';
import { groupsForProduct } from '@/services/catalog';
import { effectivePrice, groupHint, unitPrice, validateGroups, type SelectedAddon } from '@/lib/pricing';
import { formatBRL } from '@/lib/money';
import { sanitizeText } from '@/lib/format';
import { setPageMeta } from '@/lib/seo';
import { useToast } from '@/components/ui/Feedback';

export default function ProductPage() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const editKey = params.get('editar');
  const navigate = useNavigate();
  const toast = useToast();
  const { catalog, loading } = useStore();
  const { items, add, replace } = useCart();

  const product = catalog?.products.find((p) => p.slug === slug) ?? null;
  const editing = editKey ? items.find((i) => i.key === editKey) : undefined;
  const variants = useMemo(() => (catalog && product ? catalog.variants.filter((v) => v.product_id === product.id) : []), [catalog, product]);
  const ingredients = useMemo(() => (catalog && product ? catalog.ingredients.filter((i) => i.product_id === product.id) : []), [catalog, product]);
  const groups = useMemo(() => (catalog && product ? groupsForProduct(catalog, product.id) : []), [catalog, product]);

  const [variantId, setVariantId] = useState<string | null>(null);
  const [selected, setSelected] = useState<SelectedAddon[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [qty, setQty] = useState(1);
  const [showErrors, setShowErrors] = useState(false);

  // carrega a personalização quando vem do carrinho para editar
  useEffect(() => {
    if (editing) {
      setVariantId(editing.variant_id);
      setSelected(editing.addons);
      setRemoved(editing.removed.map((r) => r.id));
      setNotes(editing.notes);
      setQty(editing.quantity);
    } else if (variants.length && !variantId) {
      setVariantId(variants[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.key, variants.length]);

  useEffect(() => {
    if (product && catalog) {
      setPageMeta({
        title: `${product.name} — ${catalog.settings.name}`,
        description: product.short_description || product.description,
        image: product.image_url,
        path: `/produto/${product.slug}`
      });
    }
  }, [product, catalog]);

  if (loading && !catalog) {
    return (
      <div className="mx-auto max-w-5xl lg:p-6">
        <Skeleton className="h-[300px] w-full rounded-none lg:rounded-3xl" />
        <div className="space-y-3 p-5">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      </div>
    );
  }
  if (!product || !catalog) {
    return (
      <div className="min-h-screen">
        <Header />
        <div className="mx-auto max-w-md p-6">
          <EmptyState title="Produto não encontrado" text="Ele pode ter saído do cardápio." action={<Link to="/" className="font-bold text-brand underline">Voltar ao cardápio</Link>} />
        </div>
      </div>
    );
  }

  const variant = variants.find((v) => v.id === variantId) ?? null;
  const base = variant ? effectivePrice(variant) : effectivePrice(product);
  const unit = unitPrice(base, selected);
  const total = unit * qty;
  const errors = validateGroups(groups, selected);
  const removable = ingredients.filter((i) => i.is_removable);

  const toggleAddon = (g: (typeof groups)[number], a: (typeof groups)[number]['addons'][number]) => {
    setSelected((prev) => {
      const exists = prev.find((s) => s.addon_id === a.id);
      if (g.selection_type === 'single') {
        const others = prev.filter((s) => s.group_id !== g.id);
        return exists ? (Math.max(g.min_select, g.is_required ? 1 : 0) > 0 ? prev : others) : [...others, mk(g, a, 1)];
      }
      if (exists) return prev.filter((s) => s.addon_id !== a.id);
      const used = prev.filter((s) => s.group_id === g.id).reduce((n, s) => n + s.quantity, 0);
      if (used >= g.max_select) {
        toast(`Máximo de ${g.max_select} em "${g.name}"`);
        return prev;
      }
      return [...prev, mk(g, a, 1)];
    });
  };
  const setAddonQty = (g: (typeof groups)[number], a: (typeof groups)[number]['addons'][number], q: number) => {
    setSelected((prev) => {
      const used = prev.filter((s) => s.group_id === g.id && s.addon_id !== a.id).reduce((n, s) => n + s.quantity, 0);
      const capped = Math.max(0, Math.min(q, a.max_quantity, g.max_select - used));
      const rest = prev.filter((s) => s.addon_id !== a.id);
      return capped ? [...rest, mk(g, a, capped)] : rest;
    });
  };

  const submit = () => {
    if (!product.is_available) return;
    if (errors.length) {
      setShowErrors(true);
      document.getElementById(`grupo-${errors[0].group_id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const item = {
      product_id: product.id,
      slug: product.slug,
      name: product.name,
      image_url: product.image_url,
      variant_id: variant?.id ?? null,
      variant_name: variant?.name ?? null,
      base_price_cents: base,
      addons: groups.flatMap((g) => selected.filter((s) => s.group_id === g.id)),
      removed: removable.filter((i) => removed.includes(i.id)).map((i) => ({ id: i.id, name: i.name })),
      notes: sanitizeText(notes, 200),
      quantity: qty
    };
    if (editing) {
      replace(editing.key, item);
      toast('Item atualizado', 'success');
      navigate('/carrinho');
    } else {
      add(item);
      toast(`${product.name} adicionado ao carrinho`, 'success');
      navigate('/');
    }
  };

  return (
    <div className="min-h-screen bg-white lg:bg-surface">
      <div className="hidden lg:block">
        <Header />
      </div>
      <div className="mx-auto max-w-5xl lg:grid lg:grid-cols-2 lg:gap-8 lg:p-6">
        <div className="relative lg:sticky lg:top-24 lg:h-fit">
          {product.image_url ? (
            <img src={product.image_url} alt={product.name} className="h-[300px] w-full object-cover sm:h-[380px] lg:h-auto lg:max-h-[520px] lg:rounded-3xl" />
          ) : (
            <div className="flex h-[220px] w-full items-center justify-center bg-accent font-display text-7xl text-brand lg:rounded-3xl" aria-hidden>{product.name.charAt(0)}</div>
          )}
          <button onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))} aria-label="Fechar" className="absolute right-3.5 top-3.5 flex h-11 w-11 items-center justify-center rounded-full bg-white text-ink shadow-md lg:hidden">
            <X className="h-6 w-6" strokeWidth={2.6} />
          </button>
        </div>

        <div className="relative -mt-6 rounded-t-3xl bg-white px-5 pb-36 pt-6 lg:mt-0 lg:rounded-3xl lg:pb-6">
          <Link to="/" className="mb-3 hidden items-center gap-1 text-sm font-bold text-zinc-600 hover:text-ink lg:inline-flex">
            <ArrowLeft className="h-4 w-4" /> Voltar ao cardápio
          </Link>
          {product.is_best_seller && <span className="mb-2 inline-block rounded-md bg-accent px-2 py-1 text-[11px] font-extrabold tracking-wide">MAIS VENDIDO</span>}
          <h1 className="font-display text-[32px] font-normal leading-[1.05]">{product.name}</h1>
          {(product.description || product.short_description) && (
            <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-zinc-700">{product.description || product.short_description}</p>
          )}
          {ingredients.length > 0 && (
            <p className="mt-2 text-sm text-zinc-600">
              <span className="font-bold text-zinc-800">Ingredientes:</span> {ingredients.map((i) => i.name).join(', ')}.
            </p>
          )}
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-[28px] font-extrabold text-brand">{formatBRL(unit)}</span>
            {!variant && product.promo_price_cents != null && <span className="text-base text-zinc-500 line-through">{formatBRL(product.price_cents)}</span>}
          </div>
          {!product.is_available && <div className="mt-3"><Alert kind="warning">Este produto está esgotado no momento.</Alert></div>}

          {variants.length > 0 && (
            <fieldset className="mt-6 border-t border-zinc-100 pt-5">
              <legend className="flex w-full items-baseline justify-between">
                <span className="text-lg font-extrabold">Tamanho</span>
                <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-bold text-zinc-700">Obrigatório</span>
              </legend>
              <div className="mt-2">
                {variants.map((v) => (
                  <label key={v.id} className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-zinc-100 text-base">
                    <input type="radio" name="tamanho" checked={variantId === v.id} onChange={() => setVariantId(v.id)} className="h-5 w-5 accent-[rgb(var(--c-primary))]" />
                    <span className="flex-1">{v.name}</span>
                    <span className="font-semibold">{formatBRL(effectivePrice(v))}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {groups.map((g) => {
            const err = showErrors ? errors.find((e) => e.group_id === g.id) : null;
            return (
              <fieldset key={g.id} id={`grupo-${g.id}`} className="mt-6 border-t border-zinc-100 pt-5">
                <legend className="flex w-full items-baseline justify-between gap-2">
                  <span className="text-lg font-extrabold">{g.name}</span>
                  <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${err ? 'bg-red-100 text-red-800' : 'bg-zinc-100 text-zinc-700'}`}>{groupHint(g)}</span>
                </legend>
                {g.description && <p className="mt-1 text-sm text-zinc-600">{g.description}</p>}
                {err && <p className="mt-1 text-sm font-semibold text-red-700" role="alert">{err.message}</p>}
                <div className="mt-2">
                  {g.addons.map((a) => {
                    const sel = selected.find((s) => s.addon_id === a.id);
                    const disabled = !a.is_available;
                    return (
                      <div key={a.id} className="flex min-h-12 items-center gap-3 border-b border-zinc-100 text-base">
                        <label className={`flex flex-1 cursor-pointer items-center gap-3 py-2 ${disabled ? 'opacity-50' : ''}`}>
                          <input
                            type={g.selection_type === 'single' ? 'radio' : 'checkbox'}
                            name={`g-${g.id}`}
                            checked={!!sel}
                            disabled={disabled}
                            onChange={() => toggleAddon(g, a)}
                            className="h-5 w-5 accent-[rgb(var(--c-primary))]"
                          />
                          <span className="flex-1">{a.name}{disabled && ' (esgotado)'}</span>
                        </label>
                        {sel && a.max_quantity > 1 && g.selection_type === 'multiple' ? (
                          <span className="flex items-center gap-1">
                            <button type="button" aria-label={`Menos ${a.name}`} onClick={() => setAddonQty(g, a, sel.quantity - 1)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-300"><Minus className="h-3.5 w-3.5" /></button>
                            <span className="w-5 text-center text-sm font-bold">{sel.quantity}</span>
                            <button type="button" aria-label={`Mais ${a.name}`} onClick={() => setAddonQty(g, a, sel.quantity + 1)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-300"><Plus className="h-3.5 w-3.5" /></button>
                          </span>
                        ) : null}
                        <span className="w-20 text-right text-[15px] font-semibold text-zinc-800">{a.price_cents ? `+ ${formatBRL(a.price_cents)}` : 'Grátis'}</span>
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}

          {removable.length > 0 && (
            <fieldset className="mt-6 border-t border-zinc-100 pt-5">
              <legend className="flex w-full items-baseline justify-between">
                <span className="text-lg font-extrabold">Retirar ingredientes</span>
                <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-bold text-zinc-700">Opcional</span>
              </legend>
              <div className="mt-2">
                {removable.map((i) => (
                  <label key={i.id} className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-zinc-100 text-base">
                    <input
                      type="checkbox"
                      checked={removed.includes(i.id)}
                      onChange={() => setRemoved((r) => (r.includes(i.id) ? r.filter((x) => x !== i.id) : [...r, i.id]))}
                      className="h-5 w-5 accent-[rgb(var(--c-primary))]"
                    />
                    Sem {i.name.toLowerCase()}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <div className="mt-6">
            <label htmlFor="obs-item" className="text-lg font-extrabold">Observações</label>
            <textarea id="obs-item" rows={3} maxLength={200} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex.: pão bem tostado, molho à parte" className="field mt-2 h-auto resize-none py-3" />
          </div>

          <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 flex items-center gap-2.5 border-t border-zinc-100 bg-white px-4 pt-3 lg:static lg:mt-6 lg:border-0 lg:p-0">
            <QuantityStepper value={qty} onChange={setQty} />
            <button
              onClick={submit}
              disabled={!product.is_available}
              className="flex h-12 flex-1 items-center justify-between gap-2 rounded-xl bg-btn px-4 text-[15px] font-extrabold text-white transition hover:brightness-95 active:scale-[0.99] disabled:opacity-50"
            >
              <span className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5" aria-hidden /> {editing ? 'Salvar' : 'Adicionar'}
              </span>
              <span>{formatBRL(total)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function mk(g: { id: string; name: string }, a: { id: string; name: string; price_cents: number }, quantity: number): SelectedAddon {
  return { addon_id: a.id, group_id: g.id, name: a.name, group_name: g.name, price_cents: a.price_cents, quantity };
}
