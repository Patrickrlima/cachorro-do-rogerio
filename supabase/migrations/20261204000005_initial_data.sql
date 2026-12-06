-- =====================================================================
-- Dados iniciais REAIS (tirados do Instagram @cachorrodorogerio_2025).
-- Tudo pode ser alterado depois pelo painel. Nada aqui é fictício:
-- horários, bairros e taxas NÃO vêm preenchidos — configure no painel.
-- =====================================================================

insert into public.store_settings (
  id, name, slogan, description, logo_url, og_image_url, instagram_url, whatsapp_number,
  address, city, state, order_mode, whatsapp_message_footer, tracking_enabled, sound_enabled,
  delivery_enabled, pickup_enabled
) values (
  1, 'Cachorro do Rogério',
  'O melhor cachorro-quente do litoral gaúcho',
  'Entregamos no conforto da sua casa. Tele-entrega e retirada no local.',
  '/brand/logo.webp', '/og-image.jpg',
  'https://www.instagram.com/cachorrodorogerio_2025',
  '5551999610658',
  'Rua São Borja, 450 — Barra', 'Imbé', 'RS',
  'both', 'Obrigado pela preferência!', true, true, true, true
) on conflict (id) do nothing;

insert into public.categories (name, slug, sort_order) values
  ('Cachorros-quentes', 'cachorros-quentes', 1),
  ('Especiais', 'especiais', 2),
  ('Combos', 'combos', 3),
  ('Porções', 'porcoes', 4),
  ('Bebidas', 'bebidas', 5),
  ('Adicionais', 'adicionais', 6),
  ('Promoções', 'promocoes', 7)
on conflict (slug) do nothing;

insert into public.payment_methods (code, label, allows_change, sort_order) values
  ('pix', 'Pix', false, 1),
  ('dinheiro', 'Dinheiro', true, 2),
  ('credito', 'Cartão de crédito', false, 3),
  ('debito', 'Cartão de débito', false, 4),
  ('banricard', 'BanriCard', false, 5)
on conflict (code) do nothing;

-- Produtos e preços divulgados nos posts do Instagram
insert into public.products (category_id, name, slug, short_description, description, image_url,
                             price_cents, promo_price_cents, is_best_seller, is_featured, sort_order)
select c.id, x.name, x.slug, x.short_description, x.description, x.image_url, x.price, x.promo, x.best, x.featured, x.ord
from (values
  ('cachorros-quentes', 'Cachorro 2 Salsichas', 'cachorro-2-salsichas',
   'Pão, 2 salsichas e 12 ingredientes.', 'O clássico da casa: pão, 2 salsichas e 12 ingredientes.',
   '/brand/banner.webp', 2200, null::integer, true, true, 1),
  ('promocoes', 'Promo 3 Dogs + Refri 600 ml', 'promo-3-dogs',
   '3 cachorros de 2 salsichas + 1 refrigerante 600 ml.', 'Na compra de 3 dogs de 2 salsichas, ganhe 1 refri 600 ml.',
   null, 6600, 5900, false, true, 1),
  ('combos', 'Combo Família', 'combo-familia',
   '4 cachorros de 2 salsichas + Fanta 2 litros.', '4 cachorros-quentes de 2 salsichas e 1 Fanta 2 litros.',
   null, 8900, null::integer, false, true, 1)
) as x(cat, name, slug, short_description, description, image_url, price, promo, best, featured, ord)
join public.categories c on c.slug = x.cat
on conflict (slug) do nothing;

insert into public.banners (title, subtitle, cta_label, cta_url, image_desktop_url, image_mobile_url, sort_order)
select 'O melhor cachorro-quente do litoral gaúcho', 'Tele-entrega e retirada na Barra de Imbé',
       'Ver cardápio', '#cardapio', '/brand/banner.webp', '/brand/banner.webp', 1
where not exists (select 1 from public.banners);
