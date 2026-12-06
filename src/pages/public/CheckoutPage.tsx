import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { CheckCircle2, MapPin } from 'lucide-react';
import { PageHeader } from '@/components/menu/PageHeader';
import { FulfillmentPicker } from '@/components/menu/FulfillmentPicker';
import { WhatsAppIcon } from '@/components/menu/icons';
import { MoneyField, TextArea, TextField } from '@/components/ui/Field';
import { Alert, Spinner } from '@/components/ui/Feedback';
import { cartLineTotal, useCart } from '@/store/CartProvider';
import { useStore } from '@/store/StoreProvider';
import { resetDraftAfterOrder, useCheckoutDraft } from '@/store/checkoutDraft';
import { useTotals } from '@/hooks/useTotals';
import { createOrder, newIdempotencyKey } from '@/services/orders';
import { buildOrderMessage, receiptToMessage, whatsappUrl, type WhatsAppOrder } from '@/lib/whatsapp';
import { formatBRL } from '@/lib/money';
import { isValidPhone, maskPhone, onlyDigits, sanitizeText } from '@/lib/format';
import { errorMessage } from '@/lib/supabase';
import { isStoreOpen } from '@/lib/hours';

type Errors = Partial<Record<'name' | 'phone' | 'zone' | 'street' | 'number' | 'payment' | 'change' | 'schedule' | 'form', string>>;

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { catalog, isOpen } = useStore();
  const { items, count, clear } = useCart();
  const [draft, update] = useCheckoutDraft();
  const totals = useTotals(draft);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [needChange, setNeedChange] = useState(draft.change != null);
  const [schedule, setSchedule] = useState(!!draft.scheduled_for);
  const [waSent, setWaSent] = useState<string | null>(null);
  const lock = useRef(false);

  const s = catalog?.settings;
  const payment = catalog?.payments.find((p) => p.code === draft.payment) ?? null;

  useEffect(() => {
    document.title = `Finalizar pedido — ${s?.name ?? ''}`;
  }, [s?.name]);

  // garante uma modalidade válida
  useEffect(() => {
    if (!s) return;
    if (draft.fulfillment === 'delivery' && !s.delivery_enabled && s.pickup_enabled) update({ fulfillment: 'pickup' });
    if (draft.fulfillment === 'pickup' && !s.pickup_enabled && s.delivery_enabled) update({ fulfillment: 'delivery' });
  }, [s, draft.fulfillment, update]);

  const minSchedule = useMemo(() => {
    const d = new Date(Date.now() + 30 * 60000);
    d.setSeconds(0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }, []);

  if (!catalog || !s) return <Spinner />;
  if (!count && !waSent) return <Navigate to="/carrinho" replace />;

  const mode = s.order_mode;

  const validate = (): Errors => {
    const e: Errors = {};
    if (sanitizeText(draft.name, 80).length < 2) e.name = 'Informe seu nome.';
    if (!isValidPhone(draft.phone)) e.phone = 'Informe um WhatsApp válido com DDD.';
    if (draft.fulfillment === 'delivery') {
      if (!totals.zone) e.zone = 'Escolha o bairro.';
      if (sanitizeText(draft.street, 120).length < 3) e.street = 'Informe a rua.';
      if (!draft.number.trim()) e.number = 'Informe o número.';
    }
    if (!payment) e.payment = 'Escolha a forma de pagamento.';
    if (payment?.allows_change && needChange && (draft.change == null || draft.change < totals.total)) {
      e.change = `O troco deve ser para um valor acima de ${formatBRL(totals.total)}.`;
    }
    if (schedule) {
      const at = draft.scheduled_for ? new Date(draft.scheduled_for) : null;
      if (!at || at.getTime() < Date.now() + 15 * 60000) e.schedule = 'Escolha um horário com pelo menos 15 minutos de antecedência.';
      else if (!isStoreOpen(s, catalog.hours, catalog.special, at)) e.schedule = 'A loja estará fechada nesse horário.';
    } else if (!isOpen) {
      e.form = s.scheduled_orders_enabled ? 'A loja está fechada agora. Você pode agendar o pedido.' : 'A loja está fechada agora. Volte no horário de funcionamento.';
    }
    if (totals.belowMin) e.form = `Pedido mínimo de ${formatBRL(totals.minOrder)}.`;
    return e;
  };

  const submit = async () => {
    if (lock.current) return; // impede clique duplo
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      setTimeout(() => document.querySelector('[aria-invalid="true"], [role="alert"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
      return;
    }
    const address = draft.fulfillment === 'delivery' && totals.zone
      ? {
          street: sanitizeText(draft.street, 120),
          number: sanitizeText(draft.number, 20),
          neighborhood: totals.zone.neighborhood,
          city: totals.zone.city,
          complement: sanitizeText(draft.complement, 120),
          reference: sanitizeText(draft.reference, 160)
        }
      : null;
    const scheduledIso = schedule && draft.scheduled_for ? new Date(draft.scheduled_for).toISOString() : null;

    // ---------- MODO 1: somente WhatsApp (nada é gravado no painel) ----------
    if (mode === 'whatsapp') {
      const msg: WhatsAppOrder = {
        storeName: s.name,
        header: s.whatsapp_message_header,
        footer: s.whatsapp_message_footer,
        customer: { name: sanitizeText(draft.name, 80), phone: onlyDigits(draft.phone) },
        items: items.map((i) => ({
          quantity: i.quantity,
          name: i.name,
          variant: i.variant_name,
          addons: i.addons.map((a) => ({ name: a.name, quantity: a.quantity, price_cents: a.price_cents })),
          removed: i.removed.map((r) => r.name),
          notes: i.notes,
          line_total_cents: cartLineTotal(i)
        })),
        subtotal_cents: totals.subtotal,
        discount_cents: 0,
        delivery_fee_cents: totals.fee,
        total_cents: totals.subtotal + totals.fee,
        fulfillment: draft.fulfillment,
        address,
        payment_label: payment!.label,
        change_for_cents: payment!.allows_change && needChange ? draft.change : null,
        notes: sanitizeText(draft.notes, 300),
        scheduled_for: scheduledIso
      };
      const url = whatsappUrl(s.whatsapp_number, buildOrderMessage(msg));
      setWaSent(url);
      window.open(url, '_blank', 'noopener');
      return;
    }

    // ---------- MODOS 2 e 3: grava no banco pela função segura ----------
    lock.current = true;
    setSending(true);
    const key = draft.attemptKey ?? newIdempotencyKey();
    if (!draft.attemptKey) update({ attemptKey: key }); // mesma chave se a conexão cair e o cliente tentar de novo
    try {
      const receipt = await createOrder({
        idempotency_key: key,
        customer: { name: sanitizeText(draft.name, 80), phone: onlyDigits(draft.phone) },
        fulfillment: draft.fulfillment,
        address: address && totals.zone ? { zone_id: totals.zone.id, street: address.street, number: address.number, complement: address.complement, reference: address.reference } : null,
        payment_method: payment!.code,
        change_for_cents: payment!.allows_change && needChange ? draft.change : null,
        notes: sanitizeText(draft.notes, 300),
        coupon_code: draft.coupon?.code ?? null,
        scheduled_for: scheduledIso,
        items: items.map((i) => ({
          product_id: i.product_id,
          variant_id: i.variant_id,
          quantity: i.quantity,
          addons: i.addons.map((a) => ({ addon_id: a.addon_id, quantity: a.quantity })),
          removed_ingredient_ids: i.removed.map((r) => r.id),
          notes: i.notes
        }))
      });
      // o recibo (valores do servidor) fica salvo para reenviar ao WhatsApp
      const trackingUrl = s.tracking_enabled ? `${window.location.origin}/pedido/${receipt.token}` : null;
      const waText = buildOrderMessage(receiptToMessage(receipt, { name: s.name, header: s.whatsapp_message_header, footer: s.whatsapp_message_footer }, trackingUrl));
      sessionStorage.setItem(`cdr-order-${receipt.token}`, JSON.stringify({ number: receipt.number, waText, mode }));
      clear();
      resetDraftAfterOrder();
      navigate(`/pedido/${receipt.token}`, { replace: true, state: { justCreated: true, openWhatsApp: mode === 'both' } });
    } catch (err) {
      setErrors({ form: errorMessage(err) });
      setTimeout(() => document.querySelector('[role="alert"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
    } finally {
      lock.current = false;
      setSending(false);
    }
  };

  // tela depois de abrir o WhatsApp no modo 1
  if (waSent) {
    return (
      <div className="min-h-screen">
        <PageHeader title="Quase lá!" back="/" />
        <div className="mx-auto flex max-w-md flex-col items-center gap-4 p-6 text-center">
          <CheckCircle2 className="h-16 w-16 text-ok" aria-hidden />
          <h2 className="text-2xl font-extrabold">Seu pedido está pronto no WhatsApp</h2>
          <p className="text-zinc-700">
            Abrimos o WhatsApp da loja com tudo preenchido. <b>Toque em Enviar lá</b> para o pedido chegar até a gente.
          </p>
          <a href={waSent} target="_blank" rel="noopener noreferrer" className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-ok text-[17px] font-extrabold text-white">
            <WhatsAppIcon /> Abrir WhatsApp de novo
          </a>
          <button onClick={() => { clear(); resetDraftAfterOrder(); navigate('/'); }} className="h-12 w-full rounded-xl border border-zinc-300 bg-white font-bold">
            Já enviei — voltar ao cardápio
          </button>
        </div>
      </div>
    );
  }

  const cta = mode === 'panel' ? 'Enviar pedido' : 'Enviar no WhatsApp';

  return (
    <div className="min-h-screen pb-40">
      <PageHeader title="Finalizar pedido" back="/carrinho" />
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="mx-auto flex max-w-3xl flex-col gap-3.5 p-4 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start"
      >
        <div className="flex flex-col gap-3.5">
          <section className="card flex flex-col gap-3 p-4">
            <h2 className="text-lg font-extrabold">Seus dados</h2>
            <TextField label="Nome" autoComplete="name" value={draft.name} onChange={(e) => update({ name: e.target.value })} error={errors.name} placeholder="Como podemos te chamar?" maxLength={80} />
            <TextField label="WhatsApp" type="tel" inputMode="tel" autoComplete="tel-national" value={draft.phone} onChange={(e) => update({ phone: maskPhone(e.target.value) })} error={errors.phone} placeholder="(51) 99999-9999" />
            <p className="text-xs text-zinc-600">Não precisa criar conta. Usamos seu telefone só para falar sobre este pedido.</p>
          </section>

          <section className="card p-4">
            <h2 className="mb-2.5 text-lg font-extrabold">Como deseja receber?</h2>
            <FulfillmentPicker draft={draft} update={update} error={errors.zone} />
            {draft.fulfillment === 'delivery' && (
              <div className="mt-3 grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <TextField label="Rua" autoComplete="address-line1" value={draft.street} onChange={(e) => update({ street: e.target.value })} error={errors.street} maxLength={120} />
                </div>
                <TextField label="Número" inputMode="numeric" value={draft.number} onChange={(e) => update({ number: e.target.value })} error={errors.number} maxLength={20} />
                <div className="col-span-3">
                  <TextField label="Complemento" optional value={draft.complement} onChange={(e) => update({ complement: e.target.value })} placeholder="Casa, apto, bloco" maxLength={120} />
                </div>
                <div className="col-span-3">
                  <TextField label="Ponto de referência" optional value={draft.reference} onChange={(e) => update({ reference: e.target.value })} placeholder="Perto de…" maxLength={160} />
                </div>
              </div>
            )}
            {draft.fulfillment === 'pickup' && s.address && (
              <p className="mt-3 flex gap-2 rounded-xl bg-zinc-50 p-3 text-sm text-zinc-800">
                <MapPin className="h-5 w-5 shrink-0 text-brand" aria-hidden /> Retire em {s.address}{s.city ? `, ${s.city}` : ''}.
              </p>
            )}
          </section>

          <section className="card p-4">
            <h2 className="text-lg font-extrabold">Pagamento</h2>
            <p className="mb-3 text-xs text-zinc-600">Você paga na entrega ou na retirada.</p>
            <div role="radiogroup" aria-label="Forma de pagamento" className="flex flex-wrap gap-2">
              {catalog.payments.map((p) => {
                const on = draft.payment === p.code;
                return (
                  <button key={p.id} type="button" role="radio" aria-checked={on} onClick={() => update({ payment: p.code })} className={`h-11 rounded-xl border px-4 text-sm font-bold ${on ? 'border-ink bg-ink text-white' : 'border-zinc-300 bg-white'}`}>
                    {p.label}
                  </button>
                );
              })}
            </div>
            {errors.payment && <p className="mt-1.5 text-[13px] font-semibold text-red-700" role="alert">{errors.payment}</p>}
            {payment?.allows_change && (
              <div className="mt-4">
                <label className="flex items-center gap-2.5 text-[15px] font-semibold">
                  <input type="checkbox" checked={needChange} onChange={(e) => { setNeedChange(e.target.checked); if (!e.target.checked) update({ change: null }); }} className="h-5 w-5 accent-[rgb(var(--c-primary))]" />
                  Preciso de troco
                </label>
                {needChange && (
                  <div className="mt-2.5">
                    <MoneyField label="Troco para quanto?" valueCents={draft.change} onChangeCents={(v) => update({ change: v })} allowEmpty error={errors.change} />
                  </div>
                )}
              </div>
            )}
          </section>

          {s.scheduled_orders_enabled && mode !== 'whatsapp' && (
            <section className="card p-4">
              <label className="flex items-center gap-2.5 text-[15px] font-bold">
                <input type="checkbox" checked={schedule} onChange={(e) => { setSchedule(e.target.checked); if (!e.target.checked) update({ scheduled_for: '' }); }} className="h-5 w-5 accent-[rgb(var(--c-primary))]" />
                Agendar para mais tarde
              </label>
              {schedule && (
                <div className="mt-3">
                  <TextField label="Data e horário" type="datetime-local" min={minSchedule} value={draft.scheduled_for} onChange={(e) => update({ scheduled_for: e.target.value })} error={errors.schedule} />
                </div>
              )}
            </section>
          )}

          <section className="card p-4">
            <TextArea label="Observações do pedido" optional value={draft.notes} onChange={(e) => update({ notes: e.target.value })} maxLength={300} rows={2} placeholder="Algo que a loja precise saber?" />
          </section>
        </div>

        <aside className="card flex flex-col gap-2 p-4 text-[14px] lg:sticky lg:top-20" aria-label="Resumo">
          <h2 className="mb-1 text-lg font-extrabold">Resumo</h2>
          {items.map((i) => (
            <div key={i.key} className="flex justify-between gap-2">
              <span className="text-zinc-700">{i.quantity}x {i.name}</span>
              <span className="shrink-0">{formatBRL(cartLineTotal(i))}</span>
            </div>
          ))}
          <div className="my-1 h-px bg-zinc-100" />
          <div className="flex justify-between"><span className="text-zinc-700">Subtotal</span><span>{formatBRL(totals.subtotal)}</span></div>
          {mode !== 'whatsapp' && totals.discount > 0 && <div className="flex justify-between"><span className="text-zinc-700">Desconto ({draft.coupon?.code})</span><span>- {formatBRL(totals.discount)}</span></div>}
          {draft.fulfillment === 'delivery' && <div className="flex justify-between"><span className="text-zinc-700">Taxa de entrega</span><span>{totals.needsZone ? '—' : totals.fee ? formatBRL(totals.fee) : 'Grátis'}</span></div>}
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-display text-2xl">Total</span>
            <span className="text-2xl font-extrabold text-brand">{formatBRL(mode === 'whatsapp' ? totals.subtotal + totals.fee : totals.total)}</span>
          </div>
          <Link to="/carrinho" className="mt-1 text-sm font-bold text-brand underline">Editar itens</Link>
        </aside>

        <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-zinc-100 bg-white px-4 pt-3 lg:col-span-2">
          <div className="mx-auto max-w-3xl">
            {errors.form && <div className="mb-2"><Alert kind="error">{errors.form}</Alert></div>}
            <button
              type="submit"
              disabled={sending}
              className={`flex h-14 w-full items-center justify-center gap-2.5 rounded-xl text-[16px] font-extrabold text-white transition hover:brightness-95 disabled:opacity-60 ${mode === 'panel' ? 'bg-btn' : 'bg-ok'}`}
            >
              {sending ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden /> : mode !== 'panel' && <WhatsAppIcon />}
              {sending ? 'Enviando…' : `${cta} · ${formatBRL(mode === 'whatsapp' ? totals.subtotal + totals.fee : totals.total)}`}
            </button>
            {mode !== 'panel' && <p className="mt-1.5 text-center text-xs text-zinc-600">O WhatsApp abre com o pedido pronto. É só tocar em <b>Enviar</b> lá.</p>}
          </div>
        </div>
      </form>
    </div>
  );
}
