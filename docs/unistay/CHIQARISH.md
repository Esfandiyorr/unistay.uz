# Chiqarish qarori: nimani ochamiz, nimani yopiq qoldiramiz, qachon qaytamiz

Topshiriq 25 (`prompts/25-prompt.txt`), 2026-12-27. Har yangilanishdan oldin shu sahifa qayta ko‘riladi. O‘lchov va sinov tafsiloti: `STATUS.md`, «25 — qismlar bo‘yicha».

## 1. Hozir nima qayerda

| Nima | Qiymat |
|---|---|
| Jonli server (`unistay.uz`) | kod `53b27c3`, baza 20-ko‘chirmada, sog‘lom, kunlik zaxira ishlayapti (2026-12-27, faqat o‘qish so‘rovi bilan ko‘rildi) |
| Chiqarishga nomzod | ishchi tarmoq `ccr-a3ebe7bf-3dsoqf`: Marketplace’da «qaytarilmaydi» qoidasi, 23 (Rejam), 24 (Telefondagi darslar), 25 (imtihon va tiklash tuzatishlari) |
| Yangi ko‘chirmalar | `0021_life_plans`, `0022_offline_lessons`: faqat yangi jadvallar, eskisi o‘zgarmaydi |
| Yangi modullar | `life-ai`, `offline`: ikkalasi ham yopiq keladi |
| Qaytish versiyasi | `53b27c3` + nomzoddagi ko‘chirma fayllari (4-bo‘lim) |

## 2. Modullarga baho

«Ochishga tayyor» — sun’iy hisoblar bilan sinovlardan o‘tgan, ochiq turishi mumkin. «Yopiq sinov» — avval administrator va kichik guruh. «To‘xtatish» — yozilgan sababi yo‘qolmaguncha yoqilmaydi. **Haqiqiy telefon va Safari hech bir modulda sinalmagan**, shuning uchun «Ochishga tayyor» ham pilotning o‘rnini bosmaydi.

| Modul | Baho | Dalil va shart |
|---|---|---|
| `auth`, `account`, `accounts`, `signup` | Ochishga tayyor | 16 xil hisob, 35 manzil jadvali; ikkinchi bosqichsiz xodim faqat o‘z darsi va profilini ko‘radi |
| `course-groups`, `course-access`, `courses`, `quizzes`, `lesson-points`, `ranking` | Ochishga tayyor | B va C yo‘llari; o‘tkazilgan odam eski guruhini ko‘rmaydi; yuklamada bironta ball yo‘qolmadi |
| `lesson-resume`, `mistakes`, `lesson-questions` | Ochishga tayyor | B yo‘li, 08 qabul sinovi |
| `library`, `support`, `announcements`, `content` | Ochishga tayyor | A yo‘li, 10 qabul sinovi |
| `admin`, `admin-tasks`, `staff-duties`, `system-status`, `usage-stats`, `backups` | Ochishga tayyor (faqat xodimga) | Boshqa rollarga 403 yoki 404 |
| `my-cabinet`, `smart-search`, `files` | Ochishga tayyor | 12 va 13 qabul sinovlari, ruxsat avval tekshiriladi |
| `cms`, `skins` | Yopiq sinov | Nashrdan oldin egasi matn va dizaynlarni o‘qib chiqsin |
| `arena`, `question-bank` | Yopiq sinov | 12 xona × 40 kishi sun’iy yuklamada o‘tdi. Avval bitta haqiqiy sinfda sinalsin |
| `services`, `order-care`, `earnings` | Yopiq sinov | Narx va muddatlarni egasi tasdiqlashi kerak |
| `finance`, `promo-codes`, `referral` | Yopiq sinov, **yangilanishdan keyin** | Jonli koddagi tiklash nuqsoni nomzodda tuzatilgan (3-bo‘lim). Rekvizit, ulush va foizlarni egasi belgilaydi. Bitta haqiqiy kichik to‘lov qo‘lda solishtirilsin |
| `teacher-courses`, `trial-lessons`, `teacher-apply` | Yopiq sinov | Kimga o‘qituvchi vakolati berilishini egasi tasdiqlaydi |
| `grant-ai` | Yopiq sinov | Katalog bo‘sh; uni administrator to‘ldiradi |
| `passport` | Yopiq sinov | Savollar va rozilik matnini egasi o‘qisin |
| `marketplace` | Yopiq sinov | Yurist ko‘rmagan; yangilanishdan keyin qoidalar qayta tasdiqlanadi |
| `life-ai`, `offline` | Yopiq sinov | Yangi; haqiqiy telefonda samolyot rejimi sinalsin |
| `exam` (yakuniy imtihon va sertifikat) | **To‘xtatish**, savollar to‘lguncha | 15 mavzuning har birida kamida 3 ta savol (jami 45) bo‘lmaguncha tugma ham, server ham yopiq. Mashq qismi ishlaydi |
| `pay-click`, `pay-payme` | **To‘xtatish** | Shartnoma va kalit yo‘q, faqat taqlid bilan sinalgan |
| `payments`, `teaching`, `legacy-panel`, `legacy-accounts`, `legacy-import`, `backup` | **To‘xtatish** | Eski tizim qismlari, import qilinmaydi |
| `market-sellers` | **To‘xtatish** | Egasining qarori: faqat sayt sotadi |
| `mentorship`, `discounts`, `ai` | **To‘xtatish** | Qilinmagan (18, 21, 22) |

