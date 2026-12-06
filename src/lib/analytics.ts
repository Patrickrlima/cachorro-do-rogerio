import type { Order, OrderItem } from '@/types/db';

export type OrderLite = Pick<Order, 'id' | 'status' | 'total_cents' | 'subtotal_cents' | 'discount_cents' | 'delivery_fee_cents' | 'payment_method_label' | 'created_at' | 'customer_id' | 'fulfillment' | 'address'> & {
  order_items?: Pick<OrderItem, 'product_name' | 'quantity' | 'line_total_cents'>[];
};

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Só pedidos concluídos contam como faturamento realizado. */
export const completed = (orders: OrderLite[]) => orders.filter((o) => o.status === 'completed');
export const inRange = (orders: OrderLite[], from: Date, to: Date) => orders.filter((o) => { const t = new Date(o.created_at); return t >= from && t < to; });
export const sum = (orders: OrderLite[], f: (o: OrderLite) => number = (o) => o.total_cents) => orders.reduce((s, o) => s + f(o), 0);
export const avgTicket = (orders: OrderLite[]) => (orders.length ? Math.round(sum(orders) / orders.length) : 0);

export function topProducts(orders: OrderLite[], limit = 10) {
  const m = new Map<string, { name: string; qty: number; revenue: number }>();
  for (const o of orders) for (const i of o.order_items ?? []) {
    const cur = m.get(i.product_name) ?? { name: i.product_name, qty: 0, revenue: 0 };
    cur.qty += i.quantity;
    cur.revenue += i.line_total_cents;
    m.set(i.product_name, cur);
  }
  return [...m.values()].sort((a, b) => b.qty - a.qty).slice(0, limit);
}

export function byPayment(orders: OrderLite[]) {
  const m = new Map<string, { label: string; count: number; total: number }>();
  for (const o of orders) {
    const cur = m.get(o.payment_method_label) ?? { label: o.payment_method_label, count: 0, total: 0 };
    cur.count++;
    cur.total += o.total_cents;
    m.set(o.payment_method_label, cur);
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}

export function dailySeries(orders: OrderLite[], from: Date, days: number) {
  const out: { key: string; label: string; total: number; count: number }[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    out.push({ key: dayKey(d), label: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), total: 0, count: 0 });
  }
  const idx = new Map(out.map((x, i) => [x.key, i]));
  for (const o of orders) {
    const i = idx.get(dayKey(new Date(o.created_at)));
    if (i != null) {
      out[i].total += o.total_cents;
      out[i].count++;
    }
  }
  return out;
}

export const pctChange = (cur: number, prev: number) => (prev ? Math.round(((cur - prev) / prev) * 100) : null);
