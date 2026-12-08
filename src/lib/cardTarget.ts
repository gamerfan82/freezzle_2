/**
 * Navigation target of one listing card (P4-05.3.1, extended by P4-05.4).
 *
 * Both sources now have a real detail page, resolved from the listing's
 * explicit source marker rather than from the shape of its id:
 * - local listings keep `/car/<id>`;
 * - public API listings open `/car/<slug>`, never `/car/<uuid>`;
 * - a row with no target at all still renders as a plain container, not as a
 *   dead `href="#"`.
 */
import type { Listing } from "./listings";
import { detailRouteFor, type DetailRouteOptions } from "./detailRoute";

export type CardTarget = { kind: "link"; href: string } | { kind: "plain"; href: null };

export type CardTargetInput = Pick<Listing, "id" | "detailHref" | "source" | "publicSlug">;

/**
 * The card's detail target, or `plain` when the row has no page. The dealer
 * context only applies to local routes: the public API detail page is not
 * dealer-scoped.
 */
export function resolveCardTarget(
  listing: CardTargetInput,
  fromDealer?: string,
): CardTarget {
  const options: DetailRouteOptions = fromDealer ? { dealer: fromDealer } : {};
  const route = detailRouteFor(listing, options);

  return route ? { kind: "link", href: route.href } : { kind: "plain", href: null };
}

/**
 * Sharing stays a local-listing action: the card copies the current browser
 * URL, which is only safe for a local `/car/<id>` page; a backend card has no
 * share action until one is designed from its slug.
 */
export function canShareListing(
  listing: Pick<Listing, "detailHref" | "source">,
): boolean {
  return listing.source !== "api" && listing.detailHref !== null;
}
