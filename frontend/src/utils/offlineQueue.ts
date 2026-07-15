const API_BASE = (import.meta.env.VITE_API_URL as string) || "http://localhost:4000/api";

/** True only when running inside the Electron desktop app (not the plain browser dev server). */
export function isDesktopApp(): boolean {
  return typeof window !== "undefined" && !!window.eraMartDesktop;
}

/**
 * Offline queueing only works inside the Electron desktop app, since it relies on a local
 * SQLite file the browser has no access to. Running this same code from a browser tab
 * (e.g. `npm run dev` without Electron) will still show real-time errors on checkout if
 * the API is unreachable — there's no offline fallback outside the desktop app.
 */
export async function queueSaleOffline(payload: unknown): Promise<{ id: string }> {
  if (!isDesktopApp()) throw new Error("Offline queueing is only available in the ERA MART POS desktop app.");
  const token = localStorage.getItem("era_mart_token") || "";
  return window.eraMartDesktop!.offline.queueSale(API_BASE, token, payload);
}

export async function getPendingSalesCount(): Promise<number> {
  if (!isDesktopApp()) return 0;
  return window.eraMartDesktop!.offline.countPending();
}

export async function syncPendingSales(): Promise<{ synced: number; failed: number; errors: string[] }> {
  if (!isDesktopApp()) return { synced: 0, failed: 0, errors: [] };
  return window.eraMartDesktop!.offline.sync();
}

/** A quick, cheap reachability check against the API's health endpoint. */
export async function isApiReachable(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${API_BASE}/health`, { signal: controller.signal });
    clearTimeout(timeout);
    return res.ok;
  } catch {
    return false;
  }
}
