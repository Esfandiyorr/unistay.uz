import type { Say } from './passport-text';
import type {
  Area,
  Cat,
  Complaint,
  Cond,
  Form,
  Gap,
  Origin,
  Private,
  Reason,
  Rights,
  Rule,
  Ship,
} from './market';

/* 🛍 20: bozor nomlari va qoidalari. Matnni administrator «Dizayn va kontent»da uch tilda o'zgartiradi.
   Qoidalar matni o'zgarsa, bosh administrator uni qayta tasdiqlamaguncha yangi e'lon nashr qilinmaydi
   (lib/server/market/rules.ts). */
export const marketNames = (L: Say) => ({
  form: {
    thing: L('Buyum', 'Physical item', 'Вещь', 'market.form-thing.text'),
    digital: L('Raqamli mahsulot', 'Digital product', 'Цифровой товар', 'market.form-digital.text'),
  } satisfies Record<Form, string>,
  cat: {
    craft: L('Hunarmandchilik', 'Handicraft', 'Ремесло', 'market.cat-craft.text'),
    template: L('Shablon', 'Template', 'Шаблон', 'market.cat-template.text'),
    creative: L('Ijodiy ish', 'Creative work', 'Творческая работа', 'market.cat-creative.text'),
    startup: L(
      'Startap mahsuloti',
      'Startup product',
      'Продукт стартапа',
      'market.cat-startup.text',
    ),
    book: L(
      'Kitob va o‘quv quroli',
      'Books and study supplies',
      'Книги и учебные вещи',
      'market.cat-book.text',
    ),
    tech: L('Texnika', 'Electronics', 'Техника', 'market.cat-tech.text'),
    clothes: L(
      'Kiyim va aksessuar',
      'Clothes and accessories',
      'Одежда и аксессуары',
      'market.cat-clothes.text',
    ),
    home: L('Uy-ro‘zg‘or', 'Home', 'Для дома', 'market.cat-home.text'),
    other: L('Boshqa', 'Other', 'Другое', 'market.cat-other.text'),
  } satisfies Record<Cat, string>,
  cond: {
    new: L('Yangi', 'New', 'Новое', 'market.cond-new.text'),
    good: L(
      'Ishlatilgan, yaxshi holatda',
      'Used, good condition',
      'Б/у, хорошее состояние',
      'market.cond-good.text',
    ),
    used: L(
      'Ishlatilgan, izlari bor',
      'Used, with signs of wear',
      'Б/у, есть следы',
      'market.cond-used.text',
    ),
    order: L(
      'Buyurtmaga tayyorlanadi',
      'Made to order',
      'Делается на заказ',
      'market.cond-order.text',
    ),
    proto: L('Sinov nusxasi', 'Prototype', 'Пробный образец', 'market.cond-proto.text'),
    ready: L('Tayyor', 'Ready', 'Готово', 'market.cond-ready.text'),
  } satisfies Record<Cond, string>,
  area: {
    surxondaryo: L('Surxondaryo', 'Surkhandarya', 'Сурхандарья', 'market.area-surxondaryo.text'),
    andijon: L('Andijon', 'Andijan', 'Андижан', 'market.area-andijon.text'),
    buxoro: L('Buxoro', 'Bukhara', 'Бухара', 'market.area-buxoro.text'),
    fargona: L('Farg‘ona', 'Fergana', 'Фергана', 'market.area-fargona.text'),
    jizzax: L('Jizzax', 'Jizzakh', 'Джизак', 'market.area-jizzax.text'),
    namangan: L('Namangan', 'Namangan', 'Наманган', 'market.area-namangan.text'),
    navoiy: L('Navoiy', 'Navoi', 'Навои', 'market.area-navoiy.text'),
    qashqadaryo: L('Qashqadaryo', 'Kashkadarya', 'Кашкадарья', 'market.area-qashqadaryo.text'),
    qoraqalpogiston: L(
      'Qoraqalpog‘iston',
      'Karakalpakstan',
      'Каракалпакстан',
      'market.area-qoraqalpogiston.text',
    ),
    samarqand: L('Samarqand', 'Samarkand', 'Самарканд', 'market.area-samarqand.text'),
    sirdaryo: L('Sirdaryo', 'Syrdarya', 'Сырдарья', 'market.area-sirdaryo.text'),
    toshkent: L('Toshkent shahri', 'Tashkent city', 'город Ташкент', 'market.area-toshkent.text'),
    'toshkent-v': L(
      'Toshkent viloyati',
      'Tashkent region',
      'Ташкентская область',
      'market.area-toshkent-region.text',
    ),
    xorazm: L('Xorazm', 'Khorezm', 'Хорезм', 'market.area-xorazm.text'),
    online: L('Onlayn', 'Online', 'Онлайн', 'market.area-online.text'),
  } satisfies Record<Area, string>,
  ship: {
    meet: L(
      'Uchrashib topshiriladi',
      'Handed over in person',
      'Передача при встрече',
      'market.ship-meet.text',
    ),
    post: L('Pochta yoki kuryer', 'Post or courier', 'Почта или курьер', 'market.ship-post.text'),
    online: L('Fayl ko‘rinishida', 'As a file', 'В виде файла', 'market.ship-online.text'),
  } satisfies Record<Ship, string>,
  origin: {
    made: L('O‘z ishi', 'Own work', 'Собственная работа', 'market.origin-made.text'),
    owned: L('O‘z buyumi', 'Own item', 'Собственная вещь', 'market.origin-owned.text'),
    permit: L(
      'Huquq egasi ruxsat bergan',
      'The rights holder gave permission',
      'Есть разрешение правообладателя',
      'market.origin-permit.text',
    ),
  } satisfies Record<Origin, string>,
  rights: {
    thing: L(
      'Buyumning o‘zi sotiladi',
      'You get the item itself',
      'Продаётся сама вещь',
      'market.rights-thing.text',
    ),
    personal: L(
      'Faqat o‘zi uchun ishlatish',
      'Personal use only',
      'Только для личного использования',
      'market.rights-personal.text',
    ),
    business: L(
      'Tijoratda ham ishlatish mumkin',
      'Commercial use allowed',
      'Можно использовать в бизнесе',
      'market.rights-business.text',
    ),
    full: L(
      'Hamma huquqlar xaridorga o‘tadi',
      'All rights pass to the buyer',
      'Все права переходят покупателю',
      'market.rights-full.text',
    ),
  } satisfies Record<Rights, string>,
});
export type MarketNames = ReturnType<typeof marketNames>;

