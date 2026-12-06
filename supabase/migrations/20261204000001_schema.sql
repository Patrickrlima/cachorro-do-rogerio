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
