# UniStay — moliya bo‘limi yo‘riqnomasi

Bu yerda haqiqiy karta raqami, narx va foiz yozilmaydi. Ularni egasi saytning o‘zida kiritadi.

Bo‘lim avval yopiq. Ochish uchun serverdagi `.env` da `UNISTAY_MODULES` ga `+finance` qo‘shiladi. Eski `payments` moduli va Premium obuna yoqilmaydi.

## Uch qisqa qadam

1. **Rekvizitni kiritish.** Boshqaruv → Sayt boshqaruvi → **Moliya** → **Sozlamalar** → «Kiritish». Karta yoki hisob raqamini yozing, parolingiz va ilovadagi 6 xonali kod bilan tasdiqlang. Shu yerda «Bank o‘tkazmasi» yoniq turganini ko‘ring.
2. **So‘rovni tekshirish.** **Bugungi ishlar** → «To‘lovlarni tekshirish» → qatorni oching. Bank ko‘chirmasida pul tushganini ko‘ring, operatsiya raqamini yozing, «Bankda tushumni tekshirdim» ni belgilang va «Tasdiqlash» ni bosing.
3. **Kurs ochilganini bilish.** Tasdiqdan keyin foydalanuvchining qo‘ng‘iroqchasiga «To‘lov tasdiqlandi» keladi, kursida «Kursni ochish» chiqadi. Sizda bu to‘lov «Moliya → To‘lovlar → Qaror qilinganlar» da «Tasdiqlangan» bo‘lib turadi.

## Kim nima qila oladi

- To‘lovni tasdiqlash, qaytarish, hisobot va rekvizit — faqat **moliyaviy vakolati** bor administrator, ikki bosqichli kirish bilan.
- Vakolatni bosh administrator beradi: Moliya → Sozlamalar → «Moliyaviy vakolat».
- O‘qituvchi, ijrochi va boshqa xodim pul ma’lumotini, chekni va to‘lovchi ismini ko‘rmaydi.

## Xaridor nimani ko‘radi

- To‘lovdan oldin: jami summa, buyurtma raqami (nusxalash tugmasi bilan), qadamlar, qaytarish shartlari va «ikki marta to‘lamang» ogohlantirishi.
- Tekshirish muddatini Moliya → Sozlamalar → «To‘lov necha soatda tekshiriladi» da yozasiz. Yozilmasa, xaridorga muddat aytilmaydi.
- Siz tasdiqlaganingizdan keyin xaridorda sahifa o‘zi yangilanadi va «Kursni boshlash» tugmasi chiqadi. Uning boshqa ochiq oynalarida ham shunday.
- «Bugungi ishlar» tepasida «Tasdiq kutayotgan to‘lovlar» soni turadi.

## Ko‘p uchraydigan holatlar

| Holat | Nima qilinadi |
|---|---|
| Boshqa odam to‘lagan | Oddiy holat. Kurs buyurtma egasiga ochiladi, to‘lovchi ismi alohida ko‘rinadi |
| Chek yo‘q | Xato emas. Bankdan tekshiriladi |
| Kam pul tushgan | Tushgan summani yozing. Buyurtma ochilmaydi, foydalanuvchiga qancha qolgani chiqadi |
| Ko‘p pul tushgan | Tushgan summani yozing. Ortiqchasi «Moliya → Qaytarish → Ortiqcha tushumlar» ga chiqadi |
| Bitta buyurtmaga ikki marta to‘langan | Ikkinchisi ham alohida operatsiya raqami bilan yoziladi va «Ortiqcha tushumlar» da turadi |
| Pul bor, xabar yo‘q | Moliya → To‘lovlar → «Bankda pul bor, lekin xabar yo‘q» |
| Pul topilmadi | «Aniqlik kiritish» yoki «Rad etish». Foydalanuvchi shu so‘rovni tuzatadi, qayta pul to‘lamaydi |

Bitta bank operatsiyasi raqami faqat bitta buyurtmaga yoziladi. Ikkinchi marta yozilsa, baza rad etadi.

## To‘lov holatlari

| Holat | Qachon |
|---|---|
| To‘lanmagan | Bankda tasdiqlangan pul yo‘q. «To‘lov qildim» xabari ham tushum emas |
| Qisman to‘langan | Tasdiqlangan pul narxdan kam. Qoldiq ko‘rinadi |
| To‘liq to‘langan | Tasdiqlangan pul narxga yetgan. Ortiqchasi alohida turadi |
| Qisman qaytarilgan | To‘langan puldan bir qismi qaytarilgan |
| To‘liq qaytarilgan | Hamma pul qaytarilgan, sof tushum 0 |

