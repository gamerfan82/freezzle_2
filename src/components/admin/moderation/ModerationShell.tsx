"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, ShieldCheck } from "lucide-react";

import { useSession } from "@/components/SessionProvider";

export function ModerationShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useSession();
  const pathname = usePathname();
  const onQueue = pathname === "/admin/moderation";

  return (
    <div dir="rtl" className="min-h-[100dvh] bg-[#F4F7FB] text-slate-800">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-blue-700">
              <ShieldCheck size={18} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">بازبینی آگهی‌ها</p>
              <p className="truncate text-xs text-slate-500">
                {user?.email ?? "مدیر"} · دادهٔ سرور
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!onQueue && (
              <Link
                href="/admin/moderation"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                صف بررسی
              </Link>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs text-slate-500 hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut size={16} />
              خروج
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1200px] px-3 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6">
        {children}
      </main>
    </div>
  );
}
