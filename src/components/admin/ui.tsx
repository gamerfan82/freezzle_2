"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { pushBackEntry, registerBackHandler, silentBack } from "./adminBack";
import { Loader2, RefreshCw, X } from "lucide-react";

/** کارت استاندارد */
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}

/** دکمه اصلی */
export function Btn({
  children,
  onClick,
  variant = "primary",
  disabled,
  type = "button",
  className = "",
  size = "md",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "danger" | "outline" | "success";
  disabled?: boolean;
  type?: "button" | "submit";
  className?: string;
  size?: "sm" | "md";
}) {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition-opacity disabled:opacity-40";
  const sizes = size === "sm" ? "min-h-[34px] px-2.5 py-1.5 text-xs" : "min-h-[40px] px-3.5 py-2 text-sm";
  const variants = {
    primary: "bg-amber-500 text-slate-950 hover:opacity-90",
    ghost: "text-slate-500 hover:bg-slate-100 hover:text-slate-900",
    danger: "bg-rose-50 text-rose-700 hover:bg-rose-100",
    outline:
      "border border-slate-200 text-slate-700 hover:bg-slate-50",
    success: "bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${base} ${sizes} ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

/** اینپوت */
export function Input({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  className = "",
  dir,
}: {
  label?: string;
  value: string | number;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  className?: string;
  dir?: string;
}) {
  return (
    <div className={className}>
      {label && (
        <label className="mb-1.5 block text-xs font-medium text-slate-600">
          {label}
        </label>
      )}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        dir={dir}
        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
      />
    </div>
  );
}

/** تکست‌اریا */
export function TextArea({
  label,
  value,
  onChange,
  rows = 3,
  placeholder,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <div>
      {label && (
        <label className="mb-1.5 block text-xs font-medium text-slate-600">
          {label}
        </label>
      )}
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        placeholder={placeholder}
        className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
      />
    </div>
  );
}

/** سلکت */
export function Select({
  label,
  value,
  onChange,
  options,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div>
      {label && (
        <label className="mb-1.5 block text-xs font-medium text-slate-600">
          {label}
        </label>
      )}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** چک‌باکس */
export function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-slate-200 accent-amber-500"
      />
      {label}
    </label>
  );
}

/** بج وضعیت */
export function Badge({
  children,
  color = "gray",
}: {
  children: ReactNode;
  color?: "gray" | "gold" | "green" | "red" | "blue" | "orange";
}) {
  const map = {
    gray: "bg-slate-100 text-slate-600",
    gold: "bg-amber-50 text-amber-800",
    green: "bg-emerald-50 text-emerald-700",
    red: "bg-rose-50 text-rose-700",
    blue: "bg-blue-50 text-blue-700",
    orange: "bg-orange-50 text-orange-700",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${map[color]}`}
    >
      {children}
    </span>
  );
}

/** مودال */
export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Escape و دکمه Back گوشی مودال را می‌بندد
  useEffect(() => {
    if (!open) return;
    let popped = false;
    pushBackEntry();
    const unreg = registerBackHandler(() => {
      popped = true;
      onCloseRef.current();
      return true;
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      unreg();
      window.removeEventListener("keydown", onKey);
      if (!popped) silentBack();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm" onClick={onClose} />
      <div
        className={`relative z-10 max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-sm sm:max-h-[90dvh] sm:rounded-2xl sm:p-6 ${
          wide ? "max-w-2xl" : "max-w-md"
        }`}
      >
        <div className="mb-5 flex items-center justify-between">
          <h3 className="min-w-0 truncate text-base font-bold text-slate-900">{title}</h3>
          <button
            onClick={onClose}
            aria-label="بستن"
            className="-m-2 shrink-0 p-2 text-slate-500 hover:text-slate-900"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** حالت خالی */
export function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <p className="text-sm text-slate-500">{text}</p>
    </div>
  );
}

/** لودینگ کوچک */
export function Spinner() {
  return <Loader2 className="animate-spin text-slate-500" size={18} />;
}

/** هدر تب */
export function TabHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-bold text-slate-900 sm:text-lg">{title}</h2>
        {description && (
          <p className="mt-1 max-w-xl text-sm leading-6 text-slate-500">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex w-full flex-wrap gap-2 sm:w-auto">{actions}</div>}
    </div>
  );
}

/** جدول ساده */
export function Table({
  headers,
  children,
}: {
  headers: string[];
  children: ReactNode;
}) {
  return (
    <div className="-mx-4 overflow-x-auto rounded-none border-y border-slate-200 sm:mx-0 sm:rounded-2xl sm:border">
      <table className="w-full min-w-[600px] whitespace-nowrap text-sm sm:whitespace-normal">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-right">
            {headers.map((h) => (
              <th
                key={h}
                className="px-4 py-3 text-xs font-medium text-slate-500"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">{children}</tbody>
      </table>
    </div>
  );
}


/** دکمه بروزرسانی با بازخورد: چرخش آیکون و «بروزرسانی شد ✓» */
export function RefreshBtn({
  onRefresh,
  label = "بروزرسانی",
}: {
  onRefresh: () => void | Promise<void>;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function run() {
    if (busy) return;
    setBusy(true);
    setDone(false);
    try {
      await onRefresh();
    } finally {
      // حداقل مدت چرخش تا کاربر ببیند اتفاقی افتاد
      setTimeout(() => {
        setBusy(false);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }, 400);
    }
  }

  return (
    <Btn variant="outline" onClick={run} disabled={busy}>
      <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
      {done ? "بروزرسانی شد ✓" : label}
    </Btn>
  );
}

/** با تغییر داده در تب دیگر مرورگر (مثلاً سایت) یا برگشتن به این تب، دوباره بخوان */
export function useAutoReload(fn: () => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const run = () => {
      if (document.visibilityState !== "hidden") ref.current();
    };
    window.addEventListener("storage", run);
    window.addEventListener("focus", run);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.removeEventListener("storage", run);
      window.removeEventListener("focus", run);
      document.removeEventListener("visibilitychange", run);
    };
  }, []);
}
