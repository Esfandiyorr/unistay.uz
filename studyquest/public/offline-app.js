/* 📥 24: internetsiz sahifa — telefonga saqlangan darslar, mashq va navbat. Internet yo'qligida service worker shu
   sahifani ochadi; internet borida ham «Internetsiz ochish» shu yerga olib keladi. Matnlar «Dizayn va kontent»dan:
   sayt ularni har kirganda uch tilda telefonga yozib qo'yadi (lib/offline-text.ts). HTML bajarilmaydi — hamma matn
   textContent orqali chiqadi. */
import * as core from '/offline-core.js';

const app = document.getElementById('app');
const state = { user: '', W: null, note: '', urls: [], next: [] };

const fill = (s, v = {}) =>
  String(s ?? '').replace(/\{(\w+)\}/g, (all, k) => (k in v ? String(v[k]) : all));
const w = (key, vars) => fill(state.W[key], vars);
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k === 'on') for (const [e, f] of Object.entries(v)) n.addEventListener(e, f);
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter((x) => x || x === 0));
  return n;
}
const button = (text, click, main) =>
  el('button', { type: 'button', class: main ? 'of-main' : undefined, text, on: { click } });
const link = (text, href, main) =>
  el('a', { class: 'of-btn' + (main ? ' of-main' : ''), href, text });
const small = (text) => el('p', { class: 'of-small', text });
const size = (n) =>
  n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const day = (at) =>
  at
    ? new Intl.DateTimeFormat('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(at)
    : '';

/* ---------- oddiy yozuv → sahifa (components/courses/parts.tsx RichText bilan bir xil qoida, + jadval) ---------- */
function inline(text) {
  return text
    .split(/(\*\*[^*\n]+\*\*)/g)
    .filter(Boolean)
    .map((x) => (/^\*\*[^*\n]+\*\*$/.test(x) ? el('b', { text: x.slice(2, -2) }) : x));
}
function rich(text, skip) {
  const out = [];
  let list = null,
    rows = null,
    lines = [];
  const flush = () => {
    if (lines.length)
      out.push(
        el(
          'p',
          {},
          lines.flatMap((l, i) => (i ? [el('br'), ...inline(l)] : inline(l))),
        ),
      );
    if (list)
      out.push(
        el(
          list.kind,
          {},
          list.rows.map((r) => el('li', {}, inline(r))),
        ),
      );
    if (rows)
      out.push(
        el(
          'div',
          { class: 'of-table', tabindex: '0' },
          el(
            'table',
            {},
            rows.map((r, i) =>
              el(
                'tr',
                {},
                r.map((c) => el(i || rows.length < 2 ? 'td' : 'th', {}, inline(c))),
              ),
            ),
          ),
        ),
      );
    lines = [];
    list = rows = null;
  };
  for (const raw of String(text || '').split('\n')) {
    const l = raw.trimEnd(),
      item = /^\s*(?:([-•*])|\d{1,3}[.)])\s+(.*)$/.exec(l);
    if (!l.trim()) flush();
    else if (/^#{1,3}\s/.test(l)) {
      flush();
      const t = l.replace(/^#+\s+/, '');
      if (t !== skip) out.push(el('h3', {}, inline(t)));
    } else if (/^\|.*\|$/.test(l)) {
      if (!rows) flush();
      (rows ||= []).push(
        l
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim()),
      );
    } else if (item) {
      const kind = item[1] ? 'ul' : 'ol';
      if (lines.length || rows || (list && list.kind !== kind)) flush();
      list ||= { kind, rows: [] };
      list.rows.push(item[2]);
    } else {
      if (list || rows) flush();
      lines.push(l);
    }
  }
  flush();
  return out;
}

/* ---------- umumiy qismlar ---------- */
function show(...kids) {
  const old = state.urls;
  state.urls = state.next;
  state.next = [];
  app.replaceChildren(...kids.flat().filter(Boolean));
  old.forEach((u) => URL.revokeObjectURL(u));
  scrollTo(0, 0);
}
const picture = (blob, alt = '', cls) => {
  const src = URL.createObjectURL(blob);
  state.next.push(src);
  return el('img', { src, alt, class: cls });
};
const top = (title, back) =>
  el(
    'header',
    { class: 'of-top' },
    el('h1', { text: title }),
    el(
      'div',
      { class: 'of-row' },
      el('span', {
        class: 'of-net',
        role: 'status',
        text: navigator.onLine ? w('online') : w('noNet'),
      }),
      back
        ? link(w('back'), '#')
        : navigator.onLine
          ? link(w('toSite'), '/#telefonda')
          : button(w('retry'), () => location.reload()),
    ),
  );
