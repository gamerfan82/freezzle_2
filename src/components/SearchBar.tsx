"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { getTrimsForModel, hasRealTrims } from "@/lib/carSpecs";

// تبدیل اعداد انگلیسی به فارسی
const toFa = (n: string | number) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

const cities = [
  { v: "All", label: "همه مناطق" },
  { v: "qeshm", label: "قشم" },
  { v: "kish", label: "کیش" },
  { v: "aras", label: "ارس" },
  { v: "arvand", label: "اروند" },
  { v: "maku", label: "ماکو" },
  { v: "anzali", label: "انزلی" },
  { v: "chabahar", label: "چابهار" },
  { v: "mazandaran", label: "مازندران" },
  { v: "bushehr", label: "بوشهر" },
  { v: "incheborun", label: "اینچه‌برون" },
  { v: "qasreshirin", label: "قصر شیرین" },
  { v: "other", label: "سایر مناطق" },
];

/** شهرهای وابسته به منطقه آزاد (zoneId) — مشابه برند → مدل */
export const ZONE_CITIES: Record<string, string[]> = {
  qeshm: [
    "همه شهرها",
    "قشم",
    "بندرعباس",
    "میناب",
    "بندرلنگه",
    "رودان",
    "حاجی‌آباد",
    "پارسیان",
    "بندرخمیر",
    "سیریک",
    "جاسک",
    "بستک",
    "درگهان",
    "کنگ",
    "سایر",
  ],
  kish: [
    "همه شهرها",
    "کیش",
    "بندرعباس",
    "میناب",
    "بندرلنگه",
    "رودان",
    "حاجی‌آباد",
    "پارسیان",
    "بندرخمیر",
    "سیریک",
    "جاسک",
    "بستک",
    "کنگ",
    "سایر",
  ],
  arvand: [
    "همه شهرها",
    "آبادان",
    "خرمشهر",
    "اهواز",
    "ماهشهر",
    "بندر امام",
    "شادگان",
    "سوسنگرد",
    "سایر",
  ],
  anzali: [
    "همه شهرها",
    "بندرانزلی",
    "رشت",
    "لاهیجان",
    "لنگرود",
    "رودسر",
    "آستانه اشرفیه",
    "فومن",
    "صومعه‌سرا",
    "تالش",
    "آستارا",
    "سیاهکل",
    "خمام",
    "ماسال",
    "رودبار",
    "سایر",
  ],
  aras: [
    "همه شهرها",
    "جلفا",
    "هادیشهر",
    "تبریز",
    "مرند",
    "اهر",
    "شبستر",
    "آذرشهر",
    "بستان‌آباد",
    "اسکو",
    "سهند",
    "کلیبر",
    "ورزقان",
    "سایر",
  ],
  maku: [
    "همه شهرها",
    "ماکو",
    "بازرگان",
    "شوط",
    "پلدشت",
    "چالدران",
    "سایر",
  ],
  chabahar: ["همه شهرها", "چابهار", "کنارک", "سایر"],
  incheborun: ["همه شهرها", "اینچه‌برون", "گنبدکاووس", "سایر"],
  bushehr: ["همه شهرها", "بوشهر", "سایر"],
  mazandaran: [
    "همه شهرها",
    "ساری",
    "آمل",
    "بابل",
    "قائم‌شهر",
    "بابلسر",
    "نوشهر",
    "چالوس",
    "محمودآباد",
    "فریدونکنار",
    "تنکابن",
    "سایر",
  ],
  qasreshirin: ["همه شهرها", "قصر شیرین", "سایر"],
  other: ["همه شهرها", "سایر"],
};

const bodyTypes = [
  { id: "sedan", label: "سدان", icon: "sedan" },
  { id: "hatchback", label: "هاچ‌بک", icon: "hatchback" },
  { id: "suv", label: "شاسی‌بلند", icon: "suv" },
  { id: "crossover", label: "کراس‌اوور", icon: "crossover" },
  { id: "coupe", label: "کوپه", icon: "coupe" },
  { id: "convertible", label: "کروک", icon: "convertible" },
  { id: "pickup", label: "وانت", icon: "pickup" },
  { id: "van", label: "ون", icon: "van" },
];

const bodyConditions = [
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

const seats = ["۲", "۴", "۵", "۶", "۷", "+۸"];

const regionalSpecs = [
  { id: "gulf", label: "خلیجی" },
  { id: "american", label: "آمریکایی" },
  { id: "european", label: "اروپایی" },
  { id: "japanese", label: "ژاپنی" },
  { id: "chinese", label: "چینی" },
  { id: "korean", label: "کره‌ای" },
  { id: "other", label: "سایر" },
];

const fuelTypes = [
  { id: "petrol", label: "بنزین" },
  { id: "plugin", label: "پلاگین هیبرید" },
  { id: "diesel", label: "دیزل" },
  { id: "hybrid", label: "هیبرید" },
  { id: "electric", label: "برقی" },
];

const cylinders = ["۳", "۴", "۵", "۶", "۸", "۱۰", "۱۲", "۱۶"];

const horsepower = [
  "۰–۹۹",
  "۱۰۰–۱۹۹",
  "۲۰۰–۲۹۹",
  "۳۰۰–۳۹۹",
  "۴۰۰–۴۹۹",
  "۵۰۰–۵۹۹",
  "۶۰۰–۶۹۹",
  "۷۰۰–۷۹۹",
  "۸۰۰–۸۹۹",
  "+۹۰۰",
];

const exteriorColors = [
  { id: "black", label: "مشکی", color: "#1a1a1a" },
  { id: "white", label: "سفید", color: "#f5f5f5" },
  { id: "silver", label: "نقره‌ای", color: "#c0c0c0" },
  { id: "gray", label: "خاکستری", color: "#6b7280" },
  { id: "blue", label: "آبی", color: "#2563eb" },
  { id: "red", label: "قرمز", color: "#dc2626" },
  { id: "bronze", label: "برنز", color: "#cd7f32" },
  { id: "green", label: "سبز", color: "#15803d" },
  { id: "beige", label: "بژ", color: "#d4c4a8" },
  { id: "brown", label: "قهوه‌ای", color: "#7c4a2d" },
  { id: "yellow", label: "زرد", color: "#eab308" },
  { id: "orange", label: "نارنجی", color: "#ea580c" },
  { id: "purple", label: "بنفش", color: "#7c3aed" },
  { id: "gold", label: "طلایی", color: "#d4a017" },
];

const interiorColors = [
  { id: "beige", label: "بژ", color: "#f5f0e6" },
  { id: "black", label: "مشکی", color: "#1a1a1a" },
  { id: "brown", label: "قهوه‌ای", color: "#7c4a2d" },
  { id: "gray", label: "طوسی", color: "#9ca3af" },
  { id: "red", label: "قرمز", color: "#b91c1c" },
  { id: "white", label: "سفید", color: "#f8fafc" },
  { id: "blue", label: "آبی", color: "#1e40af" },
  { id: "cream", label: "کرم", color: "#fef3c7" },
];

const engineCaps = [
  "۰–۹۹۹",
  "۱۰۰۰–۱۴۹۹",
  "۱۵۰۰–۱۹۹۹",
  "۲۰۰۰–۲۴۹۹",
  "۲۵۰۰–۲۹۹۹",
  "۳۰۰۰–۳۴۹۹",
  "۳۵۰۰–۳۹۹۹",
  "۴۰۰۰–۴۴۹۹",
  "۴۵۰۰–۴۹۹۹",
  "+۵۰۰۰",
];

const allFeatures = [
  "دوربین ۳۶۰",
  "چهارچرخ‌محرک",
  "ترمز تطبیقی",
  "هشدار نقطه کور",
  "کروز کنترل تطبیقی",
  "سانروف پانوراما",
  "صندلی چرم",
  "تهویه صندلی",
  "سیستم صوتی پریمیوم",
  "شارژ بی‌سیم",
  "هدآپ دیسپلی",
  "سنسور پارک جلو و عقب",
  "دوربین عقب",
  "کروز کنترل",
  "کنترل پایداری",
  "سیستم کمکی شروع حرکت در سربالایی",
  "فرمان برقی",
  "کلید هوشمند",
  "استارت دکمه‌ای",
  "سیستم ورود بدون کلید",
  "مانیتور لمسی",
  "آینه تاشو برقی",
  "شیشه‌های دودی",
  "رینگ آلومینیومی",
  "سیستم تهویه اتوماتیک",
  "صندلی برقی راننده",
  "صندلی حافظه‌دار",
  "نورپردازی داخلی",
  "سیستم ناوبری",
  "پشتیبانی از Android Auto / CarPlay",
  "دوربین ثبت وقایع",
  "سنسور باران",
  "سنسور نور",
  "کمک‌راننده خط‌نگهدار",
  "تشخیص عابر پیاده",
  "ترمز اضطراری خودکار",
  "ماساژور",
  "ایربگ جلو و جانبی",
  "سردکن و گرم‌کن صندلی",
  "رادار بین خطوط",
];

const brands = [
  { id: "audi", name: "آئودی", models: ["A1", "A3", "A4", "A5", "A6", "A7", "A8", "Q2", "Q3", "Q5", "Q7", "Q8", "TT", "R8", "e-tron", "e-tron GT", "Q4 e-tron", "Q6 e-tron", "S3", "S4", "S5", "S6", "S7", "S8", "RS3", "RS4", "RS5", "RS6", "RS7", "RS Q8"] },
  { id: "acura", name: "آکورا", models: ["ILX", "TLX", "RLX", "MDX", "RDX", "ADX", "Integra", "NSX", "ZDX", "CDX", "RDX Type S", "MDX Type S"] },
  { id: "opel", name: "اپل", models: ["آسترا", "کورسا", "اینسیگنیا", "موکا", "گراندلند", "کروس‌لند", "آدام", "مریاو", "زافیرا", "ویوارو", "کامبو"] },
  { id: "skoda", name: "اشکودا", models: ["فابیا", "اسکالا", "اکتاویا", "سوپرب", "کامیک", "کاروک", "کودیاک", "الروک", "سیتیگو", "راپید", "ییتی"] },
  { id: "astonmartin", name: "استون مارتین", models: ["DB11", "DB12", "Vantage", "DBS", "DBX", "DBX707", "Valkyrie", "Valhalla", "Rapide", "Vanquish", "Virage"] },
  { id: "infiniti", name: "اینفینیتی", models: ["Q50", "Q60", "Q70", "QX50", "QX55", "QX60", "QX80", "G35", "G37", "FX35", "FX50", "EX35", "M35", "M37"] },
  { id: "isuzu", name: "ایسوزو", models: ["D-Max", "MUX", "Trooper", "Rodeo", "Ascender", "i-Series"] },
  { id: "bmw", name: "بی‌ام‌و", models: ["سری ۱", "سری ۲", "سری ۳", "سری ۴", "سری ۵", "سری ۶", "سری ۷", "سری ۸", "X1", "X2", "X3", "X4", "X5", "X6", "X7", "XM", "Z4", "iX", "i4", "i5", "i7", "iX1", "iX2", "iX3", "M2", "M3", "M4", "M5", "M8", "X3 M", "X4 M", "X5 M", "X6 M"] },
  { id: "byd", name: "بی‌وای‌دی", models: ["اتو ۳", "سونگ پلاس", "سونگ L", "هان", "تانگ", "سیل", "دولفین", "سیل یون", "یوان پلاس", "تانگ DM-i", "هان EV", "سی لایت"] },
  { id: "bentley", name: "بنتلی", models: ["کانتیننتال GT", "کانتیننتال GTC", "فلایینگ اسپور", "بنتایگا", "مولسان", "آژور", "بروکلندز", "آرnage"] },
  { id: "porsche", name: "پورشه", models: ["۹۱۱", "۷۱۸ باکستر", "۷۱۸ کیمن", "کایین", "ماکان", "پانامرا", "تایکان", "۹۱۸ اسپایدر", "کاررا GT", "۹۱۱ توربو", "۹۱۱ GT3", "۹۱۱ GT2 RS"] },
  { id: "peugeot", name: "پژو", models: ["۲۰۸", "۲۰۰۸", "۳۰۸", "۳۰۰۸", "۵۰۸", "۵۰۰۸", "۴۰۸", "۳۰۱", "۲۰۷", "۴۰۶", "۴۰۷", "۶۰۷", "پارتنر", "ریفتر", "اکس‌پرت"] },
  { id: "tesla", name: "تسلا", models: ["Model 3", "Model Y", "Model S", "Model X", "Cybertruck", "Roadster", "Semi", "Model S Plaid", "Model X Plaid"] },
  { id: "toyota", name: "تویوتا", models: ["کرولا", "کمری", "یاریس", "آوالون", "پریوس", "راو۴", "هایلندر", "فورچونر", "لندکروزر", "پرادو", "هایلوکس", "تاکوما", "تاندرا", "سی‌اچ‌آر", "کراون", "سوپرا", "۸۶", "هایس", "سی‌یننا", "ونزا", "بِی‌زد۴ایکس"] },
  { id: "jac", name: "جک", models: ["S3", "S5", "S7", "J4", "J5", "J7", "T6", "T8", "T9", "X7", "JS4", "JS6", "iEV"] },
  { id: "jaguar", name: "جگوار", models: ["XE", "XF", "XJ", "F-Type", "F-Pace", "E-Pace", "I-Pace", "XK", "S-Type", "X-Type"] },
  { id: "jeep", name: "جیپ", models: ["رانگلر", "چروکی", "گرند چروکی", "کامپس", "رنیگید", "گلا‌دیاتور", "واگنیر", "گرند واگنیر", "پاتریوت", "لیبرتی", "کماندر"] },
  { id: "geely", name: "جیلی", models: ["کولری", "امگرند", "آطلس", "آطلس پرو", "مونجارو", "پریفیس", "جِی‌کی", "بِین‌ریو", "ویژن"] },
  { id: "gmc", name: "جی‌ام‌سی", models: ["یوکان", "یوکان XL", "سیرا", "تررین", "آکادیا", "کانیون", "هامِر EV", "ساوانا"] },
  { id: "genesis", name: "جنسیس", models: ["G70", "G80", "G90", "GV60", "GV70", "GV80", "Electrified G80", "Electrified GV70"] },
  { id: "changan", name: "چانگان", models: ["CS15", "CS35", "CS55", "CS75", "CS85", "CS95", "UNI-T", "UNI-K", "UNI-V", "Eado", "Alsvin", "Hunter"] },
  { id: "chery", name: "چری", models: ["آریزو ۵", "آریزو ۶", "آریزو ۸", "تیگو ۲", "تیگو ۴", "تیگو ۵", "تیگو ۷", "تیگو ۸", "تیگو ۹", "آریزو GX", "Arrizo 5e", "eQ"] },
  { id: "dodge", name: "دوج", models: ["چلنجر", "چارجر", "دورانگو", "رم ۱۵۰۰", "رم ۲۵۰۰", "رم ۳۵۰۰", "هورنت", "ویپر", "کالیبر", "آونجر", "نیترو"] },
  { id: "renault", name: "رنو", models: ["کلیو", "مگان", "کپچر", "کادجار", "کولئوس", "داستر", "تالیسمان", "سیمبول", "ساندرو", "لوگان", "اسپاس", "کانگو", "ترا فیک", "مگان RS"] },
  { id: "rollsroyce", name: "رولز رویس", models: ["فانتوم", "گست", "کولینان", "ریس", "اسپکتور", "داون", "ریث", "سولِیس", "سیلور شادو", "کورنیش"] },
  { id: "ssangyong", name: "سانگ‌یانگ", models: ["رکستون", "تیوولی", "کوراندو", "موسو", "اکتیون", "کایرون", "چیرمن", "رودئوس", "تورِس"] },
  { id: "subaru", name: "سوبارو", models: ["ایمپرزا", "لگاسی", "اوتبک", "فارستر", "ایکس‌وی", "کروزترک", "آسنت", "BRZ", "WRX", "WRX STI", "لِوورگ"] },
  { id: "suzuki", name: "سوزوکی", models: ["سوئیفت", "بالنو", "سیاز", "ویتارا", "گرند ویتارا", "جیمنی", "اسکودو", "اس‌کراس", "ایگنیس", "سلریو", "آلتو", "واگون آر"] },
  { id: "citroen", name: "سیتروئن", models: ["C3", "C4", "C5", "C5 Aircross", "C3 Aircross", "برلینگو", "C-Elysee", "C1", "C4 Cactus", "اسپیس‌تورر", "جامپی", "اِکس‌انتیا"] },
  { id: "chevrolet", name: "شورولت", models: ["اسپارک", "سونیک", "کروز", "مالیبو", "ایمپالا", "کامارو", "کوروِت", "تاهو", "سابوربن", "تراورس", "اکوئینوکس", "تریل‌بلیزر", "سیلورADO", "کلرادو", "بولت", "اوپترا"] },
  { id: "ferrari", name: "فراری", models: ["۴۸۸", "۴۸۸ پیستا", "F8 تریبوتو", "SF90 استراداله", "SF90 اسپایدر", "روما", "پوروسانگه", "۲۹۶ GTB", "۲۹۶ GTS", "۸۱۲ سوپرفست", "۸۱۲ GTS", "F12", "LaFerrari", "Enzo", "California", "Portofino", "GTC4Lusso", "Monza SP"] },
  { id: "fiat", name: "فیات", models: ["۵۰۰", "۵۰۰X", "۵۰۰L", "پاندا", "تیپو", "دوبلو", "پونتو", "براوو", "لینِآ", "کوئبو", "اسکودو", "تالانگو"] },
  { id: "ford", name: "فورد", models: ["فیستا", "فوکوس", "مونتئو", "فیوژن", "موستانگ", "اکسپلورر", "اج", "اِسکیپ", "اِکواسپورت", "رنجر", "F-150", "F-250", "برونکو", "ماوریک", "ترانزیت", "توروس", "GT"] },
  { id: "volkswagen", name: "فولکس‌واگن", models: ["پولو", "گلف", "جتا", "پاسات", "آرتئون", "تیگوان", "توارگ", "اطلس", "تی‌راک", "تی‌کراس", "آید.۳", "آید.۴", "آید.۵", "آید.۷", "آپ!", "بیتل", "سی‌سی", "شیروکو"] },
  { id: "cadillac", name: "کادیلاک", models: ["CT4", "CT5", "CT6", "XT4", "XT5", "XT6", "اسکالید", "اسکالید ESV", "لیرا", "اِلس‌دی", "اِتس", "اس‌آر‌ایکس", "سی‌تی‌اس"] },
  { id: "kia", name: "کیا", models: ["پیکانتو", "ریو", "سراتو", "فورته", "اپتیما", "کادنزا", "استینگر", "اسپورتیج", "سورنتو", "تلوراید", "سلتوس", "نیرو", "سول", "کارنیوال", "اِو۶", "اِو۹", "کِی۵"] },
  { id: "greatwall", name: "گریت‌وال", models: ["هاوال H6", "هاوال H9", "هاوال جولیان", "پو", "وِی", "تانک ۳۰۰", "تانک ۵۰۰", "اورا", "وینگل"] },
  { id: "lamborghini", name: "لامبورگینی", models: ["اوروس", "اوروس پرفورمانته", "هوراکان", "هوراکان اِوو", "هوراکان استوجادا", "اونتادور", "اونتادور اس‌وی‌جی", "روئلتو", "گالاردو", "موراسیه‌لاگو", "کانتاش", "سیان"] },
  { id: "lexus", name: "لکسوس", models: ["IS", "ES", "GS", "LS", "RC", "LC", "UX", "NX", "NX 200h", "NX 250", "NX 350", "NX 350h", "NX 450h+", "RX", "RX 350", "RX 500h", "GX", "LX", "LX 600", "TX", "CT", "LFA"] },
  { id: "landrover", name: "لندروور", models: ["رنج‌روور", "رنج‌روور اسپرت", "رنج‌روور ولار", "رنج‌روور ایووک", "دیسکاوری", "دیسکاوری اسپرت", "دیفندر", "دیفندر ۹۰", "دیفندر ۱۱۰", "دیفندر ۱۳۰", "فری‌لندر"] },
  { id: "lincoln", name: "لینکلن", models: ["ناویگیتور", "آویاتور", "کورسایر", "نوتیلوس", "کانتیننتال", "ام‌کی‌زد", "ام‌کی‌ایکس", "ام‌کی‌سی", "تاون‌کار"] },
  { id: "maserati", name: "مازراتی", models: ["گیبلی", "کواتروپورته", "لوانته", "MC20", "گرن‌توریسمو", "گرنکبریو", "گرکاله", "الفیِری", "کوبانگ"] },
  { id: "maybach", name: "میباخ", models: ["S 580", "S 680", "GLS 600", "EQS SUV", "۵۷", "۶۲", "۵۷S", "۶۲S", "S 650", "S 560", "Exelero"] },
  { id: "mercedes", name: "مرسدس بنز", models: ["A کلاس", "B کلاس", "C کلاس", "E کلاس", "S کلاس", "CLA", "CLS", "GLA", "GLB", "GLC", "GLE", "GLS", "G کلاس", "SL", "SLC", "AMG GT", "EQA", "EQB", "EQC", "EQE", "EQS", "EQE SUV", "EQS SUV", "V کلاس", "اسپرینتر"] },
  { id: "mazda", name: "مزدا", models: ["مزدا ۲", "مزدا ۳", "مزدا ۶", "CX-3", "CX-30", "CX-5", "CX-50", "CX-60", "CX-70", "CX-8", "CX-9", "CX-90", "MX-5", "MX-30", "BT-50"] },
  { id: "mclaren", name: "مک‌لارن", models: ["۵۷۰S", "۶۰۰LT", "۶۲۰R", "۷۲۰S", "۷۶۵LT", "آرتورا", "GT", "سننا", "اِلوا", "اسپیدتیل", "P1", "F1", "۶۵۰S", "۶۷۵LT"] },
  { id: "mg", name: "ام‌جی", models: ["۳", "۵", "۶", "ZS", "HS", "RX5", "RX8", "One", "Marvel R", "Cyberster", "GT"] },
  { id: "mitsubishi", name: "میتسوبیشی", models: ["میرَژ", "لنسر", "گالانت", "اوتلندر", "اوتلندر PHEV", "ASX", "اکلیپس کراس", "پاجرو", "پاجرو اسپرت", "L200", "ترایتون", "دلیکا", "آی‌می‌اِو"] },
  { id: "mini", name: "مینی", models: ["Cooper", "Cooper S", "Cooper SE", "John Cooper Works", "Countryman", "Clubman", "Paceman", "Convertible", "Coupe", "Roadster"] },
  { id: "nissan", name: "نیسان", models: ["میکرا", "سانی", "آلتیما", "ماکسیما", "سنترا", "جوک", "قاشقای", "ایکس‌تریل", "روگ", "مورانو", "پاترول", "آرمادا", "ناوارا", "فرونتیِر", "لیف", "آریا", "ز", "GT-R", "۳۷۰Z"] },
  { id: "haval", name: "هاوال", models: ["H2", "H6", "H6 GT", "H9", "Jolion", "Dargo", "F7", "F7x", "M6", "Big Dog", "Coolbear"] },
  { id: "honda", name: "هوندا", models: ["سیتی", "سیویک", "آکورد", "جز", "سی‌آر‌وی", "اچ‌آر‌وی", "پایلوت", "پاسپورت", "ریج‌لاین", "اودیسی", "ای‌ان‌وی", "سی‌آر‌زی", "اس۲۰۰۰", "ان‌اس‌ایکس"] },
  { id: "hyundai", name: "هیوندای", models: ["آی۱۰", "آی۲۰", "اکسنت", "النترا", "سوناتا", "آزلرا", "توسان", "سانتافه", "پالیسید", "کونا", "ونِیو", "آیونیک", "آیونیک ۵", "آیونیک ۶", "آیونیک ۷", "کونا الکتریک", "استاریا", "اچ‌وان"] },
  { id: "volvo", name: "ولوو", models: ["S60", "S90", "V60", "V90", "XC40", "XC60", "XC90", "C40", "EX30", "EX90", "C30", "S40", "V40", "XC70"] },
].sort((a, b) => a.name.localeCompare(b.name, "fa"));

export type FilterState = {
  /** منطقه آزاد / پلاک (zoneId) */
  city: string;
  /** شهرهای انتخاب‌شده وابسته به منطقه آزاد — چندانتخابی؛ خالی = همه شهرها */
  cityNames: string[];
  keyword: string;
  brand: string;
  model: string;
  /** تریم / نسخه (مثلاً S450، VXR، GXR) — اختیاری */
  trim: string;
  priceFrom: string;
  priceTo: string;
  yearFrom: string;
  yearTo: string;
  kmFrom: string;
  kmTo: string;
  areaText: string;
  bodyTypes: string[];
  bodyConditions: string[];
  seats: string[];
  regional: string[];
  keywords: string;
  fuel: string[];
  cylinders: string[];
  horsepower: string[];
  exterior: string[];
  interior: string[];
  engine: string[];
  features: string[];
  /** "" | "dealer" | "private" */
  sellerType: string;
  dealerName: string;
};

/** نرمال‌سازی cityNames از دادهٔ قدیمی (رشته) یا آرایه */
export function normalizeCityNames(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((x) => typeof x === "string" && x && x !== "All" && x !== "همه شهرها");
  }
  if (typeof raw === "string" && raw && raw !== "All" && raw !== "همه شهرها") {
    return [raw];
  }
  return [];
}

