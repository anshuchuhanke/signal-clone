import { getSupabase } from "@/lib/supabase";

const API = process.env.NEXT_PUBLIC_API_URL!;
const ASSET_BASE = API.replace(/\/api\/?$/, "");

export function assetUrl(path: string): string {
  return path.startsWith("/") ? `${ASSET_BASE}${path}` : path;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// One wrapper for every REST call: adds the current Supabase access token.
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  let token: string | null = null;
  if (typeof window !== "undefined") {
    const { data, error } = await getSupabase().auth.getSession();
    if (error) throw error;
    token = data.session?.access_token ?? null;
  }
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
