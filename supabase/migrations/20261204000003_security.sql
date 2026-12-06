-- =====================================================================
-- Row Level Security: o público só LÊ o cardápio ativo.
-- Pedidos, clientes, cupons e histórico: somente administradores.
-- Pedidos públicos entram APENAS pela função create_order.
-- =====================================================================

alter table public.profiles             enable row level security;
alter table public.store_settings       enable row level security;
alter table public.business_hours       enable row level security;
alter table public.special_hours        enable row level security;
alter table public.banners              enable row level security;
alter table public.categories           enable row level security;
alter table public.products             enable row level security;
alter table public.product_variants     enable row level security;
alter table public.product_ingredients  enable row level security;
alter table public.addon_groups         enable row level security;
alter table public.addons               enable row level security;
alter table public.product_addon_groups enable row level security;
alter table public.customers            enable row level security;
alter table public.customer_addresses   enable row level security;
alter table public.orders               enable row level security;
alter table public.order_items          enable row level security;
alter table public.order_item_addons    enable row level security;
alter table public.order_status_history enable row level security;
alter table public.delivery_zones       enable row level security;
alter table public.payment_methods      enable row level security;
alter table public.coupons              enable row level security;
alter table public.admin_notifications  enable row level security;

-- ---------- perfis ----------
create policy "perfil: dono lê o próprio" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "perfil: admin altera" on public.profiles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- leitura pública do cardápio (somente itens ativos) ----------
create policy "público lê configurações" on public.store_settings for select using (true);
create policy "público lê horários" on public.business_hours for select using (true);
create policy "público lê datas especiais" on public.special_hours for select using (true);
create policy "público lê banners ativos" on public.banners for select using (is_active or public.is_admin());
create policy "público lê categorias ativas" on public.categories for select using (is_active or public.is_admin());
create policy "público lê produtos ativos" on public.products
  for select using ((is_active and not archived) or public.is_admin());
create policy "público lê tamanhos" on public.product_variants for select using (
  (is_active and exists (select 1 from public.products p where p.id = product_id and p.is_active and not p.archived))
  or public.is_admin());
create policy "público lê ingredientes" on public.product_ingredients for select using (
  exists (select 1 from public.products p where p.id = product_id and p.is_active and not p.archived)
  or public.is_admin());
create policy "público lê grupos de adicionais" on public.addon_groups for select using (is_active or public.is_admin());
create policy "público lê adicionais" on public.addons for select using (is_active or public.is_admin());
create policy "público lê vínculos de adicionais" on public.product_addon_groups for select using (true);
create policy "público lê bairros ativos" on public.delivery_zones for select using (is_active or public.is_admin());
create policy "público lê pagamentos ativos" on public.payment_methods for select using (is_active or public.is_admin());

-- ---------- administração: escrita em tudo ----------
do $$
declare t text;
begin
  foreach t in array array[
    'store_settings','business_hours','special_hours','banners','categories','products','product_variants',
    'product_ingredients','addon_groups','addons','product_addon_groups','delivery_zones','payment_methods'
  ] loop
    execute format('create policy "admin insere" on public.%I for insert to authenticated with check (public.is_admin())', t);
    execute format('create policy "admin altera" on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('create policy "admin exclui" on public.%I for delete to authenticated using (public.is_admin())', t);
  end loop;

  -- dados pessoais e operacionais: somente admin (nenhum acesso anônimo)
  foreach t in array array[
    'customers','customer_addresses','orders','order_items','order_item_addons',
    'order_status_history','coupons','admin_notifications'
  ] loop
    execute format('create policy "somente admin" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- ---------- permissões de execução das funções ----------
revoke all on function public.create_order(jsonb) from public;
revoke all on function public.order_receipt(uuid) from public;
revoke all on function public.get_order_by_token(text) from public;
revoke all on function public.validate_coupon(text, integer) from public;
revoke all on function public.store_is_open(timestamptz) from public;
revoke all on function public.is_admin() from public;

grant execute on function public.create_order(jsonb) to anon, authenticated;
grant execute on function public.get_order_by_token(text) to anon, authenticated;
grant execute on function public.validate_coupon(text, integer) to anon, authenticated;
grant execute on function public.store_is_open(timestamptz) to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
-- order_receipt é chamada só por dentro de create_order (security definer)

-- a sequência de número do pedido não é exposta
revoke all on sequence public.orders_number_seq from anon, authenticated;

-- ---------- Realtime: o painel escuta pedidos e notificações ----------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.orders, public.admin_notifications;
  end if;
end $$;
