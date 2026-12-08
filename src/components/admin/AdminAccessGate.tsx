"use client";

import { useState, type ReactNode } from "react";
import { Loader2, ShieldAlert, ShieldCheck } from "lucide-react";

import { useSession } from "@/components/SessionProvider";
import { Btn, Card, Input } from "@/components/admin/ui";
import { describeAuthError } from "@/lib/api/auth";

/**
 * Backend-backed access gate for the admin panel (P4-ADMIN-01).
 *
 * The backend role is the only authority. This gate only decides what to show:
 * it never reads the legacy admin password/session state, and a USER session
 * never causes an admin API request. It replaces the old browser-side
 * SHA-256 password with the existing email/password + JWT session flow.
 */
export function AdminAccessGate({ children }: { children: ReactNode }) {
  const { status, verification, user, login, logout } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (status === "initializing") {
    return (
      <FullScreen>
        <Loader2 className="animate-spin text-slate-500" size={22} />
        <p className="mt-3 text-sm text-slate-500">در حال بررسی نشست…</p>
      </FullScreen>
    );
  }

  if (status === "unauthenticated" && verification === "unverified") {
    return (
      <FullScreen>
        <Card className="w-full max-w-md p-6 text-center">
          <ShieldAlert className="mx-auto mb-3 text-amber-600" size={28} />
          <h1 className="text-base font-bold text-slate-900">بررسی نشست ممکن نشد</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            ارتباط با سرور برقرار نشد. این وضعیت به معنی انقضای نشست نیست.
          </p>
          <Btn className="mt-5 w-full" onClick={() => window.location.reload()}>
            تلاش دوباره
          </Btn>
        </Card>
      </FullScreen>
    );
  }

  if (status === "unauthenticated") {
    const submit = async (event: React.FormEvent) => {
      event.preventDefault();
      if (busy) return;
      setBusy(true);
      setError("");
      try {
        await login(email.trim(), password);
        setPassword("");
      } catch (failure) {
        setError(describeAuthError(failure).message);
      } finally {
        setBusy(false);
      }
    };

    return (
      <FullScreen>
        <form onSubmit={submit} className="w-full max-w-sm" dir="rtl" data-testid="admin-login">
          <Card className="p-6">
            <div className="mb-6 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <ShieldCheck size={20} />
              </div>
              <h1 className="text-base font-bold text-slate-900">ورود مدیر</h1>
              <p className="mt-1 text-xs text-slate-500">
                این بخش فقط برای حساب‌های دارای نقش مدیر است.
              </p>
            </div>

            <div className="space-y-4">
              <Input
                label="ایمیل"
                type="email"
                value={email}
                onChange={setEmail}
                dir="ltr"
                placeholder="admin@example.com"
              />
              <Input
                label="رمز عبور"
                type="password"
                value={password}
                onChange={setPassword}
                dir="ltr"
              />
            </div>

            {error && <p className="mt-3 text-xs text-rose-600">{error}</p>}

            <Btn
              type="submit"
              className="mt-6 w-full"
              disabled={busy || email.trim() === "" || password === ""}
            >
              {busy && <Loader2 className="animate-spin" size={16} />}
              ورود
            </Btn>

            <p className="mt-4 text-center text-xs leading-5 text-slate-500">
              ثبت‌نام، ورود نمایشگاه و ورود با کد یک‌بارمصرف در این فرم وجود ندارد.
            </p>
          </Card>
        </form>
      </FullScreen>
    );
  }

  if (!user || user.role !== "ADMIN") {
    return (
      <FullScreen>
        <Card className="w-full max-w-md p-6 text-center">
          <ShieldAlert className="mx-auto mb-3 text-rose-600" size={28} />
          <h1 className="text-base font-bold text-slate-900">دسترسی مدیر لازم است</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            حساب فعلی نقش مدیر ندارد و به پنل مدیریت دسترسی ندارد.
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Btn variant="outline" onClick={() => void logout()}>
              خروج از حساب
            </Btn>
            <Btn variant="ghost" onClick={() => window.location.assign("/")}>
              بازگشت به سایت
            </Btn>
          </div>
        </Card>
      </FullScreen>
    );
  }

  return <>{children}</>;
}

function FullScreen({ children }: { children: ReactNode }) {
  return (
    <div
      dir="rtl"
      className="flex min-h-[100dvh] items-center justify-center bg-[#F4F7FB] px-4 text-slate-800"
    >
      <div className="flex w-full flex-col items-center">{children}</div>
    </div>
  );
}
