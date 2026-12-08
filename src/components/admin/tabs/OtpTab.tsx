"use client";

import { useEffect, useState } from "react";
import {
  getAuthSettings,
  writeAdminJson,
  logAdminAction,
  type AuthSettings,
} from "@/lib/adminConfig";
import { TabHeader, Btn, Input, Checkbox, Card } from "../ui";

const KEY = "freezzle_auth_settings";

export default function OtpTab() {
  const [s, setS] = useState<AuthSettings>(getAuthSettings());
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setS(getAuthSettings());
  }, []);

  function save() {
    writeAdminJson(KEY, s);
    logAdminAction("otp_settings", JSON.stringify(s));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div>
      <TabHeader
        title="OTP / احراز"
        description="تنظیمات کد تأیید هویت و ثبت نمایشگاه."
      />

      <Card className="max-w-lg space-y-4 p-6">
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="طول OTP"
            type="number"
            value={s.otpLength}
            onChange={(v) => setS({ ...s, otpLength: Number(v) || 4 })}
          />
          <Input
            label="انقضا (ثانیه)"
            type="number"
            value={s.otpExpireSeconds}
            onChange={(v) => setS({ ...s, otpExpireSeconds: Number(v) || 120 })}
          />
          <Input
            label="حداکثر تلاش"
            type="number"
            value={s.maxOtpAttempts}
            onChange={(v) => setS({ ...s, maxOtpAttempts: Number(v) || 5 })}
          />
          <Input
            label="Cooldown ارسال مجدد (ثانیه)"
            type="number"
            value={s.resendCooldownSeconds}
            onChange={(v) =>
              setS({ ...s, resendCooldownSeconds: Number(v) || 60 })
            }
          />
        </div>
        <Checkbox
          label="اجازه ثبت نمایشگاه"
          checked={s.allowDealerRegister}
          onChange={(v) => setS({ ...s, allowDealerRegister: v })}
        />
        <Checkbox
          label="کد ملی اجباری برای نمایشگاه"
          checked={s.requireNationalId}
          onChange={(v) => setS({ ...s, requireNationalId: v })}
        />
        <Btn onClick={save}>{saved ? "ذخیره شد ✓" : "ذخیره تنظیمات OTP"}</Btn>
      </Card>
    </div>
  );
}
