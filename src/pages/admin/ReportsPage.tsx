import { useMemo, useState } from 'react';
import { usePeriodOrders, type PeriodKey } from '@/hooks/usePeriodOrders';
import { completed, dailySeries, inRange, topProducts } from '@/lib/analytics';
import { formatBRL } from '@/lib/money';
import { downloadCSV, csvMoney } from '@/lib/csv';
import { STATUS_FLOW, STATUS_LABEL } from '@/lib/status';
import { WEEKDAYS } from '@/lib/hours';
import { Button } from '@/components/ui/Button';
import { Alert, Spinner } from '@/components/ui/Feedback';
import { PageTitle, Panel } from '@/components/admin/ui';
import { PeriodPicker } from '@/components/admin/PeriodPicker';
import { BarChart } from '@/components/admin/BarChart';

const today = new Date().toISOString().slice(0, 10);

export default function ReportsPage() {
  const [key, setKey] = useState<PeriodKey>('30d');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const { start, end, orders, loading, error } = usePeriodOrders(key, from, to);

  const r = useMemo(() => {
    const all = inRange(orders, start, end);
    const done = completed(all);
    const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000));
    const byWeekday = WEEKDAYS.map((label, i) => ({ label: label.slice(0, 3), value: done.filter((o) => new Date(o.created_at).getDay() === i).length }));
    const byHour = Array.from({ length: 24 }, (_, h) => ({ label: `${h}h`, value: done.filter((o) => new Date(o.created_at).getHours() === h).length }));
    const hoods = new Map<string, { n: number; total: number }>();
    done.filter((o) => o.fulfillment === 'delivery').forEach((o) => {
      const k = o.address?.neighborhood ?? '—';
      const cur = hoods.get(k) ?? { n: 0, total: 0 };
      hoods.set(k, { n: cur.n + 1, total: cur.total + o.total_cents });
    });
    return {
      done,
      series: dailySeries(done, start, Math.min(days, 92)),
      top: topProducts(done, 20),
      status: STATUS_FLOW.map((s) => ({ s, n: all.filter((o) => o.status === s).length })).filter((x) => x.n),
      byWeekday,
      byHour: byHour.filter((h, i) => h.value || (i >= 10 && i <= 23)),
      hoods: [...hoods.entries()].sort((a, b) => b[1].n - a[1].n),
      delivery: done.filter((o) => o.fulfillment === 'delivery').length,
      pickup: done.filter((o) => o.fulfillment === 'pickup').length
    };
  }, [orders, start, end]);

  const exportProducts = () => downloadCSV('produtos-mais-vendidos.csv', [['Produto', 'Quantidade', 'Faturamento (R$)'], ...r.top.map((p) => [p.name, p.qty, csvMoney(p.revenue)])]);

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Relatórios" subtitle="Baseados em pedidos concluídos, exceto o resumo por status." actions={<PeriodPicker value={key} onChange={setKey} from={from} to={to} setFrom={setFrom} setTo={setTo} />} />
      {error && <Alert kind="error">{error}</Alert>}
      {loading ? <Spinner /> : (
        <>
          <Panel title="Faturamento por dia"><BarChart data={r.series.map((d) => ({ label: d.label, value: d.total }))} /></Panel>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Pedidos por dia da semana"><BarChart money={false} data={r.byWeekday} height={160} /></Panel>
            <Panel title="Pedidos por horário"><BarChart money={false} data={r.byHour} height={160} /></Panel>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Produtos mais vendidos" actions={<Button size="sm" variant="outline" onClick={exportProducts}>CSV</Button>} className="lg:col-span-2">
              {r.top.length === 0 ? <p className="text-sm text-zinc-600">Sem dados no período.</p> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-zinc-500"><tr><th className="py-1">Produto</th><th className="py-1 text-right">Qtd.</th><th className="py-1 text-right">Faturamento</th></tr></thead>
                  <tbody className="divide-y divide-zinc-100">{r.top.map((p) => <tr key={p.name}><td className="py-1.5">{p.name}</td><td className="py-1.5 text-right font-bold">{p.qty}</td><td className="py-1.5 text-right">{formatBRL(p.revenue)}</td></tr>)}</tbody>
                </table>
              )}
            </Panel>
            <div className="flex flex-col gap-4">
              <Panel title="Pedidos por status">
                <ul className="space-y-1 text-sm">{r.status.map((x) => <li key={x.s} className="flex justify-between"><span>{STATUS_LABEL[x.s]}</span><b>{x.n}</b></li>)}</ul>
              </Panel>
              <Panel title="Entrega x retirada">
                <p className="text-sm">Entrega: <b>{r.delivery}</b> · Retirada: <b>{r.pickup}</b></p>
              </Panel>
              <Panel title="Bairros com mais entregas">
                <ul className="space-y-1 text-sm">{r.hoods.slice(0, 10).map(([k, v]) => <li key={k} className="flex justify-between"><span>{k}</span><b>{v.n}</b></li>)}</ul>
              </Panel>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
