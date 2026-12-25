"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { LoadingState } from "@/components/ui/Alert";

const POLL_INTERVAL_MS = 4000;
// Re-render the server page about once a minute while processing. The page
// sweeps stale audits (see lib/audits/staleSweep.ts), so a run that died
// from a server restart turns into the Retry screen by itself instead of
// leaving this spinner up forever.
const REFRESH_EVERY_N_POLLS = 15;

export function ProcessingView({ auditId }: { auditId: string }) {
  const router = useRouter();
  const [message, setMessage] = useState("Analyzing your brand across all eight dimensions…");
  const triggeredRef = useRef(false);

  useEffect(() => {
    if (!triggeredRef.current) {
      triggeredRef.current = true;
      // Fire the processing request; we don't block the UI on its
      // response — the poll below picks up the status change whenever it
      // lands, whether this fetch resolves, times out, or the tab reloads.
      fetch(`/api/audits/${auditId}/process`, { method: "POST" }).catch(() => {
        // Network hiccup — the poll loop will keep checking regardless.
      });
    }

    const supabase = createClient();
    let polls = 0;
    const interval = setInterval(async () => {
      polls += 1;
      if (polls % REFRESH_EVERY_N_POLLS === 0) router.refresh();
      const { data } = await supabase.from("audits").select("status").eq("id", auditId).maybeSingle();
      if (data?.status === "completed" || data?.status === "failed") {
        clearInterval(interval);
        router.refresh();
      }
    }, POLL_INTERVAL_MS);

    const messages = [
      "Analyzing your brand across all eight dimensions…",
      "Reviewing your website and public evidence…",
      "Identifying strengths and weaknesses…",
      "Building your prioritized recommendations…",
      "Putting together your 30-day action plan…",
    ];
    let i = 0;
    const messageInterval = setInterval(() => {
      i = (i + 1) % messages.length;
      setMessage(messages[i]);
    }, 6000);

    return () => {
      clearInterval(interval);
      clearInterval(messageInterval);
    };
  }, [auditId, router]);

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-5 rounded-2xl border border-(--color-border) bg-(--color-surface) p-8 text-center shadow-sm sm:p-12">
      <LoadingState label={message} />
      <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-(--color-border)" aria-hidden="true">
        <div className="bs-progress h-full w-1/3 rounded-full bg-linear-to-r from-(--color-blue) to-(--color-cyan)" />
      </div>
      <p className="max-w-sm text-sm leading-relaxed text-(--color-text-secondary)">
        This usually takes a couple of minutes. You can leave this page. Your audit will be waiting when you come back.
      </p>
    </div>
  );
}
