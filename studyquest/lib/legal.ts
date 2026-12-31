/* 📄 Ochiq huquqiy sahifalar matni (/privacy va /delete-account) — uch tilda. Google Play talabi: maxfiylik siyosati
   va hisobni o'chirish yo'riqnomasi ilovaga kirmasdan ham ochilishi kerak. Operator nomi va email — administrator
   «Sayt boshqaruvi → 📱 Ilova»da kiritadi (lib/server/app-store.ts). */

export type LegalLang = 'uz' | 'ru' | 'en';
export const LEGAL_LANGS: LegalLang[] = ['uz', 'ru', 'en'];
export const legalLang = (v: unknown): LegalLang => (v === 'ru' || v === 'en' ? v : 'uz');
export const LEGAL_UPDATED = '2026-12-31';
export const APP_NAME = 'Unistay';

/** p — ro'yxatdan oldingi matn, ul — ro'yxat, note — ro'yxatdan keyingi izoh */
export type LegalSection = {
  h: string;
  p?: string[];
  ul?: string[];
  ol?: string[];
  note?: string[];
};
export type LegalDoc = { title: string; lead: string; updated: string; sections: LegalSection[] };
/** own — sayt o'z serverida (UZCLOUD) ishlayapti: ma'lumot Firebase va Vercel'ga bormaydi.
    sellers — Marketplace'da foydalanuvchilar ham sotadi («market-sellers» moduli); yo'q bo'lsa — faqat sayt sotadi. */
type Who = {
  operator: string;
  email: string;
  own?: boolean;
  sellers?: boolean;
  /** «marketplace» moduli yoqilgan; yopiq bo'lsa savdo haqida va'da yozilmaydi */
  market?: boolean;
  /** «usage-stats» moduli yoqilgan */
  stats?: boolean;
};

const contact = (w: Who, l: LegalLang) => {
  const chat =
    l === 'uz'
      ? 'ilova ichidagi «Kurs → Adminga xabar» bo‘limi'
      : l === 'ru'
        ? 'раздел «Курс → Написать админу» в приложении'
        : 'the “Course → Message the admin” section inside the app';
  return w.email ? w.email + (l === 'uz' ? ' yoki ' : l === 'ru' ? ' или ' : ' or ') + chat : chat;
};
const operator = (w: Who, l: LegalLang) =>
  w.operator ||
  (l === 'uz'
    ? '«Unistay» platformasi ma’muriyati'
    : l === 'ru'
      ? 'администрация платформы «Unistay»'
      : 'the administration of the “Unistay” platform');

/* 🔎 [83] Ikki bo'lim o'z serverimizdagi rejimga tegishli va kod bilan solishtirilgan: umumiy sonlar — lib/usage.ts va
   usage_counts jadvali; kim nimani ko'radi — docs/unistay/ROLES.md, toWork() (lib/server/services.ts), access.ts. */
