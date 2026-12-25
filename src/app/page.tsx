import type { ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { DIMENSION_LABELS, ALL_DIMENSION_KEYS } from "@/lib/scoring/dimensions";
import { BrandMark } from "@/components/ui/BrandMark";
import { SiteFooter } from "@/components/ui/SiteFooter";
import { LandingMenu } from "@/components/landing/LandingMenu";
import { isSignedIn } from "@/lib/auth/session";

// Content width: 72rem on laptops, 80rem on large desktops.
const WIDE = "mx-auto max-w-6xl xl:max-w-7xl";

const DIMENSION_DESCRIPTIONS: Record<string, string> = {
  positioning: "Is it obvious what you offer, to whom, and why it matters?",
  audience: "How clearly have you defined who you're actually for?",
  messaging: "Does your messaging communicate value and prompt action?",
  content: "Is your content strategic, varied, and consistent?",
  social: "How your social presence looks to a new visitor.",
  visual: "Consistency, professionalism, and recognizability of your brand.",
  digital: "How well your website converts a visitor into a customer.",
  competition: "Where you stand, and where the opportunity is, versus competitors.",
};

// Stroke icons (24x24 grid) for the eight dimensions.
const DIMENSION_ICONS: Record<string, ReactNode> = {
  positioning: (
    <>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </>
  ),
  audience: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  messaging: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  content: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
    </>
  ),
  social: <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />,
  visual: (
    <>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  digital: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </>
  ),
  competition: (
    <>
      <path d="M23 6l-9.5 9.5-5-5L1 18" />
      <path d="M17 6h6v6" />
    </>
  ),
};

function Icon({ children, className = "h-5 w-5" }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

// Illustrative numbers for the sample card in the hero. Clearly labelled as a
// sample on the card itself; it is never presented as a real customer's result.
const SAMPLE_SCORES: Record<string, number> = {
  positioning: 78,
  audience: 64,
  messaging: 71,
  content: 58,
  social: 66,
  visual: 74,
  digital: 69,
  competition: 52,
};

const STEPS = [
  { title: "Tell us about your business", desc: "A short guided form. Add your website, socials and competitors if you like." },
  { title: "We check the evidence", desc: "Eight dimensions scored against a fixed rubric, using what is actually there." },
  { title: "Get your score and plan", desc: "A clear score, honest findings and a week-by-week 30-day plan you can download." },
];

const STATS = [
  { value: "8", label: "Dimensions scored" },
  { value: "30-day", label: "Action plan" },
  { value: "PDF", label: "Report with your brand" },
  { value: "Free", label: "No card needed" },
];

const DELIVERABLES = [
  { title: "Your BrandSight Score", desc: "One clear number, plus a score for each of the eight dimensions." },
  { title: "Strengths and weaknesses", desc: "Evidence-backed findings. Never invented, always explained." },
  { title: "A 30-day action plan", desc: "Practical steps ranked by impact and difficulty, starting with the biggest wins." },
  { title: "A report with your brand on it", desc: "A PDF with your name, logo and colour, ready to share with your team or clients." },
];

function SampleReportCard() {
  const values = ALL_DIMENSION_KEYS.map((k) => SAMPLE_SCORES[k] ?? 0);
  const overall = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="relative mx-auto w-full max-w-md sm:max-w-lg lg:max-w-md xl:max-w-lg">
      <div className="hidden items-center gap-2.5 rounded-xl border border-(--color-border) bg-(--color-surface) px-3.5 py-2.5 text-left shadow-lg lg:absolute lg:-top-7 lg:right-8 lg:z-10 lg:flex">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-(--color-success)/15 text-(--color-success)">
          <Icon className="h-4 w-4">
            <path d="M20 6L9 17l-5-5" />
          </Icon>
        </span>
        <span className="text-xs leading-tight">
          <span className="block font-semibold text-(--color-text)">Strength</span>
          <span className="text-(--color-text-secondary)">Consistent, recognisable visuals</span>
        </span>
      </div>
      <div className="hidden items-center gap-2.5 rounded-xl border border-(--color-border) bg-(--color-surface) px-3.5 py-2.5 text-left shadow-lg lg:absolute lg:-bottom-9 lg:left-8 lg:z-10 lg:flex">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-(--color-warning)/15 text-(--color-warning)">
          <Icon className="h-4 w-4">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 8v4" />
            <path d="M12 16h.01" />
          </Icon>
        </span>
        <span className="text-xs leading-tight">
          <span className="block font-semibold text-(--color-text)">Priority 1</span>
          <span className="text-(--color-text-secondary)">Say who you are for, up front</span>
        </span>
      </div>
    <div className="rounded-2xl border border-(--color-border) bg-(--color-surface) p-5 text-left shadow-xl shadow-blue-900/10 sm:p-6">
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-(--color-blue)/10 px-2.5 py-1 text-[0.68rem] font-semibold uppercase tracking-wider text-(--color-blue)">
          Sample report
        </span>
        <span className="text-xs text-(--color-text-secondary)">Illustrative example</span>
      </div>

      <div className="mt-5 flex items-center gap-5">
        <div className="relative h-24 w-24 shrink-0">
          <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90" aria-hidden="true">
            <circle cx="50" cy="50" r={radius} fill="none" strokeWidth="9" className="stroke-(--color-border)" />
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              strokeWidth="9"
              strokeLinecap="round"
              className="stroke-(--color-blue)"
              strokeDasharray={`${(circumference * overall) / 100} ${circumference}`}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold leading-none text-(--color-navy)">{overall}</span>
            <span className="mt-0.5 text-[0.65rem] text-(--color-text-secondary)">out of 100</span>
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold text-(--color-text)">BrandSight Score</p>
          <p className="mt-1 text-xs leading-relaxed text-(--color-text-secondary)">
            A solid base with clear room to grow. Your plan starts with the weakest, highest-impact areas.
          </p>
        </div>
      </div>

      <ul className="mt-5 flex flex-col gap-2.5">
        {ALL_DIMENSION_KEYS.map((key) => {
          const score = SAMPLE_SCORES[key] ?? 0;
          return (
            <li key={key} className="grid grid-cols-[8.25rem_1fr_1.75rem] items-center gap-3 text-xs">
              <span className="truncate text-(--color-text-secondary)">{DIMENSION_LABELS[key]}</span>
              <span className="h-2 overflow-hidden rounded-full bg-(--color-border)">
                <span
                  className="bs-bar block h-full rounded-full bg-linear-to-r from-(--color-blue) to-(--color-cyan)"
                  style={{ width: `${score}%` }}
                />
              </span>
              <span className="text-right font-semibold tabular-nums text-(--color-text)">{score}</span>
            </li>
          );
        })}
      </ul>
    </div>
    </div>
  );
}

