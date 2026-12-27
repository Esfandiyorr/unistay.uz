-- 📥 24: internetsiz dars (modul «offline», avval yopiq). Faqat yangi jadvallar.
-- Dars egasi (kurs o'qituvchisi) yoki administrator ruxsat bergan kurslar. Yozuv yo'q — saqlashga ruxsat yo'q.
create table offline_permits (
  course_id text primary key check (length(course_id) <= 120),
  allowed boolean not null,
  by_id text references users (id) on delete set null,
  updated_at timestamptz not null default now()
);
-- Dars mazmunining nashrlari: ver — mazmun xeshi, n — o'quvchiga ko'rinadigan tartib raqami, at — birinchi ko'rilgan payt
create table offline_versions (
  lesson_id text not null check (length(lesson_id) <= 120),
  ver text not null check (ver ~ '^[a-f0-9]{16}$'),
  n integer not null,
  at timestamptz not null default now(),
  primary key (lesson_id, ver),
  unique (lesson_id, n)
);
-- Telefondan kelgan amallar: (foydalanuvchi, amal) bir marta. Natija saqlanadi: takror yuborilsa o'sha javob qaytadi
create table offline_ops (
  user_id text not null references users (id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{16,40}$'),
  device text not null check (device ~ '^[a-z0-9]{8,24}$'),
  seq integer not null,
  kind text not null check (kind in ('test', 'seen', 'place')),
  lesson_id text not null check (length(lesson_id) <= 120),
  ver text not null,
  attempt integer not null default 0,
  data jsonb not null,
  state text not null check (state in ('accepted', 'review')),
  result jsonb not null,
  at timestamptz not null default now(),
  primary key (user_id, id)
);
create index offline_ops_user_idx on offline_ops (user_id, at);
