"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  sendBuyerMessage,
  getConversation,
  conversationIdFor,
  getBuyerKey,
  type ChatMsg,
} from "@/lib/panelStore";

export type ChatModalListing = {
  id: string;
  brand: string;
  model: string;
};

type UiMsg = {
  from: "me" | "seller";
  text: string;
  time?: string;
  status?: "sent" | "read";
};

type ChatModalProps = {
  open: boolean;
  onClose: () => void;
  listing: ChatModalListing;
};

function mapStoreMessages(messages: ChatMsg[]): UiMsg[] {
  // who: "in" = خریدار ، "out" = فروشنده
  // در صفحه آگهی، کاربر فعلی خریدار است → پیام خودش = me
  return messages.map((m) => ({
    from: m.who === "in" ? ("me" as const) : ("seller" as const),
    text: m.text,
    time: m.time,
    status: m.status === "read" ? ("read" as const) : ("sent" as const),
  }));
}

function currentConversationId(listingId: string): string {
  const phone = getBuyerKey() || "guest";
  return conversationIdFor(listingId, phone);
}

export default function ChatModal({ open, onClose, listing }: ChatModalProps) {
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<UiMsg[]>([]);
  const chatListRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollChatToBottom = useCallback(() => {
    const el = chatListRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, []);

  // بارگذاری تاریخچه وقتی مودال باز می‌شود
  useEffect(() => {
    if (!open) return;
    try {
      const conv = getConversation(currentConversationId(listing.id));
      if (conv?.messages?.length) {
        setChatMessages(mapStoreMessages(conv.messages));
      } else {
        setChatMessages([]);
      }
    } catch {
      setChatMessages([]);
    }
    setChatInput("");
    // فوکوس روی ورودی بعد از باز شدن
    const t = window.setTimeout(() => inputRef.current?.focus(), 120);
    return () => window.clearTimeout(t);
  }, [open, listing.id]);

  // اسکرول به آخرین پیام
  useEffect(() => {
    if (!open) return;
    scrollChatToBottom();
  }, [chatMessages, open, scrollChatToBottom]);

  // قفل اسکرول صفحه وقتی مودال باز است
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // بستن با Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const sendChat = useCallback(() => {
    const t = chatInput.trim();
    if (!t) return;

    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    setChatMessages((prev) => [
      ...prev,
      { from: "me", text: t, status: "sent", time: timeStr },
    ]);
    setChatInput("");

    const sellerName = `فروشنده ${listing.brand}`;
    const carLabel = `${listing.brand} ${listing.model}`;
    sendBuyerMessage(listing.id, carLabel, sellerName, t);
  }, [chatInput, listing.id, listing.brand, listing.model]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/50 flex items-center justify-center p-4 overscroll-none"
      style={{ overscrollBehavior: "none" }}
      onClick={onClose}
      onWheel={(e) => e.preventDefault()}
      onTouchMove={(e) => e.preventDefault()}
      role="dialog"
      aria-modal="true"
      aria-label="گفتگو با فروشنده"
    >
      <div
        className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-xl flex flex-col h-[min(70vh,520px)] max-h-[70vh] min-h-0"
        onClick={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
      >
        {/* هدر */}
        <div className="bg-[var(--ink)] text-white px-5 py-4 flex items-center justify-center shrink-0 relative">
          <div className="font-bold text-[15px] truncate text-center px-10">
            فروشنده · {listing.brand} {listing.model}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-white text-2xl opacity-70 hover:opacity-100 leading-none"
            aria-label="بستن"
          >
            ×
          </button>
        </div>

        {/* لیست پیام‌ها */}
        <div
          ref={chatListRef}
          className={`flex-1 overflow-y-auto overscroll-contain p-4 min-h-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden ${
            chatMessages.length === 0 ? "flex items-center justify-center" : "space-y-3"
          }`}
          style={{
            backgroundColor: "#eef8f4",
            backgroundImage: "radial-gradient(circle, #c5e0d4 1px, transparent 1px)",
            backgroundSize: "14px 14px",
            overscrollBehavior: "contain",
          }}
        >
          {chatMessages.length === 0 && (
            <p className="text-center text-[13px] text-[var(--muted)] px-4">
              پیام خود را بنویسید تا گفتگو شروع شود
            </p>
          )}
          {chatMessages.map((m, i) => (
            <div
              key={i}
              className={`flex ${m.from === "me" ? "justify-start" : "justify-end"}`}
            >
              <div
                className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed ${
                  m.from === "me"
                    ? "bg-[var(--green)] text-white rounded-br-md"
                    : "bg-white border border-[var(--line)] text-[var(--text)] rounded-bl-md"
                }`}
              >
                <span className="whitespace-pre-wrap break-words">{m.text}</span>
                <span
                  className={`inline-flex items-center gap-1 ms-1.5 align-bottom text-[10px] ${
                    m.from === "me" ? "text-white/75" : "text-[var(--muted)]"
                  }`}
                >
                  {m.time && <span>{m.time}</span>}
                  {m.from === "me" && (
                    <span
                      className="inline-flex items-center"
                      title={m.status === "read" ? "دیده شده" : "ارسال شد"}
                    >
                      <svg
                        width="16"
                        height="11"
                        viewBox="0 0 16 11"
                        fill="none"
                        className="opacity-90"
                      >
                        <path
                          d="M1 5.5L4.5 9L11 1.5"
                          stroke={
                            m.status === "read" ? "#b7e4d8" : "rgba(255,255,255,0.85)"
                          }
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      {m.status === "read" && (
                        <svg
                          width="16"
                          height="11"
                          viewBox="0 0 16 11"
                          fill="none"
                          className="-ms-2.5"
                        >
                          <path
                            d="M1 5.5L4.5 9L11 1.5"
                            stroke="#b7e4d8"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </span>
                  )}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* ورودی پیام */}
        <div className="p-3 border-t border-[var(--line)] flex gap-2 bg-white shrink-0">
          <button
            type="button"
            onClick={sendChat}
            disabled={!chatInput.trim()}
            className="px-4 py-2.5 rounded-xl bg-[var(--green)] text-white text-[13.5px] font-bold hover:bg-[var(--green-light)] shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            ارسال
          </button>
          <input
            ref={inputRef}
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendChat();
              }
            }}
            placeholder="پیام خود را بنویسید..."
            className="flex-1 border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-[13.5px] outline-none focus:border-[var(--green)]"
            autoComplete="off"
          />
        </div>
      </div>
    </div>
  );
}

/** آیا چت داخل‌سایت برای این آگهی فعال است؟ (پیش‌فرض: فعال) */
export function isChatEnabled(listing: {
  id?: string;
  chatEnabled?: boolean;
  /** @deprecated سازگاری با آگهی‌های قدیمی */
  whatsapp?: boolean;
}): boolean {
  if (listing.chatEnabled === false || listing.whatsapp === false) return false;
  if (typeof window === "undefined") return true;
  if (!listing.id || !String(listing.id).startsWith("my-")) return true;
  // جستجو در همه scopeهای localStorage (کلید قدیمی + __u_ + __dealer_)
  try {
    const targetId = String(listing.id);
    const prefix = "freezzle_my_listings";
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key !== prefix && !key.startsWith(prefix + "__")) continue;
      try {
        const list = JSON.parse(localStorage.getItem(key) || "[]") as Array<{
          id?: string;
          chatEnabled?: boolean;
          whatsapp?: boolean;
        }>;
        if (!Array.isArray(list)) continue;
        const found = list.find((l) => l && String(l.id) === targetId);
        if (found) {
          if (found.chatEnabled === false || found.whatsapp === false) {
            return false;
          }
          return true;
        }
      } catch {
        /* ignore one key */
      }
    }
  } catch {
    /* ignore */
  }
  return true;
}