Yopiq modul asosiy saytga xalaqit bermaydi: 47 yopiq modul bittadan tekshirildi (574 so‘rov), menyu, manzil, API, ko‘rinish va amal orqali ochilmadi.

## 3. Topilgan ikki nuqson

1. **Zaxiradan tiklash (jiddiy, nomzodda tuzatildi).** Bazada bitta tushum yozuvi bo‘lsa, tiklash «cannot insert a non-DEFAULT value into column "day"» xatosi bilan to‘xtar edi. **Jonli koddagi tiklash buyrug‘ida bu nuqson hozir ham bor.** Arxivlarning o‘zi buzilmagan: tuzatilgan kod ularni ochadi. Yangilanmaguncha jonli saytda haqiqiy to‘lovni tasdiqlamang.
2. **Yakuniy imtihon (nomzodda tuzatildi).** Savollar 45 taga yetmasa ham boshlash mumkin edi, faqat sertifikat yopiq edi. Endi boshlab bo‘lmaydi.

## 4. Chiqarish va qaytish

**Chiqarish ketma-ketligi** (har qadam egasining «saytga chiqar» ruxsati bilan):

1. Ishchi tarmoqda to‘liq sinovlar va GitHub tekshiruvi yashil.
2. Zaxira olinadi (yangilash buyrug‘ining birinchi qismi) va kod yangilanadi. Yangi modullar yopiq.
3. Tekshiruv: `/api/health` da `status: ok`, `schema: 22`. Kirish, bitta dars, kabinet va kutubxona ochiladi.
4. Marketplace qoidalarini qayta tasdiqlash (`#ishlar/bozor/qoidalar`).
5. Bir kun kuzatiladi. Keyin bittadan modul: avval administrator, keyin 20–30 kishi (`PILOT-11.md`), keyin hammaga.

**Kuzatuv** (birinchi kun har 2 soatda, keyin kuniga bir marta): «Tizim holati» sahifasidagi server xatolari, baza va zaxira; `/api/health`; `docker stats` dagi xotira va protsessor; «Adminga xabar» murojaatlari.

**Qachon qaytamiz:**

| Belgi | Nima qilinadi |
|---|---|
| Kimdir begona ma’lumotni ko‘rdi | Modul darhol yopiladi. Asosiy qismda bo‘lsa, kod qaytariladi |
| Ball yo‘qoldi yoki pul ikki marta yozildi | Modul yopiladi, hisobot olinadi, kod qaytariladi |
| `/api/health` 5 daqiqadan ko‘p `ok` emas | Kod qaytariladi |
| Xato 10 daqiqa davomida 1 % dan ko‘p yoki sahifa 3 soniyadan sekin | Oxirgi ochilgan modul yopiladi, o‘tmasa kod qaytariladi |
| Bitta ixtiyoriy modul ishlamayapti | Faqat o‘sha modul yopiladi, sayt ishlayveradi |

