import Link from "next/link";
import {
  DEALER_PANEL_UNAVAILABLE_BODY,
  DEALER_PANEL_UNAVAILABLE_TITLE,
} from "@/lib/dealerAccess";

/**
 * P4-10.4.2-E — the honest state for the legacy dealer panel.
 *
 * There is no backend dealer identity yet, so the panel reports that instead of
 * rendering legacy localStorage data as if it were a signed-in dealer.
 */
export default function DealerPanelUnavailable({
  reason = "dealer-backend-unavailable",
}: {
  reason?: "dealer-backend-unavailable";
}) {
  return (
    <div
      className="min-h-screen bg-[var(--paper)] flex items-center justify-center px-4 py-16"
      data-reason={reason}
      data-testid="dealer-panel-unavailable"
    >
      <div className="w-full max-w-[520px] bg-white border border-[var(--line)] rounded-2xl px-6 py-10 text-center shadow-sm">
        <div className="w-16 h-16 mx-auto mb-5 rounded-full bg-[var(--paper)] border border-[var(--line)] flex items-center justify-center text-[var(--muted)]">
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden
          >
            <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" />
          </svg>
        </div>

        <h1 className="text-[19px] font-extrabold text-[var(--text)] mb-2">
          {DEALER_PANEL_UNAVAILABLE_TITLE}
        </h1>
        <p className="text-[13.5px] text-[var(--muted)] leading-7">
          {DEALER_PANEL_UNAVAILABLE_BODY}
        </p>

        <div className="mt-7 flex flex-col sm:flex-row gap-2.5 justify-center">
          <Link
            href="/panel"
            className="inline-flex items-center justify-center h-11 px-6 rounded-full bg-[var(--ink)] text-white text-[13.5px] font-semibold hover:bg-black transition-colors"
          >
            پنل من
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center h-11 px-6 rounded-full border border-[var(--line)] text-[13.5px] font-semibold text-[var(--text)] hover:bg-[var(--paper)] transition-colors"
          >
            بازگشت به آگهی‌ها
          </Link>
        </div>
      </div>
    </div>
  );
}
