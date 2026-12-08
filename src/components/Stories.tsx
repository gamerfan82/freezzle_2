"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import {
  getActiveStories,
  purgeExpiredStories,
  STORY_TTL_MS,
  type Story as AdminStory,
} from "@/lib/adminConfig";

// هر استوری می‌تونه عکس/متن باشه (مدت‌زمان ثابت ۵ ثانیه) یا ویدیو
// (مدت‌زمان = طول واقعی خود ویدیو). برای استوری ویدیویی، فیلد
// mediaUrl رو با آدرس فایل ویدیو پر کن، مثلاً:
// { id: 1, title: "...", type: "video", mediaUrl: "/videos/car-1.mp4" }
// استوری‌ها بعد از ۲۴ ساعت منقضی و حذف می‌شوند (createdAt / expiresAt)
type Story = {
  id: number | string;
  title: string;
  type?: "image" | "video";
  mediaUrl?: string; // برای type="image": آدرس خود عکس / برای type="video": آدرس فایل ویدیو
  posterUrl?: string; // فقط برای ویدیو: یه فریم/عکس کاور که هم توی پیش‌نمایش آواتار و هم قبل از پخش نشون داده می‌شه
  createdAt?: string;
  expiresAt?: string;
};

const DEALER_COLORS = ["#0E4034", "#C08A3E", "#175E4C", "#2B313B", "#0E4034", "#C08A3E"];

function isStoryExpired(s: Story, now = Date.now()): boolean {
  if (s.expiresAt) return new Date(s.expiresAt).getTime() <= now;
  if (s.createdAt) return new Date(s.createdAt).getTime() + STORY_TTL_MS <= now;
  return false; // بدون تاریخ → منقضی نمی‌شود (دیتای نمونه)
}

function filterLiveStories(stories: Story[]): Story[] {
  const now = Date.now();
  return stories.filter((s) => !isStoryExpired(s, now));
}

// عکس اولین استوریِ هر نمایندگی رو برای نمایش توی حلقه‌ی آواتار برمی‌گردونه.
// اگه اولین استوری عکس نداشته باشه (مثلاً فقط متنه یا ویدیوی بدون poster)، null
// برمی‌گردونه و همون رنگ + حروف اول قبلی به‌عنوان fallback نشون داده می‌شه.
function getDealerThumbnail(stories: Story[]): string | null {
  const first = stories[0];
  if (!first) return null;
  if (first.type === "video") return first.posterUrl ?? null;
  if (first.mediaUrl) return first.mediaUrl; // عکس (یا حتی بدون type مشخص، اگه mediaUrl داده بشه)
  return null;
}

function IconVolumeOn() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 010 7.07" />
      <path d="M19.07 4.93a10 10 0 010 14.14" />
    </svg>
  );
}

function IconVolumeOff() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <line x1="23" y1="9" x2="17" y2="15" />
      <line x1="17" y1="9" x2="23" y2="15" />
    </svg>
  );
}

type Dealer = { name: string; initials: string; color: string; stories: Story[] };

/** استوری‌های فعال ادمین را به شکل dealers گروه‌بندی می‌کند */
function groupAdminStoriesToDealers(adminStories: AdminStory[]): Dealer[] {
  const map = new Map<string, Dealer>();
  for (const s of adminStories) {
    const name = s.dealerName || s.dealerId || "استوری";
    if (!map.has(name)) {
      const initials = name.slice(0, 2);
      const color = DEALER_COLORS[map.size % DEALER_COLORS.length];
      map.set(name, { name, initials, color, stories: [] });
    }
    const isVideo =
      (s as AdminStory & { mediaType?: string }).mediaType === "video" ||
      s.image?.startsWith("data:video") ||
      /\.(mp4|webm|mov)(\?|$)/i.test(s.image || "");
    map.get(name)!.stories.push({
      id: s.id,
      title: s.caption || name,
      type: isVideo ? "video" : "image",
      mediaUrl: s.image,
      posterUrl: isVideo ? undefined : s.image,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
    });
  }
  return Array.from(map.values());
}

