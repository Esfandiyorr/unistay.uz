-- 🛍 20: Foydalanuvchilar bozori (modul «marketplace», avval yopiq).
-- Sotuvchi — oddiy foydalanuvchi: e'lon hech qanday xodim vakolatini bermaydi. Har e'lonning ikki nusxasi bor: data —
-- egasi yozayotgan nusxa, pub — moderator tasdiqlagan va saytda ko'rinayotgan nusxa. Pul, komissiya va yetkazish yo'q.
create table market_items (
  id text primary key check (id ~ '^m_[A-Za-z0-9_-]{12,40}$'),
  owner_id text not null references users (id),
  data jsonb not null,
  -- ishchi nusxa bosqichi: done — saytdagi nusxa bilan bir xil
  stage text not null default 'draft' check (stage in ('draft', 'review', 'done')),
  sent_at timestamptz,
  -- sotuvchi qoidalarning qaysi nusxasiga rozi bo'lgan
  rules text not null default '' check (length(rules) <= 64),
  place text not null default 'none' check (place in ('none', 'live', 'sold', 'archive', 'removed')),
  pub jsonb,
  -- qidiruv uchun soddalashtirilgan matn (faqat tasdiqlangan nusxadan)
  find text not null default '',
  rev integer not null default 0 check (rev >= 0),
  pub_at timestamptz,
  checked_by text references users (id),
  checked_at timestamptz,
  -- administrator o'z e'lonini o'zi tekshirgan (alohida belgi bilan)
  self_checked boolean not null default false,
  sold_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  v integer not null default 0,
  constraint market_items_pub check ((place = 'none') = (pub is null)),
  -- tekshirilmagan nusxa saytga chiqa olmaydi
  constraint market_items_checked check (
    pub is null or (checked_by is not null and checked_at is not null and pub_at is not null and rev > 0)),
  constraint market_items_self check (checked_by is null or checked_by <> owner_id or self_checked),
  -- sotilgan e'lon qayta faol bo'lmaydi: yangi mahsulotga yangi e'lon ochiladi
  constraint market_items_sold check ((sold_at is null and place <> 'sold') or (sold_at is not null and place in ('sold', 'removed')))
);
create index market_items_live_idx on market_items (pub_at desc) where place = 'live';
create index market_items_owner_idx on market_items (owner_id, updated_at desc);
create index market_items_review_idx on market_items (sent_at) where stage = 'review';

-- ⚖️ moderator qarorlari va e'tiroz. Bitta qarorga — bitta e'tiroz.
create table market_decisions (
  id text primary key check (id ~ '^md_[A-Za-z0-9_-]{12,40}$'),
  -- reject — qoralama qaytarildi, remove — saytdan olindi, ban — odam bozorda vaqtincha yoki butunlay cheklandi
  kind text not null check (kind in ('reject', 'remove', 'ban')),
  user_id text not null references users (id),
  item_id text references market_items (id) on delete cascade,
  -- remove: qaror bekor bo'lsa e'lon qaytadigan holat
  was text not null default '' check (was in ('', 'live', 'sold', 'archive')),
  reason text not null check (length(reason) between 1 and 40),
  note text not null default '' check (length(note) <= 500),
  by_id text references users (id),
  made_at timestamptz not null default now(),
  -- ban: shu paytgacha; bo'sh — muddatsiz
  until_at timestamptz,
  active boolean not null default true,
  appeal text not null default '' check (length(appeal) <= 1000),
  appeal_at timestamptz,
  appeal_state text not null default '' check (appeal_state in ('', 'open', 'granted', 'denied')),
  answer text not null default '' check (length(answer) <= 500),
  answered_by text references users (id),
  answered_at timestamptz,
  v integer not null default 0,
  constraint market_decisions_item check ((kind = 'ban') = (item_id is null)),
  constraint market_decisions_appeal check ((appeal_state = '') = (appeal_at is null)),
  constraint market_decisions_answer check (
    (appeal_state in ('granted', 'denied')) = (answered_at is not null))
);
create unique index market_decisions_item_idx on market_decisions (item_id) where active and item_id is not null;
create unique index market_decisions_ban_idx on market_decisions (user_id) where active and kind = 'ban';
create index market_decisions_appeal_idx on market_decisions (appeal_at) where appeal_state = 'open';
create index market_decisions_user_idx on market_decisions (user_id, made_at desc);

-- 💬 yozishma: har e'lon va har xaridor uchun alohida suhbat. Uni faqat shu ikki kishi o'qiydi.
create table market_chats (
  id text primary key check (id ~ '^mc_[A-Za-z0-9_-]{12,40}$'),
  item_id text not null references market_items (id) on delete cascade,
  seller_id text not null references users (id),
  buyer_id text not null references users (id),
  -- har tomon oxirgi o'qigan xabar raqami
  seller_seen bigint not null default 0,
  buyer_seen bigint not null default 0,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  constraint market_chats_two check (seller_id <> buyer_id),
  constraint market_chats_one unique (item_id, buyer_id)
);
create index market_chats_seller_idx on market_chats (seller_id, last_at desc);
create index market_chats_buyer_idx on market_chats (buyer_id, last_at desc);
create table market_messages (
  id bigint generated always as identity primary key,
  chat_id text not null references market_chats (id) on delete cascade,
  by_id text not null references users (id),
  body text not null check (length(body) between 1 and 1000),
  at timestamptz not null default now()
);
create index market_messages_chat_idx on market_messages (chat_id, id);

-- 🚫 bir foydalanuvchi boshqasini bloklagan: ikkalasi bir-biriga yoza olmaydi
create table market_blocks (
  id text primary key check (id ~ '^mb_[A-Za-z0-9_-]{12,40}$'),
  user_id text not null references users (id),
  other_id text not null references users (id),
  at timestamptz not null default now(),
  constraint market_blocks_two check (user_id <> other_id),
  constraint market_blocks_one unique (user_id, other_id)
);
create index market_blocks_other_idx on market_blocks (other_id);

-- 🚩 shikoyatlar: e'longa yoki suhbatga
create table market_reports (
  id text primary key check (id ~ '^mr_[A-Za-z0-9_-]{12,40}$'),
  item_id text not null references market_items (id) on delete cascade,
  chat_id text references market_chats (id) on delete cascade,
  -- shikoyat qilgan va shikoyat qilingan odam
  by_id text not null references users (id),
  about_id text not null references users (id),
  reason text not null check (length(reason) between 1 and 40),
  body text not null default '' check (length(body) <= 1000),
  -- moderator suhbatning faqat shikoyatgacha bo'lgan qismini o'qiydi
  upto bigint not null default 0,
  at timestamptz not null default now(),
  state text not null default 'open' check (state in ('open', 'kept', 'acted')),
  answer text not null default '' check (length(answer) <= 500),
  decided_by text references users (id),
  decided_at timestamptz,
  v integer not null default 0,
  constraint market_reports_two check (by_id <> about_id),
  constraint market_reports_done check ((state = 'open') = (decided_at is null))
);
create unique index market_reports_open_idx on market_reports (by_id, item_id, coalesce(chat_id, '')) where state = 'open';
create index market_reports_state_idx on market_reports (state, at desc);
create index market_reports_item_idx on market_reports (item_id);
