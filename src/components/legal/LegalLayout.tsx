import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { LEGAL, contactEmail } from "@/lib/legal/config";
import { BrandMark } from "@/components/ui/BrandMark";

export function LegalLayout({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-(--color-bg)">
      <header className="border-b border-(--color-border) bg-(--color-surface)">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="inline-flex items-center gap-2.5 text-[1.63rem] font-bold tracking-tight text-(--color-logo)">
            <BrandMark className="h-8 w-8" />
            BrandSight
          </Link>
          <Link href="/signup">
            <Button size="sm">Start a Free Audit</Button>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h1 className="text-3xl font-bold text-(--color-navy)">{title}</h1>
        <p className="mt-2 text-xs text-(--color-text-secondary)">Last updated {LEGAL.lastUpdated}</p>
        <p className="mt-6 text-base leading-relaxed text-(--color-text-secondary)">{intro}</p>
        <div className="mt-10 flex flex-col gap-8">{children}</div>
      </main>

      <footer className="border-t border-(--color-border) bg-(--color-surface) py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-(--color-text-secondary) sm:flex-row sm:px-6">
          <span>© {new Date().getFullYear()} BrandSight. A free tool from {LEGAL.operator}.</span>
          <div className="flex gap-4">
            <Link href="/how-it-works" className="hover:text-(--color-text)">
              How it works
            </Link>
            <Link href="/terms" className="hover:text-(--color-text)">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-(--color-text)">
              Privacy
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold text-(--color-navy)">{title}</h2>
      {children}
    </section>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p className="text-sm leading-relaxed text-(--color-text)">{children}</p>;
}

export function UL({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed text-(--color-text)">{children}</ul>;
}

/** How to reach the operator: the published email if one is configured, otherwise the public social handle. */
export function ContactLine() {
  const email = contactEmail();
  return (
    <P>
      {email ? (
        <>
          Email{" "}
          <a href={`mailto:${email}`} className="font-medium text-(--color-blue) hover:underline">
            {email}
          </a>
          , or message {LEGAL.operator} on Instagram, TikTok or Facebook at {LEGAL.handle}.
        </>
      ) : (
        <>Message {LEGAL.operator} on Instagram, TikTok or Facebook at {LEGAL.handle}, and we will reply.</>
      )}
    </P>
  );
}
