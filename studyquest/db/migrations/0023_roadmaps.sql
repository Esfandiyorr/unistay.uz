-- 🗺 Yo'l xaritasi (modul «roadmaps», avval yopiq): xodim odamning talabi yoki o'zi biriktirgan CV'siga qarab tuzadi va
-- yuboradi. Qabul qilinganda life_plans'da oddiy shaxsiy reja ochiladi, uni xodim ko'rmaydi.
create table roadmaps (
  id text primary key check (id ~ '^rm_[A-Za-z0-9_-]{12,40}$'),
  user_id text not null references users (id) on delete cascade,
  -- true — odamning o'zi so'ragan; false — xodim boshlagan (yuborilguncha odamga ko'rinmaydi)
  asked boolean not null,
  state text not null default 'open'
    check (state in ('open', 'sent', 'taken', 'declined', 'refused', 'closed')),
  -- {goal, wish, minutes}: odamning so'rovi. Ish tugagach o'chiriladi
  ask jsonb,
  -- odam biriktirgan CV'ning o'sha paytdagi nusxasi, aloqa ma'lumotisiz. Ish tugagach o'chiriladi
  cv jsonb,
  -- xodim tuzgan yo'l xaritasi: lib/roadmap.ts Road
  data jsonb,
  -- xodimning rad javobi yoki odamning rad sababi
  reason text not null default '',
  made_by text references users (id) on delete set null,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  v integer not null default 0,
  constraint roadmaps_sent check (state <> 'sent' or data is not null),
  constraint roadmaps_wiped check (state in ('open', 'sent') or (cv is null and ask is null))
);
-- bir vaqtda bitta javobsiz so'rov
create unique index roadmaps_ask_idx on roadmaps (user_id) where asked and state = 'open';
create index roadmaps_user_idx on roadmaps (user_id, created_at);
create index roadmaps_state_idx on roadmaps (state, updated_at);
