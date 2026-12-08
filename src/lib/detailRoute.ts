/**
 * Source-aware detail route resolution (P4-05.4, P4-VEHICLE-VIEW-02).
 *
 * Both sources use the legacy `/car/[...]` page, addressed by a different
 * identifier per source:
 * - a public API listing by its unique `slug` (`/car/<slug>`), because the
 *   backend UUID is internal and is never a route segment;
 * - a local listing by its own local id (`/car/<id>`).
 *
 * The source always comes from the listing's explicit `source` marker — never
 * from the shape of an id — so a local `my-…` row and a backend slug row can
 * never be confused, and an API row is never handed to the local resolver.
 *
 * `/listing/[slug]` is kept as the old-link compatibility route only; nothing
 * new links to it.
 */
import type { Listing } from "./listings";

export type DetailSource = "local" | "api";

export type DetailRoute =
  | { source: "local"; id: string; href: string }
  | { source: "api"; slug: string; href: string };

export type DetailRouteInput = Pick<Listing, "id" | "source" | "publicSlug" | "detailHref">;

/**
 * Where a visitor opened a public API detail page from, as a closed set. The
 * value travels as `?from=` and is resolved back through the allowlist below;
 * an arbitrary return URL is never accepted from the query string.
 */
export const DETAIL_ORIGINS = ["home", "favorites", "dealer-favorites"] as const;

export type DetailOrigin = (typeof DETAIL_ORIGINS)[number];

export function isDetailOrigin(value: unknown): value is DetailOrigin {
  return typeof value === "string" && (DETAIL_ORIGINS as readonly string[]).includes(value);
}

export interface DetailRouteOptions {
  /** Panel the visitor came from; local routes carry it as `?from=`. */
  from?: "panel" | "dealer-panel";
  /** Dealer page the visitor came from; local routes carry it as `?dealer=`. */
  dealer?: string;
  /** Origin of a public API detail visit; API routes carry it as `?from=`. */
  origin?: DetailOrigin;
}

/** Path prefix of the public API listing detail page (`/car`). */
export const API_DETAIL_BASE = "/car";

/** `/car/<slug>` — the slug is percent-encoded, the UUID never appears. */
export function apiDetailHref(slug: string, origin?: DetailOrigin): string {
  const base = `${API_DETAIL_BASE}/${encodeURIComponent(slug)}`;
  return isDetailOrigin(origin) ? `${base}?from=${origin}` : base;
}

/**
 * The route segment as the backend's plain slug.
 *
 * `params` still carries the percent-encoded segment here (a Persian slug
 * arrives as `%D9%BE…`), and the API client encodes the slug it is given, so
 * the segment is decoded exactly once at the route boundary. A malformed
 * escape stays untouched and then fails as a normal 404 instead of throwing.
 */
export function decodeRouteSlug(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** `/car/<id>` with the existing optional `?from=` / `?dealer=` context. */
export function localDetailHref(id: string, options: DetailRouteOptions = {}): string {
  const params: string[] = [];
  if (options.from) params.push(`from=${encodeURIComponent(options.from)}`);
  if (options.dealer) params.push(`dealer=${encodeURIComponent(options.dealer)}`);
  const search = params.join("&");
  return `/car/${encodeURIComponent(id)}${search ? `?${search}` : ""}`;
}

/**
 * The detail route of one listing, or `null` when it has no page at all.
 *
 * An API row without a slug has no public page, so it gets no href rather than
 * a dead `#`; a local row with an explicit `detailHref: null` opt-out is the
 * same. Nothing here reads the id to decide the source.
 */
export function detailRouteFor(
  listing: DetailRouteInput,
  options: DetailRouteOptions = {},
): DetailRoute | null {
  if (listing.source === "api") {
    const slug = typeof listing.publicSlug === "string" ? listing.publicSlug.trim() : "";
    if (!slug) return null;
    return { source: "api", slug, href: apiDetailHref(slug, options.origin) };
  }

  if (listing.detailHref === null) return null;

  return {
    source: "local",
    id: listing.id,
    href: listing.detailHref ?? localDetailHref(listing.id, options),
  };
}

export interface DetailBackTarget {
  href: string;
  label: string;
}

/**
 * The complete back-target contract, keyed by `?from=`.
 *
 * `panel` / `dealer-panel` are the existing local-detail tokens (kept so their
 * `/car/[id]` behaviour and any old link still work); the rest are the origins
 * a public API detail page can be opened from.
 */
const DETAIL_BACK_TARGETS: Record<DetailOrigin | "panel" | "dealer-panel", DetailBackTarget> = {
  home: { href: "/", label: "بازگشت به آگهی‌ها" },
  favorites: { href: "/panel?tab=favorites", label: "بازگشت به علاقه‌مندی‌ها" },
  "dealer-favorites": {
    href: "/panel/dealer?tab=favorites",
    label: "بازگشت به علاقه‌مندی‌ها",
  },
  panel: { href: "/panel?tab=listings", label: "بازگشت به پنل" },
  "dealer-panel": { href: "/panel/dealer?tab=listings", label: "بازگشت به پنل" },
};

/**
 * Back link of a detail page, from the `?from=` context of its own URL.
 * Anything outside the allowlist — a URL, a path, an unknown token — falls back
 * to the homepage instead of being echoed into a link.
 */
export function detailBackTarget(from?: string | null): DetailBackTarget {
  const key = from?.trim();
  if (key && Object.prototype.hasOwnProperty.call(DETAIL_BACK_TARGETS, key)) {
    return DETAIL_BACK_TARGETS[key as keyof typeof DETAIL_BACK_TARGETS];
  }
  return DETAIL_BACK_TARGETS.home;
}
