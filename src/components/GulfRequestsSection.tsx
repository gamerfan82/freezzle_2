"use client";

import {
  useState,
  useEffect,
  useMemo,
  useRef,
  type ChangeEvent,
  type DragEvent,
} from "react";
import {
  respondFound,
  budgetToAed,
  budgetToAedText,
  getExchangeRatesToman,
  type GulfDemand,
  type GulfDemandResponse,
  type GulfSeller,
  type FoundCarPayload,
} from "@/lib/gulfStore";

type Lang = "fa" | "en" | "ar";

type FoundCarForWa = {
  brand: string;
  model: string;
  year: number;
  km: number;
  priceAed: number;
  body?: string;
  color?: string;
  country: string;
  city: string;
  description?: string;
};

type Props = {
  seller: GulfSeller;
  requests: GulfDemand[];
  lang: Lang;
  onRefresh: () => void;
  /** دیگر در این بخش استفاده نمی‌شود (فرم پیشنهاد همین‌جاست)؛ برای سازگاری با page.tsx نگه داشته شده */
  onProposeFull?: (demand: GulfDemand) => void;
  coordWaUrl: (d: GulfDemand) => string;
  /** ارسال متن درخواست به واتساپ خود فروشنده (بدون شماره خریدار) */
  shareDemandWaUrl?: (d: GulfDemand) => string;
  /** ارسال جزئیات ماشین به واتساپ فری‌زل */
  foundCarWaUrl?: (d: GulfDemand, car: FoundCarForWa) => string;
  labels?: {
    shareToMyWa?: string;
    sendCarWa?: string;
    sendCarWaHint?: string;
    waAfterOffer?: string;
  };
  privateNote: string;
};

