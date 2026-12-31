'use client';
import { useEffect, useState } from 'react';
import { ArrowRight, Lightbulb } from 'lucide-react';
import { useApp } from './provider';
import { navigate } from './nav';
import { Button } from './ui/button';
import { useServicesOn } from './doc-edit';
import { tr } from '@/lib/points';
import { IDEA_SERVICE, priceText, type ServiceCard, type ServicesView } from '@/lib/services';
import type { Vars } from '@/lib/cms/runtime';

/* 💡 [74]: «Biznes g'oyani taqdim etish» darsining oxirida — bepul tekshiruv ro'yxati. Belgilar shu sahifadagina turadi:
   serverga yuborilmaydi, ball va bahoga ta'sir qilmaydi. Yig'ilgan bir qator: dars oynasi ekran bo'yi bilan
   cheklangan, shuning uchun ro'yxat slaydni siqmaydi va ichida o'zi aylanadi. Yonidagi pullik taklif faqat «idea-review» moduli ochiq va
   administrator narx belgilagan bo'lsa chiqadi; buyurtma mavjud xizmat oqimida beriladi. */
export const IDEA_TOPIC = 'm9';

export function IdeaCheck() {
  const { data, lang, request } = useApp();
  const L = (uz: string, en: string, ru: string, key?: string, vars?: Vars) =>
    tr(lang, uz, en, ru, key, vars);
  const offers = useServicesOn() && !!data?.enabledModules?.includes('idea-review');
  const [card, setCard] = useState<ServiceCard | null>(null);
  const [done, setDone] = useState<number[]>([]);
  useEffect(() => {
    if (!offers) return;
    let live = true;
    // taklif chiqmasa ham dars va ro'yxat o'zgarmaydi
    request('/api/services')
      .then((r) => (r.ok ? (r.json() as Promise<ServicesView>) : null))
      .then((v) => {
        const k = v?.open ? v.catalog.find((x) => x.id === IDEA_SERVICE) : null;
        if (live && k && k.state !== 'paused') setCard(k);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [offers, request]);
  const items = [
    [
      L('Mijoz', 'Customer', 'Клиент', 'lesson.idea-customer.title'),
      L(
        'Kim sotib oladi? Bitta aniq odamni tasvirlang: yoshi, ishi, qayerdan xarid qiladi.',
        'Who will buy? Describe one exact person: age, work, where they shop.',
        'Кто купит? Опишите одного человека: возраст, занятие, где покупает.',
        'lesson.idea-customer.text',
      ),
    ],
    [
      L('Muammo', 'Problem', 'Проблема', 'lesson.idea-problem.title'),
      L(
        'Unga nima xalaqit beradi? Kamida uch kishidan so‘rang va javobini yozib oling.',
        'What gets in their way? Ask at least three people and write down the answers.',
        'Что ему мешает? Спросите хотя бы трёх человек и запишите ответы.',
        'lesson.idea-problem.text',
      ),
    ],
    [
      L('Yechim', 'Solution', 'Решение', 'lesson.idea-solution.title'),
      L(
        'Nima taklif qilasiz va u hozirgi yo‘ldan nimasi bilan yaxshi? Bitta gapda yozing.',
        'What do you offer and why is it better than today’s way? One sentence.',
        'Что предлагаете и чем это лучше нынешнего способа? Одним предложением.',
        'lesson.idea-solution.text',
      ),
    ],
    [
      L('Xarajat', 'Costs', 'Расходы', 'lesson.idea-costs.title'),
      L(
        'Boshlash uchun va har oy qancha pul ketadi? Bitta mahsulotning tannarxini ham hisoblang.',
        'How much do you need to start and every month? Work out the cost of one item too.',
        'Сколько нужно на старт и каждый месяц? Посчитайте и себестоимость одной единицы.',
        'lesson.idea-costs.text',
      ),
    ],
    [
      L('Birinchi sotuv', 'First sale', 'Первая продажа', 'lesson.idea-sale.title'),
      L(
        'Birinchi xaridor kim, unga qayerda va qaysi narxda sotasiz? Sanasini belgilang.',
        'Who is the first buyer, where and at what price will you sell? Set a date.',
        'Кто первый покупатель, где и по какой цене продадите? Назначьте дату.',
        'lesson.idea-sale.text',
      ),
    ],
  ];
  return (
    <details className="idea-check">
      <summary>
        <Lightbulb size={18} aria-hidden="true" />
        {L(
          'G‘oyangizni tekshirib ko‘ring',
          'Check your idea',
          'Проверьте свою идею',
          'lesson.idea-check.title',
        )}
      </summary>
      <div className="idea-body">
        <p className="muted">
          {L(
            'Bepul ro‘yxat, o‘zingiz uchun. Belgilar hech qayerga yuborilmaydi va ballga ta’sir qilmaydi.',
            'A free list for yourself. Ticks are not sent anywhere and do not affect points.',
            'Бесплатный список для себя. Отметки никуда не отправляются и не влияют на баллы.',
            'lesson.idea-check.text',
          )}
        </p>
        <ol>
          {items.map(([name, text], i) => (
            <li key={i}>
              <label>
                <input
                  type="checkbox"
                  checked={done.includes(i)}
                  onChange={() =>
                    setDone((d) => (d.includes(i) ? d.filter((x) => x !== i) : [...d, i]))
                  }
                />
                <span>
                  <b>{name}</b> {text}
                </span>
              </label>
            </li>
          ))}
        </ol>
        {card && (
          <aside className="idea-offer">
            <b>
              {L(
                'Xohlasangiz: g‘oyangiz bo‘yicha yozma fikr',
                'Optional: written feedback on your idea',
                'По желанию: письменный отзыв об идее',
                'lesson.idea-offer.title',
              )}
            </b>
            <p>
              {L(
                'Pullik xizmat: {price}. Olmasangiz ham ball, baho, bepul yordam va keyingi dars o‘zgarmaydi.',
                'Paid service: {price}. If you skip it, your points, grade, free help and next lesson stay the same.',
                'Платная услуга: {price}. Если пропустите, баллы, оценка, бесплатная помощь и следующий урок не изменятся.',
                'lesson.idea-offer.text',
                { price: priceText(card.price, lang) },
              )}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('services/xizmat/' + IDEA_SERVICE)}
            >
              {L(
                'Shartlarini ko‘rish',
                'See the terms',
                'Посмотреть условия',
                'lesson.idea-offer.button',
              )}
              <ArrowRight size={16} aria-hidden="true" />
            </Button>
          </aside>
        )}
      </div>
    </details>
  );
}
