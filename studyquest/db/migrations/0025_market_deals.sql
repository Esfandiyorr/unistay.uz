-- 0025: Marketplace savdosini yakunlash. Faqat qo'shadi: mavjud yozuvlar o'zgarmaydi va o'chmaydi.
-- Yo'l: agreed (kelishildi) → handed (topshirildi) yoki cancelled (bekor qilindi). Kelishuvning o'zi tushum emas: pul
-- yozuvi (ledger) faqat topshirilganda, har savdoga bitta. Tannarx xaridorga hech qayerda ko'rsatilmaydi.
create table market_deals (
  id text primary key check (id ~ '^ms_[A-Za-z0-9_-]{12,40}$'),
  -- e'lon yoki suhbat o'chsa ham savdo tarixi qoladi (nomi shu yerda)
  item_id text references market_items (id) on delete set null,
  chat_id text references market_chats (id) on delete set null,
  buyer_id text references users (id),
  title text not null check (length(title) between 1 and 200),
  -- tiyinda
  price bigint not null check (price > 0),
  cost bigint check (cost >= 0),
  state text not null default 'agreed' check (state in ('agreed', 'handed', 'cancelled')),
  handed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  v integer not null default 0,
  -- tannarx yozilmasdan savdo yakunlanmaydi: foyda noto'g'ri chiqmasin
  constraint market_deals_handed check (state <> 'handed' or (handed_at is not null and cost is not null))
);
-- bitta e'londa bir vaqtda bitta tirik savdo
create unique index market_deals_item_idx on market_deals (item_id) where state <> 'cancelled';
create index market_deals_chat_idx on market_deals (chat_id) where chat_id is not null;
create index market_deals_state_idx on market_deals (state, updated_at desc);

-- 🕓 holat, narx va tannarxning har o'zgarishi (faqat qo'shiladi)
create table market_deal_log (
  id bigint generated always as identity primary key,
  deal_id text not null references market_deals (id),
  state text not null check (state in ('agreed', 'handed', 'cancelled')),
  price bigint not null,
  cost bigint,
  note text not null default '' check (length(note) <= 300),
  by_id text references users (id),
  at timestamptz not null default now()
);
create index market_deal_log_idx on market_deal_log (deal_id, id);

-- 💰 savdo tushumi umumiy hisob daftariga yoziladi: alohida «ikkinchi» kassa yo'q
alter table ledger add column deal_id text references market_deals (id);
alter table ledger add column cost bigint not null default 0;
alter table ledger drop constraint ledger_method_check;
alter table ledger add constraint ledger_method_check check (
  method in ('bank', 'click', 'payme', 'system') or (method = 'cash' and deal_id is not null));
alter table ledger drop constraint ledger_check1;
alter table ledger add constraint ledger_check1 check (
  kind = 'expense' or (purchase_id is not null) <> (deal_id is not null));
alter table ledger drop constraint ledger_item_check;
alter table ledger add constraint ledger_item_check check (
  (item is null and item_kind is null)
  or (kind = 'expense' and item_kind in ('course', 'service') and length(item) between 1 and 80)
  or (deal_id is not null and item_kind = 'market' and length(item) between 1 and 80)
);
alter table ledger add constraint ledger_cost_check check (cost = 0 or deal_id is not null);
alter table ledger add constraint ledger_deal_check check (deal_id is null or kind in ('income', 'refund'));
-- bitta savdo — bitta tushum va ko'pi bilan bitta qaytarish
create unique index ledger_deal_key on ledger (deal_id, kind) where deal_id is not null;
