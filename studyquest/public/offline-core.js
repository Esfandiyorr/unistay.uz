/* 📥 24: internetsiz dars — telefondagi ombor va navbat. Bitta mantiq ikki joyda: sayt (components/offline/*) va
   internetsiz sahifa (public/offline.html). Hech qanday umumiy kesh ishlatilmaydi: hammasi shu brauzerning IndexedDB
   omborida, har yozuv hisob belgisi (user) bilan. Bu yerda ball hisoblanmaydi va to'g'ri javob saqlanmaydi.
     meta  — hozirgi hisob, qurilma belgisi, matnlar, ko'rinish, oxirgi joylar, tugallanmagan mashq
     packs — tayyor nusxalar (kalit: hisob|dars) va yarim yuklanganlari (`next`)
     items — bo'laklar (kalit: hisob|dars|versiya|bo'lak)
     ops   — navbat: har amalning o'zgarmas belgisi bor, server uni bir marta hisoblaydi */
const NAME = 'unistay-offline';
const API = '/api/offline';
const KEEP_DONE = 20;
let opening = null;

const wrap = (r) =>
  new Promise((yes, no) => {
    r.onsuccess = () => yes(r.result);
    r.onerror = () => no(r.error);
  });
function db() {
  opening ||= new Promise((yes, no) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('meta');
      d.createObjectStore('packs', { keyPath: 'key' });
      d.createObjectStore('items');
      d.createObjectStore('ops', { keyPath: 'id' });
    };
    r.onsuccess = () => {
      r.result.onversionchange = () => {
        r.result.close();
        opening = null;
      };
      r.result.onclose = () => (opening = null);
      yes(r.result);
    };
    r.onerror = () => no(r.error);
  }).catch((e) => {
    opening = null;
    throw e;
  });
  return opening;
}
/** Bitta tranzaksiya: hammasi yoziladi yoki hech narsa. */
async function tx(stores, mode, fn) {
  const t = (await db()).transaction(stores, mode);
  const end = new Promise((yes, no) => {
    t.oncomplete = () => yes();
    t.onabort = () => no(t.error || new Error('abort'));
    t.onerror = () => {};
  });
  let out;
  try {
    out = await fn(...stores.map((s) => t.objectStore(s)));
  } catch (e) {
    try {
      t.abort();
    } catch {}
    await end.catch(() => {});
    throw t.error || e;
  }
  await end;
  return out;
}
export const supported = () =>
  typeof indexedDB !== 'undefined' && !!(globalThis.crypto && crypto.subtle);
export const getMeta = (key) => tx(['meta'], 'readonly', (m) => wrap(m.get(key)));
export const setMeta = (key, value) =>
  tx(['meta'], 'readwrite', (m) => wrap(value === undefined ? m.delete(key) : m.put(value, key)));

