-- ============================================================================
--  RahatHesab — ADMIN PANEL (əlavə/sonradan işə salına bilən skript)
--  ---------------------------------------------------------------------------
--  Bu fayl schema.sql-dən SONRA bir dəfə işə salınır (Supabase → SQL Editor).
--  Tam idempotentdir: təkrar işə salmaq təhlükəsizdir.
--
--  Nə edir:
--    • businesses cədvəlinə status sütunu əlavə edir (active/suspended/closed)
--    • admin_users / admin_sessions / admin_login_attempts / admin_audit cədvəlləri
--    • admin RPC-ləri (security definer) — yalnız tokenlə işləyir
--    • dayandırılmış/bağlanmış bizneslərin istifadəçilər üçün kilidlənməsi
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
--  1. Biznes statusu
-- ---------------------------------------------------------------------------
alter table public.businesses add column if not exists status text not null default 'active';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'businesses_status_chk'
      and conrelid = 'public.businesses'::regclass
  ) then
    alter table public.businesses
      add constraint businesses_status_chk check (status in ('active', 'suspended', 'closed'));
  end if;
end
$$;

update public.businesses set status = 'active' where status is null;

create index if not exists businesses_status_idx on public.businesses (status);

-- ---------------------------------------------------------------------------
--  2. Admin cədvəlləri
-- ---------------------------------------------------------------------------
create table if not exists public.admin_users (
  id            uuid primary key default gen_random_uuid(),
  username      text not null unique check (length(trim(username)) between 3 and 64),
  password_hash text not null,
  is_active     boolean not null default true,
  last_login_at timestamptz,
  created_at    timestamptz not null default now()
);

create table if not exists public.admin_sessions (
  token      uuid primary key default gen_random_uuid(),
  admin_id   uuid not null references public.admin_users(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '8 hours'),
  created_at timestamptz not null default now()
);

create index if not exists admin_sessions_admin_idx on public.admin_sessions (admin_id);
create index if not exists admin_sessions_expires_idx on public.admin_sessions (expires_at);