const REASON = {
  late: 'whyLate',
  attempts: 'whyAttempts',
  staff: 'whyStaff',
  version: 'whyVersion',
  closed: 'whyClosed',
};
function opRow(o) {
  const r = o.result || {};
  const facts = [
    r.total !== undefined && w('right', { right: r.right, total: r.total }),
    r.added > 0 && w('added', { n: r.added }),
    REASON[r.why] && w(REASON[r.why]),
  ].filter(Boolean);
  return el(
    'li',
    { 'data-op': o.id },
    el('b', { text: o.title || o.lesson }),
    el(
      'p',
      {},
      el('span', { class: 'of-state', 'data-state': o.state, text: w(o.state) }),
      ' · ' + w('attempt', { n: o.attempt }) + ' · ' + day(o.at),
    ),
    facts.length ? small(facts.join(' ')) : null,
  );
}
async function send() {
  state.note = '';
  try {
    await core.sync(state.user);
  } catch (e) {
    state.note =
      e.code === 'LOGIN' || e.code === 'OTHER_ACCOUNT'
        ? w('login')
        : e.code === 'NET'
          ? w('stillHere')
          : e.message;
  }
  await draw();
}

/* ---------- ro'yxat ---------- */
async function listView() {
  const packs = (await core.packsOf(state.user)).filter((p) => p.ver),
    ops = await core.opsOf(state.user),
    left = core.waiting(ops),
    tests = ops.filter((o) => o.kind === 'test').reverse();
  const cards = [];
  let course = '';
  for (const p of packs) {
    if (p.course !== course) {
      course = p.course;
      cards.push(el('h2', { text: p.courseTitle, style: 'margin:20px 0 10px' }));
    }
    cards.push(
      el(
        'section',
        { class: 'of-box', 'data-lesson': p.lesson },
        el('h3', { text: w('topic', { n: p.topic }) + '. ' + p.title }),
        small(
          [w('version', { n: p.n }), w('taken', { day: day(p.at) }), size(p.bytes)].join(' · '),
        ),
        p.fresh && p.fresh !== p.ver ? small(w('newVersion')) : null,
        el(
          'div',
          { class: 'of-row' },
          link(w('read'), '#dars/' + p.lesson, true),
          p.questions ? link(w('exercise'), '#mashq/' + p.lesson) : null,
        ),
      ),
    );
  }
  show(
    top(w('title')),
    left.length || state.note
      ? el(
          'section',
          { class: 'of-box' },
          el('b', { text: left.length ? w('unsent', { n: left.length }) : w('allSent') }),
          state.note ? el('p', { role: 'alert', text: state.note }) : small(w('autoSend')),
          left.length ? el('div', { class: 'of-row' }, button(w('send'), send, true)) : null,
        )
      : null,
    packs.length ? cards : el('section', { class: 'of-box' }, el('p', { text: w('empty') })),
    tests.length
      ? [
          el('h2', { text: w('works'), style: 'margin:20px 0 10px' }),
          el('ul', { class: 'of-list of-box' }, tests.map(opRow)),
        ]
      : null,
  );
}

/* ---------- dars ---------- */
let timer = 0;
async function lessonView(id, wantedSlide) {
  const v = await core.readPack(state.user, id);
  if (!v) return listView();
  const { pack, slides, pics, quiz } = v;
  const at = Math.max(
    0,
    Math.min(wantedSlide ?? (await core.startSlide(pack)), Math.max(0, slides.length - 1)),
  );
  const s = slides[at] || { title: '', body: '' };
  document.title = pack.title;
  const go = (n) => (location.hash = `dars/${id}/${n + 1}`);
  show(
    top(w('topic', { n: pack.topic }) + '. ' + pack.title, true),
    small(w('page', { n: at + 1, all: slides.length }) + ' · ' + w('version', { n: pack.n })),
    el(
      'div',
      { class: 'of-bar' },
      el('i', { style: `width:${((at + 1) / slides.length) * 100}%` }),
    ),
    el(
      'article',
      { class: 'of-text' },
      at === 0 && pics.cover ? picture(pics.cover, '', 'of-cover') : null,
      el('h2', { text: s.title }),
      s.pic && pics[s.pic] ? picture(pics[s.pic], s.title) : null,
      s.body
        ? rich(s.body, s.title)
        : el('p', { text: quiz.length ? w('pageExercise') : w('pageOnline') }),
      !s.body && quiz.length ? el('div', {}, link(w('exercise'), '#mashq/' + id, true)) : null,
    ),
    el(
      'nav',
      { class: 'of-nav' },
      el(
        'div',
        {},
        Object.assign(
          button(w('prev'), () => go(at - 1)),
          { disabled: at === 0 },
        ),
        at + 1 < slides.length
          ? button(w('next'), () => go(at + 1), true)
          : quiz.length
            ? link(w('exercise'), '#mashq/' + id, true)
            : link(w('back'), '#', true),
      ),
    ),
  );
  // slayd bir soniya ko'rilgach yoziladi: shoshib varaqlash hisoblanmaydi
  clearTimeout(timer);
  timer = setTimeout(async () => {
    await core.notePlace(pack, at);
    if (pack.qv) await core.noteSeen(pack, [at]);
  }, 1000);
}

