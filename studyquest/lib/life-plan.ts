/* 🎯 23 (modul «life-ai»): shaxsiy reja — shablonlar va jadval hisobi. Brauzer ham, server ham shu hisobdan foydalanadi.
   Sun'iy intellekt va tashqi xizmat yo'q: reja tayyor shablondan tuziladi.
   - Bazada jadval emas, qadamlar ro'yxati turadi. Jadval har safar bugungi kundan hisoblanadi: bajarilgani o'z haftasida
     qoladi, bajarilmagani joriy haftaga o'tadi. Shuning uchun «kechikkan vazifa» va jarima degan tushuncha yo'q.
   - Bir haftada ko'pi bilan 3 ta vazifa va jami vaqti foydalanuvchi belgilagandan oshmaydi. Sig'magani keyingi haftaga
     o'tadi yoki ikki qismga bo'linadi.
   - Reja o'qish, guruh, ball yoki XP ga bog'lanmagan.
   Shablon matnlari — lib/life-text.ts («Dizayn va kontent»da uch tilda o'zgartiriladi). */
const DAY = 86400_000;
export const GOALS = ['kasb', 'biznes', 'grant', 'til', 'own'] as const;
export type Goal = (typeof GOALS)[number];
export const NEEDS = ['notes', 'people', 'net', 'calc', 'phone', 'docs', 'words', 'calm'] as const;
export type Need = (typeof NEEDS)[number];
/** Sayt bo'limiga havola: faqat bo'lim ochiq va odamga ruxsat bo'lsa chiqadi (server hal qiladi). */
export type LinkKey = 'courses' | 'library' | 'grants' | 'cv';
export const LIFE = {
  title: 80,
  step: 160,
  ok: 240,
  minutesMin: 30,
  minutesMax: 2400,
  stepMin: 5,
  stepMax: 600,
  perWeek: 3,
  /** 4 yil */
  weeks: 209,
  open: 3,
  archive: 30,
  steps: 120,
} as const;
export const WEEK_MINUTES = [30, 60, 90, 120, 180, 240, 300, 420, 600, 900, 1200] as const;

type Step = { minutes: number; need: Need; link?: LinkKey };
type Weekly = Step & { max: number };
type Stage = { steps: Step[]; weekly: Weekly };
const s = (minutes: number, need: Need, link?: LinkKey): Step => ({
  minutes,
  need,
  ...(link ? { link } : {}),
});
const w = (max: number, need: Need, link?: LinkKey): Weekly => ({ ...s(max, need, link), max });
/** Har maqsad — 4 bosqich, bosqichda 3 ta bir martalik qadam va bitta haftalik mashg'ulot. Kalit: «biznes-1-2», «biznes-1-w». */
export const TEMPLATES: Record<Goal, Stage[]> = {
  kasb: [
    { steps: [s(30, 'net'), s(45, 'people'), s(30, 'notes')], weekly: w(180, 'calm', 'courses') },
    {
      steps: [s(30, 'notes', 'library'), s(90, 'calm'), s(30, 'people')],
      weekly: w(240, 'calm', 'courses'),
    },
    { steps: [s(45, 'people'), s(120, 'calm'), s(60, 'docs', 'cv')], weekly: w(300, 'calm') },
    { steps: [s(60, 'docs', 'cv'), s(60, 'net'), s(45, 'people')], weekly: w(180, 'calm') },
  ],
  biznes: [
    {
      steps: [s(20, 'notes', 'courses'), s(60, 'people'), s(40, 'calc')],
      weekly: w(90, 'people'),
    },
    { steps: [s(90, 'calm'), s(30, 'calc'), s(60, 'people')], weekly: w(120, 'people') },
    { steps: [s(40, 'calc'), s(60, 'net'), s(45, 'people')], weekly: w(90, 'calc') },
    {
      steps: [s(40, 'calc'), s(90, 'net'), s(60, 'notes')],
      weekly: w(120, 'notes', 'library'),
    },
  ],
  grant: [
    {
      steps: [s(20, 'notes'), s(60, 'net', 'grants'), s(40, 'notes')],
      weekly: w(60, 'net', 'grants'),
    },
    { steps: [s(30, 'docs'), s(40, 'net'), s(30, 'people')], weekly: w(120, 'docs') },
    { steps: [s(45, 'docs', 'cv'), s(90, 'calm'), s(60, 'people')], weekly: w(180, 'calm') },
    { steps: [s(45, 'docs'), s(40, 'net'), s(60, 'people')], weekly: w(90, 'people') },
  ],
  til: [
    { steps: [s(30, 'net'), s(20, 'notes'), s(30, 'notes', 'library')], weekly: w(300, 'words') },
    { steps: [s(40, 'phone'), s(40, 'notes'), s(30, 'words', 'library')], weekly: w(300, 'words') },
    { steps: [s(30, 'people'), s(40, 'people'), s(45, 'calm')], weekly: w(300, 'people') },
    { steps: [s(90, 'calm'), s(30, 'notes'), s(30, 'net')], weekly: w(300, 'calm') },
  ],
  own: [
    { steps: [s(20, 'notes'), s(30, 'notes'), s(40, 'calm')], weekly: w(180, 'calm') },
    { steps: [s(30, 'people'), s(20, 'notes'), s(90, 'calm')], weekly: w(240, 'calm') },
    { steps: [s(30, 'calc'), s(30, 'notes'), s(90, 'calm')], weekly: w(240, 'calm') },
    { steps: [s(90, 'calm'), s(30, 'people'), s(30, 'notes')], weekly: w(240, 'calm') },
  ],
};
/** Uzun rejada har to'rtinchi hafta. */
const REVIEW = { tpl: 'review', minutes: 15, need: 'notes' as Need };

