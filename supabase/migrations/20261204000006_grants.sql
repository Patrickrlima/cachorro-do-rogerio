-- =====================================================================
-- Permissões da API (Data API). Projetos novos do Supabase não liberam
-- as tabelas automaticamente: é preciso conceder explicitamente.
-- O RLS continua filtrando linha por linha.
-- =====================================================================
grant usage on schema public to anon, authenticated;

-- visitante (anon): só leitura do cardápio
grant select on
  public.store_settings, public.business_hours, public.special_hours, public.banners,
  public.categories, public.products, public.product_variants, public.product_ingredients,
  public.addon_groups, public.addons, public.product_addon_groups,
  public.delivery_zones, public.payment_methods
to anon;

-- usuário logado: o RLS decide o que cada um pode ver/alterar (admin vê tudo)
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.customer_stats to authenticated;
