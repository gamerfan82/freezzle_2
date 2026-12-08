"use client";

import { useEffect, useState } from "react";

import { Btn, TextArea } from "@/components/admin/ui";
import {
  REJECTION_REASON_MAX_LENGTH,
  validateRejectionReason,
} from "@/lib/admin/moderationModel";
import { ModerationDialog } from "./ModerationDialog";

export function RejectDialog({
  open,
  title,
  description,
  warning,
  busy,
  serverError,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  warning?: string;
  busy: boolean;
  serverError?: string | null;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setReason("");
      setError("");
    }
  }, [open]);

  const submit = () => {
    const validation = validateRejectionReason(reason);
    if (!validation.ok) {
      setError(validation.error ?? "دلیل رد معتبر نیست.");
      return;
    }
    setError("");
    onConfirm(validation.reason!);
  };

  return (
    <ModerationDialog open={open} title={title} onClose={busy ? () => undefined : onCancel}>
      <p className="text-sm leading-6 text-slate-600">{description}</p>

      {warning && (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
          {warning}
        </p>
      )}

      <div className="mt-4">
        <TextArea
          label="دلیل رد (الزامی)"
          value={reason}
          onChange={(value) => {
            setReason(value);
            if (error) setError("");
          }}
          rows={4}
          placeholder="دلیل روشن و قابل‌اقدام برای فروشنده بنویسید."
        />
        <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
          <span>حداکثر ۱۰۰۰ کاراکتر</span>
          <span dir="ltr">
            {reason.length}/{REJECTION_REASON_MAX_LENGTH}
          </span>
        </div>
      </div>

      {(error || serverError) && (
        <p className="mt-3 text-xs leading-5 text-rose-600">{error || serverError}</p>
      )}

      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Btn variant="outline" onClick={onCancel} disabled={busy}>
          انصراف
        </Btn>
        <Btn variant="danger" onClick={submit} disabled={busy}>
          {busy ? "در حال ثبت…" : "ثبت رد"}
        </Btn>
      </div>
    </ModerationDialog>
  );
}
