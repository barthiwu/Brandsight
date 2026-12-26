-- Outside-in ("prospect") audits.
--
-- An audit is either a business reviewing itself ('self', the default and
-- everything that existed before this migration) or a review of a business
-- that did not take part, run by an admin from public information only
-- ('prospect'). Prospect audits use a shorter question set, treat unknowns
-- as missing evidence, and are labelled "outside-in" in the report.
--
-- Only admins can create or submit one: that is enforced in the server
-- actions (admin status comes from the ADMIN_EMAILS env var, which the
-- database cannot see). The column itself is just a label.

alter table public.audits
  add column if not exists audit_source text not null default 'self'
  check (audit_source in ('self', 'prospect'));
