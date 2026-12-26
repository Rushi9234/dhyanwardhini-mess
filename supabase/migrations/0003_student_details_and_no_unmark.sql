-- Add optional phone, email, last_renewal_date and prevent students from deleting absences
alter table public.students
  add column if not exists phone text not null default '',
  add column if not exists email text not null default '',
  add column if not exists last_renewal_date date;

-- Update set_my_absence so students cannot delete/undo an absence once marked (only admin can)
create or replace function public.set_my_absence(
  p_student integer, p_from date, p_to date, p_meals public.meal[], p_absent boolean,
  p_at timestamptz default now())
returns integer language plpgsql set search_path = '' as $$
declare v_open integer; v_changed integer;
begin
  if not p_absent then
    raise exception 'ABSENCE_LOCKED';
  end if;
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

  insert into public.absences (student_id, meal_date, meal, marked_by)
  select distinct p_student, d::date, m, 'student'
  from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
  cross join unnest(p_meals) m
  where public.meal_open(d::date, m, p_at)
    and not exists (select 1 from public.closures c where c.meal_date = d::date and c.meal = m)
  on conflict do nothing;

  get diagnostics v_changed = row_count;
  return v_changed;
end $$;
