// Tipos das tabelas do Supabase (espelham as migrations em supabase/migrations).

export type OrderMode = 'whatsapp' | 'panel' | 'both';
export type Fulfillment = 'delivery' | 'pickup';
export type OrderStatus =
  | 'new'
  | 'awaiting_confirmation'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'out_for_delivery'
  | 'completed'
  | 'canceled';

export interface StoreSettings {
  id: number;
  name: string;
  slogan: string | null;
  description: string | null;
  logo_url: string | null;
  favicon_url: string | null;
  og_image_url: string | null;
  color_primary: string;
  color_secondary: string;
  color_button: string;
  color_background: string;
  instagram_url: string | null;
  whatsapp_number: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  maps_url: string | null;
  order_mode: OrderMode;
  whatsapp_message_header: string | null;
  whatsapp_message_footer: string | null;
  tracking_enabled: boolean;
  sound_enabled: boolean;
  scheduled_orders_enabled: boolean;
  manual_status: 'auto' | 'open' | 'closed';
  closed_message: string | null;
  timezone: string;
  delivery_enabled: boolean;
  pickup_enabled: boolean;
  delivery_time_min: number | null;
  delivery_time_max: number | null;
  pickup_time_min: number | null;
  min_order_cents: number;
  free_delivery_above_cents: number | null;
}

export interface BusinessHour {
  id: string;
  weekday: number;
  opens_at: string;
  closes_at: string;
}

export interface SpecialHour {
  id: string;
  date: string;
  is_closed: boolean;
  opens_at: string | null;
  closes_at: string | null;
  note: string | null;
}

export interface Banner {
  id: string;
  title: string | null;
  subtitle: string | null;
  cta_label: string | null;
  cta_url: string | null;
  image_desktop_url: string | null;
  image_mobile_url: string | null;
  /** Dias em que aparece (0 = domingo). Vazio/null = todos os dias. */
  weekdays: number[] | null;
  is_active: boolean;
  sort_order: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  is_active: boolean;
  sort_order: number;
}

export interface Product {
  id: string;
  category_id: string | null;
  name: string;
  slug: string;
  short_description: string | null;
  description: string | null;
  image_url: string | null;
  price_cents: number;
  promo_price_cents: number | null;
  is_active: boolean;
  is_available: boolean;
  archived: boolean;
  is_featured: boolean;
  is_best_seller: boolean;
  sort_order: number;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  name: string;
  price_cents: number;
  promo_price_cents: number | null;
  is_active: boolean;
  sort_order: number;
}

export interface ProductIngredient {
  id: string;
  product_id: string;
  name: string;
  is_removable: boolean;
  sort_order: number;
}

export interface AddonGroup {
  id: string;
  name: string;
  description: string | null;
  selection_type: 'single' | 'multiple';
  min_select: number;
  max_select: number;
  is_required: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface Addon {
  id: string;
  group_id: string;
  name: string;
  price_cents: number;
  max_quantity: number;
  is_active: boolean;
  is_available: boolean;
  sort_order: number;
}

export interface ProductAddonGroup {
  product_id: string;
  group_id: string;
  sort_order: number;
}

export interface DeliveryZone {
  id: string;
  city: string;
  neighborhood: string;
  fee_cents: number;
  min_order_cents: number | null;
  eta_minutes: number | null;
  is_active: boolean;
  sort_order: number;
}

export interface PaymentMethod {
  id: string;
  code: string;
  label: string;
  allows_change: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface Coupon {
  id: string;
  code: string;
  description: string | null;
  discount_type: 'percent' | 'fixed' | 'free_delivery';
  discount_value: number;
  min_order_cents: number;
  max_uses: number | null;
  used_count: number;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean;
}

export interface OrderAddress {
  street: string;
  number: string;
  neighborhood: string;
  city?: string;
  complement?: string;
  reference?: string;
}

export interface Order {
  id: string;
  number: number;
  public_token: string;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string;
  fulfillment: Fulfillment;
  address: OrderAddress | null;
  zone_id: string | null;
  payment_method_code: string;
  payment_method_label: string;
  change_for_cents: number | null;
  notes: string | null;
  coupon_code: string | null;
  subtotal_cents: number;
  discount_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  status: OrderStatus;
  source_mode: 'panel' | 'both';
  scheduled_for: string | null;
  cancel_reason: string | null;
  confirmed_at: string | null;
  completed_at: string | null;
  canceled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItemAddon {
  id: string;
  order_item_id: string;
  group_name: string;
  addon_name: string;
  unit_price_cents: number;
  quantity: number;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  variant_name: string | null;
  base_price_cents: number;
  unit_price_cents: number;
  quantity: number;
  removed_ingredients: string[];
  notes: string | null;
  line_total_cents: number;
  order_item_addons?: OrderItemAddon[];
}

export interface OrderWithItems extends Order {
  order_items: OrderItem[];
}

export interface OrderStatusHistory {
  id: string;
  order_id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  changed_by: string | null;
  note: string | null;
  created_at: string;
}

export interface CustomerStats {
  id: string;
  name: string;
  phone: string;
  created_at: string;
  orders_count: number;
  completed_count: number;
  total_spent_cents: number;
  last_order_at: string | null;
}

export interface AdminNotification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  order_id: string | null;
  read_at: string | null;
  created_at: string;
}

/** Resposta da função create_order (valores calculados no servidor). */
export interface OrderReceipt {
  order_id: string;
  number: number;
  token: string;
  status: OrderStatus;
  customer_name: string;
  customer_phone: string;
  fulfillment: Fulfillment;
  address: OrderAddress | null;
  payment_method_label: string;
  change_for_cents: number | null;
  notes: string | null;
  scheduled_for: string | null;
  subtotal_cents: number;
  discount_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  created_at: string;
  duplicate: boolean;
  items: {
    product_name: string;
    variant_name: string | null;
    quantity: number;
    unit_price_cents: number;
    line_total_cents: number;
    removed_ingredients: string[];
    notes: string | null;
    addons: { name: string; group: string; quantity: number; unit_price_cents: number }[];
  }[];
}

/** Resposta pública de get_order_by_token. */
export interface PublicOrder {
  number: number;
  status: OrderStatus;
  first_name: string;
  fulfillment: Fulfillment;
  neighborhood: string | null;
  payment_method_label: string;
  subtotal_cents: number;
  discount_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  scheduled_for: string | null;
  created_at: string;
  items: {
    product_name: string;
    variant_name: string | null;
    quantity: number;
    line_total_cents: number;
    addons: string[];
    removed_ingredients: string[];
  }[];
  history: { status: OrderStatus; at: string }[];
}