export const initialFilters: FilterState = {
  city: "All",
  cityNames: [],
  keyword: "",
  brand: "",
  model: "",
  trim: "",
  priceFrom: "",
  priceTo: "",
  yearFrom: "",
  yearTo: "",
  kmFrom: "",
  kmTo: "",
  areaText: "",
  bodyTypes: [],
  bodyConditions: [],
  seats: [],
  regional: [],
  keywords: "",
  fuel: [],
  cylinders: [],
  horsepower: [],
  exterior: [],
  interior: [],
  engine: [],
  features: [],
  sellerType: "",
  dealerName: "",
};

function BodyIcon({ type }: { type: string }) {
  const src = `/body-icons/${type}.png`;
  return (
    <img
      src={src}
      alt={type}
      className="w-14 h-9 object-contain"
      draggable={false}
    />
  );
}

/** نام فایل لوگوی هر برند داخل public/brand-icons/ (همان نام فایل‌های دانلودشده) */
const brandLogoFile: Record<string, string> = {
  acura: "acura-logo-1989.png",
  astonmartin: "Aston Martin.png",
  audi: "audi-logo-2016.png",
  bentley: "bentley-logo-2025.png",
  bmw: "bmw-logo-2020-1.png",
  byd: "byd-logo-2022.png",
  cadillac: "cadillac-logo-2021.png",
  changan: "changan-logo-2020.png",
  chery: "chery-logo-2023.png",
  chevrolet: "chevrolet-logo-2013.png",
  citroen: "citroen.png",
  dodge: "dodge-logo-2010.png",
  ferrari: "ferrari-logo-2002.png",
  fiat: "fiat-logo-2020.png",
  ford: "ford-logo-2017.png",
  geely: "geely-logo-2023.png",
  genesis: "genesis-logo-2020.png",
  gmc: "gmc-logo.png",
  greatwall: "Great Wall.png",
  haval: "haval-logo-2023.png",
  honda: "honda-logo-2000-3d.png",
  hyundai: "hyundai-logo-2011.png",
  infiniti: "infiniti-logo-2023.png",
  isuzu: "isuzu-logo-1991.png",
  jac: "jac-logo-2016.png",
  jaguar: "jaguar-logo-2021.png",
  jeep: "jeep-logo-1993.png",
  kia: "kia-logo-2021.png",
  lamborghini: "lamborghini-logo-1998.png",
  landrover: "landrover.png",
  lexus: "lexus-logo-1989.png",
  lincoln: "lincoln-logo-2012.png",
  maserati: "maserati-logo-2020.png",
  maybach: "maybach-logo-1997.png",
  mazda: "mazda-logo-2018.v.png",
  mclaren: "mclaren-logo-2018.png",
  mercedes: "mercedes-benz-logo-2011.png",
  mg: "mg-logo-2021.png",
  mini: "mini-logo-2018.png",
  mitsubishi: "mitsubishi-logo-1985.png",
  nissan: "nissan-logo-2020.png",
  opel: "opel-logo-2023.png",
  peugeot: "peugeot-logo-2021.png",
  porsche: "porsche-logo-2014.png",
  renault: "renault-logo-2021.png",
  rollsroyce: "Rolls-Royce.png",
  skoda: "skoda-logo.png",
  ssangyong: "ssangyong-logo-2001.png",
  subaru: "subaru-logo-2019.png",
  suzuki: "suzuki-logo-1958.png",
  tesla: "tesla-logo-2007.png",
  toyota: "toyota-logo-2020.png",
  volkswagen: "volkswagen-logo-2019.png",
  volvo: "volvo-logo-2021.png",
};

