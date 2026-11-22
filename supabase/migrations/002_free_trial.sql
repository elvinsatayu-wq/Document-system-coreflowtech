-- =====================================================================================
-- Migration 002: 7-day free trial without approval.
--
-- For a project already set up with supabase/schema.sql. Run this file once in the
-- SQL Editor (Supabase Dashboard -> SQL Editor -> New query -> paste -> Run).
-- It is self-contained (no need to run schema.sql again) and runs in one transaction:
-- if any step fails, nothing is changed. Running it again changes nothing.
--
-- What changes:
--   * companies.subscription_status ('trial' | 'active' | 'expired', default 'trial') and
--     companies.trial_ends_at (default now() + 7 days).
--     Companies that exist before this migration are set to 'active', so current
--     customers are not locked out. New companies start on a 7-day trial.
--   * Sign-up with a company name creates that company on a trial and makes the account
--     its admin straight away (no approval). Sign-up without one stays pending.
--   * A company whose trial has ended, or that is 'expired', is read only: it still sees
--     all its data but cannot create, edit or delete documents, customers, products or
--     company settings (checked in every write function, in RLS and in a trigger).
--   * Super admin: list_companies() also returns the subscription, and
--     set_company_subscription() activates, expires or extends a company.
-- =====================================================================================

begin;

-- ------------------------------------------------------------------ companies: columns
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'companies' and column_name = 'subscription_status'
  ) then
    alter table public.companies add column subscription_status text not null default 'trial'
      constraint companies_subscription_status_check
      check (subscription_status in ('trial', 'active', 'expired'));
    -- Existing companies are paying customers already: keep them working.
    update public.companies set subscription_status = 'active';
  end if;
end $$;

alter table public.companies
  add column if not exists trial_ends_at timestamptz not null default now() + interval '7 days';

-- ------------------------------------------------------------------ write check
/**
 * The signed-in account's company may still change data: paid ('active'), or on a trial
 * that has not ended. Expired companies are read only. False without a company.
 */
create or replace function public.app_can_write() returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.companies c
    where c.id = public.app_company()
      and (c.subscription_status = 'active'
           or (c.subscription_status = 'trial' and c.trial_ends_at > now()))
  )
$$;

/** Raises the "trial over" business error when the company is read only. */
create or replace function public.require_can_write() returns void
language plpgsql stable security definer set search_path = public, pg_temp
as $$
begin
  if not public.app_can_write() then
    raise exception 'ช่วงทดลองใช้ฟรีหรืออายุการใช้งานหมดแล้ว ดูข้อมูลเดิมได้แต่สร้างหรือแก้ไขไม่ได้ กรุณาติดต่อทางเพจเพื่อเปิดใช้งานต่อ';
  end if;
end $$;

-- Every function that writes business data (save_document, save_receipt, delete_document,
-- save_company, ...) calls one of these two, so both also stop writes once expired.
create or replace function public.require_member() returns void
language plpgsql stable security definer set search_path = public, pg_temp
as $$
begin
  if not public.is_member() then
    raise exception 'ไม่มีสิทธิ์ทำรายการนี้ กรุณาติดต่อผู้ดูแลระบบ';
  end if;
  perform public.require_can_write();
end $$;

create or replace function public.require_admin() returns void
language plpgsql stable security definer set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ทำรายการนี้ได้';
  end if;
  perform public.require_can_write();
end $$;

-- ------------------------------------------------------------------ sign-up
/**
 * Creates the profile of a new auth user. The very first account becomes the super admin.
 * Later accounts that sign up with a company name get that company on a 7-day free trial
 * and become its admin right away; without a company name they wait for approval.
 */
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_first boolean;
  v_company_name text := left(btrim(coalesce(new.raw_user_meta_data ->> 'company_name', '')), 200);
  v_company uuid;
begin
  perform pg_advisory_xact_lock(hashtext('profiles_first_admin'));
  v_first := not exists (select 1 from public.profiles where is_super_admin);
  if not v_first and v_company_name <> '' then
    -- Column defaults start the trial: subscription_status 'trial', trial_ends_at now() + 7 days.
    insert into public.companies (name) values (v_company_name) returning id into v_company;
  end if;
  insert into public.profiles (id, email, full_name, role, company_id, is_super_admin)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when v_first or v_company is not null then 'admin' else 'pending' end,
    v_company,
    v_first
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- ------------------------------------------------------------------ super admin
drop function if exists public.list_companies(); -- the result columns changed
create or replace function public.list_companies()
returns table (
  id uuid, name text, member_count integer,
  subscription_status text, trial_ends_at timestamptz, created_at timestamptz
)
language plpgsql stable security definer set search_path = public, pg_temp
as $$
begin
  perform public.require_super_admin();
  return query
    select c.id, c.name, (select count(*)::int from public.profiles p where p.company_id = c.id),
      c.subscription_status, c.trial_ends_at, c.created_at
    from public.companies c order by c.created_at, c.id;
end $$;

/**
 *   'active'                    : paid, no end date
 *   'expired'                   : read only now
 *   'trial' with p_extend_days  : back on trial, p_extend_days more from the later of now
 *                                 and the current end (1-365 days)
 */
create or replace function public.set_company_subscription(
  p_company uuid, p_status text, p_extend_days integer default null
) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  perform public.require_super_admin();
  if p_status is null or p_status not in ('trial', 'active', 'expired') then
    raise exception 'สถานะการใช้งานไม่ถูกต้อง';
  end if;
  if p_status = 'trial' and (p_extend_days is null or p_extend_days not between 1 and 365) then
    raise exception 'จำนวนวันที่ต่ออายุต้องอยู่ระหว่าง 1-365 วัน';
  end if;
  update public.companies set
    subscription_status = p_status,
    trial_ends_at = case
      when p_status = 'trial' then greatest(trial_ends_at, now()) + make_interval(days => p_extend_days)
      else trial_ends_at
    end
  where id = p_company;
  if not found then raise exception 'ไม่พบบริษัทนี้'; end if;
end $$;

-- ------------------------------------------------------------------ customers & products: RLS
/**
 * Stops every insert, update and delete of a read-only company with the clear "trial over"
 * message (RLS alone would say "permission denied" or quietly skip updates and deletes).
 * The RLS policies below also refuse any new or changed row (with check).
 */
create or replace function public.guard_company_write() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null and public.is_member() then
    perform public.require_can_write();
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array['customers', 'products'] loop
    execute format('drop trigger if exists guard_company_write on public.%I', t);
    execute format(
      'create trigger guard_company_write before insert or update or delete on public.%I
         for each row execute function public.guard_company_write()', t);
    execute format('drop policy if exists "members insert" on public.%I', t);
    execute format('drop policy if exists "members update" on public.%I', t);
    execute format('drop policy if exists "admins delete" on public.%I', t);
    execute format(
      'create policy "members insert" on public.%I for insert to authenticated
         with check (company_id = public.app_company() and public.app_can_write())', t);
    execute format(
      'create policy "members update" on public.%I for update to authenticated
         using (company_id = public.app_company())
         with check (company_id = public.app_company() and public.app_can_write())', t);
    execute format(
      'create policy "admins delete" on public.%I for delete to authenticated
         using (company_id = public.app_company() and public.is_admin())', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ privileges
revoke all on function
  public.app_can_write(), public.require_can_write(), public.list_companies(),
  public.set_company_subscription(uuid, text, integer), public.guard_company_write()
from public, anon;
grant execute on function
  public.app_can_write(), public.list_companies(), public.set_company_subscription(uuid, text, integer)
to authenticated;

commit;
