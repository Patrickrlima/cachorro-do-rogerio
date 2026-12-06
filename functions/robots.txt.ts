// Cloudflare Pages Function: robots.txt com o endereço absoluto do sitemap.
export const onRequestGet = ({ request }: { request: Request }) => {
  const origin = new URL(request.url).origin;
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /pedido/',
    'Disallow: /checkout',
    'Disallow: /carrinho',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    ''
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' } });
};