const ownSections = (l: LegalLang, stats: boolean): LegalSection[] =>
  l === 'ru'
    ? [
        {
          h: 'Кто из сотрудников что видит',
          ul: [
            'преподаватель — прогресс, ответы и оценки только своих групп, вопросы по своим урокам; в своих продажах он видит курс и сумму, но не видит, кто купил;',
            'исполнитель — только назначенный ему заказ: текст, файлы и переписку. Телефон, Telegram, email, оплату и чек он не видит;',
            'помощник администратора и служба поддержки — сообщения и вопросы, адресованные администрации. Оплата и список аккаунтов им закрыты;',
            'администратор — аккаунты, заказы, сообщения и результаты обучения;',
            'администратор с финансовым допуском — дополнительно заявления об оплате: имя плательщика, сумму, дату, номер операции и чек. Этот допуск выдаёт только главный администратор.',
          ],
          note: [
            'Сотрудники входят с двухэтапной проверкой. Решения об оплате записываются в журнал.',
          ],
        },
        {
          h: 'Общая статистика',
          p: [
            stats
              ? 'Чтобы понять, где людям неудобно, сайт считает общие числа за день.'
              : 'Сейчас этот подсчёт отключён. Если его включат, сайт будет считать только общие числа за день.',
          ],
          ul: [
            'считаются: посещение сайта, просмотр товара или услуги (отдельно — без входа), регистрация в том же посещении и начало покупки; шаги в услугах, книгах и уроках — открыл раздел, выбрал, начал и дошёл до конца; ошибки на этих шагах;',
            'хранятся только пять полей: день, раздел, шаг, вид (шаг или ошибка) и число;',
            'имя, логин, IP-адрес, устройство, текст поиска и название курса, книги или услуги в эту таблицу не записываются, поэтому узнать по ней человека нельзя.',
          ],
        },
      ]
    : l === 'en'
      ? [
          {
            h: 'What each staff role can see',
            ul: [
              'a teacher sees the progress, answers and grades of their own groups only, and questions about their own lessons; in their sales they see the course and the amount, but not who bought it;',
              'a specialist sees only the order assigned to them: the text, files and conversation. They do not see your phone, Telegram, email, payment or receipt;',
              'an administrator’s assistant and support staff see messages and questions sent to the administration. Payments and the account list are closed to them;',
              'an administrator sees accounts, orders, messages and learning results;',
              'an administrator with financial rights also sees payment reports: the payer’s name, amount, date, operation number and receipt. Only the chief administrator grants this right.',
            ],
            note: ['Staff sign in with two-step verification. Payment decisions are logged.'],
          },
          {
            h: 'Overall statistics',
            p: [
              stats
                ? 'To see where people have difficulty, the site counts overall numbers per day.'
                : 'This counting is off now. If it is turned on, the site will count only overall numbers per day.',
            ],
            ul: [
              'what is counted: a visit to the site, a view of a product or service (separately, without signing in), a registration during the same visit and the start of a purchase; steps in services, books and lessons — opened the section, chose, started and finished; errors at these steps;',
              'only five fields are stored: the day, section, step, kind (step or error) and the number;',
              'your name, login, IP address, device, search text and the title of a course, book or service are not written to this table, so it cannot be used to identify a person.',
            ],
          },
        ]
      : [
          {
            h: 'Xodimlardan kim nimani ko‘radi',
            ul: [
              'o‘qituvchi — faqat o‘z guruhlarining o‘zlashtirishi, javoblari va baholarini, o‘z darslari bo‘yicha savollarni; o‘z sotuvlarida kurs va summani ko‘radi, kim sotib olganini ko‘rmaydi;',
              'ijrochi — faqat o‘ziga biriktirilgan buyurtmaning matni, fayllari va yozishmasini. Telefon, Telegram, email, to‘lov va chek unga ko‘rinmaydi;',
              'administrator yordamchisi va yordam xodimi — ma’muriyatga yozilgan xabar va savollarni. To‘lovlar va hisoblar ro‘yxati ularga yopiq;',
              'administrator — hisoblar, buyurtmalar, xabarlar va o‘qish natijalarini;',
              'moliyaviy vakolatli administrator — bularga qo‘shimcha to‘lov xabarlarini: to‘lovchi ismi, summa, sana, operatsiya raqami va chek. Bu vakolatni faqat bosh administrator beradi.',
            ],
            note: [
              'Xodimlar ikki bosqichli himoya bilan kiradi. To‘lov bo‘yicha qarorlar jurnalga yoziladi.',
            ],
          },
          {
            h: 'Umumiy statistika',
            p: [
              stats
                ? 'Odamlar qayerda qiynalayotganini bilish uchun sayt kunlik umumiy sonlarni hisoblaydi.'
                : 'Hozir bu hisob o‘chirilgan. Yoqilsa, sayt faqat kunlik umumiy sonlarni hisoblaydi.',
            ],
            ul: [
              'nimalar sanaladi: saytga tashrif, mahsulot yoki xizmatni ko‘rish (kirmasdan ko‘rilgani alohida), shu tashrifda ro‘yxatdan o‘tish va xaridni boshlash; xizmat, kitob va darsda bo‘limni ochish, tanlash, boshlash va oxiriga yetish; shu bosqichlardagi xatolar;',
              'faqat beshta maydon saqlanadi: kun, bo‘lim, bosqich, turi (bosqich yoki xato) va soni;',
              'ism, login, IP manzil, qurilma, qidiruv matni hamda kurs, kitob yoki xizmat nomi bu jadvalga yozilmaydi, shuning uchun undan odamni aniqlab bo‘lmaydi.',
            ],
          },
        ];
