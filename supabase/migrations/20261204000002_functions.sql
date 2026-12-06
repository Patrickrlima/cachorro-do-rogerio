-- =====================================================================
-- Funções de negócio (rodam no servidor, com validação de preços)
-- =====================================================================

-- ---------- quem é administrador ----------
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'staff')
  );
$$;

-- ---------- cria o perfil quando um usuário se cadastra no Auth ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', null))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Impede que alguém promova a si mesmo pelo frontend: só admins mudam "role".
create or replace function public.protect_profile_role()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin() then
    raise exception 'Sem permissão para alterar o papel do usuário' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_protect_role before update on public.profiles
  for each row execute function public.protect_profile_role();

-- ---------- loja aberta? (horário automático + fechamento manual) ----------
create or replace function public.store_is_open(p_at timestamptz default now())
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  s public.store_settings;
  local_ts timestamp;
  local_date date;
  local_time time;
  dow int;
  sp public.special_hours;
  prev_sp public.special_hours;
begin
  select * into s from public.store_settings where id = 1;
  if not found then return false; end if;
  if s.manual_status = 'open' then return true; end if;
  if s.manual_status = 'closed' then return false; end if;

  local_ts := p_at at time zone s.timezone;
  local_date := local_ts::date;
  local_time := local_ts::time;
  dow := extract(dow from local_ts)::int;

  -- 1) data especial de hoje
  select * into sp from public.special_hours where date = local_date;
  if found then
    if sp.is_closed then return false; end if;
    if sp.closes_at > sp.opens_at then
      return local_time >= sp.opens_at and local_time < sp.closes_at;
    end if;
    if local_time >= sp.opens_at then return true; end if;
  else
    -- 2) horário normal de hoje
    if exists (
      select 1 from public.business_hours b
      where b.weekday = dow and (
        (b.closes_at > b.opens_at and local_time >= b.opens_at and local_time < b.closes_at)
        or (b.closes_at <= b.opens_at and local_time >= b.opens_at)
      )
    ) then return true; end if;
  end if;

  -- 3) horário de ontem que passou da meia-noite
  select * into prev_sp from public.special_hours where date = local_date - 1;
  if found then
    return not prev_sp.is_closed and prev_sp.closes_at <= prev_sp.opens_at and local_time < prev_sp.closes_at;
  end if;
  return exists (
    select 1 from public.business_hours b
    where b.weekday = (dow + 6) % 7 and b.closes_at <= b.opens_at and local_time < b.closes_at
  );
end $$;

-- ---------- validação pública de cupom (não expõe a tabela) ----------
create or replace function public.validate_coupon(p_code text, p_subtotal_cents integer)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare c public.coupons;
begin
  select * into c from public.coupons where code = upper(trim(p_code));
  if not found or not c.is_active
     or (c.starts_at is not null and c.starts_at > now())
     or (c.expires_at is not null and c.expires_at < now())
     or (c.max_uses is not null and c.used_count >= c.max_uses) then
    return jsonb_build_object('valid', false, 'message', 'Cupom inválido ou expirado.');
  end if;
  if p_subtotal_cents < c.min_order_cents then
    return jsonb_build_object('valid', false,
      'message', 'Este cupom vale para pedidos a partir de R$ ' || replace(to_char(c.min_order_cents / 100.0, 'FM999990.00'), '.', ',') || '.');
  end if;
  return jsonb_build_object('valid', true, 'code', c.code, 'discount_type', c.discount_type,
                            'discount_value', c.discount_value, 'description', c.description);
end $$;