Holat hisob daftaridagi yozuvlardan chiqadi, qo‘lda o‘zgartirilmaydi. Qaytarilganda ham oldingi tasdiqlar tarixda qoladi. Sinovdagi misol: 100 000 so‘mlik xaridga 40 000 → qisman, qoldiq 60 000; yana 60 000 → to‘liq; 20 000 qaytarildi → sof 80 000; 80 000 qaytarildi → sof 0 (`tests/pay-states-postgres.test.ts`).

Buyurtmachi kelishilgan narx, tasdiqlangan pul, qaytarilgan summa, qoldiq va keyingi amalni buyurtma kartasida bir joyda ko‘radi va shu yerdan xaridga o‘tadi.

**Kechikkanlar.** «Bugungi ishlar» tepasida uch filtr bor: «Javob muddati o‘tgan», «Topshirish muddati o‘tgan», «To‘liq to‘langan, kurs ochilmagan». Oxirgisiga qisman to‘langan, bekor qilingan va to‘liq qaytarilgan xarid kirmaydi.

## Marketplace savdosi

1. «Bugungi ishlar» → Marketplace → e’lon → «Savdoni ochish»: xaridor, sotuv narxi va tannarxni yozing. Bu hali tushum emas.
2. Tovar berilgach «Topshirildi»: pul naqd yoki bankda olinganini belgilang, bank bo‘lsa operatsiya raqamini yozing. Tannarx yozilmagan bo‘lsa, avval uni so‘raydi. Shunda hisob daftariga **bitta** tushum tushadi, takror bosilsa yangi yozuv ochilmaydi.
3. «Bekor qilindi»: topshirilgan savdo bekor qilinsa, qaytarish yozuvi qo‘shiladi, asl tushum tarixda qoladi.

Tannarx faqat administratorga ko‘rinadi va foydadan ayriladi.

## Pul qaytarish

1. Moliya → Qaytarish → buyurtma raqami yoki ism bilan toping → «Pul qaytarish». Kimning ulushidan qancha ayrilishi va kurs yopilish-yopilmasligi oldindan ko‘rinadi. «Qaytarishni tasdiqlash» — hali pul ketmagan.
2. Pulni bankda o‘zingiz o‘tkazing.
3. «Pul qaytarildi» ni bosing va operatsiya raqamini yozing. Hisobotga faqat shundan keyin tushadi. Asl tushum o‘chmaydi.

Qaytarish faqat shu xaridga tegishli: boshqa kurs, bepul ruxsat, hisob va ballar joyida qoladi.

## Hisobot

- «Davr tushumi», «Bugungi tushum», kunlik grafik, taqsimot jadvali va operatsiyalar bitta yozuvdan olinadi, shuning uchun jami har doim teng.
- Kutilayotgan va rad etilgan so‘rovlar hamda bepul berilgan ruxsat daromad emas.
- «UniStay platforma ulushi» sof foyda emas. «Tushumdan foydagacha» jadvali uni alohida ko‘rsatadi: tushumdan qaytarilgan pul, o‘qituvchi va ijrochilar ulushi hamda to‘lov tizimi haqi ayrilib platforma ulushi, undan reklama va boshqa xarajatlar ayrilib **soliqdan oldingi foyda** chiqadi. Soliq alohida qatorda turadi.
- Xarajatni «Xarajat yozish» orqali kiritasiz: turi (reklama, soliq, boshqa) va xohlasangiz qaysi kurs yoki xizmat uchunligi. Shunda har mahsulotning foydasi «Eng daromadli kurslar va xizmatlar»da to‘g‘ri chiqadi.
- Hisobot kunlik, haftalik va oylik ko‘rinadi. Yozilmagan xarajat hisobga kirmaydi: tizim uni o‘zi taxmin qilmaydi.
- Ulush qoidasi keyingi sotuvlarga ishlaydi. Eski sotuv o‘z kelishuvida qoladi.

## Ulushlar (kim qancha oladi)

Moliya → **Ulushlar**. Avval kurs yoki xizmatning o‘z sharti qidiriladi, keyin odamniki (o‘qituvchi yoki ijrochi), oxirida platformaning umumiy qoidasi. Hech biri bo‘lmasa sotuv boshlanmaydi va «Bugungi ishlar»da sizga aytiladi.

1. «Ulush belgilash» → kimga, qaysi kursga yoki xizmatga → foiz. Pastda namunaviy sotuvda kim qancha olishi ko‘rinadi.
2. Kuchga kirish sanasi va sababini yozing, parol va kod bilan tasdiqlang.

- 0% va 100% ham haqiqiy qiymat. Jami doim 100%.
- Yangi foiz faqat keyingi sotuvlarga ishlaydi. Eski sotuv va uning qaytarishi o‘z foizida qoladi.
- To‘lov tizimi haqi faqat UniStay ulushidan ayriladi.

## Promokodlar

