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

/** 📜 Bozor qoidalari — LOYIHA. Bosh administrator tasdiqlamaguncha hech bir e'lon nashr qilinmaydi. */
export const marketRules = (L: Say): { id: Rule | 'money'; title: string; points: string[] }[] => [
  {
    id: 'illegal',
    title: L(
      'Sotish taqiqlangan narsalar',
      'Things you cannot sell',
      'Что нельзя продавать',
      'market.rule-illegal.title',
    ),
    points: [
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
  {
    id: 'private',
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
  {
    id: 'rights',
    title: L('Begona asarlar', 'Other people’s work', 'Чужие работы', 'market.rule-rights.title'),
    points: [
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
    title: L(
      'O‘qishdagi halollik',
      'Academic honesty',
      'Честность в учёбе',
      'market.rule-graded.title',
    ),
    points: [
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
