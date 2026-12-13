const API = process.env.NEXT_PUBLIC_API_URL!;
const ASSET_BASE = API.replace(/\/api\/?$/, "");
export const TOKEN_KEY = "signal_token";

export function assetUrl(path: string): string {
  return path.startsWith("/") ? `${ASSET_BASE}${path}` : path;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// One wrapper for every REST call: adds the saved demo JWT when available.
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const res = await fetch(`${API}${path}`, {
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