**Modulni yopish:** `.env` dagi `UNISTAY_MODULES` dan `+modul` ni oling, keyin `docker compose up -d app worker`. Ma’lumot o‘chmaydi.

**Kodni qaytarish, yangi ko‘chirma bo‘lmagan bo‘lsa:** `bash /root/yangilash.sh --orqaga` (2026-12-28 dan, tafsiloti `UZCLOUD.md`, 6-bo‘limda).

**Kodni qaytarish, yangi ko‘chirma bo‘lgan bo‘lsa, ma’lumot yo‘qotmasdan.** Eski kod o‘zi bilmagan ko‘chirmani ko‘rsa ishga tushmaydi, shuning uchun unga yangi ko‘chirma **fayllari** qo‘shib beriladi (`<yangi>` — hozir turgan commit):

```sh
cd /root/unistay
git checkout 53b27c3
git checkout <yangi> -- studyquest/db/migrations
cd deploy/uzcloud && sed -i -E '/^UNISTAY_(IMAGE|VERSION|MIGRATE_PULL)=/d' .env
docker compose build migrate && docker compose up -d
```

Mahalliy mashqda o‘tdi: yangi kod → eski kod → yangi kod, uchalasida hisob, ball, reyting va nashr qilingan matn bir xil; eski kodda yozilgan ball yangi kodda ham turdi. Docker qismi haqiqiy serverda bajarilmagan. Bu usul faqat ko‘chirmalar yangi jadval qo‘shgan bo‘lsa to‘g‘ri; 0021 va 0022 shunday.

**Zaxiradan tiklash** faqat baza buzilganda va faqat bo‘sh bazaga (`UZCLOUD.md`, 7-bo‘lim). U zaxiradan keyingi yozuvlarni yo‘qotadi, shuning uchun kod xatosi uchun ishlatilmaydi.

## 5. Foydalanuvchi uchun qisqa yo‘riqnoma

1. `unistay.uz` → «Ro‘yxatdan o‘tish». Guruh so‘ralmaydi.
2. Kurs shart emas: kutubxona, xizmatlar va «Adminga xabar» shundoq ochiq.
3. O‘qimoqchi bo‘lsangiz: «Kurslar» → kurs → guruhingizni tanlang yoki «Guruhim yo‘q» ni bosing. Dars darhol ochiladi, guruh reytingi o‘qituvchi tasdiqlagach ko‘rinadi.
4. Ball darsni o‘qish, vaqt va test uchun yig‘iladi. Xatolar «Xatolarim»da turadi.
5. Pullik kursda to‘lov oynasidagi summani o‘tkazib, «To‘lov qildim» ni bosing. Administrator tasdiqlagach kurs ochiladi. Karta kodi yoki SMS kodini hech kimga bermang.

## 6. Administrator uchun qisqa yo‘riqnoma

1. Kirish → ikki bosqichli kod. Kodsiz boshqaruv ochilmaydi.
2. Har kuni: «Bugungi ishlar» (so‘rov, to‘lov, xabar), keyin «Tizim holati».
3. Guruhlar: «Hisoblar» → ro‘yxatga guruh qo‘shing, o‘qituvchini biriktiring, so‘rovlarni tasdiqlang.
4. Yakuniy imtihon: Boshqaruv → Sayt boshqaruvi → «Yakuniy test savollari». Har mavzuga kamida 3 ta savol kiriting.
5. «Zaxiralar»: oxirgi nusxa 36 soatdan eski bo‘lmasin. Oyiga bir marta tiklash sinovi. Yopiq kalit serverda turmaydi.
6. Yangi bo‘limni avval o‘zingiz, keyin kichik guruh, keyin hamma uchun oching.
