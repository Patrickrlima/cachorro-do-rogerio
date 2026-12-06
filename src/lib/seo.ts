import type { BusinessHour, Category, Product, StoreSettings } from '@/types/db';
import { effectivePrice } from './pricing';

const SITE = (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

function setMeta(selector: string, attr: string, value: string) {
  let el = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    const [k, v] = selector.replace(/^meta\[|\]$/g, '').split('=');
    el.setAttribute(k, v.replace(/"/g, ''));
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

export function absoluteUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//.test(path)) return path;
  return `${SITE || window.location.origin}${path.startsWith('/') ? '' : '/'}${path}`;
}

export function setPageMeta(opts: { title: string; description?: string | null; image?: string | null; path?: string }) {
  document.title = opts.title;
  if (opts.description) {
    setMeta('meta[name="description"]', 'content', opts.description);
    setMeta('meta[property="og:description"]', 'content', opts.description);
  }
  setMeta('meta[property="og:title"]', 'content', opts.title);
  const img = absoluteUrl(opts.image);
  if (img) setMeta('meta[property="og:image"]', 'content', img);
  const url = absoluteUrl(opts.path ?? window.location.pathname);
  if (url) {
    setMeta('meta[property="og:url"]', 'content', url);
    let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = url;
  }
}

export function setFavicon(url: string | null) {
  if (!url) return;
  const link = document.head.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
  if (link) link.href = url;
}

const DAY = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/**
 * Dados estruturados Schema.org (Restaurant + Menu) montados SÓ com informações
 * cadastradas pelo administrador. Campos vazios não são publicados.
 */
export function setStructuredData(s: StoreSettings, hours: BusinessHour[], categories: Category[], products: Product[]) {
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    name: s.name,
    servesCuisine: 'Cachorro-quente',
    url: SITE || window.location.origin
  };
  if (s.description) data.description = s.description;
  if (s.logo_url) data.image = absoluteUrl(s.logo_url);
  if (s.whatsapp_number) data.telephone = `+${s.whatsapp_number}`;
  if (s.address) {
    data.address = {
      '@type': 'PostalAddress',
      streetAddress: s.address,
      ...(s.city ? { addressLocality: s.city } : {}),
      ...(s.state ? { addressRegion: s.state } : {}),
      addressCountry: 'BR'
    };
  }
  if (s.maps_url) data.hasMap = s.maps_url;
  if (s.instagram_url) data.sameAs = [s.instagram_url];
  if (hours.length) {
    data.openingHours = hours.map((h) => `${DAY[h.weekday]} ${h.opens_at.slice(0, 5)}-${h.closes_at.slice(0, 5)}`);
  }
  if (products.length) {
    data.hasMenu = {
      '@type': 'Menu',
      hasMenuSection: categories
        .map((c) => ({
          '@type': 'MenuSection',
          name: c.name,
          hasMenuItem: products
            .filter((p) => p.category_id === c.id)
            .map((p) => ({
              '@type': 'MenuItem',
              name: p.name,
              ...(p.short_description ? { description: p.short_description } : {}),
              offers: { '@type': 'Offer', price: (effectivePrice(p) / 100).toFixed(2), priceCurrency: 'BRL' }
            }))
        }))
        .filter((sec) => sec.hasMenuItem.length)
    };
  }
  let el = document.getElementById('ld-restaurant');
  if (!el) {
    el = document.createElement('script');
    el.id = 'ld-restaurant';
    el.setAttribute('type', 'application/ld+json');
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}
