import {
  addDays,
  LIFE,
  type Goal,
  type LifeData,
  type LifeSetup,
  type LifeStep,
} from './life-plan';
import type { Portfolio } from './passport';

/* 🗺 Yo'l xaritasi: administrator yoki «Yo'l xaritasi tuzuvchi» vakolati bor xodim odamning talabi yoki u biriktirgan CV'ga
   qarab bosqich va vazifalarni yozadi. Qabul qilingan xarita oddiy shaxsiy rejaga aylanadi (lib/life-plan.ts). */
export const ROAD = {
  wish: 1500,
  note: 1000,
  reason: 500,
  stage: 80,
  stages: 6,
  steps: 60,
  weeks: 208,
  paste: 20_000,
} as const;
/** weekly — har hafta takrorlanadigan mashg'ulot: bosqichda ko'pi bilan bitta. */
export type RoadStep = { title: string; ok: string; minutes: number; weekly?: boolean };
export type RoadStage = { title: string; steps: RoadStep[] };
export type Road = {
  goal: Goal;
  title: string;
  note: string;
  weeks: number;
  minutes: number;
  stages: RoadStage[];
};
export type RoadAsk = { goal: Goal; wish: string; minutes: number };
export type RoadState = 'open' | 'sent' | 'taken' | 'declined' | 'refused' | 'closed';

/** Odamning o'ziga ko'rinadigani. */
export type RoadMine = {
  ask: (RoadAsk & { id: string; v: number; at: number; cv: Portfolio | null }) | null;
  inbox: { id: string; v: number; at: number; road: Road }[];
  /** oxirgi so'rovga berilgan rad javobi */
  refused: { at: number; reason: string } | null;
  /** biriktirish mumkin bo'lgan o'z CV'lari */
  cvs: { id: string; title: string }[];
};
/** Xodim ro'yxatidagi bitta qator. */
export type RoadRow = {
  id: string;
  name: string;
  login: string;
  asked: boolean;
  state: RoadState;
  title: string;
  hasCv: boolean;
  at: number;
};
export type RoadDesk = { list: RoadRow[] };
export type RoadOne = RoadRow & {
  uid: string;
  v: number;
  ask: RoadAsk | null;
  cv: Portfolio | null;
  road: Road | null;
  reason: string;
  /** «Men haqimda» javoblari havolasi: faqat administratorga */
  answers: boolean;
};
export type RoadPerson = { id: string; name: string; login: string };

export const roadSteps = (r: Pick<Road, 'stages'>) => r.stages.flatMap((s) => s.steps);
/** Yuborishga nima yetishmaydi (bo'sh — tayyor). */
export function roadGaps(r: Road): string {
  if (r.title.trim().length < 2) return 'Yo‘l xaritasi nomini yozing.';
  if (!r.stages.length) return 'Kamida bitta bosqich qo‘shing.';
  for (const [i, s] of r.stages.entries()) {
    if (s.title.trim().length < 2) return `${i + 1}-bosqich nomini yozing.`;
    if (!s.steps.length) return `${i + 1}-bosqichga vazifa qo‘shing.`;
    if (s.steps.some((x) => x.title.trim().length < 2))
      return `${i + 1}-bosqichda nomsiz vazifa bor.`;
    if (s.steps.filter((x) => x.weekly).length > 1)
      return `${i + 1}-bosqichda har hafta takrorlanadigan vazifa bittadan ko‘p.`;
  }
  if (roadSteps(r).every((x) => x.weekly)) return 'Kamida bitta bir martalik vazifa kerak.';
  if (roadSteps(r).length > ROAD.steps) return `Vazifalar ${ROAD.steps} tadan oshmasin.`;
  return '';
}

/** Qabul qilingan xarita → shaxsiy reja. Vaqt, kunlar va boshlanish sanasini odamning o'zi tanlaydi. */
export function roadPlan(r: Road, x: Pick<LifeSetup, 'start' | 'minutes' | 'days'>): LifeData {
  const n = r.stages.length;
  const begin = (k: number) => Math.floor((k * r.weeks) / n);
  const steps = r.stages.flatMap((s, k): LifeStep[] => {
    const once = s.steps.filter((t) => !t.weekly);
    return once.map((t, i) => ({
      id: `${k + 1}x${i + 1}`,
      stage: k,
      title: t.title,
      ok: t.ok,
      minutes: t.minutes,
      from: begin(k) + Math.floor((i * (begin(k + 1) - begin(k))) / once.length),
    }));
  });
  return {
    goal: r.goal,
    title: r.title,
    start: x.start,
    end: addDays(x.start, r.weeks * 7 - 1),
    minutes: x.minutes,
    days: [...new Set(x.days)].sort(),
    steps,
    weekly: r.stages.map((s, k) => {
      const w = s.steps.find((t) => t.weekly);
      return { stage: k, title: w?.title || s.title, ok: w?.ok || '', max: w?.minutes || 0 };
    }),
    road: r.stages.map((s) => s.title),
  };
}

const size = (n: number) =>
  Math.min(LIFE.stepMax, Math.max(LIFE.stepMin, Math.round(n / 5) * 5)) || LIFE.stepMin;
/** Tayyor matndan bosqich va vazifalar:
      # Bosqich nomi
      Vazifa | 45 | Qachon bajarilgan bo'ladi
      har hafta: Vazifa | 120
    Ro'yxat belgilari («-», «1.») tashlanadi. Vaqti yozilmagan vazifa — 60 daqiqa. */
export function readRoad(text: string): RoadStage[] {
  const out: RoadStage[] = [];
  for (const raw of text.slice(0, ROAD.paste).split(/\r?\n/)) {
    const line = raw.replace(/\*\*/g, '').trim();
    if (!line || /^[-–—_=|\s]+$/.test(line)) continue;
    const head = /^#+\s*(.+)$/.exec(line);
    if (head) {
      out.push({ title: head[1].trim().slice(0, ROAD.stage), steps: [] });
      continue;
    }
    if (!out.length) out.push({ title: '', steps: [] });
    const parts = line.replace(/^(?:[-•*]\s+|\d+[.)]\s+)/, '').split('|');
    const weekly = /^har hafta\s*:\s*/i.exec(parts[0]);
    const title = parts[0].slice(weekly?.[0].length || 0).trim();
    if (!title) continue;
    const n = Number(/\d+/.exec(parts[1] || '')?.[0]);
    out.at(-1)!.steps.push({
      title: title.slice(0, LIFE.step),
      ok: parts.slice(2).join('|').trim().slice(0, LIFE.ok),
      minutes: n ? size(n) : 60,
      ...(weekly ? { weekly: true } : {}),
    });
  }
  return out;
}
