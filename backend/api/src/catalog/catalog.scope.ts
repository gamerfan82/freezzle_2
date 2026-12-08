/**
 * Owner-approved catalog scope for the initial marketplace dataset (P4-04.6).
 *
 * These constants are the authority the dataset is validated against: a change
 * to the dataset alone cannot widen the catalog. The same scope is recorded in
 * `data/catalog/manifest.json` for auditability.
 */

export const SCI_WORKBOOK = {
  title: 'فهرست تقسیمات کشوری سال 1404 (بازنگری‌شده)',
  pageUrl: 'https://www.amar.org.ir/statistical-information/statid/58207',
  fileUrl:
    'https://www.amar.org.ir/Portals/0/Statistics/geo1404_noF_adddressFinal_v2-14050311-14050614125349.xlsx',
  filename: 'geo1404_noF_adddressFinal_v2-14050311-14050614125349.xlsx',
  sha256: 'e58107e6d478366f98042c3f25b2f27032363976f0ce25dab91fc55ea03ad1df',
  retrievedAt: '2026-11-18',
} as const;

export const APPROVED_CATEGORY = {
  slug: 'passenger-car',
  name: 'خودروی سواری',
  sortOrder: 10,
} as const;

/** Make slug → approved model slugs. Vehicle marque is the make identity. */
export const APPROVED_MAKE_MODELS: Readonly<Record<string, readonly string[]>> = {
  'iran-khodro': ['samand', 'dena', 'rana', 'tara', 'reera'],
  saipa: ['pride', 'tiba', 'saina', 'shahin', 'quick', 'sahand', 'atlas'],
  peugeot: ['206', '207i', '405', '2008'],
};

export const APPROVED_MAKE_SLUGS: readonly string[] = Object.keys(APPROVED_MAKE_MODELS);

/** Approved body types in their sort order. */
export const APPROVED_BODY_TYPES: readonly { slug: string; sortOrder: number }[] = [
  { slug: 'sedan', sortOrder: 10 },
  { slug: 'hatchback', sortOrder: 20 },
  { slug: 'suv', sortOrder: 30 },
  { slug: 'crossover', sortOrder: 40 },
  { slug: 'coupe', sortOrder: 50 },
  { slug: 'convertible', sortOrder: 60 },
  { slug: 'wagon', sortOrder: 70 },
  { slug: 'mpv', sortOrder: 80 },
];

export const EXPECTED_CATALOG_COUNTS = {
  categories: 1,
  makes: 3,
  models: 16,
  bodyTypes: 8,
  provinces: 31,
  cities: 1459,
  geonamesSlugs: 1206,
  codeFallbackSlugs: 253,
  duplicateNameGroups: 3,
  codeSuffixedSlugs: 6,
} as const;

/** The single Gregorian model-year field documented by the dataset. */
export const YEAR_FIELD = {
  label: 'سال مدل (میلادی)',
  helper: 'سال مدلِ اعلام‌شده توسط سازنده؛ نه سال اولین ثبت و نه لزوماً سال تولید.',
  frontendRange: { min: 1950, max: 2027 },
  backendRange: { min: 1300, max: 2100 },
} as const;
