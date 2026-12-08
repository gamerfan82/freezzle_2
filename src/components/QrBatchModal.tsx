"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MyListing } from "@/lib/panelStore";
import QrPosterModal from "@/components/QrPosterModal";

export type QrBatchModalProps = {
  open: boolean;
  onClose: () => void;
  listings: MyListing[];
  exhibitionName: string;
  exhibitionNameLatin?: string;
  dealerUsername: string;
};

const toFa = (n: string | number) =>
  String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

export default function QrBatchModal({
  open,
  onClose,
  listings,
  exhibitionName,
  exhibitionNameLatin,
  dealerUsername,
}: QrBatchModalProps) {
  const active = useMemo(
    () => listings.filter((l) => l.status === "active"),
    [listings]
  );

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [singlePrint, setSinglePrint] = useState<MyListing | null>(null);
  /** آگهی‌هایی که باید با همان پوستر تکی رندر شوند برای پرینت گروهی */
  const [batchList, setBatchList] = useState<MyListing[]>([]);
  const [printing, setPrinting] = useState(false);
  const readyIds = useRef<Set<string>>(new Set());
  const printStarted = useRef(false);

  useEffect(() => {
    if (!open) {
      setSinglePrint(null);
      setBatchList([]);
      setPrinting(false);
      readyIds.current = new Set();
      printStarted.current = false;
      return;
    }
    setSelected(new Set(active.map((l) => l.id)));
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (singlePrint) setSinglePrint(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, singlePrint]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const allSelected =
    active.length > 0 && active.every((l) => selected.has(l.id));
  const someSelected = selected.size > 0;
  const selectedList = active.filter((l) => selected.has(l.id));

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(active.map((l) => l.id)));
  };

  /**
   * دقیقاً همان منطق handlePrint در QrPosterModal
   * فقط برای چند پوستر پشت‌سرهم در یک iframe
   */
  const runBatchPrint = useCallback(async () => {
    if (printStarted.current) return;
    printStarted.current = true;

    const sheets = Array.from(
      document.querySelectorAll<HTMLElement>("[data-poster-sheet='1']")
    );
    if (sheets.length === 0) {
      setPrinting(false);
      setBatchList([]);
      printStarted.current = false;
      return;
    }

    // صبر تا QRهای داخل شیت‌ها واقعاً لود شده باشند (naturalWidth > 0)
    const waitImgs = async (root: HTMLElement, ms = 3000) => {
      const imgs = Array.from(root.querySelectorAll("img"));
      const start = Date.now();
      while (Date.now() - start < ms) {
        const pending = imgs.filter(
          (img) => !img.complete || (img.naturalWidth === 0 && !!img.src)
        );
        if (pending.length === 0) return;
        await new Promise((r) => setTimeout(r, 120));
      }
    };
    await Promise.all(sheets.map((s) => waitImgs(s, 3500)));

    // همان اعداد پوستر تکی
    const printableW = 700;
    const printableH = 1000;

    const pages: string[] = [];

    for (const sheet of sheets) {
      const designW = sheet.offsetWidth || 380;
      const designH = sheet.offsetHeight || 520;
      const scale = Math.min(printableW / designW, printableH / designH);
      const outW = Math.round(designW * scale);
      const outH = Math.round(designH * scale);

      const clone = sheet.cloneNode(true) as HTMLElement;
      clone.removeAttribute("id");
      clone.removeAttribute("data-poster-sheet");
      clone.style.cssText = sheet.style.cssText;
      clone.style.width = `${designW}px`;
      clone.style.maxWidth = "none";
      clone.style.height = "auto";
      clone.style.margin = "0";
      clone.style.boxShadow = "none";
      clone.style.position = "absolute";
      clone.style.left = "0";
      clone.style.top = "0";
      clone.style.transform = `scale(${scale})`;
      clone.style.transformOrigin = "top left";

      // کپی src واقعی تصاویر (data-URL) تا در iframe خالی نماند
      const srcImgs = sheet.querySelectorAll("img");
      const dstImgs = clone.querySelectorAll("img");
      srcImgs.forEach((src, i) => {
        const dst = dstImgs[i] as HTMLImageElement | undefined;
        if (!dst) return;
        const url = (src as HTMLImageElement).currentSrc || (src as HTMLImageElement).src;
        if (url) dst.setAttribute("src", url);
      });

      pages.push(
        `<div class="page" style="width:100%;display:flex;align-items:center;justify-content:center;page-break-after:always;page-break-inside:avoid;break-after:page;break-inside:avoid;">
  <div style="position:relative;width:${outW}px;height:${outH}px;overflow:hidden;margin:0;padding:0;">
    ${clone.outerHTML}
  </div>
</div>`
      );
    }

    // آخرین صفحه page-break نداشته باشد
    if (pages.length > 0) {
      pages[pages.length - 1] = pages[pages.length - 1]
        .replace("page-break-after:always", "page-break-after:auto")
        .replace("break-after:page", "break-after:auto");
    }

    const html = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8"/>
<title>پوستر QR</title>
<style>
  @page { size: A4 portrait; margin: 8mm; }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    color-adjust: exact !important;
  }
  html, body {
    margin: 0 !important;
    padding: 0 !important;
    background: #fff !important;
  }
  .page:last-child {
    page-break-after: auto !important;
    break-after: auto !important;
  }
</style>
</head>
<body>
${pages.join("\n")}
</body>
</html>`;

    const iframe = document.createElement("iframe");
    iframe.setAttribute("title", "batch-print-exact");
    iframe.style.cssText =
      "position:fixed;inset:0;width:100%;height:100%;border:0;opacity:0;pointer-events:none;z-index:-1;";
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      setPrinting(false);
      setBatchList([]);
      printStarted.current = false;
      return;
    }

    // کپی فونت‌های صفحه اصلی
    let fontLinks = "";
    try {
      document.querySelectorAll('link[rel="stylesheet"]').forEach((l) => {
        const href = (l as HTMLLinkElement).href;
        if (href) fontLinks += `<link rel="stylesheet" href="${href}">`;
      });
    } catch {
      /* ignore */
    }

    doc.open();
    doc.write(html.replace("</head>", `${fontLinks}</head>`));
    doc.close();

    const cleanup = () => {
      try {
        iframe.remove();
      } catch {
        /* ignore */
      }
      setPrinting(false);
      setBatchList([]);
      readyIds.current = new Set();
      printStarted.current = false;
    };

    const doPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.print();
      }
      window.setTimeout(cleanup, 1500);
    };

    // صبر تا تصاویر iframe (به‌خصوص QR) واقعاً آماده شوند
    const imgs = Array.from(doc.images || []);
    const waitReady = async () => {
      const start = Date.now();
      while (Date.now() - start < 5000) {
        const pending = imgs.filter(
          (img) => !img.complete || (img.naturalWidth === 0 && !!img.src)
        );
        if (pending.length === 0) return;
        await new Promise((r) => setTimeout(r, 150));
      }
    };
    await waitReady();
    // یک فریم اضافه برای paint
    await new Promise((r) => requestAnimationFrame(() => r(undefined)));
    doPrint();
  }, []);

  const handleSheetReady = useCallback(
    (listingId: string) => {
      readyIds.current.add(listingId);
      if (
        batchList.length > 0 &&
        readyIds.current.size >= batchList.length &&
        !printStarted.current
      ) {
        // صبر کوتاه برای layout
        window.setTimeout(() => { void runBatchPrint(); }, 300);
      }
    },
    [batchList.length, runBatchPrint]
  );

  const handlePrintSelected = () => {
    if (selectedList.length === 0) return;
    if (selectedList.length === 1) {
      setSinglePrint(selectedList[0]);
      return;
    }
    readyIds.current = new Set();
    printStarted.current = false;
    setPrinting(true);
    setBatchList(selectedList);
  };

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-[100] bg-black/55 flex items-center justify-center p-3 sm:p-6 print:hidden"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="انتخاب آگهی برای پوستر QR"
      >
        <div
          className="relative w-full max-w-[520px] max-h-[90vh] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          onClick={(e) => e.stopPropagation()}
          dir="rtl"
        >
          <div className="px-5 pt-5 pb-3 border-b border-[var(--line)] shrink-0">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-bold text-[var(--text)]">
                  پوستر QR آگهی‌ها
                </h2>
                <p className="text-[12.5px] text-[var(--muted)] mt-1 leading-relaxed">
                  آگهی‌های فعال را انتخاب کنید و پرینت بگیرید
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-xl border border-[var(--line)] text-[var(--muted)] hover:bg-[var(--paper)] flex items-center justify-center shrink-0"
                aria-label="بستن"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            {active.length > 0 && (
              <div className="mt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={toggleAll}
                  className="text-[12.5px] font-semibold text-[var(--brass)] hover:underline"
                >
                  {allSelected ? "لغو انتخاب همه" : "انتخاب همه"}
                </button>
                <span className="text-[12px] text-[var(--muted)]">
                  {toFa(selected.size)} از {toFa(active.length)} انتخاب‌شده
                </span>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-2 min-h-0 [scrollbar-width:none] [-ms-overflow-style:none]">
            {active.length === 0 ? (
              <div className="py-12 text-center text-[13.5px] text-[var(--muted)]">
                آگهی فعالی برای ساخت پوستر وجود ندارد
              </div>
            ) : (
              <ul className="space-y-1.5">
                {active.map((l) => {
                  const checked = selected.has(l.id);
                  const thumb =
                    Array.isArray(l.images) && l.images[0] ? l.images[0] : null;
                  const title = `${l.brand} ${l.model}`.trim();
                  return (
                    <li key={l.id}>
                      <div
                        className={`flex items-center gap-3 p-2.5 rounded-xl border transition-colors ${
                          checked
                            ? "border-[var(--brass)] bg-[var(--brass-pale)]/40"
                            : "border-[var(--line)] bg-white hover:bg-[var(--paper)]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggle(l.id)}
                          className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 ${
                            checked
                              ? "bg-[var(--brass)] border-[var(--brass)] text-white"
                              : "border-[var(--line)] bg-white"
                          }`}
                          aria-checked={checked}
                          role="checkbox"
                        >
                          {checked && (
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                              <path d="M20 6L9 17l-5-5" />
                            </svg>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => toggle(l.id)}
                          className="flex items-center gap-3 flex-1 min-w-0 text-start"
                        >
                          <div className="w-12 h-12 rounded-lg overflow-hidden bg-[var(--paper)] shrink-0 border border-[var(--line)]">
                            {thumb ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={thumb}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[10px] text-[var(--muted)]">
                                —
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-bold text-[var(--text)] truncate">
                              {title}
                            </div>
                            <div className="text-[12px] text-[var(--muted)] mt-0.5">
                              {toFa(l.year)}
                              {l.trim ? ` · ${l.trim}` : ""}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSinglePrint(l)}
                          className="shrink-0 px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold border border-[var(--line)] text-[var(--text)] hover:border-[var(--brass)] hover:text-[var(--brass)]"
                          title="پرینت این آگهی"
                        >
                          پرینت
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {active.length > 0 && (
            <div className="px-4 py-3 border-t border-[var(--line)] flex shrink-0">
              <button
                type="button"
                disabled={!someSelected || printing}
                onClick={handlePrintSelected}
                className="flex-1 py-2.5 rounded-xl bg-[var(--brass,#C4A35A)] text-white text-[13.5px] font-bold disabled:opacity-40 hover:opacity-95 flex items-center justify-center gap-1.5"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M6 9V2h12v7" />
                  <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                  <path d="M6 14h12v8H6z" />
                </svg>
                {printing
                  ? "در حال آماده‌سازی…"
                  : selectedList.length <= 1
                    ? "پرینت پوستر"
                    : `پرینت ${toFa(selectedList.length)} پوستر`}
              </button>
            </div>
          )}
        </div>
      </div>

      {/*
        همان کامپوننت پوستر تکی — هیچ طراحی جدیدی نیست
        فقط خارج از صفحه رندر می‌شود تا برای پرینت گروهی کلون شود
      */}
      {batchList.map((l) => (
        <QrPosterModal
          key={`batch-${l.id}`}
          open
          onClose={() => {}}
          listing={l}
          exhibitionName={exhibitionName}
          exhibitionNameLatin={exhibitionNameLatin}
          dealerUsername={dealerUsername}
          sheetOnly
          sheetDomId={`batch-sheet-${l.id}`}
          onSheetReady={handleSheetReady}
        />
      ))}

      {singlePrint && (
        <QrPosterModal
          open={!!singlePrint}
          onClose={() => setSinglePrint(null)}
          listing={singlePrint}
          exhibitionName={exhibitionName}
          exhibitionNameLatin={exhibitionNameLatin}
          dealerUsername={dealerUsername}
          autoPrint
        />
      )}
    </>
  );
}