/** Bajarilgan qism: qachon, rejaning nechanchi haftasida, necha daqiqa. */
export type Part = { at: number; w: number; m: number };
export type LifeStep = {
  id: string;
  stage: number;
  /** shablon kaliti; title/ok bo'lmasa matn shablondan olinadi */
  tpl?: string;
  title?: string;
  ok?: string;
  minutes: number;
  /** shu haftadan oldin qo'yilmaydi (0 — birinchi hafta) */
  from: number;
  /** foydalanuvchi keyinga surgan */
  moved?: true;
  done?: Part[];
  /** haftalik mashg'ulotning shu haftadagi nusxasi: «<bosqich>@<hafta>» yoki «r@<hafta>» */
  rep?: string;
  skip?: true;
};
export type LifeWeekly = { stage: number; tpl?: string; title?: string; ok?: string; max: number };
export type LifeData = {
  goal: Goal;
  title: string;
  /** YYYY-MM-DD */
  start: string;
  end: string;
  /** haftalik bo'sh vaqt, daqiqa */
  minutes: number;
  /** qulay kunlar: 1 — dushanba … 7 — yakshanba */
  days: number[];
  steps: LifeStep[];
  weekly: LifeWeekly[];
  /** xodim yuborgan yo'l xaritasidan ochilgan reja: bosqich nomlari (lib/roadmap.ts) */
  road?: string[];
};
export type LifeState = 'active' | 'paused' | 'archived';
export type LifePlan = LifeData & { id: string; v: number; state: LifeState; remind: boolean };
export type LifeShort = {
  id: string;
  v: number;
  goal: Goal;
  title: string;
  start: string;
  end: string;
  done: number;
  total: number;
};
export type LifeLinks = Partial<Record<LinkKey, string>>;
export type LifeView = {
  today: string;
  plans: LifePlan[];
  archive: LifeShort[];
  links: LifeLinks;
};
/** «Bugun», kabinet va bosh sahifa uchun. */
export type LifeNext = {
  plan: string;
  goal: Goal;
  name: string;
  tpl?: string;
  title?: string;
  minutes: number;
  /** necha kundan keyin (bugun — 0); yo'q — shu hafta ichida */
  days?: number;
};
export type LifeMine = {
  n: number;
  paused: number;
  next?: LifeNext;
  week?: { done: number; total: number };
};

const ms = (day: string) => Date.parse(day + 'T00:00:00Z');
export const addDays = (day: string, n: number) =>
  new Date(ms(day) + n * DAY).toISOString().slice(0, 10);
export const between = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY);
export const goodDay = (d: string) =>
  /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(ms(d)) && addDays(d, 0) === d;
