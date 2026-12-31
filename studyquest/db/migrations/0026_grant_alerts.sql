-- 0026: yangi grantlar haqida xabarnoma — faqat odam o'zi obuna bo'lsa. Faqat qo'shadi: mavjud yozuvlar o'zgarmaydi.
-- Obunani bekor qilganda qator o'chadi. Qaytarish: drop table grant_alerts; (boshqa jadval unga bog'liq emas).
create table grant_alerts (
  user_id text primary key references users (id) on delete cascade,
  created_at timestamptz not null default now()
);