/** O'z serverimizda «5. Himoya»dan keyin ikki bo'lim qo'shiladi va raqamlar qayta qo'yiladi. */
export function privacyDoc(l: LegalLang, w: Who): LegalDoc {
  const doc = privacyBase(l, w);
  if (!w.own) return doc;
  const s = [...doc.sections];
  s.splice(5, 0, ...ownSections(l, !!w.stats));
  return {
    ...doc,
    sections: s.map((x, i) => ({ ...x, h: `${i + 1}. ${x.h.replace(/^\d+\. /, '')}` })),
  };
}
function privacyBase(l: LegalLang, w: Who): LegalDoc {
  const op = operator(w, l),
    c = contact(w, l);
  if (l === 'ru')
    return {
      title: 'Политика конфиденциальности',
      lead: `Эта политика объясняет, какие данные собирает учебная платформа «${APP_NAME}» (сайт и приложение для Android), зачем они нужны и как их удалить.`,
      updated: 'Обновлено: ' + LEGAL_UPDATED,
      sections: [
        {
          h: '1. Кто отвечает за данные',
          p: [
            `Оператор платформы: ${op}. По вопросам о данных пишите: ${c}.`,
            'Платформа предназначена для студентов и других учащихся старше 16 лет. Мы не собираем данные детей младше 13 лет намеренно.',
          ],
        },
        {
          h: '2. Какие данные мы собираем',
          ul: [
            'Данные аккаунта: имя и фамилия, учебная группа (для студентов университета), адрес электронной почты (если вы регистрируетесь по email) и пароль — пароль хранится только в зашифрованном (хешированном) виде.',
            'Учебные данные: какие темы и слайды вы прочитали, время чтения, ответы на тесты и задания, баллы, оценки, достижения и место в рейтинге.',
            'Содержимое, которое вы создаёте: сообщения в переписке с администратором, загруженные работы, выбранный аватар.',
            ...(w.own
              ? [
                  'Фото профиля (по желанию): на сайте его видите только вы в личном кабинете. Данные съёмки и место из файла удаляются. Фото можно заменить или удалить в любой момент; при удалении аккаунта оно удаляется тоже.',
                  'Бланки вопросов в Арене: вопросы, картинки и название, которые вы добавили. Личный бланк видите только вы. Если вы добавите его в библиотеку, вопросы, картинки и указанное вами имя автора (или имя и первая буква фамилии) увидят все пользователи, вошедшие на сайт. Данные съёмки из картинок удаляются. Бланк можно убрать из библиотеки или удалить в любое время; при удалении аккаунта удаляется и он.',
                ]
              : []),
            'Личные заметки и закладки: сохраняются в вашем аккаунте; локальные черновики и настройки чтения — в браузере. Категории уведомлений сохраняются для аккаунта. Запрос помощи со входом содержит указанные вами имя, группу, контакт и сообщение; их видят преподаватели и администратор.',
            'Игры и живой тест: участие, ответы и результаты.',
            'Платные услуги и подписка: текст заказа, желаемый срок, телефон или Telegram (если указали), приложенные файлы и готовый результат, переписка по заказу, оплаченная сумма, ваш комментарий и скриншот чека (если чек поддельный — запись о блокировке с именем и датой), ваша оценка и отзыв, а также срок действия подписки. Заказ, файлы и переписку видят администратор и назначенный вам исполнитель; исполнителю не показывают телефон, Telegram, email, оплату и чек; при подготовке результата текст заказа и ваши файлы могут обрабатываться инструментами искусственного интеллекта. Файлы удаляются через 90 дней после сдачи работы или сразу при отмене; заказ можно удалить самому.',
            'Подготовка к итоговому тесту: когда открыт раздел, верно или неверно вы ответили на каждый вопрос и результаты итоговых тестов. При успешной сдаче выдаётся сертификат. По ссылке или QR-коду для проверки подлинности видны только ваше имя, название курса, дата и текущее состояние сертификата; балл и группу видите только вы и администратор.',
            ...(w.own
              ? [
                  !w.market
                    ? 'Маркетплейс сейчас закрыт: товары не показываются, написать о них нельзя. Прежняя переписка удаляется через 180 дней после последнего сообщения или вместе с аккаунтом.'
                    : w.sellers
                      ? 'Маркетплейс: объявления, которые вы размещаете (текст, фото, цена, область), после проверки видят все вошедшие пользователи вместе с вашим именем и первой буквой фамилии. Телефон, логин и адрес не показываются. Данные съёмки и место удаляются из фото. Переписку по объявлению читаете только вы и второй участник; модератор открывает её, только если один из вас подал жалобу, и это записывается в журнал. Переписка удаляется через 180 дней после последнего сообщения. Продавцу не сообщают, кто пожаловался. Оплату сайт не принимает. Всё это удаляется вместе с аккаунтом.'
                      : 'Маркетплейс: товары пока продаёт только UniStay, пользователи объявлений не размещают. Если вы пишете о товаре, администратор, который его разместил, видит ваше имя, первую букву фамилии и ваши сообщения. Телефон, логин и адрес не показываются. Переписку читаете только вы и этот администратор; модератор открывает её, только если один из вас подал жалобу, и это записывается в журнал. Собеседнику не сообщают, кто пожаловался. Переписка удаляется через 180 дней после последнего сообщения или вместе с аккаунтом. Онлайн-оплаты в маркетплейсе нет.',
                ]
              : []),
            'Гранты: если вы сохраните грант или заполните данные для сравнения (уровень, направление, средний балл, языки), их видите только вы; данные для сравнения хранятся с вашего согласия и удаляются одной кнопкой. Заявку сайт никуда не отправляет.',
            'Обо мне и CV: ваши ответы на вопросы читаете вы и администратор UniStay, он видит их вместе с вашим именем. Ответы хранятся только с вашего согласия и для одной цели: подсказывать подходящие вам гранты, проекты, конкурсы и план действий. Все вопросы необязательные, ответ можно изменить или удалить в любой момент; если удалить все ответы, согласие тоже отзывается. Каждое открытие ответов администратором записывается в журнал. Добавленные вами опыт, образование, навыки, контакты и CV в этом разделе видите только вы. Ответы не передаются внешним сервисам, а если это изменится, мы сначала отдельно спросим ваше согласие. CV в PDF создаётся по вашему запросу и на сайте не хранится. Если вы создадите ссылку, по ней видны только выбранные вами записи; ссылку можно закрыть или заменить в любой момент, но уже скачанный кем-то PDF отозвать нельзя. При удалении аккаунта всё это удаляется.',
            'Доступ к курсу: если вы запросили доступ к курсу (в том числе к платному) — имя, email, время запроса и ваш комментарий, например номер чека (их видит только администратор).',
            'Покупка аватара: время запроса «Я оплатил», ваш комментарий (например, номер чека) и срок действия права на аватар.',
            'Уведомления: если вы включили уведомления — технический адрес вашего браузера или устройства (push-подписка), чтобы доставлять сообщения.',
            'Технические данные: время входа и сведения, необходимые для защиты аккаунта. На устройстве хранятся настройки (язык, тема, прочитанные объявления).',
          ],
          note: [
            'Мы не запрашиваем доступ к камере, микрофону, контактам или геолокации. В приложении нет рекламных SDK и сторонних счётчиков аналитики.',
          ],
        },
        {
          h: '3. Зачем нужны данные',
          ul: [
            'чтобы вы могли входить в аккаунт и продолжать обучение с того же места;',
            'чтобы преподаватель видел успеваемость и выставлял оценки;',
            'чтобы показывать рейтинг (имя, группа и баллы видны другим пользователям; показ в рейтинге платформы можно отключить в профиле);',
            'чтобы работали переписка с администратором, игры и живой тест;',
            'чтобы присылать уведомления, которые вы включили;',
            'чтобы защищать платформу от злоупотреблений.',
          ],
        },
        {
          h: '4. Кому передаются данные',
          p: [
            'Мы не продаём ваши данные и не передаём их рекламодателям. Данные обрабатывают только поставщики, без которых платформа не работает:',
          ],
          ul: [
            ...(w.own
              ? ['UZCLOUD — сервер в Узбекистане, на котором работает сайт и хранятся данные;']
              : [
                  'Google Firebase (Google LLC) — вход в аккаунт и хранение данных;',
                  'Vercel Inc. — размещение сайта;',
                ]),
            'службы push-уведомлений вашего браузера или устройства (Google, Apple, Mozilla, Microsoft) — доставка уведомлений;',
            'YouTube (Google LLC) — если вы открываете встроенное учебное видео.',
          ],
        },
        {
          h: '5. Защита и срок хранения',
          p: [
            'Данные передаются по защищённому соединению (HTTPS). Доступ зависит от роли и проверяется на сервере при каждом запросе.',
            'Данные хранятся, пока существует ваш аккаунт. Сообщения администратору удаляются автоматически через 7 дней. После удаления аккаунта личные данные удаляются в течение 30 дней. Итоговые оценки студентов университета могут сохраняться у преподавателя как учебная документация.',
          ],
        },
        {
          h: '6. Ваши права',
          ul: [
            'посмотреть и изменить свои данные в разделе «Профиль»;',
            'отключить уведомления и показ в рейтинге платформы;',
            'удалить аккаунт и данные: «Профиль → Удалить аккаунт» или страница /delete-account;',
            `задать вопрос или попросить копию данных: ${c}.`,
          ],
        },
        {
          h: '7. Изменения',
          p: [
            'Если политика изменится, новая версия появится на этой странице с новой датой. О существенных изменениях мы сообщим объявлением в приложении.',
          ],
        },
      ],
    };
  if (l === 'en')
    return {
      title: 'Privacy Policy',
      lead: `This policy explains what data the “${APP_NAME}” learning platform (website and Android app) collects, why it is needed and how to delete it.`,
      updated: 'Updated: ' + LEGAL_UPDATED,
      sections: [
        {
          h: '1. Who is responsible',
          p: [
            `Platform operator: ${op}. For questions about your data, write to: ${c}.`,
            'The platform is intended for university students and other learners aged 16 and over. We do not knowingly collect data from children under 13.',
          ],
        },
        {
          h: '2. What we collect',
          ul: [
            'Account data: first and last name, study group (for university students), email address (if you register by email) and password — the password is stored only in hashed form.',
            'Learning data: topics and slides you read, reading time, answers to tests and assignments, points, grades, achievements and leaderboard position.',
            'Content you create: messages in the conversation with the administrator, uploaded work, your chosen avatar.',
            ...(w.own
              ? [
                  'Profile photo (optional): on the site only you see it, in your own account page. Camera details and location are removed from the file. You can change or delete the photo at any time; it is also deleted together with the account.',
                  'Arena question sets: the questions, pictures and title you add. A private set is visible only to you. If you add it to the library, every signed-in user can see the questions, the pictures and the author name you gave (or your first name and initial). Camera details are removed from the pictures. You can take the set out of the library or delete it at any time; it is also deleted together with the account.',
                ]
              : []),
            'Private notes and bookmarks are saved to your account; local drafts and reading preferences stay in your browser. Notification category choices are stored for your account. Sign-in help requests include the name, group, contact and message you submit; teachers and administrators can see these requests.',
            'Games and the live quiz: participation, answers and results.',
            'Paid services and Premium: the order text, the wanted date, a phone number or Telegram (if you add one), files you attach and the delivered result, the order conversation, the amount you paid, your note and the receipt screenshot (if the receipt is fake — a block record with your name and date), your rating and review, and the period of your Premium. The administrator and the specialist assigned to your order see the order, its files and the conversation; the specialist does not see your phone, Telegram, email, payment or receipt; to prepare the result, the order text and your files may be processed with artificial intelligence tools. Files are deleted 90 days after delivery or at once if the order is cancelled; you can delete an order yourself.',
            'Final exam preparation: when the section was opened for you, whether each of your answers was right or wrong, and your final exam results. If you pass, you get a certificate. Anyone with its link or QR code can check that it is genuine and sees only your name, the course, the date and the current status; only you and the administrator see the score and group.',
            ...(w.own
              ? [
                  !w.market
                    ? 'Marketplace: it is closed now, so products are not shown and you cannot write about them. Earlier conversations are deleted 180 days after the last message, or together with your account.'
                    : w.sellers
                      ? 'Marketplace: once checked, your listings (text, pictures, price, region) are visible to every signed-in user together with your first name and the first letter of your surname. Your phone, login and address are not shown. Camera details and location are removed from the pictures. Only you and the other person read the conversation about a listing; a moderator opens it only if one of you complains, and this is logged. A conversation is deleted 180 days after its last message. The seller is not told who complained. The site does not take payments. All of this is deleted with your account.'
                      : 'Marketplace: for now only UniStay sells products and users do not add listings. If you write about a product, the administrator who added it sees your first name, the first letter of your surname and what you write. Your phone, login and address are not shown. Only you and that administrator read the conversation; a moderator opens it only if one of you complains, and this is logged. The other person is not told who complained. A conversation is deleted 180 days after its last message, or together with your account. There is no online payment in the marketplace.',
                ]
              : []),
            'Grants: if you save a grant or fill in the details for matching (level, field, grade average, languages), only you can see them; the matching details are kept with your consent and can be deleted with one button. The site never sends an application anywhere.',
            'About me and CV: your answers to the questions are read by you and the UniStay administrator, who sees them together with your name. They are kept only with your consent and for one purpose: to suggest grants, projects, contests and a roadmap that suit you. All questions are optional, and you can change or delete an answer at any time; deleting all of them also withdraws your consent. Each time the administrator opens the answers, it is logged. The experience, education, skills and contacts you add, and your CV, are visible only to you in this section. The answers are not sent to any outside service, and we will ask for your separate consent before that ever changes. The CV PDF is created when you ask for it and is not stored on the site. If you create a link, it shows only the entries you chose; you can close or replace it at any time, but a PDF someone has already downloaded cannot be recalled. All of this is deleted with your account.',
            'Course access: if you request access to a course (including a paid one) — your name, email, the time of the request and your note, for example a receipt number (seen only by the administrator).',
            'Avatar purchase: the time of your “I paid” request, your note (for example a receipt number) and how long your avatar right lasts.',
            'Notifications: if you turn notifications on — the technical address of your browser or device (push subscription) used to deliver messages.',
            'Technical data: sign-in time and information needed to protect the account. Settings (language, theme, announcements you have read) are stored on your device.',
          ],
          note: [
            'We do not request access to your camera, microphone, contacts or location. The app contains no advertising SDKs and no third-party analytics trackers.',
          ],
        },
        {
          h: '3. Why we use it',
          ul: [
            'to let you sign in and continue learning where you left off;',
            'to let the teacher see progress and give grades;',
            'to show leaderboards (name, group and points are visible to other users; you can hide yourself from the platform leaderboard in your profile);',
            'to run messages to the administrator, games and the live quiz;',
            'to send the notifications you turned on;',
            'to protect the platform from abuse.',
          ],
        },
        {
          h: '4. Who receives data',
          p: [
            'We do not sell your data and do not share it with advertisers. Data is processed only by the providers the platform needs to work:',
          ],
          ul: [
            ...(w.own
              ? ['UZCLOUD — the server in Uzbekistan that runs the site and stores the data;']
              : [
                  'Google Firebase (Google LLC) — sign-in and data storage;',
                  'Vercel Inc. — website hosting;',
                ]),
            'the push services of your browser or device (Google, Apple, Mozilla, Microsoft) — delivering notifications;',
            'YouTube (Google LLC) — when you open an embedded lesson video.',
          ],
        },
        {
          h: '5. Security and retention',
          p: [
            'Data is transferred over an encrypted connection (HTTPS). Access depends on the role and is checked on the server with every request.',
            'Data is kept while your account exists. Messages to the administrator are deleted automatically after 7 days. After account deletion, personal data is removed within 30 days. Final grades of university students may be kept by the teacher as academic records.',
          ],
        },
        {
          h: '6. Your rights',
          ul: [
            'view and change your data in “Profile”;',
            'turn off notifications and hide yourself from the platform leaderboard;',
            'delete your account and data: “Profile → Delete account” or the /delete-account page;',
            `ask a question or request a copy of your data: ${c}.`,
          ],
        },
        {
          h: '7. Changes',
          p: [
            'If this policy changes, the new version will appear on this page with a new date. We will announce significant changes inside the app.',
          ],
        },
      ],
    };
  return {
    title: 'Maxfiylik siyosati',
    lead: `Ushbu siyosat «${APP_NAME}» o‘quv platformasi (sayt va Android ilovasi) qanday ma’lumot yig‘ishi, nima uchun kerakligi va uni qanday o‘chirish mumkinligini tushuntiradi.`,
    updated: 'Yangilangan: ' + LEGAL_UPDATED,
    sections: [
      {
        h: '1. Ma’lumotlar uchun kim javobgar',
        p: [
          `Platforma operatori: ${op}. Ma’lumotlaringiz bo‘yicha savollar uchun: ${c}.`,
          'Platforma universitet talabalari va 16 yoshdan katta boshqa o‘quvchilar uchun mo‘ljallangan. 13 yoshgacha bo‘lgan bolalar ma’lumotini ataylab yig‘maymiz.',
        ],
      },
      {
        h: '2. Qanday ma’lumot yig‘iladi',
        ul: [
          'Hisob ma’lumotlari: ism va familiya, o‘quv guruhi (universitet talabalari uchun), email manzil (email orqali ro‘yxatdan o‘tsangiz) va parol — parol faqat shifrlangan (xeshlangan) ko‘rinishda saqlanadi.',
          'O‘qish ma’lumotlari: qaysi mavzu va slaydlarni o‘qiganingiz, o‘qish vaqti, test va topshiriq javoblari, ballar, baholar, yutuqlar va reytingdagi o‘rningiz.',
          'Siz yaratgan kontent: administrator bilan yozishmadagi xabarlar, yuklagan ishlaringiz, tanlagan avataringiz.',
          ...(w.own
            ? [
                'Profil rasmi (ixtiyoriy): saytda uni faqat o‘zingiz, kabinetingizda ko‘rasiz. Fayl ichidagi suratga olish ma’lumotlari va joylashuv olib tashlanadi. Rasmni istalgan payt almashtirasiz yoki o‘chirasiz; hisob o‘chirilsa, u ham o‘chadi.',
                'Arena savollar blankasi: siz kiritgan savollar, rasmlar va blanka nomi. Shaxsiy blankani faqat o‘zingiz ko‘rasiz. Kutubxonaga qo‘ysangiz, savollar, rasmlar va siz yozgan muallif nomi (yozmasangiz — ismingiz va familiyangizning bosh harfi) saytga kirgan hamma odamga ko‘rinadi. Rasm ichidagi suratga olish ma’lumotlari olib tashlanadi. Blankani istalgan payt kutubxonadan olasiz yoki o‘chirasiz; hisob o‘chirilsa, u ham o‘chadi.',
              ]
            : []),
          'Shaxsiy qaydlar va belgilangan slaydlar hisobingizga saqlanadi; mahalliy qoralama va o‘qish sozlamalari brauzerda qoladi. Bildirishnoma bo‘yicha tanlovlar hisobga saqlanadi. Kirish bo‘yicha yordam so‘rovida siz yozgan ism, guruh, aloqa va xabar bo‘ladi; ularni o‘qituvchi va administrator ko‘radi.',
          'O‘yinlar va jonli test: ishtirok, javoblar va natijalar.',
          'Pullik xizmatlar va obuna: buyurtma matni, kerakli sana, telefon yoki Telegram (yozsangiz), siz biriktirgan fayllar va tayyor natija, buyurtma bo‘yicha yozishma, to‘lagan summangiz, izohingiz va chek skrinshoti (chek soxta bo‘lsa — blok haqida yozuv: ism va sana), bahoyingiz va fikringiz hamda obunangiz muddati. Buyurtma, fayllar va yozishmani administrator hamda shu ishga biriktirilgan ijrochi ko‘radi; ijrochiga telefon, Telegram, email, to‘lov va chek ko‘rinmaydi; natijani tayyorlashda buyurtma matni va fayllaringiz sun’iy intellekt vositalarida qayta ishlanishi mumkin. Fayllar ish topshirilgandan 90 kun keyin yoki bekor qilinganda darhol o‘chiriladi; buyurtmani o‘zingiz ham o‘chira olasiz.',
          'Yakuniy testga tayyorgarlik: bo‘lim ochilgan vaqt, har savolga javobingiz to‘g‘ri yoki xato bo‘lgani, yakuniy sinovlar natijasi. Yakuniy sinovdan o‘tsangiz, sertifikat beriladi. Havolasi yoki QR-kodi bor odam haqiqiyligini tekshirish uchun faqat ismingiz, kurs nomi, sana va sertifikatning hozirgi holatini ko‘radi; ball va guruhingizni faqat o‘zingiz va administrator ko‘radi.',
          ...(w.own
            ? [
                !w.market
                  ? 'Marketplace hozir yopiq: mahsulotlar ko‘rsatilmaydi va ular haqida yozib bo‘lmaydi. Avvalgi yozishmalar oxirgi xabardan 180 kun keyin yoki hisob bilan birga o‘chadi.'
                  : w.sellers
                    ? 'Marketplace: siz joylagan e’lonlar (matn, rasm, narx, viloyat) tekshiruvdan keyin ismingiz va familiyangizning bosh harfi bilan saytga kirgan hamma odamga ko‘rinadi. Telefon, login va manzil ko‘rsatilmaydi. Rasm ichidagi suratga olish ma’lumotlari va joylashuv olib tashlanadi. E’lon bo‘yicha yozishmani faqat siz va suhbatdoshingiz o‘qiydi; moderator uni faqat ikkingizdan biri shikoyat qilsa ochadi va bu jurnalga yoziladi. Yozishma oxirgi xabardan 180 kun keyin o‘chiriladi. Kim shikoyat qilgani sotuvchiga aytilmaydi. Sayt to‘lov qabul qilmaydi. Hisob o‘chirilsa, bularning hammasi o‘chadi.'
                    : 'Marketplace: mahsulotlarni hozircha faqat UniStay sotadi, foydalanuvchilar e’lon bermaydi. Mahsulot haqida yozsangiz, uni qo‘ygan administrator ismingizni, familiyangizning bosh harfini va yozganlaringizni ko‘radi. Telefon, login va manzilingiz ko‘rsatilmaydi. Yozishmani faqat siz va shu administrator o‘qiydi; moderator uni faqat ikkingizdan biri shikoyat qilsa ochadi va bu jurnalga yoziladi. Kim shikoyat qilgani suhbatdoshga aytilmaydi. Yozishma oxirgi xabardan 180 kun keyin, hisob o‘chirilsa esa hisob bilan birga o‘chadi. Marketplace’da onlayn to‘lov yo‘q.',
              ]
            : []),
          'Grantlar: grantni saqlasangiz yoki moslik uchun ma’lumot kiritsangiz (bosqich, yo‘nalish, o‘rtacha baho, tillar), ularni faqat siz ko‘rasiz; moslik ma’lumotlari roziligingiz bilan saqlanadi va bitta tugma bilan o‘chiriladi. Sayt arizani hech qayerga yubormaydi.',
          'Men haqimda va CV: savollarga javoblaringizni siz va UniStay administratori o‘qiydi, administrator ularni ismingiz bilan birga ko‘radi. Javoblar faqat roziligingiz bilan va bitta maqsadda saqlanadi: sizga mos grant, loyiha, tanlov va yo‘l xaritasini tavsiya qilish. Savollarning hammasi ixtiyoriy, javobni istalgan payt o‘zgartirasiz yoki o‘chirasiz; hammasini o‘chirsangiz, roziligingiz ham bekor bo‘ladi. Administrator javoblarni qachon ochgani jurnalga yoziladi. O‘zingiz qo‘shgan tajriba, ta’lim, ko‘nikma, aloqa ma’lumoti va CV’ni bu bo‘limda faqat o‘zingiz ko‘rasiz. Javoblar tashqi xizmatlarga yuborilmaydi, bu o‘zgaradigan bo‘lsa, avval alohida roziligingiz so‘raladi. CV PDF siz so‘raganda tuziladi va saytda saqlanmaydi. Havola yaratsangiz, unda faqat siz tanlagan yozuvlar ko‘rinadi; havolani istalgan payt yopasiz yoki almashtirasiz, lekin kimdir yuklab olgan PDFni qaytarib bo‘lmaydi. Hisob o‘chirilsa, bularning hammasi o‘chadi.',
          'Kursga ruxsat: kursga (jumladan pullik kursga) ruxsat so‘rasangiz — ismingiz, emailingiz, so‘rov vaqti va izohingiz, masalan chek raqami (faqat administrator ko‘radi).',
          'Avatar sotib olish: «To‘lov qildim» so‘rovi vaqti, izohingiz (masalan, chek raqami) va avatar huquqi muddati.',
          'Bildirishnomalar: yoqqan bo‘lsangiz — xabar yetkazish uchun brauzeringiz yoki qurilmangizning texnik manzili (push obunasi).',
          'Texnik ma’lumotlar: kirish vaqti va hisobni himoya qilish uchun zarur ma’lumotlar. Sozlamalar (til, mavzu, o‘qilgan e’lonlar) qurilmangizning o‘zida saqlanadi.',
        ],
        note: [
          'Kamera, mikrofon, kontaktlar yoki joylashuvga ruxsat so‘ramaymiz. Ilovada reklama SDK’lari va begona tahlil (analitika) hisoblagichlari yo‘q.',
        ],
      },
      {
        h: '3. Ma’lumot nima uchun kerak',
        ul: [
          'hisobingizga kirishingiz va o‘qishni qolgan joyidan davom ettirishingiz uchun;',
          'o‘qituvchi o‘zlashtirishni ko‘rishi va baho qo‘yishi uchun;',
          'reytingni ko‘rsatish uchun (ism, guruh va ball boshqa foydalanuvchilarga ko‘rinadi; platforma reytingida ko‘rinishni profilda o‘chirib qo‘yish mumkin);',
          '«Adminga xabar», o‘yinlar va jonli test ishlashi uchun;',
          'o‘zingiz yoqqan bildirishnomalarni yuborish uchun;',
          'platformani suiiste’moldan himoya qilish uchun.',
        ],
      },
      {
        h: '4. Ma’lumot kimga beriladi',
        p: [
          'Ma’lumotlaringizni sotmaymiz va reklama beruvchilarga bermaymiz. Ularni faqat platforma ishlashi uchun zarur xizmatlar qayta ishlaydi:',
        ],
        ul: [
          ...(w.own
            ? [
                'UZCLOUD — O‘zbekistondagi server: sayt shu yerda ishlaydi, ma’lumotlar shu yerda saqlanadi;',
              ]
            : [
                'Google Firebase (Google LLC) — hisobga kirish va ma’lumotlarni saqlash;',
                'Vercel Inc. — saytni joylashtirish;',
              ]),
          'brauzeringiz yoki qurilmangizning bildirishnoma xizmatlari (Google, Apple, Mozilla, Microsoft) — bildirishnomalarni yetkazish;',
          'YouTube (Google LLC) — sayt ichidagi dars videosini ochganingizda.',
        ],
      },
      {
        h: '5. Himoya va saqlash muddati',
        p: [
          'Ma’lumotlar himoyalangan aloqa (HTTPS) orqali uzatiladi. Kim nimani ko‘rishi roliga bog‘liq va har so‘rovda serverda tekshiriladi.',
          'Ma’lumotlar hisobingiz mavjud bo‘lgan davrda saqlanadi. Administratorga yozilgan xabarlar 7 kundan keyin avtomatik o‘chadi. Hisob o‘chirilgach, shaxsiy ma’lumotlar 30 kun ichida o‘chiriladi. Universitet talabalarining yakuniy baholari o‘quv hujjati sifatida o‘qituvchida saqlanishi mumkin.',
        ],
      },
      {
        h: '6. Sizning huquqlaringiz',
        ul: [
          '«Profil» bo‘limida ma’lumotlaringizni ko‘rish va o‘zgartirish;',
          'bildirishnomalarni va platforma reytingida ko‘rinishni o‘chirish;',
          'hisob va ma’lumotlarni o‘chirish: «Profil → Hisobni o‘chirish» yoki /delete-account sahifasi;',
          `savol berish yoki ma’lumotlaringiz nusxasini so‘rash: ${c}.`,
        ],
      },
      {
        h: '7. O‘zgarishlar',
        p: [
          'Siyosat o‘zgarsa, yangi tahriri shu sahifada yangi sana bilan chiqadi. Muhim o‘zgarishlar haqida ilova ichida e’lon beramiz.',
        ],
      },
    ],
  };
}

