import {
  DEFAULT_CANONICAL_SITE_URL,
  OG_IMAGE_PATH,
  PUBLIC_ROUTES,
  SITE_NAME,
  normalizePathname,
  resolveRouteKind,
  type ResolvedRouteKind,
} from './catalog';

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function syncClientDocumentSeo(rawPathname: string): void {
  if (typeof document === 'undefined') return;
  const normalized = normalizePathname(rawPathname);
  const routeKind: ResolvedRouteKind = resolveRouteKind(normalized);
  const siteUrl = DEFAULT_CANONICAL_SITE_URL;
  const ogImageUrl = `${siteUrl}${OG_IMAGE_PATH}`;

  if (routeKind === 'app') {
    document.title = `Workspace | ${SITE_NAME}`;
    upsertMeta('name', 'robots', 'noindex, nofollow');
    upsertCanonical(`${siteUrl}/app`);
    return;
  }

  if (routeKind === 'not-found') {
    document.title = `Page Not Found | ${SITE_NAME}`;
    upsertMeta('name', 'description', 'The requested page could not be found on Gen1Resume.');
    upsertMeta('name', 'robots', 'noindex, nofollow');
    upsertCanonical(`${siteUrl}${normalized}`);
    return;
  }

  const meta = PUBLIC_ROUTES[routeKind];
  const canonicalUrl = meta.path === '/' ? `${siteUrl}/` : `${siteUrl}${meta.path}`;
  document.title = meta.title;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', 'index, follow, max-image-preview:large');
  upsertCanonical(canonicalUrl);
  upsertMeta('property', 'og:type', meta.articleSlug ? 'article' : 'website');
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:image', ogImageUrl);
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'twitter:image', ogImageUrl);
}
