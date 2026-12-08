"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AuthModal, { getStoredPhone } from "@/components/AuthModal";
import PanelShell from "@/components/panel/PanelShell";
import { SellerProfileSection } from "@/components/seller/SellerProfileSection";
import { useSession } from "@/components/SessionProvider";

export default function PanelPage() {
  const router = useRouter();
  const { status, user } = useSession();
  const [phone, setPhone] = useState("");
  const [authOpen, setAuthOpen] = useState(false);

  // شماره محلی فقط برای scope داده‌های قدیمی پنل است، نه دلیل ورود.
  useEffect(() => {
    setPhone(getStoredPhone() ?? "");
  }, []);

  useEffect(() => {
    setAuthOpen(status === "unauthenticated");
  }, [status]);

  if (status === "initializing") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--paper)]">
        <div className="text-[var(--muted)] text-sm">در حال بررسی نشست...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[var(--paper)] px-4"
        dir="rtl"
      >
        <p className="text-[14px] text-[var(--muted)]">
          برای مشاهده پنل ابتدا وارد حساب خود شوید.
        </p>
        <AuthModal
          open={authOpen}
          onClose={() => router.replace("/")}
          redirectTo="/panel"
          onSuccess={() => setAuthOpen(false)}
        />
      </div>
    );
  }

  // P5-C0 — the profile lives in «حساب کاربری», not above the dashboard.
  // پروفایل فروشنده از سرور خوانده می‌شود؛ شناسه محلی پنل به آن داده نمی‌شود.
  return (
    <PanelShell
      phone={phone}
      accountProfile={<SellerProfileSection session={{ status }} />}
    />
  );
}