export default async function LandingPage() {
  // Signed-in visitors see "Go to dashboard" instead of Log in / Sign up.
  const signedIn = await isSignedIn();
  const primaryHref = signedIn ? "/dashboard" : "/signup";
  const primaryLabel = signedIn ? "Go to your dashboard" : "Start a Free Audit";

  return (
    <div data-landing className="flex min-h-screen flex-col bg-(--color-bg)">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-(--color-blue) focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-(--color-border) bg-(--color-surface)/85 backdrop-blur">
        <div className={`${WIDE} flex items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-4`}>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xl font-bold tracking-tight text-(--color-logo) sm:gap-2.5 sm:text-[1.63rem]"
          >
            <BrandMark className="h-7 w-7 sm:h-8 sm:w-8" />
            BrandSight
          </Link>
          <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2 lg:gap-3">
            <div className="hidden items-center lg:flex lg:gap-1">
              {[
                { href: "#how-it-works", label: "How it works" },
                { href: "#dimensions", label: "What we measure" },
                { href: "#included", label: "What you get" },
              ].map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  className="whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium text-(--color-text-secondary) hover:text-(--color-text)"
                >
                  {l.label}
                </a>
              ))}
            </div>
            {!signedIn && (
              <Link
                href="/login"
                className="hidden whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium text-(--color-text-secondary) hover:text-(--color-text) sm:block"
              >
                Log in
              </Link>
            )}
            <Link href={primaryHref}>
              <Button size="sm" className="whitespace-nowrap">
                {signedIn ? (
                  "Dashboard"
                ) : (
                  <>
                    <span className="sm:hidden">Free audit</span>
                    <span className="hidden sm:inline">Start free audit</span>
                  </>
                )}
              </Button>
            </Link>
            <LandingMenu signedIn={signedIn} />
          </nav>
        </div>
      </header>

      <main id="main" className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[34rem] bg-[radial-gradient(60%_60%_at_50%_0%,rgba(37,99,235,0.22),transparent_70%)] lg:bg-[radial-gradient(45%_60%_at_75%_10%,rgba(37,99,235,0.22),transparent_70%)]"
          />
          <div className={`${WIDE} relative px-4 pb-12 pt-10 sm:px-6 sm:pt-14 lg:pb-16 lg:pt-20`}>
            <div className="grid gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16">
              <div className="text-center lg:text-left">
                <p className="inline-flex items-center gap-2 rounded-full border border-(--color-border) bg-(--color-surface) px-3 py-1 text-xs font-medium text-(--color-text-secondary) sm:text-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-(--color-success)" aria-hidden="true" />
                  Free. AI-powered. No credit card.
                </p>
                <h1 className="mt-5 text-[2.6rem] font-bold leading-[1.05] tracking-tight text-(--color-navy) sm:text-6xl lg:text-6xl xl:text-7xl">
                  See Your Brand{" "}
                  <span className="bg-linear-to-r from-(--color-blue) to-(--color-cyan) bg-clip-text text-transparent">
                    Clearly.
                  </span>
                </h1>
                <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-(--color-text-secondary) sm:max-w-2xl sm:text-xl lg:mx-0 lg:max-w-xl">
                  Find out what&apos;s working, what&apos;s holding you back, and what to fix next. A free marketing
                  audit for small and growing businesses, backed by evidence, not guesswork.
                </p>
                <div className="mt-7 flex flex-col items-stretch gap-3 sm:flex-row sm:justify-center lg:justify-start">
                  <Link href={primaryHref} className="block sm:inline-block">
                    <Button size="lg" className="w-full">
                      {primaryLabel}
                    </Button>
                  </Link>
                  <Link href="#how-it-works" className="block sm:inline-block">
                    <Button size="lg" variant="secondary" className="w-full">
                      See how it works
                    </Button>
                  </Link>
                </div>
                <p className="mt-4 text-xs text-(--color-text-secondary) sm:text-sm">Takes a few minutes. Your report is yours to download.</p>
              </div>

              <SampleReportCard />
            </div>

            <dl className="mt-14 grid grid-cols-2 overflow-hidden rounded-2xl border border-(--color-border) bg-(--color-surface) md:grid-cols-4 lg:mt-20">
              {STATS.map((stat, i) => (
                <div
                  key={stat.label}
                  className={`flex flex-col px-4 py-5 text-center sm:py-6 ${i % 2 === 1 ? "border-l border-(--color-border)" : ""} ${i > 1 ? "border-t border-(--color-border) md:border-t-0" : ""} ${i > 0 ? "md:border-l md:border-(--color-border)" : ""}`}
                >
                  <dt className="order-2 mt-1 text-xs text-(--color-text-secondary) sm:text-sm">{stat.label}</dt>
                  <dd className="text-2xl font-bold text-(--color-navy) sm:text-3xl lg:text-4xl">{stat.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Steps */}
        <section id="how-it-works" className="scroll-mt-16 border-y border-(--color-border) bg-(--color-surface) py-14 sm:py-20">
          <div className={`${WIDE} px-4 sm:px-6`}>
            <p className="text-center text-xs font-semibold uppercase tracking-wider text-(--color-blue)">How it works</p>
            <h2 className="mt-2 text-center text-2xl font-bold text-(--color-navy) sm:text-3xl lg:text-4xl">Three steps to a clear picture</h2>
            <ol className="mt-9 grid gap-4 sm:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title} className="flex gap-4 rounded-2xl border border-(--color-border) bg-(--color-bg) p-5 sm:flex-col sm:gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-(--color-blue) text-sm font-bold text-white">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="font-semibold text-(--color-text)">{step.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-(--color-text-secondary)">{step.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-6 text-center text-sm">
              <Link href="/how-it-works" className="font-medium text-(--color-blue) hover:underline">
                Read the full walkthrough
              </Link>
            </p>
          </div>
        </section>

        {/* Dimensions */}
        <section id="dimensions" className="scroll-mt-16 py-14 sm:py-20">
          <div className={`${WIDE} px-4 sm:px-6`}>
            <p className="text-center text-xs font-semibold uppercase tracking-wider text-(--color-blue)">What we measure</p>
            <h2 className="mt-2 text-center text-2xl font-bold text-(--color-navy) sm:text-3xl lg:text-4xl">Eight dimensions, one clear score</h2>
            <p className="mx-auto mt-3 max-w-2xl text-center text-sm leading-relaxed text-(--color-text-secondary) sm:text-base">
              Every dimension that actually moves the needle, scored with a transparent rubric.
            </p>
            <div className="mt-9 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {ALL_DIMENSION_KEYS.map((key) => (
                <div
                  key={key}
                  className="rounded-2xl border border-(--color-border) bg-(--color-surface) p-4 transition duration-200 hover:-translate-y-0.5 hover:border-(--color-blue)/50 hover:shadow-md sm:p-5"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-(--color-blue)/10 text-(--color-blue)">
                    <Icon>{DIMENSION_ICONS[key]}</Icon>
                  </span>
                  <p className="mt-3 font-semibold text-(--color-text)">{DIMENSION_LABELS[key]}</p>
                  <p className="mt-1 text-xs leading-relaxed text-(--color-text-secondary) sm:text-sm">{DIMENSION_DESCRIPTIONS[key]}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Deliverables */}
        <section id="included" className="scroll-mt-16 border-y border-(--color-border) bg-(--color-surface) py-14 sm:py-20">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <p className="text-center text-xs font-semibold uppercase tracking-wider text-(--color-blue)">Included</p>
            <h2 className="mt-2 text-center text-2xl font-bold text-(--color-navy) sm:text-3xl lg:text-4xl">What you get, free</h2>
            <ul className="mt-9 grid gap-4 sm:grid-cols-2">
              {DELIVERABLES.map((item) => (
                <li key={item.title} className="flex gap-4 rounded-2xl border border-(--color-border) bg-(--color-bg) p-5">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-(--color-success)/15 text-(--color-success)">
                    <Icon className="h-4 w-4">
                      <path d="M20 6L9 17l-5-5" />
                    </Icon>
                  </span>
                  <div>
                    <p className="font-semibold text-(--color-text)">{item.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-(--color-text-secondary)">{item.desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Evidence */}
        <section className="py-14 sm:py-20">
          <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-(--color-blue)">Our promise</p>
            <h2 className="mt-2 text-2xl font-bold text-(--color-navy) sm:text-3xl lg:text-4xl">Evidence over invention</h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-(--color-text-secondary) sm:text-base">
              Every finding in your report is labelled, so you always know how much to trust it.
            </p>
            <div className="mt-8 grid gap-3 text-left sm:grid-cols-3">
              {[
                { tag: "Observed", desc: "Seen directly on your website or profiles.", tone: "bg-(--color-success)/15 text-(--color-success)" },
                { tag: "You told us", desc: "Taken from your own answers, and marked as such.", tone: "bg-(--color-blue)/15 text-(--color-blue)" },
                { tag: "Inferred", desc: "A reasoned conclusion, shown with its confidence.", tone: "bg-(--color-warning)/15 text-(--color-warning)" },
              ].map((e) => (
                <div key={e.tag} className="rounded-2xl border border-(--color-border) bg-(--color-surface) p-5">
                  <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${e.tone}`}>{e.tag}</span>
                  <p className="mt-3 text-sm leading-relaxed text-(--color-text-secondary)">{e.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Deliberately a literal color, not --color-navy: this band is
            paired with hardcoded text-white/text-slate-300 and is meant to
            stay a dark contrast band in BOTH themes — --color-navy itself
            flips to near-white under dark mode (for heading legibility
            elsewhere), which would otherwise turn this into a white
            section with invisible white text. */}
        <section className="relative overflow-hidden bg-[#0b1220] py-16 text-center text-white sm:py-20">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_80%_at_50%_100%,rgba(37,99,235,0.35),transparent_70%)]"
          />
          <div className="relative mx-auto max-w-2xl px-4 sm:px-6">
            <h2 className="text-2xl font-bold sm:text-3xl">Ready to see your brand clearly?</h2>
            <p className="mt-3 text-sm text-slate-300 sm:text-base">Create a free account and run your first audit in minutes.</p>
            <Link href={primaryHref} className="mt-7 block sm:inline-block">
              <Button size="lg" className="w-full sm:w-auto">
                {primaryLabel}
              </Button>
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