/** 1 — dushanba … 7 — yakshanba */
export const weekday = (day: string) => new Date(ms(day)).getUTCDay() || 7;
/** Reja necha hafta davom etadi (oxirgi kun ham kiradi). */
export const weeksOf = (p: Pick<LifeData, 'start' | 'end'>) =>
  Math.max(1, Math.floor(between(p.start, p.end) / 7) + 1);
export const weekAt = (p: Pick<LifeData, 'start'>, today: string) =>
  Math.max(0, Math.floor(between(p.start, today) / 7));
/** Qisqa rejaga birinchi bosqich yetadi. */
export const stagesFor = (weeks: number) => (weeks < 3 ? 1 : weeks < 6 ? 2 : weeks < 10 ? 3 : 4);
const stageStart = (k: number, weeks: number, n: number) => Math.floor((k * weeks) / n);
export function stageAt(week: number, weeks: number, n: number) {
  for (let k = n - 1; k > 0; k--) if (week >= stageStart(k, weeks, n)) return k;
  return 0;
}
export const doneMinutes = (x: LifeStep) => (x.done || []).reduce((a, p) => a + p.m, 0);
const isDone = (x: LifeStep) => doneMinutes(x) >= x.minutes;
/** Yo'l qadamlari (haftalik mashg'ulot nusxalarisiz). */
export const path = (p: Pick<LifeData, 'steps'>) => p.steps.filter((x) => !x.rep);
export const stepOf = (tpl?: string): (Step & { max?: number }) | undefined => {
  if (tpl === REVIEW.tpl) return REVIEW;
  const m = /^([a-z]+)-(\d)-(\d|w)$/.exec(tpl || '');
  const g = m && TEMPLATES[m[1] as Goal]?.[Number(m[2]) - 1];
  return !g ? undefined : m[3] === 'w' ? g.weekly : g.steps[Number(m[3]) - 1];
};

/** Bosqichlarni muddatga yoyadi: qadamlar bosqich ichida teng oraliqda. Bajarilgan va surilganiga tegmaydi. */
function spread(d: LifeData): LifeData {
  const weeks = weeksOf(d);
  const n = d.weekly.length;
  const steps = d.steps.map((x) => {
    if (x.rep || x.moved || !x.tpl || x.done?.length) return x;
    const size = stageStart(x.stage + 1, weeks, n) - stageStart(x.stage, weeks, n);
    const own = d.steps.filter((y) => !y.rep && y.tpl && y.stage === x.stage);
    const from =
      stageStart(x.stage, weeks, n) + Math.floor((own.indexOf(x) * size) / Math.max(1, own.length));
    return { ...x, from };
  });
  return { ...d, steps };
}
const stageSteps = (goal: Goal, k: number): LifeStep[] =>
  TEMPLATES[goal][k].steps.map((x, i) => ({
    id: `${k + 1}${'abc'[i]}`,
    stage: k,
    tpl: `${goal}-${k + 1}-${i + 1}`,
    minutes: x.minutes,
    from: 0,
  }));
const stageWeekly = (goal: Goal, k: number): LifeWeekly => ({
  stage: k,
  tpl: `${goal}-${k + 1}-w`,
  max: TEMPLATES[goal][k].weekly.max,
});
export type LifeSetup = Pick<LifeData, 'goal' | 'title' | 'start' | 'end' | 'minutes' | 'days'>;
export function newPlan(x: LifeSetup): LifeData {
  const n = Array.from({ length: stagesFor(weeksOf(x)) }, (_, k) => k);
  return spread({
    ...x,
    days: [...new Set(x.days)].sort(),
    steps: n.flatMap((k) => stageSteps(x.goal, k)),
    weekly: n.map((k) => stageWeekly(x.goal, k)),
  });
}
/** Vaqt, kunlar yoki muddat o'zgardi. Bajarilgani saqlanadi; muddat uzaysa yetishmagan bosqichlar qo'shiladi,
    qisqarsa hech narsa o'chirilmaydi (sig'magani muddatdan keyin ko'rinadi). */
