// ───────────────────────────────────────────────────────────────
// RCXOS Design System — shared Tailwind class tokens
// Import these in every module page instead of re-declaring.
// ───────────────────────────────────────────────────────────────

export const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 disabled:opacity-60";

export const labelClass =
  "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500";

export const buttonPrimary =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50";

export const buttonSecondary =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

export const buttonDanger =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50";

export const buttonGhost =
  "inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-50";

/** Status badge colour map */
export function statusBadgeClass(status: string): string {
  switch (status) {
    case "Working":
    case "WON":
      return "bg-emerald-100 text-emerald-800";
    case "Part Time":
    case "QUALIFIED":
      return "bg-teal-100 text-teal-800";
    case "NOT_QUALIFIED":
      return "bg-slate-100 text-slate-700 ring-1 ring-slate-200";
    case "NEW":
      return "bg-sky-100 text-sky-800";
    case "CONTACTED":
      return "bg-blue-100 text-blue-800";
    case "RESPONDED":
      return "bg-indigo-100 text-indigo-800";
    case "PROFILE_SENT":
      return "bg-purple-100 text-purple-800";
    case "SITE_VISIT":
      return "bg-cyan-100 text-cyan-800";
    case "QUOTATION_SENT":
      return "bg-amber-100 text-amber-800";
    case "NEGOTIATION":
      return "bg-orange-100 text-orange-800";
    case "Blacklisted":
    case "LOST":
      return "bg-red-100 text-red-800";
    case "CALL_NOT_RECEIVED":
      return "bg-rose-100 text-rose-800";
    case "ON_HOLD":
      return "bg-slate-200 text-slate-700";
    case "Not working":
    default:
      return "bg-slate-100 text-slate-600";
  }
}

/** Utility: format a date for display */
export function displayDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/** Utility: format a date with time */
export function displayDateTime(value: string | null | undefined): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

/** Utility: relative time ("3 days ago") */
export function relativeTime(value: string | null | undefined): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.round(months / 12)}y ago`;
}

/** Utility: format bytes to human-readable */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Shared API request helper */
export async function apiRequest<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  let response: Response;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      signal: init?.signal ?? controller.signal,
      credentials: "include",
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
  } catch (err) {
    clearTimeout(timeoutId);
    const isAbort =
      (err as Error)?.name === "AbortError" ||
      (err as Error)?.message?.includes("aborted");
    throw new Error(
      isAbort
        ? "Connection timed out. RCXOS took too long to respond."
        : "Could not connect to RCXOS. Check that the API is running.",
    );
  } finally {
    clearTimeout(timeoutId);
  }
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    const message = Array.isArray(result?.message)
      ? result.message.join(", ")
      : result?.message;
    const error = new Error(
      message || `Request failed (${response.status})`,
    ) as Error & { status?: number };
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  if (!text || !text.trim()) return null as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

/** Upload request (FormData) */
export async function uploadRequest<T>(
  path: string,
  body: FormData,
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: "POST",
    body,
    credentials: "include",
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    const message = Array.isArray(result?.message)
      ? result.message.join(", ")
      : result?.message;
    throw new Error(message || `Upload failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

/** Parse client ID into numeric year and serial for accurate highest-to-lowest sorting */
export function parseClientId(clientId: string | null | undefined): { year: number; serial: number; raw: string } {
  if (!clientId) return { year: -1, serial: -1, raw: '' };
  const trimmed = clientId.trim();
  const match2 = trimmed.match(/CLI[^\d]*(\d+)[^\d]+(\d+)/i);
  if (match2) {
    return {
      year: parseInt(match2[1], 10),
      serial: parseInt(match2[2], 10),
      raw: trimmed,
    };
  }
  const match1 = trimmed.match(/CLI[^\d]*(\d+)/i);
  if (match1) {
    return {
      year: 0,
      serial: parseInt(match1[1], 10),
      raw: trimmed,
    };
  }
  return { year: -1, serial: -1, raw: trimmed };
}

/** Comparator for sorting clients strictly from highest ID to lowest ID */
export function compareClientIdsDesc<T extends { clientId?: string | null }>(a: T, b: T): number {
  const pA = parseClientId(a.clientId);
  const pB = parseClientId(b.clientId);
  if (pA.year !== pB.year) return pB.year - pA.year;
  if (pA.serial !== pB.serial) return pB.serial - pA.serial;
  return (b.clientId || '').localeCompare(a.clientId || '');
}

/** Sort an array of clients by client ID descending (highest to lowest) */
export function sortClientsHighestToLowest<T extends { clientId?: string | null }>(clients: T[]): T[] {
  return [...clients].sort(compareClientIdsDesc);
}
