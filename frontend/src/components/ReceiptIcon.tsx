import type { MsgStatus } from "@/lib/types";

type Props = {
  status: MsgStatus;
  size?: number;
  /** The colour BEHIND the icon (blue inside my bubble, the panel/row colour in the chat list).
   *  Used to hide the overlap of the two circles and for the check mark inside filled circles. */
  bg?: string;
};

// Signal's delivery marks:
//   sending   = dashed circle
//   sent      = circle with a check
//   delivered = two overlapping circles with a check
//   read      = the same two circles, filled
export default function ReceiptIcon({ status, size = 16, bg = "var(--bubble-out)" }: Props) {
  const stroke = {
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  if (status === "sending") {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-label="Sending">
        <circle cx="8" cy="8" r="6.25" {...stroke} strokeDasharray="2 2.2" />
      </svg>
    );
  }

  if (status === "sent") {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-label="Sent">
        <circle cx="8" cy="8" r="6.25" {...stroke} />
        <path d="M5.2 8.2l2 2 3.6-4" {...stroke} />
      </svg>
    );
  }

  const read = status === "read";
  return (
    <svg width={size * 1.4} height={size} viewBox="0 0 22 16" fill="none" aria-label={read ? "Read" : "Delivered"}>
      {/* back circle, then the front circle painted over it so the overlap is hidden */}
      <circle cx="8" cy="8" r="6.25" fill={read ? "currentColor" : "none"} {...stroke} />
      <circle cx="14" cy="8" r="6.25" fill={read ? "currentColor" : bg} {...stroke} />
      <path d="M11.2 8.2l2 2 3.6-4" {...stroke} stroke={read ? bg : "currentColor"} />
    </svg>
  );
}
