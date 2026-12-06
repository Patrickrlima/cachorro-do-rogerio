import { createPortal } from 'react-dom';
import type { OrderWithItems, StoreSettings } from '@/types/db';
import { formatBRL } from '@/lib/money';
import { formatDateTime, maskPhone, orderNumber } from '@/lib/format';

/** Comanda para impressora térmica (58 mm ou 80 mm), impressa pelo navegador. */
export function Ticket({ order, width, store }: { order: OrderWithItems; width: 58 | 80; store: Pick<StoreSettings, 'name'> | null }) {
  return createPortal(
    <div className="print-only">
      <div className={`ticket ${width === 58 ? 'w58' : 'w80'}`}>
        <h1>{store?.name ?? 'Pedido'}</h1>
        <p style={{ textAlign: 'center' }} className="big">PEDIDO {orderNumber(order.number)}</p>
        <p style={{ textAlign: 'center' }}>{formatDateTime(order.created_at)}</p>
        {order.scheduled_for && <p style={{ textAlign: 'center' }} className="big">AGENDADO: {formatDateTime(order.scheduled_for)}</p>}
        <div className="sep" />
        <p><b>Cliente:</b> {order.customer_name}</p>
        <p><b>Tel.:</b> {maskPhone(order.customer_phone)}</p>
        <div className="sep" />
        {order.order_items.map((i) => (
          <div key={i.id} style={{ marginBottom: '1.5mm' }}>
            <div className="row"><b>{i.quantity}x {i.product_name}{i.variant_name ? ` (${i.variant_name})` : ''}</b><span>{formatBRL(i.line_total_cents)}</span></div>
            {(i.order_item_addons ?? []).map((a) => <p key={a.id}>  + {a.quantity > 1 ? `${a.quantity}x ` : ''}{a.addon_name}</p>)}
            {i.removed_ingredients.map((r) => <p key={r}>  - SEM {r.toUpperCase()}</p>)}
            {i.notes && <p>  OBS: {i.notes}</p>}
          </div>
        ))}
        <div className="sep" />
        <div className="row"><span>Subtotal</span><span>{formatBRL(order.subtotal_cents)}</span></div>
        {order.discount_cents > 0 && <div className="row"><span>Desconto</span><span>-{formatBRL(order.discount_cents)}</span></div>}
        {order.fulfillment === 'delivery' && <div className="row"><span>Entrega</span><span>{formatBRL(order.delivery_fee_cents)}</span></div>}
        <div className="row big"><span>TOTAL</span><span>{formatBRL(order.total_cents)}</span></div>
        <div className="sep" />
        <p className="big">{order.fulfillment === 'delivery' ? 'ENTREGA' : 'RETIRADA NO BALCÃO'}</p>
        {order.fulfillment === 'delivery' && order.address && (
          <>
            <p>{order.address.street}, {order.address.number}</p>
            <p>{order.address.neighborhood}{order.address.city ? ` - ${order.address.city}` : ''}</p>
            {order.address.complement && <p>Compl.: {order.address.complement}</p>}
            {order.address.reference && <p>Ref.: {order.address.reference}</p>}
          </>
        )}
        <div className="sep" />
        <p><b>Pagamento:</b> {order.payment_method_label}</p>
        {order.change_for_cents ? <p><b>Troco para:</b> {formatBRL(order.change_for_cents)} (levar {formatBRL(order.change_for_cents - order.total_cents)})</p> : null}
        {order.notes && (
          <>
            <div className="sep" />
            <p><b>OBS. DO PEDIDO:</b> {order.notes}</p>
          </>
        )}
        <div className="sep" />
        <p style={{ textAlign: 'center' }}>.</p>
      </div>
    </div>,
    document.body
  );
}
