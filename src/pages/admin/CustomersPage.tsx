import { useMemo, useState } from 'react';
import { MessageCircle, Search } from 'lucide-react';
import { useRows } from '@/services/adminApi';
import { supabase } from '@/lib/supabase';
import { formatBRL } from '@/lib/money';
import { formatDateTime, maskPhone, orderNumber } from '@/lib/format';
import { STATUS_LABEL, STATUS_STYLE } from '@/lib/status';
import { whatsappUrl } from '@/lib/whatsapp';
import { downloadCSV, csvMoney } from '@/lib/csv';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { EmptyState, Spinner } from '@/components/ui/Feedback';
import { PageTitle } from '@/components/admin/ui';
import type { CustomerStats, Order } from '@/types/db';

export default function CustomersPage() {
  const { rows, loading } = useRows<CustomerStats>('customer_stats', { order: [['last_order_at', false]] });
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<CustomerStats | null>(null);
  const [history, setHistory] = useState<Order[]>([]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((c) => !t || c.name.toLowerCase().includes(t) || c.phone.includes(t.replace(/\D/g, '') || '¬'));
  }, [rows, q]);

  const openCustomer = async (c: CustomerStats) => {
    setOpen(c);
    const { data } = await supabase.from('orders').select('*').eq('customer_id', c.id).order('created_at', { ascending: false }).limit(100);
    setHistory((data ?? []) as Order[]);
  };

  const exportCsv = () =>
    downloadCSV('clientes.csv', [
      ['Nome', 'Telefone', 'Pedidos', 'Concluídos', 'Total de compras (R$)', 'Ticket médio (R$)', 'Último pedido'],
      ...list.map((c) => [c.name, maskPhone(c.phone), c.orders_count, c.completed_count, csvMoney(c.total_spent_cents), csvMoney(c.completed_count ? Math.round(c.total_spent_cents / c.completed_count) : 0), c.last_order_at ? formatDateTime(c.last_order_at) : ''])
    ]);

  if (loading) return <Spinner />;
  return (
    <div>
      <PageTitle title="Clientes" subtitle="Cadastrados automaticamente a partir dos pedidos do painel. Total de compras considera pedidos concluídos." actions={<Button variant="outline" onClick={exportCsv}>Exportar CSV</Button>} />
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" aria-hidden />
        <input aria-label="Buscar cliente" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome ou telefone" className="field pl-9" />
      </div>
      {list.length === 0 ? <EmptyState title="Nenhum cliente ainda" /> : (
        <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-600">
              <tr><th className="px-3 py-2.5">Cliente</th><th className="px-3 py-2.5 text-right">Pedidos</th><th className="px-3 py-2.5 text-right">Total de compras</th><th className="px-3 py-2.5 text-right">Ticket médio</th><th className="px-3 py-2.5">Último pedido</th><th /></tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {list.map((c) => (
                <tr key={c.id} className="hover:bg-zinc-50">
                  <td className="px-3 py-2.5"><b>{c.name}</b><div className="text-xs text-zinc-500">{maskPhone(c.phone)}</div></td>
                  <td className="px-3 py-2.5 text-right">{c.orders_count}</td>
                  <td className="px-3 py-2.5 text-right font-bold">{formatBRL(c.total_spent_cents)}</td>
                  <td className="px-3 py-2.5 text-right">{formatBRL(c.completed_count ? Math.round(c.total_spent_cents / c.completed_count) : 0)}</td>
                  <td className="px-3 py-2.5">{c.last_order_at ? formatDateTime(c.last_order_at) : '—'}</td>
                  <td className="px-3 py-2.5 text-right"><button onClick={() => void openCustomer(c)} className="h-9 rounded-lg px-3 font-bold text-brand hover:bg-red-50">Histórico</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <Modal open wide onClose={() => setOpen(null)} title={open.name}>
          <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
            <span>{maskPhone(open.phone)}</span>
            <a href={whatsappUrl(open.phone)} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ok px-3 font-bold text-white"><MessageCircle className="h-4 w-4" />WhatsApp</a>
          </div>
          <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
            {history.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <span><b>{orderNumber(o.number)}</b> · {formatDateTime(o.created_at)}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_STYLE[o.status].badge}`}>{STATUS_LABEL[o.status]}</span>
                <b>{formatBRL(o.total_cents)}</b>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}
