"use client";

import { useState, useCallback, useRef, useMemo, useEffect, Suspense } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  saveMyListing,
  updateMyListing,
  getMyListingById,
  getMyListings,
  getProfile,
  canUseFreePack,
  remainingFreeListings,
  FREE_SILVER_LIMIT,
  type MyListing,
} from "@/lib/panelStore";
import AuthModal, {
  getStoredPhone,
  getStoredDealer,
  updateDealerSubscription,
  isFreeZoneCoreCity,
  resolveDealerLocation,
} from "@/components/AuthModal";
import {
  canDealerPostListing,
  hasUpgradeCredit,
  consumeUpgradeCredit,
  DEALER_PLANS,
  isOnTrial,
  isSubscriptionActive,
  daysLeft,
  TRIAL_DAYS,
  TRIAL_FEATURED_CREDITS,
  TRIAL_VIP_CREDITS,
  TRIAL_LISTING_DURATION_DAYS,
  formatToman,
  getDealerPlan,
} from "@/lib/dealerPlans";
import { getAutoFillFromDb, getTrimsForModel, getCylinderOptions, getEngineOptions, inferCylindersFromEngine } from "@/lib/carSpecs";
import CatalogPickerStatus, { LegacyCatalogHint } from "@/components/CatalogPickerStatus";
import { useWizardCatalog } from "@/lib/useWizardCatalog";
import { pickCatalogOptions } from "@/lib/catalogSelection";
import { resolveEditProvince } from "@/lib/catalogMapping";
import { BODY_TYPE_OPTIONS } from "@/lib/bodyTypes";
import {
  createPaymentOrder,
  initiatePayment,
} from "@/lib/payment";
import { initialPackFields } from "@/lib/listingRank";
import ConditionSelector from "@/components/ConditionSelector";
import SellerImageUploadField from "@/components/seller/SellerImageUploadField";
import SellerPreflightPanel from "@/components/SellerPreflightPanel";
import SellerServerSubmitPanel from "@/components/SellerServerSubmitPanel";
import { useSession } from "@/components/SessionProvider";
import {
  isImageSelectionLocked,
  localImageRecoveryState,
  resolveLocalPublication,
  resolveSellerFlow,
  resolveWizardPublishAction,
  resolveSellerSessionState,
  sellerListingDetailPath,
  sellerSessionAllowsServerActions,
  withSellerDraftImageCount,
  type SellerDraftWorkflowRecord,
} from "@/lib/seller/draftWorkflow";
import {
  clearDraftWorkflow,
  createDraftWorkflowContext,
  loadDraftWorkflow,
} from "@/lib/seller/draftWorkflowStore";
import {
  LISTING_COLOR_MAX_CODE_POINTS,
  LISTING_DESCRIPTION_MAX_CODE_POINTS,
  LISTING_TITLE_MAX_CODE_POINTS,
  codePointLength,
  conditionForStorage,
  preflightSellerListing,
  readStoredCondition,
  type ListingConditionValue,
  type SellerPreflightForm,
  type SellerPreflightResolvedIds,
} from "@/lib/seller/wizardPreflight";

/**
 * فشرده‌سازی با کیفیت بالا (نزدیک Dubicars):
 * - رزولوشن بالاتر، بدون افت کیفیت محسوس
 * - نسبت اصلی حفظ می‌شود (بدون برش هنگام فشرده‌سازی)
 */
function compressImage(file: File, maxW = 1600, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      if (!srcW || !srcH) {
        reject(new Error("size"));
        return;
      }

      // کوچک‌سازی بدون برش — فقط اگر بزرگ‌تر از سقف باشد
      let outW = srcW;
      let outH = srcH;
      if (outW > maxW) {
        outH = Math.round((outH * maxW) / outW);
        outW = maxW;
      }
      const maxH = Math.round(maxW * 0.85);
      if (outH > maxH) {
        outW = Math.round((outW * maxH) / outH);
        outH = maxH;
      }

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("canvas"));
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, srcW, srcH, 0, 0, outW, outH);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("load"));
    };
    img.src = url;
  });
}

const toFa = (n: string | number) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

const toFaGrouped = (n: string | number) => {
  const raw = String(n).replace(/[^\d.]/g, "");
  const num = Number(raw);
  if (!Number.isFinite(num)) return toFa(n);
  return toFa(Math.round(num).toLocaleString("en-US"));
};

function formatKmLabel(km: string | number): string {
  const n = Number(String(km).replace(/[^\d]/g, ""));
  if (!Number.isFinite(n) || n <= 0) return "صفر کیلومتر";
  return `${toFaGrouped(n)} کیلومتر`;
}

const onlyDigits = (s: string) =>
  s
    .replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d).toString())
    .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d).toString())
    .replace(/[^\d]/g, "");

/**
 * موبایل کسی که الان آگهی را ثبت می‌کند:
 * - کاربر عادی → شماره OTP
 * - کارمند نمایشگاه → sessionPhone همان کارمند
 * - مدیر نمایشگاه → sessionPhone (اگر با OTP وارد شده) یا mobile مدیر
 */
function resolvePosterPhone(): string {
  if (typeof window === "undefined") return "";
  try {
    const personal = getStoredPhone();
    if (personal) {
      const p = onlyDigits(personal);
      if (/^09\d{9}$/.test(p)) return p;
    }
    const dealer = getStoredDealer();
    if (dealer) {
      const session = dealer.sessionPhone
        ? onlyDigits(String(dealer.sessionPhone))
        : "";
      if (/^09\d{9}$/.test(session)) return session;
      const manager = dealer.mobile ? onlyDigits(String(dealer.mobile)) : "";
      if (/^09\d{9}$/.test(manager)) return manager;
    }
  } catch {
    /* ignore */
  }
  return "";
}

function roundToman(n: number): number {
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n / 1_000_000) * 1_000_000;
}

function tomanToFaWords(n: number): string {
  const v = Math.round(Math.abs(n));
  if (v === 0) return "صفر";
  const billion = Math.floor(v / 1_000_000_000);
  const million = Math.floor((v % 1_000_000_000) / 1_000_000);
  const parts: string[] = [];
  if (billion > 0) parts.push(`${toFaGrouped(billion)} میلیارد`);
  if (million > 0) parts.push(`${toFaGrouped(million)} میلیون`);
  if (parts.length === 0) return toFaGrouped(v);
  return parts.join(" و ");
}

const CURRENT_YEAR = new Date().getFullYear();
/** حداکثر سال ساخت = امسال + ۱ (مثلاً ۲۰۲۷) */
const MAX_YEAR = CURRENT_YEAR + 1;
const YEARS = Array.from({ length: MAX_YEAR - 1999 }, (_, i) => MAX_YEAR - i);

/** شهرهای مناطق آزاد دارای پلاک + سایر */
const FREE_ZONES = [
  { id: "qeshm", name: "قشم", nameEn: "Qeshm", province: "هرمزگان", color: "#0C6F6A", accent: "#E0B458" },
  { id: "kish", name: "کیش", nameEn: "Kish", province: "هرمزگان", color: "#155FA0", accent: "#F2A71B" },
  { id: "arvand", name: "اروند", nameEn: "Arvand", province: "خوزستان", color: "#1C4FA1", accent: "#D64F43" },
  { id: "maku", name: "ماکو", nameEn: "Maku", province: "آذربایجان غربی", color: "#2E6B8C", accent: "#CFE3EC" },
  { id: "aras", name: "ارس", nameEn: "Aras", province: "آذربایجان شرقی", color: "#0E6E4E", accent: "#CDECD9" },
  { id: "anzali", name: "انزلی", nameEn: "Anzali", province: "گیلان", color: "#1652A8", accent: "#5AB6D9" },
  { id: "chabahar", name: "چابهار", nameEn: "Chabahar", province: "سیستان و بلوچستان", color: "#0A4D68", accent: "#F2C14E" },
  { id: "mazandaran", name: "مازندران", nameEn: "Mazandaran", province: "مازندران", color: "#0F6B3C", accent: "#BFE3C9" },
  { id: "incheborun", name: "اینچه‌برون", nameEn: "Incheh Borun", province: "گلستان", color: "#1A6B5A", accent: "#E8C547" },
  { id: "bushehr", name: "بوشهر", nameEn: "Bushehr", province: "بوشهر", color: "#0B5E8A", accent: "#F0A030" },
  { id: "qasreshirin", name: "قصر شیرین", nameEn: "Qasre Shirin", province: "کرمانشاه", color: "#0E7A7A", accent: "#B5E8E8" },
  { id: "other", name: "سایر", nameEn: "Other", province: "سایر مناطق", color: "#2B313B", accent: "#C08A3E" },
] as const;

/** برندها با مدل‌های کامل */
const BRAND_MODELS: { name: string; models: string[] }[] = [
  { name: "آئودی", models: ["A1", "A3", "A4", "A5", "A6", "A7", "A8", "Q2", "Q3", "Q5", "Q7", "Q8", "TT", "R8", "e-tron", "e-tron GT", "Q4 e-tron", "Q6 e-tron", "S3", "S4", "S5", "S6", "S7", "S8", "RS3", "RS4", "RS5", "RS6", "RS7", "RS Q8"] },
  { name: "آکورا", models: ["ILX", "TLX", "RLX", "MDX", "RDX", "ADX", "Integra", "NSX", "ZDX", "CDX", "RDX Type S", "MDX Type S"] },
  { name: "اپل", models: ["آسترا", "کورسا", "اینسیگنیا", "موکا", "گراندلند", "کروس‌لند", "آدام", "مریاو", "زافیرا", "ویوارو", "کامبو"] },
  { name: "اشکودا", models: ["فابیا", "اسکالا", "اکتاویا", "سوپرب", "کامیک", "کاروک", "کودیاک", "الروک", "سیتیگو", "راپید", "ییتی"] },
  { name: "استون مارتین", models: ["DB11", "DB12", "Vantage", "DBS", "DBX", "DBX707", "Valkyrie", "Valhalla", "Rapide", "Vanquish", "Virage"] },
  { name: "اینفینیتی", models: ["Q50", "Q60", "Q70", "QX50", "QX55", "QX60", "QX80", "G35", "G37", "FX35", "FX50", "EX35", "M35", "M37"] },
  { name: "ایسوزو", models: ["D-Max", "MUX", "Trooper", "Rodeo", "Ascender", "i-Series"] },
  { name: "بی‌ام‌و", models: ["سری ۱", "سری ۲", "سری ۳", "سری ۴", "سری ۵", "سری ۶", "سری ۷", "سری ۸", "X1", "X2", "X3", "X4", "X5", "X6", "X7", "XM", "Z4", "iX", "i4", "i5", "i7", "iX1", "iX2", "iX3", "M2", "M3", "M4", "M5", "M8", "X3 M", "X4 M", "X5 M", "X6 M"] },
  { name: "بی‌وای‌دی", models: ["اتو ۳", "سونگ پلاس", "سونگ L", "هان", "تانگ", "سیل", "دولفین", "سیل یون", "یوان پلاس", "تانگ DM-i", "هان EV", "سی لایت"] },
  { name: "بنتلی", models: ["کانتیننتال GT", "کانتیننتال GTC", "فلایینگ اسپور", "بنتایگا", "مولسان", "آژور", "بروکلندز", "آرnage"] },
  { name: "پورشه", models: ["۹۱۱", "۷۱۸ باکستر", "۷۱۸ کیمن", "کایین", "ماکان", "پانامرا", "تایکان", "۹۱۸ اسپایدر", "کاررا GT", "۹۱۱ توربو", "۹۱۱ GT3", "۹۱۱ GT2 RS"] },
  { name: "پژو", models: ["۲۰۸", "۲۰۰۸", "۳۰۸", "۳۰۰۸", "۵۰۸", "۵۰۰۸", "۴۰۸", "۳۰۱", "۲۰۷", "۴۰۶", "۴۰۷", "۶۰۷", "پارتنر", "ریفتر", "اکس‌پرت"] },
  { name: "تسلا", models: ["Model 3", "Model Y", "Model S", "Model X", "Cybertruck", "Roadster", "Semi", "Model S Plaid", "Model X Plaid"] },
  { name: "تویوتا", models: ["کرولا", "کمری", "یاریس", "آوالون", "پریوس", "راو۴", "هایلندر", "فورچونر", "لندکروزر", "پرادو", "هایلوکس", "تاکوما", "تاندرا", "سی‌اچ‌آر", "کراون", "سوپرا", "جی تی 86", "هایس", "سی‌یننا", "ونزا", "بِی‌زد۴ایکس"] },
  { name: "جک", models: ["S3", "S5", "S7", "J4", "J5", "J7", "T6", "T8", "T9", "X7", "JS4", "JS6", "iEV"] },
  { name: "جگوار", models: ["XE", "XF", "XJ", "F-Type", "F-Pace", "E-Pace", "I-Pace", "XK", "S-Type", "X-Type"] },
  { name: "جیپ", models: ["رانگلر", "چروکی", "گرند چروکی", "کامپس", "رنیگید", "گلا‌دیاتور", "واگنیر", "گرند واگنیر", "پاتریوت", "لیبرتی", "کماندر"] },
  { name: "جیلی", models: ["کولری", "امگرند", "آطلس", "آطلس پرو", "مونجارو", "پریفیس", "جِی‌کی", "بِین‌ریو", "ویژن"] },
  { name: "جی‌ام‌سی", models: ["یوکان", "یوکان XL", "سیرا", "تررین", "آکادیا", "کانیون", "هامِر EV", "ساوانا"] },
  { name: "جنسیس", models: ["G70", "G80", "G90", "GV60", "GV70", "GV80", "Electrified G80", "Electrified GV70"] },
  { name: "چانگان", models: ["CS15", "CS35", "CS55", "CS75", "CS85", "CS95", "UNI-T", "UNI-K", "UNI-V", "Eado", "Alsvin", "Hunter"] },
  { name: "چری", models: ["آریزو ۵", "آریزو ۶", "آریزو ۸", "تیگو ۲", "تیگو ۴", "تیگو ۵", "تیگو ۷", "تیگو ۸", "تیگو ۹", "آریزو GX", "Arrizo 5e", "eQ"] },
  { name: "دوج", models: ["چلنجر", "چارجر", "دورانگو", "رم ۱۵۰۰", "رم ۲۵۰۰", "رم ۳۵۰۰", "هورنت", "ویپر", "کالیبر", "آونجر", "نیترو"] },
  { name: "رنو", models: ["کلیو", "مگان", "کپچر", "کادجار", "کولئوس", "داستر", "تالیسمان", "سیمبول", "ساندرو", "لوگان", "اسپاس", "کانگو", "ترا فیک", "مگان RS"] },
  { name: "رولز رویس", models: ["فانتوم", "گست", "کولینان", "ریس", "اسپکتور", "داون", "ریث", "سولِیس", "سیلور شادو", "کورنیش"] },
  { name: "سانگ‌یانگ", models: ["رکستون", "تیوولی", "کوراندو", "موسو", "اکتیون", "کایرون", "چیرمن", "رودئوس", "تورِس"] },
  { name: "سوبارو", models: ["ایمپرزا", "لگاسی", "اوتبک", "فارستر", "ایکس‌وی", "کروزترک", "آسنت", "BRZ", "WRX", "WRX STI", "لِوورگ"] },
  { name: "سوزوکی", models: ["سوئیفت", "بالنو", "سیاز", "ویتارا", "گرند ویتارا", "جیمنی", "اسکودو", "اس‌کراس", "ایگنیس", "سلریو", "آلتو", "واگون آر"] },
  { name: "سیتروئن", models: ["C3", "C4", "C5", "C5 Aircross", "C3 Aircross", "برلینگو", "C-Elysee", "C1", "C4 Cactus", "اسپیس‌تورر", "جامپی", "اِکس‌انتیا"] },
  { name: "شورولت", models: ["اسپارک", "سونیک", "کروز", "مالیبو", "ایمپالا", "کامارو", "کوروِت", "تاهو", "سابوربن", "تراورس", "اکوئینوکس", "تریل‌بلیزر", "سیلورADO", "کلرادو", "بولت", "اوپترا"] },
  { name: "فراری", models: ["۴۸۸", "۴۸۸ پیستا", "F8 تریبوتو", "SF90 استراداله", "SF90 اسپایدر", "روما", "پوروسانگه", "۲۹۶ GTB", "۲۹۶ GTS", "۸۱۲ سوپرفست", "۸۱۲ GTS", "F12", "LaFerrari", "Enzo", "California", "Portofino", "GTC4Lusso", "Monza SP"] },
  { name: "فیات", models: ["۵۰۰", "۵۰۰X", "۵۰۰L", "پاندا", "تیپو", "دوبلو", "پونتو", "براوو", "لینِآ", "کوئبو", "اسکودو", "تالانگو"] },
  { name: "فورد", models: ["فیستا", "فوکوس", "مونتئو", "فیوژن", "موستانگ", "اکسپلورر", "اج", "اِسکیپ", "اِکواسپورت", "رنجر", "F-150", "F-250", "برونکو", "ماوریک", "ترانزیت", "توروس", "GT"] },
  { name: "فولکس‌واگن", models: ["پولو", "گلف", "جتا", "پاسات", "آرتئون", "تیگوان", "توارگ", "اطلس", "تی‌راک", "تی‌کراس", "آید.۳", "آید.۴", "آید.۵", "آید.۷", "آپ!", "بیتل", "سی‌سی", "شیروکو"] },
  { name: "کادیلاک", models: ["CT4", "CT5", "CT6", "XT4", "XT5", "XT6", "اسکالید", "اسکالید ESV", "لیرا", "اِلس‌دی", "اِتس", "اس‌آر‌ایکس", "سی‌تی‌اس"] },
  { name: "کیا", models: ["پیکانتو", "ریو", "سراتو", "فورته", "اپتیما", "کادنزا", "استینگر", "اسپورتیج", "سورنتو", "تلوراید", "سلتوس", "نیرو", "سول", "کارنیوال", "اِو۶", "اِو۹", "کِی۵"] },
  { name: "گریت‌وال", models: ["هاوال H6", "هاوال H9", "هاوال جولیان", "پو", "وِی", "تانک ۳۰۰", "تانک ۵۰۰", "اورا", "وینگل"] },
  { name: "لامبورگینی", models: ["اوروس", "اوروس پرفورمانته", "هوراکان", "هوراکان اِوو", "هوراکان استوجادا", "اونتادور", "اونتادور اس‌وی‌جی", "روئلتو", "گالاردو", "موراسیه‌لاگو", "کانتاش", "سیان"] },
  { name: "لکسوس", models: ["IS", "ES", "GS", "LS", "RC", "LC", "UX", "NX", "NX 200h", "NX 250", "NX 350", "NX 350h", "NX 450h+", "RX", "RX 350", "RX 500h", "GX", "LX", "LX 600", "TX", "CT", "LFA"] },
  { name: "لندروور", models: ["رنج‌روور", "رنج‌روور اسپرت", "رنج‌روور ولار", "رنج‌روور ایووک", "دیسکاوری", "دیسکاوری اسپرت", "دیفندر", "دیفندر ۹۰", "دیفندر ۱۱۰", "دیفندر ۱۳۰", "فری‌لندر"] },
  { name: "لینکلن", models: ["ناویگیتور", "آویاتور", "کورسایر", "نوتیلوس", "کانتیننتال", "ام‌کی‌زد", "ام‌کی‌ایکس", "ام‌کی‌سی", "تاون‌کار"] },
  { name: "مازراتی", models: ["گیبلی", "کواتروپورته", "لوانته", "MC20", "گرن‌توریسمو", "گرنکبریو", "گرکاله", "الفیِری", "کوبانگ"] },
  { name: "میباخ", models: ["S 580", "S 680", "GLS 600", "EQS SUV", "۵۷", "۶۲", "۵۷S", "۶۲S", "S 650", "S 560", "Exelero"] },
  { name: "مرسدس بنز", models: ["A کلاس", "B کلاس", "C کلاس", "E کلاس", "S کلاس", "CLA", "CLS", "GLA", "GLB", "GLC", "GLE", "GLS", "G کلاس", "SL", "SLC", "AMG GT", "EQA", "EQB", "EQC", "EQE", "EQS", "EQE SUV", "EQS SUV", "V کلاس", "اسپرینتر"] },
  { name: "مزدا", models: ["مزدا ۲", "مزدا ۳", "مزدا ۶", "CX-3", "CX-30", "CX-5", "CX-50", "CX-60", "CX-70", "CX-8", "CX-9", "CX-90", "MX-5", "MX-30", "BT-50"] },
  { name: "مک‌لارن", models: ["۵۷۰S", "۶۰۰LT", "۶۲۰R", "۷۲۰S", "۷۶۵LT", "آرتورا", "GT", "سننا", "اِلوا", "اسپیدتیل", "P1", "F1", "۶۵۰S", "۶۷۵LT"] },
  { name: "ام‌جی", models: ["۳", "۵", "۶", "ZS", "HS", "RX5", "RX8", "One", "Marvel R", "Cyberster", "GT"] },
  { name: "میتسوبیشی", models: ["میرَژ", "لنسر", "گالانت", "اوتلندر", "اوتلندر PHEV", "ASX", "اکلیپس کراس", "پاجرو", "پاجرو اسپرت", "L200", "ترایتون", "دلیکا", "آی‌می‌اِو"] },
  { name: "مینی", models: ["Cooper", "Cooper S", "Cooper SE", "John Cooper Works", "Countryman", "Clubman", "Paceman", "Convertible", "Coupe", "Roadster"] },
  { name: "نیسان", models: ["میکرا", "سانی", "آلتیما", "ماکسیما", "سنترا", "جوک", "قاشقای", "ایکس‌تریل", "روگ", "مورانو", "پاترول", "آرمادا", "ناوارا", "فرونتیِر", "لیف", "آریا", "ز", "GT-R", "۳۷۰Z"] },
  { name: "هاوال", models: ["H2", "H6", "H6 GT", "H9", "Jolion", "Dargo", "F7", "F7x", "M6", "Big Dog", "Coolbear"] },
  { name: "هوندا", models: ["سیتی", "سیویک", "آکورد", "جز", "سی‌آر‌وی", "اچ‌آر‌وی", "پایلوت", "پاسپورت", "ریج‌لاین", "اودیسی", "ای‌ان‌وی", "سی‌آر‌زی", "اس۲۰۰۰", "ان‌اس‌ایکس"] },
  { name: "هیوندای", models: ["آی۱۰", "آی۲۰", "اکسنت", "النترا", "سوناتا", "آزلرا", "توسان", "سانتافه", "پالیسید", "کونا", "ونِیو", "آیونیک", "آیونیک ۵", "آیونیک ۶", "آیونیک ۷", "کونا الکتریک", "استاریا", "اچ‌وان", "جنسیس کوپه"] },
  { name: "ولوو", models: ["S60", "S90", "V60", "V90", "XC40", "XC60", "XC90", "C40", "EX30", "EX90", "C30", "S40", "V40", "XC70"] },
].sort((a, b) => a.name.localeCompare(b.name, "fa"));

const BODY_TYPES = BODY_TYPE_OPTIONS;

const COLORS = [
  "مشکی", "سفید", "نقره‌ای", "خاکستری", "آبی", "قرمز", "سفید صدفی",
  "آبی تیره", "قهوه‌ای", "بژ", "سبز", "نارنجی", "زرد", "طلایی",
];

/**
 * شهرهای پیشنهادی وابسته به منطقه آزاد (هم‌خوان با فیلتر صفحه اصلی)
 * بدون «همه شهرها» — کاربر می‌تواند از لیست انتخاب کند یا دستی بنویسد
 */
