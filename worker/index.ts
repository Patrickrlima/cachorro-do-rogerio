// Cloudflare Worker: gera /sitemap.xml e /robots.txt e entrega o site (pasta dist).
interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
}

async function sitemap(origin: string, env: Env): Promise<Response> {
  const urls = [`${origin}/`];
  try {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/products?select=slug&is_active=eq.true&archived=eq.false`, {
      headers: { apikey: env.SUPABASE_ANON_KEY }
    });
    if (res.ok) for (const r of (await res.json()) as { slug: string }[]) urls.push(`${origin}/produto/${encodeURIComponent(r.slug)}`);
  } catch {
    /* sem Supabase: só a página inicial */
  }
  const body =
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n') +
    '\n</urlset>\n';
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}

function robots(origin: string): Response {
  const body = ['User-agent: *', 'Allow: /', 'Disallow: /admin', 'Disallow: /pedido/', 'Disallow: /checkout', 'Disallow: /carrinho', '', `Sitemap: ${origin}/sitemap.xml`, ''].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/sitemap.xml') return sitemap(url.origin, env);
    if (url.pathname === '/robots.txt') return robots(url.origin);
    return env.ASSETS.fetch(request);
  }
};
