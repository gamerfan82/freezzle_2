"use client";

import { CONDITION_OPTIONS, type ListingConditionValue } from "@/lib/seller/wizardPreflight";

/**
 * Explicit vehicle-condition picker (P4-06.6).
 *
 * There is no default: `value` starts empty and stays empty until the seller
 * picks a card. The stored value is always the backend enum (`NEW` / `USED`);
 * only the labels are Persian.
 */
export default function ConditionSelector({
  value,
  onChange,
  error,
  errorCode,
}: {
  value: ListingConditionValue | "";
  onChange: (value: ListingConditionValue) => void;
  error?: string;
  errorCode?: string;
}) {
  const showError = Boolean(error);

  return (
    <div>
      <div role="radiogroup" aria-label="وضعیت خودرو" className="grid grid-cols-2 gap-2.5">
        {CONDITION_OPTIONS.map((option) => {
          const active = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              data-condition-value={option.value}
              onClick={() => onChange(option.value)}
              className={`px-3.5 py-3 rounded-[10px] border-[1.5px] text-[13.5px] font-bold transition-colors ${
                active
                  ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)]"
                  : "border-[var(--line)] bg-white text-[var(--text)] hover:border-[var(--muted)]"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {showError && (
        <p
          className="mt-1.5 text-[12px] font-semibold text-[var(--red-text)]"
          data-error-code={errorCode}
          data-error-field="condition"
        >
          {error}
        </p>
      )}
    </div>
  );
}
