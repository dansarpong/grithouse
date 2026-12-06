/**
 * The 6-digit code UI is off until the sign-in email carries a code (custom SMTP). Set
 * VITE_EMAIL_CODE=1 at build time to turn it on.
 */
export const EMAIL_CODE = import.meta.env.VITE_EMAIL_CODE === '1';
