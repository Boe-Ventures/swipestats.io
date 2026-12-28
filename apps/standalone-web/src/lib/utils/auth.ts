export const ANONYMOUS_EMAIL_DOMAIN = "@anonymous.swipestats.io";

export function generateUniqueAnonymousEmail(): string {
  const timestamp = Date.now();
  const randomId = crypto.randomUUID().slice(0, 8);
  return `guest-${timestamp}-${randomId}${ANONYMOUS_EMAIL_DOMAIN}`;
}

export function isAnonymousEmail(email: string): boolean {
  return email.includes(ANONYMOUS_EMAIL_DOMAIN);
}

/**
 * How an account is shown to its owner. Accounts made without an email get a
 * generated address, which is never shown.
 */
export function accountLabel(user: {
  name?: string | null;
  email?: string | null;
  username?: string | null;
  displayUsername?: string | null;
}): { name: string; detail: string | null } {
  const username = user.displayUsername || user.username || null;
  const email = user.email && !isAnonymousEmail(user.email) ? user.email : null;
  const name = user.name || username || email || "You";
  return {
    name,
    detail: [email, username].find((v) => v && v !== name) ?? null,
  };
}
