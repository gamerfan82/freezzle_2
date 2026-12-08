/**
 * مدیریت دکمه «بازگشت» مرورگر/گوشی در پنل ادمین.
 * پنل با state جابه‌جا می‌شود، نه URL؛ این فایل باعث می‌شود Back سخت‌افزاری
 * مودال/منو/زیرمسیر را ببندد، نه کل صفحه را ترک کند.
 */
type Handler = () => boolean; // true = بازگشت را مصرف کردم

const handlers: Handler[] = [];
let ignore = 0;

export function registerBackHandler(h: Handler): () => void {
  handlers.push(h);
  return () => {
    const i = handlers.lastIndexOf(h);
    if (i >= 0) handlers.splice(i, 1);
  };
}

export function runBackHandlers(): boolean {
  for (let i = handlers.length - 1; i >= 0; i--) {
    if (handlers[i]()) return true;
  }
  return false;
}

export function pushBackEntry() {
  if (typeof window !== "undefined") window.history.pushState({ adminBack: true }, "");
}

/** بازگشت بی‌صدا: یک entry را برمی‌دارد بدون اینکه handlerها اجرا شوند */
export function silentBack() {
  if (typeof window === "undefined") return;
  ignore++;
  window.history.back();
}

export function consumeIgnoredPop(): boolean {
  if (ignore > 0) {
    ignore--;
    return true;
  }
  return false;
}
