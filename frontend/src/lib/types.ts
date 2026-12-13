export type User = {
  id: number;
  phone: string | null;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  about: string;
  last_seen_at: string;
};

export type AuthResponse = { token: string; user: User };
export type VerifyResponse = { is_new_user: boolean; token?: string; user?: User };
export type Contact = { user: User; nickname: string | null };
export type GroupMember = { user: User; role: "admin" | "member" };
export type MessageSearchResult = {
  id: number;
  conversation_id: number;
  conversation_name: string;
  sender_name: string;
  body: string;
  created_at: string;
};

// "sending" only ever exists in the browser (before the server confirms).
export type MsgStatus = "sending" | "sent" | "delivered" | "read";
export type Attachment = { file_url: string; mime_type: string; size: number };
export type MessageReaction = { emoji: string; count: number; reacted_by_me: boolean };

export type LastMessage = {
  id: number;
  sender_id: number;
  sender_name: string | null;
  body: string;
  type: string;
  created_at: string;
  status: MsgStatus | null;
};

export type Conversation = {
  id: number;
  type: "direct" | "group";
  name: string;
  avatar_url: string | null;
  other_user: User | null;
  member_count: number;
  last_message: LastMessage | null;
  unread_count: number;
  last_message_at: string;
  disappearing_timer?: number | null;
};

export type Message = {
  id: number;
  conversation_id: number;
  sender_id: number;
  sender_name: string | null;
  body: string;
  type: "text" | "image" | "file" | "audio" | "system";
  reply_to_id: number | null;
  created_at: string;
  expires_at?: string | null;
  attachment?: Attachment | null;
  reactions?: MessageReaction[];
  status: MsgStatus | null;
};
