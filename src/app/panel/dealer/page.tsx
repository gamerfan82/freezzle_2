import DealerPanelUnavailable from "@/components/panel/DealerPanelUnavailable";

/**
 * P4-10.4.2-E — the dealer panel is not reachable from a legacy
 * `freezzle_dealer` record. Dealer identity has no backend yet, so this route
 * renders an honest unavailable state instead of reading localStorage.
 */
export default function DealerPanelPage() {
  return <DealerPanelUnavailable />;
}
