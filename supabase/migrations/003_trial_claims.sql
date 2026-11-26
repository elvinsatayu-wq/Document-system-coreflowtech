-- =====================================================================================
-- Migration 003: free trial abuse prevention (one free trial per tax ID).
--
-- For a project already set up with supabase/schema.sql and 002_free_trial.sql. Run this
-- file once in the SQL Editor (Supabase Dashboard -> SQL Editor -> New query -> paste ->
-- Run). It is self-contained and runs in one transaction: if any step fails, nothing is
-- changed. Running it again changes nothing.
--
-- What changes:
--   * New table public.trial_claims (tax_id unique, company_id, phone, device_fingerprint,
--     created_at). Only database functions use it; no account can read it through the API.
--     Tax IDs that companies already saved are copied in (the oldest company owns each).
--   * save_company() removes spaces and dashes from the tax ID, claims it for the company
--     the first time it is saved, and sets a company on trial to 'expired' at once when it
--     saves a tax ID that another company already claimed. The details are still saved.
--   * Companies already on trial with a duplicate tax ID are NOT changed by this migration;
--     list them with the query at the end of this file if you want to review them.
-- =====================================================================================

begin;

-- ------------------------------------------------------------------ table
create table if not exists public.trial_claims (
  id                 uuid primary key default gen_random_uuid(),
  tax_id             text not null constraint trial_claims_tax_id_key unique
                       constraint trial_claims_tax_id_check check (tax_id ~ '^[0-9]{13}$'),
  company_id         uuid references public.companies (id) on delete set null,
  phone              text,
  device_fingerprint text,
  created_at         timestamptz not null default now()
);

insert into public.trial_claims (tax_id, company_id, phone, created_at)
select distinct on (tax_id) tax_id, id, phone, created_at
from public.companies where tax_id is not null
order by tax_id, created_at, id
on conflict (tax_id) do nothing;

alter table public.trial_claims enable row level security; -- no policies: functions only
revoke all on public.trial_claims from public, anon, authenticated;

-- ------------------------------------------------------------------ functions
/** A tax ID as typed, without spaces and dashes: '0-1055-12345-67-8' -> '0105512345678'. */
create or replace function public.normalize_tax_id(p text) returns text
language sql immutable set search_path = public, pg_temp
as $$ select regexp_replace(coalesce(p, ''), '[[:space:]‐‑‒–—−-]', '', 'g') $$;

/**
 * Saves the company details (admin). Also enforces one free trial per tax ID: the first
 * company to save a tax ID claims it in trial_claims, and a company on trial that saves a
 * tax ID claimed by another company is set to 'expired' at once (its details are still
 * saved). Returns the company id; read subscription_status afterwards to see which happened.
 */
create or replace function public.save_company(p jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_address text := btrim(coalesce(p ->> 'address', ''));
  -- Dashes and spaces are allowed when typing (0-1055-12345-67-8); only the digits are kept.
  v_tax_id text := public.normalize_tax_id(p ->> 'tax_id');
  v_branch text := coalesce(nullif(btrim(coalesce(p ->> 'branch', '')), ''), 'สำนักงานใหญ่');
  v_phone text := nullif(btrim(coalesce(p ->> 'phone', '')), '');
  v_fingerprint text := nullif(left(btrim(coalesce(p ->> 'device_fingerprint', '')), 128), '');
  v_old_tax_id text;
  v_status text;
  v_claimed_by uuid;
begin
  -- Admin of the company; edits only their own company.
  perform public.require_admin();
  v_id := public.app_company();
  if v_name = '' then raise exception 'กรุณากรอกชื่อบริษัท'; end if;
  if v_address = '' then raise exception 'กรุณากรอกที่อยู่บริษัท'; end if;
  if v_tax_id !~ '^[0-9]{13}$' then raise exception 'เลขผู้เสียภาษีต้องเป็นตัวเลข 13 หลัก'; end if;

  select tax_id, subscription_status into v_old_tax_id, v_status
  from public.companies where id = v_id for update;

  update public.companies set
    name = v_name, address = v_address, tax_id = v_tax_id, branch = v_branch,
    phone = v_phone,
    email = nullif(p ->> 'email', ''),
    logo_url = nullif(p ->> 'logo_url', ''),
    bank_name = nullif(p ->> 'bank_name', ''),
    bank_account_name = nullif(p ->> 'bank_account_name', ''),
    bank_account_no = nullif(p ->> 'bank_account_no', ''),
    vat_registered = coalesce((p ->> 'vat_registered')::boolean, true)
  where id = v_id;

  -- The first company to save a tax ID claims it. A concurrent save of the same tax ID
  -- waits here for the other transaction and then sees its claim.
  insert into public.trial_claims (tax_id, company_id, phone, device_fingerprint)
  values (v_tax_id, v_id, v_phone, v_fingerprint)
  on conflict (tax_id) do nothing;

  -- Checked only when the tax ID changes, so a trial the super admin gives back on purpose
  -- (set_company_subscription) is not taken away again by the next save.
  if v_status = 'trial' and v_tax_id is distinct from v_old_tax_id then
    select company_id into v_claimed_by from public.trial_claims where tax_id = v_tax_id;
    if v_claimed_by is distinct from v_id then
      update public.companies set subscription_status = 'expired' where id = v_id;
    end if;
  end if;
  return v_id;
end $$;

-- ------------------------------------------------------------------ privileges
revoke all on function public.normalize_tax_id(text) from public, anon;
grant execute on function public.save_company(jsonb) to authenticated;

commit;

-- Optional review (read only): companies on trial whose tax ID another company claimed first.
-- select c.id, c.name, c.tax_id, c.subscription_status, t.company_id as claimed_by
-- from public.companies c join public.trial_claims t on t.tax_id = c.tax_id
-- where t.company_id is distinct from c.id and c.subscription_status = 'trial';