/** لوگو برند از /brand-icons/ — اگر نبود حرف اول نشان داده می‌شود */
function BrandIcon({ id, name }: { id: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const file = brandLogoFile[id];
  // این برندها لوگوشون پس‌زمینه سفید داره؛ با multiply سفید با پس‌زمینه قاطی می‌شه
  const whiteBgLogos = ["citroen", "greatwall", "landrover", "lincoln", "mercedes", "maserati", "mclaren"];
  if (!file || failed) {
    return (
      <span className="text-[13px] font-bold text-[var(--text)]">
        {name.charAt(0)}
      </span>
    );
  }
  return (
    <img
      src={`/brand-icons/${encodeURIComponent(file).replace(/%2F/g, "/")}`}
      alt={name}
      className={`w-full h-full object-contain p-1${whiteBgLogos.includes(id) ? " mix-blend-multiply" : ""}`}
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}

type SearchBarProps = {
  onCityChange?: (cityValue: string, cityLabel: string) => void;
  onFiltersChange?: (filters: FilterState) => void;
  /** مقدار اولیه‌ای که از جستجوی ذخیره‌شده می‌آید */
  defaultFilters?: FilterState;
};

export default function SearchBar({
  onCityChange,
  onFiltersChange,
  defaultFilters,
}: SearchBarProps) {
  const [filters, setFilters] = useState<FilterState>(() =>
    defaultFilters ? { ...initialFilters, ...defaultFilters } : initialFilters
  );
  const [openField, setOpenField] = useState<string | null>(null);
  const [tempFilters, setTempFilters] = useState<FilterState>(() =>
    defaultFilters ? { ...initialFilters, ...defaultFilters } : initialFilters
  );
  const [tempCity, setTempCity] = useState(defaultFilters?.city ?? "All");
  const [tempCityNames, setTempCityNames] = useState<string[]>(() =>
    normalizeCityNames(defaultFilters?.cityNames)
  );
  /** مرحله پنل پلاک: zone = لیست مناطق | cities = لیست شهرها با چک‌باکس */
  const [cityStep, setCityStep] = useState<"zone" | "cities">("zone");
  /** فقط موبایل: پنل برند/مدل داخل «فیلترها» باز است؟ */
  const [advBrandOpen, setAdvBrandOpen] = useState(false);
  /** فقط موبایل: صفحه انتخاب پلاک/شهر داخل «فیلترها» (بدون خروج از فیلترها) */
  const [advCityView, setAdvCityView] = useState(false);
  useEffect(() => {
    if (openField === "advanced") {
      setTempCityNames(normalizeCityNames(filters.cityNames));
      setSelectedBrandId(null);
      setSelectedModelName(null);
      setBrandSearch("");
    }
    setAdvBrandOpen(false);
    setAdvCityView(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openField]);

  const [brandSearch, setBrandSearch] = useState("");
  const [selectedBrandId, setSelectedBrandId] = useState<string | null>(() => {
    if (defaultFilters?.brand) {
      const found = brands.find((b) => b.name === defaultFilters.brand);
      return found ? found.id : null;
    }
    return null;
  });
  /** مدل انتخاب‌شده در مرحله میانی (قبل از تریم) — null یعنی هنوز مدل انتخاب نشده */
  const [selectedModelName, setSelectedModelName] = useState<string | null>(null);

  const [bodyExpanded, setBodyExpanded] = useState(false);
  const [bodyCondExpanded, setBodyCondExpanded] = useState(false);
  const [extColorExpanded, setExtColorExpanded] = useState(false);
  const [intColorExpanded, setIntColorExpanded] = useState(false);
  const [engineExpanded, setEngineExpanded] = useState(false);
  const [hpExpanded, setHpExpanded] = useState(false);
  const [cylExpanded, setCylExpanded] = useState(false);
  const [featuresExpanded, setFeaturesExpanded] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const barRef = useRef<HTMLDivElement>(null);
  const mobileSheetRef = useRef<HTMLDivElement>(null);
  const mobileContentScrollRef = useRef<HTMLDivElement>(null);
  const mobileBrandListScrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const lastDefaultRef = useRef<string>("");
  const lastEmittedRef = useRef<string>("");

  // موبایل: با رفتن به مرحله مدل/تریم اسکرول از بالا شروع شود
  useEffect(() => {
    if (!(openField === "brand" || (openField === "advanced" && advBrandOpen))) return;
    mobileContentScrollRef.current?.scrollTo({ top: 0, left: 0 });
    mobileBrandListScrollRef.current?.scrollTo({ top: 0, left: 0 });
  }, [openField, selectedBrandId, selectedModelName, advBrandOpen]);

  // وقتی defaultFilters از بیرون تغییر کرد (مثلاً بعد از ریمونت)، state داخلی را همگام کن
  useEffect(() => {
    if (!defaultFilters) return;
    const key = JSON.stringify(defaultFilters);
    if (key === lastDefaultRef.current) return;
    lastDefaultRef.current = key;

    // فیلدهای جدید (مثل areaText) ممکن است در دادهٔ ذخیره‌شده نباشند
    const normalized: FilterState = {
      ...initialFilters,
      ...defaultFilters,
      cityNames: normalizeCityNames(
        (defaultFilters as FilterState & { cityName?: string }).cityNames ??
          (defaultFilters as FilterState & { cityName?: string }).cityName
      ),
    };
    setFilters(normalized);
    setTempFilters(normalized);
    setTempCity(normalized.city ?? "All");
    setTempCityNames(normalized.cityNames);
    if (normalized.brand) {
      const found = brands.find((b) => b.name === normalized.brand);
      setSelectedBrandId(found ? found.id : null);
    } else {
      setSelectedBrandId(null);
    }
    setSelectedModelName(null);
  }, [defaultFilters]);

  useEffect(() => {
    const key = JSON.stringify(filters);
    if (key === lastEmittedRef.current) return;
    lastEmittedRef.current = key;
    onFiltersChange?.(filters);
  }, [filters, onFiltersChange]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      // پنل موبایل خارج از barRef است؛ کلیک داخل آن نباید فیلد را ببندد
      if (mobileSheetRef.current && mobileSheetRef.current.contains(target)) return;
      if (barRef.current && !barRef.current.contains(target)) setOpenField(null);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // قفل اسکرول صفحه وقتی شیت موبایل باز است (فقط زیر md)
  useEffect(() => {
    if (!openField) return;
    if (typeof window === "undefined") return;
    if (!window.matchMedia("(max-width: 767px)").matches) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [openField]);

  // وقتی sentinel از زیر هدر خارج شد → نوار جمع‌شده و چسبیده
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setScrolled(!entry.isIntersecting);
      },
      {
        root: null,
        rootMargin: "-72px 0px 0px 0px",
        threshold: 0,
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);


  // لینک‌های #search-section (فوتر و ...) → اسکرول به نوار فیلتر
  // فقط در اولین mount اگر در حال restore اسکرول لیست باشیم، اسکرول hash را رد کن
  useEffect(() => {
    let skipOnce = false;
    try {
      skipOnce = !!(
        sessionStorage.getItem("freezzle_list_scroll") ||
        sessionStorage.getItem("freezzle_restoring_scroll")
      );
    } catch {
      /* ignore */
    }

    const tryScroll = () => {
      const el = document.getElementById("search-section");
      if (!el) return false;
      const headerOffset = 72;
      const y = el.getBoundingClientRect().top + window.scrollY - headerOffset;
      window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
      return true;
    };

    const go = () => {
      if (typeof window === "undefined") return;
      if (window.location.hash !== "#search-section") return;
      if (skipOnce) {
        skipOnce = false;
        return;
      }
      requestAnimationFrame(() => {
        if (!tryScroll()) setTimeout(tryScroll, 50);
      });
      setTimeout(tryScroll, 120);
      setTimeout(tryScroll, 280);
    };

    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);

  /** بعد از اعمال فیلتر: برو به نوار جستجو (نه بالای هیرو) */
  const scrollToTop = () => {
    const el = sentinelRef.current || barRef.current;
    if (el) {
      const headerOffset = 72; // ارتفاع هدر ثابت
      const y =
        el.getBoundingClientRect().top + window.scrollY - headerOffset;
      window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const toggleField = useCallback(
    (key: string) => {
      setOpenField((prev) => {
        if (prev === key) return null;
        if (key === "advanced") {
          setTempFilters(filters);
          setTempCity(filters.city);
          setBodyExpanded(false);
          setExtColorExpanded(false);
          setIntColorExpanded(false);
          setEngineExpanded(false);
          setHpExpanded(false);
          setCylExpanded(false);
          setFeaturesExpanded(false);
        }
        if (key === "city") {
          setTempCity(filters.city);
          setTempCityNames(normalizeCityNames(filters.cityNames));
          // فقط مناطق دارای لیست شهر → مرحله شهر؛ سایر مناطق / همه → همان لیست مناطق
          setCityStep(
            filters.city && filters.city !== "All" && filters.city !== "other"
              ? "cities"
              : "zone"
          );
        }
        if (key === "brand") {
          setBrandSearch("");
          const found = brands.find((b) => b.name === filters.brand);
          setSelectedBrandId(found ? found.id : null);
        }
        return key;
      });
    },
    [filters]
  );

  /** نمایش فشرده قیمت در نوار فیلتر — بدون کلمه تومان */
  const priceCompact = (n: number) => {
    if (n >= 1_000_000_000) {
      const b = n / 1_000_000_000;
      const str = Number.isInteger(b) ? String(b) : b.toFixed(1).replace(/\.0$/, "");
      return `${toFa(str)} میلیارد`;
    }
    if (n >= 1_000_000) {
      const m = n / 1_000_000;
      const str = Number.isInteger(m) ? String(m) : m.toFixed(1).replace(/\.0$/, "");
      return `${toFa(str)} میلیون`;
    }
    return toFa(n.toLocaleString("en-US"));
  };

  const rangeLabel = (from: string, to: string, unit: "currency" | "km" | "plain" = "plain") => {
    if (!from && !to) return "انتخاب کنید";
    if (unit === "currency") {
      const fromText = from ? priceCompact(Number(from)) : null;
      const toText = to ? priceCompact(Number(to)) : null;
      if (fromText && toText) return `${fromText} – ${toText}`;
      if (fromText) return fromText;
      return toText!;
    }
    if (unit === "km") {
      // کیلومتر با جداکننده سه‌رقمی
      const fromText = from ? formatGrouped(from) : null;
      const toText = to ? formatGrouped(to) : null;
      if (fromText && toText) return `${fromText} – ${toText}`;
      if (fromText) return fromText;
      return toText!;
    }
    // سال — بدون جداکننده
    const fromText = from ? toFa(from) : null;
    const toText = to ? toFa(to) : null;
    if (fromText && toText) return `${fromText} – ${toText}`;
    if (fromText) return fromText;
    return toText!;
  };

  /** برچسب ترکیبی پلاک منطقه + شهر(ها) در یک فیلتر */
  const zoneCityLabel = () => {
    const zone = cities.find((c) => c.v === filters.city)?.label || "همه مناطق";
    const names = filters.cityNames || [];
    if (filters.city && filters.city !== "All" && names.length > 0) {
      if (names.length === 1) return `${zone} · ${names[0]}`;
      if (names.length === 2) return `${zone} · ${names[0]}، ${names[1]}`;
      return `${zone} · ${toFa(names.length)} شهر`;
    }
    return zone;
  };
  const tempAvailableCities =
    tempCity && tempCity !== "All" ? ZONE_CITIES[tempCity] || [] : [];

  const brandModelLabel = () => {
    if (filters.brand && filters.model && filters.trim)
      return `${filters.brand} ${filters.model} ${filters.trim}`;
    if (filters.brand && filters.model) return `${filters.brand} ${filters.model}`;
    if (filters.brand) return filters.brand;
    if (filters.keyword) return filters.keyword;
    // در حالت جمع‌شده متن کوتاه‌تر تا وسط کلمه بریده نشود؛ کلمه «جستجو» حفظ می‌شود
    return scrolled ? "جستجوی برند/مدل" : "جستجوی برند یا مدل";
  };

  const clearBrandModel = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFilters((p) => ({
      ...p,
      brand: "",
      model: "",
      trim: "",
      keyword: "",
    }));
    setSelectedBrandId(null);
    setSelectedModelName(null);
    setBrandSearch("");
  };

  const applyCity = () => {
    const nextNames =
      !tempCity || tempCity === "All" ? [] : normalizeCityNames(tempCityNames);
    setFilters((p) => ({
      ...p,
      city: tempCity,
      cityNames: nextNames,
    }));
    const label = cities.find((c) => c.v === tempCity)?.label || "همه مناطق";
    onCityChange?.(tempCity, label);
    setOpenField(null);
    scrollToTop();
  };

  /** انتخاب منطقه — به صفحه شهرها می‌رود (مگر همه مناطق / سایر مناطق) */
  const selectTempZone = (zoneId: string) => {
    if (zoneId !== tempCity) {
      setTempCity(zoneId);
      setTempCityNames([]);
    } else {
      setTempCity(zoneId);
    }
    // «همه مناطق» و «سایر مناطق» شهر ندارند — در همین مرحله می‌مانند
    if (zoneId === "All" || zoneId === "other") {
      setCityStep("zone");
    } else {
      setCityStep("cities");
    }
  };

  /** چندانتخابی شهر — «همه شهرها» لیست را خالی می‌کند */
  const toggleTempCityName = (name: string) => {
    if (name === "همه شهرها") {
      setTempCityNames([]);
      return;
    }
    setTempCityNames((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]
    );
  };

  const applyRange = (key: "price" | "year" | "km", from: string, to: string) => {
    if (key === "price") setFilters((p) => ({ ...p, priceFrom: from, priceTo: to }));
    else if (key === "year") setFilters((p) => ({ ...p, yearFrom: from, yearTo: to }));
    else setFilters((p) => ({ ...p, kmFrom: from, kmTo: to }));
    setOpenField(null);
    scrollToTop();
  };

  const clearRange = (key: "price" | "year" | "km") => {
    if (key === "price") setFilters((p) => ({ ...p, priceFrom: "", priceTo: "" }));
    else if (key === "year") setFilters((p) => ({ ...p, yearFrom: "", yearTo: "" }));
    else setFilters((p) => ({ ...p, kmFrom: "", kmTo: "" }));
    setOpenField(null);
    scrollToTop();
  };

  const toggleMulti = (field: keyof FilterState, value: string) => {
    setTempFilters((prev) => {
      const arr = (prev[field] as string[]) || [];
      const next = arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value];
      return { ...prev, [field]: next };
    });
  };

  const applyAdvanced = () => {
    // areaText فقط محل ثبت‌شده توسط کاربر است
    const area = (tempFilters.areaText || "").trim();
    const zoneChanged = tempCity !== filters.city;
    setFilters({
      ...tempFilters,
      city: tempCity,
      // با تغییر منطقه در فیلتر پیشرفته، شهرها ریست شوند
      cityNames: zoneChanged ? [] : filters.cityNames,
      keywords: (tempFilters.keywords || "").trim(),
      areaText: area,
      sellerType: tempFilters.sellerType || "",
      dealerName: (tempFilters.dealerName || "").trim(),
    });
    const label = cities.find((c) => c.v === tempCity)?.label || "همه مناطق";
    onCityChange?.(tempCity, label);
    setOpenField(null);
    scrollToTop();
  };

  const clearAdvanced = () => {
    const cleared = {
      ...tempFilters,
      areaText: "",
      bodyTypes: [],
      bodyConditions: [],
      seats: [],
      regional: [],
      keywords: "",
      fuel: [],
      cylinders: [],
      horsepower: [],
      exterior: [],
      engine: [],
      features: [],
      sellerType: "",
      dealerName: "",
    };
    setTempFilters(cleared);
    setFilters(cleared);
    setOpenField(null);
    scrollToTop();
  };

  const selectBrand = (brandId: string) => {
    setSelectedBrandId(brandId);
    setSelectedModelName(null);
    // جستجو را خالی کن تا همه مدل‌های برند دیده شوند؛ کاربر دوباره می‌تواند مدل را جستجو کند
    setBrandSearch("");
  };

  /** اعمال نهایی برند + مدل (+ تریم اختیاری) */
  const applyBrandModelTrim = (brandName: string, model: string, trim = "") => {
    const parts = [brandName, model, trim].filter(Boolean);
    setFilters((p) => ({
      ...p,
      brand: brandName,
      model,
      trim,
      keyword: parts.join(" "),
    }));
    setBrandSearch("");
    setSelectedBrandId(null);
    setSelectedModelName(null);
    setOpenField(null);
    scrollToTop();
  };

  const selectModel = (model: string) => {
    const brand = brands.find((b) => b.id === selectedBrandId);
    if (!brand) return;
    // اگر تریم واقعی دارد → برو به مرحله تریم
    if (hasRealTrims(brand.name, model)) {
      setSelectedModelName(model);
      setBrandSearch("");
      return;
    }
    applyBrandModelTrim(brand.name, model);
  };

  /** انتخاب تریم (یا «همه تریم‌ها» با trim خالی) */
  const selectTrim = (trim: string) => {
    const brand = brands.find((b) => b.id === selectedBrandId);
    if (!brand || !selectedModelName) return;
    applyBrandModelTrim(brand.name, selectedModelName, trim);
  };

  /** فقط برند — بدون مدل مشخص (همه مدل‌های آن برند) */
  const selectAllModels = () => {
    const brand = brands.find((b) => b.id === selectedBrandId);
    if (!brand) return;
    applyBrandModelTrim(brand.name, "");
  };

  /** انتخاب مستقیم برند + مدل از نتایج جستجو — در صورت وجود تریم، مرحله تریم باز می‌شود */
  const selectBrandAndModel = (brandId: string, model: string) => {
    const brand = brands.find((b) => b.id === brandId);
    if (!brand) return;
    if (hasRealTrims(brand.name, model)) {
      setSelectedBrandId(brandId);
      setSelectedModelName(model);
      setBrandSearch("");
      return;
    }
    applyBrandModelTrim(brand.name, model);
  };

  /** فقط موبایل (داخل فیلترها): انتخاب برند/مدل/تریم در tempFilters؛ با «اعمال فیلترها» نهایی می‌شود */
  const stageBrandModelTrim = (brandName: string, model: string, trim = "") => {
    const parts = [brandName, model, trim].filter(Boolean);
    setTempFilters((p) => ({
      ...p,
      brand: brandName,
      model,
      trim,
      keyword: parts.join(" "),
    }));
    setBrandSearch("");
    setSelectedBrandId(null);
    setSelectedModelName(null);
    setAdvBrandOpen(false);
  };
  const advPickModel = (brandId: string, model: string) => {
    const brand = brands.find((b) => b.id === brandId);
    if (!brand) return;
    if (hasRealTrims(brand.name, model)) {
      setSelectedBrandId(brandId);
      setSelectedModelName(model);
      setBrandSearch("");
      return;
    }
    stageBrandModelTrim(brand.name, model);
  };

  /** تریم‌های مدل انتخاب‌شده در مرحله سوم */
  const currentTrimOptions = useMemo(() => {
    if (!selectedBrandId || !selectedModelName) return [] as string[];
    const brand = brands.find((b) => b.id === selectedBrandId);
    if (!brand) return [];
    return getTrimsForModel(brand.name, selectedModelName);
  }, [selectedBrandId, selectedModelName]);

  const searchQuery = normalizeSearchText(brandSearch);

  /** وقتی جستجو خالی است: همه برندها — وقتی متن دارد: برندهایی که نام‌شان با عبارت شروع می‌شود */
  const filteredBrands = brands.filter((b) => {
    if (!searchQuery) return true;
    return normalizeSearchText(b.name).startsWith(searchQuery);
  });

  /** مدل‌هایی که با عبارت جستجو شروع می‌شوند (برای نمایش مستقیم در نتایج) */
  const matchingModels: { brandId: string; brandName: string; model: string }[] = [];
  if (searchQuery) {
    for (const b of brands) {
      for (const m of b.models) {
        if (normalizeSearchText(m).startsWith(searchQuery)) {
          matchingModels.push({ brandId: b.id, brandName: b.name, model: m });
        }
      }
    }
  }

  const Chevron = ({ open }: { open: boolean }) => (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      className={`opacity-60 transition-transform shrink-0 ${open ? "rotate-180" : ""}`}
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );

  const advancedCount =
    (filters.areaText ? 1 : 0) +
    (filters.bodyTypes?.length ?? 0) +
    (filters.bodyConditions?.length ?? 0) +
    (filters.seats?.length ?? 0) +
    (filters.regional?.length ?? 0) +
    (filters.keywords ? 1 : 0) +
    (filters.fuel?.length ?? 0) +
    (filters.cylinders?.length ?? 0) +
    (filters.horsepower?.length ?? 0) +
    (filters.exterior?.length ?? 0) +
    (filters.engine?.length ?? 0) +
    (filters.features?.length ?? 0) +
    (filters.sellerType ? 1 : 0) +
    (filters.dealerName ? 1 : 0);

  const visibleBody = bodyExpanded ? bodyTypes : bodyTypes.slice(0, 6);
  const visibleBodyConditions = bodyCondExpanded
    ? bodyConditions
    : bodyConditions.slice(0, 6);
  const visibleExtColors = extColorExpanded ? exteriorColors : exteriorColors.slice(0, 6);
  const visibleIntColors = intColorExpanded ? interiorColors : interiorColors.slice(0, 5);
  const visibleEngine = engineExpanded ? engineCaps : engineCaps.slice(0, 6);
  const visibleHp = hpExpanded ? horsepower : horsepower.slice(0, 6);
  const visibleCyl = cylExpanded ? cylinders : cylinders.slice(0, 6);
  const visibleFeatures = featuresExpanded ? allFeatures : allFeatures.slice(0, 8);

  return (
    <>
      {/* نقطهٔ تشخیص: وقتی این از زیر هدر رد شد، نوار جمع می‌شود */}
      <div
        id="search-section"
        ref={sentinelRef}
        className="h-0 w-0 overflow-hidden scroll-mt-[72px]"
        aria-hidden="true"
      />

      <section
        className={`sticky z-40 transition-all duration-300 ease-out top-[56px] md:top-[68px] ${
          scrolled
            ? "bg-transparent pt-1.5 md:pt-3 px-3 md:px-4 lg:px-6 pb-1.5 md:pb-2"
            : "bg-[var(--paper)] pt-2 md:pt-3 px-3 md:px-6 pb-0"
        }`}
      >
        <div
          ref={barRef}
          className={`mx-auto transition-all duration-300 ease-out ${
            scrolled ? "max-w-[1000px]" : "max-w-[1180px]"
          }`}
        >
          {/* ========== موبایل: یک کپسول واحد فیلتر (فقط md به پایین) ========== */}
          <div
            className="md:hidden bg-white border border-[var(--line)] rounded-full shadow-[0_4px_14px_rgba(20,23,28,0.08)] overflow-hidden"
            dir="rtl"
          >
            <div className="flex items-stretch overflow-x-auto scrollbar-hide min-h-[44px]">
              {/* فیلترها */}
              <button
                type="button"
                onClick={() => toggleField("advanced")}
                className={`shrink-0 inline-flex items-center gap-1.5 h-11 px-3.5 text-[13px] font-semibold transition-colors ${
                  advancedCount > 0 || openField === "advanced"
                    ? "text-[var(--green)]"
                    : "text-[var(--text)]"
                }`}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#E11D48"
                  strokeWidth="2.4"
                  className="shrink-0"
                >
                  <path d="M4 5h16l-5.5 7.2V19l-5 2v-8.8L4 5z" />
                </svg>
                فیلترها
                {advancedCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--green)] text-white text-[11px] font-bold flex items-center justify-center">
                    {toFa(advancedCount)}
                  </span>
                )}
              </button>

              {/* خط جداکننده بهتر */}
              <span
                className="shrink-0 self-center w-[1.5px] h-6 bg-[var(--line)] rounded-full mx-0.5"
                aria-hidden
              />

              {/* پلاک منطقه + شهر (یک فیلتر) */}
              <button
                type="button"
                onClick={() => toggleField("city")}
                className={`shrink-0 inline-flex items-center gap-1 h-11 px-3 text-[13px] font-semibold transition-colors ${
                  filters.city !== "All" || openField === "city"
                    ? "text-[var(--green)]"
                    : "text-[var(--text)]"
                }`}
              >
                <span className="truncate max-w-[140px]">{zoneCityLabel()}</span>
              </button>

              <span className="shrink-0 self-center w-px h-5 bg-[var(--line)]" aria-hidden />

              {/* برند / مدل */}
              <button
                type="button"
                onClick={() => toggleField("brand")}
                className="shrink-0 inline-flex flex-col justify-center gap-0 h-11 px-3 min-w-[88px]"
              >
                {filters.brand || filters.keyword ? (
                  <>
                    <span className="text-[11px] font-bold text-[var(--text)] leading-tight">
                      برند و مدل
                    </span>
                    <span className="text-[13px] font-semibold truncate max-w-[120px] leading-tight text-[var(--green)]">
                      {brandModelLabel()}
                    </span>
                  </>
                ) : (
                  <span className="text-[13px] font-semibold text-[var(--text)]">
                    برند و مدل
                  </span>
                )}
              </button>

              <span className="shrink-0 self-center w-px h-5 bg-[var(--line)]" aria-hidden />

              {/* قیمت */}
              <button
                type="button"
                onClick={() => toggleField("price")}
                className={`shrink-0 inline-flex items-center gap-1 h-11 px-3.5 text-[13px] font-semibold transition-colors min-w-[100px] ${
                  filters.priceFrom || filters.priceTo || openField === "price"
                    ? "text-[var(--green)]"
                    : "text-[var(--text)]"
                }`}
              >
                <span className="truncate max-w-[130px]">
                  {filters.priceFrom || filters.priceTo
                    ? rangeLabel(filters.priceFrom, filters.priceTo, "currency")
                    : "محدوده قیمت"}
                </span>
              </button>

              <span className="shrink-0 self-center w-px h-5 bg-[var(--line)]" aria-hidden />

              {/* سال */}
              <button
                type="button"
                onClick={() => toggleField("year")}
                className={`shrink-0 inline-flex items-center justify-center gap-1 h-11 px-4 text-[13px] font-semibold transition-colors min-w-[72px] ${
                  filters.yearFrom || filters.yearTo || openField === "year"
                    ? "text-[var(--green)]"
                    : "text-[var(--text)]"
                }`}
              >
                <span className="truncate max-w-[100px]">
                  {filters.yearFrom || filters.yearTo
                    ? rangeLabel(filters.yearFrom, filters.yearTo, "plain")
                    : "سال"}
                </span>
              </button>

              <span className="shrink-0 self-center w-px h-5 bg-[var(--line)]" aria-hidden />

              {/* کارکرد */}
              <button
                type="button"
                onClick={() => toggleField("km")}
                className={`shrink-0 inline-flex items-center justify-center gap-1 h-11 px-4 text-[13px] font-semibold transition-colors min-w-[80px] ${
                  filters.kmFrom || filters.kmTo || openField === "km"
                    ? "text-[var(--green)]"
                    : "text-[var(--text)]"
                }`}
              >
                <span className="truncate max-w-[120px]">
                  {filters.kmFrom || filters.kmTo
                    ? rangeLabel(filters.kmFrom, filters.kmTo, "km")
                    : "کارکرد"}
                </span>
              </button>
            </div>
          </div>

          {/* ========== دسکتاپ: نوار سفید گرد — بدون تغییر منطق/ظاهر ========== */}
          <div
            className={`hidden md:flex bg-white border border-[var(--line)] items-stretch relative rounded-full transition-all duration-300 ease-out ${
              scrolled
                ? "shadow-[0_8px_28px_rgba(20,23,28,0.12)] min-h-[52px] ring-1 ring-black/5"
                : "shadow-[0_6px_18px_rgba(20,23,28,0.06)] min-h-[64px]"
            }`}
          >
            {/* پلاک منطقه + شهر (سلسله‌مراتبی مثل برند → مدل) */}
            <div
              className={`flex-1 min-w-0 relative cursor-pointer border-e border-[var(--line)] ${scrolled ? "ps-4" : "ps-6"} ${openField === "city" ? "z-30" : ""}`}
              onClick={() => toggleField("city")}
            >
              <div className={`flex flex-col justify-center h-full transition-all duration-200 ${scrolled ? "px-3.5 py-2 gap-0.5" : "px-5 py-3.5 gap-1"}`}>
                <div className={`font-bold text-[var(--text)] ${scrolled ? "text-[11px]" : "text-[12px]"}`}>پلاک منطقه / شهر</div>
                <div
                  className={`text-[14.5px] flex items-center justify-between gap-1.5 whitespace-nowrap overflow-hidden ${filters.city !== "All" ? "text-[var(--green)] font-semibold" : "text-[var(--muted)]"}`}
                >
                  <span className="truncate">{zoneCityLabel()}</span>
                  <Chevron open={openField === "city"} />
                </div>
              </div>
              {openField === "city" && (
                <div
                  className="absolute top-[calc(100%+10px)] start-0 w-[340px] max-h-[min(70vh,560px)] bg-[var(--card)] border border-[var(--line)] rounded-2xl shadow-[0_14px_40px_rgba(20,23,28,0.18)] z-50 flex flex-col overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* هدر با بازگشت — مثل برند → مدل */}
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--line)] shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (cityStep === "cities") {
                          setCityStep("zone");
                        } else {
                          setOpenField(null);
                        }
                      }}
                      className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-[var(--paper)] text-[var(--text)] transition-colors shrink-0"
                      aria-label="بازگشت"
                    >
                      {cityStep === "cities" ? (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M9 6l6 6-6 6" />
                        </svg>
                      ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                          <path d="M18 6L6 18M6 6l12 12" />
                        </svg>
                      )}
                    </button>
                    <span className="font-bold text-[15px] text-[var(--text)]">
                      {cityStep === "cities"
                        ? `پلاک ${cities.find((c) => c.v === tempCity)?.label || ""}`
                        : "پلاک منطقه / شهر"}
                    </span>
                    <div className="w-10 shrink-0" />
                  </div>

                  {/*
                    الگوی اسکرول مثل پنل فیلتر پیشرفته و برند:
                    dir=ltr روی ظرف اسکرول → نوار اسکرول سمت چپ
                    dir=rtl روی محتوا → متن درست
                  */}
                  <div className="overflow-y-auto flex-1 min-h-0" dir="ltr">
                    <div dir="rtl">
                      {cityStep === "zone" ? (
                        <div className="p-2">
                          <div className="grid grid-cols-2 gap-2 p-1">
                            {cities.map((c) => (
                              <button
                                key={c.v}
                                type="button"
                                onClick={() => selectTempZone(c.v)}
                                className={`${c.v === "other" ? "col-span-2" : ""} px-3.5 py-2.5 rounded-full text-[13.5px] font-medium text-center border-[1.5px] transition-colors ${
                                  tempCity === c.v
                                    ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                    : "border-[var(--line)] text-[var(--text)] hover:border-[var(--muted)]"
                                }`}
                              >
                                {c.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 space-y-1.5">
                          <p className="px-1 pb-2 text-[12px] text-[var(--muted)] leading-relaxed">
                            یک یا چند شهر را انتخاب کنید
                            {tempCityNames.length > 0 && (
                              <span className="text-[var(--green)] font-semibold">
                                {" "}
                                · {toFa(tempCityNames.length)} انتخاب‌شده
                              </span>
                            )}
                          </p>
                          {tempAvailableCities.map((c) => {
                            const selected =
                              c === "همه شهرها"
                                ? tempCityNames.length === 0
                                : tempCityNames.includes(c);
                            return (
                              <button
                                key={c}
                                type="button"
                                onClick={() => toggleTempCityName(c)}
                                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl border-[1.5px] transition-all text-right ${
                                  selected
                                    ? "border-[var(--green)] bg-[var(--green-pale)] shadow-[0_1px_4px_rgba(12,111,106,0.12)]"
                                    : "border-[var(--line)] bg-white hover:border-[var(--muted)] hover:bg-[var(--paper)]"
                                }`}
                              >
                                <span
                                  className={`w-[20px] h-[20px] rounded-md border-[1.5px] flex items-center justify-center shrink-0 transition-colors ${
                                    selected
                                      ? "bg-[var(--green)] border-[var(--green)]"
                                      : "border-[var(--line)] bg-white"
                                  }`}
                                >
                                  {selected && (
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M5 12l5 5L20 7" />
                                    </svg>
                                  )}
                                </span>
                                <span
                                  className={`text-[14px] flex-1 ${
                                    selected
                                      ? "font-bold text-[var(--green)]"
                                      : "font-medium text-[var(--text)]"
                                  }`}
                                >
                                  {c}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2 p-3 border-t border-[var(--line)] bg-[var(--card)] shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setTempCity("All");
                        setTempCityNames([]);
                        setCityStep("zone");
                        setFilters((p) => ({ ...p, city: "All", cityNames: [] }));
                        onCityChange?.("All", "همه مناطق");
                        setOpenField(null);
                        scrollToTop();
                      }}
                      className="px-4 py-2.5 border border-[var(--line)] rounded-lg text-[13px] font-semibold text-[var(--text)] hover:border-[var(--muted)]"
                    >
                      پاک کردن
                    </button>
                    <button
                      type="button"
                      onClick={applyCity}
                      className="flex-1 bg-[var(--ink)] text-white px-4 py-2.5 rounded-lg text-[13px] font-bold hover:bg-black"
                    >
                      اعمال
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* برند و مدل */}
            <div
              className={`flex-1 min-w-0 relative cursor-pointer border-e border-[var(--line)] ${openField === "brand" ? "z-30" : ""}`}
              onClick={() => toggleField("brand")}
            >
              {(filters.brand || filters.model || filters.trim || filters.keyword) && (
                <button
                  type="button"
                  onClick={clearBrandModel}
                  className={`absolute end-2.5 z-20 w-6 h-6 flex items-center justify-center rounded-full text-[16px] leading-none text-[var(--muted)] hover:text-[var(--text)] hover:bg-black/8 transition-colors ${
                    scrolled ? "top-0.5" : "top-1.5"
                  }`}
                  aria-label="پاک کردن برند و مدل"
                >
                  ×
                </button>
              )}
              <div className={`flex flex-col justify-center h-full transition-all duration-200 ${scrolled ? "px-3.5 py-2 gap-0.5" : "px-5 py-3.5 gap-1"} ${(filters.brand || filters.model || filters.trim || filters.keyword) ? "pe-7" : ""}`}>
                <div className="text-[12px] font-bold text-[var(--text)]">برند و مدل</div>
                <div
                  className={`text-[14.5px] flex items-center justify-between gap-1.5 whitespace-nowrap overflow-hidden ${
                    filters.brand || filters.keyword ? "text-[var(--green)] font-semibold" : "text-[var(--muted)]"
                  }`}
                >
                  <span className="truncate">{brandModelLabel()}</span>
                  <Chevron open={openField === "brand"} />
                </div>
              </div>
              {openField === "brand" && (
                <div
                  className="absolute top-[calc(100%+10px)] start-0 w-[340px] max-h-[min(70vh,560px)] bg-[var(--card)] border border-[var(--line)] rounded-2xl shadow-[0_14px_40px_rgba(20,23,28,0.18)] z-50 flex flex-col overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--line)]">
                    <button
                      onClick={() => {
                        if (selectedModelName) {
                          setSelectedModelName(null);
                          setBrandSearch("");
                        } else if (selectedBrandId) {
                          setSelectedBrandId(null);
                          setBrandSearch("");
                        } else {
                          setOpenField(null);
                        }
                      }}
                      className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-[var(--paper)] text-[var(--text)] transition-colors shrink-0"
                      aria-label="بازگشت"
                    >
                      {selectedBrandId || selectedModelName ? (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M9 6l6 6-6 6" />
                        </svg>
                      ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                          <path d="M18 6L6 18M6 6l12 12" />
                        </svg>
                      )}
                    </button>
                    <span className="font-bold text-[15px] text-[var(--text)]">
                      {selectedModelName
                        ? selectedModelName
                        : selectedBrandId
                          ? brands.find((b) => b.id === selectedBrandId)?.name
                          : "برند و مدل"}
                    </span>
                    <div className="w-10 shrink-0" />
                  </div>

                  {!selectedBrandId ? (
                    <>
                      {searchQuery && (
                        <p className="px-4 pt-3 pb-2 text-[13px] text-[var(--muted)]">
                          نتایج جستجو برای برند و مدل
                        </p>
                      )}
                      <div className={`px-4 pb-3 ${searchQuery ? "" : "pt-3"}`}>
                        <div className="relative">
                          <svg
                            className="absolute start-3 top-1/2 -translate-y-1/2 opacity-40"
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <circle cx="11" cy="11" r="7" />
                            <path d="M21 21l-4.3-4.3" />
                          </svg>
                          <input
                            type="text"
                            placeholder="جستجوی برند یا مدل..."
                            value={brandSearch}
                            onChange={(e) => setBrandSearch(e.target.value)}
                            className="w-full border border-[var(--line)] rounded-xl ps-10 pe-4 py-2.5 text-[13.5px] outline-none focus:border-[var(--green)] bg-[var(--paper)]"
                          />
                        </div>
                      </div>
                      <div className="overflow-y-auto flex-1 min-h-0 px-2 pb-3" dir="ltr">
                        <div dir="rtl">
                        {/* مدل‌های مطابق جستجو — مستقیم قابل انتخاب */}
                        {matchingModels.length > 0 && (
                          <>
                            <p className="px-3 pt-1 pb-2 text-[12px] font-semibold text-[var(--muted)]">
                              مدل‌ها
                            </p>
                            {matchingModels.map(({ brandId, brandName, model }) => (
                              <button
                                key={`${brandId}-${model}`}
                                onClick={() => selectBrandAndModel(brandId, model)}
                                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                              >
                                <div className="w-9 h-9 flex items-center justify-center overflow-hidden shrink-0">
                                  <BrandIcon id={brandId} name={brandName} />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <span className="font-medium text-[14px] text-[var(--text)] block truncate">
                                    {model}
                                  </span>
                                  <span className="text-[12px] text-[var(--muted)] block truncate">
                                    {brandName}
                                  </span>
                                </div>
                                <span className="text-[var(--muted)] text-lg">›</span>
                              </button>
                            ))}
                          </>
                        )}

                        {/* برندهای مطابق (یا همه وقتی جستجو خالی است) */}
                        {(filteredBrands.length > 0 || !searchQuery) && (
                          <>
                            {searchQuery && matchingModels.length > 0 && (
                              <p className="px-3 pt-3 pb-2 text-[12px] font-semibold text-[var(--muted)]">
                                برندها
                              </p>
                            )}
                            {filteredBrands.map((b) => (
                              <button
                                key={b.id}
                                onClick={() => selectBrand(b.id)}
                                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                              >
                                <div className="w-9 h-9 flex items-center justify-center overflow-hidden shrink-0">
                                  <BrandIcon id={b.id} name={b.name} />
                                </div>
                                <span className="font-medium text-[14px] text-[var(--text)] flex-1">
                                  {b.name}
                                </span>
                                <span className="text-[var(--muted)] text-lg">›</span>
                              </button>
                            ))}
                          </>
                        )}

                        {searchQuery && filteredBrands.length === 0 && matchingModels.length === 0 && (
                          <p className="px-3 py-6 text-center text-[13px] text-[var(--muted)]">
                            نتیجه‌ای یافت نشد
                          </p>
                        )}
                        </div>
                      </div>
                    </>
                  ) : selectedModelName ? (
                    <>
                      {/* مرحله سوم: تریم */}
                      <div className="px-4 py-3">
                        <div className="relative">
                          <svg
                            className="absolute start-3 top-1/2 -translate-y-1/2 opacity-40"
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <circle cx="11" cy="11" r="7" />
                            <path d="M21 21l-4.3-4.3" />
                          </svg>
                          <input
                            type="text"
                            placeholder="جستجوی تریم..."
                            value={brandSearch}
                            onChange={(e) => setBrandSearch(e.target.value)}
                            className="w-full border border-[var(--line)] rounded-xl ps-10 pe-4 py-2.5 text-[13.5px] outline-none focus:border-[var(--green)] bg-[var(--paper)]"
                          />
                        </div>
                      </div>
                      <div className="overflow-y-auto flex-1 min-h-0 px-2 pb-3" dir="ltr">
                        <div dir="rtl">
                          {/* همه تریم‌ها */}
                          {!normalizeSearchText(brandSearch) && (
                            <button
                              onClick={() => selectTrim("")}
                              className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                            >
                              <span className="font-medium text-[14px] text-[var(--green)] flex-1">
                                همه تریم‌ها
                              </span>
                              <span className="text-[var(--muted)] text-lg">›</span>
                            </button>
                          )}
                          {currentTrimOptions
                            .filter((t) => {
                              const q = normalizeSearchText(brandSearch);
                              if (!q) return true;
                              return normalizeSearchText(t).includes(q);
                            })
                            .map((t) => (
                              <button
                                key={t}
                                onClick={() => selectTrim(t)}
                                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                              >
                                <span className="font-medium text-[14px] text-[var(--text)] flex-1">
                                  {t}
                                </span>
                                <span className="text-[var(--muted)] text-lg">›</span>
                              </button>
                            ))}
                          {currentTrimOptions.filter((t) => {
                            const q = normalizeSearchText(brandSearch);
                            if (!q) return true;
                            return normalizeSearchText(t).includes(q);
                          }).length === 0 && (
                            <p className="px-3 py-6 text-center text-[13px] text-[var(--muted)]">
                              تریمی یافت نشد
                            </p>
                          )}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      {/* مرحله دوم: مدل */}
                      <div className="px-4 py-3">
                        <div className="relative">
                          <svg
                            className="absolute start-3 top-1/2 -translate-y-1/2 opacity-40"
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <circle cx="11" cy="11" r="7" />
                            <path d="M21 21l-4.3-4.3" />
                          </svg>
                          <input
                            type="text"
                            placeholder="جستجوی مدل..."
                            value={brandSearch}
                            onChange={(e) => setBrandSearch(e.target.value)}
                            className="w-full border border-[var(--line)] rounded-xl ps-10 pe-4 py-2.5 text-[13.5px] outline-none focus:border-[var(--green)] bg-[var(--paper)]"
                          />
                        </div>
                      </div>
                      <div className="overflow-y-auto flex-1 min-h-0 px-2 pb-3" dir="ltr">
                        <div dir="rtl">
                          {/* همه مدل‌ها — فیلتر فقط روی برند */}
                          {!normalizeSearchText(brandSearch) && (
                            <button
                              onClick={selectAllModels}
                              className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                            >
                              <span className="font-medium text-[14px] text-[var(--green)] flex-1">
                                همه مدل‌ها
                              </span>
                              <span className="text-[var(--muted)] text-lg">›</span>
                            </button>
                          )}
                          {(brands.find((b) => b.id === selectedBrandId)?.models || [])
                            .filter((m) => {
                              const q = normalizeSearchText(brandSearch);
                              if (!q) return true;
                              return normalizeSearchText(m).startsWith(q);
                            })
                            .map((m) => {
                              const brandName =
                                brands.find((b) => b.id === selectedBrandId)?.name || "";
                              const hasTrim = hasRealTrims(brandName, m);
                              return (
                                <button
                                  key={m}
                                  onClick={() => selectModel(m)}
                                  className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                                >
                                  <span className="font-medium text-[14px] text-[var(--text)] flex-1">
                                    {m}
                                  </span>
                                  {hasTrim && (
                                    <span className="text-[11px] text-[var(--muted)] shrink-0">
                                      تریم
                                    </span>
                                  )}
                                  <span className="text-[var(--muted)] text-lg">›</span>
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    </>
                  )}

                  <div className="border-t border-[var(--line)] p-3 shrink-0 bg-[var(--card)] sticky bottom-0">
                    <button
                      onClick={() => {
                        setFilters((p) => ({
                          ...p,
                          brand: "",
                          model: "",
                          trim: "",
                          keyword: "",
                        }));
                        setSelectedBrandId(null);
                        setSelectedModelName(null);
                        setBrandSearch("");
                        setOpenField(null);
                      }}
                      className="w-full py-3 rounded-xl border border-[var(--line)] text-[14px] font-semibold text-[var(--text)] hover:border-[var(--muted)]"
                    >
                      پاک کردن انتخاب
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* محدوده قیمت */}
            <div
              className={`flex-1 min-w-0 relative cursor-pointer border-e border-[var(--line)] ${openField === "price" ? "z-30" : ""}`}
              onClick={() => toggleField("price")}
            >
              {(filters.priceFrom || filters.priceTo) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    clearRange("price");
                  }}
                  className={`absolute end-2.5 z-20 w-6 h-6 flex items-center justify-center rounded-full text-[16px] leading-none text-[var(--muted)] hover:text-[var(--text)] hover:bg-black/8 transition-colors ${
                    scrolled ? "top-0.5" : "top-1.5"
                  }`}
                  aria-label="پاک کردن قیمت"
                >
                  ×
                </button>
              )}
              <div
                className={`flex flex-col justify-center h-full transition-all duration-200 ${scrolled ? "px-3.5 py-2 gap-0.5" : "px-5 py-3.5 gap-1"} ${(filters.priceFrom || filters.priceTo) ? "pe-7" : ""}`}
                dir="rtl"
              >
                <div className={`font-bold text-[var(--text)] ${scrolled ? "text-[11px]" : "text-[12px]"}`}>
                  محدوده قیمت{" "}
                  <span className="font-normal text-[var(--muted)]">(تومان)</span>
                </div>
                <div
                  className={`flex items-center justify-between gap-1 whitespace-nowrap ${
                    filters.priceFrom || filters.priceTo
                      ? `text-[var(--green)] font-semibold ${scrolled ? "text-[11px]" : "text-[12.5px]"}`
                      : `text-[var(--muted)] ${scrolled ? "text-[12.5px]" : "text-[14.5px]"}`
                  }`}
                >
                  <span className="whitespace-nowrap" dir="rtl">
                    {rangeLabel(filters.priceFrom, filters.priceTo, "currency")}
                  </span>
                  <Chevron open={openField === "price"} />
                </div>
              </div>
              {openField === "price" && (
                <RangeDropdown
                  from={filters.priceFrom}
                  to={filters.priceTo}
                  fromPh="0"
                  toPh="نامحدود"
                  mode="price"
                  onApply={(f, t) => applyRange("price", f, t)}
                  onClear={() => clearRange("price")}
                />
              )}
            </div>

            {/* سال */}
            <div
              className={`flex-1 min-w-0 relative cursor-pointer border-e border-[var(--line)] ${openField === "year" ? "z-30" : ""}`}
              onClick={() => toggleField("year")}
            >
              <div className={`flex flex-col justify-center h-full transition-all duration-200 ${scrolled ? "px-3.5 py-2 gap-0.5" : "px-5 py-3.5 gap-1"}`}>
                <div className="text-[12px] font-bold text-[var(--text)]">سال</div>
                <div
                  className={`text-[14.5px] flex items-center justify-between gap-1.5 whitespace-nowrap overflow-hidden ${
                    filters.yearFrom || filters.yearTo
                      ? "text-[var(--green)] font-semibold"
                      : "text-[var(--muted)]"
                  }`}
                >
                  <span className="truncate">{rangeLabel(filters.yearFrom, filters.yearTo)}</span>
                  <Chevron open={openField === "year"} />
                </div>
              </div>
              {openField === "year" && (
                <RangeDropdown
                  from={filters.yearFrom}
                  to={filters.yearTo}
                  fromPh="۱۹۹۰"
                  toPh="۲۰۲۷"
                  minYear={1990}
                  mode="year"
                  onApply={(f, t) => applyRange("year", f, t)}
                  onClear={() => clearRange("year")}
                />
              )}
            </div>

            {/* کارکرد */}
            <div
              className={`flex-1 min-w-0 relative cursor-pointer border-e border-[var(--line)] ${openField === "km" ? "z-30" : ""}`}
              onClick={() => toggleField("km")}
            >
              <div className={`flex flex-col justify-center h-full transition-all duration-200 ${scrolled ? "px-3.5 py-2 gap-0.5" : "px-5 py-3.5 gap-1"}`}>
                <div className="text-[12px] font-bold text-[var(--text)]">کارکرد</div>
                <div
                  className={`text-[14.5px] flex items-center justify-between gap-1.5 whitespace-nowrap overflow-hidden ${
                    filters.kmFrom || filters.kmTo
                      ? "text-[var(--green)] font-semibold"
                      : "text-[var(--muted)]"
                  }`}
                >
                  <span className="truncate">{rangeLabel(filters.kmFrom, filters.kmTo, "km")}</span>
                  <Chevron open={openField === "km"} />
                </div>
              </div>
              {openField === "km" && (
                <RangeDropdown
                  from={filters.kmFrom}
                  to={filters.kmTo}
                  fromPh="۰"
                  toPh="۱,۰۰۰,۰۰۰"
                  mode="km"
                  onApply={(f, t) => applyRange("km", f, t)}
                  onClear={() => clearRange("km")}
                />
              )}
            </div>

            {/* فیلترها */}
            <div
              className={`flex-1 min-w-0 relative cursor-pointer last:border-e-0 ${openField === "advanced" ? "z-30" : ""}`}
              onClick={() => toggleField("advanced")}
            >
              {advancedCount > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    clearAdvanced();
                  }}
                  className={`absolute end-5 z-20 w-6 h-6 flex items-center justify-center rounded-full text-[16px] leading-none text-[var(--muted)] hover:text-[var(--text)] hover:bg-black/8 transition-colors ${
                    scrolled ? "top-0.5" : "top-1.5"
                  }`}
                  aria-label="پاک کردن فیلترها"
                >
                  ×
                </button>
              )}
              <div className={`flex flex-col justify-center h-full transition-all duration-200 ${scrolled ? "px-3.5 py-2 gap-0.5" : "px-5 py-3.5 gap-1"} ${advancedCount > 0 ? "pe-10" : ""}`}>
                <div className="text-[12px] font-bold text-[var(--text)]">فیلترها</div>
                <div
                  className={`text-[14.5px] flex items-center justify-between gap-1.5 whitespace-nowrap overflow-hidden ${
                    advancedCount > 0 ? "text-[var(--green)] font-semibold" : "text-[var(--muted)]"
                  }`}
                >
                  <span className="truncate">
                    {advancedCount > 0
                      ? `${advancedCount} فیلتر فعال`
                      : "نوع بدنه، مشخصات، امکانات…"}
                  </span>
                  <Chevron open={openField === "advanced"} />
                </div>
              </div>

              {openField === "advanced" && (
                <div
                  className="absolute top-[calc(100%+10px)] end-0 w-[380px] max-h-[min(70vh,560px)] bg-[var(--card)] border border-[var(--line)] rounded-2xl shadow-[0_14px_40px_rgba(20,23,28,0.18)] z-50 flex flex-col overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="overflow-y-auto flex-1 min-h-0 p-4 space-y-5" dir="ltr">
                  <div dir="rtl" className="space-y-5">
<section>
                      <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">شهر / منطقه</h4>
                      <div className="relative">
                        <svg
                          className="absolute start-3 top-1/2 -translate-y-1/2 opacity-40"
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <circle cx="11" cy="11" r="7" />
                          <path d="M21 21l-4.3-4.3" />
                        </svg>
                        <input
                          type="text"
                          placeholder="مثلاً بندرعباس، رشت..."
                          value={tempFilters.areaText ?? ""}
                          onChange={(e) =>
                            setTempFilters((p) => ({ ...p, areaText: e.target.value }))
                          }
                          className="w-full border border-[var(--line)] rounded-xl ps-10 pe-4 py-2.5 text-[13.5px] outline-none focus:border-[var(--green)]"
                        />
                      </div>
                    </section>


<section>
                      <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">نوع بدنه</h4>
                      <div className="grid grid-cols-3 gap-2.5">
                        {visibleBody.map((b) => {
                          const active = tempFilters.bodyTypes.includes(b.id);
                          return (
                            <button
                              key={b.id}
                              onClick={() => toggleMulti("bodyTypes", b.id)}
                              className={`flex flex-col items-center gap-1.5 p-2.5 rounded-xl border transition-colors ${
                                active
                                  ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)]"
                                  : "border-[var(--line)] hover:border-[var(--muted)] text-[var(--text)]"
                              }`}
                            >
                              <BodyIcon type={b.icon} />
                              <span className="text-[11px] font-medium text-center leading-tight">
                                {b.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {bodyTypes.length > 6 && (
                        <button
                          onClick={() => setBodyExpanded(!bodyExpanded)}
                          className="mt-2.5 text-[13px] font-semibold text-[var(--green)] hover:underline"
                        >
                          {bodyExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                        </button>
                      )}
                    </section>


<section>
                      <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">وضعیت بدنه</h4>
                      <div className="flex flex-wrap gap-2">
                        {visibleBodyConditions.map((c) => {
                          const active = (tempFilters.bodyConditions || []).includes(c);
                          return (
                            <button
                              key={c}
                              type="button"
                              onClick={() => toggleMulti("bodyConditions", c)}
                              className={`px-3 py-2 rounded-full border text-[12.5px] font-medium transition-colors ${
                                active
                                  ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                  : "border-[var(--line)] hover:border-[var(--muted)]"
                              }`}
                            >
                              {c}
                            </button>
                          );
                        })}
                      </div>
                      {bodyConditions.length > 6 && (
                        <button
                          type="button"
                          onClick={() => setBodyCondExpanded(!bodyCondExpanded)}
                          className="mt-2.5 text-[13px] font-semibold text-[var(--green)] hover:underline"
                        >
                          {bodyCondExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                        </button>
                      )}
                    </section>

<section>
                      <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">مشخصات منطقه‌ای</h4>
                      <div className="flex flex-wrap gap-2">
                        {regionalSpecs.map((r) => {
                          const active = tempFilters.regional.includes(r.id);
                          return (
                            <button
                              key={r.id}
                              onClick={() => toggleMulti("regional", r.id)}
                              className={`px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                                active
                                  ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                  : "border-[var(--line)] hover:border-[var(--muted)]"
                              }`}
                            >
                              {r.label}
                            </button>
                          );
                        })}
                      </div>
                    </section>

<section>
                      <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">نوع سوخت</h4>
                      <div className="flex flex-wrap gap-2">
                        {fuelTypes.map((f) => {
                          const active = tempFilters.fuel.includes(f.id);
                          return (
                            <button
                              key={f.id}
                              onClick={() => toggleMulti("fuel", f.id)}
                              className={`px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                                active
                                  ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                  : "border-[var(--line)] hover:border-[var(--muted)]"
                              }`}
                            >
                              {f.label}
                            </button>
                          );
                        })}
                      </div>
                    </section>

<section>
                      <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">کلمات کلیدی</h4>
                      <div className="relative">
                        <svg
                          className="absolute start-3 top-1/2 -translate-y-1/2 opacity-40"
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <circle cx="11" cy="11" r="7" />
                          <path d="M21 21l-4.3-4.3" />
                        </svg>
                        <input
                          type="text"
                          placeholder="مثلاً نیمه فول، فول، سانروف، سفید، بدون رنگ..."
                          value={tempFilters.keywords}
                          onChange={(e) =>
                            setTempFilters((p) => ({ ...p, keywords: e.target.value }))
                          }
                          className="w-full border border-[var(--line)] rounded-xl ps-10 pe-4 py-2.5 text-[13.5px] outline-none focus:border-[var(--green)]"
                        />
                      </div>
                    </section>


<section>
                      <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">نوع فروشنده</h4>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { id: "", label: "همه" },
                          { id: "dealer", label: "نمایشگاه" },
                          { id: "private", label: "شخصی" },
                        ].map((opt) => {
                          const active = (tempFilters.sellerType || "") === opt.id;
                          return (
                            <button
                              key={opt.id || "all"}
                              type="button"
                              onClick={() =>
                                setTempFilters((p) => ({
                                  ...p,
                                  sellerType: opt.id,
                                  dealerName: opt.id === "dealer" ? p.dealerName : "",
                                }))
                              }
                              className={`px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                                active
                                  ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                  : "border-[var(--line)] hover:border-[var(--muted)]"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                      {tempFilters.sellerType === "dealer" && (
                        <div className="relative mt-3">
                          <svg
                            className="absolute start-3 top-1/2 -translate-y-1/2 opacity-40"
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <circle cx="11" cy="11" r="7" />
                            <path d="M21 21l-4.3-4.3" />
                          </svg>
                          <input
                            type="text"
                            placeholder="نام نمایشگاه..."
                            value={tempFilters.dealerName || ""}
                            onChange={(e) =>
                              setTempFilters((p) => ({
                                ...p,
                                dealerName: e.target.value,
                              }))
                            }
                            className="w-full border border-[var(--line)] rounded-xl ps-10 pe-4 py-2.5 text-[13.5px] outline-none focus:border-[var(--green)]"
                          />
                        </div>
                      )}
                    </section>


<section>
                      <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">رنگ بدنه</h4>
                      <div className="flex flex-wrap gap-2">
                        {visibleExtColors.map((c) => {
                          const active = tempFilters.exterior.includes(c.id);
                          return (
                            <button
                              key={c.id}
                              onClick={() => toggleMulti("exterior", c.id)}
                              className={`flex items-center gap-2 px-3 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                                active
                                  ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                  : "border-[var(--line)] hover:border-[var(--muted)]"
                              }`}
                            >
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0"
                                style={{ background: c.color }}
                              />
                              {c.label}
                            </button>
                          );
                        })}
                      </div>
                      {exteriorColors.length > 6 && (
                        <button
                          onClick={() => setExtColorExpanded(!extColorExpanded)}
                          className="mt-2.5 text-[13px] font-semibold text-[var(--green)] hover:underline"
                        >
                          {extColorExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                        </button>
                      )}
                    </section>


<section>
                      <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">تعداد سرنشین</h4>
                      <div className="flex flex-wrap gap-2">
                        {seats.map((s) => {
                          const active = tempFilters.seats.includes(s);
                          return (
                            <button
                              key={s}
                              onClick={() => toggleMulti("seats", s)}
                              className={`min-w-[40px] h-10 px-2 rounded-full border text-[13.5px] font-medium transition-colors ${
                                active
                                  ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                  : "border-[var(--line)] hover:border-[var(--muted)]"
                              }`}
                            >
                              {s}
                            </button>
                          );
                        })}
                      </div>
                    </section>

<section>
                      <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">تعداد سیلندر</h4>
                      <div className="flex flex-wrap gap-2">
                        {visibleCyl.map((c) => {
                          const active = tempFilters.cylinders.includes(c);
                          return (
                            <button
                              key={c}
                              onClick={() => toggleMulti("cylinders", c)}
                              className={`min-w-[40px] h-10 px-2.5 rounded-full border text-[13.5px] font-medium transition-colors ${
                                active
                                  ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                  : "border-[var(--line)] hover:border-[var(--muted)]"
                              }`}
                            >
                              {c}
                            </button>
                          );
                        })}
                      </div>
                      {cylinders.length > 6 && (
                        <button
                          onClick={() => setCylExpanded(!cylExpanded)}
                          className="mt-2.5 text-[13px] font-semibold text-[var(--green)] hover:underline"
                        >
                          {cylExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                        </button>
                      )}
                    </section>

<section>
                      <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">قدرت موتور (اسب بخار)</h4>
                      <div className="flex flex-wrap gap-2">
                        {visibleHp.map((h) => {
                          const active = tempFilters.horsepower.includes(h);
                          return (
                            <button
                              key={h}
                              onClick={() => toggleMulti("horsepower", h)}
                              dir="ltr"
                              className={`px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                                active
                                  ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                  : "border-[var(--line)] hover:border-[var(--muted)]"
                              }`}
                            >
                              {h}
                            </button>
                          );
                        })}
                      </div>
                      {horsepower.length > 6 && (
                        <button
                          onClick={() => setHpExpanded(!hpExpanded)}
                          className="mt-2.5 text-[13px] font-semibold text-[var(--green)] hover:underline"
                        >
                          {hpExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                        </button>
                      )}
                    </section>

<section>
                      <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">حجم موتور (سی‌سی)</h4>
                      <div className="flex flex-wrap gap-2">
                        {visibleEngine.map((e) => {
                          const active = tempFilters.engine.includes(e);
                          return (
                            <button
                              key={e}
                              onClick={() => toggleMulti("engine", e)}
                              dir="ltr"
                              className={`px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                                active
                                  ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                  : "border-[var(--line)] hover:border-[var(--muted)]"
                              }`}
                            >
                              {e}
                            </button>
                          );
                        })}
                      </div>
                      {engineCaps.length > 6 && (
                        <button
                          onClick={() => setEngineExpanded(!engineExpanded)}
                          className="mt-2.5 text-[13px] font-semibold text-[var(--green)] hover:underline"
                        >
                          {engineExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                        </button>
                      )}
                    </section>

<section>
                      <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">امکانات</h4>
                      <div className="flex flex-wrap gap-2">
                        {visibleFeatures.map((f) => {
                          const active = tempFilters.features.includes(f);
                          return (
                            <button
                              key={f}
                              onClick={() => toggleMulti("features", f)}
                              className={`px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                                active
                                  ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                  : "border-[var(--line)] hover:border-[var(--muted)]"
                              }`}
                            >
                              {f}
                            </button>
                          );
                        })}
                      </div>
                      {allFeatures.length > 8 && (
                        <button
                          onClick={() => setFeaturesExpanded(!featuresExpanded)}
                          className="mt-2.5 text-[13px] font-semibold text-[var(--green)] hover:underline"
                        >
                          {featuresExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                        </button>
                      )}
                    </section>
                  </div>
                  </div>

                  <div className="border-t border-[var(--line)] p-3 flex gap-2 bg-[var(--card)] shrink-0 sticky bottom-0 z-10">
                    <button
                      type="button"
                      onClick={clearAdvanced}
                      className="flex-1 py-3 rounded-xl border border-[var(--line)] text-[14px] font-semibold text-[var(--text)] hover:border-[var(--muted)]"
                    >
                      پاک کردن
                    </button>
                    <button
                      type="button"
                      onClick={applyAdvanced}
                      className="flex-[1.4] py-3 rounded-xl bg-[var(--ink)] text-white text-[14px] font-bold hover:bg-black"
                    >
                      اعمال فیلترها
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ========== پنل‌های تمام‌صفحه موبایل (فقط md به پایین) — منطق فیلتر همان state قبلی ========== */}
      {openField && (
        <div
          className="md:hidden fixed inset-0 z-[100] flex flex-col bg-black/40"
          onClick={() => setOpenField(null)}
        >
          <div
            ref={mobileSheetRef}
            className="mt-auto flex flex-col bg-[var(--card)] rounded-t-2xl max-h-[94vh] w-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            {/* هدر: عنوان راست + ضربدر چپ */}
            <div className="flex items-center justify-between gap-3 px-3 py-3 border-b border-[var(--line)] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    if (openField === "advanced" && advBrandOpen) {
                      if (selectedModelName) {
                        setSelectedModelName(null);
                        setBrandSearch("");
                      } else if (selectedBrandId) {
                        setSelectedBrandId(null);
                        setBrandSearch("");
                      } else {
                        setAdvBrandOpen(false);
                      }
                    } else if (openField === "brand") {
                      if (selectedModelName) {
                        setSelectedModelName(null);
                        setBrandSearch("");
                      } else if (selectedBrandId) {
                        setSelectedBrandId(null);
                        setBrandSearch("");
                      } else {
                        setOpenField(null);
                      }
                    } else if (
                      (openField === "city" || (openField === "advanced" && advCityView)) &&
                      cityStep === "cities"
                    ) {
                      setCityStep("zone");
                    } else if (openField === "advanced" && advCityView) {
                      setAdvCityView(false);
                    } else {
                      setOpenField(null);
                    }
                  }}
                  className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-black/5 shrink-0"
                  aria-label="بازگشت"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </button>
                <h3 className="text-[16px] font-bold text-[var(--text)] truncate">
                  {(openField === "city" || (openField === "advanced" && advCityView)) &&
                    (cityStep === "cities"
                      ? `پلاک ${cities.find((c) => c.v === tempCity)?.label || ""}`
                      : "پلاک منطقه / شهر")}
                  {openField === "brand" &&
                    (selectedModelName
                      ? selectedModelName
                      : selectedBrandId
                        ? brands.find((b) => b.id === selectedBrandId)?.name
                        : "برند و مدل")}
                  {openField === "price" && "محدوده قیمت"}
                  {openField === "year" && "سال ساخت"}
                  {openField === "km" && "کارکرد (کیلومتر)"}
                  {openField === "advanced" &&
                    advBrandOpen &&
                    (selectedModelName
                      ? selectedModelName
                      : selectedBrandId
                        ? brands.find((b) => b.id === selectedBrandId)?.name
                        : "برند و مدل")}
                  {openField === "advanced" && !advCityView && !advBrandOpen && "فیلترها"}
                </h3>
              </div>
              {/* ضربدر سمت چپ (در RTL = end) */}
              <button
                type="button"
                onClick={() => {
                  setSelectedBrandId(null);
                  setSelectedModelName(null);
                  setBrandSearch("");
                  setOpenField(null);
                }}
                className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-black/5 shrink-0 text-[22px] leading-none text-[var(--muted)]"
                aria-label="بستن"
              >
                ×
              </button>
            </div>

            <div ref={mobileContentScrollRef} className="overflow-y-auto flex-1 min-h-0 overscroll-contain">
              {/* —— پلاک منطقه + شهر (دو مرحله جدا مثل برند → مدل) —— */}
              {(openField === "city" || (openField === "advanced" && advCityView)) && (
                <div>
                  {cityStep === "zone" ? (
                    <div className="p-4">
                      <div className="grid grid-cols-2 gap-2.5">
                        {cities.map((c) => (
                          <button
                            key={c.v}
                            type="button"
                            onClick={() => {
                              selectTempZone(c.v);
                              if (advCityView && (c.v === "All" || c.v === "other")) {
                                setAdvCityView(false);
                              }
                            }}
                            className={`${c.v === "other" ? "col-span-2" : ""} px-3.5 py-3 rounded-full text-center text-[14px] font-medium border-[1.5px] transition-colors ${
                              tempCity === c.v
                                ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                : "border-[var(--line)] text-[var(--text)]"
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 space-y-1.5">
                      <p className="px-1 pb-2 text-[12px] text-[var(--muted)] leading-relaxed">
                        یک یا چند شهر را انتخاب کنید
                        {tempCityNames.length > 0 && (
                          <span className="text-[var(--green)] font-semibold">
                            {" "}
                            · {toFa(tempCityNames.length)} انتخاب‌شده
                          </span>
                        )}
                      </p>
                      {tempAvailableCities.map((c) => {
                        const selected =
                          c === "همه شهرها"
                            ? tempCityNames.length === 0
                            : tempCityNames.includes(c);
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => toggleTempCityName(c)}
                            className={`w-full flex items-center gap-3 px-3.5 py-3.5 rounded-xl border-[1.5px] transition-all text-right ${
                              selected
                                ? "border-[var(--green)] bg-[var(--green-pale)]"
                                : "border-[var(--line)] bg-white active:bg-[var(--paper)]"
                            }`}
                          >
                            <span
                              className={`w-[20px] h-[20px] rounded-md border-[1.5px] flex items-center justify-center shrink-0 transition-colors ${
                                selected
                                  ? "bg-[var(--green)] border-[var(--green)]"
                                  : "border-[var(--line)] bg-white"
                              }`}
                            >
                              {selected && (
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M5 12l5 5L20 7" />
                                </svg>
                              )}
                            </span>
                            <span
                              className={`text-[15px] flex-1 ${
                                selected
                                  ? "font-bold text-[var(--green)]"
                                  : "font-medium text-[var(--text)]"
                              }`}
                            >
                              {c}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* —— برند و مدل (سلسله‌مراتبی مثل دسکتاپ / اسکرین‌شات) —— */}
              {openField === "brand" && (
                <div className="flex flex-col min-h-0 flex-1" dir="rtl">
                  {!selectedBrandId ? (
                    <>
                      <div className="px-4 pt-3 pb-2">
                        <div className="relative">
                          <svg
                            className="absolute start-3 top-1/2 -translate-y-1/2 opacity-40"
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <circle cx="11" cy="11" r="7" />
                            <path d="M21 21l-4.3-4.3" />
                          </svg>
                          <input
                            type="text"
                            placeholder="جستجوی برند یا مدل..."
                            value={brandSearch}
                            onChange={(e) => setBrandSearch(e.target.value)}
                            className="w-full border border-[var(--line)] rounded-xl ps-10 pe-4 py-3 text-[14px] outline-none focus:border-[var(--green)] bg-[var(--paper)]"
                            autoFocus
                          />
                        </div>
                      </div>
                      <div ref={mobileBrandListScrollRef} key={`${selectedBrandId ?? "b"}-${selectedModelName ?? "m"}`} className="overflow-y-auto flex-1 min-h-0 px-2 pb-3">
                        {matchingModels.length > 0 && (
                          <>
                            <p className="px-3 pt-1 pb-2 text-[12px] font-semibold text-[var(--muted)]">
                              مدل‌ها
                            </p>
                            {matchingModels.map(({ brandId, brandName, model }) => (
                              <button
                                key={`${brandId}-${model}`}
                                type="button"
                                onClick={() => selectBrandAndModel(brandId, model)}
                                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                              >
                                <div className="w-9 h-9 flex items-center justify-center overflow-hidden shrink-0">
                                  <BrandIcon id={brandId} name={brandName} />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <span className="font-medium text-[14px] text-[var(--text)] block truncate">
                                    {model}
                                  </span>
                                  <span className="text-[12px] text-[var(--muted)] block truncate">
                                    {brandName}
                                  </span>
                                </div>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-50 shrink-0">
                              <path d="M15 18l-6-6 6-6" />
                            </svg>
                              </button>
                            ))}
                          </>
                        )}
                        {(filteredBrands.length > 0 || !searchQuery) && (
                          <>
                            {searchQuery && matchingModels.length > 0 && (
                              <p className="px-3 pt-3 pb-2 text-[12px] font-semibold text-[var(--muted)]">
                                برندها
                              </p>
                            )}
                            {filteredBrands.map((b) => (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() => selectBrand(b.id)}
                                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                              >
                                <div className="w-9 h-9 flex items-center justify-center overflow-hidden shrink-0">
                                  <BrandIcon id={b.id} name={b.name} />
                                </div>
                                <span
                                  className={`font-medium text-[14px] flex-1 ${
                                    filters.brand === b.name && !filters.model
                                      ? "text-[var(--green)]"
                                      : "text-[var(--text)]"
                                  }`}
                                >
                                  {b.name}
                                </span>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-50 shrink-0">
                              <path d="M15 18l-6-6 6-6" />
                            </svg>
                              </button>
                            ))}
                          </>
                        )}
                        {searchQuery &&
                          filteredBrands.length === 0 &&
                          matchingModels.length === 0 && (
                            <p className="px-3 py-6 text-center text-[13px] text-[var(--muted)]">
                              نتیجه‌ای یافت نشد
                            </p>
                          )}
                      </div>
                    </>
                  ) : selectedModelName ? (
                    <>
                      {/* مرحله سوم: تریم */}
                      <div className="px-4 py-3">
                        <div className="relative">
                          <svg
                            className="absolute start-3 top-1/2 -translate-y-1/2 opacity-40"
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <circle cx="11" cy="11" r="7" />
                            <path d="M21 21l-4.3-4.3" />
                          </svg>
                          <input
                            type="text"
                            placeholder="جستجوی تریم..."
                            value={brandSearch}
                            onChange={(e) => setBrandSearch(e.target.value)}
                            className="w-full border border-[var(--line)] rounded-xl ps-10 pe-4 py-3 text-[14px] outline-none focus:border-[var(--green)] bg-[var(--paper)]"
                          />
                        </div>
                      </div>
                      <div ref={mobileBrandListScrollRef} key={`${selectedBrandId ?? "b"}-${selectedModelName ?? "m"}`} className="overflow-y-auto flex-1 min-h-0 px-2 pb-3">
                        {!normalizeSearchText(brandSearch) && (
                          <button
                            type="button"
                            onClick={() => selectTrim("")}
                            className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                          >
                            <span className="font-medium text-[14px] text-[var(--green)] flex-1">
                              همه تریم‌ها
                            </span>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-50 shrink-0">
                              <path d="M15 18l-6-6 6-6" />
                            </svg>
                          </button>
                        )}
                        {currentTrimOptions
                          .filter((t) => {
                            const q = normalizeSearchText(brandSearch);
                            if (!q) return true;
                            return normalizeSearchText(t).includes(q);
                          })
                          .map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => selectTrim(t)}
                              className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                            >
                              <span
                                className={`font-medium text-[14px] flex-1 ${
                                  filters.trim === t ? "text-[var(--green)]" : "text-[var(--text)]"
                                }`}
                              >
                                {t}
                              </span>
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-50 shrink-0">
                              <path d="M15 18l-6-6 6-6" />
                            </svg>
                            </button>
                          ))}
                        {currentTrimOptions.filter((t) => {
                          const q = normalizeSearchText(brandSearch);
                          if (!q) return true;
                          return normalizeSearchText(t).includes(q);
                        }).length === 0 && (
                          <p className="px-3 py-6 text-center text-[13px] text-[var(--muted)]">
                            تریمی یافت نشد
                          </p>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      {/* مرحله دوم: مدل */}
                      <div className="px-4 py-3">
                        <div className="relative">
                          <svg
                            className="absolute start-3 top-1/2 -translate-y-1/2 opacity-40"
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <circle cx="11" cy="11" r="7" />
                            <path d="M21 21l-4.3-4.3" />
                          </svg>
                          <input
                            type="text"
                            placeholder="جستجوی مدل..."
                            value={brandSearch}
                            onChange={(e) => setBrandSearch(e.target.value)}
                            className="w-full border border-[var(--line)] rounded-xl ps-10 pe-4 py-3 text-[14px] outline-none focus:border-[var(--green)] bg-[var(--paper)]"
                          />
                        </div>
                      </div>
                      <div ref={mobileBrandListScrollRef} key={`${selectedBrandId ?? "b"}-${selectedModelName ?? "m"}`} className="overflow-y-auto flex-1 min-h-0 px-2 pb-3">
                        {!normalizeSearchText(brandSearch) && (
                          <button
                            type="button"
                            onClick={selectAllModels}
                            className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                          >
                            <span className="font-medium text-[14px] text-[var(--green)] flex-1">
                              همه مدل‌ها
                            </span>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-50 shrink-0">
                              <path d="M15 18l-6-6 6-6" />
                            </svg>
                          </button>
                        )}
                        {(brands.find((b) => b.id === selectedBrandId)?.models || [])
                          .filter((m) => {
                            const q = normalizeSearchText(brandSearch);
                            if (!q) return true;
                            return normalizeSearchText(m).startsWith(q);
                          })
                          .map((m) => {
                            const brandName =
                              brands.find((b) => b.id === selectedBrandId)?.name || "";
                            const hasTrim = hasRealTrims(brandName, m);
                            const isSelected =
                              filters.brand === brandName && filters.model === m;
                            return (
                              <button
                                key={m}
                                type="button"
                                onClick={() => selectModel(m)}
                                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                              >
                                <span
                                  className={`font-medium text-[14px] flex-1 ${
                                    isSelected ? "text-[var(--green)]" : "text-[var(--text)]"
                                  }`}
                                >
                                  {m}
                                </span>
                                {hasTrim && (
                                  <span className="text-[11px] text-[var(--muted)] shrink-0">
                                    تریم
                                  </span>
                                )}
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-50 shrink-0">
                              <path d="M15 18l-6-6 6-6" />
                            </svg>
                              </button>
                            );
                          })}
                      </div>
                    </>
                  )}

                  <div className="border-t border-[var(--line)] p-3 shrink-0 bg-[var(--card)] sticky bottom-0">
                    <button
                      type="button"
                      onClick={() => {
                        setFilters((p) => ({
                          ...p,
                          brand: "",
                          model: "",
                          trim: "",
                          keyword: "",
                        }));
                        setSelectedBrandId(null);
                        setSelectedModelName(null);
                        setBrandSearch("");
                        setOpenField(null);
                      }}
                      className="w-full py-3 rounded-xl border border-[var(--line)] text-[14px] font-semibold text-[var(--text)] hover:border-[var(--muted)]"
                    >
                      پاک کردن انتخاب
                    </button>
                  </div>
                </div>
              )}

              {/* —— قیمت / سال / کیلومتر —— */}
              {(openField === "price" || openField === "year" || openField === "km") && (
                <div className="p-4">
                  <MobileRangeForm
                    mode={openField as "price" | "year" | "km"}
                    from={
                      openField === "price"
                        ? filters.priceFrom
                        : openField === "year"
                          ? filters.yearFrom
                          : filters.kmFrom
                    }
                    to={
                      openField === "price"
                        ? filters.priceTo
                        : openField === "year"
                          ? filters.yearTo
                          : filters.kmTo
                    }
                    fromPh={
                      openField === "price" ? "۰" : openField === "year" ? "۱۹۹۰" : "۰"
                    }
                    toPh={
                      openField === "price"
                        ? "نامحدود"
                        : openField === "year"
                          ? toFa(new Date().getFullYear() + 1)
                          : "۱,۰۰۰,۰۰۰"
                    }
                    onApply={(f, t) => applyRange(openField as "price" | "year" | "km", f, t)}
                    onClear={() => clearRange(openField as "price" | "year" | "km")}
                  />
                </div>
              )}

              {/* —— برند و مدل داخل فیلترها (موبایل): همان ظاهر برند و مدل، انتخاب در tempFilters ذخیره می‌شود —— */}
              {openField === "advanced" && advBrandOpen && (
                <div className="flex flex-col min-h-0 flex-1" dir="rtl">
                  {!selectedBrandId ? (
                    <>
                      <div className="px-4 pt-3 pb-2">
                        <div className="relative">
                          <svg
                            className="absolute start-3 top-1/2 -translate-y-1/2 opacity-40"
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <circle cx="11" cy="11" r="7" />
                            <path d="M21 21l-4.3-4.3" />
                          </svg>
                          <input
                            type="text"
                            placeholder="جستجوی برند یا مدل..."
                            value={brandSearch}
                            onChange={(e) => setBrandSearch(e.target.value)}
                            className="w-full border border-[var(--line)] rounded-xl ps-10 pe-4 py-3 text-[14px] outline-none focus:border-[var(--green)] bg-[var(--paper)]"
                            autoFocus
                          />
                        </div>
                      </div>
                      <div ref={mobileBrandListScrollRef} key={`${selectedBrandId ?? "b"}-${selectedModelName ?? "m"}`} className="overflow-y-auto flex-1 min-h-0 px-2 pb-3">
                        {matchingModels.length > 0 && (
                          <>
                            <p className="px-3 pt-1 pb-2 text-[12px] font-semibold text-[var(--muted)]">
                              مدل‌ها
                            </p>
                            {matchingModels.map(({ brandId, brandName, model }) => (
                              <button
                                key={`${brandId}-${model}`}
                                type="button"
                                onClick={() => advPickModel(brandId, model)}
                                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                              >
                                <div className="w-9 h-9 flex items-center justify-center overflow-hidden shrink-0">
                                  <BrandIcon id={brandId} name={brandName} />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <span className="font-medium text-[14px] text-[var(--text)] block truncate">
                                    {model}
                                  </span>
                                  <span className="text-[12px] text-[var(--muted)] block truncate">
                                    {brandName}
                                  </span>
                                </div>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-50 shrink-0">
                              <path d="M15 18l-6-6 6-6" />
                            </svg>
                              </button>
                            ))}
                          </>
                        )}
                        {(filteredBrands.length > 0 || !searchQuery) && (
                          <>
                            {searchQuery && matchingModels.length > 0 && (
                              <p className="px-3 pt-3 pb-2 text-[12px] font-semibold text-[var(--muted)]">
                                برندها
                              </p>
                            )}
                            {filteredBrands.map((b) => (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() => selectBrand(b.id)}
                                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                              >
                                <div className="w-9 h-9 flex items-center justify-center overflow-hidden shrink-0">
                                  <BrandIcon id={b.id} name={b.name} />
                                </div>
                                <span
                                  className={`font-medium text-[14px] flex-1 ${
                                    tempFilters.brand === b.name && !tempFilters.model
                                      ? "text-[var(--green)]"
                                      : "text-[var(--text)]"
                                  }`}
                                >
                                  {b.name}
                                </span>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-50 shrink-0">
                              <path d="M15 18l-6-6 6-6" />
                            </svg>
                              </button>
                            ))}
                          </>
                        )}
                        {searchQuery &&
                          filteredBrands.length === 0 &&
                          matchingModels.length === 0 && (
                            <p className="px-3 py-6 text-center text-[13px] text-[var(--muted)]">
                              نتیجه‌ای یافت نشد
                            </p>
                          )}
                      </div>
                    </>
                  ) : selectedModelName ? (
                    <>
                      <div className="px-4 py-3">
                        <div className="relative">
                          <svg
                            className="absolute start-3 top-1/2 -translate-y-1/2 opacity-40"
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <circle cx="11" cy="11" r="7" />
                            <path d="M21 21l-4.3-4.3" />
                          </svg>
                          <input
                            type="text"
                            placeholder="جستجوی تریم..."
                            value={brandSearch}
                            onChange={(e) => setBrandSearch(e.target.value)}
                            className="w-full border border-[var(--line)] rounded-xl ps-10 pe-4 py-3 text-[14px] outline-none focus:border-[var(--green)] bg-[var(--paper)]"
                          />
                        </div>
                      </div>
                      <div ref={mobileBrandListScrollRef} key={`${selectedBrandId ?? "b"}-${selectedModelName ?? "m"}`} className="overflow-y-auto flex-1 min-h-0 px-2 pb-3">
                        {!normalizeSearchText(brandSearch) && (
                          <button
                            type="button"
                            onClick={() =>
                              stageBrandModelTrim(
                                brands.find((b) => b.id === selectedBrandId)?.name || "",
                                selectedModelName,
                                ""
                              )
                            }
                            className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                          >
                            <span className="font-medium text-[14px] text-[var(--green)] flex-1">
                              همه تریم‌ها
                            </span>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-50 shrink-0">
                              <path d="M15 18l-6-6 6-6" />
                            </svg>
                          </button>
                        )}
                        {currentTrimOptions
                          .filter((t) => {
                            const q = normalizeSearchText(brandSearch);
                            if (!q) return true;
                            return normalizeSearchText(t).includes(q);
                          })
                          .map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() =>
                                stageBrandModelTrim(
                                  brands.find((b) => b.id === selectedBrandId)?.name || "",
                                  selectedModelName,
                                  t
                                )
                              }
                              className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                            >
                              <span
                                className={`font-medium text-[14px] flex-1 ${
                                  tempFilters.trim === t ? "text-[var(--green)]" : "text-[var(--text)]"
                                }`}
                              >
                                {t}
                              </span>
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-50 shrink-0">
                              <path d="M15 18l-6-6 6-6" />
                            </svg>
                            </button>
                          ))}
                        {currentTrimOptions.filter((t) => {
                          const q = normalizeSearchText(brandSearch);
                          if (!q) return true;
                          return normalizeSearchText(t).includes(q);
                        }).length === 0 && (
                          <p className="px-3 py-6 text-center text-[13px] text-[var(--muted)]">
                            تریمی یافت نشد
                          </p>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="px-4 py-3">
                        <div className="relative">
                          <svg
                            className="absolute start-3 top-1/2 -translate-y-1/2 opacity-40"
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <circle cx="11" cy="11" r="7" />
                            <path d="M21 21l-4.3-4.3" />
                          </svg>
                          <input
                            type="text"
                            placeholder="جستجوی مدل..."
                            value={brandSearch}
                            onChange={(e) => setBrandSearch(e.target.value)}
                            className="w-full border border-[var(--line)] rounded-xl ps-10 pe-4 py-3 text-[14px] outline-none focus:border-[var(--green)] bg-[var(--paper)]"
                          />
                        </div>
                      </div>
                      <div ref={mobileBrandListScrollRef} key={`${selectedBrandId ?? "b"}-${selectedModelName ?? "m"}`} className="overflow-y-auto flex-1 min-h-0 px-2 pb-3">
                        {!normalizeSearchText(brandSearch) && (
                          <button
                            type="button"
                            onClick={() =>
                              stageBrandModelTrim(
                                brands.find((b) => b.id === selectedBrandId)?.name || "",
                                ""
                              )
                            }
                            className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                          >
                            <span className="font-medium text-[14px] text-[var(--green)] flex-1">
                              همه مدل‌ها
                            </span>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-50 shrink-0">
                              <path d="M15 18l-6-6 6-6" />
                            </svg>
                          </button>
                        )}
                        {(brands.find((b) => b.id === selectedBrandId)?.models || [])
                          .filter((m) => {
                            const q = normalizeSearchText(brandSearch);
                            if (!q) return true;
                            return normalizeSearchText(m).startsWith(q);
                          })
                          .map((m) => {
                            const brandName =
                              brands.find((b) => b.id === selectedBrandId)?.name || "";
                            const hasTrim = hasRealTrims(brandName, m);
                            const isSelected =
                              tempFilters.brand === brandName && tempFilters.model === m;
                            return (
                              <button
                                key={m}
                                type="button"
                                onClick={() => advPickModel(selectedBrandId, m)}
                                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[var(--paper)] transition-colors text-right"
                              >
                                <span
                                  className={`font-medium text-[14px] flex-1 ${
                                    isSelected ? "text-[var(--green)]" : "text-[var(--text)]"
                                  }`}
                                >
                                  {m}
                                </span>
                                {hasTrim && (
                                  <span className="text-[11px] text-[var(--muted)] shrink-0">
                                    تریم
                                  </span>
                                )}
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="opacity-50 shrink-0">
                              <path d="M15 18l-6-6 6-6" />
                            </svg>
                              </button>
                            );
                          })}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* —— فیلترهای پیشرفته: شهر، برند، قیمت، سال، کارکرد و ... —— */}
              {openField === "advanced" && !advCityView && !advBrandOpen && (
                <div className="p-4 space-y-6" dir="rtl">
                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">پلاک منطقه / شهر</h4>
                    <button
                      type="button"
                      onClick={() => {
                        setCityStep(
                          tempCity && tempCity !== "All" && tempCity !== "other"
                            ? "cities"
                            : "zone"
                        );
                        setAdvCityView(true);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-4 py-3 rounded-xl border border-[var(--line)] hover:border-[var(--muted)]"
                    >
                      <span
                        className={`text-[14px] font-semibold truncate max-w-[260px] ${
                          tempCity !== "All" ? "text-[var(--green)]" : "text-[var(--muted)]"
                        }`}
                      >
                        {(() => {
                          const z = cities.find((c) => c.v === tempCity)?.label || "همه مناطق";
                          if (tempCity === "All" || tempCityNames.length === 0) return z;
                          if (tempCityNames.length <= 2) return `${z} · ${tempCityNames.join("، ")}`;
                          return `${z} · ${toFa(tempCityNames.length)} شهر`;
                        })()}
                      </span>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="opacity-50 shrink-0">
                        <path d="M15 18l-6-6 6-6" />
                      </svg>
                    </button>
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">برند و مدل</h4>
                    <button
                      type="button"
                      onClick={() => {
                        setAdvBrandOpen(true);
                        setSelectedBrandId(null);
                        setSelectedModelName(null);
                        setBrandSearch("");
                      }}
                      className="w-full flex items-center justify-between gap-2 px-4 py-3 rounded-xl border border-[var(--line)]"
                    >
                      <span
                        className={`text-[14px] font-semibold truncate ${
                          tempFilters.brand ? "text-[var(--green)]" : "text-[var(--muted)]"
                        }`}
                      >
                        {tempFilters.brand
                          ? [tempFilters.brand, tempFilters.model, tempFilters.trim].filter(Boolean).join(" ")
                          : "انتخاب برند و مدل"}
                      </span>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={`opacity-50 shrink-0 transition-transform ${advBrandOpen ? "-rotate-90" : ""}`}>
                        <path d="M15 18l-6-6 6-6" />
                      </svg>
                    </button>
                    {tempFilters.brand && !advBrandOpen && (
                      <button
                        type="button"
                        onClick={() =>
                          setTempFilters((p) => ({ ...p, brand: "", model: "", trim: "", keyword: "" }))
                        }
                        className="mt-2 text-[12.5px] font-semibold text-[var(--muted)]"
                      >
                        پاک کردن برند و مدل
                      </button>
                    )}
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">محدوده قیمت</h4>
                    <MobileRangeForm
                      mode="price"
                      from={tempFilters.priceFrom}
                      to={tempFilters.priceTo}
                      fromPh="۰"
                      toPh="نامحدود"
                      onApply={(f, t) =>
                        setTempFilters((p) => ({ ...p, priceFrom: f, priceTo: t }))
                      }
                      onClear={() =>
                        setTempFilters((p) => ({ ...p, priceFrom: "", priceTo: "" }))
                      }
                      embed
                    />
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">سال ساخت</h4>
                    <MobileRangeForm
                      mode="year"
                      from={tempFilters.yearFrom}
                      to={tempFilters.yearTo}
                      fromPh="۱۹۹۰"
                      toPh={toFa(new Date().getFullYear() + 1)}
                      onApply={(f, t) =>
                        setTempFilters((p) => ({ ...p, yearFrom: f, yearTo: t }))
                      }
                      onClear={() =>
                        setTempFilters((p) => ({ ...p, yearFrom: "", yearTo: "" }))
                      }
                      embed
                    />
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">کارکرد (کیلومتر)</h4>
                    <MobileRangeForm
                      mode="km"
                      from={tempFilters.kmFrom}
                      to={tempFilters.kmTo}
                      fromPh="۰"
                      toPh="۱,۰۰۰,۰۰۰"
                      onApply={(f, t) =>
                        setTempFilters((p) => ({ ...p, kmFrom: f, kmTo: t }))
                      }
                      onClear={() =>
                        setTempFilters((p) => ({ ...p, kmFrom: "", kmTo: "" }))
                      }
                      embed
                    />
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">نوع بدنه</h4>
                    <div className="grid grid-cols-3 gap-2.5">
                      {bodyTypes.map((b) => {
                        const active = tempFilters.bodyTypes.includes(b.id);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => toggleMulti("bodyTypes", b.id)}
                            className={`flex flex-col items-center gap-1.5 p-2.5 rounded-xl border transition-colors ${
                              active
                                ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)]"
                                : "border-[var(--line)] text-[var(--text)]"
                            }`}
                          >
                            <BodyIcon type={b.icon} />
                            <span className="text-[11px] font-medium text-center leading-tight">
                              {b.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">وضعیت بدنه</h4>
                    <div className="flex flex-wrap gap-2">
                      {bodyConditions.map((c) => {
                        const active = (tempFilters.bodyConditions || []).includes(c);
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => toggleMulti("bodyConditions", c)}
                            className={`px-3 py-2 rounded-full border text-[12.5px] font-medium transition-colors ${
                              active
                                ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                : "border-[var(--line)]"
                            }`}
                          >
                            {c}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">سوخت</h4>
                    <div className="flex flex-wrap gap-2">
                      {fuelTypes.map((f) => {
                        const active = (tempFilters.fuel || []).includes(f.id);
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => toggleMulti("fuel", f.id)}
                            className={`px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                              active
                                ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                : "border-[var(--line)]"
                            }`}
                          >
                            {f.label}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">مشخصات منطقه‌ای</h4>
                    <div className="flex flex-wrap gap-2">
                      {regionalSpecs.map((r) => {
                        const active = (tempFilters.regional || []).includes(r.id);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => toggleMulti("regional", r.id)}
                            className={`px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                              active
                                ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                : "border-[var(--line)]"
                            }`}
                          >
                            {r.label}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">تعداد سرنشین</h4>
                    <div className="flex flex-wrap gap-2">
                      {seats.map((s) => {
                        const active = (tempFilters.seats || []).includes(s);
                        return (
                          <button
                            key={s}
                            type="button"
                            onClick={() => toggleMulti("seats", s)}
                            className={`min-w-[44px] h-10 px-2.5 rounded-full border text-[13.5px] font-medium transition-colors ${
                              active
                                ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                : "border-[var(--line)]"
                            }`}
                          >
                            {s}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">نوع فروشنده</h4>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { id: "", label: "همه" },
                        { id: "dealer", label: "نمایشگاه" },
                        { id: "private", label: "شخصی" },
                      ].map((opt) => {
                        const active = (tempFilters.sellerType || "") === opt.id;
                        return (
                          <button
                            key={opt.id || "all"}
                            type="button"
                            onClick={() =>
                              setTempFilters((p) => ({
                                ...p,
                                sellerType: opt.id,
                                dealerName: opt.id === "dealer" ? p.dealerName : "",
                              }))
                            }
                            className={`px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                              active
                                ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                : "border-[var(--line)]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    {tempFilters.sellerType === "dealer" && (
                      <div className="relative mt-3">
                        <svg
                          className="absolute start-3 top-1/2 -translate-y-1/2 opacity-40"
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <circle cx="11" cy="11" r="7" />
                          <path d="M21 21l-4.3-4.3" />
                        </svg>
                        <input
                          type="text"
                          placeholder="نام نمایشگاه..."
                          value={tempFilters.dealerName || ""}
                          onChange={(e) =>
                            setTempFilters((p) => ({
                              ...p,
                              dealerName: e.target.value,
                            }))
                          }
                          className="w-full border border-[var(--line)] rounded-xl ps-10 pe-4 py-2.5 text-[13.5px] outline-none focus:border-[var(--green)]"
                        />
                      </div>
                    )}
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">رنگ بدنه</h4>
                    <div className="flex flex-wrap gap-2">
                      {visibleExtColors.map((c) => {
                        const active = tempFilters.exterior.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => toggleMulti("exterior", c.id)}
                            className={`flex items-center gap-2 px-3 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                              active
                                ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                : "border-[var(--line)]"
                            }`}
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0"
                              style={{ background: c.color }}
                            />
                            {c.label}
                          </button>
                        );
                      })}
                    </div>
                    {exteriorColors.length > 6 && (
                      <button
                        type="button"
                        onClick={() => setExtColorExpanded(!extColorExpanded)}
                        className="mt-2.5 text-[13px] font-semibold text-[var(--green)]"
                      >
                        {extColorExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                      </button>
                    )}
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">تعداد سیلندر</h4>
                    <div className="flex flex-wrap gap-2">
                      {visibleCyl.map((c) => {
                        const active = tempFilters.cylinders.includes(c);
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => toggleMulti("cylinders", c)}
                            className={`min-w-[44px] h-10 px-2.5 rounded-full border text-[13.5px] font-medium transition-colors ${
                              active
                                ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                : "border-[var(--line)]"
                            }`}
                          >
                            {c}
                          </button>
                        );
                      })}
                    </div>
                    {cylinders.length > 6 && (
                      <button
                        type="button"
                        onClick={() => setCylExpanded(!cylExpanded)}
                        className="mt-2.5 text-[13px] font-semibold text-[var(--green)]"
                      >
                        {cylExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                      </button>
                    )}
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">قدرت موتور (اسب بخار)</h4>
                    <div className="flex flex-wrap gap-2">
                      {visibleHp.map((h) => {
                        const active = tempFilters.horsepower.includes(h);
                        return (
                          <button
                            key={h}
                            type="button"
                            onClick={() => toggleMulti("horsepower", h)}
                            dir="ltr"
                            className={`px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                              active
                                ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                : "border-[var(--line)]"
                            }`}
                          >
                            {h}
                          </button>
                        );
                      })}
                    </div>
                    {horsepower.length > 6 && (
                      <button
                        type="button"
                        onClick={() => setHpExpanded(!hpExpanded)}
                        className="mt-2.5 text-[13px] font-semibold text-[var(--green)]"
                      >
                        {hpExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                      </button>
                    )}
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">حجم موتور (سی‌سی)</h4>
                    <div className="flex flex-wrap gap-2">
                      {visibleEngine.map((e) => {
                        const active = tempFilters.engine.includes(e);
                        return (
                          <button
                            key={e}
                            type="button"
                            onClick={() => toggleMulti("engine", e)}
                            dir="ltr"
                            className={`px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                              active
                                ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                : "border-[var(--line)]"
                            }`}
                          >
                            {e}
                          </button>
                        );
                      })}
                    </div>
                    {engineCaps.length > 6 && (
                      <button
                        type="button"
                        onClick={() => setEngineExpanded(!engineExpanded)}
                        className="mt-2.5 text-[13px] font-semibold text-[var(--green)]"
                      >
                        {engineExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                      </button>
                    )}
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">امکانات</h4>
                    <div className="flex flex-wrap gap-2">
                      {visibleFeatures.map((f) => {
                        const active = tempFilters.features.includes(f);
                        return (
                          <button
                            key={f}
                            type="button"
                            onClick={() => toggleMulti("features", f)}
                            className={`px-3.5 py-2 rounded-full border text-[13px] font-medium transition-colors ${
                              active
                                ? "border-[var(--green)] bg-[var(--green-pale)] text-[var(--green)] font-bold"
                                : "border-[var(--line)]"
                            }`}
                          >
                            {f}
                          </button>
                        );
                      })}
                    </div>
                    {allFeatures.length > 8 && (
                      <button
                        type="button"
                        onClick={() => setFeaturesExpanded(!featuresExpanded)}
                        className="mt-2.5 text-[13px] font-semibold text-[var(--green)]"
                      >
                        {featuresExpanded ? "نمایش کمتر" : "نمایش بیشتر"}
                      </button>
                    )}
                  </section>

                  <section>
                    <h4 className="text-[14px] font-bold text-[var(--text)] mb-3">کلمات کلیدی</h4>
                    <input
                      type="text"
                      placeholder="مثلاً سانروف، دوربین ۳۶۰..."
                      value={tempFilters.keywords ?? ""}
                      onChange={(e) =>
                        setTempFilters((p) => ({ ...p, keywords: e.target.value }))
                      }
                      className="w-full border border-[var(--line)] rounded-xl px-4 py-3 text-[14px] outline-none focus:border-[var(--green)]"
                    />
                  </section>
                </div>
              )}
            </div>

            {/* فوتر ثابت: پاک کردن + اعمال */}
            {openField === "advanced" && advCityView && cityStep === "cities" && (
              <div className="border-t border-[var(--line)] p-3 bg-[var(--card)] shrink-0 safe-area-pb">
                <button
                  type="button"
                  onClick={() => setAdvCityView(false)}
                  className="w-full py-3.5 rounded-xl bg-[var(--ink)] text-white text-[14px] font-bold"
                >
                  اعمال
                </button>
              </div>
            )}
            {(openField === "city" || (openField === "advanced" && !advCityView && !advBrandOpen)) && (
              <div className="border-t border-[var(--line)] p-3 flex gap-2 bg-[var(--card)] shrink-0 safe-area-pb">
                <button
                  type="button"
                  onClick={() => {
                    if (openField === "city") {
                      setTempCity("All");
                      setTempCityNames([]);
                      setCityStep("zone");
                      setFilters((p) => ({ ...p, city: "All", cityNames: [] }));
                      onCityChange?.("All", "همه مناطق");
                      setOpenField(null);
                      scrollToTop();
                    } else {
                      // فقط موبایل: پاک‌کردن محدوده‌ها + فیلتر پیشرفته (clearAdvanced دسکتاپ دست‌نخورده)
                      const cleared = {
                        ...tempFilters,
                        priceFrom: "",
                        priceTo: "",
                        yearFrom: "",
                        yearTo: "",
                        kmFrom: "",
                        kmTo: "",
                        areaText: "",
                        bodyTypes: [] as string[],
                        bodyConditions: [] as string[],
                        seats: [] as string[],
                        regional: [] as string[],
                        keywords: "",
                        fuel: [] as string[],
                        cylinders: [] as string[],
                        horsepower: [] as string[],
                        exterior: [] as string[],
                        engine: [] as string[],
                        features: [] as string[],
                        sellerType: "",
                        dealerName: "",
                      };
                      const all = { ...cleared, brand: "", model: "", trim: "", keyword: "" };
                      setTempFilters(all);
                      setTempCity("All");
                      setTempCityNames([]);
                      setSelectedBrandId(null);
                      setSelectedModelName(null);
                      setFilters((p) => ({ ...p, ...all, city: "All", cityNames: [] }));
                      onCityChange?.("All", "همه مناطق");
                      setOpenField(null);
                      scrollToTop();
                    }
                  }}
                  className="flex-1 py-3.5 rounded-xl border border-[var(--line)] text-[14px] font-semibold text-[var(--text)]"
                >
                  پاک کردن
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (openField === "city") {
                      applyCity();
                    } else {
                      const nextNames =
                        tempCity === "All" ? [] : normalizeCityNames(tempCityNames);
                      setFilters({
                        ...tempFilters,
                        city: tempCity,
                        cityNames: nextNames,
                        keywords: (tempFilters.keywords || "").trim(),
                        areaText: (tempFilters.areaText || "").trim(),
                        sellerType: tempFilters.sellerType || "",
                        dealerName: (tempFilters.dealerName || "").trim(),
                      });
                      const label =
                        cities.find((c) => c.v === tempCity)?.label || "همه مناطق";
                      onCityChange?.(tempCity, label);
                      setOpenField(null);
                      scrollToTop();
                    }
                  }}
                  className="flex-[1.4] py-3.5 rounded-xl bg-[var(--ink)] text-white text-[14px] font-bold"
                >
                  {openField === "city" ? "اعمال" : "اعمال فیلترها"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/** فرم محدوده برای پنل موبایل — از همان منطق RangeDropdown استفاده می‌کند ولی تمام‌صفحه */
function MobileRangeForm({
  mode,
  from,
  to,
  fromPh,
  toPh,
  onApply,
  onClear,
  embed = false,
}: {
  mode: "price" | "year" | "km";
  from: string;
  to: string;
  fromPh: string;
  toPh: string;
  onApply: (from: string, to: string) => void;
  onClear: () => void;
  /** داخل شیت فیلترها: همگام فوری بدون دکمه اعمال بزرگ */
  embed?: boolean;
}) {
  const [localFrom, setLocalFrom] = useState(onlyDigits(from));
  const [localTo, setLocalTo] = useState(onlyDigits(to));
  const [activeSide, setActiveSide] = useState<"from" | "to" | null>(null);

  useEffect(() => {
    setLocalFrom(onlyDigits(from));
    setLocalTo(onlyDigits(to));
  }, [from, to]);

  const isPrice = mode === "price";
  const isKm = mode === "km";
  const isYear = mode === "year";

  const fromSuggestions = (() => {
    if (isPrice && activeSide === "from") return getPriceSuggestions(localFrom);
    if (isKm && activeSide === "from") return getKmSuggestions(localFrom);
    return [] as { value: string; label: string }[];
  })();
  const toSuggestions = (() => {
    if (isPrice && activeSide === "to") return getPriceSuggestions(localTo);
    if (isKm && activeSide === "to") return getKmSuggestions(localTo);
    return [] as { value: string; label: string }[];
  })();

  const YEAR_MIN = 1990;
  const YEAR_MAX = new Date().getFullYear() + 1;
  const KM_MAX = 1_000_000;

  const hasFrom = localFrom.length > 0;
  const hasTo = localTo.length > 0;
  const fromNum = hasFrom ? Number(localFrom) : NaN;
  const toNum = hasTo ? Number(localTo) : NaN;

  const rangeOrderInvalid =
    hasFrom &&
    hasTo &&
    !Number.isNaN(fromNum) &&
    !Number.isNaN(toNum) &&
    fromNum > toNum;

  const isYearOutOfRange = (val: string) => {
    if (!isYear || val.length !== 4) return false;
    const n = Number(val);
    return Number.isNaN(n) || n < YEAR_MIN || n > YEAR_MAX;
  };

  const fromYearInvalid = isYearOutOfRange(localFrom);
  const toYearInvalid = isYearOutOfRange(localTo);
  const yearRangeInvalid = fromYearInvalid || toYearInvalid;

  const isKmOutOfRange = (val: string) => {
    if (!isKm || !val) return false;
    const n = Number(val);
    return Number.isNaN(n) || n > KM_MAX;
  };

  const fromKmInvalid = isKmOutOfRange(localFrom);
  const toKmInvalid = isKmOutOfRange(localTo);
  const kmRangeInvalid = fromKmInvalid || toKmInvalid;

  const rangeInvalid = rangeOrderInvalid || yearRangeInvalid || kmRangeInvalid;

  const errorMessage = (() => {
    if (isPrice && rangeOrderInvalid) {
      return "مقدار وارد شده اشتباه است. لطفاً محدوده قیمت را درست وارد کنید.";
    }
    if (isYear && yearRangeInvalid) {
      return "مقدار وارد شده اشتباه است. لطفاً محدوده سال را درست وارد کنید.";
    }
    if (isKm && kmRangeInvalid) {
      return "مقدار وارد شده اشتباه است. لطفاً محدوده کیلومتر را درست وارد کنید.";
    }
    if (rangeOrderInvalid) {
      return "مقدار وارد شده اشتباه است. لطفاً محدوده را درست وارد کنید.";
    }
    return "";
  })();

  const inputBorderClass = rangeInvalid
    ? "border-red-500 focus:border-red-500"
    : "border-[var(--line)] focus:border-[var(--green)]";

  const displayFrom = isPrice || isKm ? formatGrouped(localFrom) : toFa(localFrom);
  const displayTo = isPrice || isKm ? formatGrouped(localTo) : toFa(localTo);

  const handleFromChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let digits = onlyDigits(e.target.value);
    if (isYear) {
      digits = digits.slice(0, 4);
      digits = maybeSolarToGregorian(digits);
    }
    if (isKm) {
      digits = digits.slice(0, 7);
    }
    if (isPrice) {
      digits = digits.slice(0, 12);
    }
    setLocalFrom(digits);
    setActiveSide("from");
    if (embed) onApply(digits, localTo);
  };

  const handleToChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let digits = onlyDigits(e.target.value);
    if (isYear) {
      digits = digits.slice(0, 4);
      digits = maybeSolarToGregorian(digits);
    }
    if (isKm) {
      digits = digits.slice(0, 7);
    }
    if (isPrice) {
      digits = digits.slice(0, 12);
    }
    setLocalTo(digits);
    setActiveSide("to");
    if (embed) onApply(localFrom, digits);
  };

  const pickSuggestion = (side: "from" | "to", value: string) => {
    if (side === "from") {
      setLocalFrom(value);
      if (embed) onApply(value, localTo);
    } else {
      setLocalTo(value);
      if (embed) onApply(localFrom, value);
    }
    setActiveSide(null);
  };

  const handleApply = () => {
    if (rangeInvalid) return;
    onApply(localFrom, localTo);
  };

  return (
    <div className={embed ? "space-y-2" : "space-y-4"}>
      <div className="flex gap-3">
        <div className="flex-1 flex flex-col gap-1.5 relative">
          <label className="text-[12px] font-semibold text-[var(--muted)]">از</label>
          <input
            type="text"
            inputMode="numeric"
            placeholder={fromPh}
            value={displayFrom}
            onChange={handleFromChange}
            onFocus={() => setActiveSide("from")}
            className={`rounded-xl px-3 py-3 text-[15px] outline-none w-full text-left border ${inputBorderClass}`}
            dir="ltr"
          />
          {fromSuggestions.length > 0 && (
            <div className="absolute top-full start-0 end-0 mt-1 bg-[var(--card)] border border-[var(--line)] rounded-xl shadow-lg z-10 overflow-hidden">
              {fromSuggestions.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => pickSuggestion("from", s.value)}
                  className="w-full text-right px-3 py-2.5 text-[13.5px] font-semibold hover:bg-[var(--green-pale)] hover:text-[var(--green)] transition-colors border-b border-[var(--line)] last:border-0"
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex-1 flex flex-col gap-1.5 relative">
          <label className="text-[12px] font-semibold text-[var(--muted)]">تا</label>
          <input
            type="text"
            inputMode="numeric"
            placeholder={toPh}
            value={displayTo}
            onChange={handleToChange}
            onFocus={() => setActiveSide("to")}
            className={`rounded-xl px-3 py-3 text-[15px] outline-none w-full text-left border ${inputBorderClass}`}
            dir="ltr"
          />
          {toSuggestions.length > 0 && (
            <div className="absolute top-full start-0 end-0 mt-1 bg-[var(--card)] border border-[var(--line)] rounded-xl shadow-lg z-10 overflow-hidden">
              {toSuggestions.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => pickSuggestion("to", s.value)}
                  className="w-full text-right px-3 py-2.5 text-[13.5px] font-semibold hover:bg-[var(--green-pale)] hover:text-[var(--green)] transition-colors border-b border-[var(--line)] last:border-0"
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {errorMessage && (
        <p className="text-[12.5px] text-red-500 font-medium px-0.5">{errorMessage}</p>
      )}
      {!embed && (
        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onClear}
            className="flex-1 py-3.5 rounded-xl border border-[var(--line)] text-[14px] font-semibold"
          >
            پاک کردن
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={rangeInvalid}
            className={`flex-[1.4] py-3.5 rounded-xl text-[14px] font-bold ${
              rangeInvalid
                ? "bg-[var(--line)] text-[var(--muted)] cursor-not-allowed"
                : "bg-[var(--ink)] text-white"
            }`}
          >
            اعمال
          </button>
        </div>
      )}
      {embed && (localFrom || localTo) && (
        <button
          type="button"
          onClick={() => {
            setLocalFrom("");
            setLocalTo("");
            onClear();
          }}
          className="text-[12.5px] font-semibold text-[var(--muted)]"
        >
          پاک کردن این محدوده
        </button>
      )}
    </div>
  );
}

/**
 * نرمال‌سازی متن برای جستجوی فارسی/انگلیسی
 * (نیم‌فاصله، فاصله، ی/ک عربی، همزه و کاراکترهای نامرئی)
 */
export function normalizeSearchText(s: string): string {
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

/**
 * بررسی می‌کند آیا آگهی با کلمات کلیدی مچ می‌شود.
 * در امکانات، توضیحات فروشنده، عنوان و هر متن دیگری جستجو می‌کند.
 * چند کلمه با فاصله = همه باید پیدا شوند (AND).
 *
 * مثال استفاده در صفحه لیست:
 *   ads.filter(ad => matchesKeywords(
 *     [ad.title, ad.description, ...(ad.features || [])],
 *     filters.keywords
 *   ))
 */
export function matchesKeywords(
  texts: Array<string | null | undefined> | string,
  keywords: string
): boolean {
  const q = (keywords || "").trim();
  if (!q) return true;

  const haystack = normalizeSearchText(
    (Array.isArray(texts) ? texts : [texts])
      .filter(Boolean)
      .join(" ")
  );

  // هر کلمه (جدا شده با فاصله) باید در متن باشد
  const terms = q
    .split(/\s+/)
    .map((t) => normalizeSearchText(t))
    .filter(Boolean);

  if (terms.length === 0) return true;
  return terms.every((term) => haystack.includes(term));
}

/** تبدیل ارقام فارسی/عربی به انگلیسی و نگه‌داشتن فقط رقم */
function onlyDigits(s: string) {
  const normalized = s
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  return normalized.replace(/[^\d]/g, "");
}

/** جداکننده سه‌رقمی با ارقام فارسی (۵,۵۰۰,۰۰۰,۰۰۰) */
function formatGrouped(digits: string) {
  if (!digits) return "";
  return toFa(digits.replace(/\B(?=(\d{3})+(?!\d))/g, ","));
}

/** برچسب خوانا برای قیمت — فقط متن، مثلاً «۵.۵ میلیارد تومان» */
function priceHumanLabel(value: number): string {
  if (value >= 1_000_000_000) {
    const b = value / 1_000_000_000;
    const str = Number.isInteger(b) ? String(b) : b.toFixed(1).replace(/\.0$/, "");
    return `${toFa(str)} میلیارد تومان`;
  }
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    const str = Number.isInteger(m) ? String(m) : m.toFixed(1).replace(/\.0$/, "");
    return `${toFa(str)} میلیون تومان`;
  }
  if (value >= 1_000) {
    return `${toFa(formatGrouped(String(value)))} هزار تومان`;
  }
  return `${toFa(String(value))} تومان`;
}

/**
 * پیشنهاد قیمت بر اساس عددی که کاربر تایپ کرده.
 * مثلاً برای «۵۵»:
 *   ۵۵ میلیون → 55,000,000
 *   ۵۵۰ میلیون → 550,000,000
 *   ۵.۵ میلیارد → 5,500,000,000
 *   ۵۵ میلیارد → 55,000,000,000
 */
function getPriceSuggestions(rawDigits: string): { value: string; label: string }[] {
  const digits = onlyDigits(rawDigits);
  if (!digits) return [];
  const n = Number(digits);
  if (!n || Number.isNaN(n)) return [];

  const multipliers = [1_000_000, 10_000_000, 100_000_000, 1_000_000_000];
  const seen = new Set<number>();
  const out: { value: string; label: string }[] = [];

  const MIN_PRICE = 600_000_000; // زیر ۶۰۰ میلیون پیشنهاد نشود

  for (const m of multipliers) {
    const val = n * m;
    // از ۶۰۰ میلیون تا حدود ۱۰۰ میلیارد
    if (val < MIN_PRICE || val > 100_000_000_000) continue;
    if (seen.has(val)) continue;
    seen.add(val);
    out.push({ value: String(val), label: priceHumanLabel(val) });
  }

  // اگر خود عدد از قبل در مقیاس مناسب باشد، همان را هم پیشنهاد بده
  if (n >= MIN_PRICE && n <= 100_000_000_000 && !seen.has(n)) {
    out.unshift({ value: String(n), label: priceHumanLabel(n) });
  }

  return out.slice(0, 5);
}

/** پیشنهاد کیلومتر بر اساس عددی که کاربر تایپ کرده */
function getKmSuggestions(rawDigits: string): { value: string; label: string }[] {
  const digits = onlyDigits(rawDigits);
  if (!digits) return [];
  const n = Number(digits);
  if (!n || Number.isNaN(n)) return [];

  const SUGGEST_MAX = 350_000; // پیشنهادها از این بیشتر نشوند
  const multipliers = [100, 1_000, 10_000]; // اول کوچک‌ترها
  const seen = new Set<number>();
  const out: { value: string; label: string }[] = [];

  for (const m of multipliers) {
    const val = n * m;
    if (val < 1_000 || val > SUGGEST_MAX) continue; // زیر هزار پیشنهاد نشود
    if (seen.has(val)) continue;
    seen.add(val);
    out.push({ value: String(val), label: `${formatGrouped(String(val))} کیلومتر` });
  }

  // اگر خود عدد در بازه معقول باشد
  if (n >= 1_000 && n <= SUGGEST_MAX && !seen.has(n)) {
    out.unshift({ value: String(n), label: `${formatGrouped(String(n))} کیلومتر` });
  }

  return out.slice(0, 4);
}

/** اگر عدد در بازه شمسی معمول باشد، به میلادی تبدیل می‌کند */
function maybeSolarToGregorian(digits: string): string {
  if (!digits) return "";
  const n = Number(digits);
  if (Number.isNaN(n)) return digits;

  // بازه معمول سال شمسی خودروها (حدود ۱۳۷۰ تا ۱۴۰۵)
  if (n >= 1300 && n <= 1410) {
    return String(n + 621);
  }
  return digits;
}

function RangeDropdown({
  from,
  to,
  fromPh,
  toPh,
  minYear,
  mode = "plain",
  onApply,
  onClear,
}: {
  from: string;
  to: string;
  fromPh: string;
  toPh: string;
  minYear?: number;
  mode?: "plain" | "price" | "year" | "km";
  onApply: (from: string, to: string) => void;
  onClear: () => void;
}) {
  const [localFrom, setLocalFrom] = useState(onlyDigits(from));
  const [localTo, setLocalTo] = useState(onlyDigits(to));
  const [activeSide, setActiveSide] = useState<"from" | "to" | null>(null);

  const isPrice = mode === "price";
  const isYear = mode === "year";
  const isKm = mode === "km";

  const YEAR_MIN = minYear ?? 1990;
  const YEAR_MAX = new Date().getFullYear() + 1; // امسال + ۱ (خودکار آپدیت می‌شود)
  const KM_MAX = 1_000_000;

  const fromSuggestions = (() => {
    if (isPrice && activeSide === "from") return getPriceSuggestions(localFrom);
    if (isKm && activeSide === "from") return getKmSuggestions(localFrom);
    return [];
  })();
  const toSuggestions = (() => {
    if (isPrice && activeSide === "to") return getPriceSuggestions(localTo);
    if (isKm && activeSide === "to") return getKmSuggestions(localTo);
    return [];
  })();

  // فقط وقتی هر دو طرف واقعاً عدد دارند و «از» > «تا»
  // اگر حداکثر خالی باشد، خطا نشان داده نمی‌شود
  const hasFrom = localFrom.length > 0;
  const hasTo = localTo.length > 0;
  const fromNum = hasFrom ? Number(localFrom) : NaN;
  const toNum = hasTo ? Number(localTo) : NaN;

  const rangeOrderInvalid =
    hasFrom &&
    hasTo &&
    !Number.isNaN(fromNum) &&
    !Number.isNaN(toNum) &&
    fromNum > toNum;

  // اعتبارسنجی محدوده سال (فقط وقتی ۴ رقم کامل وارد شده)
  const isYearOutOfRange = (val: string) => {
    if (!isYear || val.length !== 4) return false;
    const n = Number(val);
    return Number.isNaN(n) || n < YEAR_MIN || n > YEAR_MAX;
  };

  const fromYearInvalid = isYearOutOfRange(localFrom);
  const toYearInvalid = isYearOutOfRange(localTo);
  const yearRangeInvalid = fromYearInvalid || toYearInvalid;

  // اعتبارسنجی سقف کیلومتر
  const isKmOutOfRange = (val: string) => {
    if (!isKm || !val) return false;
    const n = Number(val);
    return Number.isNaN(n) || n > KM_MAX;
  };

  const fromKmInvalid = isKmOutOfRange(localFrom);
  const toKmInvalid = isKmOutOfRange(localTo);
  const kmRangeInvalid = fromKmInvalid || toKmInvalid;

  const rangeInvalid = rangeOrderInvalid || yearRangeInvalid || kmRangeInvalid;

  const errorMessage = (() => {
    if (isPrice && rangeOrderInvalid) {
      return "مقدار وارد شده اشتباه است. لطفاً محدوده قیمت را درست وارد کنید.";
    }
    if (isYear && yearRangeInvalid) {
      return "مقدار وارد شده اشتباه است. لطفاً محدوده سال را درست وارد کنید.";
    }
    if (isKm && kmRangeInvalid) {
      return "مقدار وارد شده اشتباه است. لطفاً محدوده کیلومتر را درست وارد کنید.";
    }
    if (rangeOrderInvalid) {
      return "مقدار وارد شده اشتباه است. لطفاً محدوده را درست وارد کنید.";
    }
    return "";
  })();

  const inputBorderClass = rangeInvalid
    ? "border-red-500 focus:border-red-500"
    : "border-[var(--line)] focus:border-[var(--green)]";

  const handleFromChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let digits = onlyDigits(e.target.value);
    if (isYear) {
      // حداکثر ۴ رقم برای سال
      digits = digits.slice(0, 4);
      digits = maybeSolarToGregorian(digits);
    }
    if (isKm) {
      // حداکثر ۷ رقم (۱,۰۰۰,۰۰۰)
      digits = digits.slice(0, 7);
    }
    if (isPrice) {
      // حداکثر ۱۲ رقم برای قیمت
      digits = digits.slice(0, 12);
    }
    setLocalFrom(digits);
    setActiveSide("from");
  };

  const handleToChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let digits = onlyDigits(e.target.value);
    if (isYear) {
      // حداکثر ۴ رقم برای سال
      digits = digits.slice(0, 4);
      digits = maybeSolarToGregorian(digits);
    }
    if (isKm) {
      // حداکثر ۷ رقم (۱,۰۰۰,۰۰۰)
      digits = digits.slice(0, 7);
    }
    if (isPrice) {
      // حداکثر ۱۲ رقم برای قیمت
      digits = digits.slice(0, 12);
    }
    setLocalTo(digits);
    setActiveSide("to");
  };

  const pickSuggestion = (side: "from" | "to", value: string) => {
    if (side === "from") setLocalFrom(value);
    else setLocalTo(value);
    setActiveSide(null);
  };

  // نمایش با ارقام فارسی + جداکننده برای قیمت و کیلومتر
  const displayFrom = isPrice || isKm ? formatGrouped(localFrom) : toFa(localFrom);
  const displayTo = isPrice || isKm ? formatGrouped(localTo) : toFa(localTo);

  const handleApply = () => {
    // فقط حداقل، فقط حداکثر، یا هر دو (در صورت معتبر بودن) قابل اعمال است
    if (rangeInvalid) return;
    onApply(localFrom, localTo);
  };

  return (
    <div
      className="absolute top-[calc(100%+10px)] start-0 min-w-[320px] bg-[var(--card)] border border-[var(--line)] rounded-xl shadow-[0_14px_32px_rgba(20,23,28,0.14)] p-2 z-50"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="p-2.5">
        <div className="flex gap-2.5 px-1.5">
          {/* از */}
          <div className="flex-1 flex flex-col gap-1.5 relative">
            <label
              className={`text-[12px] font-semibold ${
                rangeInvalid ? "text-red-500" : "text-[var(--muted)]"
              }`}
            >
              از
            </label>
            <input
              type="text"
              inputMode="numeric"
              placeholder={fromPh}
              value={displayFrom}
              onChange={handleFromChange}
              onFocus={() => setActiveSide("from")}
              className={`border rounded-lg px-2.5 py-2 text-[13.5px] outline-none w-full text-left ${inputBorderClass}`}
              dir="ltr"
              aria-invalid={rangeInvalid}
            />
            {fromSuggestions.length > 0 && (
              <div className="absolute top-full start-0 end-0 mt-1 bg-[var(--card)] border border-[var(--line)] rounded-lg shadow-lg z-10 overflow-hidden">
                {fromSuggestions.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => pickSuggestion("from", s.value)}
                    className="w-full text-right px-3 py-2.5 text-[13.5px] font-semibold hover:bg-[var(--green-pale)] hover:text-[var(--green)] transition-colors border-b border-[var(--line)] last:border-0"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* تا */}
          <div className="flex-1 flex flex-col gap-1.5 relative">
            <label
              className={`text-[12px] font-semibold ${
                rangeInvalid ? "text-red-500" : "text-[var(--muted)]"
              }`}
            >
              تا
            </label>
            <input
              type="text"
              inputMode="numeric"
              placeholder={toPh}
              value={displayTo}
              onChange={handleToChange}
              onFocus={() => setActiveSide("to")}
              className={`border rounded-lg px-2.5 py-2 text-[13.5px] outline-none w-full text-left ${inputBorderClass}`}
              dir="ltr"
              aria-invalid={rangeInvalid}
            />
            {toSuggestions.length > 0 && (
              <div className="absolute top-full start-0 end-0 mt-1 bg-[var(--card)] border border-[var(--line)] rounded-lg shadow-lg z-10 overflow-hidden">
                {toSuggestions.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => pickSuggestion("to", s.value)}
                    className="w-full text-right px-3 py-2.5 text-[13.5px] font-semibold hover:bg-[var(--green-pale)] hover:text-[var(--green)] transition-colors border-b border-[var(--line)] last:border-0"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {rangeInvalid && (
          <p className="mt-2.5 px-1.5 text-[12.5px] text-red-500 font-medium leading-relaxed">
            {errorMessage}
          </p>
        )}

        <div className="flex gap-2 pt-3.5 mt-3 border-t border-[var(--line)] px-1.5">
          <button
            onClick={onClear}
            className="px-4 py-2.5 border border-[var(--line)] rounded-lg text-[13px] font-semibold text-[var(--text)] hover:border-[var(--muted)]"
          >
            پاک کردن
          </button>
          <button
            onClick={handleApply}
            disabled={rangeInvalid}
            className={`flex-1 px-4 py-2.5 rounded-lg text-[13px] font-bold transition-colors ${
              rangeInvalid
                ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                : "bg-[var(--ink)] text-white hover:bg-black"
            }`}
          >
            اعمال فیلترها
          </button>
        </div>
      </div>
    </div>
  );
}
