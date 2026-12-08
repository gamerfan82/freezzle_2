"use client";

import {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  getCurrentSeller,
  activateSeller,
  getSellerByActivationToken,
  loginSeller,
  clearSession,
  getListingsBySeller,
  deleteListing,
  getOpenDemands,
  getAllDemands,
  getDemandsForSeller,
  respondSearching,
  respondFound,
  getNotifications,
  getUnreadCount,
  markAllNotifsRead,
  syncDemandsFromOrders,
  ensureDefaultInviteCodes,
  forceSeedDemoDemand,
  isInviteRequired,
  type GulfSeller,
  type GulfListing,
  type GulfDemand,
  type GulfNotification,
  type FoundCarPayload,
} from "@/lib/gulfStore";
import {
  Search,
  Bookmark,
  MoreHorizontal,
  Calendar,
  Gauge,
  Palette,
  Car,
  Fuel,
  Globe2,
  Wallet,
  Check,
  Clock,
  User,
  Phone,
  MessageCircle,
  MapPin,
  Copy,
  LogOut,
  ChevronDown,
  Printer,
} from "lucide-react";
import Footer from "@/components/Footer";
import GulfListingWizard from "@/components/GulfListingWizard";

/* ───────── پیام ادمین ↔ فروشنده روی هر آگهی ───────── */
const LISTING_MSG_KEY = "freezzle_gulf_listing_messages";

type ListingMsg = {
  id: string;
  listingId: string;
  sellerId: string;
  from: "admin" | "seller" | "system";
  text: string;
  createdAt: string;
  /** فروشنده دیده است؟ */
  readBySeller: boolean;
};

