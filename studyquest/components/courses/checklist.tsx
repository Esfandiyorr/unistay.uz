'use client';
import { useEffect, useState } from 'react';
import { Circle, CircleCheck } from 'lucide-react';
import { useL } from './parts';
import { courseChecks, type WorkDraft } from '@/lib/courses/draft';

/* ✅ [55]: ko'rikka yuborishdan oldingi o'z-o'zini tekshirish. Uchtasi qoralamadan aniqlanadi, narx va ulushni esa
   o'qituvchi o'zi belgilaydi (shu qurilmada eslab qolinadi) — sayt kelishuv bor deb o'zidan yozmaydi. */
export function CourseChecklist({ id, draft }: { id: string; draft: WorkDraft }) {
  const L = useL();
  const key = 'us-course-price-' + id;
  const [price, setPrice] = useState(false);
  useEffect(() => {
    try {
      setPrice(localStorage.getItem(key) === '1');
    } catch {}
  }, [key]);
  const c = courseChecks(draft);
  const auto: [boolean, string][] = [
    [
      c.filled,
      L(
        '«[✍ …]» belgili joylar to‘ldirilgan',
        'All “[✍ …]” places are filled in',
        'Все места «[✍ …]» заполнены',
        'editor.check-filled.text',
      ),
    ],
    [
      c.practice,
      L(
        'Kamida bitta darsda mashq yoki test bor',
        'At least one lesson has practice or a quiz',
        'Хотя бы в одном уроке есть задание или тест',
        'editor.check-practice.text',
      ),
    ],
    [
      c.sample,
      L(
        'Ochiq namuna darsi tanlangan',
        'An open sample lesson is chosen',
        'Выбран открытый урок',
        'editor.check-sample.text',
      ),
    ],
  ];
  const left = auto.filter(([ok]) => !ok).length + (price ? 0 : 1);
  return (
    <details className="cx-todo">
      <summary>
        {L('Tekshiruv ro‘yxati', 'Checklist', 'Список проверки', 'editor.checklist.title')} ·{' '}
        {left
          ? L('{n} ta qoldi', '{n} left', 'осталось: {n}', 'editor.checks-left.text', { n: left })
          : L('hammasi tayyor', 'all done', 'всё готово', 'editor.checks-done.text')}
      </summary>
      <ul>
        {auto.map(([ok, text]) => (
          <li key={text} data-ok={ok || undefined}>
            {ok ? (
              <CircleCheck size={18} aria-hidden="true" />
            ) : (
              <Circle size={18} aria-hidden="true" />
            )}
            <span>
              {text}
              <span className="sr-only">
                {ok
                  ? L(' — tayyor', ' — done', ' — готово', 'editor.check-ok.aria')
                  : L(' — qoldi', ' — left', ' — осталось', 'editor.check-left.aria')}
              </span>
            </span>
          </li>
        ))}
        <li>
          <label>
            <input
              type="checkbox"
              checked={price}
              onChange={(e) => {
                setPrice(e.target.checked);
                try {
                  if (e.target.checked) localStorage.setItem(key, '1');
                  else localStorage.removeItem(key);
                } catch {}
              }}
            />
            {L(
              'Narx va ulush administrator bilan kelishilgan (ularni administrator belgilaydi)',
              'Price and share are agreed with the administrator (who sets them)',
              'Цена и доля согласованы с администратором (их указывает он)',
              'editor.check-price.label',
            )}
          </label>
        </li>
      </ul>
    </details>
  );
}