/** Rad etish va shikoyat sabablari. */
export const reasonNames = (L: Say): Record<Reason | Complaint, string> => ({
  illegal: L(
    'Sotish taqiqlangan narsa',
    'Not allowed to be sold',
    'Запрещённый товар',
    'market.reason-illegal.text',
  ),
  fraud: L(
    'Firibgarlik yoki yolg‘on ma’lumot',
    'Fraud or false information',
    'Мошенничество или обман',
    'market.reason-fraud.text',
  ),
  private: L(
    'Shaxsiy ma’lumot bor yoki sotilmoqda',
    'Personal data is shown or sold',
    'Личные данные показаны или продаются',
    'market.reason-private.text',
  ),
  rights: L(
    'Begona yoki ruxsatsiz asar',
    'Someone else’s work without permission',
    'Чужая работа без разрешения',
    'market.reason-rights.text',
  ),
  graded: L(
    'Tayyor baholanadigan ish yoki imtihon javobi',
    'Ready-made graded work or exam answers',
    'Готовая учебная работа или ответы к экзамену',
    'market.reason-graded.text',
  ),
  quality: L(
    'Rasm yoki tavsif tushunarsiz',
    'Photo or description is unclear',
    'Непонятное фото или описание',
    'market.reason-quality.text',
  ),
  sold: L('Allaqachon sotilgan', 'Already sold', 'Уже продано', 'market.reason-sold.text'),
  rude: L(
    'Haqorat, tahdid yoki bosim',
    'Insults, threats or pressure',
    'Оскорбления, угрозы или давление',
    'market.reason-rude.text',
  ),
  other: L('Boshqa sabab', 'Another reason', 'Другая причина', 'market.reason-other.text'),
});

