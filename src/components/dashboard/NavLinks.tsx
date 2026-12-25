"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/ui/Icon";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Navigation links that highlight the page you are on. `pills` is the phone/tablet strip; `sidebar` is the desktop column. */
export function NavLinks({ items, variant }: { items: NavItem[]; variant: "sidebar" | "pills" }) {
  const pathname = usePathname();

  return (
    <>
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        const base =
          variant === "sidebar"
            ? "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors"
            : "flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium transition-colors";
        const tone = active
          ? "bg-(--color-blue)/10 text-(--color-info-text)"
          : "text-(--color-text-secondary) hover:bg-(--color-bg) hover:text-(--color-text)";
        return (
          <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={`${base} ${tone}`}>
            <Icon name={item.icon} className="h-[1.15rem] w-[1.15rem]" />
            {item.label}
          </Link>
        );
      })}
    </>
  );
}
