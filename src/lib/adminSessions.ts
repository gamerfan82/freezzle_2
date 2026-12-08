/**
 * محدودیت نشست همزمان پنل ادمین — حداکثر ۲ نفر آنلاین
 * مسیر: src/lib/adminSessions.ts
 */

export const ADMIN_SESSIONS_KEY = "freezzle_admin_live_sessions";
export const MY_SESSION_ID_KEY = "freezzle_admin_my_session_id";
export const SESSION_KEY = "freezzle_admin_session";
export const AUDIT_KEY = "freezzle_admin_audit";
export const MAX_ADMIN_SESSIONS = 2;
export const SESSION_STALE_MS = 90_000;

export interface LiveAdminSession {
  id: string;
  startedAt: string;
  lastSeen: string;
  label?: string;
}

function readJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

function logAction(action: string, detail: string): void {
  if (typeof window === "undefined") return;
  const logs =
    readJson<
      { id: string; at: string; action: string; detail: string; admin: string }[]
    >(AUDIT_KEY) || [];
  logs.unshift({
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    action,
    detail,
    admin: "admin",
  });
  writeJson(AUDIT_KEY, logs.slice(0, 500));
}

export function getLiveAdminSessions(): LiveAdminSession[] {
  if (typeof window === "undefined") return [];
  const now = Date.now();
  const all = readJson<LiveAdminSession[]>(ADMIN_SESSIONS_KEY) || [];
  const live = all.filter(
    (s) => now - new Date(s.lastSeen).getTime() < SESSION_STALE_MS
  );
  if (live.length !== all.length) writeJson(ADMIN_SESSIONS_KEY, live);
  return live;
}

export function countOnlineAdmins(): number {
  return getLiveAdminSessions().length;
}

export function tryAcquireAdminSession(
  label = "admin"
): LiveAdminSession | null {
  if (typeof window === "undefined") return null;
  const live = getLiveAdminSessions();
  const myId = sessionStorage.getItem(MY_SESSION_ID_KEY);

  if (myId) {
    const existing = live.find((s) => s.id === myId);
    if (existing) {
      const updated = live.map((s) =>
        s.id === myId ? { ...s, lastSeen: new Date().toISOString() } : s
      );
      writeJson(ADMIN_SESSIONS_KEY, updated);
      return updated.find((s) => s.id === myId)!;
    }
  }

  if (live.length >= MAX_ADMIN_SESSIONS) {
    logAction(
      "admin_login_blocked",
      `ورود رد شد — ظرفیت پر (${live.length}/${MAX_ADMIN_SESSIONS})`
    );
    return null;
  }

  const session: LiveAdminSession = {
    id: crypto.randomUUID(),
    startedAt: new Date().toISOString(),
    lastSeen: new Date().toISOString(),
    label,
  };
  writeJson(ADMIN_SESSIONS_KEY, [...live, session]);
  sessionStorage.setItem(MY_SESSION_ID_KEY, session.id);
  logAction(
    "admin_login",
    `ورود موفق — آنلاین: ${live.length + 1}/${MAX_ADMIN_SESSIONS}`
  );
  return session;
}

export function heartbeatAdminSession(): boolean {
  if (typeof window === "undefined") return false;
  const myId = sessionStorage.getItem(MY_SESSION_ID_KEY);
  if (!myId) return false;
  const live = getLiveAdminSessions();
  const mine = live.find((s) => s.id === myId);
  if (!mine) {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(MY_SESSION_ID_KEY);
    return false;
  }
  writeJson(
    ADMIN_SESSIONS_KEY,
    live.map((s) =>
      s.id === myId ? { ...s, lastSeen: new Date().toISOString() } : s
    )
  );
  return true;
}

export function releaseAdminSession(): void {
  if (typeof window === "undefined") return;
  const myId = sessionStorage.getItem(MY_SESSION_ID_KEY);
  const live = getLiveAdminSessions();
  const next = myId ? live.filter((s) => s.id !== myId) : live;
  writeJson(ADMIN_SESSIONS_KEY, next);
  sessionStorage.removeItem(MY_SESSION_ID_KEY);
  logAction(
    "admin_logout",
    `خروج — آنلاین: ${next.length}/${MAX_ADMIN_SESSIONS}`
  );
}

export function isMyAdminSessionValid(): boolean {
  if (typeof window === "undefined") return false;
  if (sessionStorage.getItem(SESSION_KEY) !== "ok") return false;
  const myId = sessionStorage.getItem(MY_SESSION_ID_KEY);
  if (!myId) return false;
  return getLiveAdminSessions().some((s) => s.id === myId);
}
