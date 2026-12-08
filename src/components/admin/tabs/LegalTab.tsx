"use client";

import { useEffect, useState } from "react";
import { readAdminJson, writeAdminJson, logAdminAction } from "@/lib/adminConfig";
import { TabHeader, Btn, TextArea, Card } from "../ui";
import { Save, RotateCcw } from "lucide-react";

const DEFAULT_PRIVACY = `حریم خصوصی فری‌زل

آخرین به‌روزرسانی: ۱۴۰۴

۱. اطلاعاتی که جمع‌آوری می‌کنیم
• شماره موبایل برای ورود و احراز هویت
• اطلاعات آگهی (مشخصات خودرو، قیمت، عکس، منطقه آزاد)
• پیام‌های چت بین خریدار و فروشنده
• در صورت ثبت نمایشگاه: نام، کد ملی و مدارک مرتبط

۲. نحوه استفاده
اطلاعات فقط برای ارائه خدمات مارکت‌پلیس، پشتیبانی، امنیت و بهبود محصول استفاده می‌شود و به اشخاص ثالث فروخته نمی‌شود.

۳. چت و گزارش
پیام‌های چت ممکن است برای رسیدگی به تخلفات توسط تیم مدیریت بررسی شوند. گزارش‌های کاربران محرمانه رسیدگی می‌شوند.

۴. کوکی و ذخیره‌سازی محلی
سایت از localStorage مرورگر برای ذخیره نشست، علاقه‌مندی‌ها و تنظیمات استفاده می‌کند.

۵. امنیت
رمز ادمین به‌صورت هش ذخیره می‌شود. با این حال هیچ سامانه‌ای امنیت مطلق ندارد؛ مسئولیت نگهداری رمز عبور با کاربر است.

۶. تماس
برای درخواست حذف داده یا سؤال درباره حریم خصوصی با پشتیبانی فری‌زل از طریق واتساپ یا ایمیل درج‌شده در سایت تماس بگیرید.`;

const DEFAULT_TERMS = `شرایط استفاده از فری‌زل

۱. ماهیت سرویس
فری‌زل یک پلتفرم آگهی خودروهای پلاک مناطق آزاد و سفارش از امارات است. فری‌زل طرف معامله نیست مگر خلاف آن صراحتاً اعلام شود.

۲. مسئولیت آگهی
صحت مشخصات، مالکیت، پلاک، قیمت و مدارک بر عهده آگهی‌دهنده است. خریدار موظف به بررسی حضوری و استعلام است.

۳. محتوای ممنوع
آگهی یا پیام متقلبانه، توهین‌آمیز، مغایر قوانین جمهوری اسلامی ایران یا نقض حقوق دیگران ممنوع است و منجر به حذف یا مسدودسازی می‌شود.

۴. مناطق آزاد و واردات
اطلاعات مربوط به ترخیص، پلاک آزاد و مسیر واردات جنبه راهنما دارد. قوانین گمرکی و مناطق آزاد ممکن است تغییر کند؛ مسئولیت انطباق با کاربر است.

۵. سفارش امارات
ثبت درخواست به‌معنای تعهد قطعی تأمین خودرو نیست. زمان و قیمت نهایی پس از پیدا شدن خودرو اعلام می‌شود.

۶. حساب کاربری
کاربر مسئول فعالیت‌های انجام‌شده با شماره خود است. فری‌زل حق تعلیق یا مسدود کردن حساب متخلف را دارد.

۷. تغییرات
فری‌زل می‌تواند این شرایط را به‌روز کند. ادامه استفاده به‌منزله پذیرش نسخه جدید است.`;

export default function LegalTab() {
  const [privacy, setPrivacy] = useState(DEFAULT_PRIVACY);
  const [terms, setTerms] = useState(DEFAULT_TERMS);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const data = readAdminJson<{ privacy?: string; terms?: string }>(
      "freezzle_legal_content"
    );
    if (data?.privacy?.trim()) setPrivacy(data.privacy);
    else setPrivacy(DEFAULT_PRIVACY);
    if (data?.terms?.trim()) setTerms(data.terms);
    else setTerms(DEFAULT_TERMS);
  }, []);

  function save() {
    writeAdminJson("freezzle_legal_content", { privacy, terms });
    logAdminAction("legal", "به‌روزرسانی متون قانونی");
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function fillDefaults() {
    if (!confirm("متون پیش‌فرض فری‌زل جایگزین شوند؟")) return;
    setPrivacy(DEFAULT_PRIVACY);
    setTerms(DEFAULT_TERMS);
    writeAdminJson("freezzle_legal_content", {
      privacy: DEFAULT_PRIVACY,
      terms: DEFAULT_TERMS,
    });
    logAdminAction("legal", "پر کردن پیش‌فرض متون قانونی");
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div>
      <TabHeader
        title="متون قانونی"
        description="حریم خصوصی و شرایط استفاده — صفحات /privacy و /terms."
        actions={
          <div className="flex gap-2">
            {saved && (
              <span className="self-center text-xs text-emerald-600">ذخیره شد ✓</span>
            )}
            <Btn variant="outline" onClick={fillDefaults}>
              <RotateCcw size={14} /> پیش‌فرض فری‌زل
            </Btn>
            <Btn onClick={save}>
              <Save size={14} /> ذخیره
            </Btn>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <TextArea
            label="حریم خصوصی"
            value={privacy}
            onChange={setPrivacy}
            rows={18}
          />
        </Card>
        <Card className="p-5">
          <TextArea
            label="شرایط استفاده"
            value={terms}
            onChange={setTerms}
            rows={18}
          />
        </Card>
      </div>
    </div>
  );
}
