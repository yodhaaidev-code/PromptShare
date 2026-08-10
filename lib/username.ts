/**
 * Single source of truth for username rules, mirrored exactly by the DB
 * CHECK constraint in supabase/migrations/0001_init.sql. Keep both in sync —
 * this copy is for instant client-side feedback; the DB constraint is what
 * actually enforces it.
 */
export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

export const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "api",
  "support",
  "root",
  "moderator",
  "mod",
  "system",
  "null",
  "undefined",
  "staff",
  "official",
  "help",
  "security",
  "about",
  "contact",
  "promptshare",
  "settings",
  "login",
  "signup",
  "logout",
  "auth",
  "you",
  "me",
  "www",
]);

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

export function usernameFormatError(username: string): string | null {
  if (!USERNAME_PATTERN.test(username)) {
    return "3-20 characters: lowercase letters, numbers, underscore only.";
  }
  if (RESERVED_USERNAMES.has(username)) {
    return "That username is reserved.";
  }
  return null;
}
