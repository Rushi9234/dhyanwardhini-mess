-- Add designated admin role and student fee tracking
alter table public.students
  add column if not exists is_admin boolean not null default false,
  add column if not exists monthly_fee integer not null default 0 check (monthly_fee >= 0),
  add column if not exists fees_paid integer not null default 0 check (fees_paid >= 0),
  add column if not exists fee_due_date date;
