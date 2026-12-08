/**
 * Maps the homepage's existing filter state onto the closed parameter set of
 * `GET /api/v1/listings` (P4-05.3).
 *
 * Rules kept deliberately strict:
 * - only parameters the backend documents are ever produced;
 * - a value is mapped only when it resolves exactly (slug or exact display
 *   name) against the real taxonomy/location catalogs — nothing is guessed;
 * - anything that cannot be expressed is omitted and reported in `notes`, so
 *   the UI can say the filter was not applied instead of pretending it was;
 * - price bounds are sent as atomic-unit integer strings with an explicit
 *   TOMAN currency (the filter UI is labelled in Toman); there is no conversion
 *   and no cross-currency price sort.
 */
import type { City } from "../api/locations";
import type { TaxonomyBodyType, TaxonomyMake, TaxonomyModel } from "../api/taxonomy";
import {
  LISTING_PAGE_MAX_LIMIT,
  LISTING_SEARCH_MIN_LENGTH,
  SUPPORTED_FEED_SORTS,
  type ListingSort,
  type PublicListingQuery,
} from "../api/listings";
import { normalizeAtomicAmountInput } from "../money";

/** The subset of `FilterState` this module reads (kept structural, React-free). */
export interface FeedFilterInput {
  city: string;
  cityNames?: string[];
  keyword: string;
  brand: string;
  model: string;
  priceFrom?: string;
  priceTo?: string;
  yearFrom?: string;
  yearTo?: string;
  bodyTypes?: string[];
  trim?: string;
  kmFrom?: string;
  kmTo?: string;
  areaText?: string;
  bodyConditions?: string[];
  seats?: string[];
  regional?: string[];
  keywords?: string;
  fuel?: string[];
  cylinders?: string[];
  horsepower?: string[];
  exterior?: string[];
  interior?: string[];
  engine?: string[];
  features?: string[];
  sellerType?: string;
  dealerName?: string;
}

export interface FeedCatalogData {
  makes: readonly TaxonomyMake[];
  modelsByMake: Readonly<Record<string, readonly TaxonomyModel[]>>;
  bodyTypes: readonly TaxonomyBodyType[];
  /** Real city rows; location filtering is city-based (free zones are deferred). */
  cities: readonly City[];
}

export interface FeedQueryInput {
  filters: FeedFilterInput;
  sort: string;
  /** Brand pill id: a make UUID when the pills are API-driven. */
  selectedBrand?: string;
  limit?: number;
}

export interface FeedQueryResult {
  query: PublicListingQuery;
  sort: ListingSort;
  /** Persian, user-facing reasons why an active filter was not sent. */
  notes: string[];
}

const YEAR_MIN = 1300;
const YEAR_MAX = 2100;
export const DEFAULT_FEED_LIMIT = 25;

