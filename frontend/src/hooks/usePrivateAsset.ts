"use client";

import { useEffect, useState } from "react";
import { assetUrl } from "@/lib/api";
import { getSupabase } from "@/lib/supabase";

type LoadedAsset = { path: string; url?: string; error?: string };

export function usePrivateAsset(path?: string | null) {
  const [loaded, setLoaded] = useState<LoadedAsset | null>(null);

  useEffect(() => {
    if (!path?.startsWith("/uploads/")) return;
    let active = true;
    let objectUrl: string | null = null;

    const load = async () => {
      try {
        const { data, error } = await getSupabase().auth.getSession();
        if (error) throw error;
        if (!data.session) throw new Error("Sign in to view this file.");
        const response = await fetch(assetUrl(path), {
          headers: { Authorization: `Bearer ${data.session.access_token}` },
        });
        if (!response.ok) throw new Error("You do not have access to this file.");
        objectUrl = URL.createObjectURL(await response.blob());
        if (active) {
          setLoaded({ path, url: objectUrl });
        } else {
          URL.revokeObjectURL(objectUrl);
        }
      } catch (cause) {
        if (active) {
          setLoaded({
            path,
            error: cause instanceof Error ? cause.message : "Could not load this file.",
          });
        }
      }
    };

    void load();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);

  if (!path) return { url: null, error: null };
  if (!path.startsWith("/uploads/")) return { url: assetUrl(path), error: null };
  if (loaded?.path !== path) return { url: null, error: null };
  return { url: loaded.url ?? null, error: loaded.error ?? null };
}
