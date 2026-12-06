import { useSyncExternalStore } from 'react';
import type { CouponResult } from '@/services/orders';

export interface CheckoutDraft {
  name: string;
  phone: string;
  fulfillment: 'delivery' | 'pickup';
  zone_id: string;
  street: string;
  number: string;
  complement: string;
  reference: string;
  payment: string;
  change: number | null;
  notes: string;
  coupon: Extract<CouponResult, { valid: true }> | null;
  scheduled_for: string;
  /** chave de idempotência da tentativa atual de envio */
  attemptKey: string | null;
}

const KEY = 'cdr-checkout-v1';
const empty: CheckoutDraft = {
  name: '', phone: '', fulfillment: 'delivery', zone_id: '', street: '', number: '', complement: '', reference: '',
  payment: '', change: null, notes: '', coupon: null, scheduled_for: '', attemptKey: null
};

let state: CheckoutDraft = (() => {
  try {
    return { ...empty, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<CheckoutDraft>) };
  } catch {
    return empty;
  }
})();
const listeners = new Set<() => void>();

export function updateDraft(patch: Partial<CheckoutDraft>) {
  state = { ...state, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignora armazenamento indisponível */
  }
  listeners.forEach((l) => l());
}

/** Depois de um pedido enviado: mantém nome, telefone e endereço; limpa o resto. */
export function resetDraftAfterOrder() {
  updateDraft({ notes: '', coupon: null, change: null, scheduled_for: '', attemptKey: null });
}

export function useCheckoutDraft(): [CheckoutDraft, typeof updateDraft] {
  const s = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state
  );
  return [s, updateDraft];
}