const rnd = (n) =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => (x % 36).toString(36)).join('');
async function device() {
  return tx(['meta'], 'readwrite', async (m) => {
    const old = await wrap(m.get('device'));
    if (old) return old;
    const id = rnd(16);
    await wrap(m.put(id, 'device'));
    return id;
  });
}
const listeners = new Set();
let channel = null;
/** Ombor o'zgarganda (boshqa oynada ham) xabar beradi. */
export function onChange(fn) {
  if (!channel && typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(NAME);
    channel.onmessage = () => listeners.forEach((f) => f());
  }
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function changed() {
  listeners.forEach((f) => f());
  channel?.postMessage(1);
}

/* ---------- hisob ---------- */

const keyOf = (user, lesson) => user + '|' + lesson;
/** Kirgan hisob. Oldingi hisobning nusxalari o'chadi; uning yuborilmagan ishi qoladi, lekin unga faqat o'zi qayta
    kirganda ko'rinadi va faqat o'z nomidan yuboriladi. */
export async function setOwner(user) {
  const was = await getMeta('owner');
  if (was !== user) await setMeta('owner', user || undefined);
  const others = (await allPacks()).filter((p) => p.user !== user);
  for (const p of others) await removePack(p.user, p.lesson, true);
  if (was !== user || others.length) changed();
}
export const getOwner = () => getMeta('owner');
const allPacks = () => tx(['packs'], 'readonly', (p) => wrap(p.getAll()));
export async function packsOf(user) {
  if (!user) return [];
  const list = (await allPacks()).filter((p) => p.user === user);
  return list.sort((a, b) => a.course.localeCompare(b.course) || a.topic - b.topic || a.at - b.at);
}
export async function wipe(user) {
  for (const p of await allPacks())
    if (!user || p.user === user) await removePack(p.user, p.lesson, true);
  changed();
}

/* ---------- nusxa ---------- */

const range = (prefix) => IDBKeyRange.bound(prefix, prefix + '\uffff');
export async function removePack(user, lesson, quiet = false) {
  const key = keyOf(user, lesson);
  await tx(['packs', 'items', 'meta'], 'readwrite', async (p, i, m) => {
    await wrap(p.delete(key));
    await wrap(i.delete(range(key + '|')));
    await wrap(m.delete('draft|' + key));
    await wrap(m.delete('here|' + key));
  });
  if (!quiet) changed();
}
const hex = async (buf) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('');
export class OfflineError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}
async function ask(url, init) {
  let r;
  try {
    r = await fetch(url, { cache: 'no-store', credentials: 'same-origin', ...init });
  } catch {
    throw new OfflineError('NET');
  }
  if (r.ok) return r;
  const v = await r.json().catch(() => null);
  throw new OfflineError(
    v?.code || (r.status === 401 ? 'LOGIN' : r.status >= 500 ? 'NET' : 'HTTP' + r.status),
    v?.error,
  );
}
export const manifest = async (lesson) =>
  (await ask(API + '?lesson=' + encodeURIComponent(lesson))).json();
export const home = async (have = []) =>
  (await ask(API + '?have=' + have.map(encodeURIComponent).join(','))).json();
export const wanted = (m, parts) => m.items.filter((x) => parts.includes(x.part));
export const sizeOf = (list) => list.reduce((n, x) => n + x.bytes, 0);
const full = (e) => e?.name === 'QuotaExceededError' || /quota/i.test(e?.message || '');

/** Darsni saqlash yoki yangilash. Uzilsa — olingan bo'laklar qoladi va keyingi safar shundan davom etadi. Yangi
    versiya to'liq kelmaguncha eski nusxa ishlayveradi; joy yetmasa faqat yarim yangisi o'chadi. */