export function retune(
  d: LifeData,
  x: Pick<LifeData, 'title' | 'end' | 'minutes' | 'days'>,
): LifeData {
  const next = { ...d, ...x, days: [...new Set(x.days)].sort() };
  const steps = [...d.steps];
  const weekly = [...d.weekly];
  // yo'l xaritasiga tayyor shablon bosqichlari aralashmaydi
  for (let k = weekly.length; !d.road && k < stagesFor(weeksOf(next)); k++) {
    steps.push(...stageSteps(d.goal, k));
    weekly.push(stageWeekly(d.goal, k));
  }
  return spread({ ...next, steps, weekly });
}

export type Slot = {
  /** qadam belgisi yoki haftalik mashg'ulot: «<bosqich>@<hafta>», «r@<hafta>» */
  ref: string;
  stage: number;
  tpl?: string;
  title?: string;
  ok?: string;
  minutes: number;
  /** katta ish ikki va undan ko'p haftaga bo'lingan */
  part?: number;
  done?: number;
  weekly?: true;
  date?: string;
};
export type Week = { w: number; from: string; to: string; slots: Slot[]; minutes: number };
export type Schedule = {
  cur: number;
  weeks: Week[];
  /** muddatdan necha hafta oshadi (0 — sig'adi) */
  over: number;
  /** yo'l qadamlari: bajarilgani va jami */
  done: number;
  total: number;
  /** hali boshlanmagan (boshlanish sanasi keyin) */
  soon: boolean;
};
/** Bir haftadan keyin qolib ketadigan juda mayda bo'lak qilinmaydi. */
const PIECE = 20;
export function schedule(p: LifeData, today: string): Schedule {
  const total = weeksOf(p);
  const cur = weekAt(p, today);
  const n = p.weekly.length;
  const map = new Map<number, Slot[]>();
  const put = (week: number, x: Slot) => {
    if (!map.has(week)) map.set(week, []);
    map.get(week)!.push(x);
  };
  const text = (x: Pick<LifeWeekly, 'stage' | 'tpl' | 'title' | 'ok'>) => ({
    stage: x.stage,
    ...(x.tpl ? { tpl: x.tpl } : {}),
    ...(x.title ? { title: x.title } : {}),
    ...(x.ok ? { ok: x.ok } : {}),
  });
  for (const x of p.steps)
    (x.done || []).forEach((d, i) =>
      put(d.w, {
        ref: x.id,
        ...text(x),
        minutes: d.m,
        done: d.at,
        ...(x.rep ? { weekly: true as const } : {}),
        ...(!x.rep && (x.done!.length > 1 || !isDone(x)) ? { part: i + 1 } : {}),
      }),
    );
  const left = path(p)
    .filter((x) => !isDone(x))
    .map((x) => ({ x, rest: x.minutes - doneMinutes(x), part: x.done?.length || 0 }));
  const taken = new Set(p.steps.flatMap((x) => (x.rep ? [x.rep] : [])));
  let last = -1;
  for (let week = cur; week < total || left.length; week++) {
    if (week > total + 1000) break;
    const slots = map.get(week) || [];
    let used = slots.reduce((a, x) => a + x.minutes, 0);
    let count = slots.length;
    for (let i = 0; i < left.length && count < LIFE.perWeek;) {
      const t = left[i];
      if (t.x.from > week) {
        i++;
        continue;
      }
      const room = p.minutes - used;
      const whole = t.rest <= room;
      const cut = room >= PIECE && (room >= p.minutes / 2 || t.rest > p.minutes);
      if (!whole && !cut) break;
      // qoladigan bo'lak juda mayda bo'lib qolmasin
      const m = whole ? t.rest : Math.max(PIECE / 2, Math.min(room, t.rest - PIECE / 2));
      t.rest -= m;
      t.part++;
      put(week, {
        ref: t.x.id,
        ...text(t.x),
        minutes: m,
        ...(t.rest > 0 || t.part > 1 ? { part: t.part } : {}),
      });
      used += m;
      count++;
      last = week;
      if (t.rest > 0) break;
      left.splice(i, 1);
    }
    if (week >= total || total < 3) continue;
    const fill = (rep: string, x: Omit<LifeWeekly, 'max'>, max: number) => {
      const m = Math.floor(Math.min(max, p.minutes - used) / 5) * 5;
      if (taken.has(rep) || count >= LIFE.perWeek || m < 15) return;
      put(week, { ref: rep, ...text(x), minutes: m, weekly: true });
      used += m;
      count++;
    };
    const stage = stageAt(week, total, n);
    if (total >= 8 && week % 4 === 3) fill('r@' + week, { stage, tpl: REVIEW.tpl }, REVIEW.minutes);
    const r = p.weekly[stage];
    if (r?.max) fill(stage + '@' + week, r, r.max);
  }
  const weeks = [...map.keys()]
    .sort((a, b) => a - b)
    .map((k): Week => {
      const from = addDays(p.start, k * 7);
      const slots = map.get(k)!;
      const free = Array.from({ length: 7 }, (_, i) => addDays(from, i)).filter(
        (d) => p.days.includes(weekday(d)) && d >= today,
      );
      const todo = slots.filter((x) => !x.done);
      todo.forEach((x, i) => {
        const date = free[Math.floor((i * free.length) / todo.length)];
        if (date) x.date = date;
      });
      return {
        w: k,
        from,
        to: addDays(from, 6),
        slots,
        minutes: slots.reduce((a, x) => a + x.minutes, 0),
      };
    });
  const steps = path(p);
  return {
    cur,
    weeks,
    over: Math.max(0, last - total + 1),
    done: steps.filter(isDone).length,
    total: steps.length,
    soon: today < p.start,
  };
}
export const thisWeek = (x: Schedule) => x.weeks.find((k) => k.w === x.cur);
/** Eng yaqin qadam: joriy haftaning birinchi bajarilmagani. */
export function nextSlot(p: LifePlan, today: string): Slot | null {
  if (p.state !== 'active' || today < p.start) return null;
  return thisWeek(schedule(p, today))?.slots.find((x) => !x.done) || null;
}
export function lifeMine(plans: LifePlan[], today: string): LifeMine {
  const live = plans.filter((p) => p.state === 'active');
  const next = live
    .flatMap((p) => {
      const x = nextSlot(p, today);
      return x ? [{ p, x }] : [];
    })
    .sort((a, b) => (a.x.date || '9').localeCompare(b.x.date || '9'))[0];
  const week = live
    .filter((p) => today >= p.start)
    .flatMap((p) => thisWeek(schedule(p, today))?.slots || []);
  return {
    n: plans.length,
    paused: plans.filter((p) => p.state === 'paused').length,
    ...(next
      ? {
          next: {
            plan: next.p.id,
            goal: next.p.goal,
            name: next.p.title,
            ...(next.x.tpl ? { tpl: next.x.tpl } : {}),
            ...(next.x.title ? { title: next.x.title } : {}),
            minutes: next.x.minutes,
            ...(next.x.date ? { days: between(today, next.x.date) } : {}),
          },
        }
      : {}),
    ...(week.length
      ? { week: { done: week.filter((x) => x.done).length, total: week.length } }
      : {}),
  };
}
export const shortOf = (p: LifePlan): LifeShort => {
  const all = path(p);
  return {
    id: p.id,
    v: p.v,
    goal: p.goal,
    title: p.title,
    start: p.start,
    end: p.end,
    done: all.filter(isDone).length,
    total: all.length,
  };
};

