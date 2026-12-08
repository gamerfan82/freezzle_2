"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  fetchAdminListingDetail,
  type AdminListingDetail,
} from "@/lib/api/adminModeration";
import { ApiError } from "@/lib/api/client";
import { moderationErrorMessage } from "@/lib/admin/moderationModel";

export type DetailPhase = "loading" | "ready" | "error";

export function useModerationDetail(listingId: string) {
  const [detail, setDetail] = useState<AdminListingDetail | null>(null);
  const [phase, setPhase] = useState<DetailPhase>("loading");
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(
    async (options: { silent?: boolean } = {}): Promise<AdminListingDetail | null> => {
      const runGeneration = ++generation.current;
      controller.current?.abort();
      const abort = new AbortController();
      controller.current = abort;

      if (!options.silent) {
        setPhase("loading");
        setError(null);
      }

      try {
        const result = await fetchAdminListingDetail(listingId);
        if (abort.signal.aborted || runGeneration !== generation.current) return null;
        setDetail(result);
        setPhase("ready");
        setError(null);
        setForbidden(false);
        return result;
      } catch (failure) {
        if (abort.signal.aborted || runGeneration !== generation.current) return null;
        setError(moderationErrorMessage(failure));
        setForbidden(failure instanceof ApiError && failure.status === 403);
        setPhase((current) => (current === "ready" ? "ready" : "error"));
        return null;
      }
    },
    [listingId],
  );

  useEffect(() => {
    setDetail(null);
    void load();
    return () => controller.current?.abort();
  }, [load]);

  return {
    detail,
    phase,
    error,
    forbidden,
    reload: load,
    setDetail,
  };
}
