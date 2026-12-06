import type { Addon, AddonGroup, Product, ProductVariant } from '@/types/db';

/** Preço base efetivo (promoção quando houver). */
export const effectivePrice = (p: Pick<Product | ProductVariant, 'price_cents' | 'promo_price_cents'>) =>
  p.promo_price_cents ?? p.price_cents;

export interface SelectedAddon {
  addon_id: string;
  group_id: string;
  name: string;
  group_name: string;
  price_cents: number;
  quantity: number;
}

/** Preço unitário do item = base + adicionais. O servidor recalcula tudo na finalização. */
export function unitPrice(baseCents: number, addons: SelectedAddon[]): number {
  return baseCents + addons.reduce((s, a) => s + a.price_cents * a.quantity, 0);
}

export interface GroupRuleError {
  group_id: string;
  message: string;
}

/** Valida mínimo, máximo e obrigatoriedade de cada grupo de adicionais. */
export function validateGroups(
  groups: (AddonGroup & { addons: Addon[] })[],
  selected: SelectedAddon[]
): GroupRuleError[] {
  const errors: GroupRuleError[] = [];
  for (const g of groups) {
    const qty = selected.filter((s) => s.group_id === g.id).reduce((n, s) => n + s.quantity, 0);
    const min = Math.max(g.min_select, g.is_required ? 1 : 0);
    if (qty < min) {
      errors.push({ group_id: g.id, message: min === 1 ? `Escolha 1 opção em "${g.name}"` : `Escolha ao menos ${min} em "${g.name}"` });
    } else if (qty > g.max_select) {
      errors.push({ group_id: g.id, message: `Máximo de ${g.max_select} em "${g.name}"` });
    }
  }
  return errors;
}

export function groupHint(g: AddonGroup): string {
  const min = Math.max(g.min_select, g.is_required ? 1 : 0);
  if (g.selection_type === 'single') return min ? 'Obrigatório · escolha 1' : 'Opcional · escolha 1';
  if (min && min === g.max_select) return `Obrigatório · escolha ${min}`;
  if (min) return `Obrigatório · de ${min} a ${g.max_select}`;
  return `Opcional · até ${g.max_select}`;
}

export interface CartTotalsInput {
  subtotal: number;
  fulfillment: 'delivery' | 'pickup';
  zoneFee: number | null;
  freeDeliveryAbove: number | null;
  coupon: { discount_type: 'percent' | 'fixed' | 'free_delivery'; discount_value: number } | null;
}

/** Mesma conta do create_order, para mostrar ao cliente antes de enviar. */
export function computeTotals({ subtotal, fulfillment, zoneFee, freeDeliveryAbove, coupon }: CartTotalsInput) {
  let fee = fulfillment === 'delivery' ? zoneFee ?? 0 : 0;
  if (fulfillment === 'delivery' && freeDeliveryAbove != null && subtotal >= freeDeliveryAbove) fee = 0;
  let discount = 0;
  if (coupon) {
    if (coupon.discount_type === 'percent') discount = Math.round((subtotal * coupon.discount_value) / 100);
    else if (coupon.discount_type === 'fixed') discount = Math.min(coupon.discount_value, subtotal);
    else fee = 0;
  }
  return { subtotal, discount, fee, total: subtotal - discount + fee };
}
