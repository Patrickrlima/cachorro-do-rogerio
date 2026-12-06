import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/menu/PageHeader';
import { FulfillmentPicker } from '@/components/menu/FulfillmentPicker';
import { QuantityStepper } from '@/components/ui/QuantityStepper';
import { Alert, EmptyState } from '@/components/ui/Feedback';
import { cartLineTotal, useCart } from '@/store/CartProvider';
import { useStore } from '@/store/StoreProvider';
import { useCheckoutDraft } from '@/store/checkoutDraft';
import { useTotals } from '@/hooks/useTotals';
import { validateCoupon } from '@/services/orders';
import { formatBRL } from '@/lib/money';
import { errorMessage } from '@/lib/supabase';

export default function CartPage() {
  const navigate = useNavigate();
  const { items, setQuantity, remove, clear, count, notice, dismissNotice } = useCart();
  const { catalog } = useStore();
  const [draft, update] = useCheckoutDraft();
  const totals = useTotals(draft);
  const [code, setCode] = useState(draft.coupon?.code ?? '');
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const whatsappOnly = catalog?.settings.order_mode === 'whatsapp';

  const applyCoupon = async () => {
    if (!code.trim()) return;
    setChecking(true);
    setCouponMsg(null);
    try {
      const r = await validateCoupon(code.trim(), totals.subtotal);
      if (r.valid) {
        update({ coupon: r });
        setCouponMsg(null);
      } else {
        update({ coupon: null });
        setCouponMsg(r.message);
      }
    } catch (e) {
      setCouponMsg(errorMessage(e));
    } finally {
      setChecking(false);
    }
  };

  if (!count) {
    return (
      <div className="min-h-screen">
        <PageHeader title="Seu pedido" />
        <div className="mx-auto max-w-md p-4 pt-8">
          <EmptyState title="Seu carrinho está vazio" text="Escolha seus lanches no cardápio." action={<Link to="/" className="inline-flex h-12 items-center rounded-xl bg-btn px-5 font-extrabold text-white">Ver cardápio</Link>} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-36">
      <PageHeader
        title="Seu pedido"
        action={
          <button onClick={() => (confirmClear ? (clear(), setConfirmClear(false)) : setConfirmClear(true))} aria-label="Esvaziar carrinho" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10">
            <Trash2 className="h-[22px] w-[22px]" />
          </button>
        }
      />
      <div className="mx-auto flex max-w-3xl flex-col gap-3.5 p-4">
        {confirmClear && (
          <Alert kind="warning" onClose={() => setConfirmClear(false)}>
            Toque de novo na lixeira para esvaziar o carrinho.
          </Alert>
        )}
        {notice && <Alert onClose={dismissNotice}>{notice}</Alert>}

        <section className="card px-3.5" aria-label="Itens">
          <ul className="divide-y divide-zinc-100">
            {items.map((i) => (
              <li key={i.key} className="flex gap-3 py-3.5">
                <div className="h-[84px] w-[84px] shrink-0 overflow-hidden rounded-xl bg-accent">
                  {i.image_url ? <img src={i.image_url} alt="" loading="lazy" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center font-display text-3xl text-brand/70">{i.name.charAt(0)}</span>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-1">
                    <p className="font-extrabold leading-snug">{i.name}{i.variant_name ? ` (${i.variant_name})` : ''}</p>
                    <div className="-mr-1.5 -mt-1.5 flex">
                      <Link to={`/produto/${i.slug}?editar=${i.key}`} aria-label={`Editar ${i.name}`} className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100"><Pencil className="h-4 w-4" /></Link>
                      <button onClick={() => remove(i.key)} aria-label={`Remover ${i.name}`} className="flex h-9 w-9 items-center justify-center rounded-lg text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </div>
                  {(i.addons.length > 0 || i.removed.length > 0 || i.notes) && (
                    <p className="text-xs leading-snug text-zinc-600">
                      {[...i.addons.map((a) => `+ ${a.quantity > 1 ? `${a.quantity}x ` : ''}${a.name}`), ...i.removed.map((r) => `sem ${r.name.toLowerCase()}`), i.notes && `obs.: ${i.notes}`].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-[15px] font-bold">{formatBRL(cartLineTotal(i))}</span>
                    <QuantityStepper size="sm" value={i.quantity} onChange={(q) => setQuantity(i.key, q)} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Link to="/" className="flex min-h-12 items-center justify-center gap-1.5 border-t border-zinc-100 text-sm font-bold text-brand">
            <Plus className="h-4 w-4" strokeWidth={2.6} /> Adicionar mais itens
          </Link>
        </section>

        {!whatsappOnly && (
          <section className="card p-4">
            <label htmlFor="cupom" className="flex items-center gap-2 text-[15px] font-extrabold"><Tag className="h-4 w-4 text-brand" aria-hidden />Cupom de desconto</label>
            {draft.coupon ? (
              <div className="mt-2 flex items-center justify-between rounded-xl bg-green-50 px-3 py-2.5 text-sm">
                <span><b>{draft.coupon.code}</b> aplicado{draft.coupon.description ? ` — ${draft.coupon.description}` : ''}</span>
                <button onClick={() => { update({ coupon: null }); setCode(''); }} className="font-bold text-red-700 underline">Remover</button>
              </div>
            ) : (
              <div className="mt-2 flex gap-2">
                <input id="cupom" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Digite o código" className="field min-w-0 flex-1 uppercase" autoCapitalize="characters" />
                <button onClick={() => void applyCoupon()} disabled={checking || !code.trim()} className="h-12 rounded-xl bg-ink px-4 text-sm font-bold text-white disabled:opacity-50">{checking ? '…' : 'Aplicar'}</button>
              </div>
            )}
            {couponMsg && <p className="mt-1.5 text-[13px] font-semibold text-red-700" role="alert">{couponMsg}</p>}
          </section>
        )}

        <section className="card p-4">
          <h2 className="mb-2.5 text-lg font-extrabold">Como deseja receber?</h2>
          <FulfillmentPicker draft={draft} update={update} />
        </section>

        <section className="card p-4">
          <label htmlFor="obs-pedido" className="text-lg font-extrabold">Observações do pedido</label>
          <textarea id="obs-pedido" rows={2} maxLength={300} value={draft.notes} onChange={(e) => update({ notes: e.target.value })} placeholder="Algo que a loja precise saber?" className="field mt-2 h-auto resize-none py-3" />
        </section>

        <section className="card flex flex-col gap-2 p-4 text-[15px]" aria-label="Resumo">
          <h2 className="mb-1 text-lg font-extrabold">Resumo do pedido</h2>
          <Row label="Subtotal" value={formatBRL(totals.subtotal)} />
          {totals.discount > 0 && <Row label="Desconto" value={`- ${formatBRL(totals.discount)}`} />}
          {draft.fulfillment === 'delivery' && <Row label="Taxa de entrega" value={totals.needsZone ? 'escolha o bairro' : totals.fee ? formatBRL(totals.fee) : 'Grátis'} />}
          <div className="my-1 h-px bg-zinc-100" />
          <div className="flex items-baseline justify-between">
            <span className="font-display text-2xl">Total</span>
            <span className="text-2xl font-extrabold text-brand">{formatBRL(totals.total)}</span>
          </div>
          {totals.belowMin && <p className="text-[13px] font-semibold text-red-700">Pedido mínimo de {formatBRL(totals.minOrder)}.</p>}
        </section>
      </div>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-zinc-100 bg-white px-4 pt-3">
        <div className="mx-auto max-w-3xl">
          <button
            onClick={() => navigate('/checkout')}
            disabled={totals.belowMin}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-btn text-[17px] font-extrabold text-white transition hover:brightness-95 disabled:opacity-50"
          >
            Continuar para o checkout <ArrowRight className="h-5 w-5" strokeWidth={2.4} />
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-zinc-700">{label}</span>
      <span>{value}</span>
    </div>
  );
}
