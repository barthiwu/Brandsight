"use client";

import { useRef, useState, useTransition } from "react";
import { useActionState } from "react";
import {
  sectionsFor,
  questionsForSection,
  isSectionComplete,
  type AuditSource,
  type QuestionDefinition,
} from "@/lib/questions/config";
import { QuestionField } from "./QuestionField";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Input } from "@/components/ui/Field";
import { CompetitorsSection } from "@/components/brand/CompetitorsSection";
import { SocialProfilesSection } from "@/components/brand/SocialProfilesSection";
import { AssetUploadField } from "./AssetUploadField";
import { useAuditAssets, type UploadedAsset } from "./useAuditAssets";
import { ScreenshotSlot, SOCIAL_CAPTURE_GUIDE, PROSPECT_SOCIAL_CAPTURE_GUIDE } from "./ScreenshotSlot";
import { MAX_SCREENSHOTS_PER_COMPETITOR, MAX_SCREENSHOTS_PER_PROFILE, buildAssetType } from "@/lib/assets/assetKinds";
import { saveAuditResponsesAction, submitAuditForProcessingAction, type ActionState } from "@/lib/actions/audits";
import {
  updateBrandWebsiteAction,
  addCompetitorAction,
  updateCompetitorAction,
  removeCompetitorAction,
  addSocialProfileAction,
  removeSocialProfileAction,
} from "@/lib/actions/brands";
import type { Tables } from "@/types/database";

const SECTION_TITLES: Record<QuestionDefinition["section"], string> = {
  business: "Your business",
  objectives: "Your goals",
  audience: "Your audience",
  marketing: "Your marketing today",
  competitors: "Competitors",
  digital: "Website & social",
};

// An outside-in review is answered from what the reviewer can see, so the
// step names say that instead of "your".
const PROSPECT_SECTION_TITLES: Record<QuestionDefinition["section"], string> = {
  ...SECTION_TITLES,
  business: "The business",
  audience: "Who they target",
  marketing: "What you can see",
};

const initialSubmitState: ActionState = {};