create table if not exists public.admin_login_attempts (
  id         bigserial primary key,
  username   text,
  ok         boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists admin_login_attempts_time_idx on public.admin_login_attempts (created_at desc);

create table if not exists public.admin_audit (
  id         bigserial primary key,
  admin_id   uuid references public.admin_users(id) on delete set null,
  action     text not null,
  detail     text,
  created_at timestamptz not null default now()
);

-- Admin cədvəlləri birbaşa oxuna bilməz — yalnız security definer funksiyalarla.
alter table public.admin_users          enable row level security;
alter table public.admin_sessions       enable row level security;
alter table public.admin_login_attempts enable row level security;
alter table public.admin_audit          enable row level security;

revoke all on table public.admin_users          from anon, authenticated;
revoke all on table public.admin_sessions       from anon, authenticated;
revoke all on table public.admin_login_attempts from anon, authenticated;
revoke all on table public.admin_audit          from anon, authenticated;

-- ---------------------------------------------------------------------------
--  3. Şifrə köməkçiləri (pgcrypto "public" və ya "extensions" sxemində ola bilər)
-- ---------------------------------------------------------------------------
create or replace function public.admin_hash_password(p_password text)
returns text
language sql
volatile
set search_path = public, extensions, pg_temp
as $$
  select crypt(coalesce(p_password, ''), gen_salt('bf', 10));
$$;

create or replace function public.admin_check_password(p_password text, p_hash text)
returns boolean
language sql
volatile
set search_path = public, extensions, pg_temp
as $$
  select coalesce(crypt(coalesce(p_password, ''), p_hash) = p_hash, false);
$$;

revoke all on function public.admin_hash_password(text) from public, anon, authenticated;
revoke all on function public.admin_check_password(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
--  4. Default admin:  ad = sahibkarliq   şifrə = 0618
--     (şifrə bcrypt hash kimi saxlanılır, açıq mətn deyil)
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from public.admin_users where lower(username) = 'sahibkarliq') then
    insert into public.admin_users (username, password_hash, is_active)
    values ('sahibkarliq', public.admin_hash_password('0618'), true);
  end if;
end
$$;

-- ---------------------------------------------------------------------------
--  5. Token yoxlaması
-- ---------------------------------------------------------------------------
create or replace function public.admin_require(p_token uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin uuid;
begin
  if p_token is null then
    raise exception 'ADMIN_NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  delete from public.admin_sessions where expires_at < now();

  select s.admin_id into v_admin
  from public.admin_sessions s
  join public.admin_users a on a.id = s.admin_id
  where s.token = p_token and s.expires_at > now() and a.is_active
  limit 1;

  if v_admin is null then
    raise exception 'ADMIN_SESSION_EXPIRED' using errcode = '42501';
  end if;

  return v_admin;
end;
$$;

create or replace function public.admin_login(p_username text, p_password text)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name     text := lower(regexp_replace(coalesce(p_username, ''), '^\s+|\s+$', '', 'g'));
  v_admin    public.admin_users%rowtype;
  v_fails    integer;
  v_token    uuid;
  v_expires  timestamptz;
begin
  -- QEYD: uğursuz cəhd EXCEPTION ilə deyil, JSON nəticə ilə qaytarılır.
  -- EXCEPTION funksiyanın tranzaksiyasını geri qaytarır və cəhd sayğacı
  -- heç vaxt artmazdı — brute-force qorunması işləməzdi.
  if v_name = '' or coalesce(p_password, '') = '' then
    return json_build_object('ok', false, 'error', 'ADMIN_BAD_CREDENTIALS');
  end if;

  -- Köhnə yazılışları təmizləyirik
  delete from public.admin_login_attempts where created_at < now() - interval '2 hours';
  delete from public.admin_sessions where expires_at < now();

  -- Brute-force qorunması: son 10 dəqiqədə 10 uğursuz cəhd → müvəqqəti kilid
  select count(*) into v_fails
  from public.admin_login_attempts
  where ok = false and created_at > now() - interval '10 minutes';

  if v_fails >= 10 then
    return json_build_object('ok', false, 'error', 'ADMIN_TOO_MANY_ATTEMPTS');
  end if;

  select * into v_admin
  from public.admin_users a
  where lower(a.username) = v_name and a.is_active
  limit 1;

  if v_admin.id is null then
    insert into public.admin_login_attempts (username, ok) values (v_name, false);
    return json_build_object('ok', false, 'error', 'ADMIN_BAD_CREDENTIALS');
  end if;

  if not public.admin_check_password(p_password, v_admin.password_hash) then
    insert into public.admin_login_attempts (username, ok) values (v_name, false);
    return json_build_object('ok', false, 'error', 'ADMIN_BAD_CREDENTIALS');
  end if;

  v_token := gen_random_uuid();
  v_expires := now() + interval '8 hours';

  insert into public.admin_sessions (token, admin_id, expires_at)
  values (v_token, v_admin.id, v_expires);

  update public.admin_users set last_login_at = now() where id = v_admin.id;
  insert into public.admin_login_attempts (username, ok) values (v_name, true);
  insert into public.admin_audit (admin_id, action, detail) values (v_admin.id, 'login', 'Admin panelə giriş');

  return json_build_object(
    'ok', true,
    'token', v_token,
    'username', v_admin.username,
    'expires_at', v_expires
  );
end;
$$;

create or replace function public.admin_logout(p_token uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.admin_sessions where token = p_token;
end;
$$;

-- ---------------------------------------------------------------------------
--  6. Statistika
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats(p_token uuid)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin uuid := public.admin_require(p_token);
begin
  return json_build_object(
    'businesses',      (select count(*) from public.businesses),
    'active',          (select count(*) from public.businesses where status = 'active'),
    'suspended',       (select count(*) from public.businesses where status = 'suspended'),
    'closed',          (select count(*) from public.businesses where status = 'closed'),
    'users',           (select count(*) from public.profiles),
    'employees',       (select count(*) from public.employees),
    'activeEmployees', (select count(*) from public.employees where is_active),
    'payments',        (select count(*) from public.salary_payments),
    'paymentsTotal',   (select coalesce(sum(amount), 0) from public.salary_payments),
    'worklogs',        (select count(*) from public.work_logs),
    'notes',           (select count(*) from public.notes),
    'generated_at',    now()
  );
end;
$$;

-- ---------------------------------------------------------------------------
--  7. Biznes siyahısı (bütün istifadəçilərin biznesləri)
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_businesses(p_token uuid)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin uuid := public.admin_require(p_token);
begin
  return coalesce((
    select json_agg(row_to_json(t) order by t.created_at desc)
    from (
      select
        b.id,
        b.name,
        b.legal_name,
        b.email,
        b.phone,
        b.address,
        b.currency,
        b.status,
        b.owner_id,
        b.created_at,
        b.updated_at,
        coalesce(nullif(p.full_name, ''), '')                       as owner_name,
        coalesce(u.email, '')                                       as owner_email,
        (select count(*) from public.employees e where e.business_id = b.id)                       as employee_count,
        (select count(*) from public.employees e where e.business_id = b.id and e.is_active)        as active_employee_count,
        (select count(*) from public.salary_payments s where s.business_id = b.id)                  as payment_count,
        (select coalesce(sum(s.amount), 0) from public.salary_payments s where s.business_id = b.id) as payment_total,
        (select count(*) from public.work_logs w where w.business_id = b.id)                        as worklog_count,
        (select count(*) from public.notes n where n.business_id = b.id)                            as note_count,
        (select count(*) from public.leave_requests l where l.business_id = b.id and l.status = 'pending') as pending_leaves
      from public.businesses b
      left join public.profiles p on p.id = b.owner_id
      left join auth.users u on u.id = b.owner_id
    ) t
  ), '[]'::json);
end;
$$;

-- ---------------------------------------------------------------------------
--  8. İstifadəçilər (profiles + biznes sayı)
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_users(p_token uuid)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin uuid := public.admin_require(p_token);
begin
  return coalesce((
    select json_agg(row_to_json(t) order by t.created_at desc)
    from (
      select
        pr.id,
        coalesce(nullif(pr.full_name, ''), '') as full_name,
        coalesce(u.email, pr.email, '')        as email,
        pr.phone,
        pr.created_at,
        (select count(*) from public.businesses b where b.owner_id = pr.id) as owned_count,
        (select count(*) from public.employees e where e.user_id = pr.id)   as membership_count
      from public.profiles pr
      left join auth.users u on u.id = pr.id
    ) t
  ), '[]'::json);
end;
$$;

-- ---------------------------------------------------------------------------
--  9. Biznes kartı (işçilər, ödənişlər, davamiyyət, məzuniyyət, qeydlər)
-- ---------------------------------------------------------------------------
create or replace function public.admin_business_detail(p_token uuid, p_business_id uuid)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin uuid := public.admin_require(p_token);
  v_biz   json;
begin
  select row_to_json(x) into v_biz
  from (
    select
      b.id, b.name, b.legal_name, b.email, b.phone, b.address, b.currency,
      b.status, b.pay_day, b.join_code, b.owner_id, b.created_at, b.updated_at,
      coalesce(nullif(p.full_name, ''), '') as owner_name,
      coalesce(u.email, '')                 as owner_email
    from public.businesses b
    left join public.profiles p on p.id = b.owner_id
    left join auth.users u on u.id = b.owner_id
    where b.id = p_business_id
  ) x;

  if v_biz is null then
    raise exception 'BUSINESS_NOT_FOUND' using errcode = 'P0002';
  end if;

  return json_build_object(
    'business', v_biz,
    'employees', coalesce((
      select json_agg(row_to_json(e) order by e.is_active desc, e.full_name)
      from (
        select id, full_name, position, monthly_salary, email, phone, hire_date,
               is_active, access_code, user_id, created_at
        from public.employees where business_id = p_business_id
      ) e
    ), '[]'::json),
    'payments', coalesce((
      select json_agg(row_to_json(p2) order by p2.paid_at desc)
      from (
        select s.id, s.kind, s.amount, s.paid_at, s.period, s.method, s.note,
               s.employee_id, e.full_name as employee_name
        from public.salary_payments s
        left join public.employees e on e.id = s.employee_id
        where s.business_id = p_business_id
        order by s.paid_at desc, s.created_at desc
        limit 200
      ) p2
    ), '[]'::json),
    'worklogs', coalesce((
      select json_agg(row_to_json(w2) order by w2.work_date desc)
      from (
        select w.id, w.work_date, w.hours, w.overtime, w.note,
               w.employee_id, e.full_name as employee_name
        from public.work_logs w
        left join public.employees e on e.id = w.employee_id
        where w.business_id = p_business_id
        order by w.work_date desc
        limit 120
      ) w2
    ), '[]'::json),
    'leaves', coalesce((
      select json_agg(row_to_json(l2) order by l2.created_at desc)
      from (
        select l.id, l.kind, l.start_date, l.end_date, l.reason, l.status, l.created_at,
               l.employee_id, e.full_name as employee_name
        from public.leave_requests l
        left join public.employees e on e.id = l.employee_id
        where l.business_id = p_business_id
        order by l.created_at desc
        limit 80
      ) l2
    ), '[]'::json),
    'notes', coalesce((
      select json_agg(row_to_json(n2) order by n2.created_at desc)
      from (
        select id, title, body, is_done, due_date, created_at
        from public.notes where business_id = p_business_id
        order by created_at desc limit 80
      ) n2
    ), '[]'::json)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. Status dəyişmə (dayandır / bağla / aktiv et)
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_business_status(p_token uuid, p_business_id uuid, p_status text)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin  uuid := public.admin_require(p_token);
  v_status text := lower(coalesce(p_status, ''));
  v_biz    public.businesses%rowtype;
begin
  if v_status not in ('active', 'suspended', 'closed') then
    raise exception 'INVALID_STATUS' using errcode = '22023';
  end if;

  update public.businesses set status = v_status, updated_at = now()
  where id = p_business_id
  returning * into v_biz;

  if v_biz.id is null then
    raise exception 'BUSINESS_NOT_FOUND' using errcode = 'P0002';
  end if;

  insert into public.admin_audit (admin_id, action, detail)
  values (
    v_admin,
    'business_status',
    format('%s → %s (%s)', v_biz.name, v_status, p_business_id)
  );

  return json_build_object('id', v_biz.id, 'name', v_biz.name, 'status', v_biz.status);
end;
$$;

-- ---------------------------------------------------------------------------
-- 11. Biznesi silmək (bütün əlaqəli məlumatlarla — cascade)
-- ---------------------------------------------------------------------------
create or replace function public.admin_delete_business(p_token uuid, p_business_id uuid)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin uuid := public.admin_require(p_token);
  v_name  text;
begin
  select name into v_name from public.businesses where id = p_business_id;

  if v_name is null then
    raise exception 'BUSINESS_NOT_FOUND' using errcode = 'P0002';
  end if;

  delete from public.businesses where id = p_business_id;

  insert into public.admin_audit (admin_id, action, detail)
  values (v_admin, 'business_delete', format('%s (%s)', v_name, p_business_id));

  return json_build_object('id', p_business_id, 'name', v_name, 'deleted', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 12. Audit jurnalı (admin paneli üçün)
-- ---------------------------------------------------------------------------
create or replace function public.admin_audit_log(p_token uuid, p_limit integer default 50)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin uuid := public.admin_require(p_token);
begin
  return coalesce((
    select json_agg(row_to_json(t) order by t.created_at desc)
    from (
      select a.id, a.action, a.detail, a.created_at, au.username
      from public.admin_audit a
      left join public.admin_users au on au.id = a.admin_id
      order by a.created_at desc
      limit greatest(1, least(coalesce(p_limit, 50), 300))
    ) t
  ), '[]'::json);
end;
$$;

-- ---------------------------------------------------------------------------
-- 13. İstifadəçi üçün bloklanmış bizneslər (tətbiq "dayandırılıb" ekranı üçün)
-- ---------------------------------------------------------------------------
create or replace function public.session_blocked_businesses()
returns json
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(json_agg(
           json_build_object('id', b.id, 'name', b.name, 'status', b.status, 'currency', b.currency)
           order by b.name
         ), '[]'::json)
  from public.businesses b
  where b.status <> 'active'
    and (
      b.owner_id = auth.uid()
      or exists (
        select 1 from public.business_members m
        where m.business_id = b.id and m.user_id = auth.uid()
      )
      or exists (
        select 1 from public.employees e
        where e.business_id = b.id and e.user_id = auth.uid()
      )
    );
$$;

-- ---------------------------------------------------------------------------
-- 14. RLS: dayandırılmış/bağlanmış biznes OXUNA bilər, YAZILA bilməz
--
--     current_business_ids()  → statusdan ASILI OLMAYARAQ bütün üzvlüklər.
--                               (sahibkar/işçi məlumatı görə bilsin)
--     can_manage_business()   → yalnız status = 'active' olduqda yazmağa icazə.
--
--     Beləliklə "dayandırılmış" biznesdə bütün SELECT siyasətləri işləyir,
--     lakin insert/update/delete siyasətləri avtomatik bağlanır.
-- ---------------------------------------------------------------------------
create or replace function public.current_business_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select b.id from public.businesses b
    where b.owner_id = auth.uid()
  union
  select m.business_id from public.business_members m
    where m.user_id = auth.uid() and m.status = 'active'
  union
  select e.business_id from public.employees e
    where e.user_id = auth.uid();
$$;

create or replace function public.can_manage_business(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.businesses b
    where b.id = p_business_id
      and b.owner_id = auth.uid()
      and b.status = 'active'
  );
$$;

-- İşçinin özünə aid yazma hüququ da bloklanmış biznesdə dayanmalıdır.
create or replace function public.is_self_employee_active(p_employee_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.employees e
    join public.businesses b on b.id = e.business_id
    where e.id = p_employee_id
      and e.user_id = auth.uid()
      and b.status = 'active'
  );
$$;

revoke all on function public.is_self_employee_active(uuid) from public, anon;
grant execute on function public.is_self_employee_active(uuid) to authenticated;

-- İşçi tərəfində yazma siyasətlərini statusu yoxlayan funksiyaya keçiririk.
drop policy if exists worklogs_self_insert on public.work_logs;
create policy worklogs_self_insert on public.work_logs
  for insert to authenticated with check (public.is_self_employee_active(employee_id));

drop policy if exists worklogs_self_update on public.work_logs;
create policy worklogs_self_update on public.work_logs
  for update to authenticated
  using (public.is_self_employee_active(employee_id))
  with check (public.is_self_employee_active(employee_id));

drop policy if exists worklogs_self_delete on public.work_logs;
create policy worklogs_self_delete on public.work_logs
  for delete to authenticated using (public.is_self_employee_active(employee_id));

drop policy if exists leaves_self_insert on public.leave_requests;
create policy leaves_self_insert on public.leave_requests
  for insert to authenticated
  with check (public.is_self_employee_active(employee_id) and status = 'pending');

drop policy if exists leaves_self_update on public.leave_requests;
create policy leaves_self_update on public.leave_requests
  for update to authenticated
  using (public.is_self_employee_active(employee_id) and status = 'pending')
  with check (public.is_self_employee_active(employee_id) and status in ('pending', 'rejected'));

drop policy if exists leaves_self_delete on public.leave_requests;
create policy leaves_self_delete on public.leave_requests
  for delete to authenticated
  using (public.is_self_employee_active(employee_id) and status = 'pending');

-- employees / salary_payments / notes / activity_log / business_members
-- yazma siyasətləri artıq can_manage_business() istifadə edir → avtomatik bağlanır.

-- ---------------------------------------------------------------------------
-- 15. Hüquqlar
-- ---------------------------------------------------------------------------
revoke all on function public.admin_login(text, text)               from public;
revoke all on function public.admin_logout(uuid)                    from public;
revoke all on function public.admin_require(uuid)                   from public, anon, authenticated;
revoke all on function public.admin_stats(uuid)                     from public;
revoke all on function public.admin_list_businesses(uuid)           from public;
revoke all on function public.admin_list_users(uuid)                from public;
revoke all on function public.admin_business_detail(uuid, uuid)     from public;
revoke all on function public.admin_set_business_status(uuid, uuid, text) from public;
revoke all on function public.admin_delete_business(uuid, uuid)     from public;
revoke all on function public.admin_audit_log(uuid, integer)        from public;

grant execute on function public.admin_login(text, text)                to anon, authenticated;
grant execute on function public.admin_logout(uuid)                     to anon, authenticated;
grant execute on function public.admin_stats(uuid)                      to anon, authenticated;
grant execute on function public.admin_list_businesses(uuid)            to anon, authenticated;
grant execute on function public.admin_list_users(uuid)                 to anon, authenticated;
grant execute on function public.admin_business_detail(uuid, uuid)      to anon, authenticated;
grant execute on function public.admin_set_business_status(uuid, uuid, text) to anon, authenticated;
grant execute on function public.admin_delete_business(uuid, uuid)      to anon, authenticated;
grant execute on function public.admin_audit_log(uuid, integer)         to anon, authenticated;

revoke all on function public.session_blocked_businesses() from public, anon;
grant execute on function public.session_blocked_businesses() to authenticated;

revoke all on function public.current_business_ids() from public, anon;
revoke all on function public.can_manage_business(uuid) from public, anon;
grant execute on function public.current_business_ids() to authenticated;
grant execute on function public.can_manage_business(uuid) to authenticated;

-- ============================================================================
--  HAZIR. Admin panel: /admin.html  (ad: sahibkarliq, şifrə: 0618)
-- ============================================================================