Moliya → **Promokodlar** → «Yangi promokod». Kod, foiz, boshlanish va tugash (Toshkent vaqti), jami soni, bir kishiga soni, qaysi kurs, xizmat va guruhga, faqat birinchi xaridgami, chegirmani kim qoplaydi.

- Ro‘yxatda har kodda **ishlatilgan**, **band** va **qolgan** joylar alohida.
- Xaridor to‘lovga o‘tganda joy band bo‘ladi. To‘lov haqida xabar bermasa, muddat tugagach joy bo‘shaydi.
- To‘xtatilgan kod yangi xaridda ishlamaydi. To‘lov uchun ochilgan buyurtmaning narxi saqlanadi.
- Kech kelgan to‘lovda chegirmani saqlash yoki saqlamaslikni o‘zingiz tanlaysiz. Odamdan avtomatik ravishda yana pul so‘ralmaydi.
- Bitta xaridga bitta chegirma ishlaydi.
- Saqlashdan oldin chegirma UniStay ulushiga qanday ta’sir qilishi ko‘rinadi. Umumiy ulush belgilanmagan bo‘lsa, taxminiy son o‘rniga shuni aytadi.

## Do‘stni taklif qilish

Shartlari Moliya → Sozlamalar → «Taklif» da: foiz, necha kun amal qiladi, necha kun kutiladi, nimaga ishlaydi, eng kam xarid va kim qoplaydi. Belgilanmaguncha taklif ishlamaydi.

Shubhali mukofotlar Moliya → **Takliflar** da va «Bugungi ishlar»da chiqadi. Siz tasdiqlaysiz yoki bekor qilasiz. Hech kim avtomatik bloklanmaydi.

## Nizo va pul yechish

- **Buyurtma bo‘yicha murojaat:** Bugungi ishlar → «Buyurtma bo‘yicha murojaatlar». Izoh so‘rash, tuzatishga yuborish, to‘liq yoki qisman qaytarishni ma’qullash, sabab bilan rad etish mumkin. Nizo paytida faqat bahsli summa yechilmaydi.
- **Pul yechish so‘rovi:** Bugungi ishlar → «Pul yechish so‘rovlari». Pulni bankda o‘zingiz o‘tkazasiz, keyin operatsiya raqamini yozib, «O‘tkazildi deb yozish»ni bosasiz. Rad etsangiz, pul egasining qoldig‘iga qaytadi.
- O‘z arizangiz, nizongiz yoki yechish so‘rovingiz bo‘yicha qaror chiqara olmaysiz.

## Ishga tushirishdan oldin tasdiqlanadigan sozlamalar

To‘liq ro‘yxat (16 ta): `STATUS.md` → «16.1 — qismlar bo‘yicha» → «Ishga tushirishdan oldin egasi tasdiqlaydi».

## Click va Payme

Ikkalasi ham yopiq. Kod tayyor, faqat kompyuterdagi taqlid bilan sinalgan: haqiqiy shartnoma va kalit yo‘q.

Ulash tartibi (shartnomadan keyin, egasining ruxsati bilan):

1. Kalitlar serverdagi `.env` ga yoziladi (chatga yuborilmaydi): `UNISTAY_CLICK_SERVICE_ID`, `UNISTAY_CLICK_MERCHANT_ID`, `UNISTAY_CLICK_SECRET` yoki `UNISTAY_PAYME_MERCHANT_ID`, `UNISTAY_PAYME_KEY`.
2. `UNISTAY_MODULES` ga `+pay-click` yoki `+pay-payme` qo‘shiladi.
3. Provayder kabinetida xabar manzili ko‘rsatiladi: `https://unistay.uz/api/provider/click` yoki `https://unistay.uz/api/provider/payme`.
4. Provayderning sinov muhitida tekshiriladi, keyin Moliya → Sozlamalar → «To‘lov usullari» da yoqiladi.

**Internetga chiqish rejasi.** Hozirgi ulanishda ilova hech qayerga chiqmaydi: to‘lov sahifasini foydalanuvchining brauzeri ochadi, natijani provayder o‘zi serverimizga yuboradi. Keyin provayder tomonida qo‘shimcha tekshiruv kerak bo‘lsa, ilovaga umumiy internet ochilmaydi. Bildirishnomalardagi kabi Caddy orqali faqat rasmiy manzilga bitta yo‘l ochiladi: `api.click.uz` va `checkout.paycom.uz`. Boshqa manzilga so‘rov o‘tmaydi.

## Ortga qaytarish

Bitta qismni yopish uchun faqat uning moduli olib tashlanadi: `+promo-codes`, `+referral`, `+order-care`, `+earnings`. Hammasini yopish: `UNISTAY_MODULES` dan `+finance` ni olib tashlab, `docker compose up -d app worker` ni bering. To‘lov oynasi va «Moliya» yo‘qoladi. Yozuvlar bazada qoladi, sotib olingan kurslar ochiq qoladi.