export function deleteDoc(l: LegalLang, w: Who): LegalDoc {
  const c = contact(w, l);
  if (l === 'ru')
    return {
      title: 'Удаление аккаунта и данных',
      lead: `Здесь описано, как удалить аккаунт на платформе «${APP_NAME}» и связанные с ним данные.`,
      updated: 'Обновлено: ' + LEGAL_UPDATED,
      sections: [
        {
          h: 'Как удалить аккаунт',
          ul: [
            'Откройте приложение или сайт и войдите в аккаунт.',
            'Перейдите в «Профиль» (нажмите на своё имя в меню).',
            'Внизу страницы нажмите «Удалить аккаунт», при желании укажите причину и подтвердите.',
            'Запрос попадёт администратору. Аккаунт и данные удаляются в течение 30 дней; до этого запрос можно отменить в том же разделе.',
          ],
        },
        {
          h: 'Если вы не можете войти',
          p: [
            `Напишите: ${c}. Укажите имя, фамилию и группу (или email аккаунта) — мы удалим аккаунт после проверки, что запрос отправили именно вы.`,
          ],
        },
        {
          h: 'Что удаляется',
          ul: [
            'аккаунт и данные для входа;',
            'имя, фамилия, группа и email;',
            'история чтения, ответы на тесты, баллы, достижения и место в рейтинге;',
            'переписка с администратором, выбранный аватар, подписки на уведомления.',
          ],
        },
        {
          h: 'Что может сохраниться',
          ul: [
            'итоговые оценки студентов университета — могут храниться у преподавателя как учебная документация;',
            'запись в журнале безопасности о том, что аккаунт был удалён (без личных данных).',
          ],
        },
      ],
    };
  if (l === 'en')
    return {
      title: 'Delete your account and data',
      lead: `This page explains how to delete your “${APP_NAME}” account and the data linked to it.`,
      updated: 'Updated: ' + LEGAL_UPDATED,
      sections: [
        {
          h: 'How to delete your account',
          ul: [
            'Open the app or the website and sign in.',
            'Go to “Profile” (tap your name in the menu).',
            'At the bottom of the page press “Delete account”, optionally give a reason, and confirm.',
            'The request goes to the administrator. The account and data are deleted within 30 days; until then you can cancel the request in the same place.',
          ],
        },
        {
          h: 'If you cannot sign in',
          p: [
            `Write to: ${c}. Give your first name, last name and group (or the account email) — we will delete the account after checking that the request really comes from you.`,
          ],
        },
        {
          h: 'What is deleted',
          ul: [
            'the account and sign-in details;',
            'first name, last name, group and email;',
            'reading history, test answers, points, achievements and leaderboard position;',
            'the conversation with the administrator, your chosen avatar, notification subscriptions.',
          ],
        },
        {
          h: 'What may be kept',
          ul: [
            'final grades of university students — may be kept by the teacher as academic records;',
            'a security log entry saying that the account was deleted (no personal data).',
          ],
        },
      ],
    };
  return {
    title: 'Hisob va ma’lumotlarni o‘chirish',
    lead: `Bu sahifada «${APP_NAME}» platformasidagi hisobingizni va unga bog‘liq ma’lumotlarni qanday o‘chirish tushuntirilgan.`,
    updated: 'Yangilangan: ' + LEGAL_UPDATED,
    sections: [
      {
        h: 'Hisobni qanday o‘chirish mumkin',
        ul: [
          'Ilova yoki saytni oching va hisobingizga kiring.',
          '«Profil» bo‘limiga o‘ting (menyudagi ismingizni bosing).',
          'Sahifa pastidagi «Hisobni o‘chirish» tugmasini bosing, xohlasangiz sababini yozing va tasdiqlang.',
          'So‘rov administratorga boradi. Hisob va ma’lumotlar 30 kun ichida o‘chiriladi; ungacha so‘rovni o‘sha joyda bekor qilish mumkin.',
        ],
      },
      {
        h: 'Hisobga kira olmasangiz',
        p: [
          `Bizga yozing: ${c}. Ism, familiya va guruhingizni (yoki hisob emailini) ko‘rsating — so‘rov aynan sizdan ekanini tekshirgach, hisobni o‘chiramiz.`,
        ],
      },
      {
        h: 'Nima o‘chiriladi',
        ul: [
          'hisob va kirish ma’lumotlari;',
          'ism, familiya, guruh va email;',
          'o‘qish tarixi, test javoblari, ballar, yutuqlar va reytingdagi o‘rin;',
          'administrator bilan yozishma, tanlangan avatar, bildirishnoma obunalari.',
        ],
      },
      {
        h: 'Nima saqlanib qolishi mumkin',
        ul: [
          'universitet talabalarining yakuniy baholari — o‘quv hujjati sifatida o‘qituvchida saqlanishi mumkin;',
          'xavfsizlik jurnalidagi «hisob o‘chirildi» degan yozuv (shaxsiy ma’lumotsiz).',
        ],
      },
    ],
  };
}
