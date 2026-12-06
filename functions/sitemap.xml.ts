// Cloudflare Pages Function: gera o sitemap com os produtos ativos do Supabase.
interface Env { VITE_SUPABASE_URL: string; VITE_SUPABASE_ANON_KEY: string }

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  const origin = new URL(request.url).origin;
  const urls = [`${origin}/`];
  try {
    const res = await fetch(
      `${env.VITE_SUPABASE_URL}/rest/v1/products?select=slug,updated_at&is_active=eq.true&archived=eq.false`,
      { headers: { apikey: env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}` } }
    );
    if (res.ok) {
      const rows = (await res.json()) as { slug: string }[];
      for (const r of rows) urls.push(`${origin}/produto/${encodeURIComponent(r.slug)}`);
    }
  } catch {
    /* sem Supabase configurado: sitemap só com a página inicial */
  }
  const body =
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n') +
    '\n</urlset>\n';
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
};
