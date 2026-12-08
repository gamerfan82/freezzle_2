/**
 * Shared slug → Persian label mapping for listing body types.
 *
 * Legacy listings persist `bodyType` as a slug (`sedan`, `suv`, `pickup`, …) and
 * the public backend returns the same slug vocabulary plus `mpv`. Any surface
 * that displays a saved body type must go through `bodyTypeLabel`, otherwise a
 * value such as `mpv` leaks into the UI as a raw English token.
 *
 * The legacy labels are kept verbatim so old listings render exactly as before;
 * only the catalog-only `mpv` value is added.
 */

export interface BodyTypeOption {
  id: string;
  label: string;
}

/** The legacy picker order, unchanged, with the catalog `mpv` entry added. */
export const BODY_TYPE_OPTIONS: readonly BodyTypeOption[] = Object.freeze([
  { id: "suv", label: "شاسی‌بلند" },
  { id: "sedan", label: "سدان" },
  { id: "crossover", label: "کراس‌اوور" },
  { id: "coupe", label: "کوپه" },
  { id: "hatchback", label: "هاچ‌بک" },
  { id: "pickup", label: "وانت" },
  { id: "van", label: "ون" },
  { id: "mpv", label: "ام‌پی‌وی" },
  { id: "convertible", label: "کروکی" },
  { id: "wagon", label: "واگن" },
  { id: "other", label: "سایر" },
]);

const LABELS: Record<string, string> = Object.fromEntries(
  BODY_TYPE_OPTIONS.map((option) => [option.id, option.label]),
);

/**
 * Display label for a stored body type.
 *
 * Unknown values (for example a legacy free-text body type) are returned
 * unchanged: the mapping never invents a label and never hides data.
 */
export function bodyTypeLabel(value: string): string {
  const key = value.trim().toLowerCase();
  return LABELS[key] ?? value;
}
