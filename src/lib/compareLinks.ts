/**
 * `/compare` query contract (P4-05.3.1 audit).
 *
 * The comparison page resolves a pair by brand and model *names* only
 * (`la`, `lm`, `ra`, `rm`); it never accepts listing ids and never looks a
 * listing up locally. Keeping the builder here makes that contract explicit and
 * testable: a public API UUID cannot leak into a compare URL.
 */
export const COMPARE_QUERY_PARAMS = ["la", "lm", "ra", "rm"] as const;

export interface CompareSide {
  brand: string;
  model: string;
}

export function compareHref(left: CompareSide, right: CompareSide): string {
  const params = new URLSearchParams({
    la: left.brand,
    lm: left.model,
    ra: right.brand,
    rm: right.model,
  });
  return `/compare?${params.toString()}`;
}