export async function savePack(user, lesson, parts, onProgress = () => {}, signal) {
  if (!parts.includes('text')) parts = ['text', ...parts];
  const key = keyOf(user, lesson);
  for (let turn = 0; ; turn++) {
    const m = await manifest(lesson);
    const list = wanted(m, parts),
      total = sizeOf(list);
    const old = await tx(['packs'], 'readonly', (p) => wrap(p.get(key)));
    const prefix = key + '|' + m.ver + '|';
    const have = new Set(
      (await tx(['items'], 'readonly', (i) => wrap(i.getAllKeys(range(prefix))))).map((k) =>
        k.slice(prefix.length),
      ),
    );
    const left = list.filter((x) => !have.has(x.id));
    const drop = async () => {
      // yarim yangisi o'chadi, ishlab turgan nusxaning bo'laklari joyida
      await tx(['packs', 'items'], 'readwrite', async (p, i) => {
        const now = await wrap(p.get(key));
        const keep = now?.ver === m.ver ? new Set((now.items || []).map((x) => x.id)) : new Set();
        for (const x of list) if (!keep.has(x.id)) await wrap(i.delete(prefix + x.id));
        if (now?.ver) await wrap(p.put({ ...now, next: undefined }));
        else await wrap(p.delete(key));
      });
      changed();
    };
    const room = await navigator.storage?.estimate?.().catch(() => null);
    if (room?.quota && room.quota - room.usage < sizeOf(left) * 1.2) {
      await drop();
      throw new OfflineError('FULL');
    }
    try {
      await tx(['packs'], 'readwrite', async (p) => {
        const now = await wrap(p.get(key));
        await wrap(
          p.put({
            ...(now || {
              key,
              user,
              lesson,
              title: m.title,
              course: m.course,
              courseTitle: m.courseTitle,
              topic: m.topic,
              at: Date.now(),
            }),
            next: { ver: m.ver, n: m.n, parts, total, got: total - sizeOf(left) },
          }),
        );
      });
      let got = total - sizeOf(left);
      onProgress(got, total);
      for (const x of left) {
        if (signal?.aborted) throw new OfflineError('STOP');
        const r = await ask(
          `${API}?lesson=${encodeURIComponent(lesson)}&ver=${m.ver}&item=${x.id}`,
          { signal },
        ).catch((e) => {
          throw signal?.aborted ? new OfflineError('STOP') : e;
        });
        const buf = await r.arrayBuffer().catch(() => {
          throw new OfflineError('NET');
        });
        if (buf.byteLength !== x.bytes || (await hex(buf)) !== x.hash)
          throw new OfflineError('NET');
        got += x.bytes;
        await tx(['items', 'packs'], 'readwrite', async (i, p) => {
          await wrap(i.put({ type: x.type, buf }, prefix + x.id));
          const now = await wrap(p.get(key));
          // boshqa oynada olib tashlangan bo'lsa — qayta paydo bo'lmasin
          if (!now?.next) throw new OfflineError('STOP');
          await wrap(p.put({ ...now, next: { ...now.next, got } }));
        });
        onProgress(got, total);
      }
      await tx(['packs', 'items', 'meta'], 'readwrite', async (p, i, meta) => {
        const owner = await wrap(meta.get('owner'));
        if (owner !== user) throw new OfflineError('STOP');
        await wrap(
          p.put({
            key,
            user,
            lesson,
            title: m.title,
            course: m.course,
            courseTitle: m.courseTitle,
            topic: m.topic,
            ver: m.ver,
            n: m.n,
            verAt: m.at,
            at: Date.now(),
            slides: m.slides,
            qv: m.qv,
            questions: parts.includes('quiz') ? m.questions : 0,
            parts,
            bytes: total,
            items: list.map(({ id, part, type }) => ({ id, part, type })),
          }),
        );
        // eski versiya va endi tanlanmagan bo'laklar
        const names = new Set(list.map((x) => prefix + x.id));
        for (const k of await wrap(i.getAllKeys(range(key + '|'))))
          if (!names.has(k)) await wrap(i.delete(k));
      });
      navigator.storage?.persist?.().catch(() => {});
      changed();
      return { ver: m.ver, n: m.n, updated: !!old?.ver && old.ver !== m.ver };
    } catch (e) {
      if (full(e)) {
        await drop();
        throw new OfflineError('FULL');
      }
      // yuklash paytida dars yangilandi: yangi ro'yxat bilan bir marta qaytadan
      if (e.code === 'STALE' && turn < 2) continue;
      if (e.code === 'ONLINE') await removePack(user, lesson);
      changed();
      throw e;
    }
  }
}
export async function readPack(user, lesson) {
  const key = keyOf(user, lesson);
  const pack = await tx(['packs'], 'readonly', (p) => wrap(p.get(key)));
  if (!pack?.ver) return null;
  const files = await tx(['items'], 'readonly', (i) =>
    Promise.all(pack.items.map((x) => wrap(i.get(key + '|' + pack.ver + '|' + x.id)))),
  );
  const json = (f) => JSON.parse(new TextDecoder().decode(f.buf));
  const slides = [],
    pics = {};
  let quiz = [];
  pack.items.forEach((x, n) => {
    const f = files[n];
    if (!f) return;
    if (x.part === 'text') slides.push(...json(f));
    else if (x.part === 'quiz') quiz = json(f);
    else pics[x.id] = new Blob([f.buf], { type: f.type });
  });
  return { pack, slides, pics, quiz };
}

/* ---------- navbat ---------- */

const allOps = () => tx(['ops'], 'readonly', (o) => wrap(o.getAll()));
export const opsOf = async (user) =>
  user ? (await allOps()).filter((o) => o.user === user).sort((a, b) => a.seq - b.seq) : [];