const ZONE_CITY_OPTIONS: Record<string, string[]> = {
  qeshm: [
    "قشم", "بندرعباس", "میناب", "بندرلنگه", "رودان", "حاجی‌آباد", "پارسیان",
    "بندرخمیر", "سیریک", "جاسک", "بستک", "درگهان", "کنگ", "سایر",
  ],
  kish: [
    "کیش", "بندرعباس", "میناب", "بندرلنگه", "رودان", "حاجی‌آباد", "پارسیان",
    "بندرخمیر", "سیریک", "جاسک", "بستک", "کنگ", "سایر",
  ],
  arvand: ["آبادان", "خرمشهر", "اهواز", "ماهشهر", "بندر امام", "شادگان", "سوسنگرد", "سایر"],
  anzali: [
    "بندرانزلی", "رشت", "لاهیجان", "لنگرود", "رودسر", "آستانه اشرفیه", "فومن",
    "صومعه‌سرا", "تالش", "آستارا", "سیاهکل", "خمام", "ماسال", "رودبار", "سایر",
  ],
  aras: [
    "جلفا", "هادیشهر", "تبریز", "مرند", "اهر", "شبستر", "آذرشهر", "بستان‌آباد",
    "اسکو", "سهند", "کلیبر", "ورزقان", "سایر",
  ],
  maku: ["ماکو", "بازرگان", "شوط", "پلدشت", "چالدران", "سایر"],
  chabahar: ["چابهار", "کنارک", "سایر"],
  incheborun: ["اینچه‌برون", "گنبدکاووس", "سایر"],
  bushehr: ["بوشهر", "سایر"],
  mazandaran: [
    "ساری", "آمل", "بابل", "قائم‌شهر", "بابلسر", "نوشهر", "چالوس", "محمودآباد",
    "فریدونکنار", "تنکابن", "سایر",
  ],
  qasreshirin: ["قصر شیرین", "سایر"],
  other: [],
};

const INTERIOR_COLORS = [
  "مشکی چرم", "بژ چرم", "طوسی پارچه", "قهوه‌ای چرم", "مشکی پارچه", "کرم چرم", "قرمز چرم",
];

const REGIONAL_SPECS = [
  "خلیجی (GCC)", "آمریکایی", "اروپایی", "ژاپنی", "کره‌ای", "چینی", "سایر",
];

const ALL_FEATURES = [
  "کروز کنترل",
  "کروز کنترل تطبیقی",
  "دوربین دنده عقب",
  "دوربین ۳۶۰ درجه",
  "سنسور پارک جلو و عقب",
  "صندلی چرم",
  "صندلی حافظه‌دار",
  "گرم‌کن صندلی",
  "تهویه صندلی",
  "سردکن صندلی",
  "سانروف",
  "سانروف پانوراما",
  "رینگ آلومینیومی",
  "Android Auto / CarPlay",
  "کلید هوشمند و استارت دکمه‌ای",
  "ایربگ (جلو + جانبی)",
  "کنترل پایداری ESP",
  "گیربکس اتوماتیک",
  "شارژر وایرلس",
  "صفحه نمایش لمسی",
  "هشدار نقطه کور",
  "ترمز اضطراری خودکار",
  "آینه برقی تاشو",
  "سنسور باران / نور",
  "سیستم صوتی پریمیوم",
  "هدآپ دیسپلی",
  "رادار بین خطوط",
  "تشخیص عابر پیاده",
  "کنترل تهویه اتوماتیک",
  "چهارچرخ‌محرک",
  "صندوق عقب برقی",
];


/** بسته‌های آماده امکانات — بر اساس استاندارد جهانی (Mid / Full Option) */
const FEATURE_PACK_NONE: string[] = [];
const FEATURE_PACK_SEMI: string[] = [
  "ایربگ (جلو + جانبی)",
  "کنترل پایداری ESP",
  "کنترل تهویه اتوماتیک",
  "رینگ آلومینیومی",
  "دوربین دنده عقب",
  "سنسور پارک جلو و عقب",
  "کلید هوشمند و استارت دکمه‌ای",
  "کروز کنترل",
  "صندلی چرم",
  "Android Auto / CarPlay",
  "آینه برقی تاشو",
  "گیربکس اتوماتیک",
  "صفحه نمایش لمسی",
  "سنسور باران / نور",
  "سانروف",
];
const FEATURE_PACK_FULL: string[] = [
  ...FEATURE_PACK_SEMI,
  "سانروف پانوراما",
  "صندلی حافظه‌دار",
  "گرم‌کن صندلی",
  "تهویه صندلی",
  "سردکن صندلی",
  "سیستم صوتی پریمیوم",
  "کروز کنترل تطبیقی",
  "هشدار نقطه کور",
  "دوربین ۳۶۰ درجه",
  "شارژر وایرلس",
  "هدآپ دیسپلی",
  "ترمز اضطراری خودکار",
  "رادار بین خطوط",
  "تشخیص عابر پیاده",
  "صندوق عقب برقی",
];

type FeaturePackId = "semi" | "full" | "custom";

/** بسته‌های انتشار آگهی */
type PublishPackId = "silver" | "gold" | "diamond";

type PublishPack = {
  id: PublishPackId;
  name: string;
  price: number;
  badge?: string;
  color: string;
  accent: string;
  popular?: boolean;
  features: string[];
};

const PUBLISH_PACKS: PublishPack[] = [
  {
    id: "silver",
    name: "استاندارد",
    price: 99_000,
    color: "#94a3b8",
    accent: "#f1f5f9",
    features: [
      "انتشار عادی در لیست",
      "آمار بازدید",
      "اولویت کمتر از پلن‌های پولی",
      "اعتبار ۳۰ روزه",
      "۲ آگهی اول هر شماره رایگان",
    ],
  },
  {
    id: "gold",
    name: "حرفه‌ای",
    price: 229_000,
    color: "#d4a84b",
    accent: "#fef9ef",
    popular: true,
    features: [
      "برچسب «ویژه» روی آگهی",
      "اولویت بالاتر در نتایج جستجو",
      "۳ بار بالا آمدن خودکار در هر هفته",
      "آمار بازدید",
      "اعتبار ۴۵ روزه",
    ],
  },
  {
    id: "diamond",
    name: "پرمیوم",
    price: 349_000,
    color: "#5b9bb8",
    accent: "#f0f7fb",
    features: [
      "برچسب VIP روی آگهی",
      "بالاترین اولویت در نتایج جستجو",
      "بالا آمدن روزانه ۷ روز + هفتگی تا پایان",
      "آمار بازدید",
      "اعتبار ۶۰ روزه",
    ],
  },
];

function detectFeaturePack(features: string[]): FeaturePackId {
  if (!features.length) return "custom";
  const sorted = [...features].sort().join("|");
  if (sorted === [...FEATURE_PACK_FULL].sort().join("|")) return "full";
  if (sorted === [...FEATURE_PACK_SEMI].sort().join("|")) return "semi";
  if (features.length >= FEATURE_PACK_FULL.length - 2) return "full";
  if (features.length >= 6) return "semi";
  return "custom";
}

const PREMIUM_BRANDS = new Set([
  "مرسدس بنز", "بی‌ام‌و", "آئودی", "پورشه", "لکسوس", "لندروور", "جگوار",
  "ولوو", "جنسیس", "تسلا", "کادیلاک", "لینکلن", "اینفینیتی",
  "فراری", "لامبورگینی", "رولز رویس", "بنتلی", "مازراتی", "میباخ",
  "مک‌لارن", "استون مارتین",
]);

const STEP_LABELS = [
  "منطقه آزاد",
  "تصاویر",
  "مشخصات خودرو",
  "جزئیات آگهی",
  "بازبینی و ثبت",
];

const BODY_CONDITIONS = [
  "سالم و بدون رنگ",
  "صافکاری بدون رنگ",
  "یک لکه رنگ",
  "دو لکه رنگ",
  "چند لکه رنگ",
  "یک درب رنگ",
  "دو درب رنگ",
  "درب تعویضی",
  "کاپوت رنگ",
  "کاپوت تعویضی",
  "دوررنگ",
  "کامل رنگ",
  "تصادفی",
  "خط و خش جزئی",
];

type PriceCurrency = "toman" | "usd" | "aed" | "negotiable";

const DEFAULT_RATES = { usd: 192_000, aed: 53_000 } as const;
const RATES_KEY = "freezzle_exchange_rates_v2";

type ExchangeRates = { usd: number; aed: number; updatedAt?: string };

function loadStoredRates(): ExchangeRates {
  const rates: ExchangeRates = {
    usd: DEFAULT_RATES.usd,
    aed: DEFAULT_RATES.aed,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(RATES_KEY, JSON.stringify(rates));
      localStorage.removeItem("freezzle_exchange_rates");
    } catch {
      /* ignore */
    }
  }
  return rates;
}

type FormData = {
  zoneId: string;
  plateType: "permanent" | "temporary" | "none";
  images: string[];
  brand: string;
  model: string;
  year: string;
  km: string;
  priceInput: string;
  priceCurrency: PriceCurrency;
  price: string;
  bodyType: string;
  bodyCondition: string;
  condition: ListingConditionValue | "";
  title: string;
  fuel: string;
  gear: string;
  color: string;
  trim: string;
  city: string;
  address: string;
  plateLocation: string;
  description: string;
  engine: string;
  cylinders: string;
  hp: string;
  torque: string;
  drive: string;
  doors: string;
  seating: string;
  regional: string;
  features: string[];
  chatEnabled: boolean;
};

const initialForm: FormData = {
  zoneId: "",
  plateType: "permanent",
  images: [],
  brand: "",
  model: "",
  year: "",
  km: "",
  priceInput: "",
  priceCurrency: "toman",
  price: "",
  bodyType: "",
  bodyCondition: "",
  condition: "",
  title: "",
  fuel: "",
  gear: "",
  color: "",
  trim: "",
  city: "",
  address: "",
  plateLocation: "",
  description: "",
  engine: "",
  cylinders: "",
  hp: "",
  torque: "",
  drive: "",
  doors: "",
  seating: "",
  regional: "خلیجی (GCC)",
  features: [],
  chatEnabled: true,
};

/** پیشنهاد تریم بر اساس مدل */
function getTrimSuggestions(model: string): string[] {
  const m = model.toLowerCase();
  if (/لندکروزر|land\s*cruiser/.test(m)) return ["GXR", "VXR", "VX", "GX", "EXR", "GR Sport", "First Edition"];
  if (/پرادو|prado/.test(m)) return ["TXL", "VXL", "VX", "TX", "Adventure"];
  if (/پاترول|patrol/.test(m)) return ["XE", "SE", "LE", "Titanium", "Platinum", "NISMO"];
  if (/هایلوکس|hilux/.test(m)) return ["GL", "GLX", "SR5", "Adventure", "GR Sport"];
  if (/کمری|camry/.test(m)) return ["LE", "SE", "XLE", "XSE", "TRD"];
  if (/کرولا|corolla/.test(m)) return ["XLi", "GLi", "SE", "XLE", "Hybrid"];
  if (/هایلندر|highlander/.test(m)) return ["LE", "XLE", "Limited", "Platinum", "Hybrid LE", "Hybrid XLE", "Hybrid Limited", "Hybrid Platinum"];
  if (/راو|rav\s*4/.test(m)) return [
    "LE", "XLE", "XLE Premium", "SE", "XSE", "Limited", "Adventure", "TRD Off-Road",
    "Hybrid LE", "Hybrid XLE", "Hybrid SE", "Hybrid XSE", "Hybrid Limited", "Hybrid Woodland",
    "Prime SE", "Prime XSE", "GL", "GLi", "GLX", "VXR",
  ];
  if (/سانتافه|santa\s*fe/.test(m)) return ["Base", "SEL", "Limited", "Calligraphy"];
  if (/توسان|tucson/.test(m)) return ["SE", "SEL", "N Line", "Limited"];
  if (/سورنتو|sorento/.test(m)) return ["LX", "S", "EX", "SX", "X-Line"];
  if (/اسپورتیج|sportage/.test(m)) return ["LX", "EX", "SX", "X-Line"];
  if (/e کلاس|e-class|e\s*کلاس/.test(m)) return ["E200", "E300", "E350", "E450", "AMG E53"];
  if (/c کلاس|c-class|c\s*کلاس/.test(m)) return ["C180", "C200", "C300", "AMG C43", "AMG C63"];
  if (/s کلاس|s-class|s\s*کلاس/.test(m)) return ["S450", "S500", "S580", "Maybach", "AMG S63"];
  if (/glc/.test(m)) return ["GLC 200", "GLC 300", "GLC 43 AMG", "GLC 63 AMG"];
  if (/gle/.test(m)) return ["GLE 350", "GLE 450", "GLE 53 AMG", "GLE 63 AMG"];
  if (/x5/.test(m)) return ["xDrive40i", "xDrive50i", "M50i", "X5 M"];
  if (/x3/.test(m)) return ["sDrive30i", "xDrive30i", "M40i", "X3 M"];
  if (/سری ۵|series 5|5 series/.test(m)) return ["520i", "530i", "540i", "M550i", "M5"];
  if (/سری ۳|series 3|3 series/.test(m)) return ["320i", "330i", "340i", "M3"];
  if (/کایین|cayenne/.test(m)) return ["Base", "S", "GTS", "Turbo", "Turbo GT", "E-Hybrid"];
  if (/ماکان|macan/.test(m)) return ["Base", "S", "GTS", "Turbo"];
  if (/lx\b/.test(m)) return ["LX 570", "LX 600", "LX 600 F Sport", "LX 600 Ultra Luxury"];
  if (/gx\b/.test(m)) return ["GX 460", "GX 550", "GX 550 Overtrail"];
  if (/rx\b/.test(m)) return ["RX 350", "RX 350h", "RX 500h", "F Sport"];
  if (/رنج.?روور|range\s*rover/.test(m)) return ["SE", "HSE", "Autobiography", "SV", "First Edition"];
  if (/پاجرو|pajero/.test(m)) return ["GLS", "GLX", "Gold", "Full Option"];
  if (/موستانگ|mustang/.test(m)) return ["EcoBoost", "GT", "Mach 1", "Shelby GT500"];
  if (/تیگوان|tiguan/.test(m)) return ["Life", "Elegance", "R-Line"];
  // پیش‌فرض عمومی
  return ["Base", "Mid", "Full Option", "Sport", "Luxury"];
}

/** لیست تریم: اول از دیتابیس، اگر خالی بود از پیشنهادهای مدل */
function resolveTrimOptions(brand: string, model: string): string[] {
  if (!model) return [];
  try {
    const fromDb = getTrimsForModel(brand, model);
    if (fromDb && fromDb.length > 0) return fromDb;
  } catch {
    /* ignore */
  }
  return getTrimSuggestions(model);
}

/** تشخیص نوع بدنه از روی مدل */
function detectBodyType(model: string): string {
  const m = model.toLowerCase();
  if (/لندکروزر|پاترول|پرادو|پاجرو|هایلندر|highlander|x5|x6|x7|gle|gls|q7|q8|کایین|سورنتو|سانتافه|تاهو|یوکان|رکستون|رنج.?روور|دیفندر|دیسکاوری|lx\b|gx\b|گرند چروکی|فورچونر|هاوال|کولری|gv80|اسکالید|ناویگیتور|تلوراید|پالیسید/.test(m))
    return "suv";
  if (/راو|توسان|اسپورتیج|تیگوان|cx-5|cx-30|cx-9|ایکس.?تریل|قاشقای|cr-v|hr-v|کونا|سلتوس|تیگو|zs\b|hs\b|اوتلندر|asx|ایکس.?وی|فارستر|کپچر|۲۰۰۸|۳۰۰۸|تی.?راک|model y|مدل y/.test(m))
    return "crossover";
  if (/موستانگ|کامارو|چلنجر|z4|باکستر|۹۱۱|f-type|rc\b|lc\b/.test(m))
    return "coupe";
  if (/سیویک|گلف|پولو|سوئیفت|۵۰۰|کوپر|آسترا|یاریس|پیکانتو|کلیو/.test(m))
    return "hatchback";
  if (/هایلوکس|رنجر|d-max|ناوارا|سیلور/.test(m))
    return "pickup";
  if (/هایس|ون|برلینگو/.test(m))
    return "van";
  return "sedan";
}


/** انتخاب بسته امکانات بر اساس کلاس خودرو، تریم و سال */
function inferFeatures(opts: {
  brand: string;
  model: string;
  trim: string;
  year: number;
  bodyType: string;
  drive: string;
  fuel: string;
  isPremium: boolean;
  fromDb?: string[];
}): string[] {
  if (opts.fromDb && opts.fromDb.length > 0) {
    return Array.from(new Set(opts.fromDb));
  }

  const { year, isPremium, drive } = opts;
  const t = `${opts.trim} ${opts.model}`.toLowerCase();
  const isLuxuryTrim = /limited|luxury|premium|platinum|ultimate|calligraphy|signature|ultra|vxr|vxl|full\s*option|فول|grand touring|inspiration|overtrail|vip/.test(t);
  const isBaseTrim = /\b(base|le|gl|se|xe|entry|standard|sdrive18|a180|glb200|c180)\b|بدون|پایه/.test(t);
  const isSemiTrim = /نیمه\s*فول|mid|comfort|glx|xle|sel|sport/.test(t);

  let pack: string[];
  if (isLuxuryTrim || (isPremium && year >= 2020 && !isBaseTrim)) {
    pack = [...FEATURE_PACK_FULL];
  } else if (isSemiTrim || year >= 2016 || isPremium || !isBaseTrim) {
    pack = [...FEATURE_PACK_SEMI];
  } else {
    pack = [...FEATURE_PACK_SEMI];
  }

  // چهارچرخ فقط به فول/نیمه‌فول اضافه شود
  if (pack.length && ((drive || "").includes("چهار") || (drive || "").includes("دو دیفرانسیل"))) {
    if (!pack.includes("چهارچرخ‌محرک")) pack = [...pack, "چهارچرخ‌محرک"];
  }
  return pack;
}


/** پر کردن خودکار مشخصات فنی از دیتابیس برند/مدل */
function autoFillSpecs(brand: string, model: string, _bodyType: string, year: string, trim?: string): Partial<FormData> {
  const isPremium = PREMIUM_BRANDS.has(brand);
  const y = Number(onlyDigits(year)) || CURRENT_YEAR;
  const fromDb = getAutoFillFromDb(brand, model, trim, y);

  // اگر در دیتابیس نبود، حداقل نوع بدنه از مدل
  const bodyType = fromDb.bodyType || detectBodyType(model);

  // امکانات — انتخاب واقع‌بینانه بر اساس برند / تریم / سال / سوخت
  const features = inferFeatures({
    brand,
    model,
    trim: trim || fromDb.trim || "",
    year: y,
    bodyType,
    drive: fromDb.drive || "",
    fuel: fromDb.fuel || "",
    isPremium,
    fromDb: fromDb.features,
  });

  return {
    bodyType,
    engine: fromDb.engine || "",
    cylinders: fromDb.cylinders || "",
    hp: fromDb.hp || "",
    torque: fromDb.torque || "",
    fuel: fromDb.fuel || "",
    gear: fromDb.gear || "",
    drive: fromDb.drive || "",
    doors: fromDb.doors || "",
    seating: fromDb.seating || "",
    // اگر trim صریحاً داده شده (حتی خالی) همان را بگذار؛ خودکار پر نکن
    trim: trim !== undefined ? trim : (fromDb.trim || ""),
    features,
    regional: "خلیجی (GCC)",
  };
}

function PlateMini({
  name,
  color,
  accent,
  selected,
}: {
  name: string;
  color: string;
  accent: string;
  selected?: boolean;
}) {
  return (
    <div
      className="mx-auto w-full max-w-[140px] h-[52px] rounded-md overflow-hidden flex border-2 transition-colors"
      style={{ borderColor: selected ? color : "#1b1e24", direction: "ltr" }}
    >
      <div
        className="w-[42px] shrink-0 flex flex-col items-center text-white"
        style={{ background: color }}
      >
        <span className="text-[5px] font-bold mt-1 tracking-wide opacity-90">IRAN</span>
        <div className="flex-1 flex items-center justify-center">
          <span
            className="w-3.5 h-3.5 rounded-full border border-white/40"
            style={{ background: accent }}
          />
        </div>
        <span className="text-[8px] font-extrabold pb-0.5 leading-none">{name}</span>
      </div>
      <div className="flex-1 flex flex-col bg-white">
        <div className="flex-1 flex items-center justify-center text-[13px] font-bold tracking-widest border-b border-[#1b1e24] text-[#14171c]">
          ×××××
        </div>
        <div className="flex-1 flex items-center justify-center text-[11px] font-mono tracking-widest text-[#14171c]">
          ×××××
        </div>
      </div>
    </div>
  );
}

/** تبدیل آگهی ذخیره‌شده به فرم ویزارد (برای ویرایش) */
function listingToForm(l: MyListing): FormData {
  const descRaw = (l.description || "")
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .filter(
      (s) =>
        !s.startsWith("عنوان:") &&
        !s.startsWith("وضعیت بدنه:") &&
        !s.startsWith("قیمت:")
    )
    .join("\n");
  const currency = (l.priceCurrency as PriceCurrency) || "toman";
  const isNeg = currency === "negotiable" || !l.price;
  return {
    ...initialForm,
    zoneId: l.zoneId || "",
    plateType: l.plateType || "permanent",
    images: Array.isArray(l.images) ? l.images.filter(Boolean) : [],
    brand: l.brand || "",
    model: l.model || "",
    year: l.year ? toFa(l.year) : "",
    km: l.km != null ? String(l.km) : "",
    priceInput:
      isNeg || currency === "toman"
        ? isNeg
          ? ""
          : String(l.priceOriginal ?? l.price ?? "")
        : String(l.priceOriginal ?? ""),
    priceCurrency: isNeg ? "negotiable" : currency,
    price: isNeg ? "0" : String(l.price || 0),
    bodyType: l.bodyType || "",
    bodyCondition: l.bodyCondition || "",
    condition: readStoredCondition(l.condition),
    title: (l.title || "").trim(),
    fuel: l.fuel || "",
    gear: l.gear || "",
    color: l.color || "",
    trim: l.trim || "",
    city: l.cityLabel || "",
    address: l.address || "",
    plateLocation: l.zoneId === "other" ? l.plateNo || "" : "",
    description: descRaw,
    engine: l.engine || "",
    cylinders: l.cylinders || "",
    hp: l.hp || "",
    torque: l.torque || "",
    drive: l.drive || "",
    doors: l.doors || "",
    seating: l.seating || "",
    regional: l.regional || "خلیجی (GCC)",
    features: Array.isArray(l.features) ? l.features : [],
    chatEnabled:
      (l as { chatEnabled?: boolean }).chatEnabled === false ||
      l.whatsapp === false
        ? false
        : true,
  };
}