function loadListingMessages(): ListingMsg[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LISTING_MSG_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveListingMessages(list: ListingMsg[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(LISTING_MSG_KEY, JSON.stringify(list.slice(0, 500)));
  window.dispatchEvent(new Event("freezzle-gulf-listing-messages"));
}

function getListingMessages(listingId: string, sellerId: string): ListingMsg[] {
  return loadListingMessages()
    .filter((m) => m.listingId === listingId && m.sellerId === sellerId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function countUnreadListingMessages(listingId: string, sellerId: string): number {
  return getListingMessages(listingId, sellerId).filter(
    (m) => !m.readBySeller && m.from !== "seller"
  ).length;
}

function markListingMessagesRead(listingId: string, sellerId: string) {
  const all = loadListingMessages();
  let changed = false;
  const next = all.map((m) => {
    if (
      m.listingId === listingId &&
      m.sellerId === sellerId &&
      !m.readBySeller &&
      m.from !== "seller"
    ) {
      changed = true;
      return { ...m, readBySeller: true };
    }
    return m;
  });
  if (changed) saveListingMessages(next);
}

function appendSellerListingMessage(
  listingId: string,
  sellerId: string,
  text: string
) {
  const msg: ListingMsg = {
    id: `lm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    listingId,
    sellerId,
    from: "seller",
    text: text.trim(),
    createdAt: new Date().toISOString(),
    readBySeller: true,
  };
  if (!msg.text) return;
  saveListingMessages([...loadListingMessages(), msg]);
}

/* ───────── اعلان «آگهی توسط ادمین حذف شد» ───────── */
const ADMIN_DELETED_KEY = "freezzle_gulf_admin_deleted_listings";

type AdminDeletedNotice = {
  id: string;
  listingId: string;
  sellerId: string;
  title: string;
  createdAt: string;
  dismissed: boolean;
};

function loadAdminDeleted(): AdminDeletedNotice[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ADMIN_DELETED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function dismissAdminDeleted(id: string) {
  if (typeof window === "undefined") return;
  try {
    const next = loadAdminDeleted().map((n) =>
      n.id === id ? { ...n, dismissed: true } : n
    );
    localStorage.setItem(ADMIN_DELETED_KEY, JSON.stringify(next));
  } catch {
    /* */
  }
}

/* ───────── i18n ───────── */
type Lang = "fa" | "en" | "ar";

const T: Record<Lang, Record<string, string>> = {
  fa: {
    NOT_ALLOWED: "این درخواست مخصوص فروشنده دیگری است",
    STORAGE_FULL: "حافظه مرورگر پر است؛ تعداد یا حجم عکس‌ها را کم کنید",
    panel: "پنل فروشنده",
    password: "رمز عبور",
    passwordConfirm: "تکرار رمز عبور",
    setPasswordTitle: "ساخت رمز عبور",
    setPasswordHint: "حساب شما تأیید شده است. برای ورودهای بعدی یک رمز عبور بسازید.",
    setPasswordBtn: "ثبت رمز و ورود",
    PASSWORD_REQUIRED: "رمز عبور را وارد کنید",
    WRONG_PASSWORD: "رمز عبور اشتباه است",
    PASSWORD_SHORT: "رمز عبور حداقل ۶ کاراکتر باشد",
    PASSWORD_MISMATCH: "دو رمز یکسان نیستند",
    ACTIVATION_REQUIRED: "برای اولین ورود از لینک فعال‌سازی که فری‌زل در واتساپ فرستاده استفاده کنید",
    ACTIVATION_INVALID: "لینک فعال‌سازی نامعتبر یا منقضی است — از فری‌زل لینک جدید بخواهید",
    login: "ورود",
    register: "ثبت‌نام",
    logout: "خروج",
    name: "نام",
    whatsapp: "واتساپ (با کد کشور)",
    iranPhone: "شماره موبایل ایران",
    iranPhoneHint: "مثال: ۰۹۱۲۳۴۵۶۷۸۹",
    country: "کشور",
    city: "شهر",
    invite: "کد دعوت",
    home: "خانه",
    requests: "درخواست‌ها",
    cars: "آگهی‌ها",
    hello: "سلام",
    buyerRequests: "درخواست‌های بازار",
    buyerRequestsDesc: "فرم، بودجه و قابل‌سفارش — برای همه فروشندگان · بدون اطلاعات شخصی",
    listingInquiries: "درخواست روی آگهی‌های من",
    listingInquiriesDesc: "خریدار روی آگهی شما درخواست داده — فقط شما می‌بینید",
    listingInquiriesEmpty: "هنوز درخواستی روی آگهی‌های شما ثبت نشده",
    relatedListing: "آگهی مرتبط",
    openInquiry: "مشاهده و پاسخ",
    myCars: "آگهی‌های من",
    messages: "پیام‌ها",
    newMessages: "پیام جدید",
    noListingMessages: "پیامی برای این آگهی نیست",
    writeToFreezzle: "پیام به فری‌زل…",
    send: "ارسال",
    chatWithAdmin: "گفتگو با فری‌زل درباره این آگهی",
    myOffers: "پیشنهادهای من",
    navOffers: "پیشنهادها",
    myOffersDesc: "همه ماشین‌هایی که برای درخواست‌ها فرستاده‌اید",
    myOffersEmpty: "هنوز پیشنهادی ارسال نکرده‌اید",
    offerForRequest: "درخواست",
    offerCar: "ماشین پیشنهادی",
    offerPrice: "قیمت",
    offerSentAt: "زمان ارسال",
    addCar: "ثبت آگهی جدید",
    noRequests: "هنوز درخواستی نیست",
    open: "باز",
    closed: "بسته",
    back: "بازگشت",
    year: "سال",
    budget: "بودجه",
    maxKm: "حداکثر کارکرد",
    color: "رنگ",
    body: "نوع بدنه",
    sourceCountry: "کشور مبدأ",
    deliveryZone: "منطقه آزاد تحویل",
    priceHint: "قیمت تقریبی",
    aed: "درهم",
    notes: "توضیحات",
    tag: "برچسب",
    searching: "در حال جستجو",
    found: "پیدا کردم",
    searchingHint: "یعنی الان در حال پیدا کردن این خودرو هستید",
    foundHint: "مشخصات و عکس ماشینی که پیدا کردید را وارد کنید",
    sendSearching: "ثبت: در حال جستجو",
    submitFound: "ثبت خودرو پیدا‌شده",
    filterAll: "همه",
    filterSearching: "در حال جستجو",
    filterFound: "پیدا شده",
    filterNone: "بدون واکنش",
    exportExcel: "خروجی اکسل",
    printList: "پرینت",
    myReaction: "واکنش من",
    noReaction: "بدون واکنش",
    downloadFile: "دریافت فایل",
    brand: "برند",
    model: "مدل",
    km: "کارکرد (کیلومتر)",
    priceAed: "قیمت (درهم)",
    photos: "عکس‌ها",
    description: "توضیح",
    required: "الزامی",
    optionalMessage: "پیام اختیاری برای تیم فری‌زل",
    yourStatus: "وضعیت شما",
    statusSearching: "در حال جستجو",
    statusFound: "پیدا شده — ارسال شد",
    noCars: "آگهی ثبت نشده",
    saveCar: "ثبت آگهی",
    delete: "حذف",
    edit: "ویرایش",
    editCar: "ویرایش آگهی",
    pending: "بررسی",
    approved: "تأیید",
    rejected: "رد",
    sold: "فروخته",
    privateNote: "اطلاعات شخصی مشتری نمایش داده نمی‌شود",
    choose: "انتخاب",
    authPrivate: "مخصوص فروشندگان مقیم خارج — فقط با لینک اختصاصی",
    haveAccount: "حساب دارید؟",
    noAccount: "حساب ندارید؟",
    landTitle: "خودروی خود را به خریداران مناطق آزاد ایران معرفی کنید",
    landDesc: "اگر در امارات، قطر یا کشورهای حاشیه خلیج هستید، با این پنل آگهی می‌گذارید و وقتی خریدار ایرانی سفارش داد، همان‌جا مطلع می‌شوید و پاسخ می‌دهید.",
    howTitle: "چطور کار می‌کند؟",
    step1t: "دریافت لینک فعال‌سازی",
    step1d: "تیم فری‌زل حساب شما را می‌سازد و لینک فعال‌سازی را در واتساپ برایتان می‌فرستد.",
    step2t: "ثبت خودرو یا پاسخ به درخواست",
    step2d: "ماشین‌های موجودتان را ثبت کنید یا برای درخواست خریداران «ارسال پیشنهاد» بزنید.",
    step3t: "هماهنگی با فری‌زل",
    step3d: "تیم فری‌زل پاسخ شما را می‌بیند و برای تحویل در منطقه آزاد هماهنگ می‌کند.",
    enterPanel: "ورود به پنل",
    backHome: "بازگشت به خانه",
    homeHint: "از اینجا درخواست خریداران را ببینید یا خودروهای خود را مدیریت کنید.",
    INVALID_WHATSAPP: "شماره واتساپ معتبر وارد کنید",
    NAME_REQUIRED: "نام را وارد کنید",
    COUNTRY_REQUIRED: "کشور را انتخاب کنید",
    INVALID_INVITE: "کد دعوت نامعتبر است",
    ALREADY_REGISTERED: "این شماره قبلاً ثبت شده — وارد شوید",
    NOT_FOUND: "حسابی پیدا نشد — ابتدا ثبت‌نام کنید",
    PENDING_APPROVAL: "حساب شما هنوز تأیید نشده — پس از تأیید فری‌زل وارد شوید",
    REJECTED: "ثبت‌نام شما رد شده است. با پشتیبانی فری‌زل تماس بگیرید",
    PHONE_REQUIRED: "شماره موبایل ایران را وارد کنید",
    registerPendingTitle: "ثبت‌نام دریافت شد",
    registerPendingBody: "پس از تأیید تیم فری‌زل می‌توانید وارد پنل شوید. معمولاً کمتر از ۲۴ ساعت طول می‌کشد.",
    backToLogin: "بازگشت به ورود",
    PHOTOS_REQUIRED: "حداقل یک عکس الزامی است",
    CAR_REQUIRED: "برند و مدل الزامی است",
    PRICE_REQUIRED: "قیمت درهم الزامی است",
    CLOSED: "این درخواست بسته شده",
    saved: "ثبت شد",
    responsePendingReview: "برای بررسی فری‌زل ثبت شد؛ پس از تأیید به خریدار نمایش داده می‌شود.",
    contactFreezzle: "ارتباط با فری‌زل",
    account: "حساب کاربری",
    dashboard: "داشبورد",
    newListing: "ثبت آگهی جدید",
    contactTitle: "ارتباط با فری‌زل",
    contactDesc: "برای هماهنگی فروش، سوال یا پشتیبانی با تیم فری‌زل در تماس باشید.",
    contactWhatsapp: "پیام در واتساپ",
    profileTitle: "حساب کاربری",
    profileWhatsapp: "واتساپ",
    profileIran: "موبایل ایران",
    profileCountry: "کشور / شهر",
    noNotifs: "اعلانی نیست",
    notifications: "اعلان‌ها",
    inviteSellers: "دعوت فروشنده",
    inviteShareWa: "ارسال لینک دعوت در واتساپ",
    inviteCopy: "کپی لینک دعوت",
    inviteCopied: "لینک کپی شد",
    coordWa: "هماهنگی با فری‌زل",
    coordWaHint: "باز کردن واتساپ با مشخصات این درخواست",
    shareToMyWa: "ارسال درخواست به واتساپ من",
    shareToMyWaHint: "متن درخواست را در واتساپ خودتان باز کنید تا فوروارد کنید",
    sendCarWa: "ارسال این ماشین به واتساپ فری‌زل",
    sendCarWaHint: "پیشنهاد در پنل ثبت شد — با یک کلیک جزئیات را برای تیم بفرستید",
    waAfterOffer: "پیشنهاد ثبت شد",
    supportWa: "پشتیبانی واتساپ",
    shareInviteTitle: "دعوت همکاران",
    sendProposal: "ارسال پیشنهاد",
    yearBuilt: "سال ساخت",
    mileage: "کارکرد",
    reqOpen: "باز",
    reqClosed: "بسته",
    moreDesc: "ادامه مطلب",
    lessDesc: "کمتر",
    yourOffers: "پیشنهادهای شما",
    offersCount: "پیشنهاد ارسال‌شده",
    saveReq: "ذخیره درخواست",
    region: "منطقه",
    filterOpen: "باز",
    filterClosed: "بسته",
    newest: "جدیدترین",
    emptyReqFilter: "درخواستی با این فیلتر پیدا نشد.",
    statusOpen: "باز",
    statusClosed: "بسته",
  },
  en: {
    NOT_ALLOWED: "This request is reserved for another seller",
    STORAGE_FULL: "Browser storage is full — use fewer or smaller photos",
    panel: "Seller Panel",
    password: "Password",
    passwordConfirm: "Confirm password",
    setPasswordTitle: "Create your password",
    setPasswordHint: "Your account is approved. Create a password for future logins.",
    setPasswordBtn: "Save password & sign in",
    PASSWORD_REQUIRED: "Enter your password",
    WRONG_PASSWORD: "Wrong password",
    PASSWORD_SHORT: "Password must be at least 6 characters",
    PASSWORD_MISMATCH: "Passwords do not match",
    ACTIVATION_REQUIRED: "For your first login use the activation link Freezzle sent you on WhatsApp",
    ACTIVATION_INVALID: "Activation link is invalid or expired — ask Freezzle for a new one",
    login: "Login",
    register: "Sign up",
    logout: "Logout",
    name: "Name",
    whatsapp: "WhatsApp (with country code)",
    iranPhone: "Iran mobile number",
    iranPhoneHint: "e.g. 09123456789",
    country: "Country",
    city: "City",
    invite: "Invite code",
    home: "Home",
    requests: "Requests",
    cars: "Listings",
    hello: "Hello",
    buyerRequests: "Market requests",
    buyerRequestsDesc: "Form, budget & orderable — for all sellers · no personal data",
    listingInquiries: "Inquiries on my listings",
    listingInquiriesDesc: "A buyer requested your listing — only you see this",
    listingInquiriesEmpty: "No inquiries on your listings yet",
    relatedListing: "Related listing",
    openInquiry: "View & respond",
    myCars: "My listings",
    messages: "Messages",
    newMessages: "new",
    noListingMessages: "No messages for this listing",
    writeToFreezzle: "Message Freezzle…",
    send: "Send",
    chatWithAdmin: "Chat with Freezzle about this listing",
    myOffers: "My offers",
    navOffers: "Offers",
    myOffersDesc: "All cars you submitted for buyer requests",
    myOffersEmpty: "You have not sent any offers yet",
    offerForRequest: "Request",
    offerCar: "Offered car",
    offerPrice: "Price",
    offerSentAt: "Sent",
    addCar: "New listing",
    noRequests: "No requests yet",
    open: "Open",
    closed: "Closed",
    back: "Back",
    year: "Year",
    budget: "Budget",
    maxKm: "Max mileage",
    color: "Color",
    body: "Body type",
    sourceCountry: "Source country",
    deliveryZone: "Delivery free zone",
    priceHint: "Approx. price",
    aed: "AED",
    notes: "Notes",
    tag: "Tag",
    searching: "Searching",
    found: "I found it",
    searchingHint: "You are actively searching for this car",
    foundHint: "Upload specs and photos of the car you found",
    sendSearching: "Mark as: Searching",
    submitFound: "Submit found car",
    filterAll: "All",
    filterSearching: "Searching",
    filterFound: "Found",
    filterNone: "No response",
    exportExcel: "Export Excel",
    printList: "Print",
    myReaction: "My status",
    noReaction: "No response",
    downloadFile: "Download file",
    brand: "Brand",
    model: "Model",
    km: "Mileage (km)",
    priceAed: "Price (AED)",
    photos: "Photos",
    description: "Description",
    required: "Required",
    optionalMessage: "Optional message for Freezzle team",
    yourStatus: "Your status",
    statusSearching: "Searching",
    statusFound: "Found — submitted",
    noCars: "No listings yet",
    saveCar: "Save car",
    delete: "Delete",
    edit: "Edit",
    editCar: "Edit listing",
    pending: "Pending",
    approved: "Approved",
    rejected: "Rejected",
    sold: "Sold",
    privateNote: "Customer personal data is never shown",
    choose: "Select",
    authPrivate: "For overseas sellers only — private link",
    haveAccount: "Have an account?",
    noAccount: "No account?",
    landTitle: "List your cars for Iran free-zone buyers",
    landDesc: "If you are in the UAE, Qatar or other Gulf countries, use this panel to list cars and respond when Iranian buyers place an order.",
    howTitle: "How it works",
    step1t: "Get your activation link",
    step1d: "The Freezzle team creates your account and sends an activation link on WhatsApp.",
    step2t: "List cars or answer requests",
    step2d: "Add your inventory or send an offer for buyer requests.",
    step3t: "Freezzle coordinates",
    step3d: "Our team reviews your reply and arranges delivery to a free zone.",
    enterPanel: "Enter panel",
    backHome: "Back to home",
    homeHint: "View buyer requests or manage your cars from here.",
    INVALID_WHATSAPP: "Enter a valid WhatsApp number",
    NAME_REQUIRED: "Name is required",
    COUNTRY_REQUIRED: "Country is required",
    INVALID_INVITE: "Invalid invite code",
    ALREADY_REGISTERED: "Already registered — please login",
    NOT_FOUND: "Account not found — sign up first",
    PENDING_APPROVAL: "Your account is pending Freezzle approval — try again later",
    REJECTED: "Your registration was rejected. Contact Freezzle support",
    PHONE_REQUIRED: "Enter your Iran mobile number",
    registerPendingTitle: "Registration received",
    registerPendingBody: "You can sign in after Freezzle approves your account. Usually within 24 hours.",
    backToLogin: "Back to login",
    PHOTOS_REQUIRED: "At least one photo is required",
    CAR_REQUIRED: "Brand and model required",
    PRICE_REQUIRED: "AED price required",
    CLOSED: "This request is closed",
    saved: "Saved",
    responsePendingReview: "Sent to Freezzle for review. The buyer will see it only after approval.",
    contactFreezzle: "Contact Freezzle",
    account: "Account",
    dashboard: "Dashboard",
    newListing: "New listing",
    contactTitle: "Contact Freezzle",
    contactDesc: "Reach the Freezzle team for coordination, questions or support.",
    contactWhatsapp: "WhatsApp message",
    profileTitle: "Account",
    profileWhatsapp: "WhatsApp",
    profileIran: "Iran mobile",
    profileCountry: "Country / city",
    noNotifs: "No notifications",
    notifications: "Notifications",
    inviteSellers: "Invite seller",
    inviteShareWa: "Share invite on WhatsApp",
    inviteCopy: "Copy invite link",
    inviteCopied: "Link copied",
    coordWa: "Coordinate with Freezzle",
    coordWaHint: "Open WhatsApp with this request details",
    shareToMyWa: "Send request to my WhatsApp",
    shareToMyWaHint: "Open this request text in your WhatsApp to forward",
    sendCarWa: "Send this car to Freezzle WhatsApp",
    sendCarWaHint: "Offer saved in panel — one tap to message the team",
    waAfterOffer: "Offer saved",
    supportWa: "WhatsApp support",
    shareInviteTitle: "Invite colleagues",
    sendProposal: "Send proposal",
    yearBuilt: "Year",
    mileage: "Mileage",
    reqOpen: "Open",
    reqClosed: "Closed",
    moreDesc: "Read more",
    lessDesc: "Show less",
    yourOffers: "Your offers",
    offersCount: "offers sent",
    saveReq: "Save request",
    region: "Region",
    filterOpen: "Open",
    filterClosed: "Closed",
    newest: "Newest",
    emptyReqFilter: "No requests match this filter.",
    statusOpen: "Open",
    statusClosed: "Closed",
  },
  ar: {
    NOT_ALLOWED: "هذا الطلب مخصص لبائع آخر",
    STORAGE_FULL: "ذاكرة المتصفح ممتلئة — قلّل عدد الصور أو حجمها",
    panel: "لوحة البائع",
    password: "كلمة المرور",
    passwordConfirm: "تأكيد كلمة المرور",
    setPasswordTitle: "إنشاء كلمة المرور",
    setPasswordHint: "تمت الموافقة على حسابك. أنشئ كلمة مرور لتسجيل الدخول لاحقاً.",
    setPasswordBtn: "حفظ كلمة المرور والدخول",
    PASSWORD_REQUIRED: "أدخل كلمة المرور",
    WRONG_PASSWORD: "كلمة المرور خاطئة",
    PASSWORD_SHORT: "كلمة المرور 6 أحرف على الأقل",
    PASSWORD_MISMATCH: "كلمتا المرور غير متطابقتين",
    ACTIVATION_REQUIRED: "لأول دخول استخدم رابط التفعيل الذي أرسلته فريزل عبر واتساب",
    ACTIVATION_INVALID: "رابط التفعيل غير صالح أو منتهي — اطلب رابطاً جديداً من فريزل",
    login: "دخول",
    register: "تسجيل",
    logout: "خروج",
    name: "الاسم",
    whatsapp: "واتساب (مع رمز الدولة)",
    iranPhone: "رقم إيران",
    iranPhoneHint: "مثال: 09123456789",
    country: "الدولة",
    city: "المدينة",
    invite: "رمز الدعوة",
    home: "الرئيسية",
    requests: "الطلبات",
    cars: "إعلاناتي",
    hello: "مرحباً",
    buyerRequests: "طلبات السوق",
    buyerRequestsDesc: "النموذج والميزانية والطلب العام — لجميع البائعين · بدون بيانات شخصية",
    listingInquiries: "طلبات على إعلاناتي",
    listingInquiriesDesc: "طلب المشتري على إعلانك — تراه أنت فقط",
    listingInquiriesEmpty: "لا توجد طلبات على إعلاناتك بعد",
    relatedListing: "الإعلان المرتبط",
    openInquiry: "عرض والرد",
    myCars: "إعلاناتي",
    messages: "الرسائل",
    newMessages: "جديدة",
    noListingMessages: "لا رسائل لهذا الإعلان",
    writeToFreezzle: "رسالة إلى فريزل…",
    send: "إرسال",
    chatWithAdmin: "محادثة مع فريزل حول هذا الإعلان",
    myOffers: "عروضي",
    navOffers: "عروضي",
    myOffersDesc: "كل السيارات التي أرسلتها لطلبات المشترين",
    myOffersEmpty: "لم ترسل أي عرض بعد",
    offerForRequest: "الطلب",
    offerCar: "السيارة المعروضة",
    offerPrice: "السعر",
    offerSentAt: "أُرسل",
    addCar: "إعلان جديد",
    noRequests: "لا توجد طلبات بعد",
    open: "مفتوح",
    closed: "مغلق",
    back: "رجوع",
    year: "السنة",
    budget: "الميزانية",
    maxKm: "أقصى مسافة",
    color: "اللون",
    body: "نوع الهيكل",
    sourceCountry: "دولة المصدر",
    deliveryZone: "منطقة التسليم الحرة",
    priceHint: "سعر تقريبي",
    aed: "درهم",
    notes: "ملاحظات",
    tag: "وسم",
    searching: "قيد البحث",
    found: "وجدتها",
    searchingHint: "أنت تبحث حالياً عن هذه السيارة",
    foundHint: "أدخل مواصفات وصور السيارة التي وجدتها",
    sendSearching: "تسجيل: قيد البحث",
    filterAll: "الكل",
    filterSearching: "قيد البحث",
    filterFound: "تم الإيجاد",
    filterNone: "بدون رد",
    exportExcel: "تصدير Excel",
    printList: "طباعة",
    myReaction: "حالتي",
    noReaction: "بدون رد",
    downloadFile: "تحميل الملف",
    submitFound: "إرسال السيارة الموجودة",
    brand: "العلامة",
    model: "الموديل",
    km: "المسافة (كم)",
    priceAed: "السعر (درهم)",
    photos: "الصور",
    description: "الوصف",
    required: "مطلوب",
    optionalMessage: "رسالة اختيارية لفريق فريزل",
    yourStatus: "حالتك",
    statusSearching: "قيد البحث",
    statusFound: "تم الإيجاد — أُرسل",
    noCars: "لا إعلانات بعد",
    saveCar: "حفظ السيارة",
    delete: "حذف",
    edit: "تعديل",
    editCar: "تعديل الإعلان",
    pending: "مراجعة",
    approved: "مقبول",
    rejected: "مرفوض",
    sold: "مباع",
    privateNote: "لا تُعرض البيانات الشخصية للعميل",
    choose: "اختر",
    authPrivate: "للبائعين في الخارج فقط — رابط خاص",
    haveAccount: "لديك حساب؟",
    noAccount: "ليس لديك حساب؟",
    landTitle: "اعرض سيارتك على مشترين المناطق الحرة في إيران",
    landDesc: "إن كنت في الإمارات أو قطر أو دول الخليج، سجّل سياراتك وردّ على طلبات المشترين الإيرانيين من هذه اللوحة.",
    howTitle: "كيف يعمل؟",
    step1t: "استلام رابط التفعيل",
    step1d: "ينشئ فريق فريزل حسابك ويرسل لك رابط التفعيل عبر واتساب.",
    step2t: "أضف سيارة أو أجب على طلب",
    step2d: "سجّل مخزونك أو أرسل عرضاً على طلبات المشترين.",
    step3t: "تنسيق فريزل",
    step3d: "يراجع فريقنا ردّك وينسّق التسليم في المنطقة الحرة.",
    enterPanel: "دخول اللوحة",
    backHome: "العودة للرئيسية",
    homeHint: "من هنا شاهد طلبات المشترين أو أدر سياراتك.",
    INVALID_WHATSAPP: "أدخل رقم واتساب صالح",
    NAME_REQUIRED: "الاسم مطلوب",
    COUNTRY_REQUIRED: "الدولة مطلوبة",
    INVALID_INVITE: "رمز الدعوة غير صالح",
    ALREADY_REGISTERED: "مسجل مسبقاً — سجّل الدخول",
    NOT_FOUND: "الحساب غير موجود — سجّل أولاً",
    PENDING_APPROVAL: "حسابك بانتظار موافقة فريزل — حاول لاحقاً",
    REJECTED: "تم رفض تسجيلك. تواصل مع دعم فريزل",
    PHONE_REQUIRED: "أدخل رقم جوالك الإيراني",
    registerPendingTitle: "تم استلام التسجيل",
    registerPendingBody: "يمكنك الدخول بعد موافقة فريق فريزل. عادةً خلال ٢٤ ساعة.",
    backToLogin: "العودة لتسجيل الدخول",
    PHOTOS_REQUIRED: "صورة واحدة على الأقل مطلوبة",
    CAR_REQUIRED: "العلامة والموديل مطلوبان",
    PRICE_REQUIRED: "السعر بالدرهم مطلوب",
    CLOSED: "هذا الطلب مغلق",
    saved: "تم الحفظ",
    responsePendingReview: "أُرسل إلى فريزل للمراجعة؛ سيظهر للمشتري بعد الموافقة فقط.",
    contactFreezzle: "التواصل مع فريزل",
    account: "الحساب",
    dashboard: "لوحة التحكم",
    newListing: "إعلان جديد",
    contactTitle: "التواصل مع فريزل",
    contactDesc: "تواصل مع فريق فريزل للتنسيق أو الدعم.",
    contactWhatsapp: "رسالة واتساب",
    profileTitle: "الحساب",
    profileWhatsapp: "واتساب",
    profileIran: "جوال إيران",
    profileCountry: "الدولة / المدينة",
    noNotifs: "لا إشعارات",
    notifications: "الإشعارات",
    inviteSellers: "دعوة بائع",
    inviteShareWa: "مشاركة رابط الدعوة عبر واتساب",
    inviteCopy: "نسخ رابط الدعوة",
    inviteCopied: "تم النسخ",
    coordWa: "التنسيق مع فريزل",
    coordWaHint: "فتح واتساب بتفاصيل هذا الطلب",
    shareToMyWa: "إرسال الطلب إلى واتسابي",
    shareToMyWaHint: "افتح نص الطلب في واتسابك لإعادة التوجيه",
    sendCarWa: "إرسال هذه السيارة إلى واتساب فريزل",
    sendCarWaHint: "تم حفظ العرض في اللوحة — أرسل التفاصيل للفريق بنقرة",
    waAfterOffer: "تم حفظ العرض",
    supportWa: "دعم واتساب",
    shareInviteTitle: "دعوة الزملاء",
    sendProposal: "إرسال العرض",
    yearBuilt: "سنة الصنع",
    mileage: "المسافة",
    reqOpen: "مفتوح",
    reqClosed: "مغلق",
    moreDesc: "اقرأ المزيد",
    lessDesc: "أقل",
    yourOffers: "عروضك",
    offersCount: "عروض مرسلة",
    saveReq: "حفظ الطلب",
    region: "المنطقة",
    filterOpen: "مفتوح",
    filterClosed: "مغلق",
    newest: "الأحدث",
    emptyReqFilter: "لا توجد طلبات مطابقة.",
    statusOpen: "مفتوح",
    statusClosed: "مغلق",
  },
};

/** شماره واتساپ تیم فری‌زل (کد کشور بدون +) — در ادمین هم همین مقدار استفاده می‌شود */
const FREEZZLE_WA = "989123456789";

/** نرخ تبدیل تومان به درهم برای نمایش بودجه */
const AED_RATE = 53000;

function digitsOnly(s: string) {
  return String(s || "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\D/g, "");
}

function waUrl(phone: string, text?: string) {
  const n = digitsOnly(phone);
  if (!n) return "#";
  const base = `https://wa.me/${n}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

function gulfInviteLink(inviteCode?: string) {
  if (typeof window === "undefined") return "/gulf";
  const code = (inviteCode || "FREEZZLE-GULF").trim();
  return `${window.location.origin}/gulf?invite=${encodeURIComponent(code)}`;
}

function inviteWhatsAppText(lang: Lang, inviteCode?: string) {
  const link = gulfInviteLink(inviteCode);
  if (lang === "en") {
    return `Hi — join Freezzle Gulf seller panel to list cars for Iran free-zone buyers.\n\nRegister here:\n${link}\n\nInvite code: ${inviteCode || "FREEZZLE-GULF"}`;
  }
  if (lang === "ar") {
    return `مرحباً — انضم إلى لوحة بائعي فريزل الخليج لعرض سياراتك على مشترين المناطق الحرة في إيران.\n\nالتسجيل:\n${link}\n\nرمز الدعوة: ${inviteCode || "FREEZZLE-GULF"}`;
  }
  return `سلام — به پنل فروشندگان خلیج فری‌زل بپیوندید و خودروهایتان را به خریداران مناطق آزاد ایران معرفی کنید.\n\nثبت‌نام:\n${link}\n\nکد دعوت: ${inviteCode || "FREEZZLE-GULF"}`;
}

type DemandWaFields = {
  brand: string;
  model: string;
  yearFrom?: string;
  yearTo?: string;
  year?: number;
  budget?: string;
  maxKm?: string;
  color?: string;
  body?: string;
  sourceCountry?: string;
  deliveryZone?: string;
  sourceOrderId?: string;
  notes?: string;
  id: string;
};

function demandYearLabel(d: DemandWaFields) {
  if (d.yearFrom || d.yearTo) return `${d.yearFrom || "…"}–${d.yearTo || "…"}`;
  if (d.year) return String(d.year);
  return "";
}

/** متن هماهنگی فروشنده → تیم فری‌زل (بدون اطلاعات شخصی خریدار) */
function demandCoordWhatsAppText(
  lang: Lang,
  d: DemandWaFields,
  sellerName?: string
) {
  const year = demandYearLabel(d);
  if (lang === "en") {
    return [
      "Hello Freezzle team,",
      `Buyer request: ${d.brand} ${d.model}${year ? ` (${year})` : ""}`,
      d.budget ? `Budget: ${d.budget}` : "",
      d.maxKm ? `Max km: ${d.maxKm}` : "",
      d.color ? `Color: ${d.color}` : "",
      d.body ? `Body: ${d.body}` : "",
      d.sourceCountry ? `Source: ${d.sourceCountry}` : "",
      d.deliveryZone ? `Delivery zone: ${d.deliveryZone}` : "",
      d.sourceOrderId ? `Order: ${d.sourceOrderId}` : `Demand: ${d.id}`,
      sellerName ? `Seller: ${sellerName}` : "",
      "",
      "I am coordinating via Freezzle only (no direct buyer contact).",
    ]
      .filter((x) => x !== undefined)
      .join("\n");
  }
  if (lang === "ar") {
    return [
      "مرحباً فريق فريزل،",
      `طلب المشتري: ${d.brand} ${d.model}${year ? ` (${year})` : ""}`,
      d.budget ? `الميزانية: ${d.budget}` : "",
      d.maxKm ? `أقصى كم: ${d.maxKm}` : "",
      d.color ? `اللون: ${d.color}` : "",
      d.body ? `الهيكل: ${d.body}` : "",
      d.sourceCountry ? `المصدر: ${d.sourceCountry}` : "",
      d.deliveryZone ? `منطقة التسليم: ${d.deliveryZone}` : "",
      d.sourceOrderId ? `الطلب: ${d.sourceOrderId}` : `الطلب: ${d.id}`,
      sellerName ? `البائع: ${sellerName}` : "",
      "",
      "التنسيق عبر فريزل فقط (بدون تواصل مباشر مع المشتري).",
    ]
      .filter((x) => x !== undefined)
      .join("\n");
  }
  return [
    "سلام تیم فری‌زل،",
    `درخواست خریدار: ${d.brand} ${d.model}${year ? ` (${year})` : ""}`,
    d.budget ? `بودجه: ${d.budget}` : "",
    d.maxKm ? `حداکثر کارکرد: ${d.maxKm}` : "",
    d.color ? `رنگ: ${d.color}` : "",
    d.body ? `بدنه: ${d.body}` : "",
    d.sourceCountry ? `مبدأ: ${d.sourceCountry}` : "",
    d.deliveryZone ? `منطقه آزاد تحویل: ${d.deliveryZone}` : "",
    d.sourceOrderId ? `کد سفارش: ${d.sourceOrderId}` : `کد درخواست: ${d.id}`,
    sellerName ? `فروشنده: ${sellerName}` : "",
    "",
    "هماهنگی فقط از طریق فری‌زل (بدون تماس مستقیم با خریدار).",
  ]
    .filter((x) => x !== undefined)
    .join("\n");
}

/** متن درخواست برای ذخیره/فوروارد فروشنده در واتساپ خودش (بدون شماره خریدار) */
function demandShareToSellerWhatsAppText(lang: Lang, d: DemandWaFields) {
  const year = demandYearLabel(d);
  if (lang === "en") {
    return [
      "🚗 Freezzle Gulf — buyer request (forward if needed)",
      `${d.brand} ${d.model}${year ? ` · ${year}` : ""}`,
      d.budget ? `Budget: ${d.budget}` : "",
      d.maxKm ? `Max km: ${d.maxKm}` : "",
      d.color ? `Color: ${d.color}` : "",
      d.body ? `Body: ${d.body}` : "",
      d.sourceCountry ? `Source country: ${d.sourceCountry}` : "",
      `Ref: ${d.sourceOrderId || d.id}`,
      "",
      "Reply only via Freezzle panel / Freezzle WhatsApp — do not contact the buyer.",
    ]
      .filter(Boolean)
      .join("\n");
  }
  if (lang === "ar") {
    return [
      "🚗 فريزل الخليج — طلب مشتري (أعد التوجيه إن لزم)",
      `${d.brand} ${d.model}${year ? ` · ${year}` : ""}`,
      d.budget ? `الميزانية: ${d.budget}` : "",
      d.maxKm ? `أقصى كم: ${d.maxKm}` : "",
      d.color ? `اللون: ${d.color}` : "",
      d.body ? `الهيكل: ${d.body}` : "",
      d.sourceCountry ? `بلد المصدر: ${d.sourceCountry}` : "",
      `المرجع: ${d.sourceOrderId || d.id}`,
      "",
      "الرد فقط عبر لوحة فريزل / واتساب فريزل — لا تتواصل مع المشتري.",
    ]
      .filter(Boolean)
      .join("\n");
  }
  return [
    "🚗 فری‌زل گلف — درخواست خریدار (در صورت نیاز فوروارد کنید)",
    `${d.brand} ${d.model}${year ? ` · ${year}` : ""}`,
    d.budget ? `بودجه: ${d.budget}` : "",
    d.maxKm ? `حداکثر کارکرد: ${d.maxKm}` : "",
    d.color ? `رنگ: ${d.color}` : "",
    d.body ? `بدنه: ${d.body}` : "",
    d.sourceCountry ? `کشور مبدأ: ${d.sourceCountry}` : "",
    `کد: ${d.sourceOrderId || d.id}`,
    "",
    "پاسخ فقط از طریق پنل / واتساپ فری‌زل — با خریدار تماس نگیرید.",
  ]
    .filter(Boolean)
    .join("\n");
}

/** متن ارسال ماشین پیدا‌شده به تیم فری‌زل */
function foundCarWhatsAppText(
  lang: Lang,
  d: DemandWaFields,
  car: {
    brand: string;
    model: string;
    year: number;
    km: number;
    priceAed: number;
    body?: string;
    color?: string;
    country: string;
    city: string;
    description?: string;
  },
  sellerName?: string,
  sellerWhatsapp?: string
) {
  if (lang === "en") {
    return [
      "Hello Freezzle — I FOUND a car for this request:",
      `Request: ${d.brand} ${d.model} · Ref ${d.sourceOrderId || d.id}`,
      "",
      "— Car —",
      `${car.brand} ${car.model} · ${car.year}`,
      `Price: ${car.priceAed.toLocaleString()} AED`,
      `Mileage: ${car.km.toLocaleString()} km`,
      car.color ? `Color: ${car.color}` : "",
      car.body ? `Body: ${car.body}` : "",
      `Location: ${car.city}, ${car.country}`,
      car.description ? `Notes: ${car.description}` : "",
      "",
      sellerName ? `Seller: ${sellerName}` : "",
      sellerWhatsapp ? `Seller WhatsApp: ${sellerWhatsapp}` : "",
      "Photos are in the Freezzle Gulf panel under this request.",
      "Please coordinate with the buyer through Freezzle only.",
    ]
      .filter(Boolean)
      .join("\n");
  }
  if (lang === "ar") {
    return [
      "مرحباً فريزل — وجدت سيارة لهذا الطلب:",
      `الطلب: ${d.brand} ${d.model} · المرجع ${d.sourceOrderId || d.id}`,
      "",
      "— السيارة —",
      `${car.brand} ${car.model} · ${car.year}`,
      `السعر: ${car.priceAed.toLocaleString()} درهم`,
      `الكم: ${car.km.toLocaleString()} كم`,
      car.color ? `اللون: ${car.color}` : "",
      car.body ? `الهيكل: ${car.body}` : "",
      `الموقع: ${car.city}، ${car.country}`,
      car.description ? `ملاحظات: ${car.description}` : "",
      "",
      sellerName ? `البائع: ${sellerName}` : "",
      sellerWhatsapp ? `واتساب البائع: ${sellerWhatsapp}` : "",
      "الصور في لوحة فريزل تحت هذا الطلب.",
      "التنسيق مع المشتري عبر فريزل فقط.",
    ]
      .filter(Boolean)
      .join("\n");
  }
  return [
    "سلام فری‌زل — برای این درخواست خودرو پیدا کردم:",
    `درخواست: ${d.brand} ${d.model} · کد ${d.sourceOrderId || d.id}`,
    "",
    "— خودرو —",
    `${car.brand} ${car.model} · ${car.year}`,
    `قیمت: ${car.priceAed.toLocaleString("fa-IR")} درهم`,
    `کارکرد: ${car.km.toLocaleString("fa-IR")} کیلومتر`,
    car.color ? `رنگ: ${car.color}` : "",
    car.body ? `بدنه: ${car.body}` : "",
    `محل: ${car.city}، ${car.country}`,
    car.description ? `توضیح: ${car.description}` : "",
    "",
    sellerName ? `فروشنده: ${sellerName}` : "",
    sellerWhatsapp ? `واتساپ فروشنده: ${sellerWhatsapp}` : "",
    "عکس‌ها در پنل گلف فری‌زل زیر همین درخواست است.",
    "هماهنگی با خریدار فقط از طریق فری‌زل.",
  ]
    .filter(Boolean)
    .join("\n");
}

/** متن ارسال آگهی ثبت‌شده فروشنده به تیم فری‌زل */
function listingShareWhatsAppText(
  lang: Lang,
  listing: {
    brand: string;
    model: string;
    year: number;
    km: number;
    priceAed: number;
    color?: string;
    country: string;
    city: string;
    id?: string;
  },
  sellerName?: string,
  sellerWhatsapp?: string
) {
  if (lang === "en") {
    return [
      "Hello Freezzle — new Gulf listing from seller:",
      `${listing.brand} ${listing.model} · ${listing.year}`,
      `Price: ${listing.priceAed.toLocaleString()} AED · ${listing.km.toLocaleString()} km`,
      listing.color ? `Color: ${listing.color}` : "",
      `Location: ${listing.city}, ${listing.country}`,
      listing.id ? `Listing ID: ${listing.id}` : "",
      sellerName ? `Seller: ${sellerName}` : "",
      sellerWhatsapp ? `WhatsApp: ${sellerWhatsapp}` : "",
      "Please review in admin / Gulf panel.",
    ]
      .filter(Boolean)
      .join("\n");
  }
  if (lang === "ar") {
    return [
      "مرحباً فريزل — إعلان خليج جديد من البائع:",
      `${listing.brand} ${listing.model} · ${listing.year}`,
      `السعر: ${listing.priceAed.toLocaleString()} درهم · ${listing.km.toLocaleString()} كم`,
      listing.color ? `اللون: ${listing.color}` : "",
      `الموقع: ${listing.city}، ${listing.country}`,
      listing.id ? `رقم الإعلان: ${listing.id}` : "",
      sellerName ? `البائع: ${sellerName}` : "",
      sellerWhatsapp ? `واتساب: ${sellerWhatsapp}` : "",
      "يرجى المراجعة في لوحة الإدارة.",
    ]
      .filter(Boolean)
      .join("\n");
  }
  return [
    "سلام فری‌زل — آگهی جدید گلف از فروشنده:",
    `${listing.brand} ${listing.model} · ${listing.year}`,
    `قیمت: ${listing.priceAed.toLocaleString("fa-IR")} درهم · ${listing.km.toLocaleString("fa-IR")} کیلومتر`,
    listing.color ? `رنگ: ${listing.color}` : "",
    `محل: ${listing.city}، ${listing.country}`,
    listing.id ? `کد آگهی: ${listing.id}` : "",
    sellerName ? `فروشنده: ${sellerName}` : "",
    sellerWhatsapp ? `واتساپ: ${sellerWhatsapp}` : "",
    "لطفاً در پنل ادمین / گلف بررسی کنید.",
  ]
    .filter(Boolean)
    .join("\n");
}

const countries = [
  { name: "امارات", nameEn: "UAE", nameAr: "الإمارات", flag: "🇦🇪" },
  { name: "قطر", nameEn: "Qatar", nameAr: "قطر", flag: "🇶🇦" },
  { name: "عمان", nameEn: "Oman", nameAr: "عُمان", flag: "🇴🇲" },
  { name: "کویت", nameEn: "Kuwait", nameAr: "الكويت", flag: "🇰🇼" },
  { name: "بحرین", nameEn: "Bahrain", nameAr: "البحرين", flag: "🇧🇭" },
  { name: "عربستان", nameEn: "Saudi", nameAr: "السعودية", flag: "🇸🇦" },
  { name: "عراق", nameEn: "Iraq", nameAr: "العراق", flag: "🇮🇶" },
  { name: "آذربایجان", nameEn: "Azerbaijan", nameAr: "أذربيجان", flag: "🇦🇿" },
  { name: "ارمنستان", nameEn: "Armenia", nameAr: "أرمينيا", flag: "🇦🇲" },
  { name: "گرجستان", nameEn: "Georgia", nameAr: "جورجيا", flag: "🇬🇪" },
  { name: "سایر", nameEn: "Other", nameAr: "أخرى", flag: "🌍" },
];

const brands = [
  "تویوتا", "مرسدس‌بنز", "بی‌ام‌و", "نیسان", "لکسوس", "لندروور",
  "پورشه", "هیوندای", "کیا", "آئودی", "هوندا", "مزدا",
  "رولز رویس", "لامبورگینی", "فراری", "بنتلی", "مکلارن", "سایر",
];

const bodyTypes = ["شاسی‌بلند (SUV)", "سدان", "کوپه", "کراس‌اوور", "وانت", "هاچ‌بک", "سایر"];
const bodyConditions = ["سالم و نو", "سالم", "خط و خش جزئی", "رنگ‌شدگی جزئی", "نیاز به تعمیر", "سایر"];
const MAX_YEAR = new Date().getFullYear() + 1; // شامل سال بعد (مثلاً ۲۰۲۷)
const YEARS = Array.from({ length: MAX_YEAR - 1999 }, (_, i) => MAX_YEAR - i);

const toFa = (n: string | number) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

const toFaGrouped = (n: number) => toFa(Math.round(n).toLocaleString("en-US"));

const BRAND_I18N: Record<string, { en: string; ar: string }> = {
  "پورشه": { en: "Porsche", ar: "بورشه" },
  "مرسدس‌بنز": { en: "Mercedes-Benz", ar: "مرسيدس بنز" },
  "بی‌ام‌و": { en: "BMW", ar: "بي إم دبليو" },
  "تویوتا": { en: "Toyota", ar: "تويوتا" },
  "نیسان": { en: "Nissan", ar: "نيسان" },
  "لکسوس": { en: "Lexus", ar: "لكزس" },
  "لندروور": { en: "Land Rover", ar: "لاند روفر" },
  "هیوندای": { en: "Hyundai", ar: "هيونداي" },
  "کیا": { en: "Kia", ar: "كيا" },
  "آئودی": { en: "Audi", ar: "أودي" },
  "هوندا": { en: "Honda", ar: "هوندا" },
  "مزدا": { en: "Mazda", ar: "مازدا" },
  "رولز رویس": { en: "Rolls-Royce", ar: "رولز رويس" },
  "لامبورگینی": { en: "Lamborghini", ar: "لامبورغيني" },
  "فراری": { en: "Ferrari", ar: "فيراري" },
  "بنتلی": { en: "Bentley", ar: "بنتلي" },
  "مکلارن": { en: "McLaren", ar: "مكلارين" },
  "جیلی": { en: "Geely", ar: "جيلي" },
  "چری": { en: "Chery", ar: "شيري" },
  "بی‌وای‌دی": { en: "BYD", ar: "بي واي دي" },
  "تسلا": { en: "Tesla", ar: "تسلا" },
  "جیپ": { en: "Jeep", ar: "جيب" },
  "فورد": { en: "Ford", ar: "فورد" },
  "سایر": { en: "Other", ar: "أخرى" },
  "بر اساس بودجه": { en: "By budget", ar: "حسب الميزانية" },
  "نامشخص": { en: "Unspecified", ar: "غير محدد" },
};

function localizeCountry(name: string | undefined, lang: Lang): string {
  if (!name) return "";
  const c = countries.find((x) => x.name === name);
  if (!c) return name;
  return lang === "en" ? c.nameEn : lang === "ar" ? c.nameAr : c.name;
}

function localizeBrand(name: string, lang: Lang): string {
  if (lang === "fa" || !name) return name;
  const hit = BRAND_I18N[name];
  if (hit) return lang === "ar" ? hit.ar : hit.en;
  return name;
}



const onlyDigits = (s: string) =>
  s
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^\d]/g, "");

function compressImage(file: File, maxW = 1200, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      if (!w || !h) return reject(new Error("size"));
      if (w > maxW) {
        h = Math.round((h * maxW) / w);
        w = maxW;
      }
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("canvas"));
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("load"));
    };
    img.src = url;
  });
}

