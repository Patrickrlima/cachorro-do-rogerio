import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { SelectedAddon } from '@/lib/pricing';
import { effectivePrice, unitPrice } from '@/lib/pricing';
import { useStore } from './StoreProvider';

export interface CartItem {
  key: string;
  product_id: string;
  slug: string;
  name: string;
  image_url: string | null;
  variant_id: string | null;
  variant_name: string | null;
  base_price_cents: number;
  addons: SelectedAddon[];
  removed: { id: string; name: string }[];
  notes: string;
  quantity: number;
}

interface CartContextValue {
  items: CartItem[];
  count: number;
  subtotal: number;
  notice: string | null;
  add: (item: Omit<CartItem, 'key'>) => void;
  replace: (key: string, item: Omit<CartItem, 'key'>) => void;
  setQuantity: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  dismissNotice: () => void;
}

const STORAGE_KEY = 'cdr-cart-v1';
const CartContext = createContext<CartContextValue | null>(null);

const lineTotal = (i: CartItem) => unitPrice(i.base_price_cents, i.addons) * i.quantity;
export const cartLineTotal = lineTotal;

function readStorage(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as CartItem[]) : [];
    return Array.isArray(parsed) ? parsed.filter((i) => i && i.product_id && i.quantity > 0) : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { catalog } = useStore();
  const [items, setItems] = useState<CartItem[]>(readStorage);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* armazenamento cheio ou bloqueado: o carrinho segue em memória */
    }
  }, [items]);

  // Quando o cardápio carrega, atualiza preços e remove itens que saíram do cardápio.
  useEffect(() => {
    if (!catalog) return;
    setItems((prev) => {
      let changed = false;
      const next: CartItem[] = [];
      for (const it of prev) {
        const p = catalog.products.find((x) => x.id === it.product_id);
        if (!p || !p.is_available) {
          changed = true;
          continue;
        }
        const v = it.variant_id ? catalog.variants.find((x) => x.id === it.variant_id) : null;
        if (it.variant_id && !v) {
          changed = true;
          continue;
        }
        const base = v ? effectivePrice(v) : effectivePrice(p);
        const addons = it.addons
          .map((a) => {
            const fresh = catalog.addons.find((x) => x.id === a.addon_id && x.is_available);
            return fresh ? { ...a, price_cents: fresh.price_cents, name: fresh.name } : null;
          })
          .filter((a): a is SelectedAddon => !!a);
        if (base !== it.base_price_cents || addons.length !== it.addons.length || addons.some((a, i) => a.price_cents !== it.addons[i].price_cents)) {
          changed = true;
        }
        next.push({ ...it, name: p.name, image_url: p.image_url, base_price_cents: base, addons });
      }
      if (changed) setNotice('Seu carrinho foi atualizado com os preços e a disponibilidade de agora.');
      return changed ? next : prev;
    });
  }, [catalog]);

  const add = useCallback((item: Omit<CartItem, 'key'>) => {
    setItems((prev) => [...prev, { ...item, key: crypto.randomUUID() }]);
  }, []);
  const replace = useCallback((key: string, item: Omit<CartItem, 'key'>) => {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...item, key } : i)));
  }, []);
  const setQuantity = useCallback((key: string, qty: number) => {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, quantity: Math.max(1, Math.min(50, qty)) } : i)));
  }, []);
  const remove = useCallback((key: string) => setItems((prev) => prev.filter((i) => i.key !== key)), []);
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      count: items.reduce((n, i) => n + i.quantity, 0),
      subtotal: items.reduce((s, i) => s + lineTotal(i), 0),
      notice,
      add,
      replace,
      setQuantity,
      remove,
      clear,
      dismissNotice: () => setNotice(null)
    }),
    [items, notice, add, replace, setQuantity, remove, clear]
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart fora do CartProvider');
  return ctx;
}
