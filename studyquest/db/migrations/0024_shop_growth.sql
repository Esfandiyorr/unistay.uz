-- 0024: savdo va moliyani ko'rish uchun qo'shimchalar. Faqat qo'shadi: mavjud yozuvlar o'zgarmaydi va o'chmaydi.

-- 💳 xaridorning o'z xaridlari va har xaridning oxirgi to'lov xabari (holat kuzatuvi tez-tez so'raydi)
create index purchases_user_idx on purchases (user_id, updated_at desc);
create index pay_claims_purchase_idx on pay_claims (purchase_id, created_at desc, id desc);

-- ⚖️ ulush qoidasi bitta xizmatga ham belgilanadi (kursda allaqachon bor edi). Eski qatorlar o'z joyida qoladi.
alter table share_rules drop constraint share_rules_scope_check;
alter table share_rules add constraint share_rules_scope_check
  check (scope in ('course', 'service', 'person', 'platform'));
alter table share_rules add constraint share_rules_service_check
  check (scope <> 'service' or kind = 'service');

-- 🧾 xarajat turi va (bo'lsa) qaysi mahsulot uchun sarflangani. Eski xarajatlarda turi yozilmagan — o'zgarmaydi.
alter table ledger add column cat text;
alter table ledger add column item_kind text;
alter table ledger add column item text;
alter table ledger add constraint ledger_cat_check
  check (cat is null or (kind = 'expense' and cat in ('ads', 'tax', 'other')));
alter table ledger add constraint ledger_item_check check (
  (item is null and item_kind is null)
  or (kind = 'expense' and item_kind in ('course', 'service') and length(item) between 1 and 80)
);

-- 🛒 xarid bosqichlari: tashrif va mahsulot ko'rish ham kunlik son bo'lib sanaladi (odam, IP va mahsulot nomi yo'q)
alter table usage_counts drop constraint usage_counts_path_check;
alter table usage_counts add constraint usage_counts_path_check
  check (path in ('service', 'book', 'lesson', 'site', 'shop'));
