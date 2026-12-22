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

    // One canonical address. The bare domain served full pages, so SEO
    // scanners saw two copies of the site. Send it to www, permanently.
    if (url.hostname === 'thewellnesswaymason.com') {
      url.hostname = 'www.thewellnesswaymason.com';
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }

    // Astro answers /page/ and /page.html with a 307 (temporary). Search
    // engines want a 301 so they drop the variant, so redirect them here.
    // /admin (Decap CMS) is left alone: it lives at /admin/index.html.
    if (!url.pathname.startsWith('/admin')) {
      let path = url.pathname;
      if (path.endsWith('/index.html')) path = path.slice(0, -'index.html'.length);
      else if (path.endsWith('.html')) path = path.slice(0, -'.html'.length);
      if (path.length > 1 && path.endsWith('/')) path = path.replace(/\/+$/, '');
      if (path !== url.pathname) {
        url.pathname = path || '/';
        return Response.redirect(url.toString(), 301);
      }
    }
    // Static files first, through the asset layer, so public/_redirects
    // (old Wix URLs) and public/_headers keep applying. Anything it does not
    // have (API routes, the 404 page) falls through to Astro.
    if (request.method === 'GET' || request.method === 'HEAD') {
      const asset = await (env as { ASSETS: Fetcher }).ASSETS.fetch(request);
      if (asset.status !== 404) return asset;
    }
    // @ts-expect-error handler's env/ctx types come from the adapter
    return handle(request, env, ctx);
  },
};
