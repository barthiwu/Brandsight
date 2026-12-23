// Who runs BrandSight and how to reach them, in one place, so the Terms and
// Privacy Policy stay consistent. Edit here if any of it changes.

export const LEGAL = {
  product: "BrandSight",
  /** The brand people see. */
  operator: "Blitz SMA",
  /** The registered company behind it. */
  company: "Blitz Haus LTD",
  country: "Nigeria",
  city: "Lagos",
  /** Public social handle, used for contact when no email address is configured. */
  handle: "@_blitzdesigns",
  /** Shown at the top of both pages. Update when either document changes. */
  lastUpdated: "23 December 2026",
} as const;

/** The address published on the Terms and Privacy pages. Set NEXT_PUBLIC_CONTACT_EMAIL to use a different one. */
const DEFAULT_CONTACT_EMAIL = "bartholomewiwuoha@gmail.com";

export function contactEmail(): string | null {
  const value = (process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || DEFAULT_CONTACT_EMAIL).trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : null;
}
