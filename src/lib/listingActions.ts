/**
 * Which seller-contact actions a listing genuinely supports (P4-05.3.2).
 *
 * The public listing API (`source: "api"`) returns no seller identity, phone or
 * conversation backend, so a public card must not offer "show phone" or chat at
 * all: rendering them leads to an empty contact modal or a conversation that
 * only exists in this browser. Local, user-owned listings keep both actions.
 *
 * The decision lives here (not in a component) so every listing surface — card,
 * favorite row — uses the same rule, and the source marker is never inferred
 * from the shape of an id.
 */
import type { Listing } from "./listings";

export type ListingContactActions = {
  /** "نمایش شماره تماس" — needs a real seller phone on the listing. */
  contact: boolean;
  /** In-site chat — needs a real conversation with the seller. */
  chat: boolean;
};

export function listingContactActions(
  listing: Pick<Listing, "source" | "detailHref">,
): ListingContactActions {
  if (listing.source === "api" || listing.detailHref === null) {
    return { contact: false, chat: false };
  }
  return { contact: true, chat: true };
}

/** Convenience guard for handlers: an unsupported action must be a no-op. */
export function supportsListingContact(
  listing: Pick<Listing, "source" | "detailHref">,
  action: keyof ListingContactActions,
): boolean {
  return listingContactActions(listing)[action];
}
