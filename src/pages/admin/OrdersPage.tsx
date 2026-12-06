import { useCallback, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { MessageCircle, Phone, Printer, Search, XCircle, ChevronRight, Clock } from 'lucide-react';
import { supabase, errorMessage } from '@/lib/supabase';
import { formatBRL } from '@/lib/money';
import { formatDateTime, formatTime, maskPhone, orderNumber, timeAgo } from '@/lib/format';
import { nextStatus, STATUS_FLOW, STATUS_LABEL, STATUS_STYLE } from '@/lib/status';
import { whatsappUrl } from '@/lib/whatsapp';
import { Modal } from '@/components/ui/Modal';
import { Alert, EmptyState, Spinner, useToast } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { PageTitle, Segmented } from '@/components/admin/ui';
import { Ticket } from '@/components/admin/Ticket';
import { useLive } from './AdminApp';
import type { OrderStatus, OrderStatusHistory, OrderWithItems, PaymentMethod, StoreSettings } from '@/types/db';

type Range = 'today' | '7d' | '30d' | 'custom';
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export default function OrdersPage() {
  const toast = useToast();
  const { version, highlighted, acknowledge } = useLive();
  const [view, setView] = useState<'kanban' | 'list'>(() => (localStorage.getItem('cdr-orders-view') as 'kanban' | 'list') || 'kanban');
  const [range, setRange] = useState<Range>('today');
  const [from, setFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [payment, setPayment] = useState('');
  const [q, setQ] = useState('');
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [payments, setPayments] = useState<PaymentMethod[]>([]);
  const [store, setStore] = useState<StoreSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [printing, setPrinting] = useState<OrderWithItems | null>(null);
  const [width, setWidth] = useState<58 | 80>(() => (Number(localStorage.getItem('cdr-print-width')) === 58 ? 58 : 80));

  useEffect(() => localStorage.setItem('cdr-orders-view', view), [view]);
  useEffect(() => localStorage.setItem('cdr-print-width', String(width)), [width]);
  useEffect(() => {
    void supabase.from('payment_methods').select('*').order('sort_order').then(({ data }) => setPayments((data ?? []) as PaymentMethod[]));
    void supabase.from('store_settings').select('*').eq('id', 1).single().then(({ data }) => setStore(data as StoreSettings));
  }, []);

  const bounds = useMemo(() => {
    const now = new Date();
    if (range === 'today') return [startOfDay(now), null] as const;
    if (range === '7d') return [new Date(startOfDay(now).getTime() - 6 * 86400000), null] as const;
    if (range === '30d') return [new Date(startOfDay(now).getTime() - 29 * 86400000), null] as const;
    return [new Date(`${from}T00:00:00`), new Date(`${to}T23:59:59`)] as const;
  }, [range, from, to]);

  const load = useCallback(async () => {
    let query = supabase
      .from('orders')
      .select('*, order_items(*, order_item_addons(*))')
      .gte('created_at', bounds[0].toISOString())
      .order('created_at', { ascending: false })
      .limit(500);
    if (bounds[1]) query = query.lte('created_at', bounds[1].toISOString());
    if (status) query = query.eq('status', status);
    if (payment) query = query.eq('payment_method_code', payment);
    const { data, error: err } = await query;
    if (err) setError(errorMessage(err));
    else {
      setOrders((data ?? []) as OrderWithItems[]);
      setError(null);
    }
    setLoading(false);
  }, [bounds, status, payment]);

  useEffect(() => {
    void load();
  }, [load, version]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase().replace('#', '');
    if (!term) return orders;
    return orders.filter((o) => o.customer_name.toLowerCase().includes(term) || String(o.number) === term.replace(/^0+/, '') || o.customer_phone.includes(term.replace(/\D/g, '') || '¬'));
  }, [orders, q]);

  const changeStatus = async (o: OrderWithItems, next: OrderStatus, reason?: string) => {
    const patch: Record<string, unknown> = { status: next };
    if (next === 'canceled') patch.cancel_reason = reason ?? null;
    setOrders((list) => list.map((x) => (x.id === o.id ? { ...x, status: next } : x)));
    const { error: err } = await supabase.from('orders').update(patch).eq('id', o.id);
    if (err) {
      toast(errorMessage(err), 'error');
      void load();
      return;
    }
    if (['confirmed', 'canceled'].includes(next)) acknowledge(o.id);
    toast(`${orderNumber(o.number)}: ${STATUS_LABEL[next]}`, 'success');
  };

  const print = (o: OrderWithItems) => {
    flushSync(() => setPrinting(o));
    window.print();
    setPrinting(null);
  };

  const open = orders.find((o) => o.id === openId) ?? null;

  return (
    <div>
      <PageTitle
        title="Pedidos"
        subtitle="Atualiza sozinho quando chega pedido novo."
        actions={<Segmented label="Visualização" value={view} onChange={setView} options={[{ value: 'kanban', label: 'Kanban' }, { value: 'list', label: 'Lista' }]} />}
      />

      <div className="mb-4 flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white p-3 lg:flex-row lg:flex-wrap lg:items-end">
        <div className="relative min-w-0 flex-1 lg:min-w-[220px]">
          <label htmlFor="busca-pedido" className="sr-only">Buscar por nome, telefone ou número</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" aria-hidden />
          <input id="busca-pedido" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, telefone ou nº do pedido" className="field pl-9" />
        </div>
        <Segmented label="Período" value={range} onChange={setRange} options={[{ value: 'today', label: 'Hoje' }, { value: '7d', label: '7 dias' }, { value: '30d', label: '30 dias' }, { value: 'custom', label: 'Datas' }]} />
        {range === 'custom' && (
          <div className="flex gap-2">
            <input type="date" aria-label="De" value={from} onChange={(e) => setFrom(e.target.value)} className="field w-auto" />
            <input type="date" aria-label="Até" value={to} onChange={(e) => setTo(e.target.value)} className="field w-auto" />
          </div>
        )}
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as OrderStatus | '')} className="field lg:w-48">
          <option value="">Todos os status</option>
          {STATUS_FLOW.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <select aria-label="Pagamento" value={payment} onChange={(e) => setPayment(e.target.value)} className="field lg:w-44">
          <option value="">Todos os pagamentos</option>
          {payments.map((p) => <option key={p.code} value={p.code}>{p.label}</option>)}
        </select>
      </div>

      {error && <div className="mb-3"><Alert kind="error">{error}</Alert></div>}
      {loading ? (
        <Spinner />
      ) : filtered.length === 0 ? (
        <EmptyState title="Nenhum pedido neste período" text="Os pedidos aparecem aqui na hora, sem recarregar a página." />
      ) : view === 'kanban' ? (
        <div className="-mx-3 flex gap-3 overflow-x-auto px-3 pb-3 sm:mx-0 sm:px-0">
          {STATUS_FLOW.filter((s) => !status || s === status).map((s) => {
            const col = filtered.filter((o) => o.status === s);
            if (!col.length && ['canceled', 'new', 'awaiting_confirmation'].includes(s) && !status) {
              if (s === 'canceled') return null;
            }
            return (
              <section key={s} aria-label={STATUS_LABEL[s]} className={`flex w-[280px] shrink-0 flex-col rounded-2xl border-t-4 bg-zinc-200/60 ${STATUS_STYLE[s].column}`}>
                <h2 className="flex items-center justify-between px-3 py-2.5 text-sm font-extrabold">
                  {STATUS_LABEL[s]} <span className="rounded-full bg-white px-2 py-0.5 text-xs">{col.length}</span>
                </h2>
                <div className="flex flex-col gap-2 px-2 pb-2">
                  {col.map((o) => (
                    <OrderCard key={o.id} order={o} highlight={highlighted.has(o.id)} onOpen={() => setOpenId(o.id)} onAdvance={(n) => void changeStatus(o, n)} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-600">
              <tr>
                <th className="px-3 py-2.5">Pedido</th>
                <th className="px-3 py-2.5">Cliente</th>
                <th className="px-3 py-2.5">Recebimento</th>
                <th className="px-3 py-2.5">Pagamento</th>
                <th className="px-3 py-2.5 text-right">Total</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filtered.map((o) => (
                <tr key={o.id} className={highlighted.has(o.id) ? 'bg-amber-50' : 'hover:bg-zinc-50'}>
                  <td className="px-3 py-2.5 font-extrabold">{orderNumber(o.number)}<div className="text-xs font-normal text-zinc-500">{formatDateTime(o.created_at)}</div></td>
                  <td className="px-3 py-2.5">{o.customer_name}<div className="text-xs text-zinc-500">{maskPhone(o.customer_phone)}</div></td>
                  <td className="px-3 py-2.5">{o.fulfillment === 'delivery' ? `Entrega · ${o.address?.neighborhood ?? ''}` : 'Retirada'}</td>
                  <td className="px-3 py-2.5">{o.payment_method_label}</td>
                  <td className="px-3 py-2.5 text-right font-bold">{formatBRL(o.total_cents)}</td>
                  <td className="px-3 py-2.5"><span className={`rounded-full px-2 py-1 text-xs font-bold ${STATUS_STYLE[o.status].badge}`}>{STATUS_LABEL[o.status]}</span></td>
                  <td className="px-3 py-2.5 text-right"><button onClick={() => setOpenId(o.id)} className="h-9 rounded-lg px-3 font-bold text-brand hover:bg-red-50">Abrir</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {open && (
        <OrderDetail
          order={open}
          store={store}
          width={width}
          setWidth={setWidth}
          onClose={() => setOpenId(null)}
          onStatus={(n, r) => void changeStatus(open, n, r)}
          onPrint={() => print(open)}
        />
      )}
      {printing && <Ticket order={printing} width={width} store={store} />}
    </div>
  );
}

function OrderCard({ order: o, highlight, onOpen, onAdvance }: { order: OrderWithItems; highlight: boolean; onOpen: () => void; onAdvance: (s: OrderStatus) => void }) {
  const next = nextStatus(o.status, o.fulfillment);
  const items = o.order_items.reduce((n, i) => n + i.quantity, 0);
  return (
    <article className={`rounded-xl bg-white p-3 shadow-sm ${highlight ? 'pulse-new ring-2 ring-brand' : ''}`}>
      <button onClick={onOpen} className="block w-full text-left">
        <div className="flex items-center justify-between">
          <span className="font-extrabold">{orderNumber(o.number)}</span>
          <span className="flex items-center gap-1 text-xs text-zinc-500"><Clock className="h-3 w-3" aria-hidden />{timeAgo(o.created_at)}</span>
        </div>
        <p className="mt-0.5 truncate text-sm font-semibold">{o.customer_name}</p>
        <p className="text-xs text-zinc-600">{items} {items === 1 ? 'item' : 'itens'} · {o.fulfillment === 'delivery' ? `Entrega${o.address?.neighborhood ? ` · ${o.address.neighborhood}` : ''}` : 'Retirada'}</p>
        <div className="mt-1.5 flex items-center justify-between">
          <span className="font-extrabold">{formatBRL(o.total_cents)}</span>
          <span className="text-xs text-zinc-600">{o.payment_method_label}</span>
        </div>
        {o.scheduled_for && <p className="mt-1 rounded-md bg-violet-50 px-2 py-1 text-xs font-bold text-violet-800">Agendado {formatDateTime(o.scheduled_for)}</p>}
      </button>
      {next && (
        <button onClick={() => onAdvance(next)} className="mt-2 flex h-10 w-full items-center justify-center gap-1 rounded-lg bg-ink text-sm font-bold text-white hover:bg-zinc-800">
          {o.status === 'new' || o.status === 'awaiting_confirmation' ? 'Confirmar pedido' : STATUS_LABEL[next]} <ChevronRight className="h-4 w-4" />
        </button>
      )}
    </article>
  );
}

function OrderDetail({ order: o, store, width, setWidth, onClose, onStatus, onPrint }: {
  order: OrderWithItems; store: StoreSettings | null; width: 58 | 80; setWidth: (w: 58 | 80) => void;
  onClose: () => void; onStatus: (s: OrderStatus, reason?: string) => void; onPrint: () => void;
}) {
  const [history, setHistory] = useState<OrderStatusHistory[]>([]);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const next = nextStatus(o.status, o.fulfillment);

  useEffect(() => {
    void supabase.from('order_status_history').select('*').eq('order_id', o.id).order('created_at').then(({ data }) => setHistory((data ?? []) as OrderStatusHistory[]));
  }, [o.id, o.status]);

  const contact = whatsappUrl(o.customer_phone, `Olá, ${o.customer_name.split(' ')[0]}! Aqui é do ${store?.name ?? 'restaurante'}, sobre o seu pedido ${orderNumber(o.number)}.`);
  const track = `${window.location.origin}/pedido/${o.public_token}`;

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={`Pedido ${orderNumber(o.number)}`}
      footer={
        <div className="flex flex-wrap gap-2 pb-1">
          {next && <Button onClick={() => onStatus(next)}>{o.status === 'new' || o.status === 'awaiting_confirmation' ? 'Confirmar pedido' : `Marcar: ${STATUS_LABEL[next]}`}</Button>}
          <Button variant="outline" onClick={onPrint}><Printer className="h-4 w-4" />Imprimir</Button>
          <select aria-label="Largura da impressora" value={width} onChange={(e) => setWidth(Number(e.target.value) as 58 | 80)} className="field h-12 w-auto">
            <option value={80}>80 mm</option>
            <option value={58}>58 mm</option>
          </select>
          {o.status !== 'canceled' && o.status !== 'completed' && <Button variant="ghost" className="text-red-700" onClick={() => setCancelOpen(true)}><XCircle className="h-4 w-4" />Cancelar</Button>}
        </div>
      }
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_260px]">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${STATUS_STYLE[o.status].badge}`}>{STATUS_LABEL[o.status]}</span>
            <span className="text-sm text-zinc-600">{formatDateTime(o.created_at)}</span>
            {o.source_mode === 'both' && <span className="rounded-full bg-green-50 px-2 py-1 text-xs font-bold text-green-800">também via WhatsApp</span>}
          </div>
          {o.scheduled_for && <Alert kind="warning">Agendado para {formatDateTime(o.scheduled_for)}</Alert>}
          <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
            {o.order_items.map((i) => (
              <li key={i.id} className="p-3 text-sm">
                <div className="flex justify-between gap-2 font-bold"><span>{i.quantity}x {i.product_name}{i.variant_name ? ` (${i.variant_name})` : ''}</span><span>{formatBRL(i.line_total_cents)}</span></div>
                {(i.order_item_addons ?? []).map((a) => <p key={a.id} className="text-zinc-700">+ {a.quantity > 1 ? `${a.quantity}x ` : ''}{a.addon_name} {a.unit_price_cents ? `(${formatBRL(a.unit_price_cents * a.quantity)})` : ''}</p>)}
                {i.removed_ingredients.map((r) => <p key={r} className="font-semibold text-red-700">– sem {r.toLowerCase()}</p>)}
                {i.notes && <p className="mt-0.5 rounded bg-amber-50 px-2 py-1 text-amber-900">Obs.: {i.notes}</p>}
              </li>
            ))}
          </ul>
          <div className="space-y-1 text-sm">
            <Line k="Subtotal" v={formatBRL(o.subtotal_cents)} />
            {o.discount_cents > 0 && <Line k={`Desconto${o.coupon_code ? ` (${o.coupon_code})` : ''}`} v={`- ${formatBRL(o.discount_cents)}`} />}
            {o.fulfillment === 'delivery' && <Line k="Taxa de entrega" v={formatBRL(o.delivery_fee_cents)} />}
            <div className="flex justify-between text-base font-extrabold"><span>Total</span><span>{formatBRL(o.total_cents)}</span></div>
          </div>
          {o.notes && <Alert kind="warning"><b>Observações:</b> {o.notes}</Alert>}
        </div>
        <div className="flex flex-col gap-3 text-sm">
          <div className="rounded-xl bg-zinc-50 p-3">
            <p className="font-extrabold">{o.customer_name}</p>
            <p>{maskPhone(o.customer_phone)}</p>
            <div className="mt-2 flex gap-2">
              <a href={contact} target="_blank" rel="noopener noreferrer" className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-ok font-bold text-white"><MessageCircle className="h-4 w-4" />WhatsApp</a>
              <a href={`tel:+55${o.customer_phone}`} className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-300 bg-white" aria-label="Ligar"><Phone className="h-4 w-4" /></a>
            </div>
          </div>
          <div className="rounded-xl bg-zinc-50 p-3">
            <p className="text-xs font-bold text-zinc-500">{o.fulfillment === 'delivery' ? 'ENTREGA' : 'RETIRADA NO BALCÃO'}</p>
            {o.address && (
              <>
                <p>{o.address.street}, {o.address.number}</p>
                <p>{o.address.neighborhood}{o.address.city ? ` — ${o.address.city}` : ''}</p>
                {o.address.complement && <p>Compl.: {o.address.complement}</p>}
                {o.address.reference && <p>Ref.: {o.address.reference}</p>}
                <a className="mt-1 inline-block font-bold text-brand underline" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${o.address.street}, ${o.address.number}, ${o.address.neighborhood}, ${o.address.city ?? ''}`)}`}>Abrir no mapa</a>
              </>
            )}
          </div>
          <div className="rounded-xl bg-zinc-50 p-3">
            <p className="text-xs font-bold text-zinc-500">PAGAMENTO</p>
            <p>{o.payment_method_label}</p>
            {o.change_for_cents ? <p>Troco para {formatBRL(o.change_for_cents)} → levar <b>{formatBRL(o.change_for_cents - o.total_cents)}</b></p> : null}
          </div>
          <div className="rounded-xl bg-zinc-50 p-3">
            <p className="mb-1 text-xs font-bold text-zinc-500">ALTERAR STATUS</p>
            <select aria-label="Status do pedido" value={o.status} onChange={(e) => (e.target.value === 'canceled' ? setCancelOpen(true) : onStatus(e.target.value as OrderStatus))} className="field h-11">
              {STATUS_FLOW.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </div>
          <div className="rounded-xl bg-zinc-50 p-3">
            <p className="mb-1 text-xs font-bold text-zinc-500">HISTÓRICO</p>
            <ol className="space-y-1">
              {history.map((h) => (
                <li key={h.id} className="flex justify-between gap-2"><span>{STATUS_LABEL[h.to_status]}</span><span className="text-zinc-500">{formatTime(h.created_at)}</span></li>
              ))}
            </ol>
          </div>
          <button onClick={() => void navigator.clipboard?.writeText(track)} className="text-left text-xs font-bold text-zinc-600 underline">Copiar link de acompanhamento</button>
        </div>
      </div>

      {cancelOpen && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3">
          <label htmlFor="motivo" className="label">Motivo do cancelamento</label>
          <input id="motivo" className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: cliente desistiu" maxLength={200} />
          <div className="mt-2 flex gap-2">
            <Button variant="danger" onClick={() => { onStatus('canceled', reason.trim() || 'Cancelado pela loja'); setCancelOpen(false); }}>Cancelar pedido</Button>
            <Button variant="ghost" onClick={() => setCancelOpen(false)}>Voltar</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

const Line = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between text-zinc-700"><span>{k}</span><span>{v}</span></div>
);
