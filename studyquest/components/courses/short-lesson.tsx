'use client';
import { useState } from 'react';
import { CheckCircle2, CircleAlert } from 'lucide-react';
import { useL } from './parts';

/* 🎁 33: «Restoran xodimlari malakasini oshirish» kursidan ochiq namuna — mehmon shikoyatiga javob berish (~2 daqiqa).
   To'rt sahifa: vaziyat, to'rt qadam, amaliy savol, izohli yechim. Matn «Dizayn va kontent → Dars → Ochiq namuna:
   mehmon shikoyati»dan tahrirlanadi. Javob hech qayerga yuborilmaydi va saqlanmaydi. */
const RIGHT = 2;

export function ShortLesson({ index }: { index: number }) {
  const L = useL();
  const [pick, setPick] = useState<number | null>(null);
  const steps = [
    [
      L('Tinglang', 'Listen', 'Выслушайте', 'lesson.guest-step-listen.title'),
      L(
        'Gapini bo‘lmang va bahslashmang. Muammoni qisqa takrorlang, shunda mehmon eshitilganini biladi.',
        'Do not interrupt or argue. Repeat the problem briefly so the guest knows you heard it.',
        'Не перебивайте и не спорьте. Кратко повторите проблему, чтобы гость понял: его услышали.',
        'lesson.guest-step-listen.text',
      ),
    ],
    [
      L(
        'Aniq uzr so‘rang',
        'Apologise clearly',
        'Извинитесь конкретно',
        'lesson.guest-sorry.title',
      ),
      L(
        'Nima uchun uzr so‘rayotganingizni ayting. Oshxona yoki hamkasbni ayblamang.',
        'Say exactly what you are sorry for. Do not blame the kitchen or a colleague.',
        'Скажите, за что именно извиняетесь. Не обвиняйте кухню или коллегу.',
        'lesson.guest-sorry.text',
      ),
    ],
    [
      L(
        'Yechim va vaqtni ayting',
        'Offer a fix and a time',
        'Назовите решение и время',
        'lesson.guest-fix.title',
      ),
      L(
        'Nima qilishingizni va qachon tayyor bo‘lishini ayting. Chegirma yoki bepul taomni menejer hal qiladi: o‘zingiz va’da bermang, uni chaqiring.',
        'Say what you will do and when it will be ready. Discounts or free dishes are the manager’s decision: call them instead of promising.',
        'Скажите, что сделаете и когда будет готово. Скидку или бесплатное блюдо решает менеджер: не обещайте сами, позовите его.',
        'lesson.guest-fix.text',
      ),
    ],
    [
      L(
        'Qaytib tekshiring',
        'Come back and check',
        'Вернитесь и проверьте',
        'lesson.guest-check.title',
      ),
      L(
        'Yangi taom kelgach, stolga qaytib, hammasi joyidami deb so‘rang.',
        'After the new dish arrives, return to the table and ask if everything is fine.',
        'Когда принесут новое блюдо, подойдите и спросите, всё ли в порядке.',
        'lesson.guest-check.text',
      ),
    ],
  ];
  const answers: [string, string][] = [
    [
      L(
        '«Bugun odam ko‘p, oshxona ulgurmayapti. Ozgina sabr qiling».',
        '“We are busy today and the kitchen is behind. Please be patient.”',
        '«Сегодня много гостей, кухня не успевает. Потерпите немного».',
        'lesson.guest-answer-busy.option',
      ),
      L(
        'Bu bahona. Uzr ham, yechim ham, vaqt ham yo‘q, ayb esa oshxonaga ag‘darildi.',
        'This is an excuse. There is no apology, fix or time, and the kitchen gets the blame.',
        'Это отговорка. Нет ни извинения, ни решения, ни срока, а вина переложена на кухню.',
        'lesson.guest-answer-busy.text',
      ),
    ],
    [
      L(
        '«Uzr. Xohlasangiz, hisobingizdan 50% olib tashlayman».',
        '“Sorry. If you like, I will take 50% off your bill.”',
        '«Извините. Хотите, я уберу 50% из вашего счёта?»',
        'lesson.guest-answer-discount.option',
      ),
      L(
        'Chegirma ofitsiant vakolatida emas. Sovuq sho‘rva muammosi esa hal bo‘lmadi.',
        'A waiter cannot give this discount, and the cold soup is still not solved.',
        'Официант не вправе давать такую скидку, а проблема с холодным супом не решена.',
        'lesson.guest-answer-discount.text',
      ),
    ],
    [
      L(
        '«Uzoq kutganingiz va sho‘rva sovuq kelgani uchun uzr so‘rayman. Hozir issig‘ini olib kelaman, 5 daqiqa ichida stolingizda bo‘ladi».',
        '“I am sorry you waited so long and the soup came cold. I will bring a hot one now; it will be on your table within 5 minutes.”',
        '«Извините, что вы долго ждали и суп оказался холодным. Сейчас принесу горячий, он будет на столе в течение 5 минут».',
        'lesson.guest-answer-good.option',
      ),
      L(
        'To‘g‘ri. Aniq uzr, aniq yechim va aniq vaqt bor. Vaqtni aytishdan oldin oshxonadan so‘rab oling.',
        'Correct. It has a clear apology, a clear fix and a clear time. Check the time with the kitchen first.',
        'Верно. Есть конкретное извинение, решение и срок. Срок сначала уточните на кухне.',
        'lesson.guest-answer-good.text',
      ),
    ],
    [
      L(
        '«Sho‘rva hozirgina oshxonadan chiqdi, sovuq bo‘lishi mumkin emas».',
        '“The soup has just left the kitchen, it cannot be cold.”',
        '«Суп только что с кухни, он не может быть холодным».',
        'lesson.guest-answer-argue.option',
      ),
      L(
        'Bu bahs. Mehmonga ishonmaslik norozilikni kuchaytiradi.',
        'This is arguing. Not believing the guest makes things worse.',
        'Это спор. Недоверие к гостю только усиливает недовольство.',
        'lesson.guest-answer-argue.text',
      ),
    ],
  ];
  if (index === 0)
    return (
      <article className="cx-short">
        <h2>{L('Vaziyat', 'The situation', 'Ситуация', 'lesson.guest-situation.title')}</h2>
        <blockquote>
          {L(
            '«35 daqiqadan beri kutyapman. Sho‘rva esa sovuq keldi».',
            '“I have been waiting for 35 minutes, and the soup came cold.”',
            '«Я жду уже 35 минут, а суп принесли холодным».',
            'lesson.guest-situation.option',
          )}
        </blockquote>
        <p>
          {L(
            'Bir ofitsiant bahona aytadi, boshqasi muammoni besh daqiqada hal qiladi. Farqi tayyor javob tartibida.',
            'One waiter makes excuses, another solves the problem in five minutes. The difference is a clear order of steps.',
            'Один официант ищет отговорки, другой решает проблему за пять минут. Разница в порядке действий.',
            'lesson.guest-situation.text',
          )}
        </p>
        <p>
          {L(
            'Bu namunada 4 qadamni o‘rganasiz va bitta vaziyatni o‘zingiz hal qilasiz. Taxminan 2 daqiqa ketadi.',
            'In this sample you learn 4 steps and solve one situation yourself. It takes about 2 minutes.',
            'В этом примере вы узнаете 4 шага и сами решите одну ситуацию. Это займёт около 2 минут.',
            'lesson.guest-plan.text',
          )}
        </p>
      </article>
    );
  if (index === 1)
    return (
      <article className="cx-short">
        <h2>{L('To‘rt qadam', 'Four steps', 'Четыре шага', 'lesson.guest-four-steps.title')}</h2>
        <ol className="cx-short-steps">
          {steps.map(([name, text]) => (
            <li key={name}>
              <b>{name}</b>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </article>
    );
  if (index === 2)
    return (
      <article className="cx-short">
        <h2>{L('Endi o‘zingiz', 'Your turn', 'Теперь вы сами', 'lesson.guest-your-turn.title')}</h2>
        <fieldset>
          <legend>
            {L(
              'Mehmon 35 daqiqa kutgan, sho‘rvasi sovuq. Qaysi javob to‘g‘ri?',
              'The guest waited 35 minutes and the soup is cold. Which answer is right?',
              'Гость ждал 35 минут, суп холодный. Какой ответ верный?',
              'lesson.guest-question.label',
            )}
          </legend>
          {answers.map(([text], i) => (
            <label
              key={i}
              className={pick === i ? (i === RIGHT ? 'is-right' : 'is-wrong') : undefined}
            >
              <input
                type="radio"
                name="short-answer"
                checked={pick === i}
                onChange={() => setPick(i)}
              />
              <span>{text}</span>
            </label>
          ))}
        </fieldset>
        <div role="status">
          {pick !== null && (
            <p className={'cx-short-note ' + (pick === RIGHT ? 'is-right' : 'is-wrong')}>
              {pick === RIGHT ? (
                <CheckCircle2 size={19} aria-hidden="true" />
              ) : (
                <CircleAlert size={19} aria-hidden="true" />
              )}
              <span>{answers[pick][1]}</span>
            </p>
          )}
        </div>
      </article>
    );
  return (
    <article className="cx-short">
      <h2>
        {L(
          'Izohli yechim',
          'Explained solution',
          'Решение с пояснением',
          'lesson.guest-solution.title',
        )}
      </h2>
      <blockquote>{answers[RIGHT][0]}</blockquote>
      <ul className="cx-short-why">
        {answers.map(([text, why], i) => (
          <li key={i} className={i === RIGHT ? 'is-right' : undefined}>
            <b>{text}</b>
            <span>{why}</span>
          </li>
        ))}
      </ul>
      <p>
        {L(
          'Oxirgi qadam esdan chiqmasin: issiq sho‘rva kelgach, stolga qaytib, hammasi joyidami deb so‘rang.',
          'Do not forget the last step: once the hot soup arrives, return and ask if everything is fine.',
          'Не забудьте последний шаг: когда принесут горячий суп, вернитесь и спросите, всё ли в порядке.',
          'lesson.guest-last-step.text',
        )}
      </p>
    </article>
  );
}
