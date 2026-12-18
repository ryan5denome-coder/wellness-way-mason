/**
 * Worker entry. Everything goes to Astro except /rel/*, the first-party
 * relay to PostHog.
 *
 * Why the relay lives here and not in an Astro route: the site runs with
 * trailingSlash: 'never', so Astro answers /rel/e/ with a redirect, and
 * PostHog posts every event to slash-ending paths (/e/, /s/, /flags/).
 * A redirect drops the POST body, so events would be lost. Handling the
 * path before Astro's router sees it avoids that.
 *
 * Ad blockers drop requests to *.posthog.com, which on a typical audience
 * hides 20-30% of visits; going through our own domain keeps numbers honest.
 * Script files come from the assets host, everything else from ingest.
 */
import { handle } from '@astrojs/cloudflare/handler';

const API_HOST = 'us.i.posthog.com';
const ASSET_HOST = 'us-assets.i.posthog.com';

async function relay(request: Request, url: URL): Promise<Response> {
  const path = url.pathname.slice('/rel'.length) || '/';
  const host = path.startsWith('/static/') ? ASSET_HOST : API_HOST;
  const headers = new Headers(request.headers);
  headers.delete('cookie');
  headers.set('host', host);
  // Pass the visitor's IP so PostHog can still derive city/region.
  const ip = request.headers.get('cf-connecting-ip');
  if (ip) headers.set('x-forwarded-for', ip);
  const res = await fetch(`https://${host}${path}${url.search}`, {
    method: request.method,
    headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
  });
  const out = new Response(res.body, res);
  out.headers.delete('set-cookie');
  return out;
}

export default {
  async fetch(request: Request, env: unknown, ctx: ExecutionContext) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/rel/')) return relay(request, url);
    // @ts-expect-error handler's env/ctx types come from the adapter
    return handle(request, env, ctx);
  },
};
