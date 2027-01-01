# UniStay.uz · Talaba uchun rasmlar

Olti dizayn uchun 264 ta alohida rasm. Bu papkada faqat tayyor resurslar va ulardan foydalanish yo‘riqnomasi bor. Sayt kodi va jonli ma’lumotlar o‘zgarmagan.

| Dizayn | Tadbirkorlik asoslari | Restoran xodimlari | Savollarim |
|---|---|---|---|
| Asl dizayn | <img src="art/asl/hero/tad-asoslari.webp" width="232" alt="Tadbirkorlik asoslari"> | <img src="art/asl/hero/restoran.webp" width="232" alt="Restoran xodimlari malakasini oshirish"> | <img src="art/asl/hero/questions.webp" width="232" alt="Savollarim"> |
| Daftar | <img src="art/daftar/hero/tad-asoslari.webp" width="232" alt="Tadbirkorlik asoslari"> | <img src="art/daftar/hero/restoran.webp" width="232" alt="Restoran xodimlari malakasini oshirish"> | <img src="art/daftar/hero/questions.webp" width="232" alt="Savollarim"> |
| Biznes kubiklari | <img src="art/voxel/hero/tad-asoslari.webp" width="232" alt="Tadbirkorlik asoslari"> | <img src="art/voxel/hero/restoran.webp" width="232" alt="Restoran xodimlari malakasini oshirish"> | <img src="art/voxel/hero/questions.webp" width="232" alt="Savollarim"> |
| G‘oyalar daftari | <img src="art/notebook/hero/tad-asoslari.webp" width="232" alt="Tadbirkorlik asoslari"> | <img src="art/notebook/hero/restoran.webp" width="232" alt="Restoran xodimlari malakasini oshirish"> | <img src="art/notebook/hero/questions.webp" width="232" alt="Savollarim"> |
| Startap komiksi | <img src="art/comic/hero/tad-asoslari.webp" width="232" alt="Tadbirkorlik asoslari"> | <img src="art/comic/hero/restoran.webp" width="232" alt="Restoran xodimlari malakasini oshirish"> | <img src="art/comic/hero/questions.webp" width="232" alt="Savollarim"> |
| Tungi kampus | <img src="art/campus/hero/tad-asoslari.webp" width="232" alt="Tadbirkorlik asoslari"> | <img src="art/campus/hero/restoran.webp" width="232" alt="Restoran xodimlari malakasini oshirish"> | <img src="art/campus/hero/questions.webp" width="232" alt="Savollarim"> |

## Qaysi rasm qayerda ishlatiladi

[manifest.json](manifest.json) har bir rasmga nisbiy yo‘l, haqiqiy kenglik va balandlik, o‘zbekcha izoh va muqova uchun asosiy nuqtaning gorizontal ulushini beradi. Joylashuv rasmning ro‘yxatdagi tartibiga bog‘lanmasin.

| Yo‘l | Son | Ishlatilishi |
|---|---:|---|
| `art/{skin}/hero/` | 36 | Har dizaynda tad-asoslari, restoran, services, questions, plan, library. |
| `art/{skin}/edu/` | 66 | Dars vositalaridagi 7 yo‘nalish hamda o‘yinlar va o‘qituvchi tavsiyalari. Kalitlar lib/edu/catalog.ts ga mos. |
| `art/{skin}/services/` | 96 | Xizmat kartalari, yakuniy test va yangi grant-yordam uchun rasm. |
| `art/{skin}/ui/` | 36 | Rangli vektorlar. Quyosh, oy, yuqori va yon menyu, profil, Premium. |
| `art/awards/` | 15 | lib/achievements.ts dagi barcha id qiymatlari. Har bir yutuqning qahramoni olti dizaynda bir xil, ramka va shrift esa dizaynga mos bo‘ladi. |
| `art/months/01.webp … 12.webp` | 12 | Fasllar. Yanvar 01, dekabr 12. Kalendardagi oy bo‘yicha tanlanadi. |
| `art/extra/` | 3 | Kutubxona, reja va obuna qahramonlari. Yangi yutuq sharti yaratmaydi. |

<img src="art/awards/start.webp" width="106" alt="Birinchi qadam"> <img src="art/awards/reader.webp" width="106" alt="Kitobxon"> <img src="art/awards/hundred.webp" width="106" alt="Yuz ball"> <img src="art/awards/grade5.webp" width="106" alt="A’lochi"> <img src="art/awards/top.webp" width="106" alt="Guruh yetakchisi"> <img src="art/awards/graduate.webp" width="106" alt="Fan bitiruvchisi">

## Ulash

- Veb-ilovaga ulashda art papkasi va manifestni birga ko‘chiring. Yo‘llar manifestga nisbiy. Fayllarni ilovaning o‘zidan bering. GitHub sahifa manzilini img src ga qo‘ymang.
- Skin kalitlari asl, daftar, voxel, notebook, comic, campus. CMS nusxalarida haqiqiy asos dizaynini oling. Oldingi admin tanlovi va yashirish sozlamasi ustun. grant-yordam yangi xizmat uchun tavsiya etilgan kalit. Yopiq xizmatni rasm borligi uchun yoqmang.
- Muqovalar 762 × 335. Sarlavha, narx, dars soni va natija alohida HTML bo‘lsin. Keng ekranda matn chapda, rasm o‘ngda, mobil ekranda rasm alohida qatorda tursin. Katta kesishdan saqlaning. focusX ni object-position uchun foizga aylantiring.
- Kichik rasmlar uchun object-fit: contain. Interfeys belgilarini img orqali bering. SVG faqat shu tekshirilgan statik to‘plamdan olinsin. Admin yuklagan rasm loyiha tekshiruvidan o‘tsin. Izohlar lug‘atdagi tarjimalarni almashtirmasin.
- Rasmni yashirish yoki almashtirishda faqat tanlangan dizayn va joyga ta’sir qiling. Yutuq va oylar uchun umumiy rasm ustidan alohida mavzu bo‘yicha tanlov saqlanishi mumkin.
- Bu katalogda uchinchi tomon kitob muqovalari, real mahsulot rasmlari, foydalanuvchilar hujjatlari va namuna skrinshotlar yo‘q. PDF hamda mahsulot rasmlarini administrator beradi.

## Tekshiruv

Fayllarni tekshirish uchun shu papkada `sha256sum -c SHA256SUMS` buyrug‘ini bajaring. 228 ta WebP, 36 ta SVG. Manba commit `63c286af4a0f5a552708163ea3e8788632a48791`.
