'use client';
import { useNames } from './common';
import { marketRules } from '@/lib/market-text';
import type { RulesText } from '@/lib/market';

/* 📜 20: bozor qoidalari. Matni «Dizayn va kontent»da uch tilda; bosh administrator tasdiqlamaguncha e'lon nashr
   qilinmaydi (lib/server/market/rules.ts). */
export function RulesView() {
  const { L } = useNames();
  return <RulesList list={marketRules(L)} />;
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
