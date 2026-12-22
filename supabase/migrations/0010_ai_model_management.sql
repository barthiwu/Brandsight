-- BrandSight V1 — Migration 0010
-- Self-maintaining AI model selection.
--
-- OpenAI retires and replaces models on a rolling basis (a model name this
-- app depended on, gpt-5.5-mini, already stopped existing once). Instead of
-- a model hard-wired in an env var that silently goes stale, the app keeps
-- the ACTIVE model here, checks OpenAI's model list daily, warns about
-- announced shutdowns, and — only after a real test call through the same
-- structured-output path production uses succeeds — switches to a newer model
-- in the same cost tier. See src/lib/ai/modelRegistry.ts.
--
-- Both tables are server-only: RLS is enabled with NO policies, so anon and
-- authenticated users are fully denied; only the service role (server code)
-- can read or write them. Same pattern as rate_limit_events.

create table if not exists public.ai_model_state (
  -- Single-row table: the primary key can only ever be `true`.
  id boolean primary key default true check (id),
  active_model text not null,
  previous_model text,
  -- 'auto': switch to a tested newer same-tier model on its own.
  -- 'manual': still check and test candidates, but never switch by itself.
  mode text not null default 'auto' check (mode in ('auto', 'manual')),
  last_checked_at timestamptz,
  last_check_summary jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

comment on table public.ai_model_state is
  'Single row: the AI model BrandSight currently uses, the previous one (for rollback), update mode, and the last daily check result.';

create table if not exists public.ai_model_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in (
    'switch', 'rollback', 'failover', 'candidate_failed',
    'shutdown_warning', 'mode_change', 'env_override'
  )),
  from_model text,
  to_model text,
  detail text
);

create index if not exists ai_model_events_created_idx
  on public.ai_model_events (created_at desc);

comment on table public.ai_model_events is
  'Audit trail of every automatic or manual change to the active AI model, plus shutdown warnings and failed candidate tests.';

alter table public.ai_model_state enable row level security;
alter table public.ai_model_events enable row level security;
