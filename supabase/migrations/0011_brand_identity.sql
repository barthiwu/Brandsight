-- BrandSight V1 — Migration 0011
-- Brand identity for personalised reports: a logo and an accent colour per
-- brand, used on the PDF cover and report.
--
--   logo_path           storage path (bucket brand-assets) of a normalised PNG
--   logo_source         'upload' (owner uploaded it), 'website' (found on the
--                       brand's own site), 'none' (owner removed it; never
--                       auto-detect again)
--   accent_color        #RRGGBB, or null (the report then uses BrandSight blue)
--   accent_manual       true when the owner picked the colour; auto-detection
--                       never overwrites a manual choice
--   identity_checked_at last automatic website check, so the site is not
--                       fetched on every audit
--
-- Existing row-level security on public.brands covers the new columns
-- (policies are per row, not per column). Re-runnable.

alter table public.brands
  add column if not exists logo_path text,
  add column if not exists logo_source text,
  add column if not exists accent_color text,
  add column if not exists accent_manual boolean not null default false,
  add column if not exists identity_checked_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'brands_logo_source_check') then
    alter table public.brands
      add constraint brands_logo_source_check
      check (logo_source is null or logo_source in ('upload', 'website', 'none'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'brands_accent_color_check') then
    alter table public.brands
      add constraint brands_accent_color_check
      check (accent_color is null or accent_color ~ '^#[0-9A-Fa-f]{6}$');
  end if;
end $$;
