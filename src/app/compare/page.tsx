import { Suspense } from "react";
import type { Metadata } from "next";
import ComparePage from "@/components/ComparePage";

export const metadata: Metadata = {
  title: "مقایسه خودرو | فری‌زل",
  description:
    "مقایسه مشخصات فنی خودروهای ژاپنی، آلمانی و کره‌ای — برندهای معروف و مدل‌های هم‌سال",
};

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[70vh] flex items-center justify-center text-slate-500">
          در حال بارگذاری...
        </div>
      }
    >
      <ComparePage />
    </Suspense>
  );
}
