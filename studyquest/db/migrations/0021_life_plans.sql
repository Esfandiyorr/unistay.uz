-- 🎯 23: shaxsiy reja (modul «life-ai», avval yopiq). Faqat yangi jadval: ball, baho, kurs va guruhga bog'lanmagan.
create table life_plans (
  id text primary key check (id ~ '^lp_[A-Za-z0-9_-]{12,40}$'),
  user_id text not null references users (id) on delete cascade,
  state text not null default 'active' check (state in ('active', 'paused', 'archived')),
  remind boolean not null default false,
  -- eslatma shu kuni ko'rib chiqilgan (Toshkent kuni): kuniga bir martadan ko'p emas
  checked_on date,
  -- {goal, title, start, end, minutes, days, steps, weekly}: lib/life-plan.ts. Jadval saqlanmaydi, har safar hisoblanadi
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  v integer not null default 0
);
create index life_plans_user_idx on life_plans (user_id, created_at);
create index life_plans_remind_idx on life_plans (checked_on) where state = 'active' and remind;