export function OnboardingWizard({
  auditId,
  brandId,
  auditType,
  auditSource = "self",
  initialAnswers,
  websiteUrl,
  competitors,
  socialProfiles,
  assets = [],
}: {
  auditId: string;
  brandId: string;
  auditType: "quick" | "deep";
  /** "prospect" = an admin's outside-in review: a shorter, observation-based question set. */
  auditSource?: AuditSource;
  initialAnswers: Record<string, unknown>;
  websiteUrl: string | null;
  competitors: Tables<"competitors">[];
  socialProfiles: Tables<"social_profiles">[];
  /** Files already uploaded to this draft, so they stay visible (and removable) after a reload. */
  assets?: UploadedAsset[];
}) {
  // One upload state for the whole draft, shared by each competitor's card,
  // each social account's card and the general upload area.
  const uploader = useAuditAssets(auditId, assets);
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, unknown>>(initialAnswers);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [, startTransition] = useTransition();
  // Keyed by question_key, NOT a single shared timer. A single shared
  // debounceRef (the original implementation) meant editing ANY field
  // cleared and replaced the pending save for whichever field was
  // previously scheduled — so filling several fields within the same 600ms
  // window (completely normal for anyone typing at a reasonable pace, and
  // near-guaranteed for the E2E test's scripted fills) silently dropped
  // every field's save except whichever one last happened to sit quiet for
  // 600ms. Found live: a real Quick Audit submission was rejected as
  // missing every required field, including ones definitely filled in,
  // because almost none of them ever actually reached the database.
  const pendingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const pendingFlushersRef = useRef<Map<string, () => Promise<void>>>(new Map());
  const [submitState, submitAction, isSubmitting] = useActionState(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- useActionState requires the (prevState) signature even though this action ignores it
    async (_prev: ActionState) => submitAuditForProcessingAction(auditId),
    initialSubmitState
  );

  const sections = sectionsFor(auditSource);
  const titles = auditSource === "prospect" ? PROSPECT_SECTION_TITLES : SECTION_TITLES;
  const section = sections[stepIndex];
  const questions = questionsForSection(section, auditSource);

  function scheduleSave(section: QuestionDefinition["section"], key: string, value: unknown) {
    const timers = pendingTimersRef.current;
    const existingTimer = timers.get(key);
    if (existingTimer) clearTimeout(existingTimer);
    setSaveState("saving");

    const doSave = async () => {
      timers.delete(key);
      pendingFlushersRef.current.delete(key);
      const result = await saveAuditResponsesAction({
        audit_id: auditId,
        responses: [{ section, question_key: key, answer: value }],
      });
      setSaveState(result.ok ? "saved" : "error");
    };

    pendingFlushersRef.current.set(key, doSave);
    timers.set(
      key,
      setTimeout(() => {
        startTransition(() => {
          doSave();
        });
      }, 600)
    );
  }

  // Called before advancing/going back/submitting so a field edited just
  // before that click doesn't lose its still-debouncing save to a
  // navigation race — per-field debouncing alone fixes cross-field
  // cancellation, but a save that simply hasn't fired yet by the time the
  // user moves on is still a real gap without this.
  async function flushPendingSaves() {
    const timers = pendingTimersRef.current;
    const flushers = pendingFlushersRef.current;
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    const pending = Array.from(flushers.values());
    flushers.clear();
    await Promise.all(pending.map((flush) => flush()));
  }

  function handleChange(question: QuestionDefinition, value: unknown) {
    setAnswers((prev) => ({ ...prev, [question.question_key]: value }));
    scheduleSave(question.section, question.question_key, value);
  }

  const requiredMissing = !isSectionComplete(section, answers, auditSource);
  const isLastStep = stepIndex === sections.length - 1;
  const allRequiredComplete = sections.every((s) => isSectionComplete(s, answers, auditSource));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-(--color-text)">
            Step {stepIndex + 1} of {sections.length}
          </span>
          <span aria-live="polite" className="text-xs text-(--color-text-secondary)">
            {saveState === "saving" && "Saving…"}
            {saveState === "saved" && "All changes saved"}
            {saveState === "error" && <span className="text-(--color-danger-text)">Could not save. Check your connection.</span>}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-(--color-border)" aria-hidden="true">
          <div
            className="h-full rounded-full bg-linear-to-r from-(--color-blue) to-(--color-cyan) transition-all"
            style={{ width: `${((stepIndex + 1) / sections.length) * 100}%` }}
          />
        </div>
        <ol className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" aria-label="Onboarding steps">
          {sections.map((s, i) => (
            <li key={s} className="shrink-0">
              <button
                type="button"
                onClick={() => setStepIndex(i)}
                aria-current={i === stepIndex ? "step" : undefined}
                className={`whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-medium transition-colors ${
                  i === stepIndex
                    ? "bg-(--color-blue) text-white"
                    : isSectionComplete(s, answers, auditSource)
                      ? "bg-(--color-success)/10 text-(--color-success-text)"
                      : "bg-(--color-border) text-(--color-text-secondary) hover:text-(--color-text)"
                }`}
              >
                {isSectionComplete(s, answers, auditSource) && i !== stepIndex ? "✓ " : `${i + 1}. `}
                {titles[s]}
                {(s === "competitors" || s === "digital") && <span className="ml-1 text-[10px] opacity-75">(optional)</span>}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex flex-col gap-5 rounded-2xl border border-(--color-border) bg-(--color-surface) p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-(--color-text)">{titles[section]}</h2>

        {section === "competitors" && (
          <CompetitorsSection
            competitors={competitors}
            addAction={addCompetitorAction.bind(null, brandId)}
            updateAction={updateCompetitorAction.bind(null, brandId)}
            removeAction={async (id) => {
              await removeCompetitorAction(brandId, id);
              uploader.forget(buildAssetType("competitor_screenshot", id));
            }}
            renderScreenshots={
              auditType === "deep"
                ? (c) => (
                    <ScreenshotSlot
                      uploader={uploader}
                      kind="competitor_screenshot"
                      id={c.id}
                      max={MAX_SCREENSHOTS_PER_COMPETITOR}
                      accountLabel={`competitor ${c.name}`}
                      hint={`Up to ${MAX_SCREENSHOTS_PER_COMPETITOR} screenshots of ${c.name}'s social pages: the top of their profile, their post grid, and one or two posts. They are read together as one profile.`}
                    />
                  )
                : undefined
            }
            screenshotSummary={
              auditType === "deep"
                ? (c) => {
                    const n = uploader.assets.filter((a) => a.asset_type === buildAssetType("competitor_screenshot", c.id)).length;
                    return `${n} of ${MAX_SCREENSHOTS_PER_COMPETITOR} screenshots`;
                  }
                : undefined
            }
          />
        )}

        {section === "digital" && (
          <div className="flex flex-col gap-6">
            <WebsiteField brandId={brandId} initialUrl={websiteUrl} />
            <SocialProfilesSection
              profiles={socialProfiles}
              addAction={addSocialProfileAction.bind(null, brandId)}
              removeAction={async (id) => {
                await removeSocialProfileAction(brandId, id);
                uploader.forget(buildAssetType("social_screenshot", id));
              }}
              renderExtras={
                auditType === "deep"
                  ? (p) => (
                      <ScreenshotSlot
                        uploader={uploader}
                        kind="social_screenshot"
                        id={p.id}
                        max={MAX_SCREENSHOTS_PER_PROFILE}
                        accountLabel={`${p.platform} ${p.handle ?? ""}`.trim()}
                        hint={`Up to ${MAX_SCREENSHOTS_PER_PROFILE} screenshots of this account. ${auditSource === "prospect" ? PROSPECT_SOCIAL_CAPTURE_GUIDE : SOCIAL_CAPTURE_GUIDE}`}
                      />
                    )
                  : undefined
              }
            />
            {auditType === "deep" && (
              <>
                <Alert tone="info">
                  {auditSource === "prospect" ? (
                    <>
                      This review reads the prospect&apos;s website and tries to read the public page of every social account you list, theirs and
                      their competitors&apos;. Instagram, Facebook and TikTok often block that for automated visitors, so the audit also looks the
                      username up through web search, which usually gives only the bio and headline numbers. Screenshots you take of their public
                      pages are the reliable route: add up to {MAX_SCREENSHOTS_PER_PROFILE} to each of their accounts above, up to{" "}
                      {MAX_SCREENSHOTS_PER_COMPETITOR} to each competitor, plus graphics and videos below. Anything with no real evidence behind it
                      is shown as N/A rather than given a made-up score.
                    </>
                  ) : (
                    <>
                  Deep audits fetch and analyze your website directly and try to read the public page of every
                  social account you list, yours and your competitors&apos;. Instagram, Facebook and TikTok often block
                  that for automated visitors, so the audit also looks the username up through web search, which usually
                  gives only the bio and headline numbers. Screenshots are the reliable route: add up to{" "}
                  {MAX_SCREENSHOTS_PER_PROFILE} to each of your accounts above, up to {MAX_SCREENSHOTS_PER_COMPETITOR} to each
                  competitor, plus graphics and videos below. Anything with no real evidence behind it is shown as N/A rather
                  than given a made-up score.
                    </>
                  )}
                </Alert>
                <AssetUploadField uploader={uploader} prospect={auditSource === "prospect"} />
              </>
            )}
          </div>
        )}

        {section !== "competitors" && section !== "digital" && (
          <div className="flex flex-col gap-5">
            {questions.map((q) => (
              <QuestionField key={q.question_key} question={q} value={answers[q.question_key]} answers={answers} onChange={(v) => handleChange(q, v)} />
            ))}
          </div>
        )}
      </div>

      {submitState.error && <Alert tone="error">{submitState.error}</Alert>}

      <div className="flex items-center justify-between border-t border-(--color-border) pt-5">
        <Button
          type="button"
          variant="secondary"
          disabled={stepIndex === 0}
          onClick={async () => {
            await flushPendingSaves();
            setStepIndex((i) => i - 1);
          }}
        >
          Back
        </Button>

        {isLastStep ? (
          <Button
            type="button"
            isLoading={isSubmitting}
            disabled={!allRequiredComplete}
            onClick={async () => {
              // Flush before submitting: submitAuditForProcessingAction
              // re-validates from the database, so a field edited just
              // before this click must have actually reached it first —
              // see flushPendingSaves' own comment for why this matters.
              // submitAction (from useActionState) ignores its payload and
              // just calls submitAuditForProcessingAction(auditId), so
              // calling it directly here — instead of wiring it as a
              // <form action={submitAction}> — is equivalent and lets this
              // await the flush first.
              await flushPendingSaves();
              submitAction();
            }}
          >
            Submit for analysis
          </Button>
        ) : (
          <Button
            type="button"
            onClick={async () => {
              await flushPendingSaves();
              setStepIndex((i) => i + 1);
            }}
            disabled={requiredMissing && section !== "competitors" && section !== "digital"}
          >
            Next
          </Button>
        )}
      </div>
      {!allRequiredComplete && isLastStep && (
        <p className="text-right text-xs text-(--color-text-secondary)">
          Fill in the required fields in every step before submitting.
        </p>
      )}
    </div>
  );
}

function WebsiteField({ brandId, initialUrl }: { brandId: string; initialUrl: string | null }) {
  const [state, formAction, isPending] = useActionState(updateBrandWebsiteAction.bind(null, brandId), {} as ActionState);
  return (
    <form action={formAction} className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-3" noValidate>
      <div className="flex-1">
        <Input label="Website" name="website_url" type="url" placeholder="https://" defaultValue={initialUrl ?? ""} />
      </div>
      <Button type="submit" variant="secondary" isLoading={isPending}>
        Save website
      </Button>
      {state.error && <span className="text-xs text-(--color-danger)">{state.error}</span>}
    </form>
  );
}
