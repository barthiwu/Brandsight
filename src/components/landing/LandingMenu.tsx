"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";

const LINKS = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#dimensions", label: "What we measure" },
  { href: "#included", label: "What you get" },
];

/**
 * Phone and tablet navigation for the landing page (hidden from `lg` up, where the
 * header shows the links inline). A button opens a full-width panel under the
 * sticky header; it closes on a link tap, on Escape, and on a tap outside it.
 */
export function LandingMenu({ signedIn = false }: { signedIn?: boolean }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "Close menu" : "Open menu"}
        className="flex h-10 w-10 touch-manipulation items-center justify-center rounded-lg text-(--color-text) hover:bg-(--color-bg)"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          {open ? (
            <>
              <path d="M6 6l12 12" />
              <path d="M18 6L6 18" />
            </>
          ) : (
            <>
              <path d="M4 7h16" />
              <path d="M4 12h16" />
              <path d="M4 17h16" />
            </>
          )}
        </svg>
      </button>

      {open && (
        <nav
          id={panelId}
          aria-label="Page sections"
          className="absolute inset-x-0 top-full border-b border-(--color-border) bg-(--color-surface) px-4 pb-4 pt-2 shadow-lg"
        >
          <ul className="flex flex-col">
            {LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-lg px-3 py-3 text-base font-medium text-(--color-text) hover:bg-(--color-bg)"
                >
                  {link.label}
                </a>
              </li>
            ))}
            <li>
              <Link
                href={signedIn ? "/dashboard" : "/login"}
                onClick={() => setOpen(false)}
                className="block rounded-lg px-3 py-3 text-base font-medium text-(--color-text) hover:bg-(--color-bg)"
              >
                {signedIn ? "Go to dashboard" : "Log in"}
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </div>
  );
}
