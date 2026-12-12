export type User = {
  id: number;
  phone: string;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  about: string;
  last_seen_at: string;
};

export type AuthResponse = { token: string; user: User };
export type VerifyResponse = { is_new_user: boolean; token?: string; user?: User };