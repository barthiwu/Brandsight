import Link from "next/link";
import { LEGAL } from "@/lib/legal/config";

const linkClass = "hover:text-(--color-text)";

/** The one footer used on the landing, how-it-works, Terms and Privacy pages. */
export function SiteFooter() {
  return (
    <footer className="border-t border-(--color-border) bg-(--color-surface) pb-24 pt-8 sm:py-8">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-(--color-text-secondary) sm:flex-row sm:px-6">
        <span>
          © {new Date().getFullYear()} BrandSight. A free tool from {LEGAL.operator}.
        </span>
        <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-4 gap-y-2">
          <Link href="/how-it-works" className={linkClass}>
            How it works
          </Link>
          <Link href="/terms" className={linkClass}>
            Terms
          </Link>
          <Link href="/privacy" className={linkClass}>
            Privacy
          </Link>
          <a href={`mailto:${LEGAL.email}`} className={linkClass}>
            Contact
          </a>
          <a href={LEGAL.instagramUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
            Instagram
          </a>
        </nav>
      </div>
    </footer>
  );
}
