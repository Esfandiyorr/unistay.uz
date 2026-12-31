'use client';
import { useL } from './parts';
import { useApp } from '../provider';
import { money, payeeFull, splitNet, toTiyin } from '@/lib/commerce/money';

/* 🤝 [54]: o'qituvchining daromad shartlari — ariza yozishdan oldin. Tasdiqlanmagan foiz, muddat va eng kam summa
   raqam bilan yozilmaydi; misol «Shartli misol» deb belgilanadi va amaldagi hisoblash funksiyasidan olinadi
   (lib/commerce/money.ts), shuning uchun haqiqiy hisobdan farq qilmaydi. */
export type TeachTerms = { hold: number | null; min: number | null };
/** Misoldagi shartli sonlar: narx, ulush va qaytarilgan qism. */
export const EXAMPLE = { price: 100_000, bps: 5000, back: 20_000 };
export function exampleOf(x = EXAMPLE) {
  const amount = toTiyin(x.price);
  const full = payeeFull(amount, amount, x.bps);
  const net = amount - toTiyin(x.back);
  return {
    amount,
    back: toTiyin(x.back),
    net,
    sold: splitNet(amount, { amount, payeeFull: full }),
    left: splitNet(net, { amount, payeeFull: full }),
  };
}

export function TeacherTerms({ terms, open }: { terms?: TeachTerms; open?: boolean }) {
  const { lang } = useApp();
  const L = useL();
  const e = exampleOf();
  const m = (t: number) => money(t, lang);
  const unset = L(
    'hali tasdiqlanmagan',
    'not approved yet',
    'ещё не утверждено',
    'apply.not-approved-yet.text',
  );
  return (
    <details className="panel ta-terms" open={open}>
      <summary>
        {L(
          'Daromad va mualliflik shartlari',
          'Income and authorship terms',
          'Условия дохода и авторства',
          'apply.income-terms.title',
        )}
      </summary>
      <dl>
        <div>
          <dt>{L('Ulush', 'Your share', 'Ваша доля', 'apply.share.label')}</dt>
          <dd>
            {L(
              'Har kurs uchun administrator bilan alohida kelishiladi. Kelishilgan foiz sotuvdan oldin yoziladi, keyingi o‘zgarish eski sotuvlarga ta’sir qilmaydi.',
              'Agreed with the administrator for each course. The agreed percentage is recorded before sales start; later changes do not affect earlier sales.',
              'Согласуется с администратором по каждому курсу. Процент фиксируется до начала продаж; изменения не затрагивают прошлые продажи.',
              'apply.share-agreed.text',
            )}
          </dd>
        </div>
        <div>
          <dt>{L('Hisoblash', 'How it is counted', 'Расчёт', 'apply.counting.label')}</dt>
          <dd>
            {L(
              'Faqat tasdiqlangan to‘lov hisobga kiradi. Pul xaridorga qaytarilsa, ulush ham shu nisbatda kamayadi. To‘lov tizimi haqi UniStay ulushidan ayriladi.',
              'Only confirmed payments count. If money is returned to the buyer, your share goes down in the same proportion. Payment system fees come out of UniStay’s part.',
              'Учитываются только подтверждённые платежи. При возврате покупателю доля уменьшается в той же пропорции. Комиссия платёжной системы — из части UniStay.',
              'apply.counting.text',
            )}
          </dd>
        </div>
        <div>
          <dt>{L('Pul yechish', 'Withdrawing', 'Вывод денег', 'apply.withdrawing.label')}</dt>
          <dd>
            {L(
              '«Ish va daromad» sahifasidan so‘rov yuborasiz, pulni administrator o‘tkazadi. Kutish muddati: {hold}. Eng kam summa: {min}.',
              'You send a request on “Work and income”; the administrator makes the transfer. Waiting period: {hold}. Smallest amount: {min}.',
              'Вы отправляете запрос на странице «Работа и доход», перевод делает администратор. Срок ожидания: {hold}. Минимальная сумма: {min}.',
              'apply.withdrawing.text',
              {
                hold: terms?.hold
                  ? L('{n} kun', '{n} days', '{n} дн.', 'apply.days.text', { n: terms.hold })
                  : unset,
                min: terms?.min ? m(toTiyin(terms.min)) : unset,
              },
            )}
          </dd>
        </div>
        <div>
          <dt>{L('Ko‘rik', 'Review', 'Проверка', 'apply.review-term.label')}</dt>
          <dd>
            {L(
              'Ariza va kursni administrator ko‘radi, javob xabarnoma bo‘lib keladi. Aniq muddat hali tasdiqlanmagan, shuning uchun va’da qilinmaydi.',
              'The administrator reviews the application and the course; the answer comes as a notification. No exact time is approved yet, so none is promised.',
              'Заявку и курс смотрит администратор, ответ придёт уведомлением. Точный срок ещё не утверждён, поэтому не обещаем.',
              'apply.review-term.text',
            )}
          </dd>
        </div>
        <div>
          <dt>{L('Mualliflik', 'Authorship', 'Авторство', 'apply.authorship.label')}</dt>
          <dd>
            {L(
              'Matn, rasm va videolar o‘zingizniki bo‘lsin yoki foydalanishga ruxsatingiz bo‘lsin. Yozma mualliflik shartlari hali tasdiqlanmagan: kurs sotuvga chiqishidan oldin ularni administrator bilan yozma kelishing.',
              'Texts, pictures and videos must be yours or used with permission. Written authorship terms are not approved yet: agree on them in writing with the administrator before the course goes on sale.',
              'Тексты, изображения и видео должны быть вашими или с разрешением. Письменные условия авторства ещё не утверждены: согласуйте их с администратором письменно до начала продаж.',
              'apply.authorship.text',
            )}
          </dd>
        </div>
      </dl>
      <section className="ta-example">
        <b>{L('Shartli misol', 'Made-up example', 'Условный пример', 'apply.example.title')}</b>
        <p>
          {L(
            'Bu va’da emas. Kurs {price}, ulush {pct}% deb olinsa:',
            'Not a promise. If a course costs {price} and the share is {pct}%:',
            'Это не обещание. Если курс стоит {price}, а доля {pct}%:',
            'apply.example.text',
            { price: m(e.amount), pct: EXAMPLE.bps / 100 },
          )}
        </p>
        <ul>
          <li>
            <span>
              {L(
                'To‘lov tasdiqlandi: sizga',
                'Payment confirmed: your part',
                'Платёж подтверждён: вам',
                'apply.example-sold.text',
              )}
            </span>
            <b>{m(e.sold.payee)}</b>
          </li>
          <li>
            <span>
              {L(
                'Xaridorga {back} qaytdi: sizda qoladi',
                '{back} returned to the buyer: you keep',
                'Покупателю возвращено {back}: у вас остаётся',
                'apply.example-back.text',
                { back: m(e.back) },
              )}
            </span>
            <b>{m(e.left.payee)}</b>
          </li>
        </ul>
      </section>
    </details>
  );
}