/* ---------- ✏️ amallar: yangi nusxa qaytaradi, noto'g'ri belgi — null ---------- */
const WEEKLY = /^(\d|r)@(\d{1,3})$/;
/** Haftalik mashg'ulotning shu haftadagi nusxasini yozuvga aylantiradi. */
function keep(d: LifeData, ref: string, id: string): LifeStep | null {
  const m = WEEKLY.exec(ref);
  const src = m && (m[1] === 'r' ? { stage: 0, tpl: REVIEW.tpl } : d.weekly[Number(m[1])]);
  if (!m || !src || d.steps.some((x) => x.rep === ref)) return null;
  const { stage, tpl, title, ok } = src as LifeWeekly;
  return {
    id,
    stage,
    ...(tpl ? { tpl } : {}),
    ...(title ? { title } : {}),
    ...(ok ? { ok } : {}),
    minutes: 0,
    from: Number(m[2]),
    rep: ref,
  };
}
export function markDone(
  d: LifeData,
  ref: string,
  id: string,
  today: string,
  at: number,
): LifeData | null {
  const plan = schedule(d, today);
  const slot = plan.weeks.flatMap((k) => k.slots).find((x) => x.ref === ref && !x.done);
  if (!slot) return null;
  const part: Part = { at, w: plan.cur, m: slot.minutes };
  if (slot.weekly) {
    // kelgusi haftaning mashg'uloti oldindan yopilmaydi
    if (!ref.endsWith('@' + plan.cur)) return null;
    const x = keep(d, ref, id);
    return x && { ...d, steps: [...d.steps, { ...x, minutes: part.m, done: [part] }] };
  }
  return {
    ...d,
    steps: d.steps.map((x) => (x.id === ref ? { ...x, done: [...(x.done || []), part] } : x)),
  };
}
export function undo(d: LifeData, id: string): LifeData | null {
  const x = d.steps.find((k) => k.id === id);
  if (!x?.done?.length) return null;
  if (x.rep) return { ...d, steps: d.steps.filter((k) => k !== x) };
  const done = x.done.slice(0, -1);
  const { done: _, ...rest } = x;
  void _;
  return {
    ...d,
    steps: d.steps.map((k) => (k === x ? { ...rest, ...(done.length ? { done } : {}) } : k)),
  };
}
/** Keyingi haftaga surish; haftalik mashg'ulot shu hafta o'tkazib yuboriladi. */
export function later(d: LifeData, ref: string, id: string, today: string): LifeData | null {
  const next = weekAt(d, today) + 1;
  if (WEEKLY.test(ref)) {
    const x = keep(d, ref, id);
    return x && { ...d, steps: [...d.steps, { ...x, skip: true }] };
  }
  const x = d.steps.find((k) => k.id === ref && !k.rep && !isDone(k));
  return (
    (x && {
      ...d,
      steps: d.steps.map((k) =>
        k === x ? { ...k, from: Math.max(next, k.from + 1), moved: true as const } : k,
      ),
    }) ||
    null
  );
}
export type StepText = { title: string; ok: string; minutes: number };
export function editStep(d: LifeData, ref: string, t: StepText): LifeData | null {
  const m = WEEKLY.exec(ref);
  if (m) {
    const k = Number(m[1]);
    if (!d.weekly[k]) return null;
    return {
      ...d,
      weekly: d.weekly.map((x, i) =>
        i === k ? { ...x, title: t.title, ok: t.ok, max: t.minutes } : x,
      ),
    };
  }
  const x = d.steps.find((k) => k.id === ref && !k.rep);
  // bajarilgan qismidan kam bo'lmaydi; to'liq bajarilgani o'zgarmaydi
  if (!x || isDone(x) || t.minutes <= doneMinutes(x)) return null;
  return { ...d, steps: d.steps.map((k) => (k === x ? { ...k, ...t } : k)) };
}
export function addStep(
  d: LifeData,
  t: StepText,
  now: boolean,
  id: string,
  today: string,
): LifeData {
  const cur = weekAt(d, today);
  const stage = stageAt(cur, weeksOf(d), d.weekly.length);
  const x: LifeStep = { id, stage, ...t, from: 0 };
  if (now) return { ...d, steps: [x, ...d.steps] };
  // «keyinroq» — hozirgi bosqich qadamlaridan keyin
  const at = d.steps.reduce((a, k, i) => (!k.rep && k.stage <= stage ? i + 1 : a), 0);
  return { ...d, steps: [...d.steps.slice(0, at), x, ...d.steps.slice(at)] };
}
/** Bajarilgan qadam tarixda qoladi; bajarilmagani o'chadi, haftalik mashg'ulot to'xtaydi. */
export function dropStep(d: LifeData, ref: string): LifeData | null {
  const m = WEEKLY.exec(ref);
  if (m)
    return d.weekly[Number(m[1])]?.max
      ? { ...d, weekly: d.weekly.map((x, i) => (i === Number(m[1]) ? { ...x, max: 0 } : x)) }
      : null;
  const x = d.steps.find((k) => k.id === ref && !k.rep);
  if (!x || isDone(x)) return null;
  const spent = doneMinutes(x);
  return {
    ...d,
    steps: spent
      ? d.steps.map((k) => (k === x ? { ...k, minutes: spent } : k))
      : d.steps.filter((k) => k !== x),
  };
}
