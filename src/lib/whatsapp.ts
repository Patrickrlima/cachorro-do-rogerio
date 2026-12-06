import { formatBRL } from './money';
import { maskPhone, orderNumber, toWhatsAppNumber } from './format';
import type { Fulfillment, OrderAddress, OrderReceipt } from '@/types/db';

export interface WhatsAppOrder {
  number?: number | null;
  storeName: string;
  header?: string | null;
  footer?: string | null;
  customer: { name: string; phone: string };
  items: {
    quantity: number;
    name: string;
    variant?: string | null;
    addons: { name: string; quantity: number; price_cents: number }[];
    removed: string[];
    notes?: string | null;
    line_total_cents: number;
  }[];
  subtotal_cents: number;
  discount_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  fulfillment: Fulfillment;
  address?: OrderAddress | null;
  payment_label: string;
  change_for_cents?: number | null;
  notes?: string | null;
  scheduled_for?: string | null;
  tracking_url?: string | null;
}

/** Monta a mensagem organizada do pedido no formato combinado com a loja. */
export function buildOrderMessage(o: WhatsAppOrder): string {
  const L: string[] = [];
  L.push(`*${o.storeName.toUpperCase()}*`);
  if (o.header?.trim()) L.push(o.header.trim());
  L.push('');
  L.push(o.number ? `*NOVO PEDIDO ${orderNumber(o.number)}*` : '*NOVO PEDIDO*');
  if (o.scheduled_for) {
    L.push(`Agendado para: ${new Date(o.scheduled_for).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`);
  }
  L.push('');
  L.push('*CLIENTE:*');
  L.push(`Nome: ${o.customer.name}`);
  L.push(`Telefone: ${maskPhone(o.customer.phone.replace(/^55(?=\d{10,11}$)/, ''))}`);
  L.push('');
  L.push('*PRODUTOS:*');
  for (const it of o.items) {
    L.push(`${it.quantity}x ${it.name}${it.variant ? ` (${it.variant})` : ''}`);
    for (const a of it.addons) {
      const qty = a.quantity > 1 ? `${a.quantity}x ` : '';
      L.push(`   + ${qty}${a.name}${a.price_cents ? ` (${formatBRL(a.price_cents * a.quantity)})` : ''}`);
    }
    for (const r of it.removed) L.push(`   - Sem ${r.replace(/^sem\s+/i, '')}`);
    if (it.notes) L.push(`   Obs.: ${it.notes}`);
    L.push(`   Valor: ${formatBRL(it.line_total_cents)}`);
  }
  L.push('');
  L.push('*RESUMO:*');
  L.push(`Subtotal: ${formatBRL(o.subtotal_cents)}`);
  if (o.discount_cents) L.push(`Desconto: -${formatBRL(o.discount_cents)}`);
  if (o.fulfillment === 'delivery') L.push(`Taxa de entrega: ${o.delivery_fee_cents ? formatBRL(o.delivery_fee_cents) : 'Grátis'}`);
  L.push(`*Total: ${formatBRL(o.total_cents)}*`);
  L.push('');
  L.push('*RECEBIMENTO:*');
  L.push(o.fulfillment === 'delivery' ? 'Delivery' : 'Retirada no estabelecimento');
  if (o.fulfillment === 'delivery' && o.address) {
    L.push('');
    L.push('*ENDEREÇO:*');
    L.push(`${o.address.street}, ${o.address.number} — ${o.address.neighborhood}${o.address.city ? `, ${o.address.city}` : ''}`);
    if (o.address.complement) L.push(`Complemento: ${o.address.complement}`);
    if (o.address.reference) L.push(`Referência: ${o.address.reference}`);
  }
  L.push('');
  L.push('*PAGAMENTO:*');
  L.push(o.payment_label);
  if (o.change_for_cents) L.push(`Troco para: ${formatBRL(o.change_for_cents)}`);
  if (o.notes?.trim()) {
    L.push('');
    L.push('*OBSERVAÇÕES GERAIS:*');
    L.push(o.notes.trim());
  }
  if (o.tracking_url) {
    L.push('');
    L.push(`Acompanhe: ${o.tracking_url}`);
  }
  if (o.footer?.trim()) {
    L.push('');
    L.push(o.footer.trim());
  }
  return L.join('\n');
}

/** Link do WhatsApp com a mensagem corretamente codificada. */
export function whatsappUrl(phone: string | null | undefined, text?: string): string {
  const n = toWhatsAppNumber(phone);
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

/** Converte o recibo do servidor (valores já validados) para o formato da mensagem. */
export function receiptToMessage(
  r: OrderReceipt,
  store: { name: string; header?: string | null; footer?: string | null },
  trackingUrl?: string | null
): WhatsAppOrder {
  return {
    number: r.number,
    storeName: store.name,
    header: store.header,
    footer: store.footer,
    customer: { name: r.customer_name, phone: r.customer_phone },
    items: r.items.map((i) => ({
      quantity: i.quantity,
      name: i.product_name,
      variant: i.variant_name,
      addons: i.addons.map((a) => ({ name: a.name, quantity: a.quantity, price_cents: a.unit_price_cents })),
      removed: i.removed_ingredients,
      notes: i.notes,
      line_total_cents: i.line_total_cents
    })),
    subtotal_cents: r.subtotal_cents,
    discount_cents: r.discount_cents,
    delivery_fee_cents: r.delivery_fee_cents,
    total_cents: r.total_cents,
    fulfillment: r.fulfillment,
    address: r.address,
    payment_label: r.payment_method_label,
    change_for_cents: r.change_for_cents,
    notes: r.notes,
    scheduled_for: r.scheduled_for,
    tracking_url: trackingUrl
  };
}