-- ---------- criação de pedido (única porta de entrada pública) ----------
create or replace function public.create_order(payload jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = public
as $$
declare
  s public.store_settings;
  v_key text := payload ->> 'idempotency_key';
  existing public.orders;
  v_name text := btrim(regexp_replace(coalesce(payload #>> '{customer,name}', ''), '[[:cntrl:]<>]', '', 'g'));
  v_phone text := regexp_replace(coalesce(payload #>> '{customer,phone}', ''), '\D', '', 'g');
  v_fulfillment text := payload ->> 'fulfillment';
  v_notes text := left(btrim(regexp_replace(coalesce(payload ->> 'notes', ''), '[[:cntrl:]<>]', ' ', 'g')), 300);
  v_payment public.payment_methods;
  v_change integer := nullif(payload ->> 'change_for_cents', '')::integer;
  v_zone public.delivery_zones;
  v_address jsonb;
  v_coupon public.coupons;
  v_scheduled timestamptz := nullif(payload ->> 'scheduled_for', '')::timestamptz;
  v_subtotal integer := 0;
  v_discount integer := 0;
  v_fee integer := 0;
  v_total integer;
  v_min integer;
  v_customer_id uuid;
  v_order public.orders;
  v_status text;
  item jsonb;
  sel jsonb;
  p public.products;
  v public.product_variants;
  g record;
  a public.addons;
  v_qty integer;
  v_base integer;
  v_unit integer;
  v_line integer;
  v_removed text[];
  v_item_notes text;
  v_item_id uuid;
  v_addon_qty integer;
  v_count integer;
  v_items_out jsonb := '[]'::jsonb;
  v_addons_out jsonb;
  v_recent integer;
begin
  -- idempotência: o mesmo pedido reenviado devolve o pedido já criado
  if v_key is null or char_length(v_key) < 16 or char_length(v_key) > 80 then
    raise exception 'Identificador do pedido inválido' using errcode = '22023';
  end if;
  select * into existing from public.orders where idempotency_key = v_key;
  if found then
    return public.order_receipt(existing.id) || jsonb_build_object('duplicate', true);
  end if;

  select * into s from public.store_settings where id = 1;
  if s.order_mode = 'whatsapp' then
    raise exception 'A loja está recebendo pedidos somente pelo WhatsApp' using errcode = 'P0001';
  end if;

  -- dados do cliente
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Informe seu nome' using errcode = 'P0001';
  end if;
  if v_phone !~ '^[0-9]{10,13}$' then
    raise exception 'Telefone inválido' using errcode = 'P0001';
  end if;

  -- limite de pedidos (proteção contra abuso)
  select count(*) into v_recent from public.orders
   where customer_phone = v_phone and created_at > now() - interval '10 minutes';
  if v_recent >= 3 then
    raise exception 'Muitos pedidos em pouco tempo. Aguarde alguns minutos ou chame a loja no WhatsApp.' using errcode = 'P0001';
  end if;
  select count(*) into v_recent from public.orders where created_at > now() - interval '1 minute';
  if v_recent >= 30 then
    raise exception 'Muitos pedidos no momento. Tente de novo em instantes.' using errcode = 'P0001';
  end if;

  -- loja aberta (ou pedido agendado permitido)
  if v_scheduled is not null then
    if not s.scheduled_orders_enabled then
      raise exception 'A loja não está aceitando pedidos agendados' using errcode = 'P0001';
    end if;
    if v_scheduled < now() + interval '15 minutes' or v_scheduled > now() + interval '7 days' then
      raise exception 'Horário de agendamento inválido' using errcode = 'P0001';
    end if;
    if not public.store_is_open(v_scheduled) then
      raise exception 'A loja estará fechada no horário escolhido' using errcode = 'P0001';
    end if;
  elsif not public.store_is_open() then
    raise exception 'A loja está fechada agora' using errcode = 'P0001';
  end if;

  -- modalidade
  if v_fulfillment = 'delivery' then
    if not s.delivery_enabled then raise exception 'Delivery indisponível no momento' using errcode = 'P0001'; end if;
    select * into v_zone from public.delivery_zones
     where id = nullif(payload #>> '{address,zone_id}', '')::uuid and is_active;
    if not found then raise exception 'Bairro não atendido' using errcode = 'P0001'; end if;
    if char_length(btrim(coalesce(payload #>> '{address,street}', ''))) < 3
       or char_length(btrim(coalesce(payload #>> '{address,number}', ''))) < 1 then
      raise exception 'Informe rua e número' using errcode = 'P0001';
    end if;
    v_address := jsonb_build_object(
      'street', left(btrim(payload #>> '{address,street}'), 120),
      'number', left(btrim(payload #>> '{address,number}'), 20),
      'neighborhood', v_zone.neighborhood,
      'city', v_zone.city,
      'complement', left(btrim(coalesce(payload #>> '{address,complement}', '')), 120),
      'reference', left(btrim(coalesce(payload #>> '{address,reference}', '')), 160)
    );
  elsif v_fulfillment = 'pickup' then
    if not s.pickup_enabled then raise exception 'Retirada indisponível no momento' using errcode = 'P0001'; end if;
  else
    raise exception 'Modalidade inválida' using errcode = 'P0001';
  end if;

  -- pagamento
  select * into v_payment from public.payment_methods where code = payload ->> 'payment_method' and is_active;
  if not found then raise exception 'Forma de pagamento indisponível' using errcode = 'P0001'; end if;
  if not v_payment.allows_change then v_change := null; end if;

  if jsonb_typeof(payload -> 'items') <> 'array' or jsonb_array_length(payload -> 'items') = 0 then
    raise exception 'Seu carrinho está vazio' using errcode = 'P0001';
  end if;
  if jsonb_array_length(payload -> 'items') > 40 then
    raise exception 'Itens demais em um pedido' using errcode = 'P0001';
  end if;

  -- cria o pedido "rascunho" para receber os itens; valores finais logo abaixo
  insert into public.orders (
    public_token, idempotency_key, customer_name, customer_phone, fulfillment, address, zone_id,
    payment_method_code, payment_method_label, notes, subtotal_cents, total_cents,
    status, source_mode, scheduled_for
  ) values (
    replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
    v_key, v_name, v_phone, v_fulfillment, v_address, v_zone.id,
    v_payment.code, v_payment.label, nullif(v_notes, ''), 0, 0,
    case when s.order_mode = 'both' then 'awaiting_confirmation' else 'new' end,
    s.order_mode, v_scheduled
  )
  on conflict (idempotency_key) do nothing
  returning * into v_order;
  if v_order.id is null then
    -- outro clique simultâneo já criou este mesmo pedido
    select * into existing from public.orders where idempotency_key = v_key;
    return public.order_receipt(existing.id) || jsonb_build_object('duplicate', true);
  end if;

  -- itens: TODOS os preços vêm do banco, nunca do navegador
  for item in select * from jsonb_array_elements(payload -> 'items') loop
    v_qty := coalesce((item ->> 'quantity')::integer, 0);
    if v_qty < 1 or v_qty > 50 then raise exception 'Quantidade inválida' using errcode = 'P0001'; end if;

    select * into p from public.products
     where id = (item ->> 'product_id')::uuid and is_active and not archived;
    if not found then raise exception 'Um produto do carrinho não está mais disponível' using errcode = 'P0001'; end if;
    if not p.is_available then raise exception '% está esgotado', p.name using errcode = 'P0001'; end if;

    if nullif(item ->> 'variant_id', '') is not null then
      select * into v from public.product_variants
       where id = (item ->> 'variant_id')::uuid and product_id = p.id and is_active;
      if not found then raise exception 'Tamanho indisponível para %', p.name using errcode = 'P0001'; end if;
      v_base := coalesce(v.promo_price_cents, v.price_cents);
    else
      if exists (select 1 from public.product_variants where product_id = p.id and is_active) then
        raise exception 'Escolha o tamanho de %', p.name using errcode = 'P0001';
      end if;
      v := null;
      v_base := coalesce(p.promo_price_cents, p.price_cents);
    end if;

    -- ingredientes removidos (só os removíveis deste produto)
    select coalesce(array_agg(pi.name order by pi.sort_order), '{}') into v_removed
      from public.product_ingredients pi
     where pi.product_id = p.id and pi.is_removable
       and pi.id::text in (select jsonb_array_elements_text(coalesce(item -> 'removed_ingredient_ids', '[]'::jsonb)));

    v_item_notes := nullif(left(btrim(regexp_replace(coalesce(item ->> 'notes', ''), '[[:cntrl:]<>]', ' ', 'g')), 200), '');

    insert into public.order_items (order_id, product_id, product_name, variant_name, base_price_cents,
                                    unit_price_cents, quantity, removed_ingredients, notes, line_total_cents)
    values (v_order.id, p.id, p.name, v.name, v_base, v_base, v_qty, v_removed, v_item_notes, 0)
    returning id into v_item_id;

    v_unit := v_base;
    v_addons_out := '[]'::jsonb;

    -- adicionais: precisam pertencer a um grupo ligado ao produto
    for sel in select * from jsonb_array_elements(coalesce(item -> 'addons', '[]'::jsonb)) loop
      v_addon_qty := coalesce((sel ->> 'quantity')::integer, 1);
      select ad.* into a from public.addons ad
        join public.product_addon_groups pag on pag.group_id = ad.group_id and pag.product_id = p.id
        join public.addon_groups ag on ag.id = ad.group_id and ag.is_active
       where ad.id = (sel ->> 'addon_id')::uuid and ad.is_active and ad.is_available;
      if not found then raise exception 'Um adicional escolhido não está disponível' using errcode = 'P0001'; end if;
      if v_addon_qty < 1 or v_addon_qty > a.max_quantity then
        raise exception 'Quantidade de adicional inválida' using errcode = 'P0001';
      end if;
      insert into public.order_item_addons (order_item_id, addon_id, group_name, addon_name, unit_price_cents, quantity)
      select v_item_id, a.id, ag.name, a.name, a.price_cents, v_addon_qty from public.addon_groups ag where ag.id = a.group_id;
      v_unit := v_unit + a.price_cents * v_addon_qty;
    end loop;

    -- regras de cada grupo (mínimo, máximo, obrigatório, escolha única)
    for g in
      select ag.* from public.addon_groups ag
        join public.product_addon_groups pag on pag.group_id = ag.id
       where pag.product_id = p.id and ag.is_active
    loop
      select coalesce(sum(oia.quantity), 0), count(*) into v_addon_qty, v_count
        from public.order_item_addons oia join public.addons ad on ad.id = oia.addon_id
       where oia.order_item_id = v_item_id and ad.group_id = g.id;
      if v_addon_qty < greatest(g.min_select, case when g.is_required then 1 else 0 end) then
        raise exception 'Escolha uma opção em "%" (%)', g.name, p.name using errcode = 'P0001';
      end if;
      if v_addon_qty > g.max_select or (g.selection_type = 'single' and v_count > 1) then
        raise exception 'Opções demais em "%" (%)', g.name, p.name using errcode = 'P0001';
      end if;
    end loop;

    v_line := v_unit * v_qty;
    update public.order_items set unit_price_cents = v_unit, line_total_cents = v_line where id = v_item_id;
    v_subtotal := v_subtotal + v_line;
  end loop;

  -- pedido mínimo e taxa
  v_min := greatest(s.min_order_cents, coalesce(v_zone.min_order_cents, 0));
  if v_subtotal < v_min then
    raise exception 'Pedido mínimo de R$ %', replace(to_char(v_min / 100.0, 'FM999990.00'), '.', ',') using errcode = 'P0001';
  end if;
  if v_fulfillment = 'delivery' then
    v_fee := v_zone.fee_cents;
    if s.free_delivery_above_cents is not null and v_subtotal >= s.free_delivery_above_cents then v_fee := 0; end if;
  end if;

  -- cupom
  if nullif(btrim(coalesce(payload ->> 'coupon_code', '')), '') is not null then
    select * into v_coupon from public.coupons where code = upper(btrim(payload ->> 'coupon_code')) for update;
    if not found or not v_coupon.is_active
       or (v_coupon.starts_at is not null and v_coupon.starts_at > now())
       or (v_coupon.expires_at is not null and v_coupon.expires_at < now())
       or (v_coupon.max_uses is not null and v_coupon.used_count >= v_coupon.max_uses)
       or v_subtotal < v_coupon.min_order_cents then
      raise exception 'Cupom inválido para este pedido' using errcode = 'P0001';
    end if;
    if v_coupon.discount_type = 'percent' then
      v_discount := round(v_subtotal * v_coupon.discount_value / 100.0);
    elsif v_coupon.discount_type = 'fixed' then
      v_discount := least(v_coupon.discount_value, v_subtotal);
    else
      v_fee := 0;
    end if;
    update public.coupons set used_count = used_count + 1 where id = v_coupon.id;
  end if;

  v_total := v_subtotal - v_discount + v_fee;
  if v_change is not null and v_change < v_total then
    raise exception 'O valor para troco é menor que o total' using errcode = 'P0001';
  end if;

  -- cliente (cadastro automático pelo telefone)
  insert into public.customers (name, phone) values (v_name, v_phone)
  on conflict (phone) do update set name = excluded.name
  returning id into v_customer_id;
  if v_fulfillment = 'delivery' then
    insert into public.customer_addresses (customer_id, street, number, neighborhood, city, complement, reference, zone_id)
    select v_customer_id, v_address ->> 'street', v_address ->> 'number', v_address ->> 'neighborhood',
           v_address ->> 'city', nullif(v_address ->> 'complement', ''), nullif(v_address ->> 'reference', ''), v_zone.id
     where not exists (
       select 1 from public.customer_addresses ca
        where ca.customer_id = v_customer_id and lower(ca.street) = lower(v_address ->> 'street')
          and ca.number = v_address ->> 'number' and ca.zone_id = v_zone.id);
    update public.customer_addresses set last_used_at = now()
     where customer_id = v_customer_id and lower(street) = lower(v_address ->> 'street')
       and number = v_address ->> 'number' and zone_id = v_zone.id;
  end if;

  update public.orders set
    customer_id = v_customer_id, subtotal_cents = v_subtotal, discount_cents = v_discount,
    delivery_fee_cents = v_fee, total_cents = v_total, change_for_cents = v_change,
    coupon_id = v_coupon.id, coupon_code = v_coupon.code
  where id = v_order.id;

  return public.order_receipt(v_order.id) || jsonb_build_object('duplicate', false);
end $$;

-- ---------- recibo usado na resposta do create_order (dados do próprio pedido) ----------
create or replace function public.order_receipt(p_order_id uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'order_id', o.id,
    'number', o.number,
    'token', o.public_token,
    'status', o.status,
    'customer_name', o.customer_name,
    'customer_phone', o.customer_phone,
    'fulfillment', o.fulfillment,
    'address', o.address,
    'payment_method_label', o.payment_method_label,
    'change_for_cents', o.change_for_cents,
    'notes', o.notes,
    'scheduled_for', o.scheduled_for,
    'subtotal_cents', o.subtotal_cents,
    'discount_cents', o.discount_cents,
    'delivery_fee_cents', o.delivery_fee_cents,
    'total_cents', o.total_cents,
    'created_at', o.created_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_name', i.product_name, 'variant_name', i.variant_name, 'quantity', i.quantity,
        'unit_price_cents', i.unit_price_cents, 'line_total_cents', i.line_total_cents,
        'removed_ingredients', to_jsonb(i.removed_ingredients), 'notes', i.notes,
        'addons', coalesce((select jsonb_agg(jsonb_build_object('name', x.addon_name, 'group', x.group_name,
                                                               'quantity', x.quantity, 'unit_price_cents', x.unit_price_cents))
                             from public.order_item_addons x where x.order_item_id = i.id), '[]'::jsonb)
      ) order by i.created_at, i.id) from public.order_items i where i.order_id = o.id), '[]'::jsonb)
  )
  from public.orders o where o.id = p_order_id;
$$;

-- ---------- acompanhamento público por token (expõe só o necessário) ----------
create or replace function public.get_order_by_token(p_token text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'number', o.number,
    'status', o.status,
    'first_name', split_part(o.customer_name, ' ', 1),
    'fulfillment', o.fulfillment,
    'neighborhood', o.address ->> 'neighborhood',
    'payment_method_label', o.payment_method_label,
    'subtotal_cents', o.subtotal_cents,
    'discount_cents', o.discount_cents,
    'delivery_fee_cents', o.delivery_fee_cents,
    'total_cents', o.total_cents,
    'scheduled_for', o.scheduled_for,
    'created_at', o.created_at,
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'product_name', i.product_name, 'variant_name', i.variant_name, 'quantity', i.quantity,
        'line_total_cents', i.line_total_cents,
        'addons', coalesce((select jsonb_agg(x.addon_name) from public.order_item_addons x where x.order_item_id = i.id), '[]'::jsonb),
        'removed_ingredients', to_jsonb(i.removed_ingredients)
      ) order by i.created_at, i.id) from public.order_items i where i.order_id = o.id), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('status', h.to_status, 'at', h.created_at) order by h.created_at)
                         from public.order_status_history h where h.order_id = o.id), '[]'::jsonb)
  )
  from public.orders o
  where char_length(p_token) = 64 and o.public_token = p_token;
$$;

-- ---------- histórico de status + notificação do painel ----------
create or replace function public.orders_after_insert()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.order_status_history (order_id, from_status, to_status, note)
  values (new.id, null, new.status, 'Pedido recebido');
  insert into public.admin_notifications (type, title, body, order_id)
  values ('new_order', 'Novo pedido #' || lpad(new.number::text, 4, '0'), new.customer_name, new.id);
  return new;
end $$;
create trigger orders_after_insert after insert on public.orders
  for each row execute function public.orders_after_insert();

create or replace function public.orders_before_status_change()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    insert into public.order_status_history (order_id, from_status, to_status, changed_by, note)
    values (new.id, old.status, new.status, auth.uid(), nullif(new.cancel_reason, ''));
    if new.status = 'confirmed' and new.confirmed_at is null then new.confirmed_at := now(); end if;
    if new.status = 'completed' then new.completed_at := now(); end if;
    if new.status = 'canceled' then new.canceled_at := now(); end if;
  end if;
  return new;
end $$;
create trigger orders_status_change before update on public.orders
  for each row execute function public.orders_before_status_change();

-- ---------- visão de clientes com totais (só pedidos concluídos contam como compra) ----------
create or replace view public.customer_stats
with (security_invoker = true) as
select
  c.id, c.name, c.phone, c.created_at,
  count(o.id) as orders_count,
  count(o.id) filter (where o.status = 'completed') as completed_count,
  coalesce(sum(o.total_cents) filter (where o.status = 'completed'), 0)::bigint as total_spent_cents,
  max(o.created_at) as last_order_at
from public.customers c
left join public.orders o on o.customer_id = c.id
group by c.id;