function timeAgo(iso: string, lang: Lang): string {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (lang === "en") {
    if (m < 1) return "now";
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }
  if (lang === "ar") {
    if (m < 1) return "الآن";
    if (m < 60) return `منذ ${m} د`;
    const h = Math.floor(m / 60);
    if (h < 24) return `منذ ${h} س`;
    return `منذ ${Math.floor(h / 24)} ي`;
  }
  if (m < 1) return "الان";
  if (m < 60) return `${toFa(m)} دقیقه پیش`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${toFa(h)} ساعت پیش`;
  return `${toFa(Math.floor(h / 24))} روز پیش`;
}

type Tab =
  | "home"
  | "requests"
  | "offers"
  | "cars"
  | "add"
  | "edit"
  | "propose"
  | "detail"
  | "notifications"
  | "profile"
  | "contact";

const emptyFound = {
  brand: "",
  model: "",
  year: "",
  km: "",
  priceAed: "",
  priceUsd: "",
  currency: "AED" as "AED" | "USD",
  body: "",
  bodyCondition: "سالم و نو",
  color: "",
  country: "امارات",
  city: "",
  description: "",
  features: [] as string[],
  technical: "",
  images: [] as string[],
};

/* ───────── کارت‌های درخواست بازار (پنل فروشنده) ───────── */

type ReqCardsProps = {
  seller: GulfSeller;
  requests: GulfDemand[];
  lang: Lang;
  onRefresh: () => void;
  onProposeFull: (d: GulfDemand) => void;
  coordWaUrl: (d: GulfDemand) => string;
  shareDemandWaUrl: (d: GulfDemand) => string;
  /** سازگار با پراپ‌های قبلی (استفاده نمی‌شوند) */
  privateNote?: string;
  foundCarWaUrl?: (d: GulfDemand, car: FoundCarPayload) => string;
  labels?: unknown;
};

const REQ_L: Record<Lang, Record<string, string>> = {
  fa: {
    showClosed: "نمایش درخواست‌های بسته",
    print: "پرینت درخواست‌های باز",
    printTitle: "لیست درخواست‌های باز",
    rowNo: "ردیف",
    brandCol: "برند",
    modelCol: "مدل",
    printDate: "تاریخ چاپ",
    printTotal: "تعداد",
    printNone: "درخواست بازی برای پرینت نیست",
    sentNote: "پیشنهاد شما برای این درخواست ارسال شده",
    sentPending: "پیشنهاد شما ارسال شد و در انتظار تأیید خریدار است.",
    sentApproved: "پیشنهاد شما تأیید و به خریدار نمایش داده شد.",
    sentRejected: "پیشنهاد شما رد شد. می‌توانید پیشنهاد دیگری بفرستید.",
    sendAnother: "ارسال پیشنهاد دیگر",
    tipBudget: "خریدار ماشین مشخصی نخواسته؛ فقط بودجه داده. ماشین مناسب پیشنهاد دهید.",
    tipCustom: "خریدار مشخصات دقیق خواسته. فقط ماشین مطابق مشخصات را پیشنهاد دهید.",
    tipSave: "ذخیره برای بعد",
    tipMore: "گزینه‌های بیشتر",
    approx: "حدود",
    search: "جستجو: برند، مدل، رنگ، بدنه…",
    newest: "جدیدترین",
    oldest: "قدیمی‌ترین",
    open: "باز",
    closed: "بسته",
    all: "همه",
    mine: "پیشنهاد من",
    none: "پیشنهاد نداده‌ام",
    given: "پیشنهاد داده‌ام",
    saved: "ذخیره‌شده",
    send: "ارسال پیشنهاد",
    sent: "پیشنهاد ارسال شد",
    save: "ذخیره",
    unsave: "ذخیره شد",
    searching: "در حال جستجو هستم",
    coord: "پیام به فری‌زل درباره این درخواست",
    share: "ذخیره / فوروارد درخواست در واتساپ خودم",
    budget: "بودجه",
    budgetOnly: "پیشنهاد بر اساس بودجه",
    custom: "سفارش اختصاصی",
    byBudget: "بر اساس بودجه",
    year: "سال ساخت",
    km: "حداکثر کارکرد",
    color: "رنگ",
    body: "نوع بدنه",
    regional: "مشخصات منطقه‌ای",
    fuel: "سوخت",
    origin: "کشور مبدأ",
    trim: "تریم",
    notes: "توضیحات خریدار",
    more: "بیشتر",
    less: "کمتر",
    aed: "درهم",
    toman: "تومان",
    kmUnit: "کیلومتر",
    to: "تا",
    empty: "درخواستی پیدا نشد",
    count: "درخواست",
    mySearching: "در حال جستجو",
  },
  en: {
    showClosed: "Show closed requests",
    print: "Print open requests",
    printTitle: "Open requests list",
    rowNo: "#",
    brandCol: "Brand",
    modelCol: "Model",
    printDate: "Printed on",
    printTotal: "Total",
    printNone: "No open requests to print",
    sentNote: "You already sent an offer for this request",
    sentPending: "Your offer was sent and is waiting for the buyer's approval.",
    sentApproved: "Your offer was approved and shown to the buyer.",
    sentRejected: "Your offer was rejected. You can send another one.",
    sendAnother: "Send another offer",
    tipBudget: "Buyer has no specific car in mind, only a budget. Suggest a suitable car.",
    tipCustom: "Buyer asked for exact specs. Only offer a car that matches.",
    tipSave: "Save for later",
    tipMore: "More options",
    approx: "≈",
    search: "Search brand, model, color, body…",
    newest: "Newest",
    oldest: "Oldest",
    open: "Open",
    closed: "Closed",
    all: "All",
    mine: "My offers",
    none: "No offer yet",
    given: "Offered",
    saved: "Saved",
    send: "Send offer",
    sent: "Offer sent",
    save: "Save",
    unsave: "Saved",
    searching: "I'm searching",
    coord: "Message Freezzle about this request",
    share: "Save / forward this request in my WhatsApp",
    budget: "Budget",
    budgetOnly: "Budget-based request",
    custom: "Custom order",
    byBudget: "By budget",
    year: "Year",
    km: "Max mileage",
    color: "Color",
    body: "Body type",
    regional: "Regional spec",
    fuel: "Fuel",
    origin: "Source country",
    trim: "Trim",
    notes: "Buyer notes",
    more: "More",
    less: "Less",
    aed: "AED",
    toman: "Toman",
    kmUnit: "km",
    to: "to",
    empty: "No requests found",
    count: "requests",
    mySearching: "Searching",
  },
  ar: {
    showClosed: "إظهار الطلبات المغلقة",
    print: "طباعة الطلبات المفتوحة",
    printTitle: "قائمة الطلبات المفتوحة",
    rowNo: "#",
    brandCol: "العلامة",
    modelCol: "الموديل",
    printDate: "تاريخ الطباعة",
    printTotal: "العدد",
    printNone: "لا توجد طلبات مفتوحة للطباعة",
    sentNote: "لقد أرسلت عرضاً لهذا الطلب",
    sentPending: "تم إرسال عرضك وهو بانتظار موافقة المشتري.",
    sentApproved: "تمت الموافقة على عرضك وعرضه على المشتري.",
    sentRejected: "تم رفض عرضك. يمكنك إرسال عرض آخر.",
    sendAnother: "إرسال عرض آخر",
    tipBudget: "المشتري لم يحدد سيارة، فقط الميزانية. اقترح سيارة مناسبة.",
    tipCustom: "المشتري طلب مواصفات دقيقة. اعرض سيارة مطابقة فقط.",
    tipSave: "حفظ لاحقاً",
    tipMore: "خيارات أكثر",
    approx: "حوالي",
    search: "بحث: العلامة، الموديل، اللون…",
    newest: "الأحدث",
    oldest: "الأقدم",
    open: "مفتوح",
    closed: "مغلق",
    all: "الكل",
    mine: "عروضي",
    none: "لم أقدّم عرضاً",
    given: "قدّمت عرضاً",
    saved: "المحفوظة",
    send: "إرسال عرض",
    sent: "تم إرسال العرض",
    save: "حفظ",
    unsave: "محفوظ",
    searching: "أنا أبحث",
    coord: "مراسلة فريزل بخصوص هذا الطلب",
    share: "حفظ / إعادة توجيه الطلب في واتسابي",
    budget: "الميزانية",
    budgetOnly: "طلب حسب الميزانية",
    custom: "طلب خاص",
    byBudget: "حسب الميزانية",
    year: "سنة الصنع",
    km: "أقصى مسافة",
    color: "اللون",
    body: "نوع الهيكل",
    regional: "المواصفات",
    fuel: "الوقود",
    origin: "بلد المصدر",
    trim: "الفئة",
    notes: "ملاحظات المشتري",
    more: "المزيد",
    less: "أقل",
    aed: "درهم",
    toman: "تومان",
    kmUnit: "كم",
    to: "إلى",
    empty: "لا توجد طلبات",
    count: "طلب",
    mySearching: "قيد البحث",
  },
};

const faDigits = (v: string | number) =>
  String(v).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
const enDigits = (s: string) =>
  String(s || "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

function reqTimeAgo(iso: string | undefined, lang: Lang): string {
  if (!iso) return "";
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (Number.isNaN(m)) return "";
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (lang === "en") return m < 1 ? "now" : m < 60 ? `${m}m ago` : h < 24 ? `${h}h ago` : `${d}d ago`;
  if (lang === "ar") return m < 1 ? "الآن" : m < 60 ? `منذ ${m} د` : h < 24 ? `منذ ${h} س` : `منذ ${d} ي`;
  return m < 1
    ? "همین الان"
    : m < 60
      ? `${faDigits(m)} دقیقه پیش`
      : h < 24
        ? `${faDigits(h)} ساعت پیش`
        : `${faDigits(d)} روز پیش`;
}

/** سفارش اصلی خریدار — فقط برای خواندن فیلدهای فرم (نام/موبایل/منطقه آزاد هرگز استفاده نمی‌شوند) */
function loadOrderFields(id?: string): Record<string, any> {
  if (!id || typeof window === "undefined") return {};
  try {
    const list = JSON.parse(localStorage.getItem("freezzle_uae_orders") || "[]");
    const o = Array.isArray(list) ? list.find((x: any) => x?.id === id) : null;
    if (!o) return {};
    const { name, phone, contact, userPhone, firstName, lastName, zone, region, city, ...safe } = o;
    return safe;
  } catch {
    return {};
  }
}

/* ───────── ترجمه مقادیر پرتکرار (رنگ، بدنه، سوخت، مشخصات منطقه‌ای) ───────── */
const VAL_TRIPLES: [string, string, string][] = [
  ["سالم و نو", "Like new", "سليمة وجديدة"],
  ["سالم", "Good condition", "سليمة"],
  ["خط و خش جزئی", "Minor scratches", "خدوش بسيطة"],
  ["رنگ‌شدگی جزئی", "Minor repaint", "إعادة طلاء جزئية"],
  ["نیاز به تعمیر", "Needs repair", "تحتاج إصلاح"],
  ["سایر", "Other", "أخرى"],
  ["شاسی‌بلند (SUV)", "SUV", "SUV"],
  ["سدان", "Sedan", "سيدان"],
  ["کوپه", "Coupe", "كوبيه"],
  ["کراس‌اوور", "Crossover", "كروس أوفر"],
  ["وانت", "Pickup", "بيك أب"],
  ["هاچ‌بک", "Hatchback", "هاتشباك"],
  ["بنزین", "Petrol", "بنزين"],
  ["دیزل", "Diesel", "ديزل"],
  ["هیبریدی", "Hybrid", "هجين"],
  ["برقی", "Electric", "كهربائي"],
  ["آمریکایی", "American", "أمريكي"],
  ["خلیجی (GCC)", "GCC", "خليجي"],
  ["اروپایی", "European", "أوروبي"],
  ["ژاپنی", "Japanese", "ياباني"],
  ["کره‌ای", "Korean", "كوري"],
  ["کانادایی", "Canadian", "كندي"],
  ["چینی", "Chinese", "صيني"],
  ["سفید", "White", "أبيض"],
  ["مشکی", "Black", "أسود"],
  ["نقره‌ای", "Silver", "فضي"],
  ["خاکستری", "Gray", "رمادي"],
  ["قرمز", "Red", "أحمر"],
  ["آبی", "Blue", "أزرق"],
  ["مسی", "Copper", "نحاسي"],
  ["سبز", "Green", "أخضر"],
  ["قهوه‌ای", "Brown", "بني"],
  ["طلایی", "Gold", "ذهبي"],
  ["بژ", "Beige", "بيج"],
  ["نارنجی", "Orange", "برتقالي"],
  ["زرد", "Yellow", "أصفر"],
];

function localizeVal(v: string, lang: Lang): string {
  if (!v) return v;
  const key = v.trim().toLowerCase();
  const hit = VAL_TRIPLES.find((t3) => t3.some((x) => x.toLowerCase() === key));
  if (hit) return lang === "fa" ? hit[0] : lang === "en" ? hit[1] : hit[2];
  const c = countries.find(
    (x) => [x.name, x.nameEn, x.nameAr].some((n) => n.toLowerCase() === key)
  );
  if (c) return lang === "fa" ? c.name : lang === "en" ? c.nameEn : c.nameAr;
  return v;
}

function ReqSpec({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5">
      <span className="mt-0.5 text-slate-400">{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] leading-4 text-slate-500">{label}</p>
        <p className="mt-0.5 break-words text-[13.5px] font-bold leading-5 text-slate-900">{value}</p>
      </div>
    </div>
  );
}

function GulfRequestCards({
  seller,
  requests,
  lang,
  onRefresh,
  onProposeFull,
  coordWaUrl,
  shareDemandWaUrl,
}: ReqCardsProps) {
  const t = (k: string) => REQ_L[lang][k] || k;
  const fa = lang === "fa";
  const num = (v: string | number) => (fa ? faDigits(v) : String(v));
  const group = (n: number) => num(Math.round(n).toLocaleString("en-US"));

  const [q, setQ] = useState("");
  const [showClosed, setShowClosed] = useState(false);
  const [mine, setMine] = useState<"all" | "none" | "given" | "searching" | "saved">("all");
  const [sort, setSort] = useState<"new" | "old">("new");
  const [menuId, setMenuId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<Record<string, boolean>>({});

  const SAVED_KEY = `freezzle_gulf_saved_reqs_${seller.id}`;
  useEffect(() => {
    try {
      setSaved(JSON.parse(localStorage.getItem(SAVED_KEY) || "{}") || {});
    } catch {
      setSaved({});
    }
  }, [SAVED_KEY]);
  const toggleSave = (id: string) => {
    setSaved((p) => {
      const next = { ...p, [id]: !p[id] };
      if (!next[id]) delete next[id];
      try {
        localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const rows = useMemo(
    () =>
      requests.map((d) => {
        const dd = d as any;
        const order = loadOrderFields(dd.sourceOrderId);
        const pick = (k: string) => {
          const v = dd[k] ?? order[k];
          return v == null ? "" : String(v).trim();
        };
        const myResp = ((dd.responses || []) as any[]).filter((r) => r.sellerId === seller.id);
        return {
          d,
          id: String(dd.id),
          createdAt: (dd.createdAt || order.createdAt) as string | undefined,
          open: dd.status === "open",
          orderType: (order.orderType || dd.orderType || "") as string,
          brand: pick("brand"),
          model: pick("model"),
          trim: pick("trim"),
          yearFrom: pick("yearFrom") || pick("year"),
          yearTo: pick("yearTo"),
          maxKm: pick("maxKm") || pick("km"),
          color: pick("color"),
          body: pick("body"),
          regional: pick("regional"),
          fuel: pick("fuel"),
          origin: pick("sourceCountry"),
          budget: pick("budget"),
          aedHint: Number(dd.priceAedHint) || 0,
          notes: pick("notes"),
          offerStatus: (() => {
            const f = myResp.filter((x) => x.action === "found");
            if (!f.length) return "";
            const last = f.reduce((a, b) => (String(a.createdAt) > String(b.createdAt) ? a : b));
            return String(last.moderationStatus || "pending");
          })(),
          given: myResp.some((r) => r.action === "found"),
          searching: myResp.some((r) => r.action === "searching"),
        };
      }),
    [requests, seller.id]
  );

  const filtered = useMemo(() => {
    const s = enDigits(q).trim().toLowerCase();
    return rows
      .filter((r) => {
        if (!showClosed && !r.open) return false;
        if (mine === "none" && r.given) return false;
        if (mine === "given" && !r.given) return false;
        if (mine === "searching" && !r.searching) return false;
        if (mine === "saved" && !saved[r.id]) return false;
        if (!s) return true;
        return enDigits(
          [r.brand, r.model, r.trim, r.color, r.body, r.regional, r.fuel, r.origin, r.notes].join(" ")
        )
          .toLowerCase()
          .includes(s);
      })
      .sort((a, b) => {
        const x = new Date(a.createdAt || 0).getTime();
        const y = new Date(b.createdAt || 0).getTime();
        return sort === "new" ? y - x : x - y;
      });
  }, [rows, q, showClosed, mine, sort, saved]);

  const printOpen = () => {
    const list = rows
      .filter((r) => r.open)
      .sort((a, b) => {
        const x = new Date(a.createdAt || 0).getTime();
        const y = new Date(b.createdAt || 0).getTime();
        return sort === "new" ? y - x : x - y;
      });
    if (list.length === 0) {
      alert(t("printNone"));
      return;
    }
    const esc = (v: unknown) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const dash = "—";
    const heads = [
      t("rowNo"),
      t("brandCol"),
      t("modelCol"),
      t("trim"),
      t("year"),
      t("km"),
      t("color"),
      t("body"),
      t("fuel"),
      t("regional"),
      `${t("budget")} (${t("aed")})`,
      t("notes"),
    ];
    const body = list
      .map((r, i) => {
        const yf = r.yearFrom;
        const yt = r.yearTo;
        const year = yf ? (yt && yt !== yf ? `${num(yf)} ${t("to")} ${num(yt)}` : num(yf)) : "";
        const km = Number(enDigits(r.maxKm).replace(/\D/g, "")) || 0;
        const bt = Number(enDigits(r.budget).replace(/\D/g, "")) || 0;
        const aed = r.aedHint > 0 ? r.aedHint : Math.round(bt / AED_RATE / 100) * 100;
        const aedTxt = aed > 0 ? `${r.aedHint > 0 ? "" : "≈ "}${group(aed)}` : "";
        const note = r.notes.length > 120 ? r.notes.slice(0, 120) + "…" : r.notes;
        const cells = [
          num(i + 1),
          localizeBrand(r.brand, lang),
          r.model,
          r.trim,
          year,
          km > 0 ? `${group(km)} ${t("kmUnit")}` : "",
          localizeVal(r.color, lang),
          localizeVal(r.body, lang),
          localizeVal(r.fuel, lang),
          localizeVal(r.regional, lang),
          aedTxt,
          note,
        ];
        return `<tr>${cells.map((c) => `<td>${esc(c) || dash}</td>`).join("")}</tr>`;
      })
      .join("");
    const dirAttr = lang === "en" ? "ltr" : "rtl";
    const dateTxt = new Date().toLocaleDateString(
      lang === "fa" ? "fa-IR" : lang === "ar" ? "ar-AE" : "en-GB"
    );
    const html = `<!doctype html><html dir="${dirAttr}" lang="${lang}"><head><meta charset="utf-8"><title>${esc(
      t("printTitle")
    )}</title><style>
@page{size:A4 landscape;margin:12mm}
*{box-sizing:border-box}
body{font-family:Tahoma,"Segoe UI",Arial,sans-serif;color:#111;font-size:11px;margin:0}
h1{font-size:17px;margin:0 0 4px}
.meta{color:#555;font-size:11px;margin-bottom:10px}
table{width:100%;border-collapse:collapse;table-layout:auto}
thead{display:table-header-group}
th,td{border:1px solid #999;padding:5px 6px;text-align:${lang === "en" ? "left" : "right"};vertical-align:top}
th{background:#eee;font-weight:700;white-space:nowrap}
tr{page-break-inside:avoid}
tbody tr:nth-child(even){background:#fafafa}
td:last-child{max-width:200px;word-break:break-word}
</style></head><body>
<h1>${esc(t("printTitle"))}</h1>
<div class="meta">${esc(t("printTotal"))}: ${esc(num(list.length))} &nbsp;·&nbsp; ${esc(
      t("printDate")
    )}: ${esc(dateTxt)}</div>
<table><thead><tr>${heads.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table>
</body></html>`;
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(f);
    const doc = f.contentDocument;
    if (!doc) {
      f.remove();
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      f.contentWindow?.focus();
      f.contentWindow?.print();
      setTimeout(() => f.remove(), 1500);
    }, 250);
  };

  const baseRows = showClosed ? rows : rows.filter((r) => r.open);
  const closedCount = rows.filter((r) => !r.open).length;
  const count = (f: (r: (typeof rows)[number]) => boolean) => baseRows.filter(f).length;

  const pill = (active: boolean) =>
    `rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
      active
        ? "bg-slate-900 text-white shadow-sm"
        : "bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-slate-300"
    }`;

  return (
    <div className="space-y-4">
      {/* نوار جستجو و فیلتر */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute end-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("search")}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pe-10 ps-3.5 text-[16px] sm:text-[14px] outline-none transition focus:border-slate-400 focus:bg-white"
            />
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1 sm:flex-none">
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as "new" | "old")}
              className="h-11 w-full sm:min-w-[9.5rem] cursor-pointer appearance-none rounded-xl border border-slate-200 bg-white ps-4 pe-10 text-[16px] sm:text-[13.5px] font-semibold outline-none transition focus:border-slate-400"
            >
              <option value="new">{t("newest")}</option>
              <option value="old">{t("oldest")}</option>
            </select>
            <ChevronDown
              size={16}
              className="pointer-events-none absolute end-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
          </div>
          <button
            type="button"
            onClick={printOpen}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-[13.5px] font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
          >
            <Printer size={16} /> {t("print")}
          </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {(
            [
              ["all", t("all"), baseRows.length],
              ["none", t("none"), count((r) => !r.given)],
              ["given", t("given"), count((r) => r.given)],
              ["searching", t("mySearching"), count((r) => r.searching)],
              ["saved", t("saved"), count((r) => !!saved[r.id])],
            ] as const
          ).map(([k, label, n]) => (
            <button key={k} type="button" onClick={() => setMine(k)} className={pill(mine === k)}>
              {label} <span className="opacity-60">{num(n)}</span>
            </button>
          ))}
          {closedCount > 0 && (
            <label className="ms-auto inline-flex cursor-pointer items-center gap-2 text-[12.5px] font-semibold text-slate-500">
              <input
                type="checkbox"
                checked={showClosed}
                onChange={(e) => setShowClosed(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              {t("showClosed")} <span className="opacity-60">{num(closedCount)}</span>
            </label>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center text-[14px] text-slate-500">
          {t("empty")}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((r) => {
            const hasCar = !!(r.brand || r.model);
            const title =
              [localizeBrand(r.brand, lang), r.model, r.trim].filter(Boolean).join(" ") ||
              t("budgetOnly");
            const typeTag =
              r.orderType === "custom"
                ? t("custom")
                : r.orderType === "budget" && !hasCar
                  ? t("byBudget")
                  : "";
            const typeHint =
              r.orderType === "custom" ? t("tipCustom") : r.orderType === "budget" && !hasCar ? t("tipBudget") : "";
            const year = r.yearFrom
              ? r.yearTo && r.yearTo !== r.yearFrom
                ? `${num(r.yearFrom)} ${t("to")} ${num(r.yearTo)}`
                : num(r.yearFrom)
              : "";
            const kmNum = Number(enDigits(r.maxKm).replace(/\D/g, "")) || 0;
            const budgetNum = Number(enDigits(r.budget).replace(/\D/g, "")) || 0;
            const aedMain =
              r.aedHint > 0 ? r.aedHint : Math.round(budgetNum / AED_RATE / 100) * 100;

            const specs: { icon: React.ReactNode; label: string; value: string }[] = [
              year && { icon: <Calendar size={15} />, label: t("year"), value: year },
              kmNum > 0 && {
                icon: <Gauge size={15} />,
                label: t("km"),
                value: `${group(kmNum)} ${t("kmUnit")}`,
              },
              r.color && { icon: <Palette size={15} />, label: t("color"), value: localizeVal(r.color, lang) },
              r.body && { icon: <Car size={15} />, label: t("body"), value: localizeVal(r.body, lang) },
              r.fuel && { icon: <Fuel size={15} />, label: t("fuel"), value: localizeVal(r.fuel, lang) },
              r.regional && { icon: <Globe2 size={15} />, label: t("regional"), value: localizeVal(r.regional, lang) },
            ].filter(Boolean) as { icon: React.ReactNode; label: string; value: string }[];

            const longNote = r.notes.length > 90;

            return (
              <article
                key={r.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md"
              >
                {/* عنوان */}
                <div className="px-5 pt-4">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-[19px] font-extrabold leading-snug tracking-tight text-slate-900">
                      {title}
                    </h3>
                    <span className="mt-1 inline-flex shrink-0 items-center gap-1 text-[11.5px] text-slate-400">
                      <Clock size={12} /> {reqTimeAgo(r.createdAt, lang)}
                    </span>
                  </div>
                  {(typeTag || !r.open) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {!r.open && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-500">
                          {t("closed")}
                        </span>
                      )}
                      {typeTag && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                          {typeTag}
                        </span>
                      )}
                    </div>
                  )}
                  {typeHint && <p className="mt-1.5 text-[12px] leading-5 text-slate-500">{typeHint}</p>}
                </div>

                {/* بودجه */}
                {(budgetNum > 0 || r.aedHint > 0) && (
                  <div className="mx-5 mt-3 flex items-center gap-3 rounded-xl bg-amber-50 px-4 py-2.5 ring-1 ring-amber-200/70">
                    <Wallet size={18} className="shrink-0 text-amber-600" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-amber-800/80">{t("budget")}</p>
                      <p className="text-[16px] font-extrabold tabular-nums text-slate-900">
                        {r.aedHint > 0 ? "" : `${t("approx")} `}
                        {group(aedMain)} {t("aed")}
                      </p>
                    </div>
                  </div>
                )}

                {/* مشخصات */}
                {specs.length > 0 && (
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 px-5">
                    {specs.map((s) => (
                      <div key={s.label} className="flex min-w-0 items-start gap-2">
                        <span className="mt-0.5 shrink-0 text-slate-400">{s.icon}</span>
                        <div className="min-w-0">
                          <dt className="text-[11px] leading-4 text-slate-500">{s.label}</dt>
                          <dd className="break-words text-[13.5px] font-bold leading-5 text-slate-900">{s.value}</dd>
                        </div>
                      </div>
                    ))}
                  </dl>
                )}

                {/* توضیحات */}
                {r.notes && (
                  <div className="mx-5 mt-3 border-t border-slate-100 pt-3">
                    <p className="text-[11px] font-semibold text-slate-500">{t("notes")}</p>
                    <p
                      className={`mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-6 text-slate-700 ${
                        expanded[r.id] || !longNote ? "" : "line-clamp-2"
                      }`}
                    >
                      {r.notes}
                    </p>
                    {longNote && (
                      <button
                        type="button"
                        onClick={() => setExpanded((p) => ({ ...p, [r.id]: !p[r.id] }))}
                        className="mt-0.5 text-[12.5px] font-bold text-blue-600 hover:text-blue-800"
                      >
                        {expanded[r.id] ? t("less") : t("more")}
                      </button>
                    )}
                  </div>
                )}

                <div className="flex-1" />

                {r.given && (() => {
                  const st = r.offerStatus;
                  const cls =
                    st === "approved"
                      ? "bg-emerald-50 text-emerald-700"
                      : st === "rejected"
                        ? "bg-red-50 text-red-600"
                        : "bg-amber-50 text-amber-800";
                  const msg =
                    st === "approved"
                      ? t("sentApproved")
                      : st === "rejected"
                        ? t("sentRejected")
                        : t("sentPending");
                  return (
                    <p className={`mx-5 mt-3 flex items-start gap-1.5 rounded-lg px-3 py-2 text-[12.5px] font-bold leading-5 ${cls}`}>
                      <Check size={14} className="mt-0.5 shrink-0" /> {msg}
                    </p>
                  );
                })()}
                {!r.given && r.searching && (
                  <p className="mx-5 mt-3 flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] font-bold text-amber-800">
                    🔍 {t("mySearching")}
                  </p>
                )}

                {/* اکشن‌ها */}
                <div className="relative mt-4 flex items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => onProposeFull(r.d)}
                    disabled={!r.open}
                    className="h-11 flex-1 rounded-xl bg-slate-900 text-[14px] font-bold text-white transition hover:bg-black active:scale-[0.99] disabled:opacity-50"
                  >
                    {r.given ? t("sendAnother") : t("send")}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSave(r.id)}
                    aria-label={t("tipSave")}
                    title={t("tipSave")}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border transition ${
                      saved[r.id]
                        ? "border-amber-300 bg-amber-50 text-amber-600"
                        : "border-slate-200 bg-white text-slate-500 hover:border-slate-300"
                    }`}
                  >
                    <Bookmark size={17} fill={saved[r.id] ? "currentColor" : "none"} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuId(menuId === r.id ? null : r.id)}
                    aria-label={t("tipMore")}
                    title={t("tipMore")}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-slate-300"
                  >
                    <MoreHorizontal size={18} />
                  </button>

                  {menuId === r.id && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setMenuId(null)} />
                      <div className="absolute bottom-full end-4 z-20 mb-1 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                        <a
                          href={coordWaUrl(r.d)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block px-4 py-2.5 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          {t("coord")}
                        </a>
                        <a
                          href={shareDemandWaUrl(r.d)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block px-4 py-2.5 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          {t("share")}
                        </a>
                        {r.open && !r.searching && (
                          <button
                            type="button"
                            onClick={() => {
                              respondSearching(r.id, seller, "");
                              setMenuId(null);
                              onRefresh();
                            }}
                            className="block w-full px-4 py-2.5 text-start text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
                          >
                            {t("searching")}
                          </button>
                        )}
                        {r.searching && (
                          <p className="px-4 py-2.5 text-[12.5px] font-semibold text-amber-700">
                            {t("mySearching")} ✓
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ───────── پیشنهادهای من (پنل فروشنده) ───────── */

const OFFER_L: Record<Lang, Record<string, string>> = {
  fa: {
    total: "کل پیشنهادها",
    openReq: "درخواست باز",
    closedReq: "درخواست بسته",
    all: "همه",
    open: "باز",
    closed: "بسته",
    request: "درخواست",
    car: "ماشین پیشنهادی",
    view: "مشاهده درخواست",
    pending: "در انتظار بررسی",
    approved: "تأیید شد",
    rejected: "رد شد",
    empty: "هنوز پیشنهادی ارسال نکرده‌اید",
    emptyFilter: "پیشنهادی با این فیلتر نیست",
    go: "مشاهده درخواست‌های بازار",
    km: "کیلومتر",
    zero: "صفر کیلومتر",
    aed: "درهم",
    toman: "تومان",
    photos: "عکس",
  },
  en: {
    total: "Total offers",
    openReq: "Open requests",
    closedReq: "Closed requests",
    all: "All",
    open: "Open",
    closed: "Closed",
    request: "Request",
    car: "Offered car",
    view: "View request",
    pending: "Pending review",
    approved: "Approved",
    rejected: "Rejected",
    empty: "You haven't sent any offers yet",
    emptyFilter: "No offers match this filter",
    go: "Browse market requests",
    km: "km",
    zero: "Zero km",
    aed: "AED",
    toman: "Toman",
    photos: "photos",
  },
  ar: {
    total: "إجمالي العروض",
    openReq: "طلبات مفتوحة",
    closedReq: "طلبات مغلقة",
    all: "الكل",
    open: "مفتوح",
    closed: "مغلق",
    request: "الطلب",
    car: "السيارة المعروضة",
    view: "عرض الطلب",
    pending: "قيد المراجعة",
    approved: "مقبول",
    rejected: "مرفوض",
    empty: "لم ترسل أي عرض بعد",
    emptyFilter: "لا توجد عروض مطابقة",
    go: "تصفح طلبات السوق",
    km: "كم",
    zero: "صفر كم",
    aed: "درهم",
    toman: "تومان",
    photos: "صور",
  },
};

const offerArrow = (lang: Lang) => (lang === "en" ? "→" : "←");

function GulfOffers({
  seller,
  requests,
  lang,
  onOpen,
  onBrowse,
}: {
  seller: GulfSeller;
  requests: GulfDemand[];
  lang: Lang;
  onOpen: (d: GulfDemand) => void;
  onBrowse: () => void;
}) {
  const L = OFFER_L[lang];
  const fa = lang === "fa";
  const n = (v: string | number) => (fa ? toFa(v) : String(v));
  const g = (v: number) => n(Math.round(v).toLocaleString("en-US"));
  const [filter, setFilter] = useState<"all" | "open" | "closed">("all");

  const rows = useMemo(
    () =>
      requests
        .flatMap((d) =>
          d.responses
            .filter((r) => r.sellerId === seller.id && r.action === "found")
            .map((r) => ({ d, r }))
        )
        .sort((a, b) => (a.r.createdAt < b.r.createdAt ? 1 : -1)),
    [requests, seller.id]
  );

  const openN = rows.filter((x) => x.d.status === "open").length;
  const closedN = rows.length - openN;
  const list = rows.filter((x) =>
    filter === "all"
      ? true
      : filter === "open"
        ? x.d.status === "open"
        : x.d.status !== "open"
  );

  const stat = (label: string, value: number, tone: string) => (
    <div className="rounded-2xl border border-[var(--line)] bg-white px-3 py-3 sm:px-4 sm:py-3.5">
      <p className="text-[11.5px] font-semibold text-[var(--muted)]">{label}</p>
      <p className={`mt-1 text-[22px] font-extrabold tabular-nums ${tone}`}>{n(value)}</p>
    </div>
  );

  const pill = (active: boolean) =>
    `rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
      active
        ? "bg-[var(--ink)] text-white shadow-sm"
        : "bg-white text-[var(--muted)] ring-1 ring-[var(--line)] hover:text-[var(--text)]"
    }`;

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--line)] bg-white py-16 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--paper)] text-[26px]">
          💼
        </div>
        <p className="text-[15px] font-bold text-[var(--text)]">{L.empty}</p>
        <button
          type="button"
          onClick={onBrowse}
          className="mt-5 rounded-xl bg-[var(--ink)] px-6 py-2.5 text-[13px] font-bold text-white hover:opacity-90"
        >
          {L.go}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {stat(L.total, rows.length, "text-[var(--text)]")}
        {stat(L.openReq, openN, "text-[var(--green-text)]")}
        {stat(L.closedReq, closedN, "text-[var(--muted)]")}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["all", L.all, rows.length],
            ["open", L.open, openN],
            ["closed", L.closed, closedN],
          ] as const
        ).map(([k, label, c]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} className={pill(filter === k)}>
            {label} <span className="opacity-60">{n(c)}</span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--line)] bg-white py-12 text-center text-[14px] text-[var(--muted)]">
          {L.emptyFilter}
        </div>
      ) : (
        <div className="space-y-3">
          {list.map(({ d, r }) => {
            const car = r.foundCar;
            const aed = r.priceAed || car?.priceAed || 0;
            const status = r.moderationStatus;
            const statusCls =
              status === "approved"
                ? "bg-emerald-50 text-emerald-700"
                : status === "rejected"
                  ? "bg-red-50 text-red-600"
                  : "bg-amber-50 text-amber-700";
            const isOpen = d.status === "open";
            const imgCount = car?.images?.length || 0;
            const loc = [car?.city, localizeCountry(car?.country, lang)].filter(Boolean).join(fa ? "، " : ", ");

            return (
              <article
                key={r.id}
                className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--paper)]/60 px-4 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                        isOpen ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {isOpen ? L.open : L.closed}
                    </span>
                    <p className="truncate text-[12.5px] font-semibold text-[var(--muted)]">
                      {L.request}:{" "}
                      <span className="font-extrabold text-[var(--text)]">
                        {localizeBrand(d.brand, lang)} {d.model}
                      </span>
                    </p>
                  </div>
                  <span className="text-[11px] text-[var(--muted)]">{timeAgo(r.createdAt, lang)}</span>
                </div>

                <div className="flex gap-3.5 p-4">
                  <div className="relative h-[84px] w-[112px] shrink-0 overflow-hidden rounded-xl bg-[var(--paper)]">
                    {car?.images?.[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={car.images[0]} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[26px]">🚗</div>
                    )}
                    {imgCount > 1 && (
                      <span className="absolute bottom-1 end-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {n(imgCount)} {L.photos}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[var(--muted)]">{L.car}</p>
                        <h2 className="truncate text-[15.5px] font-extrabold text-[var(--text)]">
                          {car ? `${localizeBrand(car.brand, lang)} ${car.model}` : "—"}
                        </h2>
                      </div>
                      {status && L[status] && (
                        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${statusCls}`}>
                          {L[status]}
                        </span>
                      )}
                    </div>

                    {car && (
                      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-[var(--muted)]">
                        {car.year ? <span>{n(car.year)}</span> : null}
                        <span>{car.km ? `${g(car.km)} ${L.km}` : L.zero}</span>
                        {loc && <span>{loc}</span>}
                      </div>
                    )}

                    <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
                      <span className="text-[17px] font-extrabold tabular-nums text-[var(--green-text)]">
                        {aed ? `${g(aed)} ${L.aed}` : "—"}
                      </span>
                    </div>
                  </div>
                </div>

                {r.message ? (
                  <p className="mx-4 mb-3 rounded-xl bg-[var(--paper)] px-3.5 py-2.5 text-[12.5px] leading-6 text-[var(--muted)] line-clamp-2">
                    {r.message}
                  </p>
                ) : null}

                <div className="border-t border-[var(--line)] px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onOpen(d)}
                    className="w-full rounded-xl border border-[var(--line)] py-2.5 text-[13px] font-bold text-[var(--text)] transition hover:bg-[var(--paper)]"
                  >
                    {L.view} {offerArrow(lang)}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ───────── جزئیات درخواست بازار ───────── */

const DI_L: Record<Lang, Record<string, string>> = {
  fa: {
    open: "باز", closed: "بسته", budget: "بودجه", aed: "درهم", toman: "تومان",
    brand: "برند", model: "مدل", trim: "تریم", year: "سال ساخت", km: "حداکثر کارکرد",
    kmUnit: "کیلومتر", color: "رنگ", body: "نوع بدنه", regional: "مشخصات منطقه‌ای",
    fuel: "سوخت", origin: "کشور مبدأ",
    notes: "توضیحات خریدار", to: "تا", coord: "هماهنگی با فری‌زل", share: "ارسال درخواست به واتساپ من",
    shareHint: "متن درخواست را در واتساپ خودتان باز کنید تا فوروارد کنید",
  },
  en: {
    open: "Open", closed: "Closed", budget: "Budget", aed: "AED", toman: "Toman",
    brand: "Brand", model: "Model", trim: "Trim", year: "Year", km: "Max mileage",
    kmUnit: "km", color: "Color", body: "Body type", regional: "Regional spec",
    fuel: "Fuel", origin: "Source country",
    notes: "Buyer notes", to: "to", coord: "Coordinate with Freezzle", share: "Send request to my WhatsApp",
    shareHint: "Open this request text in your WhatsApp to forward",
  },
  ar: {
    open: "مفتوح", closed: "مغلق", budget: "الميزانية", aed: "درهم", toman: "تومان",
    brand: "العلامة", model: "الموديل", trim: "الفئة", year: "سنة الصنع", km: "أقصى مسافة",
    kmUnit: "كم", color: "اللون", body: "نوع الهيكل", regional: "المواصفات",
    fuel: "الوقود", origin: "بلد المصدر",
    notes: "ملاحظات المشتري", to: "إلى", coord: "التنسيق مع فريزل", share: "إرسال الطلب إلى واتسابي",
    shareHint: "افتح نص الطلب في واتسابك لإعادة التوجيه",
  },
};

function GulfDemandInfo({
  d,
  lang,
  coordHref,
  shareHref,
}: {
  d: GulfDemand;
  lang: Lang;
  coordHref: string;
  shareHref: string;
}) {
  const L = DI_L[lang];
  const fa = lang === "fa";
  const num = (v: string | number) => (fa ? toFa(v) : String(v));
  const group = (v: number) => num(Math.round(v).toLocaleString("en-US"));
  const digits = (v: unknown) => Number(onlyDigits(String(v ?? ""))) || 0;

  const dd = d as any;
  const order = loadOrderFields(dd.sourceOrderId);
  const pick = (k: string) => {
    const v = dd[k] ?? order[k];
    return v == null ? "" : String(v).trim();
  };

  const brand = localizeBrand(pick("brand"), lang);
  const model = pick("model");
  const title = [brand, model, pick("trim")].filter(Boolean).join(" ") || "—";

  const yf = pick("yearFrom") || pick("year");
  const yt = pick("yearTo");
  const year = yf ? (yt && yt !== yf ? `${num(yf)} ${L.to} ${num(yt)}` : num(yf)) : "";

  const km = digits(pick("maxKm") || pick("km"));
  const budgetToman = digits(pick("budget"));
  const aedHint =
    Number(dd.priceAedHint) || Math.round(budgetToman / AED_RATE / 100) * 100;
  const aedExact = Number(dd.priceAedHint) > 0;
  const origin =
    pick("sourceCountry") ||
    (Array.isArray(dd.preferredCountries) ? dd.preferredCountries.join("، ") : "");
  const tag = pick("tag");
  const notes = pick("notes");
  const isOpen = dd.status === "open";

  const specs = (
    [
      year && { icon: <Calendar size={15} />, label: L.year, value: year },
      km > 0 && { icon: <Gauge size={15} />, label: L.km, value: `${group(km)} ${L.kmUnit}` },
      pick("color") && { icon: <Palette size={15} />, label: L.color, value: pick("color") },
      pick("body") && { icon: <Car size={15} />, label: L.body, value: pick("body") },
      pick("regional") && { icon: <Globe2 size={15} />, label: L.regional, value: pick("regional") },
      pick("fuel") && { icon: <Fuel size={15} />, label: L.fuel, value: pick("fuel") },
      origin && { icon: <Globe2 size={15} />, label: L.origin, value: origin },
    ] as (false | "" | { icon: React.ReactNode; label: string; value: string })[]
  ).filter(Boolean) as { icon: React.ReactNode; label: string; value: string }[];

  return (
    <div className="mb-4 overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              isOpen ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
            }`}
          >
            {isOpen ? L.open : L.closed}
          </span>
          {tag && (
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
              {tag}
            </span>
          )}
        </div>
        <span className="inline-flex items-center gap-1 text-[11.5px] text-[var(--muted)]">
          <Clock size={12} /> {reqTimeAgo(dd.createdAt || order.createdAt, lang)}
        </span>
      </div>

      <div className="px-5 pt-3">
        <h1 className="text-[22px] font-extrabold leading-snug tracking-tight text-[var(--text)]">
          {title}
        </h1>
      </div>

      {(budgetToman > 0 || aedHint > 0) && (
        <div className="mx-5 mt-3 flex items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-white">
          <Wallet size={18} className="shrink-0 text-amber-300" />
          <div className="min-w-0">
            <p className="text-[11px] text-white/60">{L.budget}</p>
            <p className="text-[17px] font-extrabold tabular-nums">
              {aedExact ? "" : "≈ "}
              {group(aedHint)} {L.aed}
            </p>
          </div>
        </div>
      )}

      {specs.length > 0 && (
        <div className="mt-3 grid grid-cols-1 gap-2 px-5 sm:grid-cols-2">
          {specs.map((s) => (
            <ReqSpec key={s.label} {...s} />
          ))}
        </div>
      )}

      {notes && (
        <div className="mx-5 mt-3 rounded-xl border border-[var(--line)] px-3.5 py-3">
          <p className="text-[11px] font-semibold text-[var(--muted)]">{L.notes}</p>
          <p className="mt-1 whitespace-pre-wrap text-[13px] leading-6 text-[var(--text)]">{notes}</p>
        </div>
      )}

      <div className="mt-4 space-y-2 border-t border-[var(--line)] bg-[var(--paper)]/50 px-5 py-4">
        <a
          href={coordHref}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--green)] text-[14px] font-bold text-white hover:bg-[var(--green-light)]"
        >
          💬 {L.coord}
        </a>
        <a
          href={shareHref}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-[var(--green)]/40 bg-white text-[14px] font-bold text-[var(--green-text)] hover:bg-[var(--green-pale)]/40"
        >
          📤 {L.share}
        </a>
        <p className="text-center text-[11px] text-[var(--muted)]">{L.shareHint}</p>
      </div>
    </div>
  );
}

/* ───────── حساب کاربری ───────── */

const PF_L: Record<Lang, Record<string, string>> = {
  fa: {
    name: "نام",
    country: "کشور / شهر",
    wa: "واتساپ",
    ir: "موبایل ایران",
    none: "ثبت نشده",
    copy: "کپی",
    copied: "کپی شد",
    open: "باز کردن در واتساپ",
    logout: "خروج از حساب",
    seller: "فروشنده خلیج",
  },
  en: {
    name: "Name",
    country: "Country / city",
    wa: "WhatsApp",
    ir: "Iran mobile",
    none: "Not set",
    copy: "Copy",
    copied: "Copied",
    open: "Open in WhatsApp",
    logout: "Log out",
    seller: "Gulf seller",
  },
  ar: {
    name: "الاسم",
    country: "الدولة / المدينة",
    wa: "واتساب",
    ir: "جوال إيران",
    none: "غير مسجل",
    copy: "نسخ",
    copied: "تم النسخ",
    open: "فتح في واتساب",
    logout: "تسجيل الخروج",
    seller: "بائع الخليج",
  },
};

function GulfProfile({
  seller,
  lang,
  onLogout,
}: {
  seller: GulfSeller;
  lang: Lang;
  onLogout: () => void;
}) {
  const L = PF_L[lang];
  const [copiedKey, setCopiedKey] = useState("");

  const c = countries.find((x) => x.name === seller.country);
  const countryName = c
    ? lang === "en"
      ? c.nameEn
      : lang === "ar"
        ? c.nameAr
        : c.name
    : seller.country || "";
  const place = [countryName, seller.city].filter(Boolean).join(lang === "en" ? ", " : "، ");

  const copy = (key: string, value: string) => {
    try {
      navigator.clipboard?.writeText(value);
    } catch {
      /* ignore */
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(""), 1500);
  };

  const Row = ({
    icon,
    label,
    value,
    ltr,
    copyKey,
    action,
  }: {
    icon: React.ReactNode;
    label: string;
    value?: string;
    ltr?: boolean;
    copyKey?: string;
    action?: React.ReactNode;
  }) => (
    <div className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--paper)]/60 px-3.5 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[var(--muted)] ring-1 ring-[var(--line)]">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11.5px] font-semibold text-[var(--muted)]">{label}</p>
        {value ? (
          <p
            className="mt-0.5 truncate text-[14.5px] font-bold text-[var(--text)]"
            dir={ltr ? "ltr" : undefined}
            style={ltr ? { textAlign: lang === "en" ? "left" : "right" } : undefined}
          >
            {value}
          </p>
        ) : (
          <p className="mt-0.5 text-[13.5px] font-medium text-[var(--muted)]/70">{L.none}</p>
        )}
      </div>
      {value && copyKey && (
        <button
          type="button"
          onClick={() => copy(copyKey, value)}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-2.5 text-[11.5px] font-semibold text-[var(--muted)] hover:text-[var(--text)]"
        >
          {copiedKey === copyKey ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
          {copiedKey === copyKey ? L.copied : L.copy}
        </button>
      )}
      {action}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-sm">
        <div className="relative px-5 pb-5 pt-6">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-20"
            style={{
              background:
                "radial-gradient(ellipse 70% 100% at 50% 0%, rgba(192,138,62,0.16), transparent 70%)",
            }}
          />
          <div className="relative flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[var(--brass-light)] to-[var(--brass)] text-[24px] font-extrabold text-white shadow-md ring-4 ring-white">
              {(seller.name || "?").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-[19px] font-extrabold text-[var(--text)]">{seller.name}</h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[var(--muted)]">
                <span className="truncate">{place || "—"}</span>
              </p>
              <span className="mt-1.5 inline-block rounded-full bg-[var(--brass-pale)] px-2.5 py-0.5 text-[10.5px] font-bold text-[var(--brass)]">
                {L.seller}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-[var(--line)] px-5 py-5">
          <Row icon={<User size={16} />} label={L.name} value={seller.name} />
          <Row icon={<MapPin size={16} />} label={L.country} value={place} />
          <Row
            icon={<MessageCircle size={16} />}
            label={L.wa}
            value={seller.whatsapp}
            ltr
            copyKey="wa"
            action={
              seller.whatsapp ? (
                <a
                  href={waUrl(seller.whatsapp)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={L.open}
                  aria-label={L.open}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--green)] text-white hover:bg-[var(--green-light)]"
                >
                  <MessageCircle size={15} />
                </a>
              ) : null
            }
          />
          <Row
            icon={<Phone size={16} />}
            label={L.ir}
            value={seller.phone}
            ltr
            copyKey="ir"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={onLogout}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-[var(--red-text)]/30 bg-white text-[14px] font-bold text-[var(--red-text)] transition hover:bg-[var(--red-pale)]"
      >
        <LogOut size={16} /> {L.logout}
      </button>
    </div>
  );
}

export default function GulfPanel() {
  const [lang, setLang] = useState<Lang>("fa");
  const t = (k: string) => T[lang][k] || k;
  const dir = lang === "en" ? "ltr" : "rtl";

  const [ready, setReady] = useState(false);
  const [seller, setSeller] = useState<GulfSeller | null>(null);
  const [tab, setTab] = useState<Tab>("home");

  const [showAuth, setShowAuth] = useState(false);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [iranPhone, setIranPhone] = useState("");
  const [country, setCountry] = useState("امارات");
  const [city, setCity] = useState("");
  const [invite, setInvite] = useState("");
  const [authErr, setAuthErr] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  /** توکن لینک فعال‌سازی (?activate=...) */
  const [activationToken, setActivationToken] = useState("");
  const [activationName, setActivationName] = useState("");
  /** بعد از ثبت‌نام موفق — منتظر تأیید ادمین */
  const [registerPending, setRegisterPending] = useState(false);

  const [cars, setCars] = useState<GulfListing[]>([]);
  const [editingListing, setEditingListing] = useState<GulfListing | null>(null);
  const [requests, setRequests] = useState<GulfDemand[]>([]);
  const [notifs, setNotifs] = useState<GulfNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [active, setActive] = useState<GulfDemand | null>(null);

  const [found, setFound] = useState(emptyFound);
  const [foundMsg, setFoundMsg] = useState("");
  const [foundErr, setFoundErr] = useState("");
  const [foundOk, setFoundOk] = useState(false);
  const [searchMsg, setSearchMsg] = useState("");
  const [searchOk, setSearchOk] = useState(false);
  const [action, setAction] = useState<"none" | "searching" | "found">("none");
  const [reqFilter, setReqFilter] = useState<"all" | "searching" | "found" | "none" | "open" | "closed">("all");
  const [expandedDesc, setExpandedDesc] = useState<Record<string, boolean>>({});
  const [savedReqs, setSavedReqs] = useState<Record<string, boolean>>({});
  const [inviteCopied, setInviteCopied] = useState(false);
  const foundFileRef = useRef<HTMLInputElement>(null);
  /** چت آگهی با ادمین */
  const [listingChat, setListingChat] = useState<GulfListing | null>(null);
  const [listingChatMsgs, setListingChatMsgs] = useState<ListingMsg[]>([]);
  const [listingChatInput, setListingChatInput] = useState("");
  const [listingMsgTick, setListingMsgTick] = useState(0);
  const [adminDelTick, setAdminDelTick] = useState(0);
  const listingChatListRef = useRef<HTMLDivElement>(null);

  const inviteOn = typeof window !== "undefined" ? isInviteRequired() : true;
  const defaultInviteCode = "FREEZZLE-GULF";

  const refresh = useCallback((s: GulfSeller | null) => {
    if (!s) {
      setCars([]);
      setRequests([]);
      setNotifs([]);
      setUnread(0);
      return;
    }
    syncDemandsFromOrders();
    setCars(getListingsBySeller(s.id));
    // فقط درخواست‌های عمومی + درخواست‌های مخصوص این فروشنده
    setRequests(getDemandsForSeller(s.id).slice(0, 200));
    setNotifs(getNotifications(s.id));
    setUnread(getUnreadCount(s.id));
    setListingMsgTick((n) => n + 1);
  }, []);

  const openListingChat = useCallback(
    (item: GulfListing) => {
      if (!seller) return;
      markListingMessagesRead(item.id, seller.id);
      setListingChatMsgs(getListingMessages(item.id, seller.id));
      setListingChat(item);
      setListingChatInput("");
      setListingMsgTick((n) => n + 1);
    },
    [seller]
  );

  useEffect(() => {
    const onMsg = () => setListingMsgTick((n) => n + 1);
    window.addEventListener("freezzle-gulf-listing-messages", onMsg);
    window.addEventListener("storage", onMsg);
    return () => {
      window.removeEventListener("freezzle-gulf-listing-messages", onMsg);
      window.removeEventListener("storage", onMsg);
    };
  }, []);

  // وقتی ادمین آگهی را حذف می‌کند (حتی از تب/پنجرهٔ دیگر) لیست و اعلان به‌روز شود
  useEffect(() => {
    const onAdminDel = () => {
      refresh(getCurrentSeller());
      setAdminDelTick((n) => n + 1);
    };
    const onStorage = (e: StorageEvent) => {
      if (
        !e.key ||
        e.key === "freezzle_gulf_seller_listings" ||
        e.key === ADMIN_DELETED_KEY
      ) {
        onAdminDel();
      }
    };
    window.addEventListener("freezzle-gulf-admin-deleted", onAdminDel);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("freezzle-gulf-admin-deleted", onAdminDel);
      window.removeEventListener("storage", onStorage);
    };
  }, [refresh]);

  useEffect(() => {
    if (!listingChat || !seller) return;
    setListingChatMsgs(getListingMessages(listingChat.id, seller.id));
    const el = listingChatListRef.current;
    if (el) {
      requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight;
      });
    }
  }, [listingChat, seller, listingMsgTick]);

  useEffect(() => {
    ensureDefaultInviteCodes();
    forceSeedDemoDemand();
    try {
      const saved = localStorage.getItem("freezzle_gulf_lang") as Lang | null;
      if (saved === "fa" || saved === "en" || saved === "ar") setLang(saved);
    } catch { /* */ }
    try {
      const params = new URLSearchParams(window.location.search);
      const act = params.get("activate");
      if (act) {
        const tok = act.trim();
        const s0 = getSellerByActivationToken(tok);
        setMode("login");
        setShowAuth(true);
        if (s0) {
          setActivationToken(tok);
          setActivationName(s0.name);
        } else {
          setAuthErr(T[(localStorage.getItem("freezzle_gulf_lang") as Lang) || "fa"]?.ACTIVATION_INVALID || "Invalid link");
        }
      }
    } catch { /* */ }
    const s = getCurrentSeller();
    setSeller(s);
    if (s) {
      setTab("home");
      refresh(s);
    }
    setReady(true);
    const onStore = () => {
      const cur = getCurrentSeller();
      setSeller(cur);
      refresh(cur);
    };
    window.addEventListener("freezzle-gulf-store", onStore);
    return () => window.removeEventListener("freezzle-gulf-store", onStore);
  }, [refresh]);

  const switchLang = (l: Lang) => {
    setLang(l);
    try {
      localStorage.setItem("freezzle_gulf_lang", l);
    } catch { /* */ }
  };

  const doAuth = async (e: FormEvent) => {
    e.preventDefault();
    setAuthErr("");
    setAuthBusy(true);

    const finishLogin = (sl: GulfSeller) => {
      setRegisterPending(false);
      setActivationToken("");
      setPassword("");
      setPassword2("");
      setSeller(sl);
      refresh(sl);
      setTab("home");
      setShowAuth(false);
      try {
        window.history.replaceState(null, "", window.location.pathname);
      } catch { /* */ }
    };

    // اولین ورود با لینک فعال‌سازی: ساخت رمز
    if (activationToken) {
      if (password !== password2) {
        setAuthBusy(false);
        setAuthErr(t("PASSWORD_MISMATCH"));
        return;
      }
      const res = await activateSeller(activationToken, password);
      setAuthBusy(false);
      if (!res.ok) {
        setAuthErr(t(res.error));
        return;
      }
      finishLogin(res.seller);
      return;
    }

    // ورود عادی: واتساپ + رمز
    const res = await loginSeller(whatsapp, password);
    setAuthBusy(false);
    if (!res.ok) {
      setAuthErr(t(res.error));
      return;
    }
    finishLogin(res.seller);
  };

  const logout = () => {
    clearSession();
    setSeller(null);
    setTab("home");
  };

  const openDetail = (d: GulfDemand) => {
    setActive(d);
    setAction("none");
    setFound(emptyFound);
    setFoundMsg("");
    setFoundErr("");
    setFoundOk(false);
    setSearchMsg("");
    setSearchOk(false);
    const mine = d.responses.find((r) => r.sellerId === seller?.id);
    if (mine?.action === "searching") setAction("searching");
    if (mine?.action === "found") setAction("found");
    setTab("detail");
  };

  const doSearching = () => {
    if (!seller || !active) return;
    const res = respondSearching(active.id, seller, searchMsg);
    if (!res.ok) {
      setFoundErr(t(res.error));
      return;
    }
    setSearchOk(true);
    setAction("searching");
    refresh(seller);
    const u = getAllDemands().find((x) => x.id === active.id);
    if (u) setActive(u);
  };

  const onFoundFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 8 - found.images.length);
    const out: string[] = [];
    for (const f of files) {
      if (!f.type.startsWith("image/")) continue;
      try {
        out.push(await compressImage(f));
      } catch { /* */ }
    }
    if (out.length) setFound((p) => ({ ...p, images: [...p.images, ...out] }));
    if (foundFileRef.current) foundFileRef.current.value = "";
  };

  const doFound = (e: FormEvent) => {
    e.preventDefault();
    if (!seller || !active) return;
    setFoundErr("");
    const payload: FoundCarPayload = {
      brand: found.brand || active.brand,
      model: found.model || active.model,
      year: Number(found.year) || active.year || new Date().getFullYear(),
      km: Number(onlyDigits(found.km)) || 0,
      priceAed: Number(onlyDigits(found.priceAed)) || 0,
      body: found.body || undefined,
      color: found.color || undefined,
      country: found.country,
      city: found.city.trim(),
      description: found.description.trim() || undefined,
      images: found.images,
    };
    const res = respondFound(active.id, seller, payload, foundMsg);
    if (!res.ok) {
      setFoundErr(t(res.error));
      return;
    }
    setFoundOk(true);
    setAction("found");
    refresh(seller);
    const u = getAllDemands().find((x) => x.id === active.id);
    if (u) setActive(u);
  };

  const input =
    "w-full border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[16px] sm:text-[14px] outline-none bg-white focus:border-[var(--green)]";
  const selectCls =
    "w-full h-12 border border-[var(--line)] rounded-xl ps-3.5 pe-10 text-[16px] outline-none bg-white focus:border-[var(--green)] focus:shadow-[0_0_0_3px_rgba(47,125,90,0.12)] appearance-none cursor-pointer transition-shadow";
  const label = "block text-[12px] font-semibold text-[var(--muted)] mb-1";

  const SelectChevron = () => (
    <svg
      className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-3.5 w-4 h-4 text-[var(--muted)] opacity-70"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );

  const LangSwitcher = ({ dark }: { dark?: boolean }) => (
    <div
      className={`inline-flex items-center gap-0.5 p-1 rounded-xl border ${
        dark
          ? "bg-black/25 border-white/20 backdrop-blur-sm"
          : "bg-white border-[var(--line)] shadow-sm"
      }`}
      role="group"
      aria-label="Language"
    >
      {(
        [
          { id: "fa" as Lang, label: "FA", title: "فارسی" },
          { id: "en" as Lang, label: "EN", title: "English" },
          { id: "ar" as Lang, label: "AR", title: "العربية" },
        ] as const
      ).map((l) => (
        <button
          key={l.id}
          type="button"
          title={l.title}
          onClick={() => switchLang(l.id)}
          className={`min-w-[2.5rem] px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold tracking-wide transition-all ${
            lang === l.id
              ? dark
                ? "bg-white text-[var(--ink)] shadow"
                : "bg-[var(--ink)] text-white shadow-sm"
              : dark
              ? "text-white/65 hover:text-white hover:bg-white/10"
              : "text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--paper)]"
          }`}
        >
          {l.label}
        </button>
      ))}
    </div>
  );

  if (!ready) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[var(--paper)]" dir={dir}>
        <p className="text-[14px] text-[var(--muted)]">...</p>
      </div>
    );
  }

  /* ── مهمان: خانه + ورود ── */
  if (!seller) {
    return (
      <div className="min-h-[100dvh] bg-[var(--paper)] flex flex-col" dir={dir}>
        <header className="bg-[var(--ink)] text-white">
          <div className="max-w-[1100px] mx-auto px-5 h-14 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="font-extrabold text-[16px]">{lang === "en" ? "Freezzle" : lang === "ar" ? "فريزل" : "فری‌زل"}</span>
              <span className="text-[11px] bg-[var(--brass)] text-[var(--ink)] font-bold px-2.5 py-0.5 rounded-full">
                {t("panel")}
              </span>
            </div>
            <LangSwitcher dark />
          </div>
        </header>

        {!showAuth ? (
          <>
            {/* هیرو — سبک صفحه سفارش */}
            <section className="relative overflow-hidden">
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  backgroundImage:
                    "radial-gradient(var(--line) 1px, transparent 1px), radial-gradient(circle at 50% 0%, rgba(192,138,62,0.12) 0%, transparent 55%)",
                  backgroundSize: "22px 22px, 100% 100%",
                }}
              />
              <div className="relative max-w-[960px] mx-auto px-6 pt-12 md:pt-16 pb-10 text-center">
                <p className="text-[12.5px] font-bold text-[var(--muted)] tracking-wide mb-3">
                  {t("authPrivate")}
                </p>
                <h1 className="font-extrabold text-[24px] sm:text-[28px] md:text-[30px] leading-[1.4] text-[var(--text)] max-w-[640px] mx-auto tracking-tight">
                  {t("landTitle")}
                </h1>
                <p className="mt-4 text-[14px] md:text-[14.5px] text-[var(--muted)] leading-7 max-w-[520px] mx-auto">
                  {t("landDesc")}
                </p>
                <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => { setMode("login"); setShowAuth(true); setAuthErr(""); }}
                    className="font-semibold text-[14px] px-7 py-3 rounded-full border border-[var(--line)] bg-white text-[var(--text)] hover:border-[var(--muted)] hover:bg-[var(--paper)] transition-colors shadow-sm"
                  >
                    {t("login")}
                  </button>
                </div>
              </div>
            </section>

            {/* مسیر — مثل «مسیر خرید تا تحویل» */}
            <div className="max-w-[960px] mx-auto px-6 mt-6 md:mt-10">
              <div className="flex items-center gap-4 mb-8">
                <div className="flex-1 h-px bg-[var(--line)]" />
                <span className="text-[12.5px] font-bold text-[var(--muted)] tracking-wide shrink-0">
                  {t("howTitle")}
                </span>
                <div className="flex-1 h-px bg-[var(--line)]" />
              </div>

              <div className="relative grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="hidden sm:block absolute top-[22px] left-[16.5%] right-[16.5%] h-[2px] bg-[var(--line)]" />
                {[
                  { n: lang === "fa" ? "۱" : "1", t: t("step1t"), d: t("step1d") },
                  { n: lang === "fa" ? "۲" : "2", t: t("step2t"), d: t("step2d") },
                  { n: lang === "fa" ? "۳" : "3", t: t("step3t"), d: t("step3d") },
                ].map((s) => (
                  <div
                    key={s.n}
                    className="relative bg-white border border-[var(--line)] rounded-2xl p-4 text-center sm:text-start"
                  >
                    <div className="w-8 h-8 mx-auto sm:mx-0 rounded-full bg-[var(--brass-pale)] text-[var(--brass)] text-[13px] font-extrabold flex items-center justify-center mb-2.5 ring-4 ring-[var(--paper)]">
                      {s.n}
                    </div>
                    <div className="text-[13.5px] font-extrabold text-[var(--text)] mb-1">{s.t}</div>
                    <div className="text-[11.5px] text-[var(--muted)] leading-5">{s.d}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pb-14" />
          </>
        ) : (
          <div className="flex-1 relative flex items-center justify-center px-4 sm:px-6 py-8 md:py-12 min-h-[calc(100dvh-3.5rem)]">
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse 60% 45% at 20% 20%, rgba(192,138,62,0.14), transparent 55%), radial-gradient(ellipse 45% 40% at 90% 80%, rgba(47,125,90,0.1), transparent 50%)",
              }}
            />
            <div className="relative w-full max-w-[960px]">
              <div className="mb-5">
                <button
                  type="button"
                  onClick={() => setShowAuth(false)}
                  className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--muted)] hover:text-[var(--text)] transition-colors"
                >
                  <span className="text-[15px] opacity-70 group-hover:opacity-100">{dir === "rtl" ? "→" : "←"}</span>
                  {t("backHome")}
                </button>
              </div>

              <div className="bg-white/95 backdrop-blur border border-[var(--line)] rounded-[24px] shadow-[0_24px_60px_-24px_rgba(24,27,31,0.28)] overflow-hidden grid grid-cols-1 lg:grid-cols-2">
                {/* پنل معرفی — دسکتاپ */}
                <div className="relative hidden lg:flex flex-col justify-between bg-[var(--ink)] text-white p-10 xl:p-12 min-h-[520px]">
                  <div
                    className="absolute inset-0 pointer-events-none opacity-50"
                    style={{
                      background:
                        "radial-gradient(circle at 80% 10%, rgba(192,138,62,0.35), transparent 45%), radial-gradient(circle at 10% 90%, rgba(47,125,90,0.25), transparent 40%)",
                    }}
                  />
                  <div className="relative">
                    <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center mb-6">
                      <span className="text-[var(--brass-light)] font-extrabold text-[22px]">F</span>
                    </div>
                    <h2 className="font-extrabold text-[26px] xl:text-[28px] leading-[1.35] tracking-tight max-w-[320px]">
                      {t("landTitle")}
                    </h2>
                    <p className="mt-4 text-[14px] text-white/65 leading-7 max-w-[300px]">
                      {t("landDesc")}
                    </p>
                  </div>
                  <div className="relative space-y-3 mt-10">
                    {[t("step1t"), t("step2t"), t("step3t")].map((s, i) => (
                      <div key={s} className="flex items-center gap-3 text-[13px] text-white/80">
                        <span className="w-7 h-7 rounded-full bg-[var(--brass)]/25 text-[var(--brass-light)] font-bold text-[12px] flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        {s}
                      </div>
                    ))}
                  </div>
                </div>

                {/* فرم */}
                <div className="p-6 sm:p-8 md:p-10">
                  <div className="mb-6 lg:mb-7">
                    <div className="lg:hidden mx-auto mb-3 w-12 h-12 rounded-2xl bg-[var(--ink)] flex items-center justify-center">
                      <span className="text-[var(--brass-light)] font-extrabold text-[18px]">F</span>
                    </div>
                    <h1 className="font-extrabold text-[22px] md:text-[24px] tracking-tight text-[var(--text)] text-center lg:text-start">
                      {activationToken ? t("setPasswordTitle") : t("login")}
                    </h1>
                    <p className="text-[13px] text-[var(--muted)] mt-1.5 leading-6 text-center lg:text-start">
                      {t("authPrivate")}
                    </p>
                  </div>

                  {activationToken && (
                    <div className="mb-5 rounded-xl border border-[var(--green)]/30 bg-[var(--green-pale)]/50 px-4 py-3 text-[13px] leading-6">
                      <p className="font-bold text-[var(--green)]">
                        {activationName ? `${activationName} — ` : ""}{t("setPasswordTitle")}
                      </p>
                      <p className="mt-1 text-[var(--muted)]">{t("setPasswordHint")}</p>
                    </div>
                  )}

                  <form onSubmit={doAuth} className="space-y-4">
                    {mode === "register" && (
                      <>
                        <div>
                          <label className={label}>{t("name")} *</label>
                          <input
                            className={`${input} h-12 text-[16px] transition-shadow focus:shadow-[0_0_0_3px_rgba(47,125,90,0.12)]`}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder={lang === "fa" ? "نام و نام خانوادگی" : lang === "ar" ? "الاسم الكامل" : "Full name"}
                            required
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className={label}>{t("country")} *</label>
                            <div className="relative">
                              <select
                                className={selectCls}
                                value={country}
                                onChange={(e) => setCountry(e.target.value)}
                              >
                                {countries.map((c) => (
                                  <option key={c.name} value={c.name}>
                                    {lang === "en"
                                      ? c.nameEn
                                      : lang === "ar"
                                        ? c.nameAr
                                        : c.name}
                                  </option>
                                ))}
                              </select>
                              <SelectChevron />
                            </div>
                          </div>
                          <div>
                            <label className={label}>{t("city")}</label>
                            <input
                              className={`${input} h-12 text-[16px] transition-shadow focus:shadow-[0_0_0_3px_rgba(47,125,90,0.12)]`}
                              value={city}
                              onChange={(e) => setCity(e.target.value)}
                              placeholder={lang === "fa" ? "دبی" : lang === "ar" ? "دبي" : "Dubai"}
                            />
                          </div>
                        </div>
                      </>
                    )}

                    {registerPending && mode === "login" && (
                      <div className="rounded-xl border border-[var(--green)]/30 bg-[var(--green-pale)]/50 px-4 py-3 text-[13px] leading-6 text-[var(--text)]">
                        <p className="font-bold text-[var(--green)]">{t("registerPendingTitle")}</p>
                        <p className="mt-1 text-[var(--muted)]">{t("registerPendingBody")}</p>
                      </div>
                    )}

                    <div className={activationToken ? "hidden" : ""}>
                      <div>
                        <label className={label}>{t("whatsapp")} *</label>
                        <div className="relative" dir="ltr">
                          <span className="absolute top-1/2 -translate-y-1/2 left-3.5 text-[11px] font-bold text-[var(--muted)] pointer-events-none select-none">
                            WA
                          </span>
                          <input
                            className={`${input} h-12 !pl-11 !pr-3.5 text-[15px] transition-shadow focus:shadow-[0_0_0_3px_rgba(47,125,90,0.12)]`}
                            value={whatsapp}
                            onChange={(e) => setWhatsapp(e.target.value)}
                            placeholder="+971 50 123 4567"
                            dir="ltr"
                            required={!activationToken}
                          />
                        </div>
                      </div>
                      {mode === "register" && (
                        <div>
                          <label className={label}>
                            {t("iranPhone")} <span className="text-[var(--red-text)]">*</span>
                          </label>
                          <div className="relative" dir="ltr">
                            <span className="absolute top-1/2 -translate-y-1/2 left-3.5 text-[11px] font-bold text-[var(--muted)] pointer-events-none select-none">
                              IR
                            </span>
                            <input
                              className={`${input} h-12 !pl-11 !pr-3.5 text-[15px] transition-shadow focus:shadow-[0_0_0_3px_rgba(47,125,90,0.12)]`}
                              value={iranPhone}
                              onChange={(e) => setIranPhone(e.target.value)}
                              placeholder={t("iranPhoneHint")}
                              dir="ltr"
                              inputMode="tel"
                              required
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {!activationToken && (
                      <div>
                        <label className={label}>{t("password")} *</label>
                        <input
                          type="password"
                          className={`${input} h-12 text-[16px] transition-shadow focus:shadow-[0_0_0_3px_rgba(47,125,90,0.12)]`}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          autoComplete="current-password"
                          required
                        />
                      </div>
                    )}

                    {activationToken && (
                      <>
                        <div>
                          <label className={label}>{t("password")} *</label>
                          <input
                            type="password"
                            className={`${input} h-12 text-[16px] transition-shadow focus:shadow-[0_0_0_3px_rgba(47,125,90,0.12)]`}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="new-password"
                            minLength={6}
                            required
                          />
                        </div>
                        <div>
                          <label className={label}>{t("passwordConfirm")} *</label>
                          <input
                            type="password"
                            className={`${input} h-12 text-[16px] transition-shadow focus:shadow-[0_0_0_3px_rgba(47,125,90,0.12)]`}
                            value={password2}
                            onChange={(e) => setPassword2(e.target.value)}
                            autoComplete="new-password"
                            minLength={6}
                            required
                          />
                        </div>
                      </>
                    )}

                    {authErr && (
                      <div className="text-[13px] text-[var(--red-text)] bg-[var(--red-pale)] border border-[var(--red-text)]/15 rounded-xl px-3.5 py-2.5 flex items-start gap-2">
                        <span className="shrink-0 mt-0.5">⚠</span>
                        <span>{authErr}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full mt-1 font-bold text-[15.5px] h-12 rounded-xl bg-[var(--ink)] text-white hover:opacity-[0.92] active:scale-[0.99] transition-all disabled:opacity-50 shadow-[0_10px_24px_-10px_rgba(24,27,31,0.5)]"
                    >
                      {authBusy ? "..." : activationToken ? t("setPasswordBtn") : t("login")}
                    </button>
                  </form>

                </div>
              </div>
            </div>
          </div>
        )}
        <Footer />
      </div>
    );
  }

  /** درخواست‌های عمومی (فرم / بودجه / قابل‌سفارش) — نه صف خام روی آگهی فروشنده */
  const marketRequests = requests.filter((r) => r.visibility !== "seller");
  /** درخواست‌های باز که هنوز پیشنهادی برایشان نفرستاده‌ام */
  const openCount = marketRequests.filter(
    (r) =>
      r.status === "open" &&
      !r.responses.some((x) => x.sellerId === seller.id && x.action === "found")
  ).length;
  const myResponses = active
    ? active.responses.filter((r) => r.sellerId === seller.id)
    : [];
  const myResp = myResponses[0]; // آخرین/اولین برای سازگاری با دکمه‌های قدیمی
  const myFoundList = myResponses.filter((r) => r.action === "found");

  const infoRows = (d: GulfDemand) => {
    const rows: { label: string; value: string }[] = [];
    rows.push({ label: t("brand"), value: localizeBrand(d.brand || "—", lang) });
    rows.push({ label: t("model"), value: d.model || "—" });
    if (d.year) rows.push({ label: t("year"), value: lang === "fa" ? toFa(d.year) : String(d.year) });
    if (d.yearFrom || d.yearTo)
      rows.push({
        label: t("year"),
        value: [d.yearFrom, d.yearTo].filter(Boolean).join(" – ") || "—",
      });
    if (d.maxKm) rows.push({ label: t("km"), value: d.maxKm });
    if (d.color) rows.push({ label: t("color"), value: d.color });
    if (d.budget) rows.push({ label: t("budget"), value: d.budget });
    if (d.priceAedHint)
      rows.push({
        label: t("priceHint"),
        value: `${lang === "fa" ? toFaGrouped(d.priceAedHint) : d.priceAedHint.toLocaleString()} ${t("aed")}`,
      });
    if (d.body) rows.push({ label: t("body"), value: d.body });
    if (d.sourceCountry) rows.push({ label: t("sourceCountry"), value: d.sourceCountry });
    if (d.preferredCountries?.length && !d.sourceCountry)
      rows.push({ label: t("sourceCountry"), value: d.preferredCountries.join("، ") });
    if (d.tag) rows.push({ label: t("tag"), value: d.tag });
    if (d.notes) rows.push({ label: t("notes"), value: d.notes });
    return rows;
  };

  const tabTitle: Record<Tab, [string, string]> = {
    home: [t("dashboard"), t("homeHint")],
    requests: [t("buyerRequests"), t("buyerRequestsDesc")],
    offers: [t("myOffers"), t("myOffersDesc")],
    cars: [t("myCars"), t("homeHint")],
    add: [t("addCar"), ""],
    edit: [t("edit"), ""],
    propose: [t("sendProposal"), ""],
    detail: [t("buyerRequests"), ""],
    notifications: [t("notifications"), ""],
    profile: [t("account"), ""],
    contact: [t("contactFreezzle"), ""],
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--paper)] flex" dir={dir}>
      <aside className="hidden md:flex w-[260px] shrink-0 flex-col bg-[var(--ink)] text-white sticky top-0 h-screen">
        <div className="flex items-center gap-2.5 px-5 py-5 border-b border-white/10">
          <span className="font-extrabold text-[20px]">{lang === "en" ? "Freezzle" : lang === "ar" ? "فريزل" : "فری‌زل"}<span className="text-[var(--brass-light)]">.</span></span>
          <span className="text-[11px] text-[#8b9199]">{t("panel")}</span>
        </div>
        <div className="flex items-center gap-3 px-5 py-4 border-b border-white/10">
          <div className="w-[42px] h-[42px] rounded-full bg-gradient-to-br from-[var(--brass-light)] to-[var(--brass)] flex items-center justify-center font-bold text-[15px] shrink-0">
            {seller.name.charAt(0)}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-[13.5px] truncate">{seller.name}</div>
            <div className="text-[11px] text-[var(--brass-light)] font-semibold mt-0.5">{localizeCountry(seller.country, lang)}</div>
          </div>
        </div>
        <nav className="flex-1 px-3 py-3.5 flex flex-col gap-0.5 overflow-y-auto">
          {([
            { id: "home" as Tab, label: t("dashboard") },
            { id: "requests" as Tab, label: t("buyerRequests"), badge: openCount },
            { id: "offers" as Tab, label: t("myOffers") },
            {
              id: "cars" as Tab,
              label: t("myCars"),
            },
            { id: "profile" as Tab, label: t("account") },
            { id: "contact" as Tab, label: t("contactFreezzle") },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13.5px] font-semibold transition-colors ${
                tab === item.id || (tab === "detail" && item.id === "requests") || (tab === "propose" && item.id === "requests") || (tab === "add" && item.id === "cars")
                  ? "bg-white/12 text-white"
                  : "text-[#b0b5bc] hover:bg-white/6 hover:text-white"
              }`}
            >
              <span className="flex-1 text-start">{item.label}</span>
              {"badge" in item && item.badge > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--red-text)] text-[10px] font-bold flex items-center justify-center">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="px-3 py-4 border-t border-white/10 space-y-2">
          <div className="px-2"><LangSwitcher dark /></div>
          <button type="button" onClick={logout} className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13.5px] font-semibold text-[#e39a90] hover:bg-red-500/10">
            {t("logout")}
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1 flex flex-col min-h-[100dvh]">
        <div className="bg-[var(--card)] border-b border-[var(--line)] px-4 md:px-7 py-3.5 flex items-center gap-3 sticky top-0 z-20">
          <div className="min-w-0">
            <h1 className="font-bold text-[var(--text)] text-[17px] md:text-[19px] truncate">
              {tabTitle[tab]?.[0] || t("panel")}
            </h1>
            {tabTitle[tab]?.[1] ? (
              <p className="text-[12px] text-[var(--muted)] mt-0.5 font-medium truncate hidden sm:block">{tabTitle[tab][1]}</p>
            ) : null}
          </div>
          <div className="ms-auto flex items-center gap-2 shrink-0">
            <button type="button" onClick={() => setTab("add")} className="bg-[var(--green)] text-white px-3.5 py-2.5 rounded-lg text-[13px] font-semibold hover:bg-[var(--green-light)] flex items-center gap-1">
              <span className="text-lg leading-none">+</span>
              <span className="hidden sm:inline">{t("newListing")}</span>
            </button>
            <div className="md:hidden"><LangSwitcher /></div>
          </div>
        </div>

        <main className="flex-1 max-w-[800px] w-full mx-auto px-4 md:px-7 py-5 pb-28 md:pb-8">

        {/* HOME */}
        {/* اعلان حذف آگهی توسط ادمین */}
        {seller &&
          (tab === "home" || tab === "cars") &&
          (() => {
            void adminDelTick;
            const notices = loadAdminDeleted().filter(
              (n) => n.sellerId === seller.id && !n.dismissed
            );
            if (notices.length === 0) return null;
            return (
              <div className="mb-4 space-y-2">
                {notices.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-[var(--red-text)]"
                  >
                    <p className="leading-6">
                      {lang === "fa"
                        ? `آگهی «${n.title}» توسط ادمین حذف شد.`
                        : lang === "ar"
                          ? `تم حذف إعلانك «${n.title}» بواسطة المشرف.`
                          : `Your listing "${n.title}" was deleted by admin.`}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        dismissAdminDeleted(n.id);
                        setAdminDelTick((x) => x + 1);
                      }}
                      className="shrink-0 rounded-lg bg-white px-3 py-1 text-[12px] font-bold"
                    >
                      {lang === "fa" ? "متوجه شدم" : lang === "ar" ? "حسناً" : "OK"}
                    </button>
                  </div>
                ))}
              </div>
            );
          })()}

        {tab === "home" && (
          <div className="space-y-4">
            <div>
              <h1 className="font-extrabold text-[20px]">{t("hello")}{lang === "en" ? "," : "،"} {seller.name}</h1>
              <p className="text-[13px] text-[var(--muted)] mt-0.5">
                {seller.city ? `${seller.city} · ` : ""}{localizeCountry(seller.country, lang)}
              </p>
              <p className="text-[13px] text-[var(--muted)] mt-2 leading-6">{t("homeHint")}</p>
            </div>
            <button
              type="button"
              onClick={() => { markAllNotifsRead(seller.id); setUnread(0); setTab("requests"); }}
              className="w-full text-start bg-white border-2 border-[var(--green)]/30 hover:border-[var(--green)] rounded-2xl px-5 py-5 flex items-center gap-4 shadow-sm"
            >
              <div className="w-12 h-12 rounded-xl bg-[var(--green)] text-white flex items-center justify-center text-[20px] shrink-0">📋</div>
              <div className="flex-1 min-w-0">
                <div className="font-extrabold text-[15.5px]">{t("buyerRequests")}</div>
                <div className="text-[12.5px] text-[var(--muted)] mt-0.5">{t("buyerRequestsDesc")}</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setTab("offers")}
              className="w-full text-start bg-white border-2 border-[var(--green)]/20 hover:border-[var(--green)] rounded-2xl px-5 py-5 flex items-center gap-4 shadow-sm"
            >
              <div className="w-12 h-12 rounded-xl bg-[var(--ink)] text-white flex items-center justify-center text-[20px] shrink-0">💼</div>
              <div className="flex-1 min-w-0">
                <div className="font-extrabold text-[15.5px]">{t("myOffers")}</div>
                <div className="text-[12.5px] text-[var(--muted)] mt-0.5">
                  {(() => {
                    const n = requests.reduce(
                      (c, d) =>
                        c +
                        d.responses.filter(
                          (r) => r.sellerId === seller.id && r.action === "found"
                        ).length,
                      0
                    );
                    return n > 0
                      ? lang === "fa"
                        ? `${toFa(n)} پیشنهاد`
                        : lang === "ar"
                          ? `${n} عروض`
                          : `${n} offers`
                      : t("myOffersEmpty");
                  })()}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setTab("cars")}
              className="w-full text-start bg-white border-2 border-[var(--brass)]/35 hover:border-[var(--brass)] rounded-2xl px-5 py-5 flex items-center gap-4 shadow-sm"
            >
              <div className="w-12 h-12 rounded-xl bg-[var(--brass)] text-[var(--ink)] flex items-center justify-center text-[20px] shrink-0">🚗</div>
              <div className="flex-1 min-w-0">
                <div className="font-extrabold text-[15.5px]">{t("myCars")}</div>
                <div className="text-[12.5px] text-[var(--muted)] mt-0.5">
                  {cars.length > 0 ? String(cars.length) : t("noCars")}
                </div>
              </div>
            </button>
            <button type="button" onClick={() => setTab("add")} className="w-full font-bold text-[14.5px] py-3.5 rounded-xl bg-[var(--ink)] text-white">
              + {t("addCar")}
            </button>

            {/* پشتیبانی واتساپ فری‌زل */}
            <a
              href={waUrl(
                FREEZZLE_WA,
                lang === "en"
                  ? `Hello Freezzle, I am Gulf seller ${seller.name} (${localizeCountry(seller.country, "en")}).`
                  : lang === "ar"
                    ? `مرحباً فريزل، أنا البائع ${seller.name} (${localizeCountry(seller.country, "ar")}).`
                    : `سلام فری‌زل، من فروشنده ${seller.name} از ${seller.country} هستم.`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full font-semibold text-[13px] py-2.5 rounded-xl border border-[var(--green)]/40 text-[var(--green-text)] bg-[var(--green-pale)]/50"
            >
              💬 {t("supportWa")}
            </a>
          </div>
        )}

        {/* REQUESTS LIST */}
        {tab === "requests" && (
          <div className="space-y-4">
            <GulfRequestCards
              seller={seller}
              requests={marketRequests}
              lang={lang}
              privateNote={t("privateNote")}
              onRefresh={() => refresh(seller)}
              onProposeFull={(d) => {
                setActive(d);
                setTab("propose");
              }}
              coordWaUrl={(d) =>
                waUrl(FREEZZLE_WA, demandCoordWhatsAppText(lang, d, seller.name))
              }
              shareDemandWaUrl={(d) =>
                `https://wa.me/?text=${encodeURIComponent(
                  demandShareToSellerWhatsAppText(lang, d)
                )}`
              }
              foundCarWaUrl={(d, car) =>
                waUrl(
                  FREEZZLE_WA,
                  foundCarWhatsAppText(
                    lang,
                    d,
                    car,
                    seller.name,
                    seller.whatsapp
                  )
                )
              }
              labels={{
                shareToMyWa: t("shareToMyWa"),
                sendCarWa: t("sendCarWa"),
                sendCarWaHint: t("sendCarWaHint"),
                waAfterOffer: t("waAfterOffer"),
              }}
            />
          </div>
        )}

        {/* REQUEST DETAIL */}
        {tab === "detail" && active && (
          <div>
            <button
              type="button"
              onClick={() =>
                setTab(active.visibility === "seller" ? "cars" : "requests")
              }
              className="text-[13px] text-[var(--muted)] mb-4"
            >
              {t("back")}
            </button>

            <GulfDemandInfo
              d={active}
              lang={lang}
              coordHref={waUrl(FREEZZLE_WA, demandCoordWhatsAppText(lang, active, seller?.name))}
              shareHref={`https://wa.me/?text=${encodeURIComponent(
                demandShareToSellerWhatsAppText(lang, active)
              )}`}
            />

            {myResponses.length > 0 && (
              <div className="mb-4 rounded-2xl p-4 border border-[var(--line)] bg-white space-y-3">
                <p className="text-[12px] font-semibold text-[var(--muted)]">
                  {t("yourStatus")}
                  {myFoundList.length > 0
                    ? ` · ${myFoundList.length} ${lang === "fa" ? "ماشین" : lang === "ar" ? "سيارة" : "car(s)"}`
                    : ""}
                </p>
                {myResponses.map((r) => (
                  <div
                    key={r.id}
                    className={`rounded-xl p-3 border ${
                      r.action === "searching"
                        ? "bg-amber-50 border-amber-400/50"
                        : "bg-[var(--green-pale)] border-[var(--green)]/30"
                    }`}
                  >
                    <p
                      className={`text-[13px] font-bold ${
                        r.action === "searching" ? "text-amber-900" : "text-[var(--green-text)]"
                      }`}
                    >
                      {r.action === "found" ? t("statusFound") : t("statusSearching")}
                    </p>
                    {r.message && (
                      <p className="text-[13px] mt-1 leading-6">{r.message}</p>
                    )}
                    {r.foundCar && (
                      <p className="text-[12px] text-[var(--muted)] mt-1">
                        {localizeBrand(r.foundCar.brand, lang)} {r.foundCar.model}
                        {r.foundCar.year ? ` · ${r.foundCar.year}` : ""} ·{" "}
                        {lang === "fa"
                          ? toFaGrouped(r.foundCar.priceAed)
                          : r.foundCar.priceAed.toLocaleString()}{" "}
                        {t("aed")}
                        {r.foundCar.city ? ` · ${r.foundCar.city}` : ""}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {active.status === "open" && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setTab("propose")}
                  className="h-12 rounded-xl bg-[var(--ink)] text-[14px] font-bold text-white hover:opacity-90"
                >
                  {myFoundList.length > 0 ? t("sendProposal") + " +" : t("sendProposal")}
                </button>
                {myResponses.some((r) => r.action === "searching") ? (
                  <p className="flex h-12 items-center justify-center rounded-xl bg-amber-50 text-[13.5px] font-bold text-amber-800">
                    🔍 {t("statusSearching")}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      respondSearching(active.id, seller, "");
                      refresh(seller);
                      const u = getAllDemands().find((x) => x.id === active.id);
                      if (u) setActive(u);
                    }}
                    className="h-12 rounded-xl border-2 border-[var(--line)] bg-white text-[14px] font-bold text-[var(--text)] hover:border-amber-400/70"
                  >
                    🔍 {t("searching")}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* پیشنهادهای من */}
        {tab === "offers" && (
          <GulfOffers
            seller={seller}
            requests={requests}
            lang={lang}
            onOpen={(d) => {
              setActive(d);
              setTab("detail");
            }}
            onBrowse={() => setTab("requests")}
          />
        )}

        {/* CARS */}
        {tab === "cars" && (
          <div>
            <button type="button" onClick={() => setTab("home")} className="text-[13px] text-[var(--muted)] mb-4">{t("back")}</button>
            <div className="flex items-center justify-between mb-5">
              <h1 className="font-extrabold text-[19px]">{t("myCars")}</h1>
              <button type="button" onClick={() => setTab("add")} className="font-bold text-[13px] px-4 py-2 rounded-xl bg-[var(--ink)] text-white">+ {t("addCar")}</button>
            </div>

            <h2 className="mb-3 text-[15px] font-extrabold text-[var(--text)]">
              {lang === "fa"
                ? "لیست آگهی‌ها"
                : lang === "ar"
                  ? "قائمة الإعلانات"
                  : "Your listings"}
            </h2>
            {cars.length === 0 ? (
              <div className="bg-white border border-dashed border-[var(--line)] rounded-2xl py-12 text-center text-[14px] text-[var(--muted)]">{t("noCars")}</div>
            ) : (
              <div className="space-y-3">
                {cars.map((item) => {
                  const AED_TO_TOMAN = 53_000;
                  const USD_TO_TOMAN = 195_000;
                  const priceToman =
                    item.currency === "USD" && item.priceUsd
                      ? Math.round(item.priceUsd * USD_TO_TOMAN)
                      : Math.round(item.priceAed * AED_TO_TOMAN);
                  const foreignLabel =
                    item.currency === "USD" && item.priceUsd
                      ? lang === "fa"
                        ? `${toFaGrouped(item.priceUsd)} دلار`
                        : `${item.priceUsd.toLocaleString("en-US")} USD`
                      : lang === "fa"
                        ? `${toFaGrouped(item.priceAed)} درهم`
                        : `${item.priceAed.toLocaleString("en-US")} AED`;
                  const statusCls =
                    item.status === "approved"
                      ? "bg-[var(--green)] text-white"
                      : item.status === "rejected"
                        ? "bg-red-500 text-white"
                        : item.status === "sold"
                          ? "bg-[var(--muted)] text-white"
                          : "bg-[var(--brass)] text-white";
                  return (
                    <article
                      key={item.id}
                      className="bg-white border border-[var(--line)] rounded-2xl overflow-hidden shadow-sm"
                    >
                      {/* در RTL عکس سمت راست (اولین عنصر)، در LTR سمت چپ */}
                      <div className="flex flex-col sm:flex-row">
                        <div className="relative h-44 w-full shrink-0 bg-[var(--paper)] sm:h-auto sm:w-[160px] sm:self-stretch">
                          {item.images[0] ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.images[0]}
                              alt=""
                              className="absolute inset-0 h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full min-h-[120px] items-center justify-center text-[32px]">
                              🚗
                            </div>
                          )}
                          <span
                            className={`absolute top-2 end-2 rounded-lg px-2 py-0.5 text-[10px] font-bold ${statusCls}`}
                          >
                            {t(item.status)}
                          </span>
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col gap-2 p-3.5 sm:p-4">
                          <div>
                            <h2 className="text-[15px] font-extrabold text-[var(--text)] leading-snug">
                              {localizeBrand(item.brand, lang)} {item.model}
                              {item.trim ? ` ${item.trim}` : ""}
                            </h2>
                            {item.bodyCondition || item.body ? (
                              <p className="mt-0.5 text-[12.5px] text-[var(--muted)] truncate">
                                {localizeVal(item.bodyCondition || item.body || "", lang)}
                              </p>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[var(--muted)]">
                            <span className="inline-flex items-center gap-1">
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70" aria-hidden>
                                <rect x="3" y="4" width="18" height="18" rx="2" />
                                <path d="M16 2v4M8 2v4M3 10h18" />
                              </svg>
                              {lang === "fa" ? toFa(item.year) : item.year}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70" aria-hidden>
                                <circle cx="12" cy="12" r="9" />
                                <path d="M12 7v5l3 2" />
                              </svg>
                              {lang === "fa"
                                ? (item.km === 0 ? "صفر کیلومتر" : `${toFaGrouped(item.km || 0)} کیلومتر`)
                                : item.km === 0
                                  ? "Zero km"
                                  : `${(item.km || 0).toLocaleString()} km`}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70" aria-hidden>
                                <path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11z" />
                                <circle cx="12" cy="10" r="2.5" />
                              </svg>
                              {item.regional && item.regional.trim()
                                ? localizeVal(item.regional.trim(), lang)
                                : [item.city, localizeCountry(item.country, lang)].filter(Boolean).join(lang === "fa" ? "، " : ", ") ||
                                  (lang === "fa"
                                    ? "سفارش خلیج"
                                    : lang === "ar"
                                      ? "طلب الخليج"
                                      : "Gulf order")}
                            </span>
                          </div>

                          <div className="mt-auto flex flex-wrap items-end justify-between gap-3 border-t border-[var(--line)]/70 pt-2.5">
                            <div>
                              <div className="flex items-baseline gap-1.5">
                                <span className="text-[17px] font-extrabold tabular-nums text-[var(--text)]">
                                  {lang === "fa"
                                    ? toFaGrouped(priceToman)
                                    : priceToman.toLocaleString("en-US")}
                                </span>
                                <span className="text-[12px] font-medium text-[var(--muted)]">
                                  {lang === "fa" ? "تومان" : "Toman"}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[12px] font-semibold text-[var(--muted)]">
                                ({foreignLabel})
                              </p>
                            </div>
                            <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:flex-wrap">
                              {(() => {
                                const unreadMsg = countUnreadListingMessages(
                                  item.id,
                                  seller.id
                                );
                                // listingMsgTick برای رفرش شمارنده
                                void listingMsgTick;
                                return (
                                  <button
                                    type="button"
                                    onClick={() => openListingChat(item)}
                                    className="relative rounded-lg border border-[var(--line)] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[var(--text)] hover:bg-[var(--paper)]"
                                  >
                                    {t("messages")}
                                    {unreadMsg > 0 && (
                                      <span className="ms-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[var(--red-text)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                        {lang === "fa"
                                          ? `${toFa(unreadMsg)} ${t("newMessages")}`
                                          : `${unreadMsg} ${t("newMessages")}`}
                                      </span>
                                    )}
                                  </button>
                                );
                              })()}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingListing(item);
                                  setTab("edit");
                                }}
                                className="rounded-lg border border-[var(--line)] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[var(--text)] hover:bg-[var(--paper)]"
                              >
                                {t("edit")}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    confirm(
                                      lang === "fa"
                                        ? "این آگهی حذف شود؟"
                                        : lang === "ar"
                                          ? "حذف هذا الإعلان؟"
                                          : "Delete this listing?"
                                    )
                                  ) {
                                    deleteListing(item.id, seller.id);
                                    refresh(seller);
                                  }
                                }}
                                className="rounded-lg border border-[var(--line)] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[var(--red-text)] hover:bg-red-50"
                              >
                                {t("delete")}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ADD CAR — ویزارد شبیه ثبت آگهی اصلی */}
        {tab === "add" && seller && (
          <div>
            <button
              type="button"
              onClick={() => setTab("cars")}
              className="mb-4 text-[13px] text-[var(--muted)]"
            >
              {t("back")}
            </button>
            <h1 className="mb-4 text-[19px] font-extrabold">{t("addCar")}</h1>
            <GulfListingWizard
              seller={seller}
              lang={lang}
              onDone={() => {
                refresh(seller);
                setTab("cars");
              }}
              onCancel={() => setTab("cars")}
            />
          </div>
        )}

        {/* EDIT CAR */}
        {tab === "edit" && seller && editingListing && (
          <div>
            <button
              type="button"
              onClick={() => {
                setEditingListing(null);
                setTab("cars");
              }}
              className="mb-4 text-[13px] text-[var(--muted)]"
            >
              {t("back")}
            </button>
            <h1 className="mb-4 text-[19px] font-extrabold">{t("editCar")}</h1>
            <GulfListingWizard
              key={editingListing.id}
              seller={seller}
              lang={lang}
              editListing={editingListing}
              onDone={() => {
                setEditingListing(null);
                refresh(seller);
                setTab("cars");
              }}
              onCancel={() => {
                setEditingListing(null);
                setTab("cars");
              }}
            />
          </div>
        )}

        {/* ارسال پیشنهاد — ویزارد شبیه ثبت آگهی */}
        {tab === "propose" && seller && active && (
          <div>
            <button
              type="button"
              onClick={() => setTab("requests")}
              className="mb-4 text-[13px] text-[var(--muted)]"
            >
              {t("back")}
            </button>
            <h1 className="mb-4 text-[19px] font-extrabold">{t("sendProposal")}</h1>
            <GulfListingWizard
              key={active.id}
              seller={seller}
              lang={lang}
              mode="proposal"
              demand={active}
              onPropose={(payload, message) => {
                const res = respondFound(active.id, seller, payload, message);
                if (!res.ok) {
                  alert(t(res.error));
                  return;
                }
                refresh(seller);
              }}
              onDone={() => {
                refresh(seller);
                setTab("requests");
              }}
              onCancel={() => setTab("requests")}
            />
          </div>
        )}

        {tab === "notifications" && (
          <div>
            <h1 className="font-extrabold text-[19px] mb-4">{t("notifications")}</h1>
            {notifs.length === 0 ? (
              <div className="bg-white border border-dashed border-[var(--line)] rounded-2xl py-12 text-center text-[14px] text-[var(--muted)]">{t("noNotifs")}</div>
            ) : (
              <div className="space-y-2">
                {notifs.map((n) => (
                  <div key={n.id} className={`rounded-xl px-4 py-3.5 border ${n.read ? "bg-white border-[var(--line)]" : "bg-[var(--brass-pale)]/35 border-[var(--brass)]/30"}`}>
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-[13.5px]">{n.title}</p>
                      <span className="text-[11px] text-[var(--muted)] shrink-0">{timeAgo(n.createdAt, lang)}</span>
                    </div>
                    <p className="text-[12.5px] text-[var(--muted)] mt-0.5">{n.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "profile" && (
          <GulfProfile seller={seller} lang={lang} onLogout={logout} />
        )}

        {tab === "contact" && (
          <div>
            <h1 className="font-extrabold text-[19px] mb-2">{t("contactTitle")}</h1>
            <p className="text-[13px] text-[var(--muted)] leading-6 mb-5">{t("contactDesc")}</p>
            <a
              href={waUrl(
                FREEZZLE_WA,
                lang === "en"
                  ? `Hello Freezzle support${seller ? `, I am ${seller.name} (${localizeCountry(seller.country, "en")})` : ""}.`
                  : lang === "ar"
                    ? `مرحباً دعم فريزل${seller ? `، أنا ${seller.name} (${localizeCountry(seller.country, "ar")})` : ""}.`
                    : `سلام پشتیبانی فری‌زل${seller ? `، من ${seller.name} از ${seller.country} هستم` : ""}.`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full font-bold text-[15px] py-3.5 rounded-xl bg-[var(--green)] text-white hover:bg-[var(--green-light)]"
            >
              💬 {t("contactWhatsapp")}
            </a>
          </div>
        )}

        </main>

        <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--line)] bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_-8px_rgba(0,0,0,0.12)]">
          <div className="grid grid-cols-5">
            {([
              { id: "home" as Tab, label: t("home"), icon: "⌂" },
              { id: "requests" as Tab, label: t("requests"), icon: "📋", badge: openCount },
              { id: "offers" as Tab, label: t("navOffers"), icon: "💼" },
              { id: "cars" as Tab, label: t("cars"), icon: "📄" },
              { id: "profile" as Tab, label: t("account"), icon: "👤" },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                }}
                className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[10.5px] font-semibold leading-tight ${
                  tab === item.id || (tab === "detail" && item.id === "requests") || (tab === "propose" && item.id === "requests") || (tab === "add" && item.id === "cars") || (tab === "edit" && item.id === "cars")
                    ? "text-[var(--green)]"
                    : "text-[var(--muted)]"
                }`}
              >
                <span className="text-[18px] leading-none">{item.icon}</span>
                <span className="max-w-full truncate">{item.label}</span>
                {"badge" in item && item.badge > 0 && (
                  <span className="absolute top-1 start-1/2 ms-2 min-w-[16px] h-4 px-1 rounded-full bg-[var(--red-text)] text-white text-[9px] font-bold flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </nav>
      </div>

      {/* مودال پیام‌های آگهی با فری‌زل */}
      {listingChat && seller && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
          <div
            className="absolute inset-0"
            onClick={() => setListingChat(null)}
            aria-hidden
          />
          <div className="relative flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <div className="min-w-0 text-start">
                <p className="text-[14px] font-extrabold text-[var(--text)]">
                  {t("messages")}
                </p>
                <p className="truncate text-[12px] text-[var(--muted)]">
                  {localizeBrand(listingChat.brand, lang)} {listingChat.model}
                  {listingChat.year ? ` · ${listingChat.year}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setListingChat(null)}
                className="rounded-lg px-2 py-1 text-[18px] text-[var(--muted)] hover:bg-[var(--paper)]"
              >
                ×
              </button>
            </div>
            <p className="border-b border-[var(--line)] bg-[var(--paper)] px-4 py-2 text-[12px] text-[var(--muted)]">
              {t("chatWithAdmin")}
            </p>
            <div
              ref={listingChatListRef}
              className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3"
              style={{ minHeight: 220 }}
            >
              {listingChatMsgs.length === 0 ? (
                <p className="py-10 text-center text-[13px] text-[var(--muted)]">
                  {t("noListingMessages")}
                </p>
              ) : (
                listingChatMsgs.map((m) => {
                  const mine = m.from === "seller";
                  return (
                    <div
                      key={m.id}
                      className={`flex ${mine ? "justify-start" : "justify-end"}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-6 ${
                          mine
                            ? "bg-[var(--ink)] text-white"
                            : m.from === "system"
                              ? "border border-[var(--brass)]/30 bg-[var(--brass-pale)]/50 text-[var(--text)]"
                              : "border border-[var(--line)] bg-[var(--paper)] text-[var(--text)]"
                        }`}
                      >
                        {!mine && (
                          <p className="mb-0.5 text-[10px] font-bold text-[var(--brass)]">
                            {m.from === "system"
                              ? lang === "en" ? "Freezzle" : lang === "ar" ? "فريزل" : "فری‌زل"
                              : lang === "en" ? "Freezzle admin" : lang === "ar" ? "مشرف فريزل" : "ادمین فری‌زل"}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap">{m.text}</p>
                        <p
                          className={`mt-1 text-[10px] ${
                            mine ? "text-white/60" : "text-[var(--muted)]"
                          }`}
                        >
                          {timeAgo(m.createdAt, lang)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <form
              className="flex gap-2 border-t border-[var(--line)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
              onSubmit={(e) => {
                e.preventDefault();
                const text = listingChatInput.trim();
                if (!text || !seller || !listingChat) return;
                appendSellerListingMessage(listingChat.id, seller.id, text);
                setListingChatInput("");
                setListingChatMsgs(
                  getListingMessages(listingChat.id, seller.id)
                );
                setListingMsgTick((n) => n + 1);
              }}
            >
              <input
                value={listingChatInput}
                onChange={(e) => setListingChatInput(e.target.value)}
                placeholder={t("writeToFreezzle")}
                className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-[16px] sm:text-[13px] outline-none focus:border-[var(--green)]"
              />
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-[var(--ink)] px-4 py-2.5 text-[13px] font-bold text-white"
              >
                {t("send")}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
