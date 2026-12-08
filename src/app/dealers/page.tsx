import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

export const metadata = {
  title: "نمایشگاه‌ها | فری‌زل",
  description: "فهرست نمایشگاه‌های فری‌زل",
  robots: { index: false, follow: false },
};

/**
 * P4-10.4.2-E — public dealer discovery is closed.
 *
 * The dealer directory was built from the legacy `freezzle_dealers_db`
 * localStorage record. Dealer identity has no backend yet, so the page reads no
 * local data and lists no dealer; it reports the honest state instead.
 */
export default function DealersPage() {
  return (
    <div className="min-h-screen bg-[var(--paper)] flex flex-col">
      <Header />

      <main className="flex-1 max-w-[720px] mx-auto w-full px-4 sm:px-6 py-14 sm:py-20">
        <div className="bg-white border border-[var(--line)] rounded-2xl px-6 py-12 sm:py-14 text-center shadow-sm">
          <div className="w-16 h-16 mx-auto mb-5 rounded-full bg-[var(--paper)] border border-[var(--line)] flex items-center justify-center text-[var(--muted)]">
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden
            >
              <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" />
            </svg>
          </div>

          <h1 className="text-[19px] sm:text-[21px] font-extrabold text-[var(--text)] mb-2">
            فهرست نمایشگاه‌ها در دسترس نیست
          </h1>
          <p className="text-[13.5px] text-[var(--muted)] leading-7 max-w-md mx-auto">
            صفحه نمایشگاه‌ها هنوز به سامانه جدید منتقل نشده است. تا آن زمان
            آگهی‌های منتشرشده را از صفحه اصلی ببینید.
          </p>

          <Link
            href="/"
            className="inline-flex items-center justify-center h-11 px-6 mt-7 rounded-full bg-[var(--ink)] text-white text-[13.5px] font-semibold hover:bg-black transition-colors"
          >
            بازگشت به آگهی‌ها
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}