function NewListingWizardInner() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormData>(initialForm);
  const [dragImgIdx, setDragImgIdx] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [showPackages, setShowPackages] = useState(false);
  const [selectedPack, setSelectedPack] = useState<PublishPackId>("gold");
  const [customFeature, setCustomFeature] = useState("");
  const [rates, setRates] = useState<ExchangeRates>({
    usd: DEFAULT_RATES.usd,
    aed: DEFAULT_RATES.aed,
  });
  const [showRates, setShowRates] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState(0);
  const [descExpanded, setDescExpanded] = useState(false);
  const [featuresExpanded, setFeaturesExpanded] = useState(false);
  const [specsExpanded, setSpecsExpanded] = useState(false);
  const [cityFocused, setCityFocused] = useState(false);
  /** نمایشگاه‌دار بودن */
  const [isDealerPoster, setIsDealerPoster] = useState(false);
  /**
   * «بدون پلاک» فقط اگر شهر نمایشگاه داخل خود منطقه آزاد باشد
   * (ماشین بدون پلاک از منطقه آزاد خارج نمی‌شود)
   */
  const [canPostUnplated, setCanPostUnplated] = useState(false);
  /** شناسه آگهی در حالت ویرایش — برند/مدل/سال/منطقه قفل می‌شوند */
  const [editId, setEditId] = useState<string | null>(null);
  const [editLoaded, setEditLoaded] = useState(false);
  const [freeRemaining, setFreeRemaining] = useState(FREE_SILVER_LIMIT);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const previewScrollRef = useRef<HTMLDivElement>(null);
  const previewDragRef = useRef<{ x: number; left: number } | null>(null);
  /** درگ با لمس (موبایل): نگه داشتن عکس و کشیدن روی عکس دیگر */
  const [isCoarse, setIsCoarse] = useState(false);
  const [touchOver, setTouchOver] = useState<number | null>(null);
  const [touchPos, setTouchPos] = useState<{ x: number; y: number } | null>(null);
  const touchDrag = useRef<{
    timer: ReturnType<typeof setTimeout> | null;
    active: boolean;
    from: number;
    sx: number;
    sy: number;
  } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse)");
    const sync = () => setIsCoarse(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const block = (e: TouchEvent) => {
      if (touchDrag.current?.active) e.preventDefault();
    };
    document.addEventListener("touchmove", block, { passive: false });
    return () => document.removeEventListener("touchmove", block);
  }, []);

  const touchOverRef = useRef<number | null>(null);
  const moveImageRef = useRef<(from: number, to: number) => void>(() => {});

  const ghostRef = useRef<HTMLImageElement | null>(null);
  const lastPtrY = useRef(0);
  const lastPtrX = useRef(0);
  const rafRef = useRef<number | null>(null);

  const tileIdxAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const tile = el?.closest("[data-img-idx]") as HTMLElement | null;
    if (!tile) return null;
    const idx = Number(tile.dataset.imgIdx);
    return Number.isNaN(idx) ? null : idx;
  };

  /** اسکرول نرم خودکار نزدیک لبه‌های صفحه هنگام کشیدن */
  const autoScrollLoop = () => {
    if (!touchDrag.current?.active) {
      rafRef.current = null;
      return;
    }
    const y = lastPtrY.current;
    const over = tileIdxAt(lastPtrX.current, y);
    if (over !== touchOverRef.current) {
      touchOverRef.current = over;
      setTouchOver(over);
    }
    const vh = window.innerHeight;
    if (y < 110) window.scrollBy(0, -Math.min(14, (110 - y) / 5 + 2));
    else if (y > vh - 170) window.scrollBy(0, Math.min(14, (y - (vh - 170)) / 5 + 2));
    rafRef.current = requestAnimationFrame(autoScrollLoop);
  };

  /** موبایل: دستگیره زیر هر عکس (نه روی عکس) — بلافاصله با انگشت کشیده می‌شود */
  const onHandleDown = (e: React.PointerEvent<HTMLElement>, i: number) => {
    e.preventDefault();
    e.stopPropagation();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    touchDrag.current = { timer: null, active: true, from: i, sx: e.clientX, sy: e.clientY };
    touchOverRef.current = i;
    lastPtrY.current = e.clientY;
    setDragImgIdx(i);
    setTouchOver(i);
    setTouchPos({ x: e.clientX, y: e.clientY }); // فقط برای نمایش اولیه سایه
    try { navigator.vibrate?.(10); } catch { /* ignore */ }
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(autoScrollLoop);
  };

  const onHandleMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!touchDrag.current?.active) return;
    e.preventDefault();
    lastPtrY.current = e.clientY;
    lastPtrX.current = e.clientX;
    // حرکت سایه مستقیم روی DOM (بدون رندر مجدد) → نرم
    const g = ghostRef.current;
    if (g) g.style.transform = `translate3d(${e.clientX - 44}px, ${e.clientY - 80}px, 0) scale(1.04)`;
  };

  /** موبایل: درگ بلافاصله با لمس خود عکس شروع می‌شود */
  const onTilePointerDown = (e: React.PointerEvent<HTMLElement>, i: number) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const el = e.currentTarget;
    const pid = e.pointerId;
    lastPtrY.current = e.clientY;
    lastPtrX.current = e.clientX;
    touchDrag.current = { timer: null, active: true, from: i, sx: e.clientX, sy: e.clientY };
    touchOverRef.current = i;
    try { el.setPointerCapture(pid); } catch { /* ignore */ }
    setDragImgIdx(i);
    setTouchOver(i);
    setTouchPos({ x: e.clientX, y: e.clientY });
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(autoScrollLoop);
  };

  const onTilePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const st = touchDrag.current;
    if (!st) return;
    if (!st.active) {
      if (Math.hypot(e.clientX - st.sx, e.clientY - st.sy) > 10) {
        if (st.timer) clearTimeout(st.timer);
        touchDrag.current = null;
      }
      return;
    }
    onHandleMove(e);
  };

  const endHandleDrag = (commit: boolean) => {
    const st = touchDrag.current;
    if (!st) return;
    if (st.timer) clearTimeout(st.timer);
    const over = touchOverRef.current;
    if (commit && st.active && over !== null && over !== st.from) {
      moveImageRef.current(st.from, over);
    }
    touchDrag.current = null;
    touchOverRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setTouchOver(null);
    setTouchPos(null);
    setDragImgIdx(null);
  };
  const plateTypeRef = useRef<HTMLDivElement>(null);
  const accountPhone = resolvePosterPhone();
  const isEditMode = !!editId;
  const titleCodePoints = codePointLength(form.title);
  const titleTooShort =
    form.title.trim().length > 0 && form.title.trim().length < 5;
  const titleTooLong = titleCodePoints > LISTING_TITLE_MAX_CODE_POINTS;
  const descriptionCodePoints = codePointLength(form.description);
  const descriptionTooLong =
    descriptionCodePoints > LISTING_DESCRIPTION_MAX_CODE_POINTS;
  const colorCodePoints = codePointLength(form.color);
  const colorTooLong = colorCodePoints > LISTING_COLOR_MAX_CODE_POINTS;
  const conditionError =
    form.condition === "" ? "وضعیت خودرو را انتخاب کنید." : undefined;
  const freeAllowed = freeRemaining > 0;

  const zone = FREE_ZONES.find((z) => z.id === form.zoneId);

  const modelsForBrand = useMemo(() => {
    const b = BRAND_MODELS.find((x) => x.name === form.brand);
    return b?.models ?? [];
  }, [form.brand]);

  const set = useCallback(<K extends keyof FormData>(key: K, value: FormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  useEffect(() => {
    setRates(loadStoredRates());
  }, []);

  useEffect(() => {
    const dealer = getStoredDealer();
    let fromDealerPanel = false;
    try {
      fromDealerPanel =
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("from") === "dealer";
    } catch {
      /* ignore */
    }
    setIsDealerPoster(!!dealer || fromDealerPanel);
    if (dealer) {
      const { city } = resolveDealerLocation(dealer);
      const allowed = isFreeZoneCoreCity(city);
      setCanPostUnplated(allowed);
      // اگر قبلاً بدون پلاک انتخاب شده ولی مجاز نیست، به دائم برگردان
      if (!allowed) {
        setForm((prev) =>
          prev.plateType === "none" ? { ...prev, plateType: "permanent" } : prev
        );
      }
    } else {
      setCanPostUnplated(false);
      setForm((prev) =>
        prev.plateType === "none" ? { ...prev, plateType: "permanent" } : prev
      );
    }
  }, []);

  /** به‌روزرسانی سهمیه آگهی رایگان بر اساس شماره کاربر (نه نمایشگاه) */
  useEffect(() => {
    if (getStoredDealer()) {
      setFreeRemaining(FREE_SILVER_LIMIT);
      return;
    }
    const phone = resolvePosterPhone();
    const rem = remainingFreeListings(phone);
    setFreeRemaining(rem);
  }, [showPackages, done, selectedPack]);

  /**
   * حالت ویرایش فقط وقتی در URL پارامتر ?edit= باشد.
   * «ثبت آگهی جدید» (/panel/new بدون edit) هرگز نباید وارد حالت ویرایش شود.
   */
  useEffect(() => {
    if (editLoaded) return;

    let id = "";
    try {
      if (typeof window !== "undefined") {
        id = new URLSearchParams(window.location.search).get("edit")?.trim() || "";
      }
    } catch {
      id = "";
    }

    // ثبت جدید
    if (!id) {
      try {
        sessionStorage.removeItem("freezzle_edit_listing");
      } catch {
        /* ignore */
      }
      setEditId(null);
      setEditLoaded(true);
      return;
    }

    // ویرایش
    let listing: MyListing | null = null;
    try {
      listing = getMyListingById(id) || null;
    } catch {
      listing = null;
    }

    if (!listing) {
      try {
        const raw = sessionStorage.getItem("freezzle_edit_listing");
        if (raw) {
          const parsed = JSON.parse(raw) as MyListing;
          if (parsed?.id && String(parsed.id) === String(id)) {
            listing = parsed;
            // تلاش برای نسخه کامل‌تر از استور
            try {
              listing = getMyListingById(parsed.id) || parsed;
            } catch {
              listing = parsed;
            }
          }
        }
      } catch {
        /* ignore */
      }
    }

    try {
      if (listing) {
        setEditId(String(listing.id || id));
        setForm(listingToForm(listing));
        if (listing.publishPack) {
          setSelectedPack(listing.publishPack as PublishPackId);
        }
      } else {
        try {
          sessionStorage.removeItem("freezzle_edit_listing");
        } catch {
          /* ignore */
        }
        setEditId(null);
      }
    } catch (err) {
      console.error("edit load failed", err);
      setEditId(null);
    }
    setEditLoaded(true);
  }, [editLoaded]);

  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [step]);

  /** حداقل قیمت مجاز (تومان) — کمتر یا مساوی این مقدار → توافقی */
  const MIN_PRICE_TOMAN = 100_000_000;

  const toToman = useCallback(
    (amount: string, currency: PriceCurrency, r: ExchangeRates = rates): string => {
      if (currency === "negotiable") return "0";
      const n = Number(onlyDigits(amount));
      if (!n) return "";
      if (currency === "toman") return String(roundToman(n));
      if (currency === "usd") return String(roundToman(n * r.usd));
      return String(roundToman(n * r.aed));
    },
    [rates]
  );

  const setPriceInput = useCallback(
    (raw: string) => {
      const cleaned = onlyDigits(raw).slice(0, 12);
      setForm((prev) => {
        if (!cleaned) {
          return { ...prev, priceInput: "", price: "" };
        }
        const tomanStr = toToman(cleaned, prev.priceCurrency);
        return {
          ...prev,
          priceInput: cleaned,
          price: tomanStr,
        };
      });
    },
    [toToman]
  );

  /** بعد از ترک فیلد قیمت: صفر یا ≤ ۱۰۰ میلیون → توافقی */
  const commitPrice = useCallback(() => {
    setForm((prev) => {
      if (prev.priceCurrency === "negotiable") return prev;
      const cleaned = prev.priceInput;
      if (!cleaned || cleaned === "0") {
        return { ...prev, priceCurrency: "negotiable", priceInput: "", price: "0" };
      }
      const tomanStr = toToman(cleaned, prev.priceCurrency);
      const tomanNum = Number(tomanStr) || 0;
      if (tomanNum <= MIN_PRICE_TOMAN) {
        return { ...prev, priceCurrency: "negotiable", priceInput: "", price: "0" };
      }
      if (prev.price === tomanStr) return prev;
      return { ...prev, price: tomanStr };
    });
  }, [toToman]);

  const setPriceCurrency = useCallback(
    (currency: PriceCurrency) => {
      setForm((prev) => {
        if (currency === "negotiable") {
          return { ...prev, priceCurrency: currency, priceInput: "", price: "0" };
        }
        if (!prev.priceInput || prev.priceInput === "0") {
          return { ...prev, priceCurrency: currency, priceInput: "", price: "" };
        }
        const tomanStr = toToman(prev.priceInput, currency);
        const tomanNum = Number(tomanStr) || 0;
        // اگر معادل تومانی ≤ ۱۰۰ میلیون باشد → توافقی
        if (tomanNum <= MIN_PRICE_TOMAN) {
          return { ...prev, priceCurrency: "negotiable", priceInput: "", price: "0" };
        }
        return {
          ...prev,
          priceCurrency: currency,
          price: tomanStr,
        };
      });
    },
    [toToman]
  );

  useEffect(() => {
    setForm((prev) => {
      if (prev.priceCurrency === "negotiable") return prev;
      if (!prev.priceInput || prev.priceInput === "0") return prev;
      const tomanStr = toToman(prev.priceInput, prev.priceCurrency);
      const tomanNum = Number(tomanStr) || 0;
      // با تغییر نرخ ارز، اگر معادل ≤ ۱۰۰ میلیون شد → توافقی
      if (tomanNum <= MIN_PRICE_TOMAN) {
        return { ...prev, priceCurrency: "negotiable", priceInput: "", price: "0" };
      }
      if (prev.price === tomanStr) return prev;
      return { ...prev, price: tomanStr };
    });
  }, [rates, toToman]);

  /** وقتی برند / مدل / بدنه / سال عوض شد → پر کردن خودکار */
  const applyAutoFill = useCallback(
    (patch: Partial<FormData>) => {
      setForm((prev) => {
        const next = { ...prev, ...patch };
        const brand = patch.brand ?? prev.brand;
        const model = patch.model ?? prev.model;
        const bodyType = patch.bodyType ?? prev.bodyType;
        const year = patch.year ?? prev.year;
        const trim = patch.trim ?? prev.trim;
        if (brand && (patch.brand || patch.model || patch.bodyType || patch.year || patch.trim)) {
          const auto = autoFillSpecs(brand, model, bodyType, year, trim);
          // امکانات با تغییر برند / مدل / تریم به‌روز می‌شود (نه فقط سال)
          if (!(patch.brand || patch.model || patch.trim)) {
            const { features: _f, ...rest } = auto;
            return { ...next, ...rest };
          }
          return { ...next, ...auto };
        }
        return next;
      });
    },
    []
  );

  const setCityValue = useCallback((value: string) => set("city", value), [set]);
  const setBodyTypeValue = useCallback((value: string) => set("bodyType", value), [set]);

  /** فهرست‌های عمومی API — فقط برای گزینه‌های همین فرم؛ UUIDها ذخیره نمی‌شوند */
  const catalog = useWizardCatalog({
    values: { brand: form.brand, model: form.model, city: form.city, bodyType: form.bodyType },
    legacyBodyTypes: BODY_TYPES,
    zoneProvince: zone?.province ?? "",
    zoneName: zone?.name ?? "",
    isEditMode,
    applyAutoFill,
    setCity: setCityValue,
    setBodyType: setBodyTypeValue,
  });

  /** همان فیلدهای فرم که مپر P4-06.5 می‌خواند — بدون UUID و بدون slug. */
  const sellerServerForm = useMemo<SellerPreflightForm>(
    () => ({
      title: form.title,
      description: form.description,
      condition: form.condition,
      year: form.year,
      km: form.km,
      gear: form.gear,
      fuel: form.fuel,
      color: form.color,
      priceInput: form.priceInput,
      priceCurrency: form.priceCurrency,
    }),
    [
      form.title,
      form.description,
      form.condition,
      form.year,
      form.km,
      form.gear,
      form.fuel,
      form.color,
      form.priceInput,
      form.priceCurrency,
    ],
  );

  /** UUIDهایی که کاتالوگ سرور برای انتخاب‌های همین فرم داده است. */
  const sellerServerResolved = useMemo<SellerPreflightResolvedIds>(
    () => ({
      categoryId: catalog.selection.categoryId,
      makeId: catalog.selection.makeId,
      modelId: catalog.selection.modelId,
      bodyType: form.bodyType,
      bodyTypeId:
        catalog.resources.bodyTypes.data.find((bodyType) => bodyType.slug === form.bodyType)?.id ??
        null,
      cityId: catalog.selection.cityId,
    }),
    [
      form.bodyType,
      catalog.selection.categoryId,
      catalog.selection.makeId,
      catalog.selection.modelId,
      catalog.selection.cityId,
      catalog.resources.bodyTypes.data,
    ],
  );

  /**
   * پیش‌بررسی فروشنده (P4-06.6): فقط اعتبارسنجی خالص روی همان مپر P4-06.5.
   * هیچ درخواستی ارسال نمی‌شود و هیچ UUID یا slug ساخته نمی‌شود.
   */
  const sellerPreflight = useMemo(
    () => preflightSellerListing(sellerServerForm, sellerServerResolved),
    [sellerServerForm, sellerServerResolved],
  );

  /**
   * P4-06.7 — مسیر سرور فقط برای نشست کاربر عادی:
   * نه مهمان، نه مدیر، نه نمایشگاه و نه حالت ویرایش آگهی محلی.
   */
  const session = useSession();
  const sellerFlow = resolveSellerFlow({
    sessionStatus: session.status,
    role: session.user?.role ?? null,
    isEditMode,
    hasDealerSession: !!getStoredDealer(),
  });

  /**
   * P4-06.7.2 — پس از شروع گردش‌کار سرور، تصاویر قفل می‌شوند.
   * تنها شناسه پایدار موجود، ترتیب همان آرایه است؛ تغییر ترتیب/تعداد، اتصال
   * تصویرهای تأییدشده را جابه‌جا می‌کند. وضعیت در هر ورود به مرحله خوانده می‌شود.
   */
  const [serverImageLocked, setServerImageLocked] = useState(false);
  /**
   * P4-07.2 — the persisted workflow now decides two things for the whole
   * wizard: the image-selection lock and whether the legacy local publication
   * may run at all. It is re-read from storage on every step and on every
   * `freezzle-store` event, so a draft created while this step is open (or in
   * another tab) closes the local path immediately.
   */
  const [serverWorkflow, setServerWorkflow] = useState<SellerDraftWorkflowRecord | null>(null);
  /** P4-10.4.2-G — the confirmed «start a new listing» action is open. */
  const [discardingServerWorkflow, setDiscardingServerWorkflow] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  useEffect(() => {
    /**
     * P4-10.4.2-G — while no image index is bound to server media, the draft's
     * `imageCount` follows this wizard's selection, so adding or removing a
     * photo before the first upload never looks like lost media or a count
     * mismatch at the upload step. A bound index keeps the record as it is.
     */
    const syncLocalImageCount = () => {
      const stored = loadDraftWorkflow();
      if (!stored) return stored;
      const synced = withSellerDraftImageCount(
        stored,
        form.images.length,
        createDraftWorkflowContext(),
      );
      return synced.persisted ? synced.record : stored;
    };
    const refreshServerWorkflow = () => {
      const stored = syncLocalImageCount();
      setServerWorkflow(stored);
      setServerImageLocked(isImageSelectionLocked(stored));
    };
    refreshServerWorkflow();
    window.addEventListener("freezzle-store", refreshServerWorkflow);
    return () => window.removeEventListener("freezzle-store", refreshServerWorkflow);
  }, [step, session.status, session.verification, form.images.length]);

  const serverImagesLocked = () => isImageSelectionLocked(loadDraftWorkflow());

  /**
   * P4-10.4.2-G — starts a new listing: only this browser's link to the
   * stored draft is dropped. No request is made, the server draft and its media
   * are neither deleted nor archived, and the wizard's own form stays as it is.
   */
  const confirmDiscardServerWorkflow = () => {
    clearDraftWorkflow();
    setServerWorkflow(null);
    setServerImageLocked(false);
    setDiscardingServerWorkflow(false);
  };

  /**
   * P4-10.4.2-C — a server-eligible session publishes only through the backend,
   * whether or not it has already persisted a workflow record.
   */
  const serverFlowOnly = sellerFlow.mode === "SERVER";

  /** Enforced inside `submitListing` too; never in the view alone. */
  const localPublishGuard = resolveLocalPublication({
    flowMode: sellerFlow.mode,
    flowReason: sellerFlow.reason,
    workflow: serverWorkflow,
  });
  const localPublishBlocked = !localPublishGuard.allowed;
  /** The record survived a reload; the selected image bytes did not. */
  const serverImagesMissing =
    sellerFlow.mode === "SERVER" &&
    localImageRecoveryState(serverWorkflow, form.images.length) === "MISSING";

  /**
   * P4-07.2.1 — why the server flow is unavailable right now. `EXPIRED` is used
   * only when the backend actually rejected the session; an inconclusive check
   * stays `UNVERIFIED` and never claims expiry.
   */
  const sellerSessionState = resolveSellerSessionState({
    sessionStatus: session.status,
    sessionVerification: session.verification,
    role: session.user?.role ?? null,
    isEditMode,
    hasDealerSession: !!getStoredDealer(),
  });
  const sessionNotice =
    sellerSessionState === "EXPIRED"
      ? {
          key: "expired" as const,
          title: "نشست شما منقضی شده است",
          body: "پیش‌نویس سرور شما و شناسه تصاویر تأییدشده حفظ شده‌اند، اما تا ورود دوباره، ثبت محلی و همچنین بارگذاری یا ارسال در سرور انجام نمی‌شود. پس از ورود، وضعیت پیش‌نویس دوباره از سرور خوانده می‌شود.",
        }
      : sellerSessionState === "UNVERIFIED"
        ? {
            key: "unverified" as const,
            title: "وضعیت نشست تأیید نشد",
            body: "ارتباط با سرور برقرار نشد و وضعیت نشست شما قابل بررسی نبود؛ این به معنی انقضای نشست نیست. تا بررسی دوباره، ثبت محلی و اقدام‌های سرور انجام نمی‌شوند و هیچ درخواستی ارسال نمی‌شود. پیش‌نویس سرور شما دست‌نخورده می‌ماند.",
          }
        : sellerSessionState === "INITIALIZING"
          ? {
              key: "initializing" as const,
              title: "در حال بررسی وضعیت نشست",
              body: "تا پایان بررسی نشست، ثبت محلی و اقدام‌های سرور انجام نمی‌شوند. پیش‌نویس سرور شما دست‌نخورده می‌ماند.",
            }
          : null;

  /**
   * P4-10.4.2-F — receives the files the picker already validated (format,
   * size, per-listing count) and compresses them into the wizard's images.
   * Rejections and their messages belong to `SellerImageUploadField` now, so
   * no selected file is dropped without feedback.
   */
  const handleFiles = (files: File[]) => {
    if (files.length === 0) return;
    // Once a server workflow exists, adding/removing/reordering images would
    // re-point confirmed media links; the selection is frozen instead.
    if (serverImagesLocked()) return;
    files.forEach((file) => {
      compressImage(file)
        .then((dataUrl) => {
          setForm((prev) => {
            if (prev.images.length >= 12) return prev;
            return { ...prev, images: [...prev.images, dataUrl] };
          });
        })
        .catch(() => {
          // fallback اگر فشرده‌سازی شکست خورد
          const reader = new FileReader();
          reader.onload = () => {
            setForm((prev) => {
              if (prev.images.length >= 12) return prev;
              return { ...prev, images: [...prev.images, String(reader.result)] };
            });
          };
          reader.readAsDataURL(file);
        });
    });
  };

  const removeImage = (idx: number) => {
    if (serverImagesLocked()) return;
    setForm((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== idx),
    }));
  };

  /** تصویر idx را تصویر اصلی (اول) می‌کند */
  const setPrimaryImage = (idx: number) => {
    if (idx === 0) return;
    if (serverImagesLocked()) return;
    setForm((prev) => {
      const next = [...prev.images];
      const [item] = next.splice(idx, 1);
      next.unshift(item);
      return { ...prev, images: next };
    });
  };

  /** جابه‌جایی دو تصویر */
  const moveImage = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0) return;
    if (serverImagesLocked()) return;
    setForm((prev) => {
      if (to >= prev.images.length) return prev;
      const next = [...prev.images];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return { ...prev, images: next };
    });
  };

  moveImageRef.current = moveImage;

  const toggleFeature = (f: string) => {
    setForm((prev) => {
      const has = prev.features.includes(f);
      return {
        ...prev,
        features: has ? prev.features.filter((x) => x !== f) : [...prev.features, f],
      };
    });
  };

  const isValid = (s: number): boolean => {
    switch (s) {
      case 1:
        return !!form.zoneId;
      case 2:
        return form.images.length >= 1;
      case 3:
        return !!(
          form.brand &&
          form.model &&
          form.year &&
          form.fuel &&
          form.cylinders &&
          form.regional &&
          form.color &&
          form.condition !== ""
        );
      case 4:
        return !!(
          (form.priceCurrency === "negotiable" || form.price) &&
          form.km !== "" &&
          form.bodyCondition &&
          form.title.trim().length >= 5 &&
          form.title.trim().length <= LISTING_TITLE_MAX_CODE_POINTS &&
          form.condition !== "" &&
          form.city &&
          (form.zoneId !== "other" || form.plateLocation.trim())
        );
      case 5:
        return true;
      default:
        return true;
    }
  };

  const submitListing = async (packId: PublishPackId) => {
    // P4-07.2 — a started server workflow owns this submission. The record is
    // re-read from storage here (not from render state), so no absent,
    // uncertain or failed create can fall back to a second, local listing.
    const publishGuard = resolveLocalPublication({
      flowMode: sellerFlow.mode,
      flowReason: sellerFlow.reason,
      workflow: loadDraftWorkflow(),
    });
    if (!publishGuard.allowed) {
      setShowPackages(false);
      setPaymentError(
        publishGuard.reason === "server-flow-required"
          ? "ثبت محلی برای حساب کاربری شما بسته است؛ آگهی فقط از مسیر «ثبت در سرور» منتشر می‌شود."
          : publishGuard.reason === "server-create-in-progress"
            ? "ساخت پیش‌نویس در سرور آغاز شده است؛ برای جلوگیری از آگهی دوم، ثبت محلی انجام نمی‌شود. وضعیت پیش‌نویس را در کادر «ثبت در سرور» بررسی کنید."
            : "این فرم گردش‌کار ثبت در سرور دارد؛ برای جلوگیری از آگهی دوم، ثبت محلی انجام نمی‌شود. ادامه کار از کادر «ثبت در سرور» یا صفحه آگهی در پنل است.",
      );
      return;
    }
    setSubmitting(true);
    setPaymentError(null);
    try {
      const descParts = [
        form.title ? `عنوان: ${form.title}` : "",
        form.bodyCondition ? `وضعیت بدنه: ${form.bodyCondition}` : "",
        form.priceCurrency === "negotiable" ? "قیمت: توافقی" : "",
        form.description,
      ].filter(Boolean);
      const profile = getProfile();
      const pack = PUBLISH_PACKS.find((p) => p.id === packId);
      // موبایل همان کسی که آگهی را ثبت می‌کند (مدیر / کارمند / کاربر عادی)
      const sellerPhone = resolvePosterPhone();
      const nowIso = new Date().toISOString();
      // انتخاب‌های API اینجا به شکل قدیمی (نام/شناسه بدنه) ترجمه می‌شوند — هرگز UUID
      const legacyCatalog = catalog.legacyFields;

      // ========== ویرایش ==========
      // برند، مدل، سال و منطقه آزاد قفل‌اند و از form همان مقادیر اولیه می‌آیند.
      if (isEditMode && editId) {
        const existing = getMyListingById(editId);
        const updated = updateMyListing(editId, {
          title: form.title.trim(),
          // هویت خودرو — غیرقابل تغییر؛ از آگهی قبلی حفظ می‌شود
          brand: existing?.brand ?? legacyCatalog.brand,
          model: existing?.model ?? legacyCatalog.model,
          year: existing?.year ?? (Number(onlyDigits(form.year)) || 0),
          zoneId: existing?.zoneId ?? form.zoneId,
          // انتخاب صریح استان مقدم است؛ وگرنه مقدار قبلی آگهی دست‌نخورده می‌ماند.
          province: resolveEditProvince({
            provinceId: catalog.selection.provinceId,
            selectedProvince: legacyCatalog.province,
            existingProvince: existing?.province,
            fallbackProvince: legacyCatalog.province,
          }),
          cityLabel: legacyCatalog.cityLabel || existing?.cityLabel || zone?.name || "",
          price:
            form.priceCurrency === "negotiable"
              ? 0
              : Number(onlyDigits(form.price)) || 0,
          priceCurrency: form.priceCurrency,
          priceOriginal:
            form.priceCurrency === "negotiable" || !form.priceInput
              ? undefined
              : Number(onlyDigits(form.priceInput)) || undefined,
          km: Number(onlyDigits(form.km)) || 0,
          bodyType: legacyCatalog.bodyType || existing?.bodyType || detectBodyType(form.model),
          fuel: form.fuel,
          gear: form.gear,
          color: form.color,
          trim: form.trim || form.model,
          description: descParts.join("\n"),
          address: form.address,
          plateNo:
            (existing?.zoneId ?? form.zoneId) === "other"
              ? form.plateLocation.trim()
              : existing?.plateNo || zone?.name || "",
          plateType: form.plateType,
          chatEnabled: form.chatEnabled,
          images: form.images,
          engine: form.engine,
          cylinders: form.cylinders,
          hp: form.hp,
          torque: form.torque,
          drive: form.drive,
          doors: form.doors,
          seating: form.seating,
          regional: form.regional,
          features: form.features,
          bodyCondition: form.bodyCondition || undefined,
          condition: conditionForStorage(form.condition),
          // وضعیت و بسته انتشار دست‌نخورده می‌ماند
        });
        try {
          sessionStorage.removeItem("freezzle_edit_listing");
        } catch {
          /* ignore */
        }
        if (!updated) return;
        setShowPackages(false);
        setDone(true);
        return;
      }

      // نمایشگاه: فقط سهمیه اشتراک — هرگز درگاه پرداخت تکی کاربر عادی
      const dealerSession = getStoredDealer();
      if (dealerSession) {
        if (!isSubscriptionActive(dealerSession.subscription)) {
          setPaymentError(
            "اشتراک نمایشگاه فعال نیست. ابتدا از بخش اشتراک و پلن، اشتراک خود را فعال کنید."
          );
          return;
        }
        const activeCount = getMyListings().filter(
          (l) => l.status === "active" || l.status === "pending"
        ).length;
        const quota = canDealerPostListing(
          dealerSession.subscription,
          activeCount
        );
        if (!quota.ok) {
          setPaymentError(quota.reason || "سقف آگهی نمایشگاه پر شده است.");
          return;
        }
      } else if (packId === "silver" && canUseFreePack(sellerPhone || "")) {
        if (!sellerPhone || !/^09\d{9}$/.test(sellerPhone)) {
          setPaymentError("برای ثبت رایگان باید با شماره موبایل وارد شده باشید.");
          return;
        }
      }

      // نمایشگاه: ارتقا فقط با اعتبار اشتراک (بدون درگاه پرداخت تکی)
      let paidByCredit = false;
      let effectivePackId: PublishPackId = packId;
      if (dealerSession) {
        // ثبت از مودال نمایشگاه همیشه عادی است؛ ارتقا از پنل آگهی‌ها با اعتبار
        effectivePackId = "silver";
      }

      // نمایشگاه: هرگز isPaid نشود | کاربر عادی: پلن پولی یا استاندارد بعد از اتمام سهمیه
      const silverFree =
        packId === "silver" && !!sellerPhone && canUseFreePack(sellerPhone);
      const isPaid =
        !dealerSession &&
        !isDealerPoster &&
        !!pack &&
        pack.price > 0 &&
        !paidByCredit &&
        !silverFree;
      // پلن پولی: ابتدا آگهی pending ذخیره می‌شود، بعد پرداخت
      const saved = saveMyListing({
        title: form.title.trim(),
        brand: legacyCatalog.brand,
        model: legacyCatalog.model,
        year: Number(onlyDigits(form.year)) || 0,
        price: form.priceCurrency === "negotiable" ? 0 : Number(onlyDigits(form.price)) || 0,
        priceCurrency: form.priceCurrency,
        priceOriginal:
          form.priceCurrency === "negotiable" || !form.priceInput
            ? undefined
            : Number(onlyDigits(form.priceInput)) || undefined,
        km: Number(onlyDigits(form.km)) || 0,
        cityLabel: legacyCatalog.cityLabel || zone?.name || "",
        zoneId: form.zoneId,
        province: legacyCatalog.province,
        bodyType: legacyCatalog.bodyType || detectBodyType(form.model),
        fuel: form.fuel,
        gear: form.gear,
        color: form.color,
        trim: form.trim || form.model,
        description: descParts.join("\n"),
        phone: sellerPhone,
        mobile: sellerPhone,
        sellerName: profile.name || "",
        address: form.address,
        plateNo: form.zoneId === "other" ? form.plateLocation.trim() : zone?.name || "",
        plateType: form.plateType,
        chatEnabled: form.chatEnabled,
        images: form.images,
        // P4-10.4.2-C — a local save is only ever a draft.
        status: "draft",
        engine: form.engine,
        cylinders: form.cylinders,
        hp: form.hp,
        torque: form.torque,
        drive: form.drive,
        doors: form.doors,
        seating: form.seating,
        regional: form.regional,
        features: form.features,
        bodyCondition: form.bodyCondition || undefined,
        condition: conditionForStorage(form.condition),
        ...initialPackFields(dealerSession ? effectivePackId : packId),
        publishPackName: (dealerSession
          ? PUBLISH_PACKS.find((p) => p.id === effectivePackId)?.name
          : pack?.name),
        paymentStatus: isPaid ? "pending" : paidByCredit ? "paid" : "free",
        postedAt: nowIso,
      });
      if (!saved) {
        return;
      }

      // رایگان یا پرداخت با اعتبار اشتراک → تمام
      if (!isPaid || !pack) {
        setShowPackages(false);
        setDone(true);
        setFreeRemaining(remainingFreeListings(sellerPhone));
        return;
      }

      // نمایشگاه هرگز نباید به درگاه پرداخت تکی برود (محافظ نهایی)
      if (getStoredDealer() || isDealerPoster) {
        // P4-10.4.2-C — the legacy path never activates a local listing.
        updateMyListing(saved.id, { paymentStatus: "free" });
        setShowPackages(false);
        setDone(true);
        return;
      }

      // پولی → ساخت سفارش و هدایت به درگاه (فقط کاربر عادی)
      const order = createPaymentOrder({
        amount: pack.price,
        listingId: saved.id,
        packId: packId as "gold" | "diamond",
        packName: pack.name,
        phone: sellerPhone,
        description: `پلن ${pack.name} — ${saved.title || `${saved.brand} ${saved.model}`}`,
      });
      updateMyListing(saved.id, { paymentOrderId: order.id });

      const result = await initiatePayment(order.id);
      if (!result.ok || !result.redirectUrl) {
        setPaymentError(result.error || "خطا در اتصال به درگاه پرداخت. دوباره تلاش کنید.");
        return;
      }
      // ریدایرکت به درگاه (یا callback شبیه‌سازی‌شده)
      window.location.href = result.redirectUrl;
    } finally {
      setSubmitting(false);
    }
  };

  const scrollToTop = () => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  };

  const goNext = async () => {
    if (step === 4) {
      // اگر قیمت صفر یا ≤ ۱۰۰ میلیون باشد → توافقی، بعد برو مرحله بعد
      const cleaned = form.priceInput;
      const shouldNeg =
        form.priceCurrency !== "negotiable" &&
        (!cleaned ||
          cleaned === "0" ||
          Number(toToman(cleaned, form.priceCurrency) || 0) <= MIN_PRICE_TOMAN);

      if (shouldNeg) {
        setForm((prev) => ({
          ...prev,
          priceCurrency: "negotiable",
          priceInput: "",
          price: "0",
        }));
      }

      const otherValid =
        form.km !== "" &&
        !!form.bodyCondition &&
        form.title.trim().length >= 5 &&
        form.title.trim().length <= LISTING_TITLE_MAX_CODE_POINTS &&
        form.condition !== "" &&
        !!form.city &&
        (form.zoneId !== "other" || !!form.plateLocation.trim());

      if (!otherValid) return;
      if (!shouldNeg && form.priceCurrency !== "negotiable" && !form.price) return;

      setStep((s) => s + 1);
      return;
    }

    if (!isValid(step)) return;
    if (step === 5) {
      // P4-10.4.2-C — the session decides the path. The persisted record only
      // reports progress; its absence never re-opens local publication.
      const publishAction = resolveWizardPublishAction({
        flowMode: sellerFlow.mode,
        flowReason: sellerFlow.reason,
        workflow: loadDraftWorkflow(),
        isEditMode,
      });
      if (publishAction === "server") {
        // The server submit panel above the preview owns publication.
        scrollToTop();
        return;
      }
      if (publishAction === "blocked") return;
      // در ویرایش نیازی به انتخاب بسته انتشار نیست — مستقیم ذخیره
      if (publishAction === "legacy-edit-save") {
        void submitListing(selectedPack);
        return;
      }
      // نمایشگاه: مودال پلن اشتراک نمایشگاه (trial + پلن‌ها)
      setShowPackages(true);
      scrollToTop();
      return;
    }
    setStep((s) => s + 1);
  };

  const goPrev = () => {
    if (step <= 1) return;
    setStep((s) => s - 1);
  };


  if (done) {
    return (
      <div className="min-h-screen bg-[var(--paper)] flex flex-col" dir="rtl">
        <HeaderBar isEdit={isEditMode} />
        <div className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="w-full max-w-[380px] text-center">
            <div className="w-[64px] h-[64px] rounded-full bg-[var(--green-pale)] text-[var(--green)] flex items-center justify-center mx-auto mb-5">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="text-[20px] font-extrabold text-[var(--text)] mb-2">
              {isEditMode ? "تغییرات ذخیره شد" : "آگهی به صورت پیش‌نویس ذخیره شد"}
            </h2>
            <p className="text-[13.5px] text-[var(--muted)] leading-relaxed mb-8">
              {isEditMode
                ? "مشخصات قابل‌ویرایش آگهی به‌روز شد. برند، مدل، سال و منطقه آزاد مطابق قوانین قابل تغییر نیستند."
                : "این پیش‌نویس فقط روی همین دستگاه ذخیره شده و در سایت منتشر نمی‌شود. برای انتشار، آگهی را از مسیر ثبت در سرور ارسال کنید."}
            </p>
            <Link
              href={
                typeof window !== "undefined" && getStoredDealer()
                  ? "/panel/dealer"
                  : "/panel"
              }
              className="inline-flex items-center justify-center px-10 py-3.5 rounded-full bg-[var(--green)] text-white text-[14.5px] font-bold hover:bg-[var(--green-light)] shadow-sm transition-colors"
            >
              بازگشت به پنل
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--paper)] pb-28" dir="rtl">
      <HeaderBar isEdit={isEditMode} />

      {/* Stepper */}
      <div className="bg-[var(--card)] border-b border-[var(--line)] sticky top-[57px] z-20">
        <div className="max-w-[920px] mx-auto px-4 md:px-6 py-3.5 flex gap-1 overflow-x-auto scrollbar-hide max-sm:hidden">
          {STEP_LABELS.map((label, i) => {
            const n = i + 1;
            const doneStep = n < step;
            const current = n === step;
            return (
              <div key={label} className="flex items-center gap-2 shrink-0 pe-4 last:pe-0 max-sm:flex-1 max-sm:pe-0 max-sm:last:flex-none">
                <div
                  className={`w-[26px] h-[26px] rounded-full text-[12px] font-bold flex items-center justify-center shrink-0 border-[1.5px] transition-colors ${
                    doneStep
                      ? "bg-[var(--green)] border-[var(--green)] text-white"
                      : current
                        ? "bg-[var(--ink)] border-[var(--ink)] text-white"
                        : "bg-[var(--paper)] border-[var(--line)] text-[var(--muted)]"
                  }`}
                >
                  {doneStep ? "✓" : toFa(n)}
                </div>
                <span
                  className={`text-[12.5px] font-semibold whitespace-nowrap ${
                    current || doneStep ? "text-[var(--text)]" : "text-[var(--muted)]"
                  } max-sm:hidden`}
                >
                  {label}
                </span>
                {n < STEP_LABELS.length && (
                  <span className={`w-5 h-px bg-[var(--line)] ms-1 hidden sm:block max-sm:block max-sm:flex-1 max-sm:w-auto max-sm:mx-1 ${doneStep ? "max-sm:bg-[var(--green)]" : ""}`} />
                )}
              </div>
            );
          })}
        </div>
        <div className="sm:hidden px-4 pt-3 pb-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[13.5px] font-bold text-[var(--text)]">
              مرحله {toFa(step)} از {toFa(STEP_LABELS.length)}: {STEP_LABELS[step - 1]}
            </span>
            <span className="text-[12px] font-semibold text-[var(--muted)] tabular-nums">
              ٪{toFa(Math.round((step / STEP_LABELS.length) * 100))}
            </span>
          </div>
          <div
            className="h-1.5 w-full rounded-full bg-[var(--line)] overflow-hidden"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={STEP_LABELS.length}
            aria-valuenow={step}
          >
            <div
              className="h-full rounded-full bg-[var(--green)] transition-all duration-300 ease-out"
              style={{ width: `${(step / STEP_LABELS.length) * 100}%` }}
            />
          </div>
        </div>
      </div>

      <main className="max-w-[920px] mx-auto px-4 md:px-6 pt-7">
        {/* P4-07.2.1 — a persisted server workflow plus an unusable session. */}
        {serverWorkflow && sessionNotice && (
          <div
            role="status"
            data-seller-session-state={sessionNotice.key}
            className="mb-5 rounded-[12px] border border-[#e8c99a] bg-[#fbf6ee] px-4 py-3 text-[13px] leading-relaxed text-[#6b4e2e]"
          >
            <p className="font-bold">{sessionNotice.title}</p>
            <p className="mt-1">{sessionNotice.body}</p>
            {sessionNotice.key === "expired" && (
              <button
                type="button"
                onClick={() => setSignInOpen(true)}
                data-action="seller-sign-in"
                className="mt-2 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-[12.5px] font-bold"
              >
                ورود دوباره
              </button>
            )}
            {sessionNotice.key === "unverified" && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                data-action="seller-session-recheck"
                className="mt-2 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-[12.5px] font-bold"
              >
                بررسی دوباره نشست
              </button>
            )}
          </div>
        )}

        {/* P4-07.2 — the server draft survives, the browser's image selection does not. */}
        {serverImagesMissing && serverWorkflow?.serverListingId && (
          <div
            role="status"
            data-server-images-missing
            className="mb-5 flex flex-wrap items-center gap-2 rounded-[12px] border border-[#e8c99a] bg-[#fbf6ee] px-4 py-3 text-[13px] leading-relaxed text-[#6b4e2e]"
          >
            <p className="min-w-0 flex-1">
              پیش‌نویس این آگهی در سرور موجود است، اما تصاویر انتخاب‌شده در این مرورگر ذخیره نشده‌اند و فرم خالی است. هیچ تصویری بارگذاری نمی‌شود و شناسه‌های تأییدشده سرور دست‌نخورده می‌مانند؛ برای ادامه، آگهی را در پنل باز کنید.
            </p>
            <Link
              href={sellerListingDetailPath(serverWorkflow.serverListingId)}
              data-detail-link
              className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-[12.5px] font-bold"
            >
              باز کردن آگهی در پنل
            </Link>
          </div>
        )}

        {/* STEP 1 — مناطق آزاد */}
        {step === 1 && (
          <section className="animate-[fadein_0.2s_ease]">
            <div className="mb-5">
              <h2 className="text-[21px] font-extrabold text-[var(--text)]">
                منطقه آزاد پلاک خودرو را انتخاب کنید
              </h2>
              <p className="text-[13.5px] text-[var(--muted)] mt-1.5">
                {isEditMode
                  ? "منطقه آزاد پس از ثبت آگهی قابل تغییر نیست."
                  : "شهر یا منطقه‌ای که پلاک خودروی شما مربوط به آن است را مشخص کنید."}
              </p>
            </div>
            {isEditMode && (
              <div className="mb-4 rounded-xl border border-[var(--brass)]/25 bg-[var(--brass-pale)] px-4 py-3 text-[13px] text-[var(--text)] leading-7">
                <strong className="text-[var(--brass)]">ویرایش:</strong> منطقه آزاد، برند، مدل و سال ساخت قفل هستند و نمی‌توان آن‌ها را عوض کرد.
              </div>
            )}
            <div className="grid grid-cols-1 max-sm:grid-cols-2 max-sm:gap-2.5 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {FREE_ZONES.map((z) => {
                const selected = form.zoneId === z.id;
                return (
                  <button
                    key={z.id}
                    type="button"
                    disabled={isEditMode}
                    onClick={() => {
                      if (isEditMode) return;
                      const zoneChanged = z.id !== form.zoneId;
                      set("zoneId", z.id);
                      // با عوض شدن منطقه، شهر ریست می‌شود تا با لیست جدید هماهنگ بماند
                      if (zoneChanged) set("city", "");
                      setTimeout(() => {
                        plateTypeRef.current?.scrollIntoView({
                          behavior: "smooth",
                          block: "center",
                        });
                      }, 80);
                    }}
                    className={`relative bg-[var(--card)] rounded-2xl p-4 text-center border-[1.5px] transition-all ${
                      isEditMode
                        ? selected
                          ? "border-[var(--green)] opacity-90 cursor-not-allowed"
                          : "border-[var(--line)] opacity-40 cursor-not-allowed"
                        : selected
                          ? "border-[var(--green)] shadow-[0_0_0_3px_var(--green-pale)] hover:shadow-md max-sm:bg-[var(--green-pale)]"
                          : "border-[var(--line)] hover:border-[var(--brass-light)] hover:shadow-md"
                    }`}
                  >
                    <div
                      className={`absolute top-3 start-3 w-5 h-5 rounded-full border-[1.5px] flex items-center justify-center transition-colors max-sm:hidden ${
                        selected
                          ? "bg-[var(--green)] border-[var(--green)]"
                          : "bg-white border-[var(--line)]"
                      }`}
                    >
                      {selected && (
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3">
                          <path d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </div>
                    {z.id === "other" ? (
                      <div
                        className="mx-auto w-full max-w-[140px] h-[52px] rounded-md overflow-hidden flex border-2"
                        style={{ borderColor: selected ? z.color : "#1b1e24", direction: "ltr" }}
                      >
                        <div
                          className="w-[42px] shrink-0 flex flex-col items-center justify-center text-white gap-0.5"
                          style={{ background: z.color }}
                        >
                          <span className="text-[5px] font-bold tracking-wide opacity-90">IRAN</span>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-90">
                            <circle cx="12" cy="12" r="9" />
                            <path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18" />
                          </svg>
                        </div>
                        <div className="flex-1 flex flex-col bg-white">
                          <div className="flex-1 flex items-center justify-center text-[11px] font-bold tracking-wide text-[#14171c]">OTHER</div>
                          <div className="flex-1 flex items-center justify-center text-[9px] font-medium tracking-wide text-[#6b7280] border-t border-[#1b1e24]">Free Zones</div>
                        </div>
                      </div>
                    ) : (
                      <PlateMini name={z.nameEn} color={z.color} accent={z.accent} selected={selected} />
                    )}
                    <div className="mt-3 font-bold text-[14.5px] text-[var(--text)]">{z.name}</div>
                    <div className="text-[12px] text-[var(--muted)] mt-0.5 font-medium">{z.province}</div>
                  </button>
                );
              })}
            </div>

            {/* نوع پلاک — دائم / موقت / فاقد (فقط نمایشگاه) */}
            {form.zoneId && (
              <div className="mt-7" ref={plateTypeRef}>
                <h3 className="text-[15px] font-bold text-[var(--text)] mb-3">نوع پلاک</h3>
                <div
                  className={`grid gap-3 max-w-xl ${
                    canPostUnplated
                      ? "grid-cols-1 sm:grid-cols-3"
                      : "grid-cols-2 max-w-md"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => set("plateType", "permanent")}
                    className={`relative flex items-center justify-center gap-2 rounded-xl border-[1.5px] py-3.5 px-4 text-[14px] font-bold transition-all ${
                      form.plateType === "permanent"
                        ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green-text)] shadow-[0_0_0_3px_var(--green-pale)]"
                        : "border-[var(--line)] bg-[var(--card)] text-[var(--text)] hover:border-[var(--brass-light)]"
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        form.plateType === "permanent"
                          ? "border-[var(--green)] bg-[var(--green)]"
                          : "border-[var(--line)] bg-white"
                      }`}
                    >
                      {form.plateType === "permanent" && (
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3">
                          <path d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </span>
                    پلاک دائم
                  </button>
                  <button
                    type="button"
                    onClick={() => set("plateType", "temporary")}
                    className={`relative flex items-center justify-center gap-2 rounded-xl border-[1.5px] py-3.5 px-4 text-[14px] font-bold transition-all ${
                      form.plateType === "temporary"
                        ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green-text)] shadow-[0_0_0_3px_var(--green-pale)]"
                        : "border-[var(--line)] bg-[var(--card)] text-[var(--text)] hover:border-[var(--brass-light)]"
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        form.plateType === "temporary"
                          ? "border-[var(--green)] bg-[var(--green)]"
                          : "border-[var(--line)] bg-white"
                      }`}
                    >
                      {form.plateType === "temporary" && (
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3">
                          <path d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </span>
                    پلاک موقت
                  </button>
                  {canPostUnplated ? (
                    <button
                      type="button"
                      onClick={() => set("plateType", "none")}
                      className={`relative flex items-center justify-center gap-2 rounded-xl border-[1.5px] py-3.5 px-4 text-[14px] font-bold transition-all ${
                        form.plateType === "none"
                          ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green-text)] shadow-[0_0_0_3px_var(--green-pale)]"
                          : "border-[var(--line)] bg-[var(--card)] text-[var(--text)] hover:border-[var(--brass-light)]"
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          form.plateType === "none"
                            ? "border-[var(--green)] bg-[var(--green)]"
                            : "border-[var(--line)] bg-white"
                        }`}
                      >
                        {form.plateType === "none" && (
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3">
                            <path d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </span>
                      بدون پلاک
                    </button>
                  ) : null}
                </div>
                <p className="text-[12.5px] text-[var(--muted)] mt-2.5">
                  {canPostUnplated
                    ? "نمایشگاه‌های داخل منطقه آزاد می‌توانند پلاک دائم، موقت یا بدون پلاک ثبت کنند."
                    : isDealerPoster
                    ? "گزینه بدون پلاک فقط برای نمایشگاه‌های داخل خود منطقه آزاد فعال است."
                    : "در مناطق آزاد، خودروها می‌توانند پلاک دائم یا پلاک موقت داشته باشند."}
                </p>
              </div>
            )}
          </section>
        )}

        {/* STEP 2 — تصاویر */}
        {step === 2 && (
          <section className="animate-[fadein_0.2s_ease]">
            <div className="mb-5">
              <h2 className="text-[21px] font-extrabold text-[var(--text)]">تصاویر خودرو</h2>
              <p className="text-[13.5px] text-[var(--muted)] mt-1.5">
                حداقل ۱ و حداکثر ۱۲ عکس. اولین عکس به‌عنوان تصویر اصلی آگهی نمایش داده می‌شود.
              </p>
              {serverImageLocked && (
                <div
                  role="status"
                  data-images-locked
                  className="mt-3 rounded-lg border border-[#e8c99a] bg-[#fbf6ee] px-3 py-2 text-[12.5px] text-[#6b4e2e]"
                >
                  <p>
                    گردش‌کار سرور برای این آگهی آغاز شده است؛ برای حفظ ارتباط تصاویر با پیش‌نویس،
                    ترتیب و تعداد تصاویر قابل تغییر نیست. پیش‌نویس و تصاویر سرور با «شروع آگهی جدید»
                    حذف نمی‌شوند و از پنل قابل مدیریت می‌مانند.
                  </p>
                  {discardingServerWorkflow ? (
                    <div role="alertdialog" aria-label="تأیید شروع آگهی جدید" className="mt-2">
                      <p data-discard-confirm-note>
                        با شروع آگهی جدید، فقط ارتباط این مرورگر با پیش‌نویس سرور قطع می‌شود؛ نه پیش‌نویس و
                        نه تصاویر سرور حذف یا بایگانی نمی‌شوند و از پنل قابل مدیریت می‌مانند.
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-action="discard-workflow-confirm"
                          onClick={confirmDiscardServerWorkflow}
                          className="rounded-lg bg-[var(--red-text)] px-3 py-1.5 text-[12px] font-bold text-white"
                        >
                          بله، آگهی جدید شروع شود
                        </button>
                        <button
                          type="button"
                          data-action="discard-workflow-cancel"
                          onClick={() => setDiscardingServerWorkflow(false)}
                          className="rounded-lg border border-[#6b4e2e] bg-white px-3 py-1.5 text-[12px] font-bold text-[#6b4e2e]"
                        >
                          انصراف
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-action="discard-workflow"
                      onClick={() => setDiscardingServerWorkflow(true)}
                      className="mt-2 rounded-lg border border-[#6b4e2e] bg-white px-3 py-1.5 text-[12px] font-bold text-[#6b4e2e]"
                    >
                      شروع آگهی جدید
                    </button>
                  )}
                </div>
              )}
            </div>
            <SellerImageUploadField
              imageCount={form.images.length}
              onFiles={handleFiles}
              disabled={serverImageLocked}
            />
            {form.images.length > 1 && (
              <p className="md:hidden mt-3 text-[12.5px] text-[var(--muted)] text-center">
                برای جابه‌جایی، روی عکس انگشت را نگه دارید، سپس روی عکس دیگر بکشید و رها کنید.
              </p>
            )}
            {touchPos && dragImgIdx !== null && form.images[dragImgIdx] && typeof document !== "undefined" &&
              createPortal(
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  ref={ghostRef}
                  src={form.images[dragImgIdx]}
                  alt=""
                  className="fixed left-0 top-0 pointer-events-none z-[10000] w-[88px] h-[66px] object-cover rounded-xl shadow-[0_10px_28px_rgba(0,0,0,0.35)] opacity-90"
                  style={{
                    transform: `translate3d(${touchPos.x - 44}px, ${touchPos.y - 80}px, 0) scale(1.04)`,
                    willChange: "transform",
                  }}
                />,
                document.body
              )}
            {form.images.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 mt-4">
                {form.images.map((src, i) => (
                  <div
                    key={`${i}-${src.slice(0, 32)}`}
                    data-img-idx={i}
                    draggable={!isCoarse}
                    onContextMenu={(e) => { if (isCoarse) e.preventDefault(); }}
                    onDragStart={() => setDragImgIdx(i)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragImgIdx !== null) moveImage(dragImgIdx, i);
                      setDragImgIdx(null);
                    }}
                    onDragEnd={() => setDragImgIdx(null)}
                    onPointerDown={(e) => { if (isCoarse && form.images.length > 1) onTilePointerDown(e, i); }}
                    onPointerMove={(e) => { if (isCoarse) onTilePointerMove(e); }}
                    onPointerUp={() => { if (isCoarse) endHandleDrag(true); }}
                    onPointerCancel={() => { if (isCoarse) endHandleDrag(false); }}
                    className="group relative flex flex-col select-none [-webkit-touch-callout:none] max-md:[touch-action:none]"
                  >
                    <div
                      className={`relative aspect-[4/3] rounded-xl overflow-hidden border bg-[var(--paper)] cursor-grab active:cursor-grabbing transition-all duration-200 max-md:duration-75 ${
                        dragImgIdx === i
                          ? "border-[var(--green)] opacity-60 scale-[0.97]"
                          : touchOver === i
                            ? "border-[var(--green)] ring-2 ring-[var(--green)]/40 scale-[1.03]"
                            : "border-[var(--line)]"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="" className="w-full h-full object-cover pointer-events-none" />
                      {i === 0 && (
                        <span className="absolute top-1.5 end-1.5 bg-[var(--brass)] text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                          تصویر اصلی
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => removeImage(i)}
                        className="absolute top-1.5 start-1.5 w-[22px] h-[22px] rounded-full bg-black/65 text-white items-center justify-center hover:bg-[var(--red-text)] hidden group-hover:flex max-md:flex max-md:w-[18px] max-md:h-[18px]"
                        aria-label="حذف"
                      >
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="max-md:w-[8px] max-md:h-[8px]">
                          <path d="M6 6l12 12M18 6L6 18" />
                        </svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* STEP 3 — مشخصات + فنی + امکانات */}
        {step === 3 && (
          <section className="animate-[fadein_0.2s_ease] space-y-8">
            <div>
              <h2 className="text-[21px] font-extrabold text-[var(--text)]">مشخصات خودرو</h2>
              <p className="text-[13.5px] text-[var(--muted)] mt-1.5">
                {isEditMode
                  ? "برند، مدل و سال ساخت قفل‌اند. بقیه مشخصات را می‌توانید ویرایش کنید."
                  : "برند و مدل را انتخاب کنید تا بقیه مشخصات به‌صورت خودکار پر شوند. در صورت نیاز ویرایش کنید."}
              </p>
            </div>

            {/* فیلدهای اصلی که کاربر پر می‌کند */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="برند" required>
                <SelectOrCustom
                  value={form.brand}
                  options={pickCatalogOptions(
                    catalog.resources.makes.status,
                    catalog.options.makes,
                    BRAND_MODELS.map((b) => b.name),
                  )}
                  placeholder="انتخاب برند"
                  inputPlaceholder="نام برند را بنویسید..."
                  searchable
                  maxLength={20}
                  disabled={isEditMode}
                  onChange={(brand) => catalog.handlers.selectMake(brand)}
                />
                <CatalogPickerStatus
                  count={catalog.resources.makes.data.length}
                  status={catalog.resources.makes.status}
                  onRetry={catalog.resources.makes.retry}
                  emptyText="برندی در کاتالوگ سرور ثبت نشده است؛ می‌توانید نام را دستی بنویسید."
                />
                {catalog.legacy.make && <LegacyCatalogHint value={form.brand} />}
              </Field>
              <Field label="مدل" required>
                <SelectOrCustom
                  value={form.model}
                  options={pickCatalogOptions(
                    catalog.resources.models.status,
                    catalog.options.models,
                    modelsForBrand,
                  )}
                  disabled={isEditMode || !form.brand || catalog.resources.models.status === "loading"}
                  placeholder={form.brand ? "انتخاب مدل" : "ابتدا برند را انتخاب کنید"}
                  inputPlaceholder="نام مدل را بنویسید..."
                  searchable
                  maxLength={20}
                  onChange={(model) => catalog.handlers.selectModel(model)}
                />
                <CatalogPickerStatus
                  count={catalog.resources.models.data.length}
                  status={catalog.resources.models.status}
                  onRetry={catalog.resources.models.retry}
                  emptyText="مدلی برای این برند در سرور ثبت نشده است؛ می‌توانید نام را دستی بنویسید."
                />
                {catalog.legacy.model && <LegacyCatalogHint value={form.model} />}
              </Field>
              <Field label="تریم">
                <SelectOrCustom
                  value={form.trim}
                  options={resolveTrimOptions(form.brand, form.model)}
                  disabled={!form.model}
                  placeholder={form.model ? "انتخاب تریم" : "ابتدا مدل را انتخاب کنید"}
                  inputPlaceholder="نام تریم را بنویسید..."
                  searchable
                  maxLength={20}
                  onChange={(trim) => applyAutoFill({ trim })}
                />
              </Field>
              <Field label="سال ساخت" required>
                <SelectOrCustom
                  value={form.year}
                  options={Array.from({ length: 31 }, (_, i) => toFa(MAX_YEAR - i))}
                  placeholder="سال ساخت"
                  inputPlaceholder="سال را بنویسید..."
                  disabled={isEditMode}
                  onChange={(year) => {
                    if (isEditMode) return;
                    applyAutoFill({ year });
                  }}
                />
              </Field>
              <Field label="وضعیت خودرو" required>
                <ConditionSelector
                  value={form.condition}
                  onChange={(condition) => set("condition", condition)}
                  error={conditionError}
                  errorCode="REQUIRED"
                />
              </Field>
              <Field label="نوع سوخت" required>
                <SelectOrCustom
                  value={form.fuel}
                  options={["بنزین", "هیبرید", "پلاگین هیبرید", "دیزل", "برقی"]}
                  placeholder="انتخاب کنید"
                  inputPlaceholder="نوع سوخت را بنویسید..."
                  maxLength={20}
                  onChange={(fuel) => set("fuel", fuel)}
                />
              </Field>
              <Field label="تعداد سیلندر" required>
                <SelectOrCustom
                  value={form.cylinders}
                  options={getCylinderOptions(form.brand, form.model)}
                  placeholder="انتخاب کنید"
                  inputPlaceholder="تعداد سیلندر را بنویسید..."
                  maxLength={10}
                  onChange={(cylinders) => set("cylinders", cylinders)}
                />
              </Field>
              <Field label="استاندارد منطقه‌ای" required>
                <SelectOrCustom
                  value={form.regional}
                  options={[...REGIONAL_SPECS]}
                  placeholder="استاندارد منطقه‌ای"
                  inputPlaceholder="بنویسید..."
                  forceDown
                  onChange={(regional) => set("regional", regional)}
                />
              </Field>
              <Field label="رنگ بدنه" required>
                <SelectOrCustom
                  value={form.color}
                  options={[...COLORS]}
                  placeholder="رنگ را انتخاب کنید"
                  inputPlaceholder="رنگ را بنویسید..."
                  showColor
                  maxLength={LISTING_COLOR_MAX_CODE_POINTS}
                  forceDown
                  onChange={(color) => set("color", color)}
                />
                <div className="flex justify-end mt-1">
                  <span
                    className={`text-[11.5px] tabular-nums ${
                      colorTooLong
                        ? "text-[var(--red-text)] font-semibold"
                        : "text-[var(--muted)]"
                    }`}
                  >
                    {toFa(colorCodePoints)} / {toFa(LISTING_COLOR_MAX_CODE_POINTS)}
                  </span>
                </div>
              </Field>
            </div>

            {/* مشخصات فنی — همان استایل فیلدهای بالا */}
            <div>
              <h3 className="text-[18px] font-extrabold text-[var(--text)]">
                مشخصات فنی{" "}
                <span className="text-[14px] font-semibold text-[var(--muted)]">(اختیاری)</span>
              </h3>
              <p className="text-[12.5px] text-[var(--green-text)] font-medium mt-1 mb-4">
                به‌صورت خودکار پر می‌شود — قابل ویرایش
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field label="حجم موتور">
                  <SelectOrCustom
                    value={form.engine}
                    options={
                      getEngineOptions(form.brand, form.model).length > 0
                        ? getEngineOptions(form.brand, form.model)
                        : ["۱.۰ لیتر", "۱.۵ لیتر توربو", "۲.۰ لیتر توربو", "۲.۵ لیتر", "۳.۰ لیتر توربو", "۳.۵ لیتر V6", "۴.۰ لیتر V8", "برقی"]
                    }
                    placeholder="انتخاب کنید"
                    inputPlaceholder="مثلاً ۲.۰ لیتر توربو"
                    maxLength={20}
                    onChange={(engine) => {
                      const cyl = inferCylindersFromEngine(engine);
                      setForm((prev) => ({
                        ...prev,
                        engine,
                        ...(cyl ? { cylinders: cyl } : {}),
                      }));
                    }}
                  />
                </Field>
                <Field label="گیربکس">
                  <SelectOrCustom
                    value={form.gear}
                    options={["اتوماتیک", "اتوماتیک دوکلاچه", "دستی", "CVT"]}
                    placeholder="انتخاب کنید"
                    inputPlaceholder="نوع گیربکس را بنویسید..."
                    maxLength={20}
                    onChange={(gear) => set("gear", gear)}
                  />
                </Field>
                <Field label="قدرت موتور">
                  <input
                    value={form.hp}
                    onChange={(e) => set("hp", onlyDigits(e.target.value).slice(0, 4))}
                    placeholder="مثلاً ۲۵۵"
                    dir="ltr"
                    inputMode="numeric"
                    maxLength={4}
                    className={inputCls}
                  />
                </Field>
                <Field label="سیستم رانش">
                  <SelectOrCustom
                    value={form.drive}
                    options={["جلو", "عقب", "چهارچرخ‌محرک", "دو دیفرانسیل"]}
                    placeholder="انتخاب کنید"
                    inputPlaceholder="سیستم رانش را بنویسید..."
                    maxLength={20}
                    onChange={(drive) => set("drive", drive)}
                  />
                </Field>
                <Field label="گشتاور">
                  <input
                    value={form.torque}
                    onChange={(e) => set("torque", onlyDigits(e.target.value).slice(0, 4))}
                    placeholder="مثلاً ۳۷۰"
                    dir="ltr"
                    inputMode="numeric"
                    maxLength={4}
                    className={inputCls}
                  />
                </Field>
                <Field label="تعداد در">
                  <SelectOrCustom
                    value={form.doors}
                    options={["۲", "۳", "۴", "۵"]}
                    placeholder="تعداد در"
                    inputPlaceholder="بنویسید..."
                    onChange={(doors) => set("doors", doors)}
                  />
                </Field>
                <Field label="ظرفیت سرنشین">
                  <SelectOrCustom
                    value={form.seating}
                    options={["۲", "۴", "۵", "۶", "۷", "۸", "۹"]}
                    placeholder="ظرفیت سرنشین"
                    inputPlaceholder="بنویسید..."
                    onChange={(seating) => set("seating", seating)}
                  />
                </Field>
                <Field label="نوع بدنه">
                  <SelectOrCustom
                    value={catalog.bodyTypeDisplay.label}
                    options={pickCatalogOptions(
                      catalog.resources.bodyTypes.status,
                      catalog.options.bodyTypes,
                      BODY_TYPES.map((b) => b.label),
                    )}
                    placeholder="نوع بدنه"
                    inputPlaceholder="بنویسید..."
                    disabled={catalog.resources.bodyTypes.status === "loading"}
                    onChange={(label) => catalog.handlers.selectBodyType(label)}
                  />
                  <CatalogPickerStatus
                    count={catalog.resources.bodyTypes.data.length}
                    status={catalog.resources.bodyTypes.status}
                    onRetry={catalog.resources.bodyTypes.retry}
                    emptyText="نوع بدنه‌ای برای این دسته ثبت نشده است؛ می‌توانید دستی بنویسید."
                  />
                  {catalog.legacy.bodyType && (
                    <LegacyCatalogHint value={catalog.bodyTypeDisplay.label} />
                  )}
                </Field>
              </div>
            </div>

            {/* امکانات */}
            <div>
              <div className="mb-1">
                <h3 className="text-[18px] font-extrabold text-[var(--text)]">
                  امکانات{" "}
                  <span className="text-[14px] font-semibold text-[var(--muted)]">(اختیاری)</span>
                </h3>
                <p className="text-[12.5px] text-[var(--green-text)] font-medium mt-1">
                  به‌صورت خودکار پر می‌شود — قابل ویرایش
                </p>
                <p className="text-[12.5px] text-[var(--muted)] mt-1">
                  نیمه‌فول یا فول را بزنید، یا هر مورد را جدا انتخاب کنید — دوباره بزنید تا برداشته شود
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 mt-4">
                {([
                  { id: "semi" as const, label: "نیمه‌فول", desc: `${toFa(FEATURE_PACK_SEMI.length)} مورد رایج`, features: FEATURE_PACK_SEMI },
                  { id: "full" as const, label: "فول آپشن", desc: `${toFa(FEATURE_PACK_FULL.length)} مورد کامل`, features: FEATURE_PACK_FULL },
                ]).map((pack) => {
                  const active = detectFeaturePack(form.features) === pack.id;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          features: active ? [] : [...pack.features],
                        }))
                      }
                      className={`text-right rounded-2xl border px-4 py-3.5 transition-all ${
                        active
                          ? "border-[var(--green)] bg-[var(--green-pale)] shadow-sm"
                          : "border-[var(--line)] bg-white hover:border-[var(--muted)]"
                      }`}
                    >
                      <div className={`text-[14.5px] font-extrabold ${active ? "text-[var(--green)]" : "text-[var(--text)]"}`}>
                        {pack.label}
                      </div>
                      <div className="text-[12px] text-[var(--muted)] mt-1">{pack.desc}</div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-2 mt-4">
                {ALL_FEATURES.map((f) => {
                  const active = form.features.includes(f);
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => toggleFeature(f)}
                      className={`px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                        active
                          ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                          : "border-[var(--line)] bg-white hover:border-[var(--muted)] text-[var(--text)]"
                      }`}
                    >
                      {f}
                    </button>
                  );
                })}
              </div>

              {/* نوشتن دستی */}
              <div className="flex gap-2 mt-4">
                <input
                  value={customFeature}
                  onChange={(e) => setCustomFeature(e.target.value.slice(0, 30))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const v = customFeature.trim().slice(0, 30);
                      if (!v) return;
                      setForm((p) =>
                        p.features.includes(v)
                          ? p
                          : { ...p, features: [...p.features, v] }
                      );
                      setCustomFeature("");
                    }
                  }}
                  placeholder="امکانات دیگر را بنویسید..."
                  maxLength={30}
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={() => {
                    const v = customFeature.trim();
                    if (!v) return;
                    setForm((p) =>
                      p.features.includes(v)
                        ? p
                        : { ...p, features: [...p.features, v] }
                    );
                    setCustomFeature("");
                  }}
                  className="shrink-0 px-4 rounded-[10px] bg-[var(--green)] text-white text-[13px] font-bold hover:bg-[var(--green-light)]"
                >
                  افزودن
                </button>
              </div>

              {form.features.some((f) => !ALL_FEATURES.includes(f)) && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {form.features
                    .filter((f) => !ALL_FEATURES.includes(f))
                    .map((f) => (
                      <span
                        key={f}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--green-pale)] border border-[var(--green)]/30 text-[12px] text-[var(--green)] font-semibold"
                      >
                        {f}
                        <button
                          type="button"
                          onClick={() => toggleFeature(f)}
                          className="text-[var(--muted)] hover:text-[var(--red-text)] text-[14px] leading-none"
                          aria-label="حذف"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* STEP 4 — جزئیات آگهی */}
        {step === 4 && (
          <section className="animate-[fadein_0.2s_ease] space-y-6 step4-labels">
            <div>
              <h2 className="text-[21px] font-extrabold text-[var(--text)]">جزئیات آگهی</h2>
              <p className="text-[13.5px] text-[var(--muted)] mt-1.5">
                قیمت، کارکرد، وضعیت و متن آگهی را وارد کنید.
              </p>
            </div>

            <Field label="عنوان آگهی" required>
              <input
                value={form.title}
                onChange={(e) => set("title", toFa(e.target.value))}
                placeholder="مثلاً لندکروزر GXR ۲۰۲۳ صفر"
                data-max-code-points={LISTING_TITLE_MAX_CODE_POINTS}
                className={`${inputCls} text-right placeholder:text-right ${
                  titleTooShort || titleTooLong
                    ? "border-[var(--red-text)] focus:border-[var(--red-text)]"
                    : ""
                }`}
              />
              <div className="flex items-center justify-between mt-1 gap-2">
                {titleTooShort || titleTooLong ? (
                  <span className="text-[12px] font-semibold text-[var(--red-text)]">
                    {titleTooLong
                      ? `عنوان آگهی حداکثر ${toFa(LISTING_TITLE_MAX_CODE_POINTS)} کاراکتر است`
                      : "عنوان باید حداقل ۵ کاراکتر باشد"}
                  </span>
                ) : (
                  <span />
                )}
                <span
                  className={`text-[11.5px] tabular-nums shrink-0 ${
                    titleTooLong
                      ? "text-[var(--red-text)] font-semibold"
                      : titleTooShort
                        ? "text-[var(--red-text)] font-semibold"
                        : "text-[var(--muted)]"
                  }`}
                >
                  {toFa(titleCodePoints)} / {toFa(LISTING_TITLE_MAX_CODE_POINTS)}
                </span>
              </div>
            </Field>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-[14px] font-bold text-[var(--text)]">
                  قیمت <span className="text-[var(--red-text)]">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowRates((v) => !v)}
                  className="text-[12.5px] font-semibold text-[var(--green)] hover:underline"
                >
                  نرخ ارز
                </button>
              </div>

              {showRates && (
                <div className="mb-3 rounded-xl border border-[var(--line)] bg-[var(--card)] overflow-hidden shadow-sm">
                  <div className="px-4 py-2.5 bg-[var(--paper)] border-b border-[var(--line)] text-[12.5px] font-semibold text-[var(--text)]">
                    نرخ تبدیل به تومان
                  </div>
                  <div className="divide-y divide-[var(--line)]">
                    <div className="flex items-center justify-between px-4 py-3">
                      <span className="text-[13.5px] text-[var(--text)]">دلار آمریکا</span>
                      <span className="text-[15px] font-medium text-[var(--ink)] tracking-wide tabular-nums inline-flex flex-row-reverse items-baseline gap-1.5" dir="ltr">
                        {toFaGrouped(rates.usd)}{" "}
                        <span className="text-[12px] text-[var(--muted)]">تومان</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-4 py-3">
                      <span className="text-[13.5px] text-[var(--text)]">درهم امارات</span>
                      <span className="text-[15px] font-medium text-[var(--ink)] tracking-wide tabular-nums inline-flex flex-row-reverse items-baseline gap-1.5" dir="ltr">
                        {toFaGrouped(rates.aed)}{" "}
                        <span className="text-[12px] text-[var(--muted)]">تومان</span>
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 mb-2">
                {(
                  [
                    { id: "toman" as const, label: "تومان" },
                    { id: "usd" as const, label: "دلار" },
                    { id: "aed" as const, label: "درهم" },
                    { id: "negotiable" as const, label: "توافقی" },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setPriceCurrency(c.id)}
                    className={`px-3.5 py-2 rounded-full text-[13px] font-semibold border transition-colors ${
                      form.priceCurrency === c.id
                        ? "bg-[var(--green)] border-[var(--green)] text-white"
                        : "bg-white border-[var(--line)] text-[var(--text)] hover:border-[var(--muted)]"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              {form.priceCurrency !== "negotiable" ? (
                <>
                  <label className="flex items-center px-3.5 py-[11px] border-[1.5px] border-[var(--line)] rounded-[10px] bg-[var(--card)] focus-within:border-[var(--green)] transition-colors cursor-text">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={form.priceInput ? toFaGrouped(form.priceInput) : ""}
                      onChange={(e) => setPriceInput(e.target.value)}
                      onBlur={commitPrice}
                      placeholder={
                        form.priceCurrency === "toman"
                          ? "مثلاً ۴٬۲۰۰٬۰۰۰٬۰۰۰"
                          : form.priceCurrency === "usd"
                            ? "مثلاً ۵۰٬۰۰۰"
                            : "مثلاً ۱۸۰٬۰۰۰"
                      }
                      className="w-full min-w-0 p-0 text-[13.5px] max-md:text-[16px] outline-none bg-transparent text-[var(--text)] text-right placeholder:text-right placeholder:text-[var(--muted)]"
                    />
                  </label>

                  {form.priceCurrency !== "toman" && (
                    <>
                      {form.priceInput && form.price && (
                        <p className="mt-2 text-[13.5px] font-medium text-[var(--ink)] text-right tracking-wide">
                          {toFaGrouped(form.priceInput)}{" "}
                          {form.priceCurrency === "usd" ? "دلار" : "درهم"} معادل{" "}
                          <span className="text-[var(--green-text)]">
                            {tomanToFaWords(Number(form.price))} تومان
                          </span>
                        </p>
                      )}
                      <p className="mt-1.5 text-[12px] text-[var(--muted)] leading-relaxed text-right">
                        (قیمت نهایی آگهی همیشه به تومان ثبت و نمایش داده می‌شود و با به‌روزرسانی نرخ ارز، معادل آن خودکار تغییر می‌کند)
                      </p>
                    </>
                  )}
                  {form.priceCurrency === "toman" && form.priceInput && form.price && (
                    <p className="mt-1.5 text-[13.5px] font-medium text-[var(--ink)] text-right tracking-wide">
                      {tomanToFaWords(Number(form.price))} تومان
                    </p>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3.5 py-3 space-y-1.5">
                  <p className="text-[13px] text-[var(--text)]">
                    قیمت این آگهی به‌صورت <span className="font-semibold">توافقی</span> ثبت می‌شود.
                  </p>
                  <p className="text-[12.5px] text-[var(--muted)] leading-relaxed">
                    آگهی‌هایی که قیمت مشخص دارند معمولاً بازدید و تماس بیشتری می‌گیرند؛ اگر ممکن است، قیمت پیشنهادی وارد کنید.
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="کارکرد (کیلومتر)" required>
                <input
                  type="text"
                  inputMode="numeric"
                  value={form.km === "" ? "" : form.km === "0" ? toFa("0") : toFaGrouped(form.km)}
                  onChange={(e) => {
                    const digits = onlyDigits(e.target.value).slice(0, 7);
                    const n = Number(digits);
                    set("km", Number.isFinite(n) && n > 1_000_000 ? "1000000" : digits);
                  }}
                  placeholder="مثلاً ۴۵٬۰۰۰"
                  maxLength={9}
                  className={`${inputCls} text-right placeholder:text-right`}
                />
              </Field>
              <Field label="وضعیت بدنه" required>
                <SelectOrCustom
                  value={form.bodyCondition}
                  options={[...BODY_CONDITIONS]}
                  placeholder="انتخاب کنید"
                  inputPlaceholder="وضعیت را بنویسید..."
                  forceDown
                  onChange={(v) => set("bodyCondition", v)}
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="شهر" required>
                {/* استان از کاتالوگ عمومی؛ اختیاری تا رفتار قبلی حفظ شود */}
                {catalog.resources.provinces.status === "ready" &&
                  catalog.resources.provinces.data.length > 0 && (
                    <select
                      value={
                        catalog.resources.provinces.data.find(
                          (province) => province.id === catalog.selection.provinceId,
                        )?.name ?? ""
                      }
                      onChange={(e) => catalog.handlers.selectProvince(e.target.value)}
                      aria-label="استان"
                      className={`${inputCls} mb-2 text-right placeholder:text-right`}
                    >
                      <option value="">استان (اختیاری)</option>
                      {catalog.resources.provinces.data.map((province) => (
                        <option key={province.id} value={province.name}>
                          {province.name}
                        </option>
                      ))}
                    </select>
                  )}
                {catalog.resources.provinces.status === "ready" &&
                  catalog.resources.provinces.data.length === 0 && (
                    <p className="mb-1.5 text-[11.5px] text-[var(--muted)]">
                      استانی در سرور ثبت نشده است.
                    </p>
                  )}
                <CatalogPickerStatus
                  count={catalog.resources.provinces.data.length}
                  status={catalog.resources.provinces.status}
                  onRetry={catalog.resources.provinces.retry}
                  errorText="فهرست استان‌ها از سرور دریافت نشد؛ پیشنهادهای منطقه آزاد نمایش داده می‌شوند."
                  emptyText=""
                />
                {/* فقط موبایل: انتخاب شهر با شیت پایین */}
                <div className="md:hidden">
                  <MobileCitySheet
                    value={form.city}
                    options={
                      catalog.selection.provinceId &&
                      catalog.resources.cities.status === "ready"
                        ? catalog.options.cities
                        : ZONE_CITY_OPTIONS[form.zoneId] || []
                    }
                    onChange={(c) => catalog.handlers.pickCity(c)}
                    maxLength={15}
                  />
                </div>
                <div className="relative max-md:hidden">
                  <input
                    value={form.city}
                    onChange={(e) => catalog.handlers.typeCity(e.target.value.slice(0, 15))}
                    onFocus={() => setCityFocused(true)}
                    onBlur={() => setCityFocused(false)}
                    placeholder={
                      form.zoneId === "qeshm"
                        ? "مثلاً بندرعباس"
                        : form.zoneId === "kish"
                          ? "مثلاً کیش"
                          : form.zoneId === "anzali"
                            ? "مثلاً بندرانزلی"
                            : "مثلاً بندرعباس"
                    }
                    maxLength={15}
                    autoComplete="off"
                    className={`${inputCls} text-right placeholder:text-right`}
                  />
                  {(() => {
                    if (!cityFocused) return null;
                    const options =
                      catalog.selection.provinceId &&
                      catalog.resources.cities.status === "ready"
                        ? catalog.options.cities
                        : ZONE_CITY_OPTIONS[form.zoneId] || [];
                    if (options.length === 0) return null;
                    const q = normalizeFa(form.city);
                    const list = (
                      q
                        ? options.filter(
                            (c) =>
                              normalizeFa(c).includes(q) &&
                              normalizeFa(c) !== q
                          )
                        : options
                    ).slice(0, 10);
                    if (list.length === 0) return null;
                    return (
                      <div className="absolute inset-x-0 top-full mt-1 z-30 rounded-[10px] border border-[var(--line)] bg-[var(--card)] shadow-[0_8px_24px_rgba(0,0,0,0.12)] overflow-hidden max-h-[240px] overflow-y-auto">
                        {list.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              if (c === "سایر") {
                                catalog.handlers.typeCity("");
                                setCityFocused(true);
                              } else {
                                catalog.handlers.pickCity(c);
                                setCityFocused(false);
                              }
                            }}
                            className="w-full px-3.5 py-2.5 text-right text-[13.5px] text-[var(--text)] hover:bg-[var(--paper)] border-b border-[var(--line)]/60 last:border-b-0"
                          >
                            {c === "سایر" ? "سایر (دستی بنویسید)" : c}
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
                {catalog.selection.provinceId && (
                  <CatalogPickerStatus
                    count={catalog.resources.cities.data.length}
                    status={catalog.resources.cities.status}
                    onRetry={catalog.resources.cities.retry}
                    emptyText="شهری برای این استان ثبت نشده است."
                  />
                )}
              </Field>
              <Field label="آدرس" hint="اختیاری">
                <input
                  value={form.address}
                  onChange={(e) => set("address", e.target.value.slice(0, 15))}
                  placeholder="محله یا منطقه"
                  maxLength={15}
                  className={`${inputCls} text-right placeholder:text-right`}
                />
              </Field>
            </div>

            {/* وقتی پلاک «سایر» است — محل پلاک */}
            {form.zoneId === "other" && (
              <Field label="پلاک خودرو شما مربوط به کدام شهر است؟" required>
                <input
                  value={form.plateLocation}
                  onChange={(e) => set("plateLocation", e.target.value.slice(0, 20))}
                  placeholder="مثلاً قصر شیرین"
                  maxLength={20}
                  className={`${inputCls} text-right placeholder:text-right`}
                />
              </Field>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={form.chatEnabled}
              onClick={() => set("chatEnabled", !form.chatEnabled)}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-4 py-3.5 flex items-center justify-between gap-3 text-right hover:border-[var(--muted)] transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[14px] font-bold text-[var(--text)]">چت با خریدار</div>
                <p className="text-[12px] text-[var(--muted)] mt-0.5 leading-relaxed">
                  اگر فعال باشد، دکمه چت روی آگهی نمایش داده می‌شود.
                </p>
              </div>
              <span
                className={`relative shrink-0 w-[48px] h-[28px] rounded-full transition-colors ${
                  form.chatEnabled ? "bg-[var(--green)]" : "bg-[var(--line)]"
                }`}
              >
                <span
                  className={`absolute top-[3px] w-[22px] h-[22px] rounded-full bg-white shadow transition-all ${
                    form.chatEnabled ? "start-[23px]" : "start-[3px]"
                  }`}
                />
              </span>
            </button>

            <div>
              <label className="block text-[14px] font-bold mb-1.5 text-[var(--text)]">توضیحات آگهی</label>
              <textarea
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder="وضعیت فنی، بیمه، سرویس‌ها، مدارک و هر نکته‌ای که خریدار باید بداند..."
                rows={4}
                data-max-code-points={LISTING_DESCRIPTION_MAX_CODE_POINTS}
                className={`${inputCls} resize-y min-h-[110px] text-right placeholder:text-right`}
              />
              <div className="flex items-center justify-between mt-1 gap-2">
                {descriptionTooLong ? (
                  <span className="text-[12px] font-semibold text-[var(--red-text)]">
                    {`توضیحات آگهی حداکثر ${toFa(LISTING_DESCRIPTION_MAX_CODE_POINTS)} کاراکتر است`}
                  </span>
                ) : (
                  <span />
                )}
                <span className={`text-[11.5px] tabular-nums shrink-0 ${descriptionTooLong ? "text-[var(--red-text)] font-semibold" : "text-[var(--muted)]"}`}>
                  {toFa(descriptionCodePoints)} / {toFa(LISTING_DESCRIPTION_MAX_CODE_POINTS)}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* STEP 5 — بازبینی: فقط کارت آگهی دقیقاً مثل لیست */}
        {step === 5 && (() => {
          const photoCount = Math.max(form.images.length, 1);
          const safeIdx = form.images.length
            ? Math.min(previewPhoto, form.images.length - 1)
            : 0;
          const cityLabel = form.city || zone?.name || "—";
          const addr = form.address?.trim() || "";
          const kmNum = Number(onlyDigits(form.km)) || 0;
          const regionalShort =
            form.regional?.includes("خلیج") || form.regional === "خلیجی (GCC)"
              ? "سفارش خلیج"
              : form.regional || "سفارش خلیج";
          const subtitle =
            form.title?.trim() ||
            `${form.brand} ${form.model} مدل ${form.year ? toFa(form.year) : "—"}`;
          const priceDisplay =
            form.priceCurrency === "negotiable"
              ? "توافقی"
              : form.price
                ? toFa(Number(form.price).toLocaleString("en-US"))
                : "—";
          const maxDots = Math.min(photoCount, 6);

          const formatPhone = (p: string) => {
            const d = onlyDigits(p).slice(0, 11);
            if (!d) return "—";
            if (d.length <= 4) return toFa(d);
            if (d.length <= 7) return toFa(`${d.slice(0, 4)} ${d.slice(4)}`);
            return toFa(`${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`);
          };
          const phoneLabel = formatPhone(accountPhone);

          const scrollToPhoto = (i: number) => {
            const el = previewScrollRef.current;
            if (!el) return;
            const sign = getComputedStyle(el).direction === "rtl" ? -1 : 1;
            el.scrollTo({ left: sign * i * el.clientWidth, behavior: "smooth" });
          };
          const goPrev = () => {
            if (form.images.length <= 1) return;
            scrollToPhoto((safeIdx - 1 + form.images.length) % form.images.length);
          };
          const goNext = () => {
            if (form.images.length <= 1) return;
            scrollToPhoto((safeIdx + 1) % form.images.length);
          };

          return (
            <div className="animate-[fadein_0.2s_ease] pb-4">
              {/* هشدار بازبینی */}
              <div
                role="alert"
                className="mb-5 flex gap-2.5 items-center rounded-[12px] border border-[#e8c99a] bg-[#fbf6ee] px-4 py-3 text-[13.5px] leading-relaxed text-[#6b4e2e]"
              >
                <span className="shrink-0 text-[#c08a3e]">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 9v4" />
                    <path d="M12 17h.01" />
                    <path d="M10.3 3.9 1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L12.7 3.9a2 2 0 00-3.4 0z" />
                  </svg>
                </span>
                <p className="min-w-0">
                  {/* محدودیت تأیید مدیر موقتاً غیرفعال است.
                      بعداً این متن را به «پس از ثبت، آگهی شما ابتدا برای تأیید بررسی می‌شود و سپس منتشر خواهد شد.» برگردانید. */}
                 پس از ثبت، آگهی شما ابتدا برای تأیید بررسی می‌شود و سپس منتشر خواهد شد. با زدن «قبلی» همه اطلاعات پرشده حفظ می‌مانند.
                </p>
              </div>

              {/* پیش‌بررسی فروشنده — فقط نمایش خطاهای مپر؛ بدون ثبت در سرور */}
              <div className="mb-5">
                <SellerPreflightPanel result={sellerPreflight} />
              </div>

              {/* P4-06.7 — ساخت پیش‌نویس و بارگذاری تصاویر در سرور (فقط نشست کاربر عادی) */}
              {sellerFlow.mode === "SERVER" &&
                sellerSessionAllowsServerActions(sellerSessionState) && (
                <div className="mb-5">
                  <SellerServerSubmitPanel
                    key={`${session.status}:${session.verification}`}
                    form={sellerServerForm}
                    resolved={sellerServerResolved}
                    images={form.images}
                    preflight={sellerPreflight}
                    enabled
                    requireFreshStatus
                  />
                </div>
              )}

              {/* کارت آگهی — بدون تغییر */}
              <section>
              <div className="bg-[var(--card)] border border-[var(--line)] rounded-[14px] overflow-hidden flex flex-col sm:flex-row items-stretch">
                <div
                  className="w-full sm:w-[280px] md:w-[300px] shrink-0 relative flex items-center justify-center select-none min-h-[200px] sm:min-h-0 group max-sm:aspect-[4/3]"
                  style={{
                    background: form.images[safeIdx]
                      ? undefined
                      : "linear-gradient(160deg, #2B313B 0%, #14171C 75%)",
                  }}
                >
                  {form.images.length > 0 && (
                    <div
                      ref={previewScrollRef}
                      onScroll={(e) => {
                        const el = e.currentTarget;
                        if (!el.clientWidth) return;
                        const idx = Math.round(Math.abs(el.scrollLeft) / el.clientWidth);
                        const clamped = Math.min(Math.max(idx, 0), form.images.length - 1);
                        if (clamped !== previewPhoto) setPreviewPhoto(clamped);
                      }}
                      onPointerDown={(e) => {
                        if (e.pointerType !== "mouse" || e.button !== 0) return;
                        const el = e.currentTarget;
                        previewDragRef.current = { x: e.clientX, left: el.scrollLeft };
                        el.style.scrollSnapType = "none";
                        try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
                      }}
                      onPointerMove={(e) => {
                        const d = previewDragRef.current;
                        if (!d) return;
                        e.currentTarget.scrollLeft = d.left - (e.clientX - d.x);
                      }}
                      onPointerUp={(e) => {
                        const d = previewDragRef.current;
                        if (!d) return;
                        previewDragRef.current = null;
                        const el = e.currentTarget;
                        const w = el.clientWidth || 1;
                        const dx = e.clientX - d.x;
                        const startIdx = Math.round(Math.abs(d.left) / w);
                        let target = startIdx;
                        if (Math.abs(dx) > w * 0.12) target = dx > 0 ? startIdx + 1 : startIdx - 1;
                        target = Math.min(Math.max(target, 0), form.images.length - 1);
                        scrollToPhoto(target);
                        setTimeout(() => { el.style.scrollSnapType = ""; }, 400);
                      }}
                      onPointerCancel={(e) => {
                        if (!previewDragRef.current) return;
                        previewDragRef.current = null;
                        e.currentTarget.style.scrollSnapType = "";
                      }}
                      className="flex absolute inset-0 md:cursor-grab md:active:cursor-grabbing overflow-x-auto snap-x snap-mandatory overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                      style={{ WebkitOverflowScrolling: "touch" }}
                    >
                      {form.images.map((src, i) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={`pv-${i}`}
                          src={src}
                          alt=""
                          draggable={false}
                          className="w-full h-full shrink-0 snap-center snap-always object-cover select-none"
                        />
                      ))}
                    </div>
                  )}
                  {form.images[safeIdx] ? null : (
                    <svg
                      viewBox="0 0 200 100"
                      className="w-[70%] max-w-[200px] opacity-90"
                      fill="none"
                      stroke="#C08A3E"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M20 68h160" />
                      <path d="M30 68V48l20-22h70l30 18 20 4v20" />
                      <path d="M50 46h60l18 14H55z" />
                      <circle cx="55" cy="70" r="12" />
                      <circle cx="55" cy="70" r="5" fill="#C08A3E" stroke="none" opacity="0.35" />
                      <circle cx="145" cy="70" r="12" />
                      <circle cx="145" cy="70" r="5" fill="#C08A3E" stroke="none" opacity="0.35" />
                    </svg>
                  )}

                  <div className="absolute top-3 start-3 z-10 flex flex-row items-center gap-1.5 hidden">
                    <span className="w-7 h-7 rounded-full bg-black/50 text-white flex items-center justify-center">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="18" cy="5" r="3" />
                        <circle cx="6" cy="12" r="3" />
                        <circle cx="18" cy="19" r="3" />
                        <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
                      </svg>
                    </span>
                    <span className="w-7 h-7 rounded-full bg-black/50 text-white flex items-center justify-center">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M6 3h12a1 1 0 011 1v17l-7-4-7 4V4a1 1 0 011-1z" />
                      </svg>
                    </span>
                  </div>

                  {/* بج تصویر اصلی — گوشه بالا سمت چپ عکس */}
                  {form.images.length > 0 && (
                    <div className="absolute top-3 end-3 z-10">
                      {safeIdx === 0 ? (
                        <span className="bg-[var(--green)] text-white text-[11px] font-bold px-2.5 py-1 rounded-md shadow-sm">
                          تصویر اصلی
                        </span>
                      ) : (
                        <span className="bg-black/55 text-white text-[11px] font-medium px-2.5 py-1 rounded-md">
                          عکس {toFa(safeIdx + 1)}
                        </span>
                      )}
                    </div>
                  )}

                  {form.images.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={goPrev}
                        className="absolute start-1 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-black/40 text-white flex items-center justify-center max-md:hidden transition-opacity hover:bg-black/60"
                        aria-label="عکس قبلی"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                          <path d="M9 6l6 6-6 6" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={goNext}
                        className="absolute end-1 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-black/40 text-white flex items-center justify-center max-md:hidden transition-opacity hover:bg-black/60"
                        aria-label="عکس بعدی"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                          <path d="M15 6l-6 6 6 6" />
                        </svg>
                      </button>
                      <div className="absolute inset-0 z-[1] hidden">
                        <div className="flex-1 h-full cursor-pointer" onClick={goPrev} />
                        <div className="flex-1 h-full cursor-pointer" onClick={goNext} />
                      </div>
                    </>
                  )}

                  <div className="absolute bottom-3 start-3 z-10 hidden">
                    <span className="bg-black/65 text-white text-[11px] font-medium px-2 py-1 rounded-md flex items-center gap-1">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="3" y="5" width="18" height="14" rx="2" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                      {toFa(photoCount)}
                    </span>
                  </div>
                  {form.images.length > 0 && (
                    <div className="absolute bottom-3 start-3 z-10">
                      <span className="bg-black/65 text-white text-[11px] font-semibold px-2 py-1 rounded-md tabular-nums">
                        {toFa(safeIdx + 1)} / {toFa(photoCount)}
                      </span>
                    </div>
                  )}

                  {form.images.length > 1 && (
                    <div className="absolute bottom-3 inset-x-0 z-10 flex justify-center gap-1 max-md:pointer-events-none">
                      {Array.from({ length: maxDots }).map((_, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => scrollToPhoto(i)}
                          className={`w-1.5 h-1.5 rounded-full transition-colors ${
                            i === safeIdx % maxDots ? "bg-white" : "bg-white/40"
                          }`}
                          aria-label={i === 0 ? "تصویر اصلی" : `عکس ${toFa(i + 1)}`}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 px-5 py-[18px] flex flex-col justify-center gap-[9px]">
                  <div className="flex items-baseline gap-[7px] max-sm:flex-wrap">
                    <span className="text-[23px] max-sm:text-[19px] max-sm:break-all font-bold tracking-tight text-[var(--text)] leading-none">
                      {priceDisplay}
                    </span>
                    {form.priceCurrency !== "negotiable" && (
                      <span className="text-[13px] text-[var(--muted)] font-medium">تومان</span>
                    )}
                  </div>

                  <div className="text-[14.5px] font-semibold text-[var(--text)] flex items-center gap-2 flex-wrap leading-snug">
                    <span>{form.brand || "—"}</span>
                    <span className="w-[3px] h-[3px] rounded-full bg-[var(--muted)] shrink-0" />
                    <span>{form.model || "—"}</span>
                  </div>

                  <p className="text-[14px] text-[var(--muted)] font-normal truncate leading-snug">
                    {subtitle}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] font-medium text-[var(--text)]">
                    <span className="flex items-center gap-1.5">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-60 shrink-0">
                        <rect x="3" y="5" width="18" height="16" rx="2" />
                        <path d="M3 10h18M8 3v4M16 3v4" />
                      </svg>
                      {form.year ? toFa(form.year) : "—"}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-60 shrink-0">
                        <path d="M4 15a8 8 0 1 1 16 0" />
                        <path d="M12 15l3-4" />
                      </svg>
                      {kmNum <= 0
                        ? "صفر کیلومتر"
                        : `${toFa(kmNum.toLocaleString("en-US"))} کیلومتر`}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-60 shrink-0">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M2 12h20M12 2a15 15 0 010 20M12 2a15 15 0 000 20" />
                      </svg>
                      {regionalShort}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--text)]">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-60 shrink-0">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    لحظاتی پیش
                  </div>

                  <div className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--text)] flex-wrap">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-60 shrink-0">
                      <path d="M12 21s-7-6.2-7-11a7 7 0 1114 0c0 4.8-7 11-7 11z" />
                      <circle cx="12" cy="10" r="2.5" />
                    </svg>
                    <span>{cityLabel}</span>
                    {addr ? (
                      <>
                        <span className="w-[3px] h-[3px] rounded-full bg-[var(--muted)] shrink-0" />
                        <span>{addr}</span>
                      </>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2.5 mt-1 flex-wrap max-sm:flex-nowrap">
                    <div className="flex items-center gap-1.5 px-[18px] py-2.5 rounded-[9px] text-[13px] font-semibold bg-[var(--green-pale)] text-[var(--green-text)] max-sm:flex-1 max-sm:justify-center max-sm:px-3">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
                        <path d="M22 16.92v3a2 2 0 01-2.18 2 19.8 19.8 0 01-8.63-3.07 19.5 19.5 0 01-6-6A19.8 19.8 0 012.12 4.18 2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0122 16.92z" />
                      </svg>
                      <span dir="ltr" className="tabular-nums tracking-wide">
                        {phoneLabel}
                      </span>
                    </div>
                    {form.chatEnabled && (
                      <button
                        type="button"
                        className="flex items-center gap-1.5 px-[18px] py-2.5 rounded-[9px] text-[13px] font-semibold bg-[var(--red-pale)] text-[var(--red-text)] pointer-events-none max-sm:px-4"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
                        </svg>
                        چت
                      </button>
                    )}
                  </div>
                </div>
              </div>
              </section>

              {/* مشخصات کلی — دقیقاً مثل صفحه آگهی */}
              <section className="py-7 border-b border-[var(--line)]">
                <h2 className="text-[19px] font-bold text-[var(--text)] mb-4.5">مشخصات کلی</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 gap-3">
                  {[
                    {
                      label: "موقعیت مکانی",
                      value: (() => {
                        const city = form.city || zone?.name || "—";
                        const addr = form.address?.trim() || "";
                        const base = addr ? (
                          <>
                            {city}
                            <span className="mx-1.5 text-[6px] text-[var(--text)] opacity-70 align-middle">●</span>
                            {addr}
                          </>
                        ) : city;
                        const plateName =
                          zone && zone.id !== "other"
                            ? zone.name
                            : form.plateLocation.trim() || "";
                        if (!plateName) return base;
                        const plateLabel =
                          form.plateType === "none"
                            ? "بدون پلاک"
                            : form.plateType === "temporary"
                              ? `پلاک موقت ${plateName}`
                              : `پلاک ${plateName}`;
                        return (
                          <>
                            {base}
                            <span className="block text-[12px] font-medium text-[var(--muted)] mt-0.5">
                              ({plateLabel})
                            </span>
                          </>
                        );
                      })(),
                      icon: (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[var(--text)] opacity-45">
                          <path d="M12 21s-7-6.2-7-11a7 7 0 1114 0c0 4.8-7 11-7 11z" />
                          <circle cx="12" cy="10" r="2.5" />
                        </svg>
                      ),
                    },
                    {
                      label: "سال ساخت",
                      value: form.year ? toFa(form.year) : "—",
                      icon: (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[var(--text)] opacity-45">
                          <rect x="3" y="5" width="18" height="16" rx="2" />
                          <path d="M3 10h18M8 3v4M16 3v4" />
                        </svg>
                      ),
                    },
                    {
                      label: "کیلومتر",
                      value:
                        form.km === ""
                          ? "—"
                          : Number(onlyDigits(form.km)) <= 0
                            ? "صفر کیلومتر"
                            : `${toFa(Number(onlyDigits(form.km)).toLocaleString("en-US"))} کیلومتر`,
                      icon: (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[var(--text)] opacity-45">
                          <path d="M4 15a8 8 0 1 1 16 0" />
                          <path d="M12 15l3-4" />
                        </svg>
                      ),
                    },
                    {
                      label: "وضعیت بدنه",
                      value: form.bodyCondition || "—",
                      icon: (
                        <svg width="28" height="28" viewBox="0 0 80 100" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" className="text-[var(--text)] opacity-55">
                          {/* بدنه — کاپوت و صندوق بسته */}
                          <path d="M28 8h24c3.5 0 7 2 9 6l3 6H16l3-6c2-4 5.5-6 9-6z" />
                          <path d="M19 20h42v12H19z" />
                          <path d="M26 20v12M54 20v12M40 20v12" opacity="0.28" />
                          <rect x="24" y="32" width="32" height="26" rx="1.5" />
                          <path d="M26 58h28l4 7H22l4-7z" />
                          <path d="M19 65h42v11H19z" />
                          <path d="M15 76h50c2.5 0 5 1.2 6 3.5v4.5H9v-4.5c1-2.3 3.5-3.5 6-3.5z" />
                          {/* خط بستن کاپوت و صندوق */}
                          <path d="M22 20h36" opacity="0.45" />
                          <path d="M22 65h36" opacity="0.45" />

                          {/* فقط ۴ در باز */}
                          <path d="M19 22H6c-2.2 0-4.5 1.8-4.5 4.5v13c0 2.7 2.3 4.5 4.5 4.5h13" />
                          <path d="M19 48H6c-2.2 0-4.5 1.8-4.5 4.5v13c0 2.7 2.3 4.5 4.5 4.5h13" />
                          <path d="M61 22h13c2.2 0 4.5 1.8 4.5 4.5v13c0 2.7-2.3 4.5-4.5 4.5H61" />
                          <path d="M61 48h13c2.2 0 4.5 1.8 4.5 4.5v13c0 2.7-2.3 4.5-4.5 4.5H61" />

                          {/* پنجره روی درهای باز */}
                          <circle cx="7" cy="32" r="4" />
                          <circle cx="7" cy="58" r="4" />
                          <circle cx="73" cy="32" r="4" />
                          <circle cx="73" cy="58" r="4" />
                          <circle cx="7" cy="32" r="1.4" opacity="0.35" />
                          <circle cx="7" cy="58" r="1.4" opacity="0.35" />
                          <circle cx="73" cy="32" r="1.4" opacity="0.35" />
                          <circle cx="73" cy="58" r="1.4" opacity="0.35" />
                        </svg>
                      ),
                    },
                    {
                      label: "رنگ بدنه",
                      value: form.color || "—",
                      icon: (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[var(--text)] opacity-45">
                          <path d="M12 20h9" />
                          <path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" />
                        </svg>
                      ),
                    },
                    {
                      label: "سفارش",
                      value:
                        form.regional?.includes("خلیج") || form.regional === "خلیجی (GCC)"
                          ? "سفارش خلیج"
                          : form.regional || "—",
                      icon: (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[var(--text)] opacity-45">
                          <circle cx="12" cy="12" r="9" />
                          <path d="M2 12h20M12 2a15 15 0 010 20M12 2a15 15 0 000 20" />
                        </svg>
                      ),
                    },
                  ].map((h) => (
                    <div
                      key={h.label}
                      className="rounded-2xl px-3.5 py-4 text-center flex flex-col items-center gap-2 border border-[var(--line)] bg-white"
                    >
                      {h.icon}
                      <div className="text-[12px] text-[var(--muted)] font-medium">{h.label}</div>
                      <div className="text-[14px] font-bold text-[var(--text)] leading-snug">{h.value}</div>
                    </div>
                  ))}
                </div>
              </section>

              {/* توضیحات فروشنده — مثل صفحه آگهی */}
              <section className="py-7 border-b border-[var(--line)] min-w-0 overflow-hidden">
                <h2 className="text-[19px] font-bold text-[var(--text)] mb-4">توضیحات فروشنده</h2>
                {(() => {
                  const fullText = (form.description || "").trim();
                  const paragraphs = fullText
                    .split(/\n+/)
                    .map((p) => p.trim())
                    .filter(Boolean);
                  // توضیحات خالی → عنوان را اینجا نشان نده (عنوان فیلد جداست)
                  if (paragraphs.length === 0) {
                    return (
                      <p className="text-[14px] leading-[1.85] text-[var(--muted)]">
                        توضیحی ثبت نشده است.
                      </p>
                    );
                  }

                  const DESC_PREVIEW_CHARS = 220;
                  const needsMore =
                    paragraphs.length > 2 || fullText.length > DESC_PREVIEW_CHARS;

                  let visibleParagraphs = paragraphs;
                  if (!descExpanded && needsMore) {
                    if (paragraphs.length > 2) {
                      visibleParagraphs = paragraphs.slice(0, 2);
                    } else {
                      // یک یا دو پاراگراف بلند → کوتاه‌سازی متن
                      const joined = paragraphs.join("\n");
                      if (joined.length > DESC_PREVIEW_CHARS) {
                        visibleParagraphs = [joined.slice(0, DESC_PREVIEW_CHARS).trimEnd() + "…"];
                      }
                    }
                  }

                  return (
                    <>
                      <div className="space-y-3 min-w-0 max-w-full overflow-hidden">
                        {visibleParagraphs.map((p, i) => (
                          <p
                            key={i}
                            className="text-[14px] leading-[1.85] text-[var(--text)]/90 break-words [overflow-wrap:anywhere] max-w-full"
                          >
                            {p}
                          </p>
                        ))}
                      </div>
                      {needsMore && (
                        <button
                          type="button"
                          onClick={() => setDescExpanded((v) => !v)}
                          className="mt-4 text-[13.5px] font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                        >
                          {descExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                        </button>
                      )}
                    </>
                  );
                })()}
              </section>

              {/* امکانات — مثل صفحه آگهی */}
              <section className="py-7 border-b border-[var(--line)]">
                <h2 className="text-[19px] font-bold text-[var(--text)] mb-4">امکانات</h2>
                {form.features.length === 0 ? (
                  <p className="text-[14px] text-[var(--muted)]">امکاناتی ثبت نشده است.</p>
                ) : (
                  <>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(featuresExpanded
                        ? form.features
                        : form.features.slice(0, 6)
                      ).map((f) => (
                        <li
                          key={f}
                          className="flex items-center gap-2.5 text-[13.5px] text-[var(--text)]"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--green)] shrink-0" />
                          {f}
                        </li>
                      ))}
                    </ul>
                    {form.features.length > 6 && (
                      <button
                        type="button"
                        onClick={() => setFeaturesExpanded((v) => !v)}
                        className="mt-4 text-[13.5px] font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                      >
                        {featuresExpanded
                          ? "نمایش کمتر"
                          : `نمایش بیشتر (${toFa(form.features.length - 6)} مورد دیگر)`}
                      </button>
                    )}
                  </>
                )}
              </section>

              {/* مشخصات فنی — چیدمان دوستونه مثل صفحه آگهی */}
              <section className="py-7 border-b border-[var(--line)]">
                <h2 className="text-[19px] font-bold text-[var(--text)] mb-1">مشخصات فنی</h2>
                {(() => {
                  const bodyLabel =
                    BODY_TYPES.find((b) => b.id === form.bodyType)?.label ||
                    form.bodyType ||
                    "—";
                  const engineShort = form.engine
                    ? form.engine.replace(/\s*\/.*$/, "").trim()
                    : "—";
                  const specsLeft: [string, string][] = [
                    ["برند", form.brand || "—"],
                    ["تریم", form.trim || form.model || "—"],
                    ["تعداد سیلندر", form.cylinders || "—"],
                    ["گیربکس", form.gear || "—"],
                    ["نوع خودرو", bodyLabel],
                    ["ظرفیت سرنشین", form.seating || "—"],
                    ["نوع سوخت", form.fuel || "—"],
                  ];
                  const specsRight: [string, string][] = [
                    ["مدل", form.model || "—"],
                    ["رنگ بدنه", form.color || "—"],
                    ["حجم موتور", engineShort],
                    [
                      "گشتاور",
                      form.torque
                        ? /نیوتن/.test(form.torque)
                          ? form.torque
                          : `${toFa(form.torque)} نیوتن‌متر`
                        : "—",
                    ],
                    [
                      "قدرت موتور",
                      form.hp
                        ? /اسب/.test(form.hp)
                          ? form.hp
                          : `${toFa(form.hp)} اسب بخار`
                        : "—",
                    ],
                    ["سیستم رانش", form.drive || "—"],
                    ["تعداد درب", form.doors || "—"],
                  ];
                  return (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12">
                      <div className="divide-y divide-[var(--line)]">
                        {specsLeft.map(([k, v], i) => (
                          <div
                            key={k}
                            className={`flex items-center justify-between gap-3 py-3.5 text-[14px] ${
                              !specsExpanded && i >= 3 ? "max-md:hidden" : ""
                            }`}
                          >
                            <span className="text-[var(--muted)] font-medium">{k}</span>
                            <span className="font-semibold text-[var(--text)] text-end">
                              {v}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="divide-y divide-[var(--line)]">
                        {specsRight.map(([k, v], i) => (
                          <div
                            key={k}
                            className={`flex items-center justify-between gap-3 py-3.5 text-[14px] ${
                              !specsExpanded && i >= 3 ? "max-md:hidden" : ""
                            }`}
                          >
                            <span className="text-[var(--muted)] font-medium">{k}</span>
                            <span className="font-semibold text-[var(--text)] text-end">
                              {v}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => setSpecsExpanded((v) => !v)}
                  className="md:hidden mt-4 text-[13.5px] font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                >
                  {specsExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                </button>
              </section>
            </div>
          );
        })()}

      </main>

      {/* بسته‌های انتشار — کاربر عادی */}
      {showPackages && !serverFlowOnly && !isDealerPoster && !getStoredDealer() && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[6px] p-3 sm:p-6">
          <div
            className="w-full max-w-[880px] max-h-[94vh] max-md:max-h-[92dvh] overflow-y-auto bg-white rounded-[20px] shadow-[0_20px_60px_rgba(0,0,0,0.2)] animate-[fadein_0.2s_ease]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pack-title"
          >
            <div className="relative px-6 pt-8 pb-4 text-center">
              <button
                type="button"
                onClick={() => setShowPackages(false)}
                className="absolute top-5 start-5 w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
                aria-label="بستن"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
              <h2 id="pack-title" className="text-[22px] font-extrabold text-slate-900">
                انتخاب پلن انتشار
              </h2>
              <p className="mt-2 text-[13.5px] text-slate-500 max-w-lg mx-auto leading-relaxed">
                پلن مناسب را انتخاب کنید تا آگهی شما سریع‌تر دیده شود و فروش بهتری داشته باشید.
              </p>
            </div>

            <div className="px-5 sm:px-6 pb-5">
              {!freeAllowed && (
                <p className="mb-3 text-center text-[12.5px] text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2.5 leading-relaxed">
                  سقف {toFa(FREE_SILVER_LIMIT)} آگهی رایگان این شماره تکمیل شده. پلن استاندارد از این پس {toFaGrouped(99_000)} تومان است.
                </p>
              )}
              {freeAllowed && (
                <p className="mb-3 text-center text-[12.5px] text-slate-500">
                  {toFa(freeRemaining)} آگهی رایگان از {toFa(FREE_SILVER_LIMIT)} سهمیه باقی مانده است.
                </p>
              )}
              {paymentError && (
                <p className="mb-3 text-center text-[12.5px] text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2.5 leading-relaxed">
                  {paymentError}
                </p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {PUBLISH_PACKS.map((pack) => {
                  const active = selectedPack === pack.id;
                  const isGold = pack.id === "gold";
                  const isDiamond = pack.id === "diamond";
                  const isSilver = pack.id === "silver";
                  const effectivePrice = isSilver && freeAllowed ? 0 : pack.price;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => {
                        setSelectedPack(pack.id);
                        setPaymentError(null);
                      }}
                      className={`relative flex flex-col text-right rounded-2xl border p-5 pt-6 transition-all duration-200 ${
                        active
                          ? isGold
                            ? "border-[var(--brass)] bg-[#fffbf3] shadow-[0_4px_18px_rgba(192,138,62,0.12)]"
                            : isDiamond
                              ? "border-[#5b9bb8] bg-[#f3f9fc] shadow-[0_4px_18px_rgba(91,155,184,0.12)]"
                              : "border-[var(--green)] bg-[var(--green-pale)]/70 shadow-[0_4px_18px_rgba(0,0,0,0.06)]"
                          : isGold
                            ? "border-amber-100/80 bg-[#fffdf7] hover:border-amber-200"
                            : isDiamond
                              ? "border-sky-100/80 bg-[#fafcfe] hover:border-sky-200"
                              : "border-slate-100 bg-[#fbfcfd] hover:border-slate-200"
                      }`}
                    >
                      {pack.popular && (
                        <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-slate-900 text-white text-[11px] font-bold px-3 py-1 rounded-full">
                          پیشنهاد ویژه
                        </span>
                      )}

                      <div className="flex items-center justify-between mb-5">
                        <span
                          className={`w-[22px] h-[22px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                            active
                              ? "bg-[var(--green)] border-[var(--green)]"
                              : "border-slate-300 bg-white"
                          }`}
                        >
                          {active && (
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3">
                              <path d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </span>
                        <span className={`text-[20px] font-extrabold transition-colors ${active ? "text-[var(--ink)]" : "text-slate-900"}`}>
                          {pack.name}
                        </span>
                      </div>

                      <div className="mb-5 flex items-baseline gap-1.5 justify-end">
                        {effectivePrice === 0 ? (
                          <span className={`text-[28px] font-black tracking-tight leading-none transition-colors ${active ? "text-[var(--green)]" : "text-[var(--green)]"}`}>
                            رایگان
                          </span>
                        ) : (
                          <>
                            <span className={`text-[28px] font-black tracking-tight leading-none tabular-nums transition-colors ${active ? "text-[var(--ink)]" : "text-slate-900"}`}>
                              {toFaGrouped(effectivePrice)}
                            </span>
                            <span className={`text-[13px] font-medium ${active ? "text-[var(--text)]" : "text-slate-500"}`}>تومان</span>
                          </>
                        )}
                      </div>

                      <ul className="flex-1 space-y-3">
                        {pack.features.map((f) => (
                          <li key={f} className={`flex items-center justify-between gap-2 text-[13px] transition-colors ${active ? "text-[var(--text)] font-medium" : "text-slate-600"}`}>
                            <span className="text-end flex-1 leading-snug">{f}</span>
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                                isGold
                                  ? "text-amber-500"
                                  : isDiamond
                                    ? "text-sky-500"
                                    : "text-slate-400"
                              }`}
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                                <path d="M5 13l4 4L19 7" />
                              </svg>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="px-5 sm:px-6 pb-6 flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowPackages(false)}
                className="sm:w-[120px] py-3.5 rounded-xl border border-slate-200 bg-white text-[14px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50 transition-colors"
              >
                انصراف
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitListing(selectedPack)}
                className="flex-1 py-3.5 rounded-xl bg-[var(--green)] text-white text-[15px] font-bold hover:bg-[var(--green-light)] disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
              >
                {submitting
                  ? "در حال ثبت..."
                  : (() => {
                      const pack = PUBLISH_PACKS.find((p) => p.id === selectedPack);
                      const price =
                        selectedPack === "silver" && freeAllowed
                          ? 0
                          : pack?.price || 0;
                      return price === 0
                        ? "ثبت رایگان آگهی"
                        : `ادامه و پرداخت — ${toFaGrouped(price)} تومان`;
                    })()}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* پلن اشتراک نمایشگاه — هنگام ثبت آگهی */}
      {showPackages && (isDealerPoster || !!getStoredDealer()) && (() => {
        const dealer = getStoredDealer();
        const sub = dealer?.subscription;
        const onTrial = isOnTrial(sub);
        const active = isSubscriptionActive(sub);
        const left = daysLeft(sub);
        const trialFeatures = [
          `آگهی نامحدود تا ${TRIAL_DAYS} روز`,
          `مدت انتشار هر آگهی: ${TRIAL_LISTING_DURATION_DAYS} روز`,
          `${TRIAL_FEATURED_CREDITS} ارتقای ویژه`,
          `${TRIAL_VIP_CREDITS} ارتقای VIP`,
          "صفحه اختصاصی نمایشگاه",
          "برچسب نمایشگاه تأییدشده",
        ];
        const canPost = active;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[6px] p-3 sm:p-6">
            <div
              className="w-full max-w-[960px] max-h-[94vh] max-md:max-h-[92dvh] overflow-y-auto bg-white rounded-[20px] shadow-[0_20px_60px_rgba(0,0,0,0.2)] animate-[fadein_0.2s_ease]"
              role="dialog"
              aria-modal="true"
              aria-labelledby="dealer-pack-title"
            >
              <div className="relative px-6 pt-8 pb-4 text-center">
                <button
                  type="button"
                  onClick={() => setShowPackages(false)}
                  className="absolute top-5 start-5 w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
                  aria-label="بستن"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
                <h2 id="dealer-pack-title" className="text-[22px] font-extrabold text-slate-900">
                  پلن اشتراک نمایشگاه
                </h2>
                <p className="mt-2 text-[13.5px] text-slate-500 max-w-lg mx-auto leading-relaxed">
                  {onTrial
                    ? `دوره رایگان ${TRIAL_DAYS} روزه فعال است — ${left} روز باقی مانده. آگهی داخل این دوره بدون پرداخت ثبت می‌شود.`
                    : active
                      ? `اشتراک فعال: ${getDealerPlan(sub!.planId).name}. آگهی داخل سقف پلن ثبت می‌شود.`
                      : "اشتراک فعالی ندارید. برای ثبت آگهی یکی از پلن‌ها را از بخش اشتراک فعال کنید."}
                </p>
              </div>

              <div className="px-5 sm:px-6 pb-5">
                {paymentError && (
                  <p className="mb-3 text-center text-[12.5px] text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2.5 leading-relaxed">
                    {paymentError}
                  </p>
                )}

                <div className={`grid grid-cols-1 gap-3.5 ${onTrial ? "md:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-3"}`}>
                  {/* کارت دوره رایگان — فقط وقتی trial فعال است */}
                  {onTrial && (
                    <div className="relative flex flex-col text-right rounded-2xl border p-5 pt-6 border-[var(--green)] bg-[var(--green-pale)]/70 shadow-[0_4px_18px_rgba(0,0,0,0.06)]">
                      <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[var(--green)] text-white text-[11px] font-bold px-3 py-1 rounded-full">
                        فعال — {left} روز مانده
                      </span>
                      <div className="flex items-center justify-between mb-4">
                        <span className="w-[22px] h-[22px] rounded-full border-2 flex items-center justify-center shrink-0 bg-[var(--green)] border-[var(--green)]">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3">
                            <path d="M5 13l4 4L19 7" />
                          </svg>
                        </span>
                        <span className="text-[18px] font-extrabold text-[var(--ink)]">دوره رایگان</span>
                      </div>
                      <div className="mb-4 flex items-baseline gap-1.5 justify-end">
                        <span className="text-[26px] font-black tracking-tight leading-none text-[var(--green)]">
                          رایگان
                        </span>
                      </div>
                      <ul className="flex-1 space-y-2.5">
                        {trialFeatures.map((f) => (
                          <li key={f} className="flex items-center justify-between gap-2 text-[12.5px] text-[var(--text)] font-medium">
                            <span className="text-end flex-1 leading-snug">{f}</span>
                            <span className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 text-[var(--green)]">
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                                <path d="M5 13l4 4L19 7" />
                              </svg>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* سه پلن پولی — در trial قفل */}
                  {DEALER_PLANS.map((p) => {
                    const locked = onTrial;
                    const isCurrent = active && !onTrial && sub?.planId === p.id;
                    const isPro = p.id === "pro";
                    const isPremium = p.id === "premium";
                    return (
                      <div
                        key={p.id}
                        className={`relative flex flex-col text-right rounded-2xl border p-5 pt-6 transition-all ${
                          locked
                            ? "opacity-55 border-slate-100 bg-slate-50"
                            : isCurrent
                              ? isPro
                                ? "border-[var(--brass)] bg-[#fffbf3] shadow-[0_4px_18px_rgba(192,138,62,0.12)]"
                                : isPremium
                                  ? "border-[#5b9bb8] bg-[#f3f9fc] shadow-[0_4px_18px_rgba(91,155,184,0.12)]"
                                  : "border-[var(--green)] bg-[var(--green-pale)]/70 shadow-[0_4px_18px_rgba(0,0,0,0.06)]"
                              : isPro
                                ? "border-amber-100/80 bg-[#fffdf7]"
                                : isPremium
                                  ? "border-sky-100/80 bg-[#fafcfe]"
                                  : "border-slate-100 bg-[#fbfcfd]"
                        }`}
                      >
                        {locked && (
                          <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-slate-500 text-white text-[11px] font-bold px-3 py-1 rounded-full">
                            قفل تا پایان دوره رایگان
                          </span>
                        )}
                        {isCurrent && (
                          <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-slate-900 text-white text-[11px] font-bold px-3 py-1 rounded-full">
                            پلن فعال شما
                          </span>
                        )}
                        {p.popular && !locked && !isCurrent && (
                          <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-slate-900 text-white text-[11px] font-bold px-3 py-1 rounded-full">
                            پیشنهاد ویژه
                          </span>
                        )}
                        <div className="flex items-center justify-between mb-4">
                          <span
                            className={`w-[22px] h-[22px] rounded-full border-2 flex items-center justify-center shrink-0 ${
                              isCurrent ? "bg-[var(--green)] border-[var(--green)]" : "border-slate-300 bg-white"
                            }`}
                          >
                            {isCurrent && (
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3">
                                <path d="M5 13l4 4L19 7" />
                              </svg>
                            )}
                          </span>
                          <span className="text-[18px] font-extrabold text-slate-900">{p.name}</span>
                        </div>
                        <div className="mb-4 flex items-baseline gap-1.5 justify-end">
                          <span className="text-[22px] font-black tracking-tight leading-none tabular-nums text-slate-900">
                            {formatToman(p.monthlyPrice)}
                          </span>
                          <span className="text-[12px] font-medium text-slate-500">تومان / ماه</span>
                        </div>
                        <ul className="flex-1 space-y-2.5">
                          {p.features.slice(0, 5).map((f) => (
                            <li key={f} className="flex items-center justify-between gap-2 text-[12.5px] text-slate-600">
                              <span className="text-end flex-1 leading-snug">{f}</span>
                              <span className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                                isPro ? "text-amber-500" : isPremium ? "text-sky-500" : "text-slate-400"
                              }`}>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                                  <path d="M5 13l4 4L19 7" />
                                </svg>
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="px-5 sm:px-6 pb-6 flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowPackages(false)}
                  className="sm:w-[120px] py-3.5 rounded-xl border border-slate-200 bg-white text-[14px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                >
                  انصراف
                </button>
                {canPost ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => submitListing("silver")}
                    className="flex-1 py-3.5 rounded-xl bg-[var(--green)] text-white text-[15px] font-bold hover:bg-[var(--green-light)] disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                  >
                    {submitting ? "در حال ثبت..." : onTrial ? "ثبت رایگان آگهی در دوره آزمایشی" : "ثبت آگهی در سقف اشتراک"}
                  </button>
                ) : (
                  <a
                    href="/panel/dealer?tab=subscription"
                    className="flex-1 py-3.5 rounded-xl bg-[var(--green)] text-white text-[15px] font-bold text-center hover:bg-[var(--green-light)] transition-colors"
                  >
                    فعال‌سازی اشتراک نمایشگاه
                  </a>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Bottom nav */}
      <div className="fixed bottom-0 inset-x-0 bg-[var(--card)] border-t border-[var(--line)] z-40 max-md:pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-[920px] mx-auto px-4 md:px-6 py-3.5 flex gap-3">
          <button
            type="button"
            onClick={goPrev}
            disabled={step === 1}
            className="w-[110px] py-3.5 rounded-xl border border-[var(--line)] text-[14px] font-bold text-[var(--text)] hover:bg-[var(--paper)] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            قبلی
          </button>
          <button
            type="button"
            onClick={goNext}
            disabled={
              !isValid(step) ||
              submitting ||
              (step === 5 && !isEditMode && localPublishBlocked && !serverFlowOnly)
            }
            className="flex-1 py-3.5 rounded-xl bg-[var(--green)] text-white text-[14.5px] font-bold hover:bg-[var(--green-light)] disabled:bg-[var(--line)] disabled:text-[var(--muted)] disabled:cursor-not-allowed transition-colors"
          >
            {submitting
              ? isEditMode
                ? "در حال ذخیره..."
                : "در حال ثبت..."
                              : step === 5
                  ? isEditMode
                    ? "ذخیره تغییرات"
                    : serverFlowOnly
                      ? "ادامه از مسیر ثبت در سرور"
                      : localPublishBlocked
                        ? "ثبت محلی غیرفعال است"
                        : "ثبت آگهی (پیش‌نویس)"
                  : "مرحله بعد"}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes fadein {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .step4-labels label {
          font-size: 14px !important;
          font-weight: 700 !important;
        }
      `}</style>

      {/* P4-07.2.1 — the existing seller sign-in flow, opened in place. */}
      <AuthModal
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        variant="sell"
        redirectTo="/panel/new"
        onSuccess={() => setSignInOpen(false)}
      />
    </div>
  );
}


export default function NewListingWizard() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--paper)] flex items-center justify-center" dir="rtl">
          <div className="text-center px-6">
            <div className="w-10 h-10 mx-auto mb-3 rounded-full border-2 border-[var(--line)] border-t-[var(--green)] animate-spin" />
            <p className="text-[14px] text-[var(--muted)] font-medium">در حال آماده‌سازی فرم...</p>
          </div>
        </div>
      }
    >
      <NewListingWizardInner />
    </Suspense>
  );
}

function HeaderBar({ isEdit = false }: { isEdit?: boolean }) {
  return (
    <header className="bg-[var(--card)] border-b border-[var(--line)] sticky top-0 z-30">
      <div className="max-w-[920px] mx-auto px-4 md:px-6 py-3.5 flex items-center justify-between">
        <Link href="/" className="font-extrabold text-[20px] flex items-baseline gap-0.5 text-[var(--text)]">
          فری‌زل<span className="text-[var(--brass)]">.</span>
        </Link>
        <span className="text-[13px] font-semibold text-[var(--muted)]">
          {isEdit ? "ویرایش آگهی" : "ثبت آگهی جدید"}
        </span>
        <Link
          href={typeof window !== "undefined" && getStoredDealer() ? "/panel/dealer" : "/panel"}
          className="w-9 h-9 rounded-full border border-[var(--red-pale)] flex items-center justify-center text-[var(--red-text)] bg-[var(--red-pale)]/40 hover:bg-[var(--red-pale)]"
          aria-label="بستن"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Link>
      </div>
    </header>
  );
}


/** نقشه رنگ برای نمایش دایره کنار نام */
const COLOR_SWATCH: Record<string, string> = {
  "مشکی": "#111111",
  "سفید": "#f5f5f5",
  "نقره‌ای": "#c0c0c0",
  "خاکستری": "#8a8a8a",
  "آبی": "#2563eb",
  "قرمز": "#dc2626",
  "سفید صدفی": "#f3efe6",
  "آبی تیره": "#1e3a5f",
  "قهوه‌ای": "#7c4a2d",
  "بژ": "#d4c4a8",
  "سبز": "#16a34a",
  "نارنجی": "#ea580c",
  "زرد": "#eab308",
  "طلایی": "#c9a227",
};

/** انتخاب از لیست + گزینه «سایر» — منو همیشه زیر فیلد باز می‌شود */
/** نرمال‌سازی برای جستجوی فارسی (نیم‌فاصله، ی/ک عربی، همزه و ...) */
function normalizeFa(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[\u200c\u200b\u200d\ufeff]/g, "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/أ|إ|آ/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ی")
    .replace(/\s+/g, "");
}

function valuesMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const da = onlyDigits(a);
  const db = onlyDigits(b);
  // اگر هر دو عدد خالص‌اند (مثل سال)، با ارقام مقایسه کن
  if (da && db && da === onlyDigits(a) && db === onlyDigits(b) && da === db) {
    return true;
  }
  return normalizeFa(a) === normalizeFa(b);
}

function SelectOrCustom({
  value,
  options,
  onChange,
  placeholder = "انتخاب کنید",
  disabled,
  inputPlaceholder = "بنویسید...",
  showColor = false,
  searchable = false,
  maxLength = 30,
  forceDown = false,
}: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  inputPlaceholder?: string;
  showColor?: boolean;
  searchable?: boolean;
  maxLength?: number;
  forceDown?: boolean;
}) {
  // حالت دستی فقط وقتی کاربر «سایر (نوشتن دستی)» را بزند — نه وقتی مقدار ذخیره‌شده در لیست نبود
  const [mode, setMode] = useState<"list" | "manual">("list");
  const showInput = mode === "manual";

  const matchedOption = useMemo(() => {
    if (!value) return "";
    if (options.includes(value)) return value;
    return options.find((o) => valuesMatch(o, value)) || "";
  }, [value, options]);

  const displayValue = matchedOption || value;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [menuStyle, setMenuStyle] = useState<Record<string, string | number>>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [isMobile, setIsMobile] = useState(false);
  const [sheetBox, setSheetBox] = useState({ bottom: 0, height: 0 });

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // فقط موبایل: قفل اسکرول + هماهنگی با کیبورد
  useEffect(() => {
    if (!open || !isMobile) return;
    const vv = window.visualViewport;
    const update = () => {
      const h = vv ? vv.height : window.innerHeight;
      const bottom = vv
        ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
        : 0;
      setSheetBox({ bottom, height: Math.floor(h * 0.7) });
    };
    update();
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, isMobile]);

  // اگر مقدار با یکی از گزینه‌ها جور شد، به حالت لیست برگرد
  useEffect(() => {
    if (matchedOption) setMode("list");
  }, [matchedOption]);

  useEffect(() => {
    if (showInput) {
      const t = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(t);
    }
  }, [showInput]);

  // محاسبه موقعیت fixed منو بر اساس دکمه
  const updateMenuPosition = useCallback(() => {
    if (!rootRef.current) return;
    const rect = rootRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const maxH = Math.min(280, Math.floor(window.innerHeight * 0.55));
    const openUp = !forceDown && spaceBelow < 180 && spaceAbove > spaceBelow;

    setMenuStyle({
      position: "fixed",
      left: rect.left,
      width: rect.width,
      zIndex: 9999,
      maxHeight: maxH,
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + 4 }
        : { top: rect.bottom + 4 }),
    });
  }, [forceDown]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    if (isMobile) return;
    updateMenuPosition();

    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t)) return;
      if (menuRef.current?.contains(t)) return;
      setOpen(false);
    };

    // فقط اسکرول صفحه (نه اسکرول خود منو) منو را ببندد
    const onScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      if (window.innerWidth < 768 && document.activeElement === searchRef.current) return;
      setOpen(false);
    };

    const onResize = () => updateMenuPosition();

    document.addEventListener("mousedown", onDoc);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    if (searchable) {
      setTimeout(() => searchRef.current?.focus(), 30);
    }
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, searchable, updateMenuPosition, isMobile]);

  const filtered = (() => {
    if (!searchable || !query.trim()) return options;
    const q = normalizeFa(query);
    const starts: string[] = [];
    const includes: string[] = [];
    for (const o of options) {
      const n = normalizeFa(o);
      if (n.startsWith(q)) starts.push(o);
      else if (q.length >= 2 && n.includes(q)) includes.push(o);
    }
    return [...starts, ...includes];
  })();

  if (showInput) {
    return (
      <div className="flex gap-2">
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => onChange(e.target.value.slice(0, maxLength))}
          placeholder={inputPlaceholder}
          maxLength={maxLength}
          className={inputCls}
          disabled={disabled}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => setMode("list")}
          className="shrink-0 px-3 rounded-[10px] border border-[var(--line)] text-[12.5px] font-semibold text-[var(--muted)] hover:border-[var(--muted)] hover:text-[var(--text)]"
        >
          لیست
        </button>
      </div>
    );
  }

  const swatch = showColor && displayValue ? COLOR_SWATCH[displayValue] : undefined;

  const menu = open && !isMobile && typeof document !== "undefined"
    ? createPortal(
        <div
          ref={menuRef}
          dir="rtl"
          className="rounded-[12px] border border-[var(--line)] bg-[var(--card)] shadow-[0_8px_28px_rgba(0,0,0,0.14)] flex flex-col overflow-hidden"
          style={{ ...menuStyle, overscrollBehavior: "contain" }}
        >
          {searchable && (
            <div className="shrink-0 bg-[var(--card)] border-b border-[var(--line)] p-2">
              <div className="relative">
                <svg
                  className="absolute start-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)] pointer-events-none"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3-3" strokeLinecap="round" />
                </svg>
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="جستجو با حرف اول..."
                  className="w-full border border-[var(--line)] rounded-lg ps-8 pe-3 py-2 text-[13px] max-md:text-[16px] outline-none bg-[var(--paper)] text-[var(--text)] focus:border-[var(--green)]"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setOpen(false);
                    } else if (e.key === "Enter" && filtered.length > 0) {
                      onChange(filtered[0]);
                      setOpen(false);
                    }
                  }}
                />
              </div>
            </div>
          )}
          <div className="overflow-y-auto flex-1 min-h-0 py-1" style={{ WebkitOverflowScrolling: "touch" }}>
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-[13px] text-[var(--muted)]">
                موردی پیدا نشد
              </div>
            ) : (
              filtered.map((o) => {
                const c = showColor ? COLOR_SWATCH[o] : undefined;
                const active = valuesMatch(value, o);
                return (
                  <button
                    key={o}
                    type="button"
                    onClick={() => {
                      setMode("list");
                      onChange(o);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-[13.5px] text-right transition-colors ${
                      active
                        ? "bg-[var(--green-pale)] text-[var(--green-text)] font-bold"
                        : "text-[var(--text)] hover:bg-[var(--paper)]"
                    }`}
                  >
                    {c && (
                      <span
                        className="w-4 h-4 rounded-full border border-black/10 shrink-0"
                        style={{ backgroundColor: c }}
                      />
                    )}
                    <span className="flex-1">{o}</span>
                  </button>
                );
              })
            )}
            <button
              type="button"
              onClick={() => {
                setMode("manual");
                onChange("");
                setOpen(false);
              }}
              className="w-full px-3 py-2.5 text-[13.5px] text-right text-[var(--green-text)] font-semibold hover:bg-[var(--green-pale)] border-t border-[var(--line)] mt-0.5"
            >
              سایر (نوشتن دستی)
            </button>
          </div>
        </div>,
        document.body
      )
    : null;

  const mobileSheet =
    open && isMobile && typeof document !== "undefined"
      ? createPortal(
          <div className="fixed inset-0 z-[9999]" dir="rtl">
            <div
              className="absolute inset-0 bg-black/45"
              onClick={() => setOpen(false)}
            />
            <div
              ref={menuRef}
              className="absolute inset-x-0 flex flex-col overflow-hidden rounded-t-[20px] bg-[var(--card)] shadow-[0_-8px_30px_rgba(0,0,0,0.18)] animate-[fadein_0.18s_ease]"
              style={{
                bottom: sheetBox.bottom,
                height: sheetBox.height || "60dvh",
                overscrollBehavior: "contain",
              }}
            >
              <div className="shrink-0 pt-2.5 pb-1 flex justify-center">
                <span className="w-10 h-1 rounded-full bg-[var(--line)]" />
              </div>
              <div className="shrink-0 flex items-center justify-between px-4 pb-2">
                <span className="text-[14px] font-bold text-[var(--text)]">
                  {placeholder}
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-8 h-8 rounded-full bg-[var(--paper)] text-[var(--muted)] flex items-center justify-center"
                  aria-label="بستن"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
              {searchable && (
                <div className="shrink-0 px-3 pb-2">
                  <input
                    ref={searchRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="جستجو..."
                    className="w-full border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[16px] outline-none bg-[var(--paper)] text-[var(--text)] focus:border-[var(--green)]"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && filtered.length > 0) {
                        onChange(filtered[0]);
                        setOpen(false);
                      }
                    }}
                  />
                </div>
              )}
              <div
                className="flex-1 min-h-0 overflow-y-auto border-t border-[var(--line)]"
                style={{ WebkitOverflowScrolling: "touch" }}
              >
                {filtered.length === 0 ? (
                  <div className="px-3 py-6 text-center text-[13px] text-[var(--muted)]">
                    موردی پیدا نشد
                  </div>
                ) : (
                  filtered.map((o) => {
                    const c = showColor ? COLOR_SWATCH[o] : undefined;
                    const active = valuesMatch(value, o);
                    return (
                      <button
                        key={o}
                        type="button"
                        onClick={() => {
                          setMode("list");
                          onChange(o);
                          setOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-4 py-3.5 text-[15px] text-right border-b border-[var(--line)]/60 ${
                          active
                            ? "bg-[var(--green-pale)] text-[var(--green-text)] font-bold"
                            : "text-[var(--text)] active:bg-[var(--paper)]"
                        }`}
                      >
                        {c && (
                          <span
                            className="w-4 h-4 rounded-full border border-black/10 shrink-0"
                            style={{ backgroundColor: c }}
                          />
                        )}
                        <span className="flex-1">{o}</span>
                      </button>
                    );
                  })
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMode("manual");
                    onChange("");
                    setOpen(false);
                  }}
                  className="w-full px-4 py-3.5 text-[15px] text-right text-[var(--green-text)] font-semibold"
                >
                  سایر (نوشتن دستی)
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={`${inputCls} flex items-center justify-between gap-2 text-right ${open ? "border-[var(--green)] ring-2 ring-[var(--green)]/15" : ""}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {swatch && (
            <span
              className="w-4 h-4 rounded-full border border-black/10 shrink-0"
              style={{ backgroundColor: swatch }}
            />
          )}
          <span className={`truncate ${displayValue ? "text-[var(--text)]" : "text-[var(--muted)]"}`}>
            {displayValue || placeholder}
          </span>
        </span>
        <svg
          className={`w-4 h-4 shrink-0 text-[var(--muted)] transition-transform ${open ? "rotate-180" : ""}`}
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>
      {menu}
      {mobileSheet}
    </div>
  );
}

/** فقط موبایل: فیلد شهر با شیت پایین (جستجو + لیست شهرهای منطقه + نوشتن دستی) */
function MobileCitySheet({
  value,
  options,
  onChange,
  maxLength = 15,
}: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  maxLength?: number;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [box, setBox] = useState({ bottom: 0, height: 0 });
  const searchRef = useRef<HTMLInputElement>(null);

  const list = useMemo(() => options.filter((o) => o !== "سایر"), [options]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const vv = window.visualViewport;
    const update = () => {
      const h = vv ? vv.height : window.innerHeight;
      const bottom = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      setBox({ bottom, height: Math.floor(h * 0.7) });
    };
    update();
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // منطقه «سایر» لیست ندارد → مستقیم کیبورد باز شود
    const t = list.length === 0 ? setTimeout(() => searchRef.current?.focus(), 60) : null;
    return () => {
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      document.body.style.overflow = prev;
      if (t) clearTimeout(t);
    };
  }, [open, list.length]);

  const q = normalizeFa(query);
  const filtered = useMemo(() => {
    if (!q) return list;
    const starts: string[] = [];
    const includes: string[] = [];
    for (const o of list) {
      const n = normalizeFa(o);
      if (n.startsWith(q)) starts.push(o);
      else if (n.includes(q)) includes.push(o);
    }
    return [...starts, ...includes];
  }, [list, q]);

  const typed = query.trim();
  const exact = !!typed && list.some((o) => normalizeFa(o) === q);

  const pick = (v: string) => {
    onChange(v.trim().slice(0, maxLength));
    setOpen(false);
  };

  const sheet =
    open && typeof document !== "undefined"
      ? createPortal(
          <div className="fixed inset-0 z-[9999]" dir="rtl">
            <div className="absolute inset-0 bg-black/45" onClick={() => setOpen(false)} />
            <div
              className="absolute inset-x-0 flex flex-col overflow-hidden rounded-t-[20px] bg-[var(--card)] shadow-[0_-8px_30px_rgba(0,0,0,0.18)] animate-[fadein_0.18s_ease]"
              style={{
                bottom: box.bottom,
                height: box.height || "60dvh",
                overscrollBehavior: "contain",
              }}
            >
              <div className="shrink-0 pt-2.5 pb-1 flex justify-center">
                <span className="w-10 h-1 rounded-full bg-[var(--line)]" />
              </div>
              <div className="shrink-0 flex items-center justify-between px-4 pb-2">
                <span className="text-[14px] font-bold text-[var(--text)]">شهر</span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-8 h-8 rounded-full bg-[var(--paper)] text-[var(--muted)] flex items-center justify-center"
                  aria-label="بستن"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
              <div className="shrink-0 px-3 pb-2">
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  maxLength={maxLength}
                  onChange={(e) => setQuery(e.target.value.slice(0, maxLength))}
                  placeholder={list.length ? "جستجو یا نوشتن نام شهر..." : "نام شهر را بنویسید..."}
                  className="w-full border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[16px] outline-none bg-[var(--paper)] text-[var(--text)] focus:border-[var(--green)]"
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    if (filtered.length > 0 && !exact && !typed) return;
                    if (exact) pick(list.find((o) => normalizeFa(o) === q)!);
                    else if (typed) pick(typed);
                  }}
                />
              </div>
              <div
                className="flex-1 min-h-0 overflow-y-auto border-t border-[var(--line)]"
                style={{ WebkitOverflowScrolling: "touch" }}
              >
                {filtered.map((o) => {
                  const active = !!value && normalizeFa(value) === normalizeFa(o);
                  return (
                    <button
                      key={o}
                      type="button"
                      onClick={() => pick(o)}
                      className={`w-full flex items-center gap-2.5 px-4 py-3.5 text-[15px] text-right border-b border-[var(--line)]/60 ${
                        active
                          ? "bg-[var(--green-pale)] text-[var(--green-text)] font-bold"
                          : "text-[var(--text)] active:bg-[var(--paper)]"
                      }`}
                    >
                      <span className="flex-1">{o}</span>
                    </button>
                  );
                })}
                {!typed && list.length === 0 && (
                  <div className="px-4 py-6 text-center text-[13px] text-[var(--muted)]">
                    نام شهر را بنویسید
                  </div>
                )}
                {typed && !exact && filtered.length === 0 && (
                  <div className="px-4 py-6 text-center text-[13px] text-[var(--muted)] leading-7">
                    «{typed}» در لیست نیست.
                    <br />
                    نام شهر را کامل بنویسید و «افزودن شهر» را بزنید.
                  </div>
                )}
              </div>
              {typed && !exact && (
                <div className="shrink-0 border-t border-[var(--line)] p-3 bg-[var(--card)]">
                  <button
                    type="button"
                    onClick={() => pick(typed)}
                    className="w-full py-3.5 rounded-xl bg-[var(--green)] text-white text-[14.5px] font-bold"
                  >
                    افزودن شهر «{typed}»
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${inputCls} flex items-center justify-between gap-2 text-right ${
          open ? "border-[var(--green)] ring-2 ring-[var(--green)]/15" : ""
        }`}
      >
        <span className={`truncate ${value ? "text-[var(--text)]" : "text-[var(--muted)]"}`}>
          {value || "انتخاب شهر"}
        </span>
        <svg
          className={`w-4 h-4 shrink-0 text-[var(--muted)] transition-transform ${open ? "rotate-180" : ""}`}
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>
      {sheet}
    </>
  );
}

function Field({
  label,
  hint,
  children,
  full,
  required,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  full?: boolean;
  required?: boolean;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${full ? "sm:col-span-2" : ""}`}>
      <label className="text-[13px] font-bold text-[var(--text)]">
        {label}
        {required && <span className="text-[var(--red-text)] ms-0.5">*</span>}
        {hint && (
          <span className="font-medium text-[var(--muted)] text-[11.5px] ms-1">({hint})</span>
        )}
      </label>
      {children}
    </div>
  );
}

const inputCls =
  "w-full border-[1.5px] border-[var(--line)] rounded-[10px] px-3.5 py-[11px] text-[13.5px] max-md:text-[16px] outline-none bg-[var(--card)] text-[var(--text)] focus:border-[var(--green)] transition-colors";
