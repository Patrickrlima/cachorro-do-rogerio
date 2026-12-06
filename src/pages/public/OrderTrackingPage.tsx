import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Check, RefreshCw } from 'lucide-react';
import { WhatsAppIcon } from '@/components/menu/icons';
import { Alert, EmptyState, Spinner } from '@/components/ui/Feedback';
import { useStore } from '@/store/StoreProvider';
import { getOrderByToken } from '@/services/orders';
import { whatsappUrl } from '@/lib/whatsapp';
import { formatBRL } from '@/lib/money';
import { formatTime, orderNumber } from '@/lib/format';
import { PUBLIC_STEPS, STATUS_LABEL } from '@/lib/status';
import { errorMessage } from '@/lib/supabase';
import type { PublicOrder } from '@/types/db';

const TEXT: Record<string, string> = {
  new: 'Recebemos seu pedido. A loja vai confirmar em instantes.',
  awaiting_confirmation: 'Recebemos seu pedido. A loja vai confirmar em instantes, aqui e pelo WhatsApp.',
  confirmed: 'A loja confirmou seu pedido e já vai começar o preparo.',
  preparing: 'Seu pedido está sendo preparado agora.',
  ready: 'Seu pedido está pronto para retirada!',
  out_for_delivery: 'Seu pedido saiu e está a caminho.',
  completed: 'Pedido concluído. Bom apetite!',
  canceled: 'Este pedido foi cancelado. Fale com a loja pelo WhatsApp se tiver dúvidas.'
};