// دیتا فقط از پنل ادمین (getActiveStories) می‌آید — بدون استوری نمونه/پیش‌فرض

const STORY_DURATION_MS = 5000;
const TICK_MS = 50;

// استوری‌های دیده‌شده با id ذخیره می‌شوند (نه ایندکس) —
// تا وقتی استوری جدید اضافه شود حلقه دوباره رنگی بماند
const SEEN_STORAGE_KEY = "stories-seen-ids";

type SeenIdSet = Set<string>;

function loadSeenIds(): SeenIdSet {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.map(String));
  } catch {
    return new Set();
  }
}

function saveSeenIds(seen: SeenIdSet) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify([...seen]));
  } catch {
    // quota / private mode
  }
}

/** حلقه رنگی اینستاگرام (نارنجی → صورتی → بنفش → آبی) */
const IG_RING =
  "conic-gradient(from 0deg, #f58529 0%, #f54363 25%, #e1306c 40%, #c13584 55%, #833ab4 75%, #5851db 90%, #f58529 100%)";
const IG_RING_VIEWED = "#c7c7c7";

export default function Stories({ dealers: dealersProp }: { dealers?: Dealer[] } = {}) {
  // با نام نمایندگی نگه می‌داریم تا با جابه‌جایی لیست (دیده‌شده‌ها → آخر) ایندکس خراب نشه
  const [activeDealerName, setActiveDealerName] = useState<string | null>(null);
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  // مجموعه id استوری‌های دیده‌شده
  const [seenIds, setSeenIds] = useState<SeenIdSet>(() => new Set());
  // تیک برای رفرش فیلتر انقضا / داده ادمین
  const [tick, setTick] = useState(0);
  const [liveDealers, setLiveDealers] = useState<Dealer[] | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  // برای تشخیص long-press (نگه داشتن = توقف) در مقابل tap کوتاه (رفتن به بعدی/قبلی)
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didLongPressRef = useRef(false);

  // لود پیشرفت + استوری‌های ادمین؛ پاک‌سازی منقضی‌ها هر دقیقه
  useEffect(() => {
    setSeenIds(loadSeenIds());
    function refreshLive() {
      try {
        purgeExpiredStories();
        const active = getActiveStories();
        // فقط استوری‌های واقعی پنل ادمین — بدون دیتای نمونه
        setLiveDealers(groupAdminStoriesToDealers(active));
      } catch {
        setLiveDealers([]);
      }
      setTick((t) => t + 1);
    }
    refreshLive();
    const id = setInterval(refreshLive, 60_000);
    return () => clearInterval(id);
  }, []);

  // منبع داده: prop (اختیاری) یا استوری‌های پنل ادمین — بدون fallback نمونه
  const baseDealers = dealersProp ?? liveDealers ?? [];

  // فیلتر استوری‌های منقضی (۲۴ ساعت) — tick باعث رفرش دوره‌ای می‌شود
  const dealers = useMemo(() => {
    void tick;
    return baseDealers
      .map((d) => ({ ...d, stories: filterLiveStories(d.stories) }))
      .filter((d) => d.stories.length > 0);
  }, [baseDealers, tick]);

  // درست مثل استوری اینستاگرام: نمایندگی‌ای که هیچ استوری‌ای نذاشته اصلاً
  // نشون داده نمی‌شه (نه حتی به‌شکل خاکستری). فقط نمایندگی‌هایی که استوری
  // فعال دارن توی ردیف بالا دیده می‌شن.
  const dealersWithStories = dealers;

  // حلقه خاکستری فقط وقتی همهٔ استوری‌های فعلی آن نمایندگی دیده شده باشند
  // استوری جدید (id جدید) → دوباره رنگی
  const isDealerFullyViewed = (dealer: Dealer, seen: SeenIdSet = seenIds) => {
    if (dealer.stories.length === 0) return true;
    return dealer.stories.every((s) => seen.has(String(s.id)));
  };

  // مثل اینستاگرام: استوری‌های ندیده اول لیست، دیده‌شده‌ها می‌رن آخر
  // مرتب‌سازی پایدار (با ایندکس اصلی) تا ترتیب نسبی حلقه‌های هم‌وضعیت بهم نریزه
  const visibleDealers = dealersWithStories
    .map((d, i) => ({ d, i }))
    .sort((a, b) => {
      const aViewed = isDealerFullyViewed(a.d) ? 1 : 0;
      const bViewed = isDealerFullyViewed(b.d) ? 1 : 0;
      if (aViewed !== bViewed) return aViewed - bViewed;
      return a.i - b.i;
    })
    .map(({ d }) => d);

  // ایندکس شروع: اولین استوریِ ندیده (بر اساس id)
  const getResumeIndex = (dealer: Dealer) => {
    const idx = dealer.stories.findIndex((s) => !seenIds.has(String(s.id)));
    return idx >= 0 ? idx : 0; // همه دیده شده → از اول
  };

  // وقتی نمایندگی باز می‌شه، از جایی که مانده بود شروع کن (نه لزوماً از صفر)
  useEffect(() => {
    if (activeDealerName !== null) {
      const dealer = dealersWithStories.find((d) => d.name === activeDealerName);
      if (dealer) {
        setActiveStoryIndex(getResumeIndex(dealer));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDealerName]);

  // اگر استوری/نمایندگی به‌خاطر انقضای ۲۴ ساعته حذف شد، مودال را ببند یا ایندکس را اصلاح کن
  useEffect(() => {
    if (activeDealerName === null) return;
    const dealer = dealersWithStories.find((d) => d.name === activeDealerName);
    if (!dealer) {
      setActiveDealerName(null);
      return;
    }
    if (activeStoryIndex >= dealer.stories.length) {
      setActiveStoryIndex(Math.max(0, dealer.stories.length - 1));
    }
  }, [dealersWithStories, activeDealerName, activeStoryIndex]);

  const currentDealer =
    activeDealerName !== null
      ? dealersWithStories.find((d) => d.name === activeDealerName) ?? null
      : null;
  const currentStories = currentDealer?.stories || [];
  const currentStory = currentStories[activeStoryIndex];
  const isVideoStory = currentStory?.type === "video" && !!currentStory?.mediaUrl;

  // علامت‌گذاری استوری فعلی به‌عنوان دیده‌شده (با id — مثل اینستا)
  const markStorySeen = (storyId: string | number) => {
    const id = String(storyId);
    setSeenIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      saveSeenIds(next);
      return next;
    });
  };

  // نمایندگی بعدی/قبلی در ترتیب فعلی ردیف (مثل اینستاگرام)
  // visibleDealers قبلاً با ندیده‌ها اول مرتب شده؛ بعد از دیدن کامل در رندر بعدی می‌ره آخر
  const findNextDealerName = (fromName: string): string | null => {
    const idx = visibleDealers.findIndex((d) => d.name === fromName);
    if (idx < 0) return null;
    if (idx + 1 < visibleDealers.length) return visibleDealers[idx + 1].name;
    return null; // آخر لیست → بستن مودال
  };

  const findPrevDealerName = (fromName: string): string | null => {
    const idx = visibleDealers.findIndex((d) => d.name === fromName);
    if (idx <= 0) return null;
    return visibleDealers[idx - 1]?.name ?? null;
  };

  const goNext = () => {
    if (!currentDealer) return;

    // استوری فعلی دیده شد (چه تا آخر، چه با تپ)
    const story = currentStories[activeStoryIndex];
    if (story) markStorySeen(story.id);

    if (activeStoryIndex < currentStories.length - 1) {
      setActiveStoryIndex((prev) => prev + 1);
    } else {
      // آخرین استوری این نمایندگی تموم شد → نمایندگی بعدی در ردیف
      const nextName = findNextDealerName(currentDealer.name);
      setActiveDealerName(nextName); // null = بستن مودال
    }
  };

  const goPrev = () => {
    if (!currentDealer) return;

    if (activeStoryIndex > 0) {
      setActiveStoryIndex((prev) => prev - 1);
    } else {
      const prevName = findPrevDealerName(currentDealer.name);
      if (prevName) setActiveDealerName(prevName);
    }
  };

  // چون goNext/goPrev هر رندر دوباره ساخته می‌شن، با ref همیشه آخرین نسخه‌شون
  // رو داخل تایمر/کیبورد صدا می‌زنیم تا closure قدیمی نگیریم
  const goNextRef = useRef(goNext);
  const goPrevRef = useRef(goPrev);
  useEffect(() => {
    goNextRef.current = goNext;
    goPrevRef.current = goPrev;
  });

  // ریست پیشرفت وقتی استوری/نمایندگی عوض میشه
  useEffect(() => {
    setProgress(0);
  }, [activeDealerName, activeStoryIndex]);

  // تایمر پیشرفت خودکار برای استوری‌های عکس/متن (۵ ثانیه ثابت).
  // برای استوری ویدیویی این تایمر اصلاً روشن نمی‌شه — پیشرفت اونجا از
  // روی پخش واقعی ویدیو محاسبه می‌شه (به useEffect پایین‌تر نگاه کن).
  useEffect(() => {
    if (activeDealerName === null || isPaused || isVideoStory) return;
    const step = (TICK_MS / STORY_DURATION_MS) * 100;
    const interval = setInterval(() => {
      // این تابع باید خالص (pure) بمونه و کاری جز محاسبه‌ی عدد نکنه —
      // در StrictMode ری‌اکت این تابع رو عمداً دو بار صدا می‌زنه تا
      // ناخالصی رو پیدا کنه؛ اگه اینجا goNext صدا زده بشه، دو بار اجرا
      // می‌شه و باعث می‌شه استوری یکی در میون رد بشه (۱→۳→۵...).
      setProgress((prev) => Math.min(prev + step, 100));
    }, TICK_MS);
    return () => clearInterval(interval);
  }, [activeDealerName, activeStoryIndex, isPaused, isVideoStory]);

  // اجرای واقعی رفتن به استوری بعدی برای استوری‌های عکس، دقیقاً یک‌بار وقتی
  // progress به ۱۰۰ رسید
  useEffect(() => {
    if (progress >= 100 && !isVideoStory) {
      goNextRef.current();
    }
  }, [progress, isVideoStory]);

  // پخش/توقف ویدیو متناسب با state (مثلاً وقتی کاربر انگشتش رو نگه می‌داره)
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isVideoStory) return;
    if (isPaused) {
      video.pause();
    } else {
      video.play().catch(() => {
        // پخش خودکار با صدا ممکنه توسط مرورگر مسدود بشه؛ چون پیش‌فرض muted
        // هستیم این‌جا معمولاً پیش نمیاد، ولی برای اطمینان خطا رو نادیده می‌گیریم
      });
    }
  }, [isPaused, isVideoStory, activeStoryIndex, activeDealerName]);

  // همگام‌سازی نوار پیشرفت با پخش واقعی ویدیو + رفتن به استوری بعدی وقتی تموم شد
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isVideoStory) return;

    function handleTimeUpdate() {
      if (video && video.duration > 0) {
        setProgress((video.currentTime / video.duration) * 100);
      }
    }
    function handleEnded() {
      goNextRef.current();
    }

    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("ended", handleEnded);
    return () => {
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("ended", handleEnded);
    };
  }, [isVideoStory, activeStoryIndex, activeDealerName]);

  // قفل اسکرول پس‌زمینه وقتی مودال بازه + جلوگیری از overscroll موبایل
  useEffect(() => {
    if (activeDealerName === null) return;
    const originalOverflow = document.body.style.overflow;
    const originalTouchAction = document.body.style.touchAction;
    document.body.style.overflow = "hidden";
    document.body.style.touchAction = "none";
    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.style.touchAction = originalTouchAction;
    };
  }, [activeDealerName]);

  // ناوبری با کیبورد (Esc برای بستن، فلش‌ها متناسب با چیدمان RTL)
  useEffect(() => {
    if (activeDealerName === null) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setActiveDealerName(null);
      else if (e.key === "ArrowLeft") goNextRef.current();
      else if (e.key === "ArrowRight") goPrevRef.current();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeDealerName]);

  // long-press برای توقف (مثل اینستا) — tap کوتاه برای قبلی/بعدی
  const handlePressStart = () => {
    didLongPressRef.current = false;
    if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
    pressTimerRef.current = setTimeout(() => {
      didLongPressRef.current = true;
      setIsPaused(true);
    }, 200);
  };

  const handlePressEnd = () => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    setIsPaused(false);
  };

  const handleZoneClick = (direction: "prev" | "next") => (e: React.MouseEvent) => {
    e.stopPropagation();
    // اگر long-press بوده، فقط pause بوده — نرو بعدی/قبلی
    if (didLongPressRef.current) {
      didLongPressRef.current = false;
      return;
    }
    if (direction === "next") goNext();
    else goPrev();
  };

  return (
    <>
      {visibleDealers.length > 0 && (
      <section className="bg-[var(--card)] border-b border-[var(--line)]">
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 py-4">
          <div
            className="flex gap-3 sm:gap-[18px] overflow-x-auto pb-1 scrollbar-hide -mx-1 px-1 touch-pan-x [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            style={{ scrollbarWidth: "none" }}
          >
            {visibleDealers.map((dealer) => {
              const thumbnail = getDealerThumbnail(dealer.stories);
              const isViewed = isDealerFullyViewed(dealer);
              return (
                <button
                  key={dealer.name}
                  type="button"
                  onClick={() => setActiveDealerName(dealer.name)}
                  className="flex-shrink-0 w-[64px] sm:w-[76px] flex flex-col items-center gap-1.5 text-center cursor-pointer select-none"
                >
                  <div
                    className="w-[56px] h-[56px] sm:w-[66px] sm:h-[66px] rounded-full p-[2.5px] flex items-center justify-center transition-transform active:scale-95"
                    style={{
                      background: isViewed ? IG_RING_VIEWED : IG_RING,
                    }}
                  >
                    <div className="w-full h-full rounded-full bg-[var(--card)] p-[2.5px]">
                      {thumbnail ? (
                        <img
                          src={thumbnail}
                          alt={dealer.name}
                          className="w-full h-full rounded-full object-cover"
                          draggable={false}
                        />
                      ) : (
                        <div
                          className="w-full h-full rounded-full flex items-center justify-center text-white font-bold text-[15px] sm:text-[17px]"
                          style={{ background: dealer.color }}
                        >
                          {dealer.initials}
                        </div>
                      )}
                    </div>
                  </div>
                  <span className="text-[12px] sm:text-[13px] font-semibold text-[var(--text)] truncate w-full opacity-90">
                    {dealer.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>
      )}

      {/* مودال استوری — سبک اینستاگرام: پیش‌نمایش کناری + کارت وسط، بدون کامنت/قلب */}
      {activeDealerName !== null && currentDealer && (() => {
        const activeIdx = visibleDealers.findIndex((d) => d.name === activeDealerName);
        const prevDealer = activeIdx > 0 ? visibleDealers[activeIdx - 1] : null;
        const nextDealer =
          activeIdx >= 0 && activeIdx < visibleDealers.length - 1
            ? visibleDealers[activeIdx + 1]
            : null;

        const renderSidePreview = (dealer: Dealer, side: "prev" | "next") => {
          const thumb = getDealerThumbnail(dealer.stories);
          return (
            <button
              key={dealer.name}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveDealerName(dealer.name);
              }}
              className="hidden sm:flex flex-col items-center gap-2 shrink-0 w-[210px] lg:w-[240px] opacity-70 hover:opacity-100 transition-opacity cursor-pointer select-none"
              aria-label={`استوری ${dealer.name}`}
            >
              <div className="relative w-full aspect-[9/16] rounded-xl overflow-hidden bg-zinc-800 border border-white/10 shadow-lg">
                {thumb ? (
                  <img
                    src={thumb}
                    alt={dealer.name}
                    className="w-full h-full object-cover"
                    draggable={false}
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center text-white text-2xl font-bold"
                    style={{ background: dealer.color }}
                  >
                    {dealer.initials}
                  </div>
                )}
                <div className="absolute inset-0 bg-black/30" />
                <div className="absolute bottom-3 inset-x-0 flex flex-col items-center gap-1.5 px-2">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white text-xs font-bold border-2 border-white/80"
                    style={{ background: dealer.color }}
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt=""
                        className="w-full h-full rounded-full object-cover"
                        draggable={false}
                      />
                    ) : (
                      dealer.initials
                    )}
                  </div>
                  <span className="text-white text-xs font-medium truncate max-w-full drop-shadow">
                    {dealer.name}
                  </span>
                </div>
              </div>
            </button>
          );
        };

        return (
          <div
            className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center"
            onClick={() => setActiveDealerName(null)}
            role="dialog"
            aria-modal="true"
          >
            {/* دکمه بستن سراسری */}
            <button
              type="button"
              onClick={() => setActiveDealerName(null)}
              aria-label="بستن استوری"
              className="max-sm:hidden absolute top-4 end-4 z-30 p-2 text-white/80 hover:text-white text-3xl leading-none min-w-[44px] min-h-[44px] flex items-center justify-center"
            >
              ×
            </button>

            {/* ردیف سه‌ستونه: جای خالی دو طرف همیشه یکسان → کارت اصلی دقیقاً وسط */}
            <div className="flex items-center justify-center gap-4 lg:gap-6 w-full max-w-[1200px] max-sm:px-0 sm:px-4">
              {/* ستون چپ (پیش‌نمایش قبلی یا جای خالی هم‌عرض) */}
              <div className="hidden sm:flex w-[210px] lg:w-[240px] shrink-0 items-center justify-center">
                {prevDealer ? renderSidePreview(prevDealer, "prev") : null}
              </div>

              {/* کارت اصلی استوری — همیشه وسط صفحه */}
              <div
                className="relative w-full h-[100dvh] sm:w-[min(520px,calc(94vh*9/16))] sm:h-[min(94vh,calc(520px*16/9))] sm:shrink-0 bg-zinc-900 sm:rounded-xl overflow-hidden select-none touch-none shadow-2xl"
                onClick={(e) => e.stopPropagation()}
                onPointerDown={handlePressStart}
                onPointerUp={handlePressEnd}
                onPointerLeave={handlePressEnd}
                onPointerCancel={handlePressEnd}
              >
              {/* نوار پیشرفت + هدر */}
              <div
                className="absolute inset-x-0 top-0 z-20 px-3 pt-3 pb-2 flex flex-col gap-3 bg-gradient-to-b from-black/50 to-transparent pointer-events-none"
                style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
              >
                <div className="flex gap-1">
                  {currentStories.map((_, i) => (
                    <div
                      key={i}
                      className="h-[2.5px] flex-1 rounded-full bg-white/30 overflow-hidden"
                    >
                      <div
                        className="h-full bg-white rounded-full"
                        style={{
                          width:
                            i < activeStoryIndex
                              ? "100%"
                              : i === activeStoryIndex
                                ? `${progress}%`
                                : "0%",
                          transition:
                            i === activeStoryIndex ? "width 50ms linear" : "none",
                        }}
                      />
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2.5 pointer-events-auto">
                  {(() => {
                    const headerThumb = getDealerThumbnail(currentStories);
                    return (
                      <div
                        className="w-8 h-8 rounded-full overflow-hidden shrink-0 ring-2 ring-white/40 flex items-center justify-center text-white text-xs font-bold"
                        style={{ background: currentDealer.color }}
                      >
                        {headerThumb ? (
                          <img
                            src={headerThumb}
                            alt=""
                            className="w-full h-full object-cover"
                            draggable={false}
                          />
                        ) : (
                          currentDealer.initials
                        )}
                      </div>
                    );
                  })()}
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-white font-semibold text-sm truncate drop-shadow">
                      {currentDealer.name}
                    </span>
                    <span className="text-white/70 text-[11px] drop-shadow">
                      {activeStoryIndex + 1} از {currentStories.length}
                    </span>
                  </div>
                  {isVideoStory && (
                    <button
                      type="button"
                      onClick={() => setIsMuted((m) => !m)}
                      aria-label={isMuted ? "باز کردن صدا" : "قطع صدا"}
                      className="p-2 -m-1 text-white opacity-80 active:opacity-60 min-w-[40px] min-h-[40px] flex items-center justify-center"
                    >
                      {isMuted ? <IconVolumeOff /> : <IconVolumeOn />}
                    </button>
                  )}
                  {/* بستن فقط روی موبایل داخل کارت؛ روی دسکتاپ دکمه سراسری بالاست */}
                  <button
                    type="button"
                    onClick={() => setActiveDealerName(null)}
                    aria-label="بستن استوری"
                    className="sm:hidden p-2 -m-1 text-white text-2xl leading-none opacity-80 active:opacity-60 min-w-[40px] min-h-[40px] flex items-center justify-center"
                  >
                    ×
                  </button>
                </div>
              </div>

              {/* محتوای استوری — سبک اینستاگرام:
                  پس‌زمینه تارِ همان عکس کل کادر را پر می‌کند؛
                  خود عکس با object-contain کامل دیده می‌شود (بدون نوار سیاه) */}
              {isVideoStory ? (
                <div className="relative w-full h-full bg-black pointer-events-none">
                  <video
                    aria-hidden
                    src={currentStory!.mediaUrl}
                    muted
                    playsInline
                    className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-50"
                  />
                  <video
                    key={`${activeDealerName}-${activeStoryIndex}`}
                    ref={videoRef}
                    src={currentStory!.mediaUrl}
                    muted={isMuted}
                    playsInline
                    webkit-playsinline="true"
                    className="relative w-full h-full object-contain"
                  />
                </div>
              ) : currentStory?.mediaUrl ? (
                <div className="relative w-full h-full bg-black pointer-events-none">
                  <img
                    src={currentStory.mediaUrl}
                    alt=""
                    aria-hidden
                    className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-60"
                    draggable={false}
                  />
                  <img
                    src={currentStory.mediaUrl}
                    alt={currentStory.title}
                    className="relative w-full h-full object-contain"
                    draggable={false}
                  />
                </div>
              ) : (
                <div className="w-full h-full flex items-center justify-center text-white text-xl font-bold px-6 text-center pointer-events-none">
                  {currentStory?.title}
                </div>
              )}

              {/* کپشن پایین استوری */}
              {currentStory?.title &&
                currentStory.title !== currentDealer.name &&
                currentStory.mediaUrl && (
                  <div className="absolute inset-x-0 bottom-0 z-10 px-4 pb-6 max-sm:pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-12 bg-gradient-to-t from-black/70 to-transparent pointer-events-none">
                    <p className="text-white text-sm leading-relaxed drop-shadow text-center">
                      {currentStory.title}
                    </p>
                  </div>
                )}

              {/* منطقه‌های لمسی قبلی/بعدی */}
              <div
                className="absolute inset-y-0 right-0 w-1/3 z-[5]"
                onClick={handleZoneClick("prev")}
                aria-label="استوری قبلی"
                role="button"
              />
              <div
                className="absolute inset-y-0 left-0 w-1/3 z-[5]"
                onClick={handleZoneClick("next")}
                aria-label="استوری بعدی"
                role="button"
              />
              </div>

              {/* ستون راست (پیش‌نمایش بعدی یا جای خالی هم‌عرض) */}
              <div className="hidden sm:flex w-[210px] lg:w-[240px] shrink-0 items-center justify-center">
                {nextDealer ? renderSidePreview(nextDealer, "next") : null}
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