export const waiting = (list) => list.filter((o) => o.state === 'saved' || o.state === 'sending');
/** Chiqishdan oldin ko'rsatiladigan ish: yuborilmagan mashqlar, o'qish belgilari va tugallanmagan mashqlar. */
export async function unsent(user) {
  const list = waiting(await opsOf(user));
  let drafts = 0;
  for (const p of await packsOf(user))
    if (Object.keys((await getMeta('draft|' + p.key))?.picks || {}).length) drafts++;
  const tests = list.filter((o) => o.kind === 'test').length;
  return { tests, marks: list.length - tests, drafts };
}
/** Qo'shish: tartib raqami shu tranzaksiyaning o'zida olinadi. `same` — hali yuborilmagan shunday amal o'rniga. */
async function push(op, same) {
  await tx(['ops', 'meta'], 'readwrite', async (o, m) => {
    const seq = ((await wrap(m.get('seq'))) || 0) + 1;
    await wrap(m.put(seq, 'seq'));
    let old = null;
    if (same)
      for (const x of await wrap(o.getAll()))
        if (
          x.state === 'saved' &&
          !x.tries &&
          x.user === op.user &&
          x.kind === op.kind &&
          same(x)
        ) {
          old = x;
          await wrap(o.delete(x.id));
        }
    const slides = op.slides && [...new Set([...(old?.slides || []), ...op.slides])];
    await wrap(
      o.put({
        id: rnd(24),
        at: Date.now(),
        ...op,
        ...(slides ? { slides } : {}),
        seq,
        state: 'saved',
      }),
    );
  });
  changed();
}
/** Oxirgi joy va ko'rilgan slayd. Internetsiz sahifada slayd almashganda chaqiriladi. */
export async function notePlace(pack, slide) {
  const places = (await getMeta('places|' + pack.user)) || {};
  const { user, course, lesson, ver } = pack;
  await push(
    { user, kind: 'place', lesson, course, ver, slide, base: places[course]?.at || 0 },
    (x) => x.course === course,
  );
  await setMeta('here|' + keyOf(user, lesson), slide);
}
export const noteSeen = (pack, slides) =>
  push(
    { user: pack.user, kind: 'seen', lesson: pack.lesson, ver: pack.ver, slides },
    (x) => x.lesson === pack.lesson && x.ver === pack.ver,
  );
export async function startSlide(pack) {
  const mine = await getMeta('here|' + keyOf(pack.user, pack.lesson));
  const p = ((await getMeta('places|' + pack.user)) || {})[pack.course];
  const pending = waiting(await opsOf(pack.user)).some(
    (o) => o.kind === 'place' && o.lesson === pack.lesson,
  );
  const at = pending ? mine : p?.lesson === pack.lesson ? p.slide : mine;
  return Math.max(0, Math.min(at || 0, pack.slides - 1));
}
/** Mashq qoralamasi: belgisi boshlanganda beriladi va yuborilgunicha o'zgarmaydi. */
export async function draftOf(pack) {
  const name = 'draft|' + pack.key;
  const old = await getMeta(name);
  if (old && old.qv === pack.qv) return old;
  const done = (await opsOf(pack.user)).filter(
    (o) => o.kind === 'test' && o.lesson === pack.lesson,
  );
  const d = {
    id: rnd(24),
    qv: pack.qv,
    ver: pack.ver,
    attempt: Math.max(0, ...done.map((o) => o.attempt)) + 1,
    picks: {},
  };
  await setMeta(name, d);
  return d;
}
export const saveDraft = (pack, d) => setMeta('draft|' + pack.key, d);
export async function finishTest(pack, d) {
  await tx(['ops', 'meta'], 'readwrite', async (o, m) => {
    if (!(await wrap(o.get(d.id)))) {
      const seq = ((await wrap(m.get('seq'))) || 0) + 1;
      await wrap(m.put(seq, 'seq'));
      await wrap(
        o.put({
          id: d.id,
          user: pack.user,
          kind: 'test',
          lesson: pack.lesson,
          title: pack.title,
          ver: d.ver,
          qv: d.qv,
          attempt: d.attempt,
          picks: d.picks,
          total: pack.questions,
          at: Date.now(),
          seq,
          state: 'saved',
        }),
      );
    }
    await wrap(m.delete('draft|' + pack.key));
  });
  changed();
}
export async function dropOp(user, id) {
  await tx(['ops'], 'readwrite', async (o) => {
    const x = await wrap(o.get(id));
    if (x?.user === user && (x.state === 'review' || x.state === 'accepted'))
      await wrap(o.delete(id));
  });
  changed();
}
const wire = ({ id, seq, kind, lesson, ver, ...o }) => ({
  id,
  seq,
  kind,
  lesson,
  ver,
  ...(kind === 'test'
    ? { attempt: o.attempt, qv: o.qv, picks: o.picks }
    : kind === 'seen'
      ? { slides: o.slides }
      : { slide: o.slide, base: o.base }),
});
let running = null;
/** Navbatni yuborish: avtomatik ham, tugma bilan ham shu. Tasdiq kelmasa amal navbatda qoladi va o'sha belgi bilan
    qayta ketadi — serverda natija bitta. */
