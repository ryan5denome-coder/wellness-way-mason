import type { APIRoute } from 'astro';

/**
 * First-party relay for PostHog: /rel/* -> PostHog US cloud.
 *
 * Ad blockers drop requests to *.posthog.com, which on a typical audience
 * hides 20-30% of visits. Sending them through our own domain keeps the
 * numbers honest. Static script files come from the assets host; everything
 * else (events, session recordings, feature flags) goes to the ingest host.
 * Pattern follows PostHog's Cloudflare reverse-proxy guide.
 */
export const prerender = false;

const API_HOST = 'us.i.posthog.com';
const ASSET_HOST = 'us-assets.i.posthog.com';

export const ALL: APIRoute = async ({ request, params }) => {
  const url = new URL(request.url);
  const path = '/' + (params.path ?? '');
  const host = path.startsWith('/static/') ? ASSET_HOST : API_HOST;
  const target = `https://${host}${path}${url.search}`;

  const headers = new Headers(request.headers);
  headers.delete('cookie');
  headers.set('host', host);
  // Pass the visitor's IP so PostHog can still derive city/region.
  const ip = request.headers.get('cf-connecting-ip');
  if (ip) headers.set('x-forwarded-for', ip);

  const res = await fetch(target, {
    method: request.method,
    headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
  });
  const out = new Response(res.body, res);
  out.headers.delete('set-cookie');
  return out;
};
