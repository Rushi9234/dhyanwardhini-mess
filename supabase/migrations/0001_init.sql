-- Dhyanwardhini Mess: tables and rules.
-- Presence is never stored. Present = active students - absences.
-- All access goes through the Next.js server with the Supabase secret key.

create type public.meal as enum ('lunch', 'dinner');

create table public.students (
  id            integer generated always as identity primary key, -- the user ID, never reused
  name          text not null check (length(trim(name)) between 1 and 80),
  room          text not null default '',
  pin_hash      text not null,
  must_change_pin boolean not null default true,
  session_version integer not null default 1,  -- raise it to log the student out everywhere
  lang          text not null default 'en' check (lang in ('en', 'hi', 'mr')),
  join_date     date not null,
  left_date     date,                          -- "delete" sets this, rows stay for reports
  notices_read_at timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  check (left_date is null or left_date >= join_date)
);

create table public.absences (
  student_id integer not null references public.students(id),
  meal_date  date not null,
  meal       public.meal not null,
  marked_by  text not null check (marked_by in ('student', 'admin')),
  created_at timestamptz not null default now(),
  primary key (student_id, meal_date, meal)
);
create index absences_date_idx on public.absences (meal_date, meal);

create table public.menus (
  meal_date date not null,
  meal      public.meal not null,
  items     text not null check (length(items) <= 300),
  primary key (meal_date, meal)
);

create table public.closures (
  meal_date date not null,
  meal      public.meal not null,
  primary key (meal_date, meal)
);

create table public.settings (
  id                  boolean primary key default true check (id),
  lunch_deadline      time not null default '10:30',
  dinner_deadline     time not null default '17:30',
  admin_password_hash text not null,
  admin_session_version integer not null default 1,
  check (lunch_deadline < dinner_deadline)
);

create table public.notices (
  id         bigint generated always as identity primary key,
  kind       text not null check (kind in ('menu', 'closed')),
  payload    jsonb not null,
  created_at timestamptz not null default now()
);

create table public.push_tokens (
  token      text primary key,
  student_id integer not null references public.students(id),
  created_at timestamptz not null default now()
);

create table public.login_attempts (
  id  bigint generated always as identity primary key,
  key text not null,                           -- 'student:13' or 'admin:<student id>'
  at  timestamptz not null default now()
);
create index login_attempts_key_idx on public.login_attempts (key, at);

create table public.audit_log (
  id         bigint generated always as identity primary key,
  action     text not null,
  details    jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- ---------- rules ----------

create function public.ist_today(p_at timestamptz default now())
returns date language sql stable set search_path = '' as
$$ select (p_at at time zone 'Asia/Kolkata')::date $$;

-- Open means: a later day, or today strictly before the deadline.
create function public.meal_open(p_date date, p_meal public.meal, p_at timestamptz default now())
returns boolean language sql stable set search_path = '' as $$
  select p_date > public.ist_today(p_at)
      or (p_date = public.ist_today(p_at)
          and (p_at at time zone 'Asia/Kolkata')::time <
              case when p_meal = 'lunch' then s.lunch_deadline else s.dinner_deadline end)
  from public.settings s
$$;

-- Student marks or cancels absence. Skips locked and closed meals. Returns meals changed.
-- Raises DEADLINE_PASSED when nothing in the request can still be changed.
create function public.set_my_absence(
  p_student integer, p_from date, p_to date, p_meals public.meal[], p_absent boolean,
  p_at timestamptz default now())
returns integer language plpgsql set search_path = '' as $$
declare v_open integer; v_changed integer;
begin
  if p_from is null or p_to is null or p_to < p_from or p_to > p_from + 60 then
    raise exception 'BAD_RANGE';
  end if;
  if not exists (select 1 from public.students where id = p_student and left_date is null) then
    raise exception 'NO_STUDENT';
  end if;

  select count(*) into v_open
  from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
  cross join unnest(p_meals) m
  where public.meal_open(d::date, m, p_at)
    and not exists (select 1 from public.closures c where c.meal_date = d::date and c.meal = m);
  if v_open = 0 then raise exception 'DEADLINE_PASSED'; end if;

  if p_absent then
    insert into public.absences (student_id, meal_date, meal, marked_by)
    select distinct p_student, d::date, m, 'student'
    from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
    cross join unnest(p_meals) m
    where public.meal_open(d::date, m, p_at)
      and not exists (select 1 from public.closures c where c.meal_date = d::date and c.meal = m)
    on conflict do nothing;
  else
    delete from public.absences a
    where a.student_id = p_student and a.meal_date between p_from and p_to
      and a.meal = any(p_meals) and public.meal_open(a.meal_date, a.meal, p_at);
  end if;
  get diagnostics v_changed = row_count;
  return v_changed;
end $$;

-- Admin marks many IDs for one day. Works after the deadline. Returns {done:[], missing:[]}.
create function public.admin_set_absence(
  p_ids integer[], p_date date, p_meals public.meal[], p_absent boolean)
returns jsonb language plpgsql set search_path = '' as $$
declare v_ok integer[]; v_missing integer[];
begin
  select coalesce(array_agg(s.id order by s.id), '{}') into v_ok
  from public.students s
  where s.id = any(p_ids) and s.join_date <= p_date
    and (s.left_date is null or p_date < s.left_date);
  select coalesce(array_agg(distinct i order by i), '{}') into v_missing
  from unnest(p_ids) i where not (i = any(v_ok));

  if p_absent then
    insert into public.absences (student_id, meal_date, meal, marked_by)
    select distinct i, p_date, m, 'admin' from unnest(v_ok) i cross join unnest(p_meals) m
    on conflict (student_id, meal_date, meal) do nothing;
  else
    delete from public.absences
    where student_id = any(v_ok) and meal_date = p_date and meal = any(p_meals);
  end if;

  insert into public.audit_log (action, details) values ('admin_set_absence',
    jsonb_build_object('ids', v_ok, 'date', p_date, 'meals', p_meals, 'absent', p_absent));
  return jsonb_build_object('done', v_ok, 'missing', v_missing);
end $$;

-- One row per day and meal. The dashboard cards and charts all use this.
create function public.daily_counts(p_from date, p_to date)
returns table (meal_date date, meal public.meal, total integer, absent integer, present integer, closed boolean)
language sql stable set search_path = '' as $$
  select x.d, x.m, x.total, x.absent, x.total - x.absent, x.closed
  from (
    select d::date as d, m,
      (select count(*)::int from public.students s
        where s.join_date <= d::date and (s.left_date is null or d::date < s.left_date)) as total,
      (select count(*)::int from public.absences a join public.students s on s.id = a.student_id
        where a.meal_date = d::date and a.meal = m
          and s.join_date <= d::date and (s.left_date is null or d::date < s.left_date)) as absent,
      exists (select 1 from public.closures c where c.meal_date = d::date and c.meal = m) as closed
    from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
    cross join unnest(enum_range(null::public.meal)) m
  ) x order by x.d, x.m
$$;

-- ---------- access: nothing for browsers, everything for the server ----------
alter table public.students       enable row level security;
alter table public.absences       enable row level security;
alter table public.menus          enable row level security;
alter table public.closures       enable row level security;
alter table public.settings       enable row level security;
alter table public.notices        enable row level security;
alter table public.push_tokens    enable row level security;
alter table public.login_attempts enable row level security;
alter table public.audit_log      enable row level security;

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant usage on schema public to service_role;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
