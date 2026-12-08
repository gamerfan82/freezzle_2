export declare const SCI_WORKBOOK: {
    readonly title: "فهرست تقسیمات کشوری سال 1404 (بازنگری‌شده)";
    readonly pageUrl: "https://www.amar.org.ir/statistical-information/statid/58207";
    readonly fileUrl: "https://www.amar.org.ir/Portals/0/Statistics/geo1404_noF_adddressFinal_v2-14050311-14050614125349.xlsx";
    readonly filename: "geo1404_noF_adddressFinal_v2-14050311-14050614125349.xlsx";
    readonly sha256: "e58107e6d478366f98042c3f25b2f27032363976f0ce25dab91fc55ea03ad1df";
    readonly retrievedAt: "2026-11-18";
};
export declare const APPROVED_CATEGORY: {
    readonly slug: "passenger-car";
    readonly name: "خودروی سواری";
    readonly sortOrder: 10;
};
export declare const APPROVED_MAKE_MODELS: Readonly<Record<string, readonly string[]>>;
export declare const APPROVED_MAKE_SLUGS: readonly string[];
export declare const APPROVED_BODY_TYPES: readonly {
    slug: string;
    sortOrder: number;
}[];
export declare const EXPECTED_CATALOG_COUNTS: {
    readonly categories: 1;
    readonly makes: 3;
    readonly models: 16;
    readonly bodyTypes: 8;
    readonly provinces: 31;
    readonly cities: 1459;
    readonly geonamesSlugs: 1206;
    readonly codeFallbackSlugs: 253;
    readonly duplicateNameGroups: 3;
    readonly codeSuffixedSlugs: 6;
};
export declare const YEAR_FIELD: {
    readonly label: "سال مدل (میلادی)";
    readonly helper: "سال مدلِ اعلام‌شده توسط سازنده؛ نه سال اولین ثبت و نه لزوماً سال تولید.";
    readonly frontendRange: {
        readonly min: 1950;
        readonly max: 2027;
    };
    readonly backendRange: {
        readonly min: 1300;
        readonly max: 2100;
    };
};