export const privateNames = (L: Say): Record<Private, string> => ({
  phone: L('telefon raqami', 'a phone number', 'номер телефона', 'market.private-phone.text'),
  card: L('karta raqami', 'a card number', 'номер карты', 'market.private-card.text'),
  email: L('e-pochta', 'an email address', 'эл. почта', 'market.private-email.text'),
  link: L(
    'havola yoki taxallus',
    'a link or username',
    'ссылка или ник',
    'market.private-link.text',
  ),
  address: L('aniq manzil', 'an exact address', 'точный адрес', 'market.private-address.text'),
});

/** Tekshiruvga yuborishdan oldin to'ldiriladigan joylar. */
export const gapNames = (L: Say): Record<Gap, string> => ({
  form: '',
  cat: '',
  cond: '',
  price: '',
  rights: '',
  title: L('Nomini yozing', 'Add a name', 'Укажите название', 'market.gap-title.text'),
  about: L(
    'Tavsifni kamida bitta gap bilan yozing',
    'Describe it in at least one sentence',
    'Опишите хотя бы одним предложением',
    'market.gap-about.text',
  ),
  pics: L(
    'Kamida bitta rasm qo‘ying',
    'Add at least one picture',
    'Добавьте хотя бы одно фото',
    'market.gap-pics.text',
  ),
  area: L('Viloyatni tanlang', 'Choose the region', 'Выберите регион', 'market.gap-area.text'),
  ship: L(
    'Qanday topshirishingizni belgilang',
    'Choose how you hand it over',
    'Отметьте способ передачи',
    'market.gap-ship.text',
  ),
  origin: L(
    'Kimniki ekanini belgilang',
    'Say whose work it is',
    'Укажите, чьё это',
    'market.gap-origin.text',
  ),
  format: L(
    'Fayl turini yozing',
    'Add the file type',
    'Укажите тип файла',
    'market.gap-format.text',
  ),
  private: L(
    'Matndan telefon, karta, havola yoki manzilni olib tashlang',
    'Remove the phone, card, link or address from the text',
    'Уберите из текста телефон, карту, ссылку или адрес',
    'market.gap-private.text',
  ),
});

/* 📜 Marketplace qoidalari. Qaysi matn amal qilishi «market-sellers» moduliga bog'liq:
   - yopiq (hozirgi tartib, egasining qarori) — faqat UniStay sotadi: shopRules;
   - yoqilsa — har kim e'lon beradi: sellerRules.
   Modul almashsa matn ham almashadi, shuning uchun bosh administrator yangisini tasdiqlamaguncha yangi e'lon chiqmaydi. */
