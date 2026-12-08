"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  loginRequest,
  logoutRequest,
  registerRequest,
  restoreSessionDetailed,
  type AuthResponse,
  type AuthUser,
} from "@/lib/api/auth";
import { setAccessToken, setSessionLostHandler } from "@/lib/api/client";

export type SessionStatus = "initializing" | "authenticated" | "unauthenticated";

/**
 * Whether the backend actually answered about this session.
 *
 * `status === "unauthenticated"` alone does not say *why*: `expired` means the
 * backend rejected the session, while `unverified` means the check itself could
 * not complete (offline, timeout, 5xx). Consumers that must not lie to the user
 * should use this instead of inferring expiry from `status`.
 */
export type SessionVerification = "pending" | "confirmed" | "expired" | "unverified";

export interface SessionValue {
  status: SessionStatus;
  /** How the current `status` was established. */
  verification: SessionVerification;
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (email: string, password: string, name?: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

/**
 * Backend-backed authentication state for regular users.
 *
 * The access token is held by the API client in memory only; this provider
 * keeps the authenticated user and a status that starts as `initializing`, so
 * the header and guarded pages never flash a wrong state before the refresh
 * cookie has been checked.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<SessionStatus>("initializing");
  const [verification, setVerification] = useState<SessionVerification>("pending");

  const clear = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setStatus("unauthenticated");
    // The API client calls this only after a 401 proved the session is gone.
    setVerification("expired");
  }, []);

  const apply = useCallback((response: AuthResponse) => {
    setAccessToken(response.accessToken);
    setUser(response.user);
    setStatus("authenticated");
    setVerification("confirmed");
    return response.user;
  }, []);

  useEffect(() => {
    let active = true;
    setSessionLostHandler(clear);

    void restoreSessionDetailed().then(({ user: restored, outcome }) => {
      if (!active) return;
      if (restored) {
        setUser(restored);
        setStatus("authenticated");
        setVerification("confirmed");
      } else {
        setStatus("unauthenticated");
        // An inconclusive check is never reported as an expired session.
        setVerification(outcome === "unknown" ? "unverified" : "expired");
      }
    });

    return () => {
      active = false;
      setSessionLostHandler(null);
    };
  }, [clear]);

  const login = useCallback(
    async (email: string, password: string) => apply(await loginRequest(email, password)),
    [apply],
  );

  const register = useCallback(
    async (email: string, password: string, name?: string) =>
      apply(await registerRequest(email, password, name)),
    [apply],
  );

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } catch {
      // The cookie may already be gone or the network may be down; the local
      // session must be cleared regardless. The backend is authoritative.
    } finally {
      clear();
    }
  }, [clear]);

  const value = useMemo<SessionValue>(
    () => ({
      status,
      verification,
      user,
      isAuthenticated: status === "authenticated" && user !== null,
      login,
      register,
      logout,
    }),
    [status, verification, user, login, register, logout],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used inside <SessionProvider>");
  }
  return context;
}
