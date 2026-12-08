"use client";

/**
 * Small status line for an API-backed catalog picker (P4-05.2).
 *
 * It is intentionally unobtrusive: the wizard layout stays as it is, and the
 * picker itself keeps working with the legacy constants while this line offers
 * a retry. Used only by the New Listing Wizard.
 */
import type { CatalogResourceStatus } from "@/lib/catalogResource";

export default function CatalogPickerStatus({
  status,
  onRetry,
  loadingText = "در حال دریافت از سرور…",
  errorText = "دریافت فهرست از سرور ممکن نشد؛ گزینه‌های پیش‌فرض نمایش داده می‌شوند.",
  emptyText,
  count,
}: {
  status: CatalogResourceStatus;
  onRetry: () => void;
  loadingText?: string;
  errorText?: string;
  emptyText: string;
  /** Rows returned by the successful response; suppresses the empty text. */
  count?: number;
}) {
  if (status === "idle") return null;

  if (status === "loading") {
    return (
      <p className="mt-1.5 text-[11.5px] text-[var(--muted)]" aria-live="polite">
        {loadingText}
      </p>
    );
  }

  if (status === "error") {
    return (
      <div className="mt-1.5 flex items-center gap-2 flex-wrap" role="status">
        <span className="text-[11.5px] text-[var(--muted)]">{errorText}</span>
        <button
          type="button"
          onClick={onRetry}
          className="text-[11.5px] font-bold text-[var(--green-text)] underline underline-offset-2"
        >
          تلاش دوباره
        </button>
      </div>
    );
  }

  // Only a successful *empty* response shows the empty text; a populated one
  // must never claim that the server has nothing registered.
  if (!emptyText) return null;
  if ((count ?? 0) > 0) return null;

  return (
    <p className="mt-1.5 text-[11.5px] text-[var(--muted)]">{emptyText}</p>
  );
}

/** Marks a stored value that is not part of the current API catalog. */
export function LegacyCatalogHint({ value }: { value: string }) {
  if (!value) return null;
  return (
    <p className="mt-1.5 text-[11.5px] text-[var(--brass)]">
      مقدار ثبت‌شده قبلی: {value} — خارج از فهرست فعلی سرور
    </p>
  );
}
