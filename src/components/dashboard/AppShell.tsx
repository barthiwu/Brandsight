import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/lib/actions/auth";
import { BrandMark } from "@/components/ui/BrandMark";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { NavLinks, type NavItem } from "./NavLinks";

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/brands", label: "Brands", icon: "brands" },
  { href: "/audits", label: "Audits", icon: "audits" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

const ADMIN_ITEM: NavItem = { href: "/admin", label: "Admin", icon: "admin" };

function initialsOf(email?: string | null) {
  const name = (email ?? "").split("@")[0] ?? "";
  return (name.slice(0, 2) || "U").toUpperCase();
}

/** Inside the app the logo means "home": the dashboard. It stays a real link, so it can be opened in a new tab. */
function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/dashboard" className={`inline-flex items-center gap-2.5 font-bold tracking-tight text-(--color-logo) ${className}`}>
      <BrandMark className="h-8 w-8" />
      BrandSight
    </Link>
  );
}

export function AppShell({
  children,
  email,
  isAdmin,
}: {
  children: ReactNode;
  email?: string | null;
  isAdmin?: boolean;
}) {
  const items = isAdmin ? [...NAV_ITEMS, ADMIN_ITEM] : NAV_ITEMS;

  return (
    <div className="flex min-h-screen flex-col bg-(--color-bg) lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded focus:bg-(--color-surface) focus:px-3 focus:py-2 focus:shadow"
      >
        Skip to content
      </a>

      {/* Phones and tablets: a sticky top bar with the pages as a scrolling strip. */}
      <header className="sticky top-0 z-30 border-b border-(--color-border) bg-(--color-surface)/90 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between px-4 py-3 sm:px-6">
          <Logo className="text-xl" />
          <div className="flex items-center gap-1">
            <Link
              href="/audits/new"
              aria-label="Start a new audit"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-(--color-blue) text-white hover:bg-(--color-blue-hover)"
            >
              <Icon name="plus" />
            </Link>
            <form action={signOutAction}>
              <button
                type="submit"
                aria-label="Log out"
                className="flex h-10 w-10 items-center justify-center rounded-full text-(--color-text-secondary) hover:bg-(--color-bg) hover:text-(--color-text)"
              >
                <Icon name="logout" />
              </button>
            </form>
          </div>
        </div>
        <nav aria-label="Main" className="flex gap-1.5 overflow-x-auto px-4 pb-3 sm:px-6">
          <NavLinks items={items} variant="pills" />
        </nav>
      </header>

      {/* Laptops and larger: a fixed sidebar. */}
      <aside className="hidden shrink-0 border-r border-(--color-border) bg-(--color-surface) lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:flex-col">
        <div className="px-5 pb-4 pt-6">
          <Logo className="text-[1.5rem]" />
        </div>
        <div className="px-4">
          <Link href="/audits/new" className="block">
            <Button className="w-full">
              <Icon name="plus" className="h-4 w-4" />
              New audit
            </Button>
          </Link>
        </div>
        <nav aria-label="Main" className="mt-5 flex flex-col gap-1 px-3">
          <NavLinks items={items} variant="sidebar" />
        </nav>
        <div className="mt-auto border-t border-(--color-border) p-4">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-(--color-blue)/10 text-xs font-bold text-(--color-info-text)"
            >
              {initialsOf(email)}
            </span>
            <span className="min-w-0 flex-1 truncate text-xs text-(--color-text-secondary)" title={email ?? undefined}>
              {email}
            </span>
            <form action={signOutAction}>
              <button
                type="submit"
                aria-label="Log out"
                title="Log out"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-(--color-text-secondary) hover:bg-(--color-bg) hover:text-(--color-text)"
              >
                <Icon name="logout" className="h-[1.15rem] w-[1.15rem]" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <main id="main-content" className="min-w-0 flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-5xl xl:max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
