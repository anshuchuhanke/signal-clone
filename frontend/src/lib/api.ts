const API = process.env.NEXT_PUBLIC_API_URL?.trim() || undefined;
const ASSET_BASE = API?.replace(/\/api\/?$/, "");
export const TOKEN_KEY = "signal_token";

export function assetUrl(path: string): string {
  if (!path.startsWith("/")) return path;
  if (ASSET_BASE === undefined) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured; cannot load backend assets.");
  }
  return `${ASSET_BASE}${path}`;
}

function getApiBase(): string {
  if (!API) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured; cannot call the backend.");
  }
  return API;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// One wrapper for every REST call: adds the saved demo JWT when available.
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const apiBase = getApiBase();
  const token = typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const res = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: {
      ...(!isFormData ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(res.status, typeof body?.detail === "string" ? body.detail : "Something went wrong");
  }
  return res.json();
}