export default function OrderTrackingPage() {
  const { token = '' } = useParams();
  const location = useLocation() as { state?: { justCreated?: boolean; openWhatsApp?: boolean } };
  const { catalog } = useStore();
  const [order, setOrder] = useState<PublicOrder | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const opened = useRef(false);

  const saved = (() => {
    try {
      return JSON.parse(sessionStorage.getItem(`cdr-order-${token}`) ?? 'null') as { number: number; waText: string; mode: string } | null;
    } catch {
      return null;
    }
  })();
  const s = catalog?.settings;
  const waLink = saved && s?.whatsapp_number ? whatsappUrl(s.whatsapp_number, saved.waText) : null;

  useEffect(() => {
    document.title = 'Acompanhar pedido';
    let alive = true;
    const load = async () => {
      try {
        const o = await getOrderByToken(token);
        if (alive) {
          setOrder(o);
          setError(null);
        }
      } catch (e) {
        if (alive) setError(errorMessage(e));
      }
    };
    void load();
    const t = setInterval(() => document.visibilityState === 'visible' && void load(), 20000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [token]);

  // Modo 3: depois de gravar o pedido, leva o cliente ao WhatsApp com a mensagem pronta (uma vez).
  useEffect(() => {
    if (opened.current || !location.state?.openWhatsApp || !waLink) return;
    const flag = `cdr-wa-opened-${token}`;
    if (sessionStorage.getItem(flag)) return;
    opened.current = true;
    sessionStorage.setItem(flag, '1');
    window.location.href = waLink;
  }, [location.state, waLink, token]);

  if (order === undefined && !error) return <Spinner label="Carregando seu pedido…" />;
  if (!order) {
    return (
      <div className="mx-auto max-w-md p-6">
        {error ? <Alert kind="error">{error}</Alert> : <EmptyState title="Pedido não encontrado" text="Confira se o link está completo." action={<Link to="/" className="font-bold text-brand underline">Ir para o cardápio</Link>} />}
      </div>
    );
  }

  const steps = PUBLIC_STEPS(order.fulfillment);
  const current = order.status === 'new' ? 'awaiting_confirmation' : order.status;
  const curIdx = steps.indexOf(current);
  const when = (st: string) => order.history.find((h) => h.status === st || (st === 'awaiting_confirmation' && h.status === 'new'))?.at;
  const showTimeline = s?.tracking_enabled !== false && order.status !== 'canceled';

  return (
    <div className="min-h-screen pb-10">
      <header className="bg-brand px-4 pb-14 pt-4 text-center text-white">
        <Link to="/" aria-label="Voltar ao cardápio">
          <img src={s?.logo_url || '/brand/logo.webp'} alt={s?.name ?? ''} className="mx-auto h-[87px] w-[84px] rounded-[18px] border-[3px] border-accent object-cover" />
        </Link>
        <p className="mt-2 text-[13px] font-semibold text-white/85">Pedido</p>
        <h1 className="font-display text-[40px] font-normal leading-none">{orderNumber(order.number)}</h1>
      </header>

      <div className="relative mx-auto -mt-10 flex max-w-lg flex-col gap-3.5 px-4">
        <section className="card p-4 shadow-card">
          <span className={`inline-block rounded-full px-3 py-1.5 text-sm font-extrabold ${order.status === 'canceled' ? 'bg-zinc-200 text-zinc-800' : order.status === 'completed' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-900'}`}>
            {STATUS_LABEL[current]}
          </span>
          <p className="mt-2.5 text-[15px] leading-relaxed text-zinc-800">{TEXT[current]}</p>
          {order.scheduled_for && <p className="mt-1 text-sm font-semibold">Agendado para {new Date(order.scheduled_for).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</p>}
          {waLink && saved?.mode === 'both' && ['new', 'awaiting_confirmation'].includes(order.status) && (
            <a href={waLink} className="mt-3 flex h-12 items-center justify-center gap-2 rounded-xl border-2 border-ok font-extrabold text-ok">
              <WhatsAppIcon /> Não enviou? Abrir WhatsApp de novo
            </a>
          )}
        </section>

        {showTimeline && (
          <section className="card p-4" aria-label="Andamento">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Andamento</h2>
              <span className="flex items-center gap-1 text-xs text-zinc-500"><RefreshCw className="h-3.5 w-3.5" aria-hidden />atualiza sozinho</span>
            </div>
            <ol>
              {steps.map((st, i) => {
                const done = i < curIdx || order.status === 'completed';
                const now = i === curIdx && order.status !== 'completed';
                const at = when(st);
                return (
                  <li key={st} className="flex min-h-[52px] gap-3">
                    <div className="flex flex-col items-center">
                      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold ${done ? 'bg-ok text-white' : now ? 'bg-brand text-white' : 'bg-zinc-100 text-zinc-500'}`}>
                        {done ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}
                      </span>
                      {i < steps.length - 1 && <span className={`my-1 w-0.5 flex-1 ${done ? 'bg-ok' : 'bg-zinc-200'}`} />}
                    </div>
                    <div className="pt-0.5">
                      <p className={`text-[15px] ${now ? 'font-extrabold' : done ? 'font-semibold' : 'text-zinc-500'}`}>{STATUS_LABEL[st]}</p>
                      <p className="text-xs text-zinc-500">{at ? formatTime(at) : '—'}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        <section className="card flex flex-col gap-2 p-4 text-sm">
          <h2 className="mb-1 text-lg font-extrabold">Seu pedido</h2>
          {order.items.map((i, k) => (
            <div key={k}>
              <div className="flex justify-between gap-2">
                <span>{i.quantity}x {i.product_name}{i.variant_name ? ` (${i.variant_name})` : ''}</span>
                <span className="shrink-0">{formatBRL(i.line_total_cents)}</span>
              </div>
              {(i.addons.length > 0 || i.removed_ingredients.length > 0) && (
                <p className="text-xs text-zinc-600">{[...i.addons.map((a) => `+ ${a}`), ...i.removed_ingredients.map((r) => `sem ${r.toLowerCase()}`)].join(' · ')}</p>
              )}
            </div>
          ))}
          <div className="my-1 h-px bg-zinc-100" />
          {order.discount_cents > 0 && <div className="flex justify-between text-zinc-700"><span>Desconto</span><span>- {formatBRL(order.discount_cents)}</span></div>}
          {order.fulfillment === 'delivery' && <div className="flex justify-between text-zinc-700"><span>Taxa de entrega</span><span>{order.delivery_fee_cents ? formatBRL(order.delivery_fee_cents) : 'Grátis'}</span></div>}
          <div className="flex justify-between text-base font-extrabold"><span>Total</span><span className="text-brand">{formatBRL(order.total_cents)}</span></div>
          <div className="my-1 h-px bg-zinc-100" />
          <div className="grid grid-cols-2 gap-3 text-[13px]">
            <div><p className="text-xs font-bold text-zinc-500">RECEBIMENTO</p>{order.fulfillment === 'delivery' ? `Entrega${order.neighborhood ? ` · ${order.neighborhood}` : ''}` : 'Retirada no balcão'}</div>
            <div><p className="text-xs font-bold text-zinc-500">PAGAMENTO</p>{order.payment_method_label}</div>
          </div>
        </section>

        {s?.whatsapp_number && (
          <a href={whatsappUrl(s.whatsapp_number, `Olá! Sobre o pedido ${orderNumber(order.number)}.`)} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-ok font-extrabold text-white">
            <WhatsAppIcon /> Falar com a loja
          </a>
        )}
        <Link to="/" className="flex h-12 items-center justify-center rounded-xl bg-ink font-extrabold text-white">Voltar ao cardápio</Link>
      </div>
    </div>
  );
}
