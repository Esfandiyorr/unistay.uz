# Restoran xodimlari uchun birinchi pullik guruh: yozma taklif qoralamasi

**Holati: qoralama.** Hech qaysi restoranga yuborilmagan. Haqiqiy guruh hali o‘tkazilmagan. `[…]` ichidagi joylarni sayt egasi to‘ldiradi va tasdiqlaydi. Ungacha bu matn va’da emas.

## 1. Taklif matni (restoran rahbariga)

**Kimga:** `[restoran nomi, rahbar]`
**Ishtirokchilar:** bitta restorandan 10–15 xodim (ofitsiant, zal menejeri, kassir).
**Maqsad:** xodimlar mehmonni kutib olish, buyurtma qabul qilish va shikoyatga javob berishni bir xil tartibda qiladi.

### Natijani oldindan kelishamiz

Rahbar bilan boshlashdan oldin quyidan 2–3 tasi tanlanadi va hozirgi holati yoziladi. Biz savdo yoki tushum o‘sishini va’da qilmaymiz: unga darsdan boshqa sabablar ham ta’sir qiladi.

| Nima kuzatiladi | Kim o‘lchaydi | Hozir | Kelishilgan maqsad |
|---|---|---|---|
| Shikoyatga to‘rt qadam bilan javob beradi (kuzatuv varag‘i) | Zal menejeri | `[…]` | `[…]` |
| Buyurtmani takrorlab, tasdiqlab oladi | Zal menejeri | `[…]` | `[…]` |
| Yakuniy testdagi o‘rtacha natija | Sayt | boshlang‘ich test | `[…]` |

### Dars jadvali (3 hafta, taklif)

Aniq kun va soatni rahbar tanlaydi: `[sana, soat, Toshkent vaqti]`.

| Hafta | Uchrashuv | Mavzu | Amaliy mashq |
|---|---|---|---|
| 1 | 1 | Boshlang‘ich baholash. Mehmonni kutib olish | Juftlikda: 30 soniyada kutib olish va joy taklif qilish |
| 1 | 2 | Buyurtma qabul qilish | Allergiya haqida so‘rash va buyurtmani takrorlash |
| 2 | 3 | Mehmon shikoyati | Sovuq ovqat, uzoq kutish va noto‘g‘ri hisob: uch vaziyat |
| 2 | 4 | Taklif qilish (majburlamasdan) | Bitta taomga ikkita mos qo‘shimcha aytish |
| 3 | 5 | Band vaqtda jamoa bo‘lib ishlash | Zal rejasi bo‘yicha vazifa taqsimlash |
| 3 | 6 | Yakuniy baholash va xulosa | Aralash vaziyat, hamkasb kuzatuv varag‘ini to‘ldiradi |

Har uchrashuv `[60]` daqiqa. Orasida saytdagi qisqa dars va mashq telefonda bajariladi.

### Baholash

1. **Boshlang‘ich:** birinchi darsdan oldin qisqa test va bitta rolli vaziyat.
2. **Yakuniy:** xuddi shu qiyinlikdagi test va vaziyat. Solishtirish faqat ikkalasini ham topshirganlar bo‘yicha.
3. **Rolli vaziyat mezoni (0–2 balldan):** tingladi; aniq uzr so‘radi; yechim va vaqt aytdi; qaytib tekshirdi. Jami 8 ball.

Natija ishdan bo‘shatish yoki jarima uchun ishlatilmasligini rahbar bilan yozma kelishing.

### Narx

- Guruh narxi: `[narx, egasi tasdiqlaydi]`
- Nimalar kiradi: `[uchrashuvlar, sayt darslari, baholash, umumiy hisobot]`
- To‘lov tartibi va qaytarish: `[egasi tasdiqlaydi, saytdagi amaldagi shartlarga mos bo‘lsin]`

## 2. Rahbar uchun hisobot namunasi

**Namuna. Sonlar o‘ylab topilgan, haqiqiy guruhniki emas.**

> Restoran piloti · REST-1
> O‘qiyotganlar: 12. Boshlagan: 12. Hamma darsni tugatgan: 10.
> «Boshlang‘ich» testi: o‘rtacha 50%, topshirgan 12 kishi.
> «Yakuniy» testi: o‘rtacha 80%, topshirgan 10 kishi.
> Birinchi va oxirgi testni topshirgan 10 kishida o‘rtacha natija: 50% → 80%.

Hisobotda ism, login va alohida odamning bali yo‘q. 5 kishidan kam topshirgan test o‘rniga «raqam ko‘rsatilmaydi» chiqadi. Xodimlarga darsdan oldin rahbar aynan shu hisobotni ko‘rishini ayting.

## 3. Sinovda nima tekshirildi

`tests/teacher-desk-postgres.test.ts` sinov bazasida 12 ta sun’iy hisob bilan butun yo‘lni o‘tadi: andozadan kurs, ko‘rik, nashr, guruhga so‘rov, o‘qituvchi tasdig‘i, boshlang‘ich va yakuniy test, jurnal, ismsiz hisobot. Begona o‘qituvchi so‘rov va jurnalni ko‘rmaydi.

Bu faqat saytdagi jarayonni tekshiradi. **Haqiqiy odamlar bilan dars, uning foydasi va narxi tekshirilmagan.**

## 4. Haqiqiy guruhni boshlash (egasi uchun)

1. Yuqoridagi `[…]` joylarni to‘ldiring, narx va shartni tasdiqlang.
2. Rahbar bilan natija, sana va xodimlarning roziligini kelishing. Matnni o‘zingiz yuborasiz.
3. **Hisoblar** bo‘limida guruh yarating (masalan, `REST-1`), o‘qituvchini biriktiring va guruhni kursda tanlanadigan qiling.
4. O‘qituvchi: **Kurs muharriri → Yangi kurs → Uch darsli andoza**. Birinchi va oxirgi darsga test qo‘shadi. Siz kursni ko‘rib, tasdiqlaysiz va nashr qilasiz.
5. **Kurslar va narxlar** bo‘limida shu kursning narxini va kim ochishini belgilang.
6. Har xodim o‘zi ro‘yxatdan o‘tadi, kursda `REST-1` ni tanlaydi. O‘qituvchi so‘rovni tasdiqlaydi.
7. Yakunda o‘qituvchi **Ballar → kurs → «Rahbar uchun umumiy hisobot (ismsiz)»** ni ochib, nusxa oladi.
8. Kelishilgan natija chiqmagan bo‘lsa ham haqiqiy sonni ayting va keyingi guruhdan oldin darsni tuzating.

To‘xtatish mezoni: ikkinchi uchrashuvga 10 kishidan kami kelsa yoki xodimlar majburan qatnashayotgani ma’lum bo‘lsa, guruh to‘xtatiladi va rahbar bilan qayta kelishiladi.
