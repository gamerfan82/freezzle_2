"use client";

/**
 * P4-10.4.2-F — the creation wizard's image picker.
 *
 * Why the upload area became a component with its own input:
 *
 * The photo step used to be one `<div onClick={() => input.click()}>` that
 * contained the hidden `<input type="file">`. A click on the area therefore
 * called `input.click()`, whose synthetic click bubbled back into the same
 * container and called `input.click()` a second time: one click requested the
 * native picker twice. The input now sits outside the clickable area, the
 * visible trigger is a real `<button type="button">`, and a picker request is
 * tracked so a second click cannot start a second request while one is open.
 *
 * The selection limits and the wording of every rejection live in
 * `sellerImageSelection`; this component only renders them and forwards the
 * accepted files to the wizard, which still owns compression and state.
 */

import { useCallback, useRef, useState, type ChangeEvent, type DragEvent } from "react";

import {
  resolveSellerImageSelection,
  sellerImagePickerBlock,
  SELLER_IMAGE_MAX_COUNT,
  SELLER_IMAGE_PICKER_GUARD_MS,
  type SellerImageNotice,
} from "@/lib/seller/sellerImageSelection";

const DROPZONE_CLASS =
  "border-2 border-dashed rounded-2xl bg-[var(--card)] py-10 px-5 text-center transition-colors";

export default function SellerImageUploadField({
  imageCount,
  onFiles,
  disabled = false,
}: {
  /** Images the wizard already holds; drives the per-listing limit. */
  imageCount: number;
  /** Receives the files that passed validation, in selection order. */
  onFiles: (files: File[]) => void;
  /** A started server workflow freezes the selection. */
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  /** When the last picker request was made; repeated clicks inside the short
   * guard window are the same gesture (or an impatient double click) and must
   * not ask the browser for a second file chooser. */
  const lastOpenAtRef = useRef(0);
  const [dragOver, setDragOver] = useState(false);
  const [notice, setNotice] = useState<SellerImageNotice | null>(null);

  /** The single place that asks the browser for the native file picker. */
  const openPicker = useCallback(() => {
    const blocked = sellerImagePickerBlock(disabled, imageCount);
    if (blocked) {
      setNotice(blocked);
      return;
    }
    const input = inputRef.current;
    if (!input) return;
    const now = Date.now();
    if (now - lastOpenAtRef.current < SELLER_IMAGE_PICKER_GUARD_MS) return;
    lastOpenAtRef.current = now;
    input.click();
  }, [disabled, imageCount]);

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const selected = event.target.files ? Array.from(event.target.files) : [];
      // Re-selecting the same file must fire `change` again (retry after a
      // failed selection); a file input only reports a new value otherwise.
      event.target.value = "";
      if (selected.length === 0) return;

      const outcome = resolveSellerImageSelection(selected, imageCount);
      setNotice(outcome.notice);
      if (outcome.accepted.length > 0) onFiles(outcome.accepted);
    },
    [imageCount, onFiles],
  );

  const onDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setDragOver(false);
      const dropped = event.dataTransfer?.files ? Array.from(event.dataTransfer.files) : [];
      if (dropped.length === 0) return;
      const outcome = resolveSellerImageSelection(dropped, imageCount);
      setNotice(outcome.notice);
      if (outcome.accepted.length > 0) onFiles(outcome.accepted);
    },
    [imageCount, onFiles],
  );

  const atLimit = imageCount >= SELLER_IMAGE_MAX_COUNT;

  return (
    <div data-image-upload data-image-upload-disabled={disabled ? "true" : "false"}>
      <div
        onClick={openPicker}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        data-image-dropzone={dragOver ? "over" : "idle"}
        className={`${DROPZONE_CLASS} ${
          disabled
            ? "border-[var(--line)] opacity-70 cursor-not-allowed"
            : dragOver
              ? "border-[var(--green)] bg-[var(--green-pale)] cursor-pointer"
              : "border-[var(--line)] cursor-pointer hover:border-[var(--green)] hover:bg-[var(--green-pale)]"
        }`}
      >
        <svg
          width="34"
          height="34"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          className="mx-auto text-[var(--muted)] mb-2.5"
        >
          <path d="M12 16V4M12 4l-4 4M12 4l4 4" />
          <path d="M4 16v3a2 2 0 002 2h12a2 2 0 002-2v-3" />
        </svg>
        <div className="text-[14px] font-bold text-[var(--text)]">
          عکس‌ها را اینجا رها کنید یا کلیک کنید
        </div>
        <div className="text-[12.5px] text-[var(--muted)] mt-1">
          فرمت JPG / PNG — حداکثر ۱۲ مگابایت برای هر عکس
        </div>
        <button
          type="button"
          data-action="choose-listing-image"
          disabled={disabled || atLimit}
          onClick={(event) => {
            // The button sits inside the clickable area; without this the
            // click would reach the container and request the picker twice.
            event.stopPropagation();
            openPicker();
          }}
          className="mt-3 rounded-xl bg-[var(--green)] px-4 py-2 text-[12.5px] font-semibold text-white transition-colors hover:bg-[var(--green-light)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          انتخاب تصویر از دستگاه
        </button>
      </div>

      {/*
        Outside the clickable area on purpose: a click on the input can no
        longer bubble back into the handler that opened it.
      */}
      <input
        ref={inputRef}
        type="file"
        aria-label="انتخاب تصویر آگهی"
        accept="image/*"
        multiple
        disabled={disabled}
        onChange={handleChange}
        data-image-file-input
        className="sr-only"
      />

      {notice && (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          data-image-upload-message={notice.tone}
          className={`mt-2.5 text-[12px] leading-relaxed font-semibold ${
            notice.tone === "error" ? "text-[var(--red-text)]" : "text-[var(--green-text)]"
          }`}
        >
          {notice.text}
        </p>
      )}
    </div>
  );
}
