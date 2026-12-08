import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

export default function CarNotFound() {
  return (
    <div className="min-h-screen">
      <Header />
      <div className="max-w-[1180px] mx-auto px-6 py-24 text-center">
        <h1 className="text-[24px] font-bold text-[var(--text)] mb-3">
          آگهی پیدا نشد
        </h1>
        <p className="text-[14.5px] text-[var(--muted)] mb-8">
          این آگهی حذف شده یا آدرس اشتباه است.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[var(--green)] text-white text-[14px] font-semibold hover:bg-[var(--green-light)]"
        >
          بازگشت به آگهی‌ها
        </Link>
      </div>
      <Footer />
    </div>
  );
}