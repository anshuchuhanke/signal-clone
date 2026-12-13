"use client";

import { Users } from "lucide-react";
import { usePrivateAsset } from "@/hooks/usePrivateAsset";

const COLORS = ["#5b7cfa", "#d9534f", "#2a9d8f", "#e0872c", "#8e5ad7", "#3d8f5f", "#c2528b", "#4a8fb8"];

// Same name -> same colour, so a person keeps their colour everywhere.
export function colorFor(name: string, palette = COLORS) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % palette.length;
  return palette[h];
}

type Props = { name: string; src?: string | null; size?: number; group?: boolean };

export default function Avatar({ name, src, size = 48, group = false }: Props) {
  const style = { width: size, height: size, fontSize: size * 0.4 };
  const asset = usePrivateAsset(src);
  if (asset.url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={asset.url} alt={name} style={style} className="shrink-0 rounded-full object-cover" />;
  }
  return (
    <div
      style={{ ...style, background: colorFor(name) }}
      className="flex shrink-0 items-center justify-center rounded-full font-medium text-white"
    >
      {group ? <Users size={size * 0.45} /> : name.trim()[0]?.toUpperCase() ?? "?"}
    </div>
  );
}