/* ───────── متن‌ها ───────── */
const L: Record<Lang, Record<string, string>> = {
  fa: {
    privateNote: "اطلاعات شخصی مشتری نمایش داده نمی‌شود",
    printList: "پرینت",
    statusGroup: "وضعیت درخواست",
    offerGroup: "پیشنهاد من",
    fOpen: "باز",
    fClosed: "بسته",
    fAll: "همه",
    fNoOffer: "پیشنهاد نداده‌ام",
    fHasOffer: "پیشنهاد داده‌ام",
    fSaved: "ذخیره‌شده",
    emptyReq: "درخواستی با این فیلتر پیدا نشد",
    emptyHint: "فیلتر دیگری را امتحان کنید یا منتظر درخواست جدید بمانید",
    resetFilters: "پاک کردن فیلترها",
    statusOpen: "باز",
    statusClosed: "بسته",
    iOffered: "پیشنهاد دادم",
    iSearching: "در حال جستجو",
    budget: "بودجه",
    year: "سال ساخت",
    mileage: "کیلومتر",
    zone: "منطقه آزاد",
    color: "رنگ",
    body: "نوع شاسی",
    notes: "توضیحات",
    more: "ادامه مطلب",
    less: "کمتر",
    yourOffers: "پیشنهادهای شما",
    sendOffer: "ارسال پیشنهاد",
    addAnotherOffer: "ارسال پیشنهاد دیگر",
    save: "ذخیره",
    saved: "ذخیره شد",
    menu: "گزینه‌های بیشتر",
    coordWa: "هماهنگی با فری‌زل در واتساپ",
    shareMy: "ارسال متن درخواست به واتساپ من",
    modPending: "در انتظار بررسی فری‌زل",
    modApproved: "تأیید شد",
    modRejected: "رد شد",
    modPendingHint: "تا تأیید فری‌زل به خریدار نشان داده نمی‌شود",
    cancel: "انصراف",
    submit: "ثبت پیشنهاد",
    toastOk: "پیشنهاد برای بررسی فری‌زل ثبت شد؛ پس از تأیید به خریدار نمایش داده می‌شود",
    brand: "برند",
    model: "مدل",
    priceAed: "قیمت (درهم)",
    km: "کارکرد (کیلومتر)",
    photos: "عکس‌های خودرو",
    drop: "عکس‌ها را اینجا رها کنید یا لمس کنید (حداقل ۱ عکس)",
    minPh: "برای پاسخ بهتر حداقل ۴ عکس اضافه کنید",
    main: "اصلی",
    setMain: "اصلی کن",
    basic: "اطلاعات پایه",
    pricing: "قیمت و مکان",
    offMsg: "پیام اختیاری",
    country: "کشور",
    compressing: "در حال آماده‌سازی عکس‌ها…",
    sortNewest: "جدیدترین",
    sortOldest: "قدیمی‌ترین",
    sortBudget: "بیشترین بودجه",
    sortBudgetLow: "کمترین بودجه",
    sortYearNew: "سال ساخت (جدید)",
    sortYearOld: "سال ساخت (قدیم)",
    searchPlaceholder: "جستجو: برند، مدل، منطقه آزاد، رنگ…",
    statsOpen: "درخواست باز",
    statsOffered: "درخواست با پیشنهاد من",
    statsSaved: "ذخیره‌شده",
    closedHint: "این درخواست بسته شده",
    errPhotos: "حداقل یک عکس الزامی است",
    errCar: "برند و مدل الزامی است",
    errPrice: "قیمت درهم الزامی است",
    errClosed: "این درخواست بسته شده",
    errStorage: "حافظه مرورگر پر است؛ عکس‌ها را کمتر کنید یا آگهی‌های قدیمی را حذف کنید",
    errGeneric: "خطا در ثبت — دوباره تلاش کنید",
    aed: "درهم",
    zoneDefault: "منطقه آزاد",
    myOffersCount: "پیشنهاد از شما",
    printTitle: "فهرست درخواست‌های خرید خودرو",
    printSubtitle: "فری‌زل · تأمین خودرو از کشورهای حاشیه خلیج فارس",
    printDate: "تاریخ",
    printCount: "تعداد درخواست",
    colRow: "ردیف",
    colCar: "خودرو",
    colYear: "سال ساخت",
    colBudget: "بودجه",
    colZone: "منطقه آزاد تحویل",
    colColor: "رنگ",
    colMileage: "حداکثر کارکرد",
    colStatus: "وضعیت",
    colRef: "کد پیگیری",
    printFooter: "تهیه‌شده توسط تیم فری‌زل",
    printDocNo: "شماره سند",
    kpiTotal: "کل درخواست‌ها",
    kpiOpen: "درخواست‌های باز",
    kpiBudget: "مجموع بودجه خریداران",
    kpiBrands: "تعداد برندها",
    colBudgetAed: "بودجه (درهم)",
    printRateNote: "مبالغ بودجه بر اساس نرخ روز به درهم تبدیل و تقریبی هستند. نرخ تبدیل",
    printOmitted: "درخواست ناقص در این گزارش نیامده است.",
    printPage: "صفحه",
    perAed: "تومان برای هر درهم",
    unitToman: "تومان",
    unitBillion: "میلیارد",
  },
  en: {
    privateNote: "Customer personal data is never shown",
    printList: "Print",
    statusGroup: "Request status",
    offerGroup: "My offers",
    fOpen: "Open",
    fClosed: "Closed",
    fAll: "All",
    fNoOffer: "No offer yet",
    fHasOffer: "I made an offer",
    fSaved: "Saved",
    emptyReq: "No requests match this filter",
    emptyHint: "Try another filter or wait for new buyer requests",
    resetFilters: "Clear filters",
    statusOpen: "Open",
    statusClosed: "Closed",
    iOffered: "Offer sent",
    iSearching: "Searching",
    budget: "Budget",
    year: "Year",
    mileage: "Mileage",
    zone: "Free zone",
    color: "Color",
    body: "Body",
    notes: "Notes",
    more: "Read more",
    less: "Show less",
    yourOffers: "Your offers",
    sendOffer: "Send offer",
    addAnotherOffer: "Send another offer",
    save: "Save",
    saved: "Saved",
    menu: "More options",
    coordWa: "Coordinate with Freezzle on WhatsApp",
    shareMy: "Send request text to my WhatsApp",
    modPending: "Awaiting Freezzle review",
    modApproved: "Approved",
    modRejected: "Rejected",
    modPendingHint: "Not shown to the buyer until Freezzle approves",
    cancel: "Cancel",
    submit: "Submit offer",
    toastOk: "Offer sent to Freezzle for review; the buyer sees it only after approval",
    brand: "Make",
    model: "Model",
    priceAed: "Price (AED)",
    km: "Mileage (km)",
    photos: "Car photos",
    drop: "Drag photos here or tap to upload (1+ required)",
    minPh: "Add at least 4 photos for better replies",
    main: "Main",
    setMain: "Set main",
    basic: "Basic information",
    pricing: "Pricing & location",
    offMsg: "Optional message",
    country: "Country",
    compressing: "Preparing photos…",
    sortNewest: "Newest",
    sortOldest: "Oldest",
    sortBudget: "Highest budget",
    sortBudgetLow: "Lowest budget",
    sortYearNew: "Year (newest)",
    sortYearOld: "Year (oldest)",
    searchPlaceholder: "Search: brand, model, free zone, color…",
    statsOpen: "Open requests",
    statsOffered: "Requests I offered on",
    statsSaved: "Saved",
    closedHint: "This request is closed",
    errPhotos: "At least one photo is required",
    errCar: "Brand and model required",
    errPrice: "AED price required",
    errClosed: "This request is closed",
    errStorage: "Browser storage is full — use fewer photos or delete old listings",
    errGeneric: "Could not save — try again",
    aed: "AED",
    zoneDefault: "Free zone",
    myOffersCount: "offer(s) from you",
    printTitle: "Vehicle Purchase Requests",
    printSubtitle: "Freezzle · Sourcing cars from the Persian Gulf region",
    printDate: "Date",
    printCount: "Requests",
    colRow: "#",
    colCar: "Vehicle",
    colYear: "Year",
    colBudget: "Budget",
    colZone: "Delivery free zone",
    colColor: "Color",
    colMileage: "Max mileage",
    colStatus: "Status",
    colRef: "Reference",
    printFooter: "Prepared by the Freezzle team",
    printDocNo: "Document No.",
    kpiTotal: "Total requests",
    kpiOpen: "Open requests",
    kpiBudget: "Total buyer budget",
    kpiBrands: "Brands",
    colBudgetAed: "Budget (AED)",
    printRateNote: "Budgets are approximate, converted to AED at the current rate. Rate",
    printOmitted: "incomplete request(s) omitted from this report.",
    printPage: "Page",
    perAed: "Toman per AED",
    unitToman: "Toman",
    unitBillion: "billion",
  },
  ar: {
    privateNote: "لا تُعرض البيانات الشخصية للعميل",
    printList: "طباعة",
    statusGroup: "حالة الطلب",
    offerGroup: "عروضي",
    fOpen: "مفتوح",
    fClosed: "مغلق",
    fAll: "الكل",
    fNoOffer: "لم أقدّم عرضًا",
    fHasOffer: "قدّمت عرضًا",
    fSaved: "محفوظ",
    emptyReq: "لا توجد طلبات مطابقة",
    emptyHint: "جرّب فلترًا آخر أو انتظر طلبات جديدة",
    resetFilters: "مسح الفلاتر",
    statusOpen: "مفتوح",
    statusClosed: "مغلق",
    iOffered: "أرسلت عرضًا",
    iSearching: "قيد البحث",
    budget: "الميزانية",
    year: "السنة",
    mileage: "الكيلومترات",
    zone: "المنطقة الحرة",
    color: "اللون",
    body: "الهيكل",
    notes: "الوصف",
    more: "اقرأ المزيد",
    less: "أقل",
    yourOffers: "عروضك",
    sendOffer: "إرسال عرض",
    addAnotherOffer: "إرسال عرض آخر",
    save: "حفظ",
    saved: "محفوظ",
    menu: "المزيد",
    coordWa: "التنسيق مع فريزل عبر واتساب",
    shareMy: "إرسال نص الطلب إلى واتسابي",
    modPending: "بانتظار مراجعة فريزل",
    modApproved: "تمت الموافقة",
    modRejected: "مرفوض",
    modPendingHint: "لا يظهر للمشتري قبل موافقة فريزل",
    cancel: "إلغاء",
    submit: "تسجيل العرض",
    toastOk: "أُرسل العرض إلى فريزل للمراجعة؛ سيصل إلى المشتري بعد الموافقة فقط",
    brand: "الماركة",
    model: "الطراز",
    priceAed: "السعر (درهم)",
    km: "الكيلومترات",
    photos: "صور السيارة",
    drop: "اسحب الصور هنا أو اضغط للرفع",
    minPh: "أضف 4 صور على الأقل لردود أفضل",
    main: "رئيسية",
    setMain: "اجعلها رئيسية",
    basic: "المعلومات الأساسية",
    pricing: "السعر والموقع",
    offMsg: "رسالة اختيارية",
    country: "الدولة",
    compressing: "جاري تجهيز الصور…",
    sortNewest: "الأحدث",
    sortOldest: "الأقدم",
    sortBudget: "الأعلى ميزانية",
    sortBudgetLow: "أقل ميزانية",
    sortYearNew: "سنة الصنع (أحدث)",
    sortYearOld: "سنة الصنع (أقدم)",
    searchPlaceholder: "بحث: ماركة، طراز، منطقة حرة، لون…",
    statsOpen: "طلبات مفتوحة",
    statsOffered: "طلبات قدّمت عليها عرضًا",
    statsSaved: "محفوظ",
    closedHint: "هذا الطلب مغلق",
    errPhotos: "صورة واحدة على الأقل مطلوبة",
    errCar: "الماركة والطراز مطلوبان",
    errPrice: "السعر بالدرهم مطلوب",
    errClosed: "هذا الطلب مغلق",
    errStorage: "ذاكرة المتصفح ممتلئة — قلّل الصور أو احذف إعلانات قديمة",
    errGeneric: "تعذر الحفظ — حاول مجددًا",
    aed: "درهم",
    zoneDefault: "منطقة حرة",
    myOffersCount: "عرض منك",
    printTitle: "قائمة طلبات شراء السيارات",
    printSubtitle: "فريزل · توريد السيارات من دول الخليج العربي",
    printDate: "التاريخ",
    printCount: "عدد الطلبات",
    colRow: "م",
    colCar: "السيارة",
    colYear: "سنة الصنع",
    colBudget: "الميزانية",
    colZone: "منطقة التسليم الحرة",
    colColor: "اللون",
    colMileage: "أقصى كيلومتر",
    colStatus: "الحالة",
    colRef: "رقم المتابعة",
    printFooter: "أعدّه فريق فريزل",
    printDocNo: "رقم المستند",
    kpiTotal: "إجمالي الطلبات",
    kpiOpen: "الطلبات المفتوحة",
    kpiBudget: "إجمالي ميزانية المشترين",
    kpiBrands: "عدد الماركات",
    colBudgetAed: "الميزانية (درهم)",
    printRateNote: "الميزانيات تقريبية ومحوّلة إلى الدرهم بسعر اليوم. السعر",
    printOmitted: "طلب غير مكتمل لم يُدرج في هذا التقرير.",
    printPage: "صفحة",
    perAed: "تومان لكل درهم",
    unitToman: "تومان",
    unitBillion: "مليار",
  },
};

