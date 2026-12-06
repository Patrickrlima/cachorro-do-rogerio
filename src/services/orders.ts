import { supabase } from '@/lib/supabase';
import type { OrderReceipt, PublicOrder } from '@/types/db';

export interface CreateOrderPayload {
  idempotency_key: string;
  customer: { name: string; phone: string };
  fulfillment: 'delivery' | 'pickup';
  address: { zone_id: string; street: string; number: string; complement?: string; reference?: string } | null;
  payment_method: string;
  change_for_cents: number | null;
  notes: string;
  coupon_code: string | null;
  scheduled_for: string | null;
  items: {
    product_id: string;
    variant_id: string | null;
    quantity: number;
    addons: { addon_id: string; quantity: number }[];
    removed_ingredient_ids: string[];
    notes: string;
  }[];
}

/** Cria o pedido pela função segura do banco (preços recalculados no servidor). */
export async function createOrder(payload: CreateOrderPayload): Promise<OrderReceipt> {
  if (!navigator.onLine) throw new Error('Você está sem internet. O pedido não foi enviado.');
  const { data, error } = await supabase.rpc('create_order', { payload });
  if (error) throw error;
  return data as OrderReceipt;
}

export async function getOrderByToken(token: string): Promise<PublicOrder | null> {
  const { data, error } = await supabase.rpc('get_order_by_token', { p_token: token });
  if (error) throw error;
  return (data as PublicOrder | null) ?? null;
}

export type CouponResult =
  | { valid: true; code: string; discount_type: 'percent' | 'fixed' | 'free_delivery'; discount_value: number; description: string | null }
  | { valid: false; message: string };

export async function validateCoupon(code: string, subtotalCents: number): Promise<CouponResult> {
  const { data, error } = await supabase.rpc('validate_coupon', { p_code: code, p_subtotal_cents: subtotalCents });
  if (error) throw error;
  return data as CouponResult;
}

/** Identificador único por tentativa de checkout (evita pedido duplicado). */
export function newIdempotencyKey(): string {
  return `ord-${crypto.randomUUID()}`;
}
