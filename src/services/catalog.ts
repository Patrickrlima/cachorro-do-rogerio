import { supabase } from '@/lib/supabase';
import { localNow } from '@/lib/hours';
import type {
  Addon,
  AddonGroup,
  Banner,
  BusinessHour,
  Category,
  DeliveryZone,
  PaymentMethod,
  Product,
  ProductAddonGroup,
  ProductIngredient,
  ProductVariant,
  SpecialHour,
  StoreSettings
} from '@/types/db';

export interface Catalog {
  settings: StoreSettings;
  hours: BusinessHour[];
  special: SpecialHour[];
  banners: Banner[];
  categories: Category[];
  products: Product[];
  variants: ProductVariant[];
  ingredients: ProductIngredient[];
  groups: AddonGroup[];
  addons: Addon[];
  links: ProductAddonGroup[];
  zones: DeliveryZone[];
  payments: PaymentMethod[];
}

async function rows<T>(q: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}

/** Carrega o cardápio público. O RLS já entrega só itens ativos para visitantes. */
export async function loadCatalog(): Promise<Catalog> {
  const today = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const [settings, hours, special, banners, categories, products, variants, ingredients, groups, addons, links, zones, payments] =
    await Promise.all([
      supabase.from('store_settings').select('*').eq('id', 1).single(),
      rows<BusinessHour>(supabase.from('business_hours').select('*').order('weekday').order('opens_at')),
      rows<SpecialHour>(supabase.from('special_hours').select('*').gte('date', today).order('date')),
      rows<Banner>(supabase.from('banners').select('*').eq('is_active', true).order('sort_order')),
      rows<Category>(supabase.from('categories').select('*').eq('is_active', true).order('sort_order')),
      rows<Product>(supabase.from('products').select('*').eq('is_active', true).eq('archived', false).order('sort_order').order('name')),
      rows<ProductVariant>(supabase.from('product_variants').select('*').eq('is_active', true).order('sort_order')),
      rows<ProductIngredient>(supabase.from('product_ingredients').select('*').order('sort_order')),
      rows<AddonGroup>(supabase.from('addon_groups').select('*').eq('is_active', true).order('sort_order')),
      rows<Addon>(supabase.from('addons').select('*').eq('is_active', true).order('sort_order')),
      rows<ProductAddonGroup>(supabase.from('product_addon_groups').select('*').order('sort_order')),
      rows<DeliveryZone>(supabase.from('delivery_zones').select('*').eq('is_active', true).order('sort_order').order('neighborhood')),
      rows<PaymentMethod>(supabase.from('payment_methods').select('*').eq('is_active', true).order('sort_order'))
    ]);
  if (settings.error) throw settings.error;
  const weekday = localNow((settings.data as StoreSettings).timezone || 'America/Sao_Paulo').weekday;
  const todaysBanners = banners.filter((b) => !b.weekdays?.length || b.weekdays.includes(weekday));
  return {
    settings: settings.data as StoreSettings,
    hours,
    special,
    banners: todaysBanners,
    categories,
    products,
    variants,
    ingredients,
    groups,
    addons,
    links,
    zones,
    payments
  };
}

/** Grupos de adicionais de um produto, com seus adicionais, na ordem configurada. */
export function groupsForProduct(c: Catalog, productId: string) {
  return c.links
    .filter((l) => l.product_id === productId)
    .map((l) => {
      const g = c.groups.find((x) => x.id === l.group_id);
      return g ? { ...g, addons: c.addons.filter((a) => a.group_id === g.id) } : null;
    })
    .filter((g): g is AddonGroup & { addons: Addon[] } => !!g && g.addons.length > 0);
}
