import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { Catalog } from '@/services/catalog';
import type { OrderMode } from '@/types/db';

// ---- Supabase simulado: o teste roda sem internet ----
const createOrder = vi.fn();
let mode: OrderMode = 'both';
vi.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true, supabase: {}, errorMessage: (e: { message?: string }) => e?.message ?? 'erro' }));
vi.mock('@/services/orders', async (orig) => ({ ...(await orig<typeof import('@/services/orders')>()), createOrder: (p: unknown) => createOrder(p) }));
vi.mock('@/services/catalog', async (orig) => ({ ...(await orig<typeof import('@/services/catalog')>()), loadCatalog: async () => catalog() }));

function catalog(): Catalog {
  return {
    settings: {
      id: 1, name: 'Cachorro do Rogério', slogan: null, description: null, logo_url: null, favicon_url: null, og_image_url: null,
      color_primary: '#D50000', color_secondary: '#FADE32', color_button: '#D50000', color_background: '#F8F8F8',
      instagram_url: null, whatsapp_number: '5551999610658', address: 'Rua São Borja, 450', city: 'Imbé', state: 'RS', maps_url: null,
      order_mode: mode, whatsapp_message_header: null, whatsapp_message_footer: null, tracking_enabled: true, sound_enabled: true,
      scheduled_orders_enabled: false, manual_status: 'open', closed_message: null, timezone: 'America/Sao_Paulo',
      delivery_enabled: true, pickup_enabled: true, delivery_time_min: null, delivery_time_max: null, pickup_time_min: null,
      min_order_cents: 0, free_delivery_above_cents: null
    },
    hours: [], special: [], banners: [], categories: [],
    products: [{ id: 'p1', category_id: null, name: 'Cachorro 2 Salsichas', slug: 'cachorro-2-salsichas', short_description: null, description: null, image_url: null, price_cents: 2200, promo_price_cents: null, is_active: true, is_available: true, archived: false, is_featured: false, is_best_seller: false, sort_order: 0 }],
    variants: [], ingredients: [], groups: [], addons: [], links: [],
    zones: [{ id: 'z1', city: 'Imbé', neighborhood: 'Barra', fee_cents: 500, min_order_cents: null, eta_minutes: null, is_active: true, sort_order: 0 }],
    payments: [{ id: 'pm1', code: 'pix', label: 'Pix', allows_change: false, is_active: true, sort_order: 0 }]
  };
}

const receipt = {
  order_id: 'o1', number: 7, token: 't'.repeat(64), status: 'awaiting_confirmation', customer_name: 'Maria', customer_phone: '51988887777',
  fulfillment: 'delivery', address: { street: 'Rua A', number: '10', neighborhood: 'Barra', city: 'Imbé' }, payment_method_label: 'Pix',
  change_for_cents: null, notes: null, scheduled_for: null, subtotal_cents: 2200, discount_cents: 0, delivery_fee_cents: 500, total_cents: 2700,
  created_at: new Date().toISOString(), duplicate: false,
  items: [{ product_name: 'Cachorro 2 Salsichas', variant_name: null, quantity: 1, unit_price_cents: 2200, line_total_cents: 2200, removed_ingredients: [], notes: null, addons: [] }]
};

function Tracking() {
  const loc = useLocation() as { pathname: string; state?: { openWhatsApp?: boolean } };
  return <p>tracking {loc.pathname} wa={String(!!loc.state?.openWhatsApp)}</p>;
}

async function setup(m: OrderMode, draft: Record<string, unknown> = {}) {
  mode = m;
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem('cdr-cart-v1', JSON.stringify([{ key: 'k1', product_id: 'p1', slug: 'cachorro-2-salsichas', name: 'Cachorro 2 Salsichas', image_url: null, variant_id: null, variant_name: null, base_price_cents: 2200, addons: [], removed: [], notes: '', quantity: 1 }]));
  const { updateDraft } = await import('@/store/checkoutDraft');
  updateDraft({ name: 'Maria Silva', phone: '(51) 98888-7777', fulfillment: 'delivery', zone_id: 'z1', street: 'Rua A', number: '10', payment: 'pix', attemptKey: null, coupon: null, ...draft });
  const { ToastProvider } = await import('@/components/ui/Feedback');
  const { StoreProvider } = await import('@/store/StoreProvider');
  const { CartProvider } = await import('@/store/CartProvider');
  const { default: CheckoutPage } = await import('./CheckoutPage');
  render(
    <ToastProvider><StoreProvider><CartProvider>
      <MemoryRouter initialEntries={['/checkout']}>
        <Routes>
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/pedido/:token" element={<Tracking />} />
          <Route path="/carrinho" element={<p>carrinho</p>} />
          <Route path="/" element={<p>inicio</p>} />
        </Routes>
      </MemoryRouter>
    </CartProvider></StoreProvider></ToastProvider>
  );
  return await screen.findByRole('button', { name: /Enviar (pedido|no WhatsApp)/ });
}

