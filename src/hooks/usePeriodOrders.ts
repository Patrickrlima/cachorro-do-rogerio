import { useEffect, useMemo, useState } from 'react';
import { supabase, errorMessage } from '@/lib/supabase';
import { addDays, startOfDay, type OrderLite } from '@/lib/analytics';

export type PeriodKey = 'today' | '7d' | 'month' | 'lastMonth' | '30d' | 'custom';

export function periodBounds(key: PeriodKey, from: string, to: string): [Date, Date] {
  const now = new Date();
  const today = startOfDay(now);
  switch (key) {
    case 'today': return [today, addDays(today, 1)];
    case '7d': return [addDays(today, -6), addDays(today, 1)];
    case '30d': return [addDays(today, -29), addDays(today, 1)];
    case 'month': return [new Date(now.getFullYear(), now.getMonth(), 1), addDays(today, 1)];
    case 'lastMonth': return [new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 1)];
    default: return [new Date(`${from}T00:00:00`), addDays(new Date(`${to}T00:00:00`), 1)];
  }
}

/** Pedidos do período escolhido + do período anterior de mesmo tamanho (para comparação). */
export function usePeriodOrders(key: PeriodKey, from: string, to: string) {
  const [start, end] = useMemo(() => periodBounds(key, from, to), [key, from, to]);
  const prevStart = useMemo(() => new Date(start.getTime() - (end.getTime() - start.getTime())), [start, end]);
  const [orders, setOrders] = useState<OrderLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    void supabase
      .from('orders')
      .select('id,status,total_cents,subtotal_cents,discount_cents,delivery_fee_cents,payment_method_label,created_at,customer_id,fulfillment,address,order_items(product_name,quantity,line_total_cents)')
      .gte('created_at', prevStart.toISOString())
      .lt('created_at', end.toISOString())
      .order('created_at')
      .limit(20000)
      .then(({ data, error: err }) => {
        if (err) setError(errorMessage(err));
        setOrders((data ?? []) as OrderLite[]);
        setLoading(false);
      });
  }, [prevStart, end]);

  return { start, end, prevStart, orders, loading, error };
}
