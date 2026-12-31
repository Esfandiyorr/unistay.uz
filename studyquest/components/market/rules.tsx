'use client';
import { useApp } from '../provider';
import { Lost, useGrantData, Wait } from '../grants/common';
import { MARKET_API, useNames, useSellers } from './common';
import { marketRules } from '@/lib/market-text';
import type { RulesText, TermsPage } from '@/lib/market';

/* 📜 20: bozor qoidalari. Matni «Dizayn va kontent»da uch tilda; bosh administrator tasdiqlamaguncha e'lon nashr
   qilinmaydi (lib/server/market/rules.ts). */
export function RulesView() {
  const { L } = useNames();
  const { all } = useSellers();
  return (
    <>
      <RulesList list={marketRules(L, all)} />
      {!all && <Terms />}
    </>
  );
}
/** 📦 [15] Tovar shartlari: faqat egasi tasdiqlagan nusxa. Tasdiqlanmagan bo'lsa — nimani oldin so'rash kerakligi. */
function Terms() {
  const { L } = useNames();
  const { lang } = useApp();
  const { data, error, load } = useGrantData<{ terms: TermsPage }>(MARKET_API + '?view=terms');
  const title = L('Savdo shartlari', 'Sale terms', 'Условия продажи', 'market.terms.title');
  return (
    <section className="mk-terms" id="mk-terms" aria-labelledby="mk-terms-h">
      <h2 id="mk-terms-h">{title}</h2>
      {!data ? (
        error ? (
          <Lost retry={() => void load()} />
        ) : (
          <Wait />
        )
      ) : data.terms ? (
        <RulesList list={data.terms.texts[lang]} />
      ) : (
        <p className="gr-note" role="note">
          {L(
            'Yetkazib berish, nuqsonli tovar va murojaat muddati bo‘yicha alohida shartlar hali tasdiqlanmagan. Sotib olishdan oldin bularni yozishmada so‘rab oling. Hozircha yuqoridagi qoidalar amal qiladi.',
            'Separate terms for delivery, defective goods and reply times are not approved yet. Ask about them in the chat before you buy. For now the rules above apply.',
            'Отдельные условия о доставке, товаре с недостатком и сроках ответа ещё не утверждены. Уточните их в переписке до покупки. Пока действуют правила выше.',
            'market.terms-none.text',
          )}
        </p>
      )}
      <p className="muted">
        {L(
          'Bu shartlar faqat tovarga tegishli. Xizmatni qabul qilish va tuzatish tartibi «Xizmatlar» sahifasida.',
          'These terms are only for goods. How services are accepted and corrected is described on the “Services” page.',
          'Эти условия только для товаров. Порядок приёмки и исправления услуг указан на странице «Услуги».',
          'market.terms-services.text',
        )}{' '}
        <a href="#services">{L('Xizmatlar', 'Services', 'Услуги', 'market.terms-services.link')}</a>
      </p>
    </section>
  );
}
export const RulesList = ({ list }: { list: RulesText }) => (
  <div className="mk-rules">
    {list.map((r) => (
      <section key={r.id} className="panel">
        <h2>{r.title}</h2>
        <ul>
          {r.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </section>
    ))}
  </div>
);
