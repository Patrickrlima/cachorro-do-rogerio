-- ===================================================================
-- INSTALAÇÃO COMPLETA EM UM ARQUIVO (cole tudo no SQL Editor do Supabase)
-- Gerado a partir de supabase/migrations/. Rode UMA vez em projeto novo.
-- ===================================================================

-- >>> 20261204000001_schema.sql
-- =====================================================================
-- Cachorro do Rogério — estrutura do banco
-- Valores monetários SEMPRE em centavos (integer).
-- =====================================================================

-- ---------- utilitário: updated_at automático ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------- perfis (administração) ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  email text,
  role text not null default 'none' check (role in ('admin', 'staff', 'none')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- configurações da loja (linha única) ----------
create table public.store_settings (
  id smallint primary key default 1 check (id = 1),
  name text not null default 'Cachorro do Rogério',
  slogan text,
  description text,
  logo_url text,
  favicon_url text,
  og_image_url text,
  color_primary text not null default '#D50000' check (color_primary ~ '^#[0-9A-Fa-f]{6}$'),
  color_secondary text not null default '#FADE32' check (color_secondary ~ '^#[0-9A-Fa-f]{6}$'),
  color_button text not null default '#D50000' check (color_button ~ '^#[0-9A-Fa-f]{6}$'),
  color_background text not null default '#F8F8F8' check (color_background ~ '^#[0-9A-Fa-f]{6}$'),
  instagram_url text,
  whatsapp_number text,              -- só dígitos, com DDI: 5551999999999
  address text,
  city text,
  state text,
  maps_url text,
  -- recebimento de pedidos
  order_mode text not null default 'both' check (order_mode in ('whatsapp', 'panel', 'both')),
  whatsapp_message_header text,
  whatsapp_message_footer text,
  tracking_enabled boolean not null default true,
  sound_enabled boolean not null default true,
  scheduled_orders_enabled boolean not null default false,
  -- funcionamento
  manual_status text not null default 'auto' check (manual_status in ('auto', 'open', 'closed')),
  closed_message text,
  timezone text not null default 'America/Sao_Paulo',
  -- entrega / retirada
  delivery_enabled boolean not null default true,
  pickup_enabled boolean not null default true,
  delivery_time_min integer check (delivery_time_min >= 0),
  delivery_time_max integer check (delivery_time_max >= 0),
  pickup_time_min integer check (pickup_time_min >= 0),
  min_order_cents integer not null default 0 check (min_order_cents >= 0),
  free_delivery_above_cents integer check (free_delivery_above_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- horários ----------
create table public.business_hours (
  id uuid primary key default gen_random_uuid(),
  weekday smallint not null check (weekday between 0 and 6),   -- 0 = domingo
  opens_at time not null,
  closes_at time not null,                                      -- menor que opens_at = vira a meia-noite
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index business_hours_weekday_idx on public.business_hours (weekday);

create table public.special_hours (
  id uuid primary key default gen_random_uuid(),
  date date not null unique,
  is_closed boolean not null default true,
  opens_at time,
  closes_at time,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (is_closed or (opens_at is not null and closes_at is not null))
);

-- ---------- banners ----------
create table public.banners (
  id uuid primary key default gen_random_uuid(),
  title text,
  subtitle text,
  cta_label text,
  cta_url text,
  image_desktop_url text,
  image_mobile_url text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- catálogo ----------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories (id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  short_description text,
  description text,
  image_url text,
  price_cents integer not null check (price_cents >= 0),
  promo_price_cents integer check (promo_price_cents >= 0),
  is_active boolean not null default true,      -- aparece no cardápio
  is_available boolean not null default true,   -- false = esgotado
  archived boolean not null default false,
  is_featured boolean not null default false,
  is_best_seller boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (promo_price_cents is null or promo_price_cents < price_cents)
);
create index products_category_idx on public.products (category_id, sort_order);
create index products_active_idx on public.products (is_active, archived);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  name text not null,
  price_cents integer not null check (price_cents >= 0),
  promo_price_cents integer check (promo_price_cents >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (promo_price_cents is null or promo_price_cents < price_cents)
);
create index product_variants_product_idx on public.product_variants (product_id, sort_order);

create table public.product_ingredients (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  name text not null,
  is_removable boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index product_ingredients_product_idx on public.product_ingredients (product_id, sort_order);

create table public.addon_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  selection_type text not null default 'multiple' check (selection_type in ('single', 'multiple')),
  min_select integer not null default 0 check (min_select >= 0),
  max_select integer not null default 1 check (max_select >= 1),
  is_required boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (min_select <= max_select)
);

create table public.addons (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.addon_groups (id) on delete cascade,
  name text not null,
  price_cents integer not null default 0 check (price_cents >= 0),   -- 0 = gratuito
  max_quantity integer not null default 1 check (max_quantity between 1 and 20),
  is_active boolean not null default true,
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index addons_group_idx on public.addons (group_id, sort_order);

create table public.product_addon_groups (
  product_id uuid not null references public.products (id) on delete cascade,
  group_id uuid not null references public.addon_groups (id) on delete cascade,
  sort_order integer not null default 0,
  primary key (product_id, group_id)
);
create index product_addon_groups_group_idx on public.product_addon_groups (group_id);

-- ---------- entrega e pagamento ----------
create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  city text not null,
  neighborhood text not null,
  fee_cents integer not null default 0 check (fee_cents >= 0),
  min_order_cents integer check (min_order_cents >= 0),
  eta_minutes integer check (eta_minutes >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (city, neighborhood)
);

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  label text not null,
  allows_change boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code) and code ~ '^[A-Z0-9_-]{3,30}$'),
  description text,
  discount_type text not null check (discount_type in ('percent', 'fixed', 'free_delivery')),
  discount_value integer not null default 0 check (discount_value >= 0),
  min_order_cents integer not null default 0 check (min_order_cents >= 0),
  max_uses integer check (max_uses > 0),
  used_count integer not null default 0,
  starts_at timestamptz,
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (discount_type <> 'percent' or discount_value between 1 and 100)
);

-- ---------- clientes ----------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null unique check (phone ~ '^[0-9]{10,13}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  street text not null,
  number text not null,
  neighborhood text not null,
  city text,
  complement text,
  reference text,
  zone_id uuid references public.delivery_zones (id) on delete set null,
  last_used_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index customer_addresses_customer_idx on public.customer_addresses (customer_id);

-- ---------- pedidos ----------
create sequence public.orders_number_seq start 1;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.orders_number_seq'),
  public_token text not null unique,
  idempotency_key text not null unique check (char_length(idempotency_key) between 16 and 80),
  customer_id uuid references public.customers (id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  fulfillment text not null check (fulfillment in ('delivery', 'pickup')),
  address jsonb,
  zone_id uuid references public.delivery_zones (id) on delete set null,
  payment_method_code text not null,
  payment_method_label text not null,
  change_for_cents integer check (change_for_cents >= 0),
  notes text,
  coupon_id uuid references public.coupons (id) on delete set null,
  coupon_code text,
  subtotal_cents integer not null check (subtotal_cents >= 0),
  discount_cents integer not null default 0 check (discount_cents >= 0),
  delivery_fee_cents integer not null default 0 check (delivery_fee_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  status text not null default 'new' check (status in (
    'new', 'awaiting_confirmation', 'confirmed', 'preparing',
    'ready', 'out_for_delivery', 'completed', 'canceled')),
  source_mode text not null check (source_mode in ('panel', 'both')),
  scheduled_for timestamptz,
  cancel_reason text,
  confirmed_at timestamptz,
  completed_at timestamptz,
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_created_idx on public.orders (created_at desc);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_phone_idx on public.orders (customer_phone, created_at desc);
create index orders_customer_idx on public.orders (customer_id);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  product_name text not null,           -- snapshot
  variant_name text,                    -- snapshot
  base_price_cents integer not null check (base_price_cents >= 0),
  unit_price_cents integer not null check (unit_price_cents >= 0),   -- base + adicionais
  quantity integer not null check (quantity between 1 and 50),
  removed_ingredients text[] not null default '{}',
  notes text,
  line_total_cents integer not null check (line_total_cents >= 0),
  created_at timestamptz not null default now()
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);

create table public.order_item_addons (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  addon_id uuid references public.addons (id) on delete set null,
  group_name text not null,
  addon_name text not null,
  unit_price_cents integer not null check (unit_price_cents >= 0),
  quantity integer not null check (quantity between 1 and 20)
);
create index order_item_addons_item_idx on public.order_item_addons (order_item_id);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by uuid references auth.users (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history (order_id, created_at);

create table public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'new_order',
  title text not null,
  body text,
  order_id uuid references public.orders (id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index admin_notifications_unread_idx on public.admin_notifications (read_at, created_at desc);

-- ---------- triggers de updated_at ----------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','store_settings','business_hours','special_hours','banners','categories','products',
    'product_variants','addon_groups','addons','delivery_zones','payment_methods','coupons','customers','orders'
  ] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
                   t || '_updated_at', t);
  end loop;
end $$;

-- >>> 20261204000002_functions.sql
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

-- >>> 20261204000003_security.sql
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

-- >>> 20261204000004_storage.sql
-- =====================================================================
-- Supabase Storage: bucket público "media" para fotos do cardápio,
-- logotipo e banners. Só administradores enviam ou apagam arquivos.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'image/x-icon', 'image/svg+xml'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "media: leitura pública" on storage.objects
  for select using (bucket_id = 'media');
create policy "media: admin envia" on storage.objects
  for insert to authenticated with check (bucket_id = 'media' and public.is_admin());
create policy "media: admin altera" on storage.objects
  for update to authenticated using (bucket_id = 'media' and public.is_admin());
create policy "media: admin apaga" on storage.objects
  for delete to authenticated using (bucket_id = 'media' and public.is_admin());

-- >>> 20261204000005_initial_data.sql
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

-- >>> 20261204000006_grants.sql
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
