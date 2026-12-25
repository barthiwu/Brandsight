import type { ReactNode } from "react";
import Link from "next/link";
import { BrandMark } from "@/components/ui/BrandMark";
import { LEGAL } from "@/lib/legal/config";

const POINTS = [
  "Eight marketing dimensions, scored with a transparent rubric",
  "Every finding labelled Observed, You told us or Inferred",
  "A 30-day plan and a PDF report with your own brand",
];

function Check() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

interface AuthShellProps {
  title: string;
  subtitle?: string;
  /** Short chips shown under the subtitle on phones and tablets, where the brand panel is hidden. */
  highlights?: string[];
  children: ReactNode;
  /** The line under the form ("Already have an account? Log in"). */
  footer?: ReactNode;
}

/**
 * One layout for log in, sign up and password reset. Large screens get a dark
 * brand panel beside the form; phones and tablets get a compact header and a
 * single column. The dark panel is a literal colour on purpose: like the
 * landing page's closing band, it must stay dark in both themes.
 */
export function AuthShell({ title, subtitle, highlights, children, footer }: AuthShellProps) {
  return (
    <div className="min-h-screen bg-(--color-bg) lg:grid lg:grid-cols-[5fr_6fr]">
      <aside className="relative hidden overflow-hidden bg-[#0b1220] text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_50%_at_20%_0%,rgba(37,99,235,0.35),transparent_70%),radial-gradient(60%_50%_at_100%_100%,rgba(6,182,212,0.18),transparent_70%)]"
        />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-72 -right-56">
          <div className="h-[32rem] w-[32rem] rounded-full border border-white/[0.07]" />
          <div className="absolute inset-12 rounded-full border border-white/[0.07]" />
          <div className="absolute inset-24 rounded-full border border-white/[0.07]" />
          <div className="absolute inset-36 rounded-full border border-white/[0.07]" />
        </div>

        <Link href="/" className="relative inline-flex items-center gap-2.5 text-[1.63rem] font-bold tracking-tight text-white">
          <BrandMark className="h-8 w-8" />
          BrandSight
        </Link>

        <div className="relative max-w-md">
          <h2 className="text-4xl font-bold leading-tight tracking-tight xl:text-5xl">
            See your brand{" "}
            <span className="bg-linear-to-r from-[#60a5fa] to-[#22d3ee] bg-clip-text text-transparent">clearly.</span>
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-300">
            A free, evidence-based marketing audit for small and growing businesses.
          </p>
          <ul className="mt-8 flex flex-col gap-4">
            {POINTS.map((point) => (
              <li key={point} className="flex items-start gap-3 text-sm leading-relaxed text-slate-200">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#22d3ee]">
                  <Check />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-slate-400">A free tool from {LEGAL.operator}.</p>
      </aside>

      <div className="relative flex min-h-screen flex-col overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(60%_80%_at_50%_0%,rgba(37,99,235,0.16),transparent_70%)] lg:hidden"
        />

        <header className="relative flex items-center justify-between px-4 py-4 sm:px-8 lg:px-12 lg:py-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xl font-bold tracking-tight text-(--color-logo) sm:text-2xl lg:invisible"
          >
            <BrandMark className="h-7 w-7 sm:h-8 sm:w-8" />
            BrandSight
          </Link>
          <Link href="/" className="rounded-md px-2 py-1.5 text-sm font-medium text-(--color-text-secondary) hover:text-(--color-text)">
            Back to home
          </Link>
        </header>

        <main className="relative flex flex-1 items-start justify-center px-4 pb-10 pt-4 sm:items-center sm:px-8 sm:pb-12">
          <div className="w-full max-w-md">
            <div className="mb-6 sm:mb-8">
              <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight text-(--color-navy) sm:text-3xl">{title}</h1>
              {subtitle && <p className="mt-2 text-sm leading-relaxed text-(--color-text-secondary) sm:text-base">{subtitle}</p>}
              {highlights && highlights.length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-2 lg:hidden">
                  {highlights.map((h) => (
                    <li
                      key={h}
                      className="inline-flex items-center gap-1.5 rounded-full border border-(--color-border) bg-(--color-surface) px-2.5 py-1 text-xs font-medium text-(--color-text-secondary)"
                    >
                      <span className="text-(--color-success)">
                        <Check />
                      </span>
                      {h}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {children}

            {footer && <p className="mt-6 text-center text-sm text-(--color-text-secondary)">{footer}</p>}
          </div>
        </main>

        <footer className="relative px-4 pb-20 text-center text-xs text-(--color-text-secondary) sm:pb-8">
          <nav aria-label="Legal" className="flex flex-wrap justify-center gap-x-4 gap-y-2">
            <Link href="/terms" className="hover:text-(--color-text)">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-(--color-text)">
              Privacy
            </Link>
            <a href={`mailto:${LEGAL.email}`} className="hover:text-(--color-text)">
              Contact
            </a>
          </nav>
        </footer>
      </div>
    </div>
  );
}
