import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, errorMessage } from '@/lib/supabase';
import { addDays, avgTicket, completed, dailySeries, inRange, startOfDay, sum, topProducts, type OrderLite } from '@/lib/analytics';
import { formatBRL } from '@/lib/money';
import { Alert, Spinner } from '@/components/ui/Feedback';
import { PageTitle, Panel, Stat, Segmented } from '@/components/admin/ui';
import { BarChart } from '@/components/admin/BarChart';
import { useLive } from './AdminApp';

export default function Dashboard() {
  const { version } = useLive();
  const [orders, setOrders] = useState<OrderLite[]>([]);
  const [newCustomers, setNewCustomers] = useState({ today: 0, month: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<'7' | '30'>('7');

  useEffect(() => {
    const now = new Date();
    const since = addDays(startOfDay(now), -60);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    void (async () => {
      const [o, cToday, cMonth] = await Promise.all([
        supabase.from('orders').select('id,status,total_cents,subtotal_cents,discount_cents,delivery_fee_cents,payment_method_label,created_at,customer_id,fulfillment,address,order_items(product_name,quantity,line_total_cents)').gte('created_at', since.toISOString()).limit(5000),
        supabase.from('customers').select('id', { count: 'exact', head: true }).gte('created_at', startOfDay(now).toISOString()),
        supabase.from('customers').select('id', { count: 'exact', head: true }).gte('created_at', monthStart.toISOString())
      ]);
      if (o.error) setError(errorMessage(o.error));
      setOrders((o.data ?? []) as OrderLite[]);
      setNewCustomers({ today: cToday.count ?? 0, month: cMonth.count ?? 0 });
      setLoading(false);
    })();
  }, [version]);

  const m = useMemo(() => {
    const now = new Date();
    const today = startOfDay(now);
    const tomorrow = addDays(today, 1);
    const weekStart = addDays(today, -((today.getDay() + 6) % 7)); // segunda-feira
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const todays = inRange(orders, today, tomorrow);
    const done = completed(orders);
    const days = Number(period);
    const from = addDays(today, -(days - 1));
    return {
      todayCount: todays.length,
      pending: orders.filter((o) => ['new', 'awaiting_confirmation'].includes(o.status)).length,
      preparing: orders.filter((o) => ['confirmed', 'preparing'].includes(o.status)).length,
      completedToday: completed(todays).length,
      canceledToday: todays.filter((o) => o.status === 'canceled').length,
      revDay: sum(inRange(done, today, tomorrow)),
      revWeek: sum(inRange(done, weekStart, tomorrow)),
      revMonth: sum(inRange(done, monthStart, tomorrow)),
      ticket: avgTicket(inRange(done, monthStart, tomorrow)),
      top: topProducts(inRange(done, monthStart, tomorrow), 6),
      series: dailySeries(inRange(done, from, tomorrow), from, days)
    };
  }, [orders, period]);

  if (loading) return <Spinner />;
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Dashboard" subtitle="Faturamento considera somente pedidos concluídos." />
      {error && <Alert kind="error">{error}</Alert>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Pedidos hoje" value={m.todayCount} />
        <Link to="/admin/pedidos"><Stat label="Pendentes" value={m.pending} tone={m.pending ? 'brand' : 'default'} /></Link>
        <Stat label="Em preparação" value={m.preparing} />
        <Stat label="Concluídos hoje" value={m.completedToday} tone="ok" />
        <Stat label="Cancelados hoje" value={m.canceledToday} />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Faturamento do dia" value={formatBRL(m.revDay)} />
        <Stat label="Faturamento da semana" value={formatBRL(m.revWeek)} />
        <Stat label="Faturamento do mês" value={formatBRL(m.revMonth)} />
        <Stat label="Ticket médio (mês)" value={formatBRL(m.ticket)} />
        <Stat label="Novos clientes" value={newCustomers.today} hint={`${newCustomers.month} neste mês`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel title="Vendas por dia (concluídas)" actions={<Segmented label="Período" value={period} onChange={setPeriod} options={[{ value: '7', label: '7 dias' }, { value: '30', label: '30 dias' }]} />}>
          <BarChart data={m.series.map((d) => ({ label: d.label, value: d.total }))} />
        </Panel>
        <Panel title="Mais vendidos no mês">
          {m.top.length === 0 ? <p className="text-sm text-zinc-600">Sem vendas concluídas ainda.</p> : (
            <ol className="flex flex-col gap-2 text-sm">
              {m.top.map((p, i) => (
                <li key={p.name} className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs font-extrabold">{i + 1}</span>
                  <span className="flex-1 truncate">{p.name}</span>
                  <span className="font-bold">{p.qty}x</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </div>
  );
}