type Rules = {
  id: Rule | 'who' | 'money' | 'ship' | 'defect' | 'claim' | 'return';
  title: string;
  points: string[];
}[];
/** Ikkala tartibda ham bir xil taqiqlar. */
const bans = (L: Say) => ({
  illegal: [
    L(
      'Qurol, o‘q-dori, portlovchi va pirotexnika buyumlari.',
      'Weapons, ammunition, explosives and fireworks.',
      'Оружие, боеприпасы, взрывчатка и пиротехника.',
      'market.rule-illegal-weapons.text',
    ),
    L(
      'Giyohvandlik va kuchli ta’sir qiluvchi moddalar, dori vositalari.',
      'Drugs, potent substances and medicines.',
      'Наркотики, сильнодействующие вещества и лекарства.',
      'market.rule-illegal-drugs.text',
    ),
    L(
      'Alkogol, tamaki, elektron sigaret va qimor buyumlari.',
      'Alcohol, tobacco, e-cigarettes and gambling items.',
      'Алкоголь, табак, электронные сигареты и предметы для азартных игр.',
      'market.rule-illegal-alcohol.text',
    ),
    L(
      'O‘g‘irlangan yoki soxta buyum, qalbaki hujjat, pul va muhr.',
      'Stolen or fake goods, forged documents, money and stamps.',
      'Краденое и подделки, фальшивые документы, деньги и печати.',
      'market.rule-illegal-fake.text',
    ),
    L(
      'Pornografik, zo‘ravonlik yoki nafratga chaqiruvchi mahsulot.',
      'Pornographic, violent or hateful products.',
      'Порнография, призывы к насилию или ненависти.',
      'market.rule-illegal-hate.text',
    ),
  ],
  private: {
    id: 'private' as const,
    title: L('Shaxsiy ma’lumotlar', 'Personal data', 'Личные данные', 'market.rule-private.title'),
    points: [
      L(
        'Odamlar ro‘yxati, telefon bazasi, pasport ma’lumoti va hujjat nusxalarini sotish taqiqlanadi.',
        'Selling lists of people, phone databases, passport details or copies of documents is forbidden.',
        'Запрещено продавать списки людей, базы телефонов, паспортные данные и копии документов.',
        'market.rule-private-lists.text',
      ),
      L(
        'Akkaunt, SIM-karta va bank kartasini sotish yoki ijaraga berish taqiqlanadi.',
        'Selling or renting out accounts, SIM cards or bank cards is forbidden.',
        'Запрещено продавать или сдавать в аренду аккаунты, SIM-карты и банковские карты.',
        'market.rule-private-accounts.text',
      ),
      L(
        'E’lon matni va rasmida telefon, uy manzili, hujjat yoki begona odamning yuzi bo‘lmasin.',
        'No phone numbers, home addresses, documents or strangers’ faces in the text or photos.',
        'В тексте и на фото не должно быть телефона, домашнего адреса, документов и лиц посторонних.',
        'market.rule-private-photo.text',
      ),
    ],
  },
  rightsTitle: L(
    'Begona asarlar',
    'Other people’s work',
    'Чужие работы',
    'market.rule-rights.title',
  ),
  rights: [
    L(
      'Kitob, kurs, musiqa, dizayn yoki dasturning ruxsatsiz nusxasini sotish taqiqlanadi.',
      'Selling unauthorised copies of books, courses, music, designs or software is forbidden.',
      'Запрещено продавать копии книг, курсов, музыки, дизайна или программ без разрешения.',
      'market.rule-rights-copies.text',
    ),
    L(
      'Buzilgan dastur, faollashtirish kaliti va pullik xizmatlarga umumiy kirish sotilmaydi.',
      'Cracked software, activation keys and shared access to paid services cannot be sold.',
      'Нельзя продавать взломанные программы, ключи активации и общий доступ к платным сервисам.',
      'market.rule-rights-keys.text',
    ),
  ],
  gradedTitle: L(
    'O‘qishdagi halollik',
    'Academic honesty',
    'Честность в учёбе',
    'market.rule-graded.title',
  ),
  graded: [
    L(
      'Baholanadigan tayyor ish: kurs ishi, diplom, referat, laboratoriya yoki uy vazifasi sotilmaydi.',
      'Ready-made graded work cannot be sold: course papers, theses, essays, lab reports or homework.',
      'Нельзя продавать готовые работы на оценку: курсовые, дипломы, рефераты, лабораторные и домашние задания.',
      'market.rule-graded-work.text',
    ),
    L(
      'Imtihon va test savollari yoki javoblarini sotish taqiqlanadi.',
      'Selling exam or test questions and answers is forbidden.',
      'Запрещено продавать вопросы и ответы к экзаменам и тестам.',
      'market.rule-graded-answers.text',
    ),
  ],
});
/** Hozirgi tartib: mahsulotni faqat sayt sotadi. */
const shopRules = (L: Say): Rules => {
  const b = bans(L);
  return [
    {
      id: 'who',
      title: L('Kim sotadi', 'Who sells', 'Кто продаёт', 'market.shop-who.title'),
      points: [
        L(
          'Marketplace’dagi hamma mahsulotni UniStay sotadi. E’lonni faqat administrator qo‘yadi.',
          'Every product in the marketplace is sold by UniStay. Only the administrator adds listings.',
          'Все товары в маркетплейсе продаёт UniStay. Объявления размещает только администратор.',
          'market.shop-who-sells.text',
        ),
        L(
          'Foydalanuvchilar hozircha e’lon bera olmaydi va bu yerda bir-biriga narsa sota olmaydi.',
          'For now, users cannot add listings or sell to each other here.',
          'Пользователи пока не могут размещать объявления и продавать здесь вещи друг другу.',
          'market.shop-who-users.text',
        ),
        L(
          'Siz mahsulotlarni ko‘rasiz va sotib olish uchun UniStay’ga sayt ichida yozasiz.',
          'You browse the products and write to UniStay inside the site to buy.',
          'Вы смотрите товары, а чтобы купить, пишете UniStay на сайте.',
          'market.shop-who-buy.text',
        ),
      ],
    },
    {
      id: 'illegal',
      title: L(
        'Nimalar sotilmaydi',
        'What is not sold here',
        'Что здесь не продаётся',
        'market.shop-illegal.title',
      ),
      points: [
        ...b.illegal,
        L(
          'Qonunda ruxsatnoma yoki litsenziya talab qilinadigan, lekin UniStay’da u yo‘q bo‘lgan tovar.',
          'Anything that legally needs a permit or licence UniStay does not have.',
          'Товар, для которого по закону нужны разрешение или лицензия, а у UniStay их нет.',
          'market.shop-illegal-licence.text',
        ),
      ],
    },
    {
      id: 'fraud',
      title: L(
        'Firibgarlikdan saqlaning',
        'Beware of fraud',
        'Остерегайтесь мошенников',
        'market.shop-fraud.title',
      ),
      points: [
        L(
          'E’londa mahsulotning o‘z rasmi, haqiqiy holati va ma’lum kamchiliklari ko‘rsatiladi.',
          'A listing shows the product’s own photo, its real condition and any known defects.',
          'В объявлении показаны фото самого товара, его настоящее состояние и известные недостатки.',
          'market.shop-fraud-honest.text',
        ),
        L(
          'Boshqa odam Marketplace nomidan narsa sotmoqchi bo‘lsa yoki pul so‘rasa, to‘lamang va bizga xabar bering.',
          'If someone else offers you goods or asks for money in the name of the marketplace, do not pay and tell us.',
          'Если кто-то другой от имени маркетплейса предлагает товар или просит деньги, не платите и сообщите нам.',
          'market.shop-fraud-others.text',
        ),
        L(
          'UniStay karta PIN-kodi, CVV yoki SMS-kodni so‘ramaydi. Ularni hech kimga aytmang.',
          'UniStay never asks for a card PIN, CVV or SMS code. Do not share them with anyone.',
          'UniStay не спрашивает PIN-код, CVV и код из SMS. Никому их не сообщайте.',
          'market.shop-fraud-codes.text',
        ),
      ],
    },
    b.private,
    {
      id: 'rights',
      title: b.rightsTitle,
      points: [
        ...b.rights,
        L(
          'Boshqa odamning ishi faqat uning yozma ruxsati bilan sotiladi.',
          'Someone else’s work is sold only with their written permission.',
          'Чужая работа продаётся только с письменного разрешения автора.',
          'market.shop-rights-permit.text',
        ),
      ],
    },
    {
      id: 'graded',
      title: b.gradedTitle,
      points: [
        ...b.graded,
        L(
          'Bo‘sh shablon va o‘quv qo‘llanma sotilishi mumkin.',
          'Blank templates and study guides may be sold.',
          'Пустые шаблоны и учебные пособия продавать можно.',
          'market.shop-graded-allowed.text',
        ),
      ],
    },
    {
      id: 'money',
      title: L('Sotib olish', 'Buying', 'Покупка', 'market.shop-money.title'),
      points: [
        L(
          'Marketplace’da onlayn to‘lov yo‘q. Narx, to‘lov va topshirish sotib olishdan oldin yozishmada kelishiladi.',
          'There is no online payment in the marketplace. The price, payment and handover are agreed in the chat before you buy.',
          'Онлайн-оплаты в маркетплейсе нет. Цену, оплату и передачу согласуют в переписке до покупки.',
          'market.shop-money-terms.text',
        ),
        L(
          'Mahsulotni olayotganda ko‘rib, tekshirib oling. Olingan mahsulot qaytarib olinmaydi.',
          'Look the product over and check it when you receive it. Once taken, it cannot be returned.',
          'Осмотрите и проверьте товар при получении. Полученный товар возврату не подлежит.',
          'market.shop-money-check.text',
        ),
        L(
          'Yozishmada haqorat qilgan, qo‘rqitgan yoki aldagan foydalanuvchi Marketplace’da cheklanadi. Bu qarorga e’tiroz bildirish mumkin.',
          'A user who insults, threatens or deceives in the chat is restricted in the marketplace. This decision can be appealed.',
          'Пользователя, который оскорбляет, угрожает или обманывает в переписке, ограничивают в маркетплейсе. Решение можно обжаловать.',
          'market.shop-money-chat.text',
        ),
      ],
    },
  ];
};
/** «market-sellers» yoqilganda: foydalanuvchilar bir-biriga sotadi. */
const sellerRules = (L: Say): Rules => {
  const b = bans(L);
  return [
    {
      id: 'illegal',
      title: L(
        'Sotish taqiqlangan narsalar',
        'Things you cannot sell',
        'Что нельзя продавать',
        'market.rule-illegal.title',
      ),
      points: [
        ...b.illegal,
        L(
          'Qonunda ruxsatnoma yoki litsenziya talab qilinadigan, lekin sizda u yo‘q bo‘lgan har qanday tovar.',
          'Anything that legally needs a permit or licence you do not have.',
          'Любой товар, для которого по закону нужны разрешение или лицензия, а у вас их нет.',
          'market.rule-illegal-licence.text',
        ),
      ],
    },
    {
      id: 'fraud',
      title: L('Firibgarlik', 'Fraud', 'Мошенничество', 'market.rule-fraud.title'),
      points: [
        L(
          'O‘zingizda yo‘q narsani sotish, begona rasmni o‘zingizniki deb ko‘rsatish.',
          'Selling what you do not have or passing off someone else’s photo as yours.',
          'Продавать то, чего у вас нет, или выдавать чужое фото за своё.',
          'market.rule-fraud-photo.text',
        ),
        L(
          'Kamchilikni yashirish, soxta chegirma va «kafolatlangan daromad» va’dasi.',
          'Hiding defects, fake discounts and promises of “guaranteed income”.',
          'Скрывать недостатки, обещать ложные скидки и «гарантированный доход».',
          'market.rule-fraud-promise.text',
        ),
        L(
          'Karta PIN-kodi, CVV yoki SMS-kodni so‘rash. Ularni hech kimga aytmang.',
          'Asking for a card PIN, CVV or SMS code. Never share them with anyone.',
          'Спрашивать PIN-код, CVV или код из SMS. Никому их не сообщайте.',
          'market.rule-fraud-codes.text',
        ),
      ],
    },
    b.private,
    {
      id: 'rights',
      title: b.rightsTitle,
      points: [
        ...b.rights,
        L(
          'Boshqa odam ishini sotsangiz, uning yozma ruxsati bo‘lishi kerak.',
          'To sell someone else’s work you need their written permission.',
          'Чтобы продавать чужую работу, нужно письменное разрешение автора.',
          'market.rule-rights-permit.text',
        ),
      ],
    },
    {
      id: 'graded',
      title: b.gradedTitle,
      points: [
        ...b.graded,
        L(
          'Bo‘sh shablon va o‘zingiz yozgan o‘quv qo‘llanma mumkin.',
          'Blank templates and study guides you wrote yourself are allowed.',
          'Пустые шаблоны и написанные вами учебные пособия можно.',
          'market.rule-graded-allowed.text',
        ),
      ],
    },
    {
      id: 'money',
      title: L(
        'Pul va topshirish',
        'Money and handover',
        'Деньги и передача',
        'market.rule-money.title',
      ),
      points: [
        L(
          'UniStay to‘lovni qabul qilmaydi, komissiya olmaydi va yetkazib berishga kafolat bermaydi. Narx va topshirishni ikki tomon o‘zi kelishadi.',
          'UniStay does not take payments, charge commission or guarantee delivery. The two sides agree on price and handover themselves.',
          'UniStay не принимает оплату, не берёт комиссию и не гарантирует доставку. О цене и передаче стороны договариваются сами.',
          'market.rule-money-none.text',
        ),
        L(
          'Buyumni jamoat joyida ko‘rib oling va ko‘rmasdan oldindan pul o‘tkazmang.',
          'Meet in a public place, check the item, and do not pay before you see it.',
          'Встречайтесь в людном месте, осматривайте вещь и не платите заранее, не увидев её.',
          'market.rule-money-meet.text',
        ),
        L(
          'Qoida buzilsa, e’lon qaytariladi yoki olib tashlanadi, takrorlansa sotuvchi cheklanadi. Har qarorga e’tiroz bildirish mumkin.',
          'If a rule is broken, the listing is returned or removed, and repeated cases limit the seller. Every decision can be appealed.',
          'При нарушении объявление возвращают или снимают, при повторе продавца ограничивают. Любое решение можно обжаловать.',
          'market.rule-money-decision.text',
        ),
      ],
    },
  ];
};
/** Hozir amal qiladigan qoidalar: everyone — e'lonni har kim beradi («market-sellers» yoqilgan). */
export const marketRules = (L: Say, everyone: boolean): Rules =>
  everyone ? sellerRules(L) : shopRules(L);

