/**
 * The entire access-control mechanism for /admin/moderation — one
 * comparison, no roles table (SKILL.md §6). Small enough to inline, but
 * extracted and tested anyway: an off-by-one here (e.g. treating an unset
 * ADMIN_EMAIL as "no restriction") would let any visitor read the
 * moderation log.
 */
export function isAdminEmail(
  sessionEmail: string | null | undefined,
  adminEmail: string | undefined,
): boolean {
  if (!adminEmail) return false; // unset env var must never mean "unrestricted"
  if (!sessionEmail) return false;
  return sessionEmail === adminEmail;
}
