"use client";

import {
  SELLER_FIELD_LABELS,
  type SellerPreflightResult,
} from "@/lib/seller/wizardPreflight";

/**
 * Read-only seller preflight summary (P4-06.6 / P4-06.6.1).
 *
 * Lists the field-level problems the mapper reported. It never renders or
 * triggers a submission; it only tells the seller what the API still needs.
 * Each row carries the machine-readable code in `data-error-code`.
 *
 * The green "ready" state is reserved for `READY_FOR_DRAFT`. While the slug is
 * missing the panel stays neutral and says so, so it never implies the listing
 * can already be created on the server.
 */
export default function SellerPreflightPanel({
  result,
}: {
  result: SellerPreflightResult;
}) {
  if (result.readiness === "READY_FOR_DRAFT") {
    return (
      <div
        role="status"
        data-preflight-state="ready"
        className="rounded-xl border border-[var(--green)]/30 bg-[var(--green-pale)] px-4 py-3 text-[13px] leading-relaxed text-[var(--green-text)]"
      >
        اطلاعات این آگهی با الزامات سرور سازگار است و برای ساخت پیش‌نویس آماده است.
      </div>
    );
  }

  if (result.readiness === "FIELDS_VALID") {
    return (
      <div
        role="status"
        data-preflight-state="fields-valid"
        className="rounded-xl border border-[var(--line)] bg-white px-4 py-3 text-[13px] leading-relaxed text-[var(--muted)]"
      >
        اطلاعات واردشده معتبر است؛ اما آگهی هنوز در سرور ثبت نشده است.
      </div>
    );
  }

  return (
    <div
      role="alert"
      data-preflight-state="invalid"
      className="rounded-xl border border-[#e8c99a] bg-[#fbf6ee] px-4 py-3.5"
    >
      <p className="text-[13.5px] font-bold text-[#6b4e2e] mb-2">
        برای ثبت در سرور، این موارد را کامل کنید
      </p>
      <ul className="space-y-1.5">
        {result.errors.map((error) => (
          <li
            key={`${error.field}:${error.code}`}
            data-error-field={error.field}
            data-error-code={error.code}
            className="flex items-start gap-2 text-[13px] leading-relaxed text-[#6b4e2e]"
          >
            <span className="font-bold shrink-0">
              {SELLER_FIELD_LABELS[error.field]}:
            </span>
            <span className="min-w-0">{error.message}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