export function sync(user) {
  running ||= locked(() => run(user)).finally(() => (running = null));
  return running;
}
const locked = (fn) =>
  globalThis.navigator?.locks ? navigator.locks.request(NAME + '-sync', fn) : fn();
async function run(user) {
  if (!user || (await getOwner()) !== user) return { sent: 0, left: 0 };
  let sent = 0;
  for (;;) {
    const list = waiting(await opsOf(user)).slice(0, 25);
    if (!list.length) break;
    await mark(list, (o) => ({ ...o, state: 'sending', tries: (o.tries || 0) + 1 }));
    changed();
    let v;
    try {
      const r = await ask(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'sync', user, device: await device(), ops: list.map(wire) }),
      });
      v = await r.json();
    } catch (e) {
      await mark(list, (o) => ({ ...o, state: 'saved' }));
      changed();
      throw e.code ? e : new OfflineError('NET');
    }
    const by = new Map(v.results.map((x) => [x.id, x]));
    await setMeta('places|' + user, v.places);
    await mark(list, (o) => {
      const r = by.get(o.id);
      if (!r) return { ...o, state: 'saved' };
      // joy va slaydlar qabul qilingach kerak emas; mashq natijasi ko'rinib turadi
      if (o.kind !== 'test') return null;
      const { id: _id, state, ...result } = r;
      return { ...o, state, result, doneAt: Date.now() };
    });
    sent += v.results.length;
    // server hech birini javobsiz qoldirmaydi; baribir cheksiz aylanmasin
    if (!v.results.length) break;
  }
  const all = await opsOf(user);
  const old = all.filter((o) => o.state === 'accepted').slice(0, -KEEP_DONE);
  if (old.length)
    await tx(['ops'], 'readwrite', (o) => Promise.all(old.map((x) => wrap(o.delete(x.id)))));
  changed();
  return { sent, left: waiting(all).length };
}
/** Faqat hali navbatda turgan amallar o'zgaradi; yuborilayotganda qo'shilgan yangi yozuvga tegilmaydi. */
const mark = (list, fn) =>
  tx(['ops'], 'readwrite', async (o) => {
    for (const x of list) {
      const now = await wrap(o.get(x.id));
      if (!now) continue;
      const next = fn(now);
      await wrap(next ? o.put(next) : o.delete(x.id));
    }
  });

/** Internet qaytganda: ruxsat va versiyalar qayta tekshiriladi, yopilgan darslar telefondan o'chadi. */
export async function refresh(user) {
  const mine = await packsOf(user);
  const v = await home(mine.map((p) => p.lesson));
  if (v.user !== user) return v;
  await setMeta('places|' + user, v.places);
  for (const p of mine) {
    const s = v.packs[p.lesson];
    if (s && !s.ok) await removePack(user, p.lesson, true);
    else if (s && p.ver && (p.fresh || p.ver) !== s.ver)
      await tx(['packs'], 'readwrite', async (o) => {
        const now = await wrap(o.get(p.key));
        if (now) await wrap(o.put({ ...now, fresh: s.ver }));
      });
  }
  changed();
  return v;
}
