import { useMemo } from 'react';
import { useStore } from '@/store/StoreProvider';
import { useCart } from '@/store/CartProvider';
import { computeTotals } from '@/lib/pricing';
import type { CheckoutDraft } from '@/store/checkoutDraft';

/** Totais mostrados ao cliente (o servidor confirma os valores ao enviar). */
export function useTotals(draft: CheckoutDraft) {
  const { catalog } = useStore();
  const { subtotal } = useCart();
  return useMemo(() => {
    const zone = catalog?.zones.find((z) => z.id === draft.zone_id) ?? null;
    const t = computeTotals({
      subtotal,
      fulfillment: draft.fulfillment,
      zoneFee: zone?.fee_cents ?? null,
      freeDeliveryAbove: catalog?.settings.free_delivery_above_cents ?? null,
      coupon: draft.coupon && subtotal >= 0 ? draft.coupon : null
    });
    const minOrder = Math.max(catalog?.settings.min_order_cents ?? 0, draft.fulfillment === 'delivery' ? zone?.min_order_cents ?? 0 : 0);
    return { ...t, zone, minOrder, belowMin: subtotal < minOrder, needsZone: draft.fulfillment === 'delivery' && !zone };
  }, [catalog, subtotal, draft.zone_id, draft.fulfillment, draft.coupon]);
}
