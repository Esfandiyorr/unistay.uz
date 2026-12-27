import type { Say } from './passport-text';
import type { Goal, Need } from './life-plan';

/* 🎯 23: shaxsiy reja shablonlarining matni — qadam nomi va «Bajarildi» mezoni. Administrator «Dizayn va kontent» →
   «Shaxsiy reja»da uch tilda o'zgartiradi; o'zgartirilgan matn mavjud rejalarda ham chiqadi (foydalanuvchi o'zi
   tahrirlagan qadamdan tashqari). Vaqti va ketma-ketligi — lib/life-plan.ts. */
export const lifeWords = (L: Say) => ({
  goal: {
    kasb: L('Kasbni o‘rganish', 'Learn a profession', 'Освоить профессию', 'plan.goal-kasb.label'),
    biznes: L(
      'Kichik biznesni boshlash',
      'Start a small business',
      'Начать малый бизнес',
      'plan.goal-biznes.label',
    ),
    grant: L(
      'Grantga tayyorlanish',
      'Prepare for a grant',
      'Подготовиться к гранту',
      'plan.goal-grant.label',
    ),
    til: L('Til o‘rganish', 'Learn a language', 'Выучить язык', 'plan.goal-til.label'),
    own: L('O‘z maqsadim', 'My own goal', 'Своя цель', 'plan.goal-own.label'),
  } satisfies Record<Goal, string>,
  need: {
    notes: L(
      'Daftar yoki telefondagi qaydlar',
      'A notebook or phone notes',
      'Тетрадь или заметки в телефоне',
      'plan.need-notes.text',
    ),
    people: L('Gaplashadigan odam', 'Someone to talk to', 'Собеседник', 'plan.need-people.text'),
    net: L(
      'Internet va rasmiy manba',
      'Internet and an official source',
      'Интернет и официальный источник',
      'plan.need-net.text',
    ),
    calc: L(
      'Kalkulyator yoki jadval',
      'A calculator or spreadsheet',
      'Калькулятор или таблица',
      'plan.need-calc.text',
    ),
    phone: L(
      'Telefon diktofoni',
      'A phone voice recorder',
      'Диктофон в телефоне',
      'plan.need-phone.text',
    ),
    docs: L('Hujjatlaringiz', 'Your documents', 'Ваши документы', 'plan.need-docs.text'),
    words: L(
      'Lug‘at yoki so‘z kartochkalari',
      'A dictionary or word cards',
      'Словарь или карточки слов',
      'plan.need-words.text',
    ),
    calm: L(
      'Tinch joy va bo‘linmaydigan vaqt',
      'A quiet place and unbroken time',
      'Тихое место и свободное время',
      'plan.need-calm.text',
    ),
  } satisfies Record<Need, string>,
  stage: {
    'kasb-1': L(
      'Kasb bilan tanishish',
      'Get to know the profession',
      'Знакомство с профессией',
      'plan.stage-kasb-1.title',
    ),
    'kasb-2': L('Asosiy ko‘nikmalar', 'Core skills', 'Основные навыки', 'plan.stage-kasb-2.title'),
    'kasb-3': L('Amaliyot', 'Practice', 'Практика', 'plan.stage-kasb-3.title'),
    'kasb-4': L('Ishga chiqish', 'Getting to work', 'Выход на работу', 'plan.stage-kasb-4.title'),
    'biznes-1': L('G‘oyani sinash', 'Test the idea', 'Проверка идеи', 'plan.stage-biznes-1.title'),
    'biznes-2': L('Birinchi sotuv', 'First sale', 'Первая продажа', 'plan.stage-biznes-2.title'),
    'biznes-3': L(
      'Doimiy ish tartibi',
      'A steady routine',
      'Постоянный порядок',
      'plan.stage-biznes-3.title',
    ),
    'biznes-4': L('O‘sish', 'Growth', 'Рост', 'plan.stage-biznes-4.title'),
    'grant-1': L(
      'Mos grantni topish',
      'Find a suitable grant',
      'Поиск подходящего гранта',
      'plan.stage-grant-1.title',
    ),
    'grant-2': L(
      'Hujjatlarni tayyorlash',
      'Prepare the documents',
      'Подготовка документов',
      'plan.stage-grant-2.title',
    ),
    'grant-3': L('CV va insho', 'CV and essay', 'CV и эссе', 'plan.stage-grant-3.title'),
    'grant-4': L(
      'Topshirish va suhbat',
      'Apply and interview',
      'Подача и собеседование',
      'plan.stage-grant-4.title',
    ),
    'til-1': L('Boshlash', 'Getting started', 'Начало', 'plan.stage-til-1.title'),
    'til-2': L('Poydevor', 'Foundation', 'Основа', 'plan.stage-til-2.title'),
    'til-3': L(
      'Gapirish va yozish',
      'Speaking and writing',
      'Речь и письмо',
      'plan.stage-til-3.title',
    ),
    'til-4': L(
      'Natijani tekshirish',
      'Check the result',
      'Проверка результата',
      'plan.stage-til-4.title',
    ),
    'own-1': L('Aniqlash', 'Make it clear', 'Уточнение', 'plan.stage-own-1.title'),
    'own-2': L('Boshlash', 'Begin', 'Начало', 'plan.stage-own-2.title'),
    'own-3': L('Davom ettirish', 'Keep going', 'Продолжение', 'plan.stage-own-3.title'),
    'own-4': L('Yakunlash', 'Finish', 'Завершение', 'plan.stage-own-4.title'),
  } as Record<string, string>,
  step: {
    review: [
      L('Oylik xulosa', 'Monthly review', 'Итоги месяца', 'plan.step-review.title'),
      L(
        'Nima o‘xshadi, nima o‘xshamadi va keyingi oyda nima o‘zgarishi uch gapda yozildi.',
        'Three sentences written: what worked, what did not and what changes next month.',
        'Тремя предложениями записано: что получилось, что нет и что изменится в следующем месяце.',
        'plan.step-review.text',
      ),
    ],
    'kasb-1-1': [
      L(
        'Kasbning bir kunini o‘rganish',
        'Study a day in this job',
        'Изучить один день профессии',
        'plan.step-kasb-1-1.title',
      ),
      L(
        'Shu kasb egasi har kuni bajaradigan 5 ta ish yozildi.',
        'Five things this specialist does every day are written down.',
        'Записаны 5 дел, которые специалист делает каждый день.',
        'plan.step-kasb-1-1.text',
      ),
    ],
    'kasb-1-2': [
      L(
        'Kasb egasi bilan suhbat',
        'Talk to a specialist',
        'Поговорить со специалистом',
        'plan.step-kasb-1-2.title',
      ),
      L(
        'Bitta mutaxassisga kamida 5 ta savol berildi, javoblari yozildi.',
        'One specialist answered at least 5 questions and the answers are noted.',
        'Специалист ответил минимум на 5 вопросов, ответы записаны.',
        'plan.step-kasb-1-2.text',
      ),
    ],
    'kasb-1-3': [
      L(
        'Kerakli ko‘nikmalar ro‘yxati',
        'List the skills you need',
        'Составить список навыков',
        'plan.step-kasb-1-3.title',
      ),
      L(
        '5–7 ta ko‘nikma va har birining yonida hozirgi darajangiz yozildi.',
        '5–7 skills are listed, each with your current level.',
        'Записаны 5–7 навыков и ваш текущий уровень по каждому.',
        'plan.step-kasb-1-3.text',
      ),
    ],
    'kasb-1-w': [
      L(
        'Asosiy ko‘nikmani mashq qilish',
        'Practise the main skill',
        'Тренировать главный навык',
        'plan.step-kasb-1-w.title',
      ),
      L(
        'Bitta mashq oxirigacha bajarildi va saqlab qo‘yildi.',
        'One exercise is finished and saved.',
        'Одно упражнение выполнено до конца и сохранено.',
        'plan.step-kasb-1-w.text',
      ),
    ],
    'kasb-2-1': [
      L(
        'O‘quv manbasini tanlash',
        'Choose what to study from',
        'Выбрать учебный материал',
        'plan.step-kasb-2-1.title',
      ),
      L(
        'Bitta kurs yoki kitob tanlandi, qolganlari keyinga qoldirildi.',
        'One course or book is chosen; the rest can wait.',
        'Выбран один курс или книга, остальное отложено.',
        'plan.step-kasb-2-1.text',
      ),
    ],
    'kasb-2-2': [
      L(
        'Birinchi mustaqil ish',
        'First piece of work on your own',
        'Первая самостоятельная работа',
        'plan.step-kasb-2-2.title',
      ),
      L(
        'Kichik bir ishni boshidan oxirigacha o‘zingiz bajardingiz.',
        'You completed one small job from start to finish by yourself.',
        'Вы сами выполнили небольшую работу от начала до конца.',
        'plan.step-kasb-2-2.text',
      ),
    ],
    'kasb-2-3': [
      L(
        'Ishni baholatish',
        'Get your work reviewed',
        'Показать работу на проверку',
        'plan.step-kasb-2-3.title',
      ),
      L(
        'Tajribaliroq odam ishni ko‘rdi, 3 ta kamchiligi yozildi.',
        'A more experienced person looked at it and 3 weak points are noted.',
        'Более опытный человек посмотрел работу, записаны 3 недостатка.',
        'plan.step-kasb-2-3.text',
      ),
    ],
    'kasb-2-w': [
      L('Dars va mashq', 'Lesson and exercise', 'Урок и упражнение', 'plan.step-kasb-2-w.title'),
      L(
        'Bitta mavzu o‘qildi va shu mavzudan bitta mashq bajarildi.',
        'One topic is studied and one exercise on it is done.',
        'Изучена одна тема и выполнено одно упражнение по ней.',
        'plan.step-kasb-2-w.text',
      ),
    ],
    'kasb-3-1': [
      L(
        'Haqiqiy topshiriq topish',
        'Find a real task',
        'Найти реальное задание',
        'plan.step-kasb-3-1.title',
      ),
      L(
        'Tanish, tashkilot yoki amaliyot joyidan bitta topshiriq olindi.',
        'One task is received from someone you know, a company or an internship.',
        'Получено одно задание от знакомых, организации или на практике.',
        'plan.step-kasb-3-1.text',
      ),
    ],
    'kasb-3-2': [
      L('Topshiriqni bajarish', 'Do the task', 'Выполнить задание', 'plan.step-kasb-3-2.title'),
      L(
        'Ish topshirildi va u haqida fikr olindi.',
        'The work is handed in and you received feedback.',
        'Работа сдана, получен отзыв.',
        'plan.step-kasb-3-2.text',
      ),
    ],
    'kasb-3-3': [
      L(
        'Ishlar to‘plamini yig‘ish',
        'Collect your work samples',
        'Собрать портфолио',
        'plan.step-kasb-3-3.title',
      ),
      L(
        'Kamida 3 ta ish bir joyda, har biriga qisqa izoh yozilgan.',
        'At least 3 samples are in one place, each with a short note.',
        'Минимум 3 работы собраны вместе, у каждой есть короткое описание.',
        'plan.step-kasb-3-3.text',
      ),
    ],
    'kasb-3-w': [
      L('Amaliy ish', 'Practical work', 'Практическая работа', 'plan.step-kasb-3-w.title'),
      L(
        'Bitta ish bajarildi yoki oldingisi yaxshilandi.',
        'One piece is done or an earlier one is improved.',
        'Выполнена одна работа или улучшена предыдущая.',
        'plan.step-kasb-3-w.text',
      ),
    ],
    'kasb-4-1': [
      L('CV yozish', 'Write a CV', 'Написать CV', 'plan.step-kasb-4-1.title'),
      L(
        'CV bir betga sig‘adi va xatolari tekshirilgan.',
        'The CV fits on one page and is checked for mistakes.',
        'CV помещается на одну страницу и проверено на ошибки.',
        'plan.step-kasb-4-1.text',
      ),
    ],
    'kasb-4-2': [
      L(
        'Beshta joyga murojaat',
        'Apply to five places',
        'Обратиться в пять мест',
        'plan.step-kasb-4-2.title',
      ),
      L(
        'Beshta joyga ariza yoki xabar yuborildi, sanasi yozildi.',
        'Five applications or messages are sent and dated.',
        'Отправлены пять заявок или сообщений, даты записаны.',
        'plan.step-kasb-4-2.text',
      ),
    ],
    'kasb-4-3': [
      L(
        'Ish suhbatiga tayyorlanish',
        'Prepare for the interview',
        'Подготовиться к собеседованию',
        'plan.step-kasb-4-3.title',
      ),
      L(
        'O‘zingiz haqingizda 1 daqiqalik gap va 5 savolga javob mashq qilindi.',
        'A one-minute introduction and answers to 5 questions are practised.',
        'Отработан рассказ о себе на 1 минуту и ответы на 5 вопросов.',
        'plan.step-kasb-4-3.text',
      ),
    ],
    'kasb-4-w': [
      L(
        'Mashq va murojaat',
        'Practise and apply',
        'Практика и отклики',
        'plan.step-kasb-4-w.title',
      ),
      L(
        'Bitta mashq bajarildi va kamida bitta joyga murojaat qilindi.',
        'One exercise is done and at least one application is sent.',
        'Выполнено одно упражнение и отправлен минимум один отклик.',
        'plan.step-kasb-4-w.text',
      ),
    ],
    'biznes-1-1': [
      L(
        'Muammoni yozish',
        'Describe the problem',
        'Описать проблему',
        'plan.step-biznes-1-1.title',
      ),
      L(
        'Kimga qanday muammo xalaqit berayotgani 3–4 gapda yozildi.',
        '3–4 sentences say who has the problem and what it is.',
        'В 3–4 предложениях записано, кому и какая проблема мешает.',
        'plan.step-biznes-1-1.text',
      ),
    ],
    'biznes-1-2': [
      L(
        'Uch kishi bilan suhbat',
        'Talk to three people',
        'Поговорить с тремя людьми',
        'plan.step-biznes-1-2.title',
      ),
      L(
        'Uch kishi bilan gaplashildi, har birining fikri qisqacha yozildi.',
        'You spoke with three people and noted what each one said.',
        'Вы поговорили с тремя людьми и кратко записали мнение каждого.',
        'plan.step-biznes-1-2.text',
      ),
    ],
    'biznes-1-3': [
      L(
        'Xarajatlarni hisoblash',
        'Work out the costs',
        'Посчитать расходы',
        'plan.step-biznes-1-3.title',
      ),
      L(
        'Bitta mahsulotning tannarxi va boshlash uchun kerakli pul yozildi.',
        'The cost of one item and the money needed to start are written down.',
        'Записаны себестоимость одного товара и сумма для старта.',
        'plan.step-biznes-1-3.text',
      ),
    ],
    'biznes-1-w': [
      L(
        'Mijozlarni tinglash',
        'Listen to customers',
        'Слушать клиентов',
        'plan.step-biznes-1-w.title',
      ),
      L(
        'Kamida bitta yangi odamning fikri yozib olindi.',
        'The opinion of at least one new person is written down.',
        'Записано мнение хотя бы одного нового человека.',
        'plan.step-biznes-1-w.text',
      ),
    ],
    'biznes-2-1': [
      L('Namuna tayyorlash', 'Make a sample', 'Сделать образец', 'plan.step-biznes-2-1.title'),
      L(
        'Ko‘rsatish mumkin bo‘lgan bitta mahsulot yoki xizmat tavsifi tayyor.',
        'One product sample or service description is ready to show.',
        'Готов один образец товара или описание услуги.',
        'plan.step-biznes-2-1.text',
      ),
    ],
    'biznes-2-2': [
      L('Narx qo‘yish', 'Set the price', 'Назначить цену', 'plan.step-biznes-2-2.title'),
      L(
        'Narx tannarxdan yuqori va nega shunday ekani yozildi.',
        'The price is above cost and the reason for it is written down.',
        'Цена выше себестоимости, и записано, почему она такая.',
        'plan.step-biznes-2-2.text',
      ),
    ],
    'biznes-2-3': [
      L(
        'Birinchi uch taklif',
        'First three offers',
        'Первые три предложения',
        'plan.step-biznes-2-3.title',
      ),
      L(
        'Uch kishiga taklif qilindi, javoblari yozildi.',
        'Three people received your offer and their answers are noted.',
        'Предложение сделано трём людям, ответы записаны.',
        'plan.step-biznes-2-3.text',
      ),
    ],
    'biznes-2-w': [
      L(
        'Yangi odamga taklif qilish',
        'Offer to someone new',
        'Предложить новым людям',
        'plan.step-biznes-2-w.title',
      ),
      L(
        'Kamida ikki yangi odamga taklif qilindi.',
        'At least two new people received your offer.',
        'Предложение сделано минимум двум новым людям.',
        'plan.step-biznes-2-w.text',
      ),
    ],
    'biznes-3-1': [
      L(
        'Kirim-chiqim daftari',
        'Income and expense book',
        'Книга доходов и расходов',
        'plan.step-biznes-3-1.title',
      ),
      L(
        'Shu haftaning hamma kirim va chiqimi yozildi.',
        'All income and expenses for this week are written down.',
        'Записаны все доходы и расходы за эту неделю.',
        'plan.step-biznes-3-1.text',
      ),
    ],
    'biznes-3-2': [
      L(
        'Rasmiylashtirish tartibini o‘rganish',
        'Learn how to register',
        'Узнать порядок регистрации',
        'plan.step-biznes-3-2.title',
      ),
      L(
        'Qaysi shaklda ishlash mumkinligi rasmiy manbadan o‘qildi va yozildi.',
        'You read an official source and noted which legal form suits you.',
        'По официальному источнику изучено и записано, в какой форме можно работать.',
        'plan.step-biznes-3-2.text',
      ),
    ],
    'biznes-3-3': [
      L(
        'Doimiy mijozlar bilan suhbat',
        'Talk to repeat customers',
        'Поговорить с постоянными клиентами',
        'plan.step-biznes-3-3.title',
      ),
      L(
        'Qayta olganlarga nima yoqqani va nima yetishmagani yozildi.',
        'You noted what repeat customers liked and what they missed.',
        'Записано, что понравилось постоянным клиентам и чего не хватило.',
        'plan.step-biznes-3-3.text',
      ),
    ],
    'biznes-3-w': [
      L('Haftalik hisob', 'Weekly accounts', 'Недельный учёт', 'plan.step-biznes-3-w.title'),
      L(
        'Kirim, chiqim va foyda yozildi, bitta xulosa chiqarildi.',
        'Income, expenses and profit are recorded with one conclusion.',
        'Записаны доход, расход и прибыль, сделан один вывод.',
        'plan.step-biznes-3-w.text',
      ),
    ],
    'biznes-4-1': [
      L(
        'Eng foydali mahsulotni tanlash',
        'Choose the most profitable product',
        'Выбрать самый прибыльный товар',
        'plan.step-biznes-4-1.title',
      ),
      L(
        'Foydasi eng ko‘p bitta mahsulot yoki xizmat belgilandi.',
        'One product or service with the highest profit is marked.',
        'Отмечен один товар или услуга с наибольшей прибылью.',
        'plan.step-biznes-4-1.text',
      ),
    ],
    'biznes-4-2': [
      L(
        'Yangi sotuv yo‘lini sinash',
        'Try a new sales channel',
        'Проверить новый канал продаж',
        'plan.step-biznes-4-2.title',
      ),
      L(
        'Bitta yangi joyda taklif qilindi, natijasi yozildi.',
        'You offered your product in one new place and noted the result.',
        'Товар предложен в одном новом месте, результат записан.',
        'plan.step-biznes-4-2.text',
      ),
    ],
    'biznes-4-3': [
      L(
        'Keyingi uch oy rejasi',
        'Plan the next three months',
        'План на следующие три месяца',
        'plan.step-biznes-4-3.title',
      ),
      L(
        'Maqsad, xarajat va qilinadigan ishlar bir varaqda yozildi.',
        'Goal, costs and tasks are on one page.',
        'Цель, расходы и задачи записаны на одной странице.',
        'plan.step-biznes-4-3.text',
      ),
    ],
    'biznes-4-w': [
      L(
        'Bitta ishni yaxshilash',
        'Improve one thing',
        'Улучшить одно дело',
        'plan.step-biznes-4-w.title',
      ),
      L(
        'Bitta kichik o‘zgarish qilindi va natijasi yozildi.',
        'One small change is made and its result is noted.',
        'Сделано одно небольшое изменение, результат записан.',
        'plan.step-biznes-4-w.text',
      ),
    ],
    'grant-1-1': [
      L(
        'O‘z shartlaringizni yozish',
        'Write down your criteria',
        'Записать свои условия',
        'plan.step-grant-1-1.title',
      ),
      L(
        'Yo‘nalish, davlat, daraja va til bilimi bir varaqda yozildi.',
        'Field, country, degree and language level are on one page.',
        'Направление, страна, степень и уровень языка записаны на одной странице.',
        'plan.step-grant-1-1.text',
      ),
    ],
    'grant-1-2': [
      L(
        'Uchta grantni tanlash',
        'Choose three grants',
        'Выбрать три гранта',
        'plan.step-grant-1-2.title',
      ),
      L(
        'Uchta grantning nomi, muddati va rasmiy sahifasi yozildi.',
        'Name, deadline and official page of three grants are noted.',
        'Записаны название, срок и официальная страница трёх грантов.',
        'plan.step-grant-1-2.text',
      ),
    ],
    'grant-1-3': [
      L(
        'Talablarni solishtirish',
        'Compare the requirements',
        'Сравнить требования',
        'plan.step-grant-1-3.title',
      ),
      L(
        'Har grant bo‘yicha bor va yetishmayotgan narsalar belgilandi.',
        'For each grant you marked what you have and what is missing.',
        'По каждому гранту отмечено, что есть и чего не хватает.',
        'plan.step-grant-1-3.text',
      ),
    ],
    'grant-1-w': [
      L(
        'Yangi imkoniyatlarni ko‘rish',
        'Look through new opportunities',
        'Просмотреть новые возможности',
        'plan.step-grant-1-w.title',
      ),
      L(
        'Kamida bitta yangi e’lonning sharti o‘qildi.',
        'The conditions of at least one new listing are read.',
        'Прочитаны условия хотя бы одного нового объявления.',
        'plan.step-grant-1-w.text',
      ),
    ],
    'grant-2-1': [
      L(
        'Hujjatlar ro‘yxati',
        'List the documents',
        'Составить список документов',
        'plan.step-grant-2-1.title',
      ),
      L(
        'Har hujjat yonida tayyorligi va qachon olinishi yozildi.',
        'Each document has its status and the date you will get it.',
        'У каждого документа указаны готовность и дата получения.',
        'plan.step-grant-2-1.text',
      ),
    ],
    'grant-2-2': [
      L(
        'Til imtihonini rejalash',
        'Plan the language exam',
        'Запланировать языковой экзамен',
        'plan.step-grant-2-2.title',
      ),
      L(
        'Kerakli imtihon, ball va ro‘yxatdan o‘tish sanasi yozildi.',
        'The exam, score and registration date are written down.',
        'Записаны экзамен, нужный балл и дата регистрации.',
        'plan.step-grant-2-2.text',
      ),
    ],
    'grant-2-3': [
      L(
        'Tavsiya xati so‘rash',
        'Ask for recommendations',
        'Попросить рекомендации',
        'plan.step-grant-2-3.title',
      ),
      L(
        'Ikki kishidan tavsiya so‘raldi va muddat kelishildi.',
        'Two people are asked and a date is agreed.',
        'Рекомендации запрошены у двух людей, срок согласован.',
        'plan.step-grant-2-3.text',
      ),
    ],
    'grant-2-w': [
      L(
        'Bitta hujjatni oldinga surish',
        'Move one document forward',
        'Продвинуть один документ',
        'plan.step-grant-2-w.title',
      ),
      L(
        'Ro‘yxatdagi bitta hujjat tayyor bo‘ldi yoki keyingi bosqichga o‘tdi.',
        'One document is ready or moved to its next stage.',
        'Один документ готов или перешёл на следующий этап.',
        'plan.step-grant-2-w.text',
      ),
    ],
    'grant-3-1': [
      L('CV ni yangilash', 'Update your CV', 'Обновить CV', 'plan.step-grant-3-1.title'),
      L(
        'CV yutuqlar va sanalar bilan yangilandi.',
        'The CV is updated with achievements and dates.',
        'CV обновлено: добавлены достижения и даты.',
        'plan.step-grant-3-1.text',
      ),
    ],
    'grant-3-2': [
      L(
        'Inshoning birinchi nusxasi',
        'First draft of the essay',
        'Первый вариант эссе',
        'plan.step-grant-3-2.title',
      ),
      L(
        'Nega aynan siz va nega aynan shu grant — o‘z so‘zingiz bilan yozildi.',
        'Why you and why this grant is written in your own words.',
        'Своими словами написано, почему именно вы и почему этот грант.',
        'plan.step-grant-3-2.text',
      ),
    ],
    'grant-3-3': [
      L(
        'Inshoni o‘qitish va tuzatish',
        'Get the essay read and fix it',
        'Дать прочитать эссе и исправить',
        'plan.step-grant-3-3.title',
      ),
      L(
        'Bir kishi o‘qidi, izohlari bo‘yicha tuzatdingiz.',
        'One person read it and you corrected it using their notes.',
        'Один человек прочитал, вы исправили по его замечаниям.',
        'plan.step-grant-3-3.text',
      ),
    ],
    'grant-3-w': [
      L(
        'Insho ustida ishlash',
        'Work on the essay',
        'Работать над эссе',
        'plan.step-grant-3-w.title',
      ),
      L(
        'Kamida bitta abzas yaxshilandi.',
        'At least one paragraph is improved.',
        'Улучшен хотя бы один абзац.',
        'plan.step-grant-3-w.text',
      ),
    ],
    'grant-4-1': [
      L(
        'Arizani tekshirish',
        'Check the application',
        'Проверить заявку',
        'plan.step-grant-4-1.title',
      ),
      L(
        'Hamma maydon va fayllar talab bilan solishtirildi.',
        'All fields and files are compared with the requirements.',
        'Все поля и файлы сверены с требованиями.',
        'plan.step-grant-4-1.text',
      ),
    ],
    'grant-4-2': [
      L(
        'Arizani o‘zingiz yuborish',
        'Send the application yourself',
        'Самостоятельно отправить заявку',
        'plan.step-grant-4-2.title',
      ),
      L(
        'Ariza muddatidan oldin yuborildi, tasdig‘i saqlandi.',
        'The application is sent before the deadline and the confirmation is saved.',
        'Заявка отправлена до срока, подтверждение сохранено.',
        'plan.step-grant-4-2.text',
      ),
    ],
    'grant-4-3': [
      L(
        'Suhbatga tayyorlanish',
        'Prepare for the interview',
        'Подготовиться к собеседованию',
        'plan.step-grant-4-3.title',
      ),
      L(
        '10 ta savolga ovoz chiqarib javob berildi.',
        'You answered 10 questions out loud.',
        'Вы вслух ответили на 10 вопросов.',
        'plan.step-grant-4-3.text',
      ),
    ],
    'grant-4-w': [
      L(
        'Suhbat mashqi',
        'Interview practice',
        'Тренировка собеседования',
        'plan.step-grant-4-w.title',
      ),
      L(
        'Uchta savolga vaqt bilan javob berildi.',
        'Three questions are answered against the clock.',
        'Даны ответы на три вопроса на время.',
        'plan.step-grant-4-w.text',
      ),
    ],
    'til-1-1': [
      L('Darajani aniqlash', 'Find your level', 'Определить уровень', 'plan.step-til-1-1.title'),
      L(
        'Bepul daraja testi ishlandi, natijasi yozildi.',
        'A free level test is done and the result is noted.',
        'Пройден бесплатный тест уровня, результат записан.',
        'plan.step-til-1-1.text',
      ),
    ],
    'til-1-2': [
      L(
        'Maqsadni aniq yozish',
        'State your goal clearly',
        'Чётко записать цель',
        'plan.step-til-1-2.title',
      ),
      L(
        'Til nima uchun, qaysi darajada va qachongacha kerakligi yozildi.',
        'Why you need the language, at what level and by when is written down.',
        'Записано, зачем нужен язык, на каком уровне и к какому сроку.',
        'plan.step-til-1-2.text',
      ),
    ],
    'til-1-3': [
      L(
        'Asosiy manbani tanlash',
        'Choose the main material',
        'Выбрать основной материал',
        'plan.step-til-1-3.title',
      ),
      L(
        'Bitta darslik yoki kurs tanlandi.',
        'One textbook or course is chosen.',
        'Выбран один учебник или курс.',
        'plan.step-til-1-3.text',
      ),
    ],
    'til-1-w': [
      L(
        'So‘z va tinglash',
        'Words and listening',
        'Слова и аудирование',
        'plan.step-til-1-w.title',
      ),
      L(
        '20 ta yangi so‘z yodlandi va bitta yozuv tinglandi.',
        '20 new words are learned and one recording is listened to.',
        'Выучено 20 новых слов и прослушана одна запись.',
        'plan.step-til-1-w.text',
      ),
    ],
    'til-2-1': [
      L(
        'O‘zingiz haqingizda gapirish',
        'Talk about yourself',
        'Рассказать о себе',
        'plan.step-til-2-1.title',
      ),
      L(
        '1 daqiqalik nutq yozib olindi.',
        'A one-minute talk is recorded.',
        'Записана речь на 1 минуту.',
        'plan.step-til-2-1.text',
      ),
    ],
    'til-2-2': [
      L(
        'Zaif mavzularni topish',
        'Find weak topics',
        'Найти слабые темы',
        'plan.step-til-2-2.title',
      ),
      L(
        'Eng ko‘p xato qiladigan 3 ta mavzu yozildi.',
        'Three topics where you make most mistakes are noted.',
        'Записаны 3 темы с наибольшим числом ошибок.',
        'plan.step-til-2-2.text',
      ),
    ],
    'til-2-3': [
      L(
        'Birinchi matnni o‘qish',
        'Read the first text',
        'Прочитать первый текст',
        'plan.step-til-2-3.title',
      ),
      L(
        'Bir betlik matn lug‘at bilan to‘liq o‘qildi.',
        'A one-page text is fully read with a dictionary.',
        'Текст на одну страницу полностью прочитан со словарём.',
        'plan.step-til-2-3.text',
      ),
    ],
    'til-2-w': [
      L(
        'Grammatika va so‘zlar',
        'Grammar and words',
        'Грамматика и слова',
        'plan.step-til-2-w.title',
      ),
      L(
        'Bitta mavzu mashqi bajarildi va 20 ta yangi so‘z yodlandi.',
        'One topic exercise is done and 20 new words are learned.',
        'Выполнено упражнение по одной теме и выучено 20 новых слов.',
        'plan.step-til-2-w.text',
      ),
    ],
    'til-3-1': [
      L(
        'Suhbatdosh topish',
        'Find a speaking partner',
        'Найти собеседника',
        'plan.step-til-3-1.title',
      ),
      L(
        'Haftada bir marta gaplashadigan odam yoki klub topildi.',
        'A person or club for weekly talks is found.',
        'Найден человек или клуб для разговора раз в неделю.',
        'plan.step-til-3-1.text',
      ),
    ],
    'til-3-2': [
      L('Birinchi suhbat', 'First conversation', 'Первый разговор', 'plan.step-til-3-2.title'),
      L(
        '20 daqiqa shu tilda gaplashildi, qiynagan so‘zlar yozildi.',
        'You spoke for 20 minutes and noted the difficult words.',
        '20 минут разговора на этом языке, трудные слова записаны.',
        'plan.step-til-3-2.text',
      ),
    ],
    'til-3-3': [
      L(
        'Xat yoki insho yozish',
        'Write a letter or essay',
        'Написать письмо или эссе',
        'plan.step-til-3-3.title',
      ),
      L(
        '100–150 so‘zlik matn yozildi va tekshirildi.',
        'A text of 100–150 words is written and checked.',
        'Написан и проверен текст на 100–150 слов.',
        'plan.step-til-3-3.text',
      ),
    ],
    'til-3-w': [
      L('Gapirish mashqi', 'Speaking practice', 'Разговорная практика', 'plan.step-til-3-w.title'),
      L(
        'Ovoz chiqarib gapirildi va 5 ta yangi ibora ishlatildi.',
        'You spoke out loud and used 5 new phrases.',
        'Вы говорили вслух и использовали 5 новых выражений.',
        'plan.step-til-3-w.text',
      ),
    ],
    'til-4-1': [
      L('Sinov imtihoni', 'Mock exam', 'Пробный экзамен', 'plan.step-til-4-1.title'),
      L(
        'To‘liq sinov testi vaqt bilan yechildi, natijasi yozildi.',
        'A full mock test is done against the clock and the result is noted.',
        'Полный пробный тест решён на время, результат записан.',
        'plan.step-til-4-1.text',
      ),
    ],
    'til-4-2': [
      L(
        'Zaif bo‘lim rejasi',
        'Plan for the weak part',
        'План для слабого раздела',
        'plan.step-til-4-2.title',
      ),
      L(
        'Eng past natijali bo‘lim uchun mashqlar tanlandi.',
        'Exercises for your lowest-scoring part are chosen.',
        'Подобраны упражнения для раздела с самым низким результатом.',
        'plan.step-til-4-2.text',
      ),
    ],
    'til-4-3': [
      L(
        'Imtihon yoki amaliyotga yozilish',
        'Sign up for an exam or practice',
        'Записаться на экзамен или практику',
        'plan.step-til-4-3.title',
      ),
      L(
        'Imtihon kuni yoki tilni ishlatadigan joy aniq bo‘ldi.',
        'The exam date or a place to use the language is set.',
        'Определена дата экзамена или место, где вы примените язык.',
        'plan.step-til-4-3.text',
      ),
    ],
    'til-4-w': [
      L(
        'Zaif bo‘limni mashq qilish',
        'Practise the weak part',
        'Тренировать слабый раздел',
        'plan.step-til-4-w.title',
      ),
      L(
        'Bitta mashq yechildi va xatolari ko‘rib chiqildi.',
        'One exercise is done and its mistakes are reviewed.',
        'Решено одно упражнение, ошибки разобраны.',
        'plan.step-til-4-w.text',
      ),
    ],
    'own-1-1': [
      L(
        'Natijani bitta gapda yozish',
        'Write the result in one sentence',
        'Записать результат одним предложением',
        'plan.step-own-1-1.title',
      ),
      L(
        'Nima, qancha va qachongacha — bitta gapda yozildi.',
        'What, how much and by when is in one sentence.',
        'Что, сколько и к какому сроку — в одном предложении.',
        'plan.step-own-1-1.text',
      ),
    ],
    'own-1-2': [
      L(
        'Nima bor, nima yetishmaydi',
        'What you have and what is missing',
        'Что есть и чего не хватает',
        'plan.step-own-1-2.title',
      ),
      L(
        'Ikkita ro‘yxat tayyor: bor narsalar va kerakli narsalar.',
        'Two lists are ready: what you have and what you need.',
        'Готовы два списка: что есть и что нужно.',
        'plan.step-own-1-2.text',
      ),
    ],
    'own-1-3': [
      L(
        'Birinchi kichik qadam',
        'First small step',
        'Первый маленький шаг',
        'plan.step-own-1-3.title',
      ),
      L(
        'Maqsadga tegishli bitta kichik ish bajarildi.',
        'One small thing towards the goal is done.',
        'Сделано одно небольшое дело для цели.',
        'plan.step-own-1-3.text',
      ),
    ],
    'own-1-w': [
      L(
        'Maqsad uchun bir ish',
        'One thing for the goal',
        'Одно дело для цели',
        'plan.step-own-1-w.title',
      ),
      L(
        'Maqsadga yaqinlashtiradigan bitta ish bajarildi.',
        'One thing that brings the goal closer is done.',
        'Сделано одно дело, приближающее к цели.',
        'plan.step-own-1-w.text',
      ),
    ],
    'own-2-1': [
      L(
        'Bilgan odamdan so‘rash',
        'Ask someone who knows',
        'Спросить знающего человека',
        'plan.step-own-2-1.title',
      ),
      L(
        'Shu ishni qilgan bir odamdan maslahat olindi va yozildi.',
        'You got advice from someone who has done it and wrote it down.',
        'Получен и записан совет человека, который это уже делал.',
        'plan.step-own-2-1.text',
      ),
    ],
    'own-2-2': [
      L(
        'Eng muhim uch ishni tanlash',
        'Choose the three most important tasks',
        'Выбрать три главных дела',
        'plan.step-own-2-2.title',
      ),
      L(
        'Ro‘yxatda faqat uchta ish qoldi.',
        'Only three tasks are left on the list.',
        'В списке осталось только три дела.',
        'plan.step-own-2-2.text',
      ),
    ],
    'own-2-3': [
      L(
        'Birinchi ishni tugatish',
        'Finish the first task',
        'Завершить первое дело',
        'plan.step-own-2-3.title',
      ),
      L(
        'Uch ishdan bittasi oxirigacha bajarildi.',
        'One of the three tasks is fully done.',
        'Одно из трёх дел доведено до конца.',
        'plan.step-own-2-3.text',
      ),
    ],
    'own-2-w': [
      L(
        'Boshlangan ishni davom ettirish',
        'Continue what you started',
        'Продолжить начатое',
        'plan.step-own-2-w.title',
      ),
      L(
        'Boshlangan ish kamida bir qadam oldinga surildi.',
        'The task you started moved at least one step forward.',
        'Начатое дело продвинулось хотя бы на один шаг.',
        'plan.step-own-2-w.text',
      ),
    ],
    'own-3-1': [
      L('Natijani o‘lchash', 'Measure the result', 'Измерить результат', 'plan.step-own-3-1.title'),
      L(
        'Boshlang‘ich va hozirgi holat raqam yoki misol bilan solishtirildi.',
        'The start and the present are compared with a number or example.',
        'Начальное и текущее состояние сравнены на цифрах или примере.',
        'plan.step-own-3-1.text',
      ),
    ],
    'own-3-2': [
      L('To‘siqni topish', 'Find the obstacle', 'Найти препятствие', 'plan.step-own-3-2.title'),
      L(
        'Bitta asosiy to‘siq va uni yengish yo‘li yozildi.',
        'One main obstacle and a way round it are written down.',
        'Записаны одно главное препятствие и способ его преодолеть.',
        'plan.step-own-3-2.text',
      ),
    ],
    'own-3-3': [
      L(
        'Ikkinchi ishni tugatish',
        'Finish the second task',
        'Завершить второе дело',
        'plan.step-own-3-3.title',
      ),
      L(
        'Uch ishdan ikkinchisi oxirigacha bajarildi.',
        'The second of the three tasks is fully done.',
        'Второе из трёх дел доведено до конца.',
        'plan.step-own-3-3.text',
      ),
    ],
    'own-3-w': [
      L('Odatni saqlash', 'Keep the habit', 'Сохранить привычку', 'plan.step-own-3-w.title'),
      L(
        'Belgilangan vaqtda bitta mashg‘ulot qilindi.',
        'One session took place at the planned time.',
        'Одно занятие прошло в назначенное время.',
        'plan.step-own-3-w.text',
      ),
    ],
    'own-4-1': [
      L(
        'Uchinchi ishni tugatish',
        'Finish the third task',
        'Завершить третье дело',
        'plan.step-own-4-1.title',
      ),
      L(
        'Uch ishdan oxirgisi bajarildi.',
        'The last of the three tasks is done.',
        'Последнее из трёх дел выполнено.',
        'plan.step-own-4-1.text',
      ),
    ],
    'own-4-2': [
      L(
        'Natijani birovga ko‘rsatish',
        'Show the result to someone',
        'Показать результат',
        'plan.step-own-4-2.title',
      ),
      L(
        'Natija bitta odamga ko‘rsatildi, fikri yozildi.',
        'One person saw the result and their opinion is noted.',
        'Результат показан одному человеку, его мнение записано.',
        'plan.step-own-4-2.text',
      ),
    ],
    'own-4-3': [
      L(
        'Keyingi maqsadni tanlash',
        'Choose the next goal',
        'Выбрать следующую цель',
        'plan.step-own-4-3.title',
      ),
      L(
        'Keyingi maqsad bitta gapda yozildi.',
        'The next goal is written in one sentence.',
        'Следующая цель записана одним предложением.',
        'plan.step-own-4-3.text',
      ),
    ],
    'own-4-w': [
      L(
        'Qolgan ishlarni tugatish',
        'Finish what is left',
        'Завершить оставшееся',
        'plan.step-own-4-w.title',
      ),
      L(
        'Qolgan ishlardan bittasi tugatildi.',
        'One of the remaining tasks is finished.',
        'Завершено одно из оставшихся дел.',
        'plan.step-own-4-w.text',
      ),
    ],
  } as Record<string, [string, string]>,
});
export type LifeWords = ReturnType<typeof lifeWords>;
