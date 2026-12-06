import { useMemo, useState } from 'react';
import { usePeriodOrders, type PeriodKey } from '@/hooks/usePeriodOrders';
import { avgTicket, byPayment, completed, inRange, pctChange, sum } from '@/lib/analytics';
import { formatBRL } from '@/lib/money';
import { formatDateTime } from '@/lib/format';
import { downloadCSV, csvMoney } from '@/lib/csv';
import { STATUS_LABEL } from '@/lib/status';
import { Button } from '@/components/ui/Button';
import { Alert, Spinner } from '@/components/ui/Feedback';
import { PageTitle, Panel, Stat } from '@/components/admin/ui';
import { PeriodPicker } from '@/components/admin/PeriodPicker';

const today = new Date().toISOString().slice(0, 10);

export default function FinancePage() {
  const [key, setKey] = useState<PeriodKey>('month');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const { start, end, prevStart, orders, loading, error } = usePeriodOrders(key, from, to);

  const m = useMemo(() => {
    const cur = completed(inRange(orders, start, end));
    const prev = completed(inRange(orders, prevStart, start));
    const gross = sum(cur);
    const prevGross = sum(prev);
    return {
      cur,
      gross,
      prevGross,
      change: pctChange(gross, prevGross),
      products: sum(cur, (o) => o.subtotal_cents),
      discounts: sum(cur, (o) => o.discount_cents),
      fees: sum(cur, (o) => o.delivery_fee_cents),
      ticket: avgTicket(cur),
      count: cur.length,
      prevCount: prev.length,
      payments: byPayment(cur),
      canceled: inRange(orders, start, end).filter((o) => o.status === 'canceled')
    };
  }, [orders, start, end, prevStart]);

  const exportCsv = () =>
    downloadCSV(`financeiro-${start.toISOString().slice(0, 10)}.csv`, [
      ['Data', 'Pedido', 'Status', 'Pagamento', 'Recebimento', 'Produtos (R$)', 'Desconto (R$)', 'Taxa de entrega (R$)', 'Total (R$)'],
      ...inRange(orders, start, end).map((o) => [formatDateTime(o.created_at), o.id.slice(0, 8), STATUS_LABEL[o.status], o.payment_method_label, o.fulfillment === 'delivery' ? 'Entrega' : 'Retirada', csvMoney(o.subtotal_cents), csvMoney(o.discount_cents), csvMoney(o.delivery_fee_cents), csvMoney(o.total_cents)])
    ]);

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Financeiro" subtitle="Valores de pedidos concluídos. Isto é faturamento, não lucro: os custos não estão no sistema." actions={<><PeriodPicker value={key} onChange={setKey} from={from} to={to} setFrom={setFrom} setTo={setTo} /><Button variant="outline" onClick={exportCsv}>Exportar CSV</Button></>} />
      {error && <Alert kind="error">{error}</Alert>}
      {loading ? <Spinner /> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Faturamento bruto" value={formatBRL(m.gross)} hint={m.change == null ? 'sem dados do período anterior' : `${m.change >= 0 ? '+' : ''}${m.change}% vs. período anterior (${formatBRL(m.prevGross)})`} tone="brand" />
            <Stat label="Pedidos concluídos" value={m.count} hint={`${m.prevCount} no período anterior`} />
            <Stat label="Ticket médio" value={formatBRL(m.ticket)} />
            <Stat label="Cancelados" value={m.canceled.length} hint={formatBRL(sum(m.canceled))} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Composição do faturamento">
              <dl className="flex flex-col gap-2 text-sm">
                <div className="flex justify-between"><dt>Produtos</dt><dd className="font-bold">{formatBRL(m.products)}</dd></div>
                <div className="flex justify-between"><dt>Descontos concedidos</dt><dd className="font-bold text-red-700">- {formatBRL(m.discounts)}</dd></div>
                <div className="flex justify-between"><dt>Taxas de entrega</dt><dd className="font-bold">{formatBRL(m.fees)}</dd></div>
                <div className="flex justify-between border-t border-zinc-100 pt-2 text-base"><dt className="font-extrabold">Faturamento bruto</dt><dd className="font-extrabold">{formatBRL(m.gross)}</dd></div>
              </dl>
            </Panel>
            <Panel title="Por forma de pagamento">
              {m.payments.length === 0 ? <p className="text-sm text-zinc-600">Sem pedidos concluídos no período.</p> : (
                <ul className="flex flex-col gap-2.5 text-sm">
                  {m.payments.map((p) => (
                    <li key={p.label}>
                      <div className="flex justify-between"><span>{p.label} <span className="text-zinc-500">({p.count})</span></span><b>{formatBRL(p.total)}</b></div>
                      <div className="mt-1 h-2 rounded-full bg-zinc-100"><div className="h-2 rounded-full bg-brand" style={{ width: `${(p.total / Math.max(1, m.gross)) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