/* ───────── ابزارها ───────── */
const toFa = (n: string | number) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

const toFaGrouped = (n: number) => toFa(Math.round(n).toLocaleString("en-US"));

function timeAgo(iso: string, lang: Lang): string {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return lang === "fa" ? "الان" : lang === "ar" ? "الآن" : "just now";
  if (m < 60) return lang === "fa" ? `${toFa(m)} دقیقه پیش` : lang === "ar" ? `منذ ${m} د` : `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return lang === "fa" ? `${toFa(h)} ساعت پیش` : lang === "ar" ? `منذ ${h} س` : `${h}h ago`;
  const d = Math.floor(h / 24);
  return lang === "fa" ? `${toFa(d)} روز پیش` : lang === "ar" ? `منذ ${d} ي` : `${d}d ago`;
}

function normSearch(s: string) {
  return String(s || "")
    .toLowerCase()
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .trim();
}

function onlyDigits(s: string) {
  return String(s || "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^\d]/g, "");
}

function formatGrouped(s: string) {
  const d = onlyDigits(s);
  if (!d) return "";
  return d.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** فشرده‌سازی عکس تا localStorage پر نشود */
function compressImage(file: File, maxW = 1200, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      if (!w || !h) return reject(new Error("size"));
      if (w > maxW) {
        h = Math.round((h * maxW) / w);
        w = maxW;
      }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("canvas"));
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("load"));
    };
    img.src = url;
  });
}

/** مقدار میانی بودجه به درهم — برای مرتب‌سازی */
function budgetMid(d: GulfDemand): number {
  const r = budgetToAed(d.budget, d.priceAedHint);
  return r ? (r.min + r.max) / 2 : 0;
}

function yearLabel(d: GulfDemand, lang: Lang) {
  if (d.year) return lang === "fa" ? toFa(d.year) : String(d.year);
  const y = [d.yearFrom, d.yearTo].filter(Boolean).join(" – ");
  return y || "";
}

/** بودجه همیشه به درهم نمایش داده می‌شود (سرمایه خریدار) */
function budgetLabel(d: GulfDemand, lang: Lang, _aed?: string) {
  return budgetToAedText(d.budget, lang, d.priceAedHint);
}

const modOf = (r: GulfDemandResponse) => r.moderationStatus || "pending";

type StatusFilter = "open" | "closed" | "all";
type OfferFilter = "all" | "none" | "has" | "saved";
type SortId = "newest" | "oldest" | "budget_high" | "budget_low" | "year_new" | "year_old";

const ERR_KEYS: Record<string, string> = {
  PHOTOS_REQUIRED: "errPhotos",
  CAR_REQUIRED: "errCar",
  PRICE_REQUIRED: "errPrice",
  CLOSED: "errClosed",
  STORAGE_FULL: "errStorage",
};

/* ───────── کامپوننت اصلی ───────── */
export default function GulfRequestsSection({
  seller,
  requests,
  lang,
  onRefresh,
  coordWaUrl,
  shareDemandWaUrl,
  foundCarWaUrl,
  labels,
  privateNote,
}: Props) {
  const t = (k: string) => L[lang][k] || k;
  const dir = lang === "en" ? "ltr" : "rtl";
  const num = (n: number) => (lang === "fa" ? toFa(n) : String(n));

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("open");
  const [offerFilter, setOfferFilter] = useState<OfferFilter>("all");
  const [sort, setSort] = useState<SortId>("newest");
  const [q, setQ] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [menuId, setMenuId] = useState<string | null>(null);
  const [saved, setSaved] = useState<Record<string, boolean>>(() => {
    if (typeof window === "undefined") return {};
    try {
      return JSON.parse(localStorage.getItem(`gulf_saved_${seller.id}`) || "{}");
    } catch {
      return {};
    }
  });
  const [toast, setToast] = useState("");
  const [modal, setModal] = useState<GulfDemand | null>(null);
  const [busy, setBusy] = useState(false);
  const [photosBusy, setPhotosBusy] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [waSuccess, setWaSuccess] = useState<{ demand: GulfDemand; href: string } | null>(null);

  /* فرم پیشنهاد */
  const [photos, setPhotos] = useState<string[]>([]);
  const [mainIdx, setMainIdx] = useState(0);
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [km, setKm] = useState("");
  const [price, setPrice] = useState("");
  const [color, setColor] = useState("");
  const [body, setBody] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState(seller.country || "امارات");
  const [msg, setMsg] = useState("");

  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(`gulf_saved_${seller.id}`, JSON.stringify(saved));
    } catch {
      /* ignore */
    }
  }, [saved, seller.id]);

  const showToast = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 3200);
  };

  /* پاسخ‌های من */
  const mineOf = (d: GulfDemand) => d.responses.filter((r) => r.sellerId === seller.id);
  const foundOf = (d: GulfDemand) => mineOf(d).filter((r) => r.action === "found");
  const hasOffer = (d: GulfDemand) => foundOf(d).length > 0;
  const isSearching = (d: GulfDemand) =>
    !hasOffer(d) && mineOf(d).some((r) => r.action === "searching");

  /* شمارنده‌ها */
  const counts = useMemo(() => {
    const byStatus = requests.filter((d) =>
      statusFilter === "all" ? true : d.status === statusFilter
    );
    return {
      open: requests.filter((d) => d.status === "open").length,
      closed: requests.filter((d) => d.status === "closed").length,
      all: requests.length,
      offerAll: byStatus.length,
      offerNone: byStatus.filter((d) => !hasOffer(d)).length,
      offerHas: byStatus.filter((d) => hasOffer(d)).length,
      offerSaved: byStatus.filter((d) => saved[d.id]).length,
      offeredTotal: requests.filter((d) => hasOffer(d)).length,
      savedTotal: requests.filter((d) => saved[d.id]).length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requests, saved, statusFilter, seller.id]);

  const yearSortKey = (d: GulfDemand) => {
    if (d.year) return d.year;
    const y = Number(onlyDigits(d.yearTo || d.yearFrom || "0"));
    return Number.isFinite(y) ? y : 0;
  };

  const filtered = useMemo(() => {
    let list = requests.filter((d) => {
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      if (offerFilter === "none") return !hasOffer(d);
      if (offerFilter === "has") return hasOffer(d);
      if (offerFilter === "saved") return !!saved[d.id];
      return true;
    });
    if (q.trim()) {
      const tokens = normSearch(q).split(/\s+/).filter(Boolean);
      list = list.filter((d) => {
        const hay = normSearch(
          [d.brand, d.model, d.deliveryZone, d.sourceCountry, d.color, d.body, d.budget, d.notes, d.maxKm, d.yearFrom, d.yearTo, d.year]
            .filter(Boolean)
            .join(" ")
        );
        return tokens.every((tok) => hay.includes(tok));
      });
    }
    list = [...list];
    if (sort === "budget_high") list.sort((a, b) => budgetMid(b) - budgetMid(a));
    else if (sort === "budget_low") list.sort((a, b) => budgetMid(a) - budgetMid(b));
    else if (sort === "oldest") list.sort((a, b) => (a.createdAt > b.createdAt ? 1 : -1));
    else if (sort === "year_new") list.sort((a, b) => yearSortKey(b) - yearSortKey(a));
    else if (sort === "year_old") list.sort((a, b) => yearSortKey(a) - yearSortKey(b));
    else list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requests, statusFilter, offerFilter, sort, q, saved, seller.id]);

  const resetFilters = () => {
    setStatusFilter("open");
    setOfferFilter("all");
    setQ("");
  };

  /* مودال */
  const openModal = (d: GulfDemand) => {
    setMenuId(null);
    setModal(d);
    setFormErr("");
    setPhotos([]);
    setMainIdx(0);
    const hasCar = !!(d.brand && d.brand.trim() && d.brand !== "—") && !!(d.model && d.model.trim() && d.model !== "—");
    setBrand(hasCar ? d.brand.trim() : "");
    setModel(hasCar ? d.model.trim() : "");
    setYear("");
    setKm("");
    setPrice("");
    setColor("");
    setBody("");
    setCity("");
    setCountry(seller.country || "امارات");
    setMsg("");
  };

  const closeModal = () => {
    setModal(null);
    setFormErr("");
  };

  const readFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    const room = 12 - photos.length;
    if (room <= 0 || !list.length) return;
    setPhotosBusy(true);
    const urls: string[] = [];
    for (const f of list.slice(0, room)) {
      try {
        urls.push(await compressImage(f));
      } catch {
        /* skip */
      }
    }
    setPhotos((p) => [...p, ...urls].slice(0, 12));
    setPhotosBusy(false);
    if (urls.length) setFormErr("");
  };

  const submitOffer = () => {
    if (!modal || busy || photosBusy) return;
    setBusy(true);
    setFormErr("");
    const fail = (key: string) => {
      setFormErr(t(key));
      setBusy(false);
    };
    if (!photos.length) return fail("errPhotos");
    if (!brand.trim() || !model.trim()) return fail("errCar");
    const priceN = Number(onlyDigits(price));
    if (!priceN || priceN <= 0) return fail("errPrice");

    const ordered = [...photos];
    if (mainIdx > 0 && mainIdx < ordered.length) {
      const [m] = ordered.splice(mainIdx, 1);
      ordered.unshift(m);
    }
    const payload: FoundCarPayload = {
      brand: brand.trim(),
      model: model.trim(),
      year: Number(onlyDigits(year)) || new Date().getFullYear(),
      km: Number(onlyDigits(km)) || 0,
      priceAed: priceN,
      body: body || undefined,
      color: color || undefined,
      country: country || seller.country,
      city: city || seller.city || "",
      description: msg || undefined,
      images: ordered,
    };
    const res = respondFound(modal.id, seller, payload, msg);
    if (!res.ok) return fail(ERR_KEYS[res.error] || "errGeneric");

    const href = foundCarWaUrl?.(modal, payload) || coordWaUrl(modal);
    setWaSuccess({ demand: modal, href });
    showToast(t("toastOk"));
    onRefresh();
    closeModal();
    setBusy(false);
  };

  const printList = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    const esc = (v: string) =>
      String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const dg = (v: string | number) => (lang === "fa" ? toFa(v) : String(v));
    const sepN = (n: number) => {
      const g = Math.round(n).toLocaleString("en-US");
      return lang === "fa" ? toFa(g).replace(/,/g, "٬") : g;
    };
    const locale = lang === "fa" ? "fa-IR" : lang === "ar" ? "ar-AE" : "en-GB";
    const now = new Date();
    const today = now.toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric" });
    const docNo = `FZ-REQ-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
    const clean = (v?: string) => String(v || "").replace(/[|]{2,}/g, "").replace(/^—$/, "").trim();

    /* فقط درخواست‌های کامل در گزارش می‌آیند */
    const items = filtered
      .map((d) => {
        const brand = clean(d.brand);
        const model = clean(d.model);
        const range = budgetToAed(d.budget, d.priceAedHint);
        return { d, brand, model, range, yl: yearLabel(d, lang) };
      })
      .filter((x) => x.brand && x.model && (x.range || x.yl || x.d.deliveryZone));
    const omitted = filtered.length - items.length;

    const round = (n: number) => {
      const step = n >= 10_000 ? 100 : 10;
      return Math.max(step, Math.round(n / step) * step);
    };
    const budgetCell = (r: { min: number; max: number } | null) => {
      if (!r) return "—";
      const lo = round(r.min);
      const hi = round(r.max);
      return lo === hi ? sepN(lo) : `${sepN(lo)} – ${sepN(hi)}`;
    };
    const yearCell = (d: GulfDemand) => {
      if (d.year) return dg(d.year);
      const a = Number(onlyDigits(d.yearFrom || "")) || 0;
      const b = Number(onlyDigits(d.yearTo || "")) || 0;
      if (a && b) return `${dg(Math.min(a, b))} – ${dg(Math.max(a, b))}`;
      if (a || b) return dg(a || b);
      return "—";
    };

    const totalMid = items.reduce((sum, x) => sum + (x.range ? (x.range.min + x.range.max) / 2 : 0), 0);
    const openCount = items.filter((x) => x.d.status === "open").length;
    const brandCount = new Set(items.map((x) => x.brand)).size;
    const showRef = items.some((x) => x.d.sourceOrderId);
    const rate = getExchangeRatesToman().aed;

    const rows = items
      .map((x, i) => {
        const d = x.d;
        const open = d.status === "open";
        const cell = (v?: string) => (v && v.trim() ? esc(v) : "—");
        return `<tr>
          <td class="n">${dg(i + 1)}</td>
          <td class="car"><div class="m">${esc(x.brand)} ${esc(x.model)}</div>${d.body ? `<div class="s">${esc(d.body)}</div>` : ""}</td>
          <td class="c"><bdi dir="ltr">${yearCell(d)}</bdi></td>
          <td class="bud"><bdi dir="ltr">${budgetCell(x.range)}</bdi></td>
          <td>${cell(d.deliveryZone)}</td>
          <td>${cell(d.color)}</td>
          <td class="c">${cell(d.maxKm)}</td>
          <td class="c"><span class="st ${open ? "o" : "x"}"><i></i>${open ? t("statusOpen") : t("statusClosed")}</span></td>
          ${showRef ? `<td class="c ref"><bdi dir="ltr">${cell(d.sourceOrderId)}</bdi></td>` : ""}
        </tr>`;
      })
      .join("");

    const head = [
      t("colRow"), t("colCar"), t("colYear"), t("colBudgetAed"), t("colZone"), t("colColor"), t("colMileage"), t("colStatus"),
    ]
      .concat(showRef ? [t("colRef")] : [])
      .map((h, i) => `<th class="${i === 0 ? "n" : ""}">${esc(h)}</th>`)
      .join("");

    const kpi = [
      [t("kpiTotal"), dg(items.length)],
      [t("kpiOpen"), dg(openCount)],
      [t("kpiBudget"), `${sepN(round(totalMid))} <small>${lang === "en" ? "AED" : "درهم"}</small>`],
      [t("kpiBrands"), dg(brandCount)],
    ]
      .map(([k, v]) => `<div class="k"><div class="kl">${esc(k)}</div><div class="kv">${v}</div></div>`)
      .join("");

    w.document.write(`<!DOCTYPE html><html dir="${dir}" lang="${lang}"><head><meta charset="utf-8"/>
<title>${esc(t("printTitle"))} — ${docNo}</title>
<style>
  @page { size: A4 landscape; margin: 16mm 14mm 18mm;
    @bottom-left { content: "Freezzle  ·  ${docNo}"; font: 9px Segoe UI, Tahoma, sans-serif; color: #8b93a0; }
    @bottom-right { content: "${t("printPage")} " counter(page) " / " counter(pages); font: 9px Segoe UI, Tahoma, sans-serif; color: #8b93a0; } }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: "Segoe UI", Tahoma, Vazirmatn, system-ui, sans-serif; color: #14171C; font-size: 12px; line-height: 1.5; }
  .top { display: flex; justify-content: space-between; align-items: center; padding-bottom: 14px; border-bottom: 1px solid #14171C; }
  .logo { display: flex; align-items: center; gap: 10px; }
  .mark { width: 30px; height: 30px; background: #14171C; color: #C08A3E; display: flex; align-items: center; justify-content: center; font: 800 16px Georgia, serif; border-radius: 6px; }
  .wm { font: 700 15px Georgia, "Times New Roman", serif; letter-spacing: 3px; text-transform: uppercase; }
  .doc { text-align: end; font-size: 10.5px; color: #5b6470; line-height: 1.8; }
  .doc b { color: #14171C; font-weight: 700; }
  .ttl { padding: 22px 0 18px; }
  h1 { margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -.2px; }
  .sub { margin-top: 5px; font-size: 12.5px; color: #5b6470; }
  .acc { width: 54px; height: 3px; background: #C08A3E; margin-top: 14px; border-radius: 2px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid #dfe2e7; border-radius: 8px; margin: 4px 0 22px; overflow: hidden; }
  .k { padding: 12px 16px; border-inline-start: 1px solid #dfe2e7; }
  .k:first-child { border-inline-start: 0; }
  .kl { font-size: 10.5px; color: #6b7480; margin-bottom: 4px; }
  .kv { font-size: 20px; font-weight: 800; letter-spacing: -.3px; }
  .kv small { font-size: 11px; font-weight: 600; color: #6b7480; }
  table { width: 100%; border-collapse: collapse; }
  thead th { text-align: start; font-size: 10.5px; font-weight: 700; color: #3b4350; padding: 9px 10px; border-top: 1.5px solid #14171C; border-bottom: 1px solid #14171C; background: #f3f4f6; white-space: nowrap; }
  tbody td { padding: 11px 10px; border-bottom: 1px solid #e6e8ec; vertical-align: middle; }
  thead { display: table-header-group; } tr { page-break-inside: avoid; }
  .n { width: 34px; text-align: center; color: #8b93a0; } .c { text-align: center; white-space: nowrap; }
  .car .m { font-weight: 700; font-size: 13px; } .car .s { font-size: 10.5px; color: #8b93a0; margin-top: 1px; }
  .bud { font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .ref { font-size: 11px; color: #5b6470; letter-spacing: .3px; }
  .st { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600; white-space: nowrap; }
  .st i { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
  .st.o { color: #0f6b5c; } .st.o i { background: #1aa08a; } .st.x { color: #8a6a3a; } .st.x i { background: #c9a56a; }
  .notes { margin-top: 18px; padding-top: 10px; border-top: 1px solid #e6e8ec; font-size: 10px; color: #8b93a0; line-height: 1.9; }
</style></head><body>
  <div class="top">
    <div class="logo"><div class="mark">F</div><div class="wm">Freezzle</div></div>
    <div class="doc">${esc(t("printDocNo"))}: <b><bdi dir="ltr">${docNo}</bdi></b><br/>${esc(t("printDate"))}: <b>${esc(today)}</b></div>
  </div>
  <div class="ttl">
    <h1>${esc(t("printTitle"))}</h1>
    <div class="sub">${esc(t("printSubtitle"))}</div>
    <div class="acc"></div>
  </div>
  <div class="kpis">${kpi}</div>
  <table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>
  <div class="notes">
    ${esc(t("printRateNote"))}: ${dg(sepN(rate).replace(/٬/g, ","))} ${esc(t("perAed"))}.
    ${omitted > 0 ? `<br/>${dg(omitted)} ${esc(t("printOmitted"))}` : ""}
    <br/>${esc(t("printFooter"))}
  </div>
</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 500);
  };

  /* ───────── UI ───────── */
  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors ${
      active
        ? "border-[var(--ink)] bg-[var(--ink)] text-white"
        : "border-[var(--line)] bg-white text-[var(--muted)] hover:border-[var(--muted)]"
    }`;

  const filtersActive = statusFilter !== "open" || offerFilter !== "all" || !!q.trim();

  return (
    <div dir={dir} className="relative">
      <p className="mb-3 text-[12.5px] text-[var(--muted)]">{privateNote || t("privateNote")}</p>

      {/* آمار */}
      <div className="mb-4 grid grid-cols-3 gap-3">
        {[
          { label: t("statsOpen"), value: counts.open, accent: "text-teal-700" },
          { label: t("statsOffered"), value: counts.offeredTotal, accent: "text-[var(--green-text)]" },
          { label: t("statsSaved"), value: counts.savedTotal, accent: "text-[var(--brass)]" },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-[var(--line)] bg-white px-3.5 py-3 shadow-sm">
            <div className="text-[11.5px] font-semibold leading-4 text-[var(--muted)]">{s.label}</div>
            <div className={`mt-1 text-[24px] font-black tracking-tight ${s.accent}`}>{num(s.value)}</div>
          </div>
        ))}
      </div>

      {/* جستجو و مرتب‌سازی */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <svg
            className="pointer-events-none absolute top-1/2 start-3 -translate-y-1/2 text-[var(--muted)]"
            width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3-3" />
          </svg>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="w-full rounded-xl border border-[var(--line)] bg-white py-2.5 pe-3 ps-9 text-[13px] outline-none transition focus:border-[var(--green)] focus:ring-2 focus:ring-[var(--green)]/15"
          />
        </div>
        <div className="relative">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortId)}
            className="appearance-none rounded-xl border border-[var(--line)] bg-white py-2.5 ps-3.5 pe-9 text-[12.5px] font-semibold outline-none focus:border-[var(--green)]"
          >
            <option value="newest">{t("sortNewest")}</option>
            <option value="oldest">{t("sortOldest")}</option>
            <option value="budget_high">{t("sortBudget")}</option>
            <option value="budget_low">{t("sortBudgetLow")}</option>
            <option value="year_new">{t("sortYearNew")}</option>
            <option value="year_old">{t("sortYearOld")}</option>
          </select>
          <svg
            className="pointer-events-none absolute top-1/2 end-3 -translate-y-1/2 text-[var(--muted)]"
            width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </div>
        <button
          type="button"
          onClick={printList}
          className="flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-white px-3.5 py-2.5 text-[12.5px] font-semibold hover:bg-[var(--paper)]"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M6 9V3h12v6" />
            <rect x="3" y="9" width="18" height="9" rx="2" />
            <path d="M6 14h12v7H6z" />
          </svg>
          {t("printList")}
        </button>
      </div>

      {/* فیلترها — دو گروه جدا */}
      <div className="mb-4 space-y-2 rounded-2xl border border-[var(--line)] bg-white p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="me-1 text-[11.5px] font-bold text-[var(--muted)]">{t("statusGroup")}:</span>
          {(
            [
              ["open", t("fOpen"), counts.open],
              ["closed", t("fClosed"), counts.closed],
              ["all", t("fAll"), counts.all],
            ] as [StatusFilter, string, number][]
          ).map(([id, label, n]) => (
            <button key={id} type="button" onClick={() => setStatusFilter(id)} className={chip(statusFilter === id)}>
              {label} ({num(n)})
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="me-1 text-[11.5px] font-bold text-[var(--muted)]">{t("offerGroup")}:</span>
          {(
            [
              ["all", t("fAll"), counts.offerAll],
              ["none", t("fNoOffer"), counts.offerNone],
              ["has", t("fHasOffer"), counts.offerHas],
              ["saved", t("fSaved"), counts.offerSaved],
            ] as [OfferFilter, string, number][]
          ).map(([id, label, n]) => (
            <button key={id} type="button" onClick={() => setOfferFilter(id)} className={chip(offerFilter === id)}>
              {label} ({num(n)})
            </button>
          ))}
        </div>
      </div>

      {/* کارت‌ها */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--line)] bg-white py-14 text-center">
          <div className="mb-2 text-[44px] opacity-50">🔍</div>
          <p className="text-[15px] font-bold text-[var(--text)]">{t("emptyReq")}</p>
          <p className="mt-1 text-[13px] text-[var(--muted)]">{t("emptyHint")}</p>
          {filtersActive && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 rounded-xl border border-[var(--line)] px-4 py-2 text-[12.5px] font-semibold hover:bg-[var(--paper)]"
            >
              {t("resetFilters")}
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {filtered.map((d) => {
            const isClosed = d.status === "closed";
            const mine = mineOf(d);
            const foundCount = foundOf(d).length;
            const offered = foundCount > 0;
            const searching = isSearching(d);
            const isExp = !!expanded[d.id];
            const isSaved = !!saved[d.id];
            const yLabel = yearLabel(d, lang);
            const title = `${d.brand && d.brand !== "—" ? d.brand : ""} ${d.model && d.model !== "—" ? d.model : ""}`.trim() || "—";
            const budgetVal = budgetLabel(d, lang, t("aed"));
            const zone = (d.deliveryZone || "").trim();

            const tiles = [
              { label: t("year"), value: yLabel },
              { label: t("mileage"), value: d.maxKm || "" },
              { label: t("zone"), value: zone },
              { label: t("color"), value: d.color || "" },
            ].filter((x) => x.value);

            return (
              <article
                key={d.id}
                className={`relative flex flex-col rounded-2xl border bg-white shadow-sm transition-all duration-200 hover:shadow-md ${
                  isClosed ? "border-[var(--line)] opacity-75" : offered ? "border-emerald-200" : "border-[var(--line)]"
                }`}
              >
                {/* هدر */}
                <div className="flex items-center justify-between gap-2 border-b border-[var(--line)]/60 px-3.5 py-2.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                        isClosed ? "bg-orange-100 text-orange-800" : "bg-teal-100 text-teal-800"
                      }`}
                    >
                      {isClosed ? t("statusClosed") : t("statusOpen")}
                    </span>
                    {offered && (
                      <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-bold text-emerald-800">
                        ✓ {t("iOffered")}
                      </span>
                    )}
                    {searching && (
                      <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-900">
                        {t("iSearching")}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--muted)]">{timeAgo(d.createdAt, lang)}</span>
                </div>

                <div className="flex flex-1 flex-col px-3.5 py-3">
                  <h3 className="mb-1.5 line-clamp-2 text-[15px] font-extrabold leading-snug text-[var(--text)]">{title}</h3>

                  {budgetVal && (
                    <div className="mb-2.5 text-[14px] font-extrabold tabular-nums text-[var(--text)]">
                      <span className="font-semibold text-[var(--muted)]">{t("budget")}:</span> {budgetVal}
                    </div>
                  )}

                  {tiles.length > 0 && (
                    <div className={`mb-2.5 grid gap-1.5 ${tiles.length >= 3 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2"}`}>
                      {tiles.map((item) => (
                        <div key={item.label} className="rounded-xl bg-[var(--paper)] px-2 py-2 text-center">
                          <div className="text-[10px] leading-tight text-[var(--muted)]">{item.label}</div>
                          <div className="mt-0.5 line-clamp-1 text-[11.5px] font-bold leading-tight text-[var(--text)]">{item.value}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {d.body && (
                    <div className="mb-2 text-[12px]">
                      <span className="rounded-lg bg-[var(--paper)] px-2.5 py-1.5 font-semibold text-[var(--text)]">
                        <span className="font-medium text-[var(--muted)]">{t("body")}: </span>
                        {d.body}
                      </span>
                    </div>
                  )}

                  {d.notes && (
                    <div className="mb-2">
                      <p className={`text-[12px] leading-5 text-[var(--muted)] ${isExp ? "" : "line-clamp-2"}`}>{d.notes}</p>
                      {d.notes.length > 70 && (
                        <button
                          type="button"
                          className="mt-0.5 text-[11.5px] font-semibold text-teal-700 hover:underline"
                          onClick={() => setExpanded((p) => ({ ...p, [d.id]: !p[d.id] }))}
                        >
                          {isExp ? t("less") : t("more")}
                        </button>
                      )}
                    </div>
                  )}

                  {/* پیشنهادهای من + وضعیت تأیید */}
                  {mine.length > 0 && (
                    <div className="mb-2 space-y-1.5 rounded-xl border border-[var(--line)] bg-[var(--paper)]/60 p-2.5">
                      <div className="text-[11px] font-bold text-[var(--muted)]">
                        {t("yourOffers")}
                        {foundCount > 0 ? ` · ${num(foundCount)} ${t("myOffersCount")}` : ""}
                      </div>
                      {mine.map((o) => {
                        const mod = modOf(o);
                        const modCls =
                          mod === "approved"
                            ? "bg-emerald-100 text-emerald-800"
                            : mod === "rejected"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-900";
                        const modText =
                          mod === "approved" ? t("modApproved") : mod === "rejected" ? t("modRejected") : t("modPending");
                        const label =
                          o.action === "found"
                            ? [
                                o.foundCar ? `${o.foundCar.brand} ${o.foundCar.model}` : "",
                                o.foundCar?.year ? (lang === "fa" ? toFa(o.foundCar.year) : String(o.foundCar.year)) : "",
                                o.priceAed
                                  ? `${lang === "fa" ? toFaGrouped(o.priceAed) : o.priceAed.toLocaleString()} ${t("aed")}`
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" · ")
                            : t("iSearching");
                        return (
                          <div key={o.id} className="text-[12px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-semibold text-[var(--text)]">{label}</span>
                              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${modCls}`}>{modText}</span>
                            </div>
                            {mod === "pending" && (
                              <p className="mt-0.5 text-[10.5px] text-[var(--muted)]">{t("modPendingHint")}</p>
                            )}
                            {mod === "rejected" && o.moderationNote && (
                              <p className="mt-0.5 text-[11px] text-red-700">{o.moderationNote}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* دکمه‌ها: یک دکمه اصلی + ذخیره + منو */}
                  <div className="mt-auto pt-2">
                    {!isClosed ? (
                      <button
                        type="button"
                        onClick={() => openModal(d)}
                        className="w-full rounded-xl bg-[var(--ink)] py-2.5 text-[13.5px] font-bold text-white transition hover:opacity-90 active:scale-[0.99]"
                      >
                        {offered ? t("addAnotherOffer") : t("sendOffer")}
                      </button>
                    ) : (
                      <div className="w-full rounded-xl bg-black/5 py-2.5 text-center text-[12.5px] font-semibold text-[var(--muted)]">
                        {t("closedHint")}
                      </div>
                    )}

                    <div className="relative mt-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSaved((p) => ({ ...p, [d.id]: !p[d.id] }))}
                        className={`flex-1 rounded-xl border py-2 text-[12px] font-semibold transition ${
                          isSaved
                            ? "border-[var(--brass)] bg-[var(--brass-pale)] text-[var(--ink)]"
                            : "border-[var(--line)] bg-white hover:bg-[var(--paper)]"
                        }`}
                      >
                        {isSaved ? "★" : "☆"} {isSaved ? t("saved") : t("save")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMenuId(menuId === d.id ? null : d.id)}
                        aria-label={t("menu")}
                        aria-expanded={menuId === d.id}
                        className="rounded-xl border border-[var(--line)] bg-white px-3.5 py-2 text-[14px] font-bold leading-none hover:bg-[var(--paper)]"
                      >
                        ⋯
                      </button>

                      {menuId === d.id && (
                        <>
                          <div className="fixed inset-0 z-10" onClick={() => setMenuId(null)} />
                          <div className="absolute bottom-full end-0 z-20 mb-1.5 w-[250px] overflow-hidden rounded-xl border border-[var(--line)] bg-white py-1 shadow-lg">
                            <a
                              href={coordWaUrl(d)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setMenuId(null)}
                              className="flex items-center gap-2 px-3.5 py-2.5 text-[12.5px] font-semibold hover:bg-[var(--paper)]"
                            >
                              💬 {t("coordWa")}
                            </a>
                            {shareDemandWaUrl && (
                              <a
                                href={shareDemandWaUrl(d)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => setMenuId(null)}
                                className="flex items-center gap-2 border-t border-[var(--line)]/60 px-3.5 py-2.5 text-[12.5px] font-semibold hover:bg-[var(--paper)]"
                              >
                                📤 {labels?.shareToMyWa || t("shareMy")}
                              </a>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* مودال ارسال پیشنهاد */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="max-h-[94vh] w-full max-w-[640px] overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6" dir={dir}>
            <div className="mb-1 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[18px] font-extrabold text-[var(--text)]">{t("sendOffer")}</h2>
                <p className="mt-0.5 text-[13px] text-[var(--muted)]">
                  {modal.brand} {modal.model}
                  {yearLabel(modal, lang) ? ` · ${yearLabel(modal, lang)}` : ""}
                  {modal.deliveryZone ? ` · ${modal.deliveryZone}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg border border-[var(--line)] px-2.5 py-1 text-[14px] text-[var(--muted)] hover:bg-[var(--paper)]"
              >
                ✕
              </button>
            </div>

            <div className="mt-3 space-y-4">
              <section>
                <h4 className="mb-2 text-[13px] font-bold text-teal-800">
                  {t("photos")} <span className="text-red-500">*</span>
                </h4>
                <label
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[var(--line)] bg-[var(--paper)] px-4 py-6 text-center text-[13px] text-[var(--muted)] transition hover:border-teal-400 hover:bg-teal-50/40"
                  onDragOver={(e: DragEvent) => e.preventDefault()}
                  onDrop={(e: DragEvent) => {
                    e.preventDefault();
                    if (e.dataTransfer.files?.length) readFiles(e.dataTransfer.files);
                  }}
                >
                  📷 {photosBusy ? t("compressing") : t("drop")}
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    accept="image/*"
                    className="hidden"
                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                      if (e.target.files?.length) readFiles(e.target.files);
                      if (fileRef.current) fileRef.current.value = "";
                    }}
                  />
                </label>
                {photos.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {photos.map((u, i) => (
                      <div
                        key={i}
                        className={`relative h-16 w-20 overflow-hidden rounded-lg border-2 ${
                          i === mainIdx ? "border-[var(--brass)]" : "border-transparent"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={u} alt="" className="h-full w-full object-cover" />
                        <button
                          type="button"
                          className="absolute end-0.5 top-0.5 rounded bg-black/60 px-1 text-[10px] text-white"
                          onClick={() => {
                            setPhotos((p) => p.filter((_, j) => j !== i));
                            setMainIdx(0);
                          }}
                        >
                          ✕
                        </button>
                        <button
                          type="button"
                          className="absolute bottom-0.5 start-0.5 rounded bg-black/55 px-1 text-[9px] text-white"
                          onClick={() => setMainIdx(i)}
                        >
                          {i === mainIdx ? "★ " + t("main") : t("setMain")}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {photos.length > 0 && photos.length < 4 && (
                  <p className="mt-1.5 text-[12px] text-amber-700">{t("minPh")}</p>
                )}
              </section>

              <section>
                <h4 className="mb-2 text-[13px] font-bold text-teal-800">{t("basic")}</h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label={t("brand")} value={brand} onChange={setBrand} required />
                  <Field label={t("model")} value={model} onChange={setModel} required />
                  <Field label={t("year")} value={year} onChange={setYear} type="number" />
                  <Field label={t("body")} value={body} onChange={setBody} />
                  <Field label={t("km")} value={km} onChange={setKm} type="number" grouped />
                  <Field label={t("color")} value={color} onChange={setColor} />
                </div>
              </section>

              <section>
                <h4 className="mb-2 text-[13px] font-bold text-teal-800">{t("pricing")}</h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label={t("priceAed")} value={price} onChange={setPrice} type="number" required grouped />
                  <Field label={t("country")} value={country} onChange={setCountry} />
                  <Field label={lang === "fa" ? "شهر" : lang === "ar" ? "المدينة" : "City"} value={city} onChange={setCity} />
                </div>
              </section>

              <div>
                <label className="mb-1 block text-[12.5px] font-semibold text-[var(--muted)]">{t("offMsg")}</label>
                <textarea
                  value={msg}
                  onChange={(e) => setMsg(e.target.value)}
                  rows={3}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-[13.5px] outline-none focus:border-teal-500"
                />
              </div>

              {formErr && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-semibold text-red-700">
                  {formErr}
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="rounded-xl border border-[var(--line)] px-4 py-2.5 text-[13px] font-semibold hover:bg-[var(--paper)]"
              >
                {t("cancel")}
              </button>
              <span className="flex-1" />
              <button
                type="button"
                disabled={busy || photosBusy}
                onClick={submitOffer}
                className="rounded-xl bg-[var(--ink)] px-6 py-2.5 text-[13.5px] font-extrabold text-white shadow-sm hover:opacity-90 disabled:opacity-50"
              >
                {busy ? "…" : t("submit")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* بعد از ثبت — دکمه ارسال به واتساپ فری‌زل */}
      {waSuccess && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWaSuccess(null);
          }}
        >
          <div className="w-full max-w-[420px] rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl" dir={dir}>
            <p className="text-[15px] font-extrabold text-[var(--ink)]">{labels?.waAfterOffer || t("toastOk")}</p>
            <p className="mt-1 text-[13px] leading-6 text-[var(--muted)]">
              {waSuccess.demand.brand} {waSuccess.demand.model}
              {labels?.sendCarWaHint ? ` — ${labels.sendCarWaHint}` : ""}
            </p>
            <a
              href={waSuccess.href}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--green)] py-3.5 text-[14px] font-extrabold text-white hover:opacity-95"
              onClick={() => setWaSuccess(null)}
            >
              💬{" "}
              {labels?.sendCarWa ||
                (lang === "fa" ? "ارسال به واتساپ فری‌زل" : lang === "ar" ? "إرسال إلى واتساب فريزل" : "Send to Freezzle WhatsApp")}
            </a>
            <button
              type="button"
              onClick={() => setWaSuccess(null)}
              className="mt-2 w-full rounded-xl border border-[var(--line)] py-2.5 text-[13px] font-semibold text-[var(--muted)]"
            >
              {t("cancel")}
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none fixed bottom-6 inset-x-0 z-[60] mx-auto w-max max-w-[90%] rounded-xl bg-[var(--ink)] px-5 py-3 text-[13.5px] font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required,
  grouped,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  grouped?: boolean;
}) {
  return (
    <div>
      <label className="mb-1 block text-[12.5px] font-semibold text-[var(--muted)]">
        {label}
        {required ? <span className="text-red-500"> *</span> : null}
      </label>
      <input
        type="text"
        inputMode={type === "number" || grouped ? "numeric" : undefined}
        value={grouped ? formatGrouped(value) : type === "number" ? onlyDigits(value) : value}
        onChange={(e) => {
          if (grouped || type === "number") onChange(onlyDigits(e.target.value));
          else onChange(e.target.value);
        }}
        dir={grouped || type === "number" ? "ltr" : undefined}
        className="w-full rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-[13.5px] outline-none focus:border-teal-500"
      />
    </div>
  );
}