function normalizeLabel(value: string): string {
  return String(value)
    .replace(/[\u200c\u200b\u200d\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function normalizeDigits(value: string): string {
  return String(value)
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
}

/** Backend-normalized length: ZWNJ and surrounding spaces do not count. */
export function normalizedSearchLength(value: string): number {
  return normalizeLabel(value).replace(/\s+/g, "").length;
}

function parseYear(value: string | undefined): number | null {
  if (!value) return null;
  const digits = normalizeDigits(value).replace(/[^\d]/g, "");
  if (!digits) return null;
  const year = Number(digits);
  if (!Number.isInteger(year) || year < YEAR_MIN || year > YEAR_MAX) return null;
  return year;
}

function resolveMake(
  filters: FeedFilterInput,
  selectedBrand: string | undefined,
  makes: readonly TaxonomyMake[],
): TaxonomyMake | null {
  const selector = selectedBrand && selectedBrand !== "all" ? selectedBrand : undefined;
  if (selector) {
    const byId = makes.find((make) => make.id === selector);
    if (byId) return byId;
    const bySlug = makes.find((make) => make.slug === selector);
    if (bySlug) return bySlug;
  }

  const brand = normalizeLabel(filters.brand || "");
  if (!brand) return null;
  return makes.find((make) => normalizeLabel(make.name) === brand) ?? null;
}

function resolveModel(
  modelText: string,
  make: TaxonomyMake | null,
  catalog: FeedCatalogData,
): TaxonomyModel | null {
  const wanted = normalizeLabel(modelText);
  if (!wanted) return null;

  const scoped = make
    ? (catalog.modelsByMake[make.id] ?? [])
    : Object.values(catalog.modelsByMake).flat();
  const matches = scoped.filter((model) => normalizeLabel(model.name) === wanted);
  // Two models with the same name would be a guess, so nothing is sent.
  return matches.length === 1 ? matches[0] : null;
}

function unsupportedNames(filters: FeedFilterInput): string[] {
  const names: string[] = [];
  const add = (active: boolean, label: string) => {
    if (active) names.push(label);
  };

  add(!!filters.trim?.trim(), "تریم");
  add(!!filters.kmFrom?.trim() || !!filters.kmTo?.trim(), "کارکرد");
  add(!!filters.areaText?.trim(), "متن شهر/منطقه");
  add((filters.bodyConditions?.length ?? 0) > 0, "وضعیت بدنه");
  add((filters.seats?.length ?? 0) > 0, "تعداد سرنشین");
  add((filters.regional?.length ?? 0) > 0, "مشخصات منطقه‌ای");
  add(!!filters.keywords?.trim(), "کلمه کلیدی پیشرفته");
  add((filters.fuel?.length ?? 0) > 0, "سوخت");
  add((filters.cylinders?.length ?? 0) > 0, "تعداد سیلندر");
  add((filters.horsepower?.length ?? 0) > 0, "قدرت موتور");
  add((filters.exterior?.length ?? 0) > 0 || (filters.interior?.length ?? 0) > 0, "رنگ");
  add((filters.engine?.length ?? 0) > 0, "حجم موتور");
  add((filters.features?.length ?? 0) > 0, "امکانات");
  add(!!filters.sellerType, "نوع فروشنده");
  add(!!filters.dealerName?.trim(), "نام نمایشگاه");

  return names;
}

export function buildFeedQuery(input: FeedQueryInput, catalog: FeedCatalogData): FeedQueryResult {
  const { filters } = input;
  const notes: string[] = [];
  const query: PublicListingQuery = {};

  // ——— Search (title-only, backend normalized) ———
  const keyword = (filters.keyword || "").trim();
  if (keyword) {
    const length = normalizedSearchLength(keyword);
    if (length < LISTING_SEARCH_MIN_LENGTH) {
      notes.push(
        `جستجو حداقل ۳ حرف لازم دارد؛ «${keyword}» اعمال نشد.`,
      );
    } else if (length > 80) {
      notes.push("متن جستجو بیش از حد بلند است؛ اعمال نشد.");
    } else {
      query.q = keyword;
    }
  }

  // ——— Make / model ———
  const make = resolveMake(filters, input.selectedBrand, catalog.makes);
  const brandSelector =
    input.selectedBrand && input.selectedBrand !== "all" ? input.selectedBrand : undefined;
  if (make) {
    query.makeId = make.id;
  } else if ((filters.brand || "").trim() || brandSelector) {
    notes.push(
      `برند «${(filters.brand || "").trim() || brandSelector}» در سازندگان فید سرور نیست؛ فیلتر برند اعمال نشد.`,
    );
  }

  const modelText = (filters.model || "").trim();
  if (modelText) {
    const model = resolveModel(modelText, make, catalog);
    if (model) {
      query.modelId = model.id;
    } else {
      notes.push(`مدل «${modelText}» در فهرست سرور پیدا نشد؛ فیلتر مدل اعمال نشد.`);
    }
  }

  // ——— Body type (the API accepts exactly one UUID) ———
  const bodyTypeIds = (filters.bodyTypes || []).filter(Boolean);
  if (bodyTypeIds.length === 1) {
    const bodyType = catalog.bodyTypes.find((row) => row.slug === bodyTypeIds[0]);
    if (bodyType) {
      query.bodyTypeId = bodyType.id;
    } else {
      notes.push("نوع بدنهٔ انتخاب‌شده در فهرست سرور نیست؛ اعمال نشد.");
    }
  } else if (bodyTypeIds.length > 1) {
    notes.push("فید سرور فقط یک نوع بدنه را هم‌زمان پشتیبانی می‌کند؛ فیلتر نوع بدنه اعمال نشد.");
  }

  // ——— Location (city UUIDs only) ———
  // The public feed documents `cityId` (exact city) and `provinceId`.
  // Free zones are deferred in this product phase, so `freeZoneId` is never
  // sent; the homepage's zone is only a way to browse the city list.
  const cityNames = (filters.cityNames || []).map((name) => String(name).trim()).filter(Boolean);
  if (cityNames.length === 1) {
    const wanted = normalizeLabel(cityNames[0]);
    const matches = catalog.cities.filter((row) => normalizeLabel(row.name) === wanted);
    if (matches.length === 1) {
      query.cityId = matches[0].id;
    } else if (matches.length === 0) {
      notes.push(`شهر «${cityNames[0]}» در فهرست مکان‌های سرور نیست؛ فیلتر شهر اعمال نشد.`);
    } else {
      notes.push(`چند شهر با نام «${cityNames[0]}» وجود دارد؛ فیلتر شهر اعمال نشد.`);
    }
  } else if (cityNames.length > 1) {
    notes.push("فید سرور فقط یک شهر را هم‌زمان پشتیبانی می‌کند؛ فیلتر شهر اعمال نشد.");
  }

  const zone = (filters.city || "").trim();
  if (zone && zone !== "All" && cityNames.length === 0) {
    notes.push(
      "فیلتر «منطقهٔ آزاد» در فید عمومی اعمال نمی‌شود؛ برای محدود کردن نتایج، یک شهر انتخاب کنید.",
    );
  }

  // ——— Year ———
  const yearFrom = parseYear(filters.yearFrom);
  const yearTo = parseYear(filters.yearTo);
  if (filters.yearFrom?.trim() && yearFrom === null) {
    notes.push("سال ساخت «از» خارج از بازهٔ ۱۳۰۰ تا ۲۱۰۰ است؛ اعمال نشد.");
  }
  if (filters.yearTo?.trim() && yearTo === null) {
    notes.push("سال ساخت «تا» خارج از بازهٔ ۱۳۰۰ تا ۲۱۰۰ است؛ اعمال نشد.");
  }
  if (yearFrom !== null && yearTo !== null && yearFrom > yearTo) {
    notes.push("بازهٔ سال ساخت نامعتبر است؛ اعمال نشد.");
  } else {
    if (yearFrom !== null) query.yearMin = yearFrom;
    if (yearTo !== null) query.yearMax = yearTo;
  }

  // ——— Price (atomic TOMAN strings; a currency is always explicit) ———
  const priceFrom = filters.priceFrom?.trim()
    ? normalizeAtomicAmountInput(filters.priceFrom)
    : null;
  const priceTo = filters.priceTo?.trim() ? normalizeAtomicAmountInput(filters.priceTo) : null;
  if (filters.priceFrom?.trim() && priceFrom === null) {
    notes.push("مبلغ «از» یک عدد صحیح تومانی نیست؛ اعمال نشد.");
  }
  if (filters.priceTo?.trim() && priceTo === null) {
    notes.push("مبلغ «تا» یک عدد صحیح تومانی نیست؛ اعمال نشد.");
  }
  const invalidRange =
    priceFrom !== null &&
    priceTo !== null &&
    (priceFrom.length > priceTo.length ||
      (priceFrom.length === priceTo.length && priceFrom > priceTo));
  if (invalidRange) {
    notes.push("بازهٔ قیمت نامعتبر است؛ اعمال نشد.");
  } else if (priceFrom !== null || priceTo !== null) {
    if (priceFrom !== null) query.priceMin = priceFrom;
    if (priceTo !== null) query.priceMax = priceTo;
    query.currency = "TOMAN";
  }

  // ——— Sort (only the sorts the API can express honestly) ———
  const requested = String(input.sort || "newest");
  if ((SUPPORTED_FEED_SORTS as readonly string[]).includes(requested)) {
    query.sort = requested as ListingSort;
  } else {
    query.sort = "newest";
    if (requested !== "newest") {
      notes.push(
        "این نوع مرتب‌سازی در فید سرور پشتیبانی نمی‌شود (مقایسهٔ قیمت بین ارزها معتبر نیست)؛ «جدیدترین» اعمال شد.",
      );
    }
  }

  const unsupported = unsupportedNames(filters);
  if (unsupported.length > 0) {
    notes.push(
      `این فیلترها در فید عمومی سرور پشتیبانی نمی‌شوند و اعمال نشدند: ${unsupported.join("، ")}.`,
    );
  }

  const limit = Math.min(Math.max(input.limit ?? DEFAULT_FEED_LIMIT, 1), LISTING_PAGE_MAX_LIMIT);
  query.limit = limit;

  return { query, sort: query.sort ?? "newest", notes };
}

/** True when any homepage filter/search is active (used for empty-state copy). */
export function hasActiveFeedFilters(input: FeedQueryInput): boolean {
  const { filters } = input;
  const textFields = [
    filters.keyword,
    filters.brand,
    filters.model,
    filters.trim,
    filters.priceFrom,
    filters.priceTo,
    filters.yearFrom,
    filters.yearTo,
    filters.kmFrom,
    filters.kmTo,
    filters.areaText,
    filters.keywords,
    filters.dealerName,
  ];
  if (textFields.some((value) => !!value?.trim())) return true;
  if (filters.city && filters.city !== "All") return true;
  if ((filters.cityNames || []).length > 0) return true;
  const arrays = [
    filters.bodyTypes,
    filters.bodyConditions,
    filters.seats,
    filters.regional,
    filters.fuel,
    filters.cylinders,
    filters.horsepower,
    filters.exterior,
    filters.interior,
    filters.engine,
    filters.features,
  ];
  if (arrays.some((value) => (value?.length ?? 0) > 0)) return true;
  return !!filters.sellerType;
}
