"use client";

import { useEffect, useState } from "react";

import { acquireMediaObjectUrl } from "@/lib/admin/mediaObjectUrls";
import { moderationErrorMessage } from "@/lib/admin/moderationModel";

export interface MediaObjectUrlState {
  url: string | null;
  error: string | null;
  loading: boolean;
}

/** Owns one lease on the shared, reference-counted preview cache. */
export function useMediaObjectUrl(mediaId: string, enabled: boolean): MediaObjectUrlState {
  const [state, setState] = useState<MediaObjectUrlState>({
    url: null,
    error: null,
    loading: enabled,
  });

  useEffect(() => {
    if (!enabled) {
      setState({ url: null, error: null, loading: false });
      return;
    }

    let active = true;
    setState({ url: null, error: null, loading: true });
    const lease = acquireMediaObjectUrl(mediaId);

    lease.promise
      .then((url) => {
        if (active) setState({ url, error: null, loading: false });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof Error && error.name === "AbortError") {
          setState({ url: null, error: null, loading: false });
          return;
        }
        setState({ url: null, error: moderationErrorMessage(error), loading: false });
      });

    return () => {
      active = false;
      lease.release();
    };
  }, [mediaId, enabled]);

  return state;
}
