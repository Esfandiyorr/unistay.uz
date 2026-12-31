'use client';
import { PLAN_MAX, type Plan, type UnitId, type Vol } from '@/lib/service-tariff';

/* 🪜 Katta buyurtma rejasi: avval ko'rsatiladigan namuna, bosqichlar va qabul mezoni. Hammasi ixtiyoriy —
   qaysi ishga kerakligini administrator hal qiladi. Taklifda ham, tarifda ham shu maydonlar. */
export type PlanDraft = { first: string; steps: string; accept: string };
export const whole = (v: string) => v.replace(/\D/g, '').replace(/^0+/, '').slice(0, 5);
export const planOf = (d: PlanDraft): Plan | undefined => {
  const steps = d.steps
    .split('\n')
    .map((x) => x.trim())
    .filter((x) => x.length > 1)
    .slice(0, PLAN_MAX.steps);
  const plan: Plan = {
    ...(Number(d.first) ? { first: Number(d.first) } : {}),
    ...(steps.length ? { steps } : {}),
    ...(d.accept.trim().length > 2 ? { accept: d.accept.trim() } : {}),
  };
  return Object.keys(plan).length ? plan : undefined;
};
export const planText = (p?: Plan): PlanDraft => ({
  first: p?.first ? String(p.first) : '',
  steps: (p?.steps || []).join('\n'),
  accept: p?.accept || '',
});

/** Taklif shakli: hajm, soat va reja. */
type OfferLike = { vol?: Vol; time?: string; plan?: Plan };
export type OfferPlan = PlanDraft & { qty: string; unit: UnitId; time: string };
export const planDraft = (o: { offer?: OfferLike } & OfferLike): OfferPlan => {
  const now = o.offer || o;
  const vol = now.vol || o.vol;
  return {
    qty: vol ? String(vol.qty) : '',
    unit: vol?.unit || 'bet',
    time: now.time || '',
    ...planText(now.plan),
  };
};
export const planInput = (d: OfferPlan & { ready: string }) => {
  const plan = planOf(d);
  return {
    ...(Number(d.qty) ? { vol: { qty: Number(d.qty), unit: d.unit } } : {}),
    ...(d.ready && d.time ? { time: d.time } : {}),
    ...(plan ? { plan } : {}),
  };
};
export const canonPlan = (d: OfferPlan) =>
  JSON.stringify([d.qty, d.qty ? d.unit : '', d.time, planOf(d) || null]);

export function PlanFields({ d, set }: { d: PlanDraft; set: (x: Partial<PlanDraft>) => void }) {
  return (
    <>
      <label className="ad-field">
        Avval ko‘rsatiladigan namuna hajmi
        <input
          className="input"
          inputMode="numeric"
          value={d.first}
          onChange={(e) => set({ first: whole(e.target.value) })}
          placeholder="masalan, 30 slayddan 2 tasi"
        />
        <small>Ish hajmi birligida. Bo‘sh — namuna bosqichi yo‘q.</small>
      </label>
      <label className="ad-field">
        Bosqichlar (har biri yangi qatorda, {PLAN_MAX.steps} tagacha)
        <textarea
          className="input"
          rows={3}
          maxLength={PLAN_MAX.steps * (PLAN_MAX.step + 1)}
          value={d.steps}
          onChange={(e) => set({ steps: e.target.value })}
        />
      </label>
      <label className="ad-field">
        Qabul mezoni
        <input
          className="input"
          maxLength={PLAN_MAX.accept}
          value={d.accept}
          onChange={(e) => set({ accept: e.target.value })}
          placeholder="Ish qachon tayyor hisoblanadi"
        />
      </label>
    </>
  );
}
