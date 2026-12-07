-- Banners por dia da semana (0 = domingo). null/vazio = aparece todos os dias.
alter table public.banners
  add column if not exists weekdays smallint[]
  check (weekdays is null or weekdays <@ array[0,1,2,3,4,5,6]::smallint[]);
-- =====================================================================
-- Conteúdo tirado das postagens do Instagram @cachorrodorogerio_2025.
-- Preços conforme divulgados nos cartazes — o Rogério confere e ajusta no painel.
-- =====================================================================

-- Formas de pagamento que aparecem nos cartazes
insert into public.payment_methods (code, label, allows_change, sort_order) values
  ('lecard', 'Lecard (vale)', false, 6),
  ('alelo', 'Alelo (vale)', false, 7)
on conflict (code) do nothing;

-- Descrição da loja
update public.store_settings set
  description = 'Tele-entrega, retirada e o nosso espaço na Barra de Imbé com sinuca, música ao vivo, espaço kids e chopp gelado. Também estamos no iFood!'
where id = 1;

-- Fotos reais nos produtos que já existiam
update public.products set image_url = '/promo/foodphoto.webp' where slug = 'cachorro-2-salsichas';
update public.products set image_url = '/promo/dogs.webp'      where slug = 'promo-3-dogs' and image_url is null;
update public.products set image_url = '/promo/promo3.webp'    where slug = 'combo-familia' and image_url is null;

-- Novos produtos dos cartazes
insert into public.products (category_id, name, slug, short_description, description, image_url,
                             price_cents, promo_price_cents, is_best_seller, is_featured, sort_order)
select c.id, x.name, x.slug, x.sd, x.d, x.img, x.price, null::integer, false, x.feat, x.ord
from (values
  ('especiais', 'Dog Prensadão', 'dog-prensadao',
   'Cachorro-quente prensado na chapa.', 'O dog prensadão do Cachorro, quentinho e crocante.',
   '/promo/prensadao.webp', 1990, false, 1),
  ('especiais', 'Hambúrguer com Batata Pequena', 'hamburguer-com-batata',
   'Hambúrguer + porção pequena de batata frita.', 'Hambúrguer acompanhado de batata frita pequena.',
   '/promo/hamburguer.webp', 1990, false, 2),
  ('especiais', 'Pastel', 'pastel',
   'Pastel de frango ou de carne.', 'Pastel crocante, recheio de frango ou de carne. Sucesso do Domingo do Pastel!',
   '/promo/pastel.webp', 1499, false, 3),
  ('promocoes', 'Segunda da Ressaca', 'segunda-da-ressaca',
   '2 dogs + 10 acompanhamentos + 2 refri 200 ml.',
   '2 dogs de carne de panela ou frango, mais 10 acompanhamentos e 2 refrigerantes de 200 ml.',
   '/promo/segunda-dog.webp', 4499, true, 2)
) as x(cat, name, slug, sd, d, img, price, feat, ord)
join public.categories c on c.slug = x.cat
on conflict (slug) do nothing;

-- Sabores do pastel
insert into public.product_variants (product_id, name, price_cents, sort_order)
select p.id, v.name, 1499, v.ord
from public.products p, (values ('Frango', 1), ('Carne', 2)) as v(name, ord)
where p.slug = 'pastel'
  and not exists (select 1 from public.product_variants pv where pv.product_id = p.id);

-- Recheio da Segunda da Ressaca
insert into public.product_variants (product_id, name, price_cents, sort_order)
select p.id, v.name, 4499, v.ord
from public.products p, (values ('Carne de panela', 1), ('Frango', 2)) as v(name, ord)
where p.slug = 'segunda-da-ressaca'
  and not exists (select 1 from public.product_variants pv where pv.product_id = p.id);

-- Banners do topo: um fixo + um por dia de promoção
insert into public.banners (title, subtitle, cta_label, cta_url, image_desktop_url, image_mobile_url, weekdays, sort_order)
select x.t, x.s, x.cl, x.cu, x.img, x.img, x.wd, x.ord
from (values
  ('Segunda da Ressaca', '2 dogs + 10 acompanhamentos + 2 refri 200 ml por R$ 44,99',
   'Quero a promoção', '/produto/segunda-da-ressaca', '/promo/segunda-dog.webp', array[1]::smallint[], 2),
  ('Sexta Docinho', 'Comprou qualquer lanche no Cachorro, ganhou sobremesa! Chopp 500 ml R$ 9,90 e música ao vivo (consumo no local).',
   'Ver lanches', '#cardapio', '/promo/sobremesas.webp', array[5]::smallint[], 3),
  ('Domingo do Pastel', 'Pastel de frango ou carne R$ 14,99. Hambúrguer + batata e Dog Prensadão R$ 19,90.',
   'Pedir pastel', '/produto/pastel', '/promo/pastel.webp', array[0]::smallint[], 4),
  ('Sinuca, música ao vivo e chopp gelado', 'Venha conhecer nossa nova casa: Rua São Borja, 450 — Barra de Imbé.',
   null, null, '/promo/sinuca.webp', null::smallint[], 5)
) as x(t, s, cl, cu, img, wd, ord)
where not exists (select 1 from public.banners b where b.title = x.t);

-- Cupom de 15% em todos os lanches (como na Black Friday) — criado DESATIVADO; ative no painel quando quiser.
insert into public.coupons (code, description, discount_type, discount_value, is_active)
values ('LANCHE15', '15% de desconto em todos os lanches', 'percent', 15, false)
on conflict (code) do nothing;