/* ---------- mashq ---------- */
async function testView(id, no) {
  const v = await core.readPack(state.user, id);
  if (!v || !v.quiz.length) return listView();
  const { pack, quiz } = v,
    d = await core.draftOf(pack);
  const n = Math.max(0, Math.min(no ?? quiz.findIndex((q) => !(q.id in d.picks)), quiz.length));
  const i = no === undefined && n < 0 ? quiz.length : n;
  const done = Object.keys(d.picks).length;
  const go = (k) => (location.hash = `mashq/${id}/${k + 1}`);
  document.title = w('exercise') + ' · ' + pack.title;
  if (i >= quiz.length) {
    show(
      top(w('exercise'), true),
      el(
        'section',
        { class: 'of-box' },
        el('h2', { text: pack.title }),
        el('p', { text: w('answered', { n: done, all: quiz.length }) }),
        small(w('rule')),
        el(
          'div',
          { class: 'of-row' },
          button(
            w('finish'),
            async (e) => {
              e.target.disabled = true;
              await core.finishTest(pack, d);
              location.hash = '';
              if (navigator.onLine) await send();
            },
            true,
          ),
          button(w('prev'), () => go(quiz.length - 1)),
        ),
      ),
    );
    return;
  }
  const q = quiz[i];
  const next = button(w('next'), () => go(i + 1), true);
  show(
    top(w('exercise'), true),
    small(w('question', { n: i + 1, all: quiz.length }) + ' · ' + pack.title),
    el('div', { class: 'of-bar' }, el('i', { style: `width:${((i + 1) / quiz.length) * 100}%` })),
    el(
      'fieldset',
      { class: 'of-opts' },
      el('legend', { text: q.q }),
      q.a.map((a, k) =>
        el(
          'label',
          {},
          el('input', {
            type: 'radio',
            name: 'a',
            value: String(k),
            checked: d.picks[q.id] === k,
            on: {
              change: async (e) => {
                const label = e.target.parentElement;
                d.picks[q.id] = k;
                await core.saveDraft(pack, d);
                label.dataset.saved = '';
              },
            },
          }),
          el('span', { text: a }),
        ),
      ),
    ),
    el(
      'nav',
      { class: 'of-nav' },
      el(
        'div',
        {},
        Object.assign(
          button(w('prev'), () => go(i - 1)),
          { disabled: i === 0 },
        ),
        next,
      ),
    ),
  );
}

/* ---------- ishga tushirish ---------- */
function plain() {
  document.getElementById('retry')?.addEventListener('click', () => location.reload());
}
async function draw() {
  if (!state.W) return;
  clearTimeout(timer);
  const [at, id, n] = location.hash.slice(1).split('/');
  const no = Number(n) ? Number(n) - 1 : undefined;
  if (!/^(dars|lesson|mashq)$/.test(at)) document.title = w('title');
  if ((at === 'dars' || at === 'lesson') && id) return lessonView(id, no);
  if (at === 'mashq' && id) return testView(id, no);
  return listView();
}
async function boot() {
  plain();
  if (!core.supported()) return;
  const [user, texts, look] = await Promise.all([
    core.getMeta('owner'),
    core.getMeta('texts'),
    core.getMeta('look'),
  ]);
  if (!user || !texts) return;
  const lang = texts[look?.lang] ? look.lang : 'uz';
  document.documentElement.lang = lang;
  document.documentElement.classList.toggle('dark', !!look?.dark);
  if (look?.skin === 'daftar') document.documentElement.dataset.skin = 'daftar';
  state.user = user;
  state.W = texts[lang];
  // sekin aloqada kutib qolinmaydi: uch soniyadan keyin saqlangan nusxa ochiladi
  if (navigator.onLine)
    await Promise.race([online(false), new Promise((r) => setTimeout(r, 3000))]);
  await draw();
  addEventListener('hashchange', () => void draw());
  addEventListener('online', () => void online(true));
  addEventListener('offline', () => void draw());
}
/** Internet bor: ruxsat qayta tekshiriladi, yopilgan darslar o'chadi, navbat yuboriladi. */
async function online(again) {
  try {
    const v = await core.refresh(state.user);
    if (v.user !== state.user) {
      await core.setOwner(v.user);
      return location.reload();
    }
    await core.sync(state.user);
    state.note = '';
  } catch (e) {
    if (e.code === 'MODULE_DISABLED') {
      await core.wipe();
      return location.replace('/');
    }
    // seans tugagan: yopiq nusxa ochilmaydi, yuborilmagan ish egasi kirguncha kutadi
    if (e.code === 'LOGIN') {
      await core.setOwner(null);
      return location.replace('/#login');
    }
  }
  // o'qilayotgan sahifa yoki mashq o'rtasida ekran almashib qolmasin
  if (again && !location.hash.slice(1)) await draw();
}
void boot();
