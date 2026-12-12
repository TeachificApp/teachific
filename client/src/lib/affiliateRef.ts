/**
 * Affiliate referral capture. A visitor who lands on any page with ?ref=CODE is
 * remembered for 30 days (in this browser), so the code still reaches checkout after
 * they browse around or sign in. The click is counted once per code per browser session.
 */
const STORAGE_KEY = "course360_affiliate_ref";
const CLICK_KEY = "course360_affiliate_ref_clicked";
const WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const CODE_PATTERN = /^[A-Za-z0-9_-]{2,64}$/;

export function captureAffiliateRef(search: string = typeof window !== "undefined" ? window.location.search : "") {
  try {
    const code = new URLSearchParams(search).get("ref")?.trim();
    if (!code || !CODE_PATTERN.test(code)) return;
    const normalized = code.toUpperCase();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ code: normalized, at: Date.now() }));
    if (sessionStorage.getItem(CLICK_KEY) === normalized) return;
    sessionStorage.setItem(CLICK_KEY, normalized);
    void fetch("/api/trpc/schoolAffiliates.trackClick", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ json: { code: normalized } }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Storage can be blocked (private mode); referral capture is best effort.
  }
}

/** The remembered referral code, if the visitor arrived through one in the last 30 days. */
export function getAffiliateRef(): string | undefined {
  try {
    const fresh = new URLSearchParams(window.location.search).get("ref")?.trim();
    if (fresh && CODE_PATTERN.test(fresh)) return fresh.toUpperCase();
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return undefined;
    const saved = JSON.parse(raw) as { code?: string; at?: number };
    if (!saved.code || !CODE_PATTERN.test(saved.code) || !saved.at || Date.now() - saved.at > WINDOW_MS) {
      localStorage.removeItem(STORAGE_KEY);
      return undefined;
    }
    return saved.code;
  } catch {
    return undefined;
  }
}