// jsdom não implementa rolagem
Element.prototype.scrollIntoView = () => undefined;
window.scrollTo = () => undefined;

beforeEach(() => {
  cleanup();
  createOrder.mockReset();
});

describe('checkout — três modalidades de recebimento', () => {
  it('Modo 1 (somente WhatsApp): abre o WhatsApp e NÃO grava no painel', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const btn = await setup('whatsapp');
    fireEvent.click(btn);
    expect(createOrder).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledTimes(1);
    const url = String(open.mock.calls[0][0]);
    expect(url.startsWith('https://wa.me/5551999610658?text=')).toBe(true);
    const text = decodeURIComponent(url.split('text=')[1]);
    expect(text).toContain('*NOVO PEDIDO*');
    expect(text).toContain('1x Cachorro 2 Salsichas');
    expect(text).toContain('*Total: R$ 27,00*');
    expect(await screen.findByText(/Seu pedido está pronto no WhatsApp/)).toBeTruthy();
    open.mockRestore();
  });

  it('Modo 2 (somente painel): grava pelo servidor e vai para o acompanhamento, sem WhatsApp', async () => {
    createOrder.mockResolvedValue({ ...receipt, status: 'new' });
    const btn = await setup('panel');
    fireEvent.click(btn);
    await screen.findByText(/tracking/);
    expect(createOrder).toHaveBeenCalledTimes(1);
    const payload = createOrder.mock.calls[0][0];
    expect(payload.idempotency_key).toMatch(/^ord-/);
    expect(payload.items[0]).toMatchObject({ product_id: 'p1', quantity: 1 });
    expect(payload.items[0]).not.toHaveProperty('price_cents'); // preço nunca sai do navegador
    expect(screen.getByText(/wa=false/)).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('cdr-cart-v1') ?? '[]')).toHaveLength(0);
  });

  it('Modo 3 (WhatsApp + painel): grava primeiro e depois leva ao WhatsApp com o número do pedido', async () => {
    createOrder.mockResolvedValue(receipt);
    const btn = await setup('both');
    fireEvent.click(btn);
    await screen.findByText(/wa=true/);
    const saved = JSON.parse(sessionStorage.getItem(`cdr-order-${receipt.token}`) ?? '{}');
    expect(saved.waText).toContain('*NOVO PEDIDO #0007*');
    expect(saved.waText).toContain(`/pedido/${receipt.token}`);
  });

  it('clique duplo não cria dois pedidos', async () => {
    let resolve!: (v: unknown) => void;
    createOrder.mockImplementation(() => new Promise((r) => (resolve = r)));
    const btn = await setup('both');
    fireEvent.click(btn);
    fireEvent.click(btn);
    fireEvent.click(btn);
    expect(createOrder).toHaveBeenCalledTimes(1);
    resolve(receipt);
    await screen.findByText(/tracking/);
  });

  it('falha de conexão: tentar de novo reutiliza o MESMO identificador (sem duplicar)', async () => {
    createOrder.mockRejectedValueOnce(new Error('Sem conexão com o servidor.')).mockResolvedValueOnce(receipt);
    const btn = await setup('panel');
    fireEvent.click(btn);
    expect(await screen.findByText(/Sem conexão com o servidor/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Enviar (pedido|no WhatsApp)/ }));
    await screen.findByText(/tracking/);
    expect(createOrder.mock.calls[0][0].idempotency_key).toBe(createOrder.mock.calls[1][0].idempotency_key);
  });

  it('valida os dados antes de enviar', async () => {
    const btn = await setup('panel', { phone: '123', street: '' });
    fireEvent.click(btn);
    await waitFor(() => expect(screen.getByText(/WhatsApp válido/)).toBeTruthy());
    expect(screen.getByText(/Informe a rua/)).toBeTruthy();
    expect(createOrder).not.toHaveBeenCalled();
  });
});