/** 📦 [15] Tovar shartlari — xizmatning qabul va tuzatish qoidalaridan alohida. Bu QORALAMA: xaridor uni faqat bosh
    administrator tasdiqlagach ko'radi. Kvadrat qavsdagi joylarni egasi to'ldiradi, to'ldirilmaguncha server
    tasdiqlatmaydi (lib/server/market/rules.ts). */
export const marketTerms = (L: Say): Rules => [
  {
    id: 'ship',
    title: L('Yetkazib berish', 'Delivery', 'Доставка', 'market.terms-ship.title'),
    points: [
      L(
        'Topshirish usuli har mahsulot sahifasida yozilgan. Vaqti va joyi xariddan oldin yozishmada kelishiladi.',
        'The way of handing over is written on each product page. The time and place are agreed in the chat before you buy.',
        'Способ передачи указан на странице товара. Время и место согласуют в переписке до покупки.',
        'market.terms-ship-how.text',
      ),
      L(
        'Yetkazib berish hududi, narxi va muddati: [egasi to‘ldiradi].',
        'Delivery area, cost and time: [to be filled in by the owner].',
        'Район, стоимость и срок доставки: [заполняет владелец].',
        'market.terms-ship-cost.text',
      ),
    ],
  },
  {
    id: 'defect',
    title: L(
      'Nuqsonli tovar',
      'Defective goods',
      'Товар с недостатком',
      'market.terms-defect.title',
    ),
    points: [
      L(
        'Ma’lum kamchilik e’londa yoziladi. Mahsulotni olayotganda ko‘rib, tekshirib oling.',
        'Known defects are written in the listing. Look the product over and check it when you receive it.',
        'Известные недостатки указаны в объявлении. Осмотрите и проверьте товар при получении.',
        'market.terms-defect-check.text',
      ),
      L(
        'E’londa yozilmagan nuqson keyin chiqsa, rasmi bilan yozing. Xabar berish muddati va yechimi: [egasi va yurist to‘ldiradi].',
        'If a defect that was not in the listing shows up later, write to us with a photo. The time limit and the remedy: [to be filled in by the owner and a lawyer].',
        'Если позже обнаружится недостаток, не указанный в объявлении, напишите нам и приложите фото. Срок обращения и решение: [заполняют владелец и юрист].',
        'market.terms-defect-later.text',
      ),
    ],
  },
  {
    id: 'claim',
    title: L(
      'Shikoyat va murojaat',
      'Complaints and contact',
      'Жалобы и обращения',
      'market.terms-claim.title',
    ),
    points: [
      L(
        'Savol va shikoyatni mahsulot sahifasidagi yozishmada yoki «Bog‘lanish» sahifasi orqali yuborasiz.',
        'Send questions and complaints in the chat on the product page or through the “Contact us” page.',
        'Вопросы и жалобы отправляйте в переписке на странице товара или через страницу «Связаться с нами».',
        'market.terms-claim-where.text',
      ),
      L(
        'Javob berish muddati: [egasi to‘ldiradi].',
        'Time to reply: [to be filled in by the owner].',
        'Срок ответа: [заполняет владелец].',
        'market.terms-claim-time.text',
      ),
    ],
  },
  {
    id: 'return',
    title: L('Qaytarish', 'Returns', 'Возврат', 'market.terms-return.title'),
    points: [
      L(
        'Ko‘rib, tekshirib olingan mahsulot qaytarib olinmaydi.',
        'A product you have looked over, checked and taken cannot be returned.',
        'Осмотренный, проверенный и полученный товар возврату не подлежит.',
        'market.terms-return-none.text',
      ),
      L(
        'Bu qoida qonun bergan huquqlaringizni cheklamaydi.',
        'This rule does not limit your rights under the law.',
        'Это правило не ограничивает ваши права по закону.',
        'market.terms-return-law.text',
      ),
    ],
  },
];
