"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AuthModal, {
  getStoredDealer,
  type DealerData,
} from "@/components/AuthModal";
import NewListingWizard from "@/components/NewListingWizard";
import { isSubscriptionActive } from "@/lib/dealerPlans";
import { useSession } from "@/components/SessionProvider";

export default function NewListingPage() {
  const router = useRouter();
  // نشست بک‌اند مبنای ورود کاربر عادی است؛ مسیر نمایشگاه همان localStorage می‌ماند.
  const { status: sessionStatus, user } = useSession();
  const [ready, setReady] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [blocked, setBlocked] = useState(false);

  const checkAuth = () => {
    // تا پایان بازیابی نشست تصمیمی نگیر (وگرنه مودال ورود زودتر باز می‌شود).
    if (sessionStatus === "initializing") return false;
    const dealer = getStoredDealer();
    const isEdit =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).has("edit");

    // نمایشگاه تأییدشده با اشتراک منقضی — فقط برای ثبت جدید (نه ویرایش)
    if (
      dealer &&
      dealer.status === "approved" &&
      !isEdit &&
      !isSubscriptionActive(dealer.subscription)
    ) {
      setReady(false);
      setShowAuth(false);
      setBlocked(true);
      return false;
    }

    const ok = !!user || (!!dealer && dealer.status === "approved");
    if (ok) {
      setShowAuth(false);
      setBlocked(false);
      setReady(true);
      return true;
    }
    setReady(false);
    setBlocked(false);
    setShowAuth(true);
    return false;
  };

  useEffect(() => {
    checkAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionStatus, user]);

  const handleAuthSuccess = () => {
    setShowAuth(false);
    setReady(true);
  };

  const handleDealerSuccess = (d: DealerData) => {
    if (d.status === "approved") {
      const isEdit =
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).has("edit");
      if (!isEdit && !isSubscriptionActive(d.subscription)) {
        setBlocked(true);
        setReady(false);
        return;
      }
      setShowAuth(false);
      setReady(true);
    } else {
      router.replace("/panel/dealer");
    }
  };

  if (blocked) {
    return (
      <div
        className="min-h-screen flex items-center justify-center bg-[var(--paper)] px-4"
        dir="rtl"
      >
        <div className="w-full max-w-[420px] text-center rounded-2xl border border-amber-200 bg-amber-50 p-8 shadow-sm">
          <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
            !
          </div>
          <h1 className="text-[18px] font-extrabold text-slate-900 mb-2">
            اشتراک منقضی شده
          </h1>
          <p className="text-[14px] text-slate-600 leading-relaxed mb-6">
            برای ثبت آگهی جدید باید اشتراک نمایشگاه را تمدید کنید. آگهی‌های
            قبلی شما همچنان قابل مشاهده و مدیریت هستند.
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
            <button
              type="button"
              onClick={() =>
                router.replace("/panel/dealer?tab=subscription")
              }
              className="px-5 py-3 rounded-xl bg-[var(--green)] text-white text-[14px] font-bold hover:bg-[var(--green-light)]"
            >
              تمدید اشتراک
            </button>
            <button
              type="button"
              onClick={() => router.replace("/panel/dealer")}
              className="px-5 py-3 rounded-xl border border-slate-200 bg-white text-[14px] font-bold text-slate-700 hover:bg-slate-50"
            >
              بازگشت به پنل
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (ready) {
    return <NewListingWizard />;
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--paper)]">
      <div className="text-[14px] text-[var(--muted)] font-medium">
        {showAuth ? "برای ثبت آگهی وارد شوید..." : "در حال بارگذاری..."}
      </div>
      <AuthModal
        open={showAuth}
        onClose={() => {
          setShowAuth(false);
          router.replace("/");
        }}
        variant="sell"
        redirectTo="/panel/new"
        onSuccess={handleAuthSuccess}
        onDealerSuccess={handleDealerSuccess}
      />
    </div>
  );
}
