const STORAGE_KEY = "briefready_api_origin";

export function normalizeApiOrigin(raw: string): string {
  const cleaned = raw.trim().replace(/\/+$/, "");
  if (!cleaned) {
    return "";
  }
  if (!/^https?:\/\//i.test(cleaned)) {
    return `https://${cleaned}`;
  }
  return cleaned;
}

export function getDefaultApiOrigin(): string {
  return normalizeApiOrigin(process.env.NEXT_PUBLIC_API_ORIGIN || "");
}

export function resolveApiOrigin(): string {
  if (typeof window === "undefined") {
    return getDefaultApiOrigin();
  }
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get("api");
  if (fromQuery !== null) {
    const normalized = normalizeApiOrigin(fromQuery);
    try {
      if (normalized) {
        window.localStorage.setItem(STORAGE_KEY, normalized);
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage quota/privacy mode errors
    }
    return normalized;
  }

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      return normalizeApiOrigin(saved);
    }
  } catch {
    // ignore storage errors
  }

  return getDefaultApiOrigin();
}

export function saveApiOrigin(raw: string): string {
  const normalized = normalizeApiOrigin(raw);
  if (typeof window !== "undefined") {
    try {
      if (normalized) {
        window.localStorage.setItem(STORAGE_KEY, normalized);
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

export function buildApiUrl(path: string, apiOrigin?: string): string {
  const origin = normalizeApiOrigin(apiOrigin ?? resolveApiOrigin());
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return origin ? `${origin}${normalizedPath}` : normalizedPath;
}
