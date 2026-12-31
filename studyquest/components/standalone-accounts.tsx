'use client';
import { useCallback, useEffect, useState } from 'react';
import { Copy, GraduationCap, KeyRound, ListChecks, UserPlus, UsersRound } from 'lucide-react';
import { tr } from '@/lib/points';
import { useApp } from './provider';
import { navigate, settingsPath } from './nav';
import { Button } from './ui/button';
import { api, type ApiFailure } from './standalone-account';

/* 👥 Mustaqil (UZCLOUD) rejim: xodim uchun «Hisoblar». Ro'yxat va har amal serverda ruxsat jadvali bo'yicha
   tekshiriladi (lib/unistay/permissions.ts, app/api/accounts): o'qituvchi faqat o'ziga biriktirilgan guruhlarni
   ko'radi, administrator — hammasini. Ikki bosqichli kirish yoqilmagan xodimga talabalar ma'lumoti berilmaydi.
   Taklif/tiklash havolasi bir martalik; uni faqat talabaning o'ziga berish kerak.
   «Guruhga qo'shilish so'rovlari»: o'zi ro'yxatdan o'tib kursda guruh tanlaganlar (o'qituvchi — o'z guruhlari,
   administrator — hammasi). Tasdiqlangach foydalanuvchi guruh ro'yxati, reytingi va jurnaliga qo'shiladi.
   «Kursdagi guruhlar» (administrator): foydalanuvchi kurs ichida tanlay oladigan guruhlar ro'yxati. */

type Student = {
  id: string;
  name: string;
  login: string | null;
  group: string | null;
  status: string;
  hasPassword: boolean;
  emailVerified: boolean;
};
type Grades = {
  student: { id: string; name: string; group: string | null };
  attempts: {
    id: string;
    quizId: string;
    score: number | null;
    passed: boolean | null;
    submittedAt: number | null;
  }[];
  points: number;
  corrections: { field: string; reason: string; at: number; old: unknown; new: unknown }[];
};
type Deletion = { id: number; userId: string; name: string; requestedAt: number };
const WRONG_GROUP = 'Adashib qo‘shilgan';
const CLOSE_REASON = 'Administrator qarori';
type JoinRequest = {
  id: string;
  name: string;
  login: string;
  group: string;
  /** so'rov qaysi kurs ichida yuborilgani */
  course?: string;
  at: number;
};
type CourseGroup = { id: string; selectable: boolean };
type Link = { name: string; url: string; expiresAt: number; first: boolean };

/** Yangi hisob roli: kalit (bazada) va ko'rinadigan nomi. */
const ROLE_CHOICES: [string, string, string, string][] = [
  ['student', 'Foydalanuvchi', 'User', 'Пользователь'],
  ['independent', 'Mustaqil foydalanuvchi', 'Independent user', 'Самостоятельный пользователь'],
  ['teacher', 'O‘qituvchi', 'Teacher', 'Преподаватель'],
  ['mentor', 'Mentor', 'Mentor', 'Ментор'],
  ['executor', 'Ijrochi', 'Service provider', 'Исполнитель'],
  ['moderator', 'Moderator', 'Moderator', 'Модератор'],
];

export function StandaloneAccounts() {
  const { data, lang, toast } = useApp();
  const L = (uz: string, en: string, ru: string) => tr(lang, uz, en, ru);
  const admin = data?.user?.role === 'admin';
  const joinOn = !!data?.enabledModules?.includes('course-groups');
  const [group, setGroup] = useState(''),
    [list, setList] = useState<{ groups: string[]; students: Student[] } | null>(null),
    [mfa, setMfa] = useState(false),
    [error, setError] = useState(''),
    [link, setLink] = useState<Link | null>(null),
    [grades, setGrades] = useState<Grades | null>(null),
    [deletions, setDeletions] = useState<Deletion[]>([]),
    [joins, setJoins] = useState<JoinRequest[]>([]),
    [courseGroups, setCourseGroups] = useState<CourseGroup[]>([]),
    [newGroup, setNewGroup] = useState(''),
    // 🎓 guruhdan chiqarish yoki boshqa guruhga o'tkazish
    [move, setMove] = useState<{ student: Student; to: string; reason: string } | null>(null),
    // 🔒 hisobni vaqtincha yopish (sabab) yoki 🗑 butunlay o'chirish (loginini yozib tasdiqlash)
    [end, setEnd] = useState<{ kind: 'close' | 'erase'; student: Student; text: string } | null>(
      null,
    ),
    [form, setForm] = useState({ name: '', login: '', group: '', role: 'student' }),
    [busy, setBusy] = useState(false);
  const when = (ms: number) =>
    new Date(ms).toLocaleString(lang === 'en' ? 'en-GB' : lang === 'ru' ? 'ru-RU' : 'uz-UZ', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  const fail = useCallback((e: unknown) => {
    if ((e as ApiFailure).code === 'MFA_REQUIRED') return setMfa(true);
    setError((e as Error).message);
  }, []);
  const load = useCallback(async () => {
    setError('');
    try {
      setList(await api(`/api/accounts?group=${encodeURIComponent(group)}`));
      if (joinOn)
        setJoins(
          (await api<{ requests: JoinRequest[] }>('/api/accounts?view=groupRequests')).requests,
        );
      if (admin) {
        setDeletions((await api<{ requests: Deletion[] }>('/api/accounts?view=deletion')).requests);
        if (joinOn)
          setCourseGroups(
            (await api<{ groups: CourseGroup[] }>('/api/accounts?view=courseGroups')).groups,
          );
      }
    } catch (e) {
      fail(e);
    }
  }, [group, admin, joinOn, fail]);
  const decide = (r: JoinRequest, approve: boolean) =>
    void act(async () => {
      await api('/api/accounts', 'POST', {
        action: 'groupRequest',
        userId: r.id,
        group: r.group,
        approve,
      });
      toast(
        approve
          ? L(
              `${r.name} — ${r.group} guruhiga qo‘shildi`,
              `${r.name} added to ${r.group}`,
              `${r.name} добавлен(а) в группу ${r.group}`,
            )
          : L('So‘rov rad etildi', 'Request rejected', 'Запрос отклонён'),
      );
      await load();
    });
  const toCard = (card: string) =>
    requestAnimationFrame(() =>
      document
        .querySelector(`[data-card="${card}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
    );
  const reopen = (s: Student) =>
    void act(async () => {
      await api('/api/accounts', 'POST', {
        action: 'status',
        userId: s.id,
        status: 'active',
        reason: 'Administrator qayta ochdi',
      });
      toast(
        L(
          `${s.name} — hisobi qayta ochildi`,
          `${s.name}: account reopened`,
          `${s.name}: аккаунт открыт`,
        ),
      );
      await load();
    });
  /** O'chirishni tasdiqlash uchun yoziladigan so'z: login (yo'q bo'lsa — ism). */
  const sign = (s: Student) => s.login || s.name;
  const toggleGroup = (id: string, on: boolean) =>
    void act(async () => {
      await api('/api/accounts', 'POST', { action: 'courseGroup', group: id, on });
      await load();
    });
  useEffect(() => {
    void load();
  }, [load]);
  const showLink = (name: string, l: { path: string; expiresAt: number }, first: boolean) =>
    setLink({ name, url: location.origin + l.path, expiresAt: l.expiresAt, first });
  const quizTitle = (id: string) => {
    const q = data?.quizzes.find((x) => x.id === id);
    const lesson = q && data?.lessons.find((l) => l.id === q.lessonId);
    return lesson?.title || q?.title || id;
  };
  const act = async (f: () => Promise<void>) => {
    setBusy(true);
    try {
      await f();
    } catch (e) {
      fail(e);
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (mfa)
    return (
      <section className="panel feature-closed" role="status" data-accounts="mfa">
        <h1>
          🔐{' '}
          {L('Ikki bosqichli kirish kerak', 'Two-step sign-in required', 'Нужен двухэтапный вход')}
        </h1>
        <p>
          {L(
            'Qatnashchilar ma’lumotlarini ko‘rish uchun avval profilda ikki bosqichli kirishni (autentifikator ilova) yoqing.',
            'To see participant data, first turn on two-step sign-in (authenticator app) in your profile.',
            'Чтобы видеть данные участников, сначала включите двухэтапный вход в профиле.',
          )}
        </p>
        <Button onClick={() => navigate(settingsPath(data))}>
          {L('Profilga o‘tish', 'Open profile', 'Открыть профиль')}
        </Button>
      </section>
    );
  return (
    <div className="accounts-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">{L('XODIM', 'STAFF', 'СОТРУДНИК')}</span>
          <h1>{L('Hisoblar', 'Accounts', 'Аккаунты')}</h1>
        </div>
      </div>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {link && (
        <section className="panel profile-card account-link" data-link-card>
          <h2>
            <KeyRound size={18} aria-hidden="true" />{' '}
            {link.first
              ? L('Birinchi kirish havolasi', 'First sign-in link', 'Ссылка для первого входа')
              : L('Parolni tiklash havolasi', 'Password reset link', 'Ссылка для сброса пароля')}
            {' · '}
            {link.name}
          </h2>
          <input
            className="input"
            readOnly
            value={link.url}
            onFocus={(e) => e.target.select()}
            data-link-url
          />
          <p className="muted">
            {L(
              `Bir marta ishlaydi, ${when(link.expiresAt)} gacha. Faqat qatnashchining o‘ziga bering (shaxsan yoki shaxsiy xabarda), guruh chatiga tashlamang.`,
              `Works once, until ${when(link.expiresAt)}. Give it only to the participant personally, not in a group chat.`,
              `Работает один раз, до ${when(link.expiresAt)}. Передайте только самому участнику, не в общий чат.`,
            )}
          </p>
          <div className="row-actions">
            <Button
              onClick={() =>
                navigator.clipboard
                  ?.writeText(link.url)
                  .then(() => toast(L('Nusxalandi', 'Copied', 'Скопировано')))
                  .catch(() => {})
              }
            >
              <Copy size={16} /> {L('Nusxalash', 'Copy', 'Копировать')}
            </Button>
            <Button variant="outline" onClick={() => setLink(null)}>
              {L('Yopish', 'Close', 'Закрыть')}
            </Button>
          </div>
        </section>
      )}
      {joinOn && joins.length > 0 && (
        <section className="panel profile-card" data-card="group-requests">
          <h2>
            <GraduationCap size={18} aria-hidden="true" />{' '}
            {L(
              'Guruhga qo‘shilish so‘rovlari',
              'Group join requests',
              'Запросы на вступление в группу',
            )}
          </h2>
          <p className="muted">
            {L(
              'Bu foydalanuvchilar o‘zi ro‘yxatdan o‘tib, kursda guruhingizni tanlagan. Darslar ularga allaqachon ochiq; tasdiqlasangiz guruh ro‘yxati, reytingi va jurnalingizga qo‘shiladi. Guruhingizda o‘qimaydiganlarni rad eting.',
              'These users signed up and chose your group in the course. Lessons are already open to them; approving adds them to your group list, ranking and register. Reject anyone who is not in your group.',
              'Эти пользователи зарегистрировались и выбрали вашу группу в курсе. Уроки им уже открыты; после подтверждения они попадут в список группы, рейтинг и журнал. Отклоните тех, кто не учится в вашей группе.',
            )}
          </p>
          <ul className="session-list">
            {joins.map((r) => (
              <li key={r.id}>
                <div>
                  <b>{r.name}</b>
                  <small>
                    {r.group} · {r.login} · {when(r.at)}
                    {r.course &&
                      ' · ' + (data?.courses.find((c) => c.id === r.course)?.title || r.course)}
                  </small>
                </div>
                <div className="row-actions">
                  <Button size="sm" disabled={busy} onClick={() => decide(r, true)}>
                    {L('Tasdiqlash', 'Approve', 'Подтвердить')}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => decide(r, false)}
                  >
                    {L('Rad etish', 'Reject', 'Отклонить')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="panel profile-card" data-card="create">
        <h2>
          <UserPlus size={18} aria-hidden="true" />{' '}
          {L('Yangi hisob', 'New account', 'Новый аккаунт')}
        </h2>
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            void act(async () => {
              const v = await api<{ id: string; link: { path: string; expiresAt: number } }>(
                '/api/accounts',
                'POST',
                { action: 'create', ...form, role: admin ? form.role : 'student' },
              );
              showLink(form.name.trim(), v.link, true);
              setForm({ ...form, name: '', login: '' });
              await load();
            });
          }}
        >
          <label>
            {L('Ism va familiya', 'Full name', 'Имя и фамилия')}
            <input
              className="input"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label>
            {L('Login', 'Login', 'Логин')}
            <input
              className="input"
              required
              autoCapitalize="none"
              spellCheck={false}
              value={form.login}
              onChange={(e) => setForm({ ...form, login: e.target.value })}
            />
          </label>
          <label>
            {L('Guruh', 'Group', 'Группа')}
            <select
              className="input"
              value={form.group}
              onChange={(e) => setForm({ ...form, group: e.target.value })}
            >
              <option value="">
                {admin
                  ? L('— guruhsiz —', '— no group —', '— без группы —')
                  : L('— tanlang —', '— choose —', '— выберите —')}
              </option>
              {list?.groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          {admin && (
            <label>
              {L('Rol', 'Role', 'Роль')}
              <select
                className="input"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                {ROLE_CHOICES.map(([r, uz, en, ru]) => (
                  <option key={r} value={r}>
                    {L(uz, en, ru)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button disabled={busy || !form.name.trim() || form.login.trim().length < 3}>
            {L('Yaratish va havola olish', 'Create and get link', 'Создать и получить ссылку')}
          </Button>
        </form>
      </section>
      <section className="panel profile-card" data-card="students">
        <div className="row-actions">
          <label>
            {L('Guruh', 'Group', 'Группа')}{' '}
            <select className="input" value={group} onChange={(e) => setGroup(e.target.value)}>
              <option value="">{L('Barcha guruhlarim', 'All my groups', 'Все мои группы')}</option>
              {list?.groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{L('Ism', 'Name', 'Имя')}</th>
                <th>{L('Login', 'Login', 'Логин')}</th>
                <th>{L('Guruh', 'Group', 'Группа')}</th>
                <th>{L('Holat', 'Status', 'Статус')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list?.students.map((s) => (
                <tr key={s.id} data-student={s.login || s.id}>
                  <td>{s.name}</td>
                  <td>{s.login}</td>
                  <td>{s.group || '—'}</td>
                  <td>
                    {s.status === 'blocked'
                      ? L('Yopilgan', 'Closed', 'Закрыт')
                      : s.hasPassword
                        ? L('Faol', 'Active', 'Активен')
                        : L(
                            'Birinchi kirishni kutmoqda',
                            'Waiting for first sign-in',
                            'Ждёт первого входа',
                          )}
                  </td>
                  <td className="row-actions">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void act(async () => {
                          const l = await api<{ path: string; expiresAt: number }>(
                            '/api/accounts',
                            'POST',
                            {
                              action: 'link',
                              userId: s.id,
                            },
                          );
                          showLink(s.name, l, !s.hasPassword);
                        })
                      }
                    >
                      {s.hasPassword
                        ? L('Tiklash havolasi', 'Reset link', 'Ссылка сброса')
                        : L('Taklif havolasi', 'Invite link', 'Приглашение')}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void act(async () =>
                          setGrades(
                            await api<Grades>(`/api/accounts?user=${encodeURIComponent(s.id)}`),
                          ),
                        )
                      }
                    >
                      {L('Baholar', 'Grades', 'Оценки')}
                    </Button>
                    {admin && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        aria-label={
                          L('Guruhini o‘zgartirish', 'Change group', 'Изменить группу') +
                          ': ' +
                          s.name
                        }
                        onClick={() => {
                          setEnd(null);
                          setMove({ student: s, to: '', reason: WRONG_GROUP });
                          toCard('move-group');
                        }}
                      >
                        {L('Guruhi', 'Group', 'Группа')}
                      </Button>
                    )}
                    {admin && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        aria-label={
                          (s.status === 'blocked'
                            ? L('Hisobni qayta ochish', 'Reopen account', 'Открыть аккаунт')
                            : L('Hisobni yopish', 'Close account', 'Закрыть аккаунт')) +
                          ': ' +
                          s.name
                        }
                        onClick={() => {
                          if (s.status === 'blocked') return reopen(s);
                          setMove(null);
                          setEnd({ kind: 'close', student: s, text: CLOSE_REASON });
                          toCard('end-account');
                        }}
                      >
                        {s.status === 'blocked'
                          ? L('Ochish', 'Reopen', 'Открыть')
                          : L('Yopish', 'Close', 'Закрыть')}
                      </Button>
                    )}
                    {admin && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="erase-button"
                        disabled={busy}
                        aria-label={
                          L('Hisobni o‘chirish', 'Delete account', 'Удалить аккаунт') +
                          ': ' +
                          s.name
                        }
                        onClick={() => {
                          setMove(null);
                          setEnd({ kind: 'erase', student: s, text: '' });
                          toCard('end-account');
                        }}
                      >
                        {L('O‘chirish', 'Delete', 'Удалить')}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list && !list.students.length && (
            <p className="muted">
              {L(
                'Qatnashchi yo‘q. Guruh sizga biriktirilmagan bo‘lsa, administratorga murojaat qiling.',
                'No participants. If no group is assigned to you, contact the administrator.',
                'Участников нет. Если группа не назначена, обратитесь к администратору.',
              )}
            </p>
          )}
        </div>
      </section>
      {move && (
        <section className="panel profile-card" data-card="move-group">
          <h2>
            <UsersRound size={18} aria-hidden="true" />{' '}
            {L('Guruhini o‘zgartirish', 'Change group', 'Изменить группу')} · {move.student.name}
          </h2>
          <p className="muted">
            {move.student.group
              ? L(
                  `Hozir ${move.student.group} guruhida. Guruhdan chiqarilsa, kursda guruhsiz o‘qiydi, ballari saqlanadi va keyin to‘g‘ri guruhini o‘zi tanlay oladi.`,
                  `Now in ${move.student.group}. If removed, they keep learning without a group, keep their points and can choose the right group later.`,
                  `Сейчас в группе ${move.student.group}. После исключения человек учится без группы, баллы сохраняются, позже он сможет выбрать нужную группу.`,
                )
              : L('Hozir guruhda emas.', 'Not in a group now.', 'Сейчас не состоит в группе.')}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () => {
                await api('/api/accounts', 'POST', {
                  action: 'group',
                  userId: move.student.id,
                  group: move.to,
                  reason: move.reason.trim(),
                });
                toast(
                  move.to
                    ? L(
                        `${move.student.name} — ${move.to} guruhiga o‘tkazildi`,
                        `${move.student.name} moved to ${move.to}`,
                        `${move.student.name}: переведён(а) в ${move.to}`,
                      )
                    : L(
                        `${move.student.name} guruhdan chiqarildi`,
                        `${move.student.name} removed from the group`,
                        `${move.student.name}: исключён(а) из группы`,
                      ),
                );
                setMove(null);
                await load();
              });
            }}
          >
            <label>
              {L('Yangi guruhi', 'New group', 'Новая группа')}
              <select
                className="input"
                value={move.to}
                onChange={(e) => setMove({ ...move, to: e.target.value })}
              >
                <option value="">
                  {L(
                    '— guruhdan chiqarish (guruhsiz) —',
                    '— remove from group —',
                    '— исключить из группы —',
                  )}
                </option>
                {list?.groups
                  .filter((g) => g !== move.student.group)
                  .map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              {L('Sababi', 'Reason', 'Причина')}
              <input
                className="input"
                minLength={5}
                maxLength={300}
                required
                value={move.reason}
                onChange={(e) => setMove({ ...move, reason: e.target.value })}
              />
            </label>
            <div className="row-actions">
              <Button type="submit" disabled={busy || (!move.to && !move.student.group)}>
                {L('Saqlash', 'Save', 'Сохранить')}
              </Button>
              <Button type="button" variant="outline" onClick={() => setMove(null)}>
                {L('Bekor qilish', 'Cancel', 'Отмена')}
              </Button>
            </div>
          </form>
        </section>
      )}
      {end && (
        <section className="panel profile-card" data-card="end-account">
          <h2>
            {end.kind === 'close' ? '🔒' : '🗑'}{' '}
            {end.kind === 'close'
              ? L('Hisobni vaqtincha yopish', 'Close the account for now', 'Временно закрыть')
              : L('Hisobni butunlay o‘chirish', 'Delete the account', 'Удалить аккаунт')}{' '}
            · {end.student.name}
          </h2>
          <p className="muted">
            {end.kind === 'close'
              ? L(
                  'Bu odam hamma qurilmada saytdan chiqariladi va qayta kira olmaydi. Ballari, guruhi va xaridlari saqlanadi. «Ochish» tugmasi bilan istalgan payt qaytarasiz.',
                  'This person is signed out everywhere and cannot sign in. Points, group and purchases stay. Use “Reopen” at any time.',
                  'Человек выйдет из аккаунта на всех устройствах и не сможет войти. Баллы, группа и покупки сохранятся. Вернуть можно кнопкой «Открыть».',
                )
              : L(
                  'Ismi, logini, paroli, guruhi, fayllari, savol va xabarlari, buyurtmalari o‘chadi, xarid qilgan kurslariga ham kira olmaydi. Natijalari ismsiz qoladi. Buni qaytarib bo‘lmaydi. Ishonchingiz komil bo‘lmasa, «Yopish»ni tanlang.',
                  'Name, login, password, group, files, questions, messages and orders are deleted, and purchased courses are lost. Results stay without a name. This cannot be undone. If unsure, choose “Close”.',
                  'Имя, логин, пароль, группа, файлы, вопросы, сообщения и заказы удаляются, доступ к купленным курсам пропадёт. Результаты останутся без имени. Отменить нельзя. Если сомневаетесь, выберите «Закрыть».',
                )}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () => {
                const s = end.student;
                await api(
                  '/api/accounts',
                  'POST',
                  end.kind === 'close'
                    ? { action: 'status', userId: s.id, status: 'blocked', reason: end.text.trim() }
                    : { action: 'erase', userId: s.id, confirm: end.text.trim() },
                );
                toast(
                  end.kind === 'close'
                    ? L(
                        `${s.name} — hisobi yopildi`,
                        `${s.name}: account closed`,
                        `${s.name}: аккаунт закрыт`,
                      )
                    : L(
                        `${s.name} — hisobi o‘chirildi`,
                        `${s.name}: account deleted`,
                        `${s.name}: аккаунт удалён`,
                      ),
                );
                setEnd(null);
                setGrades((g) => (g?.student.id === s.id ? null : g));
                await load();
              });
            }}
          >
            {end.kind === 'close' ? (
              <label>
                {L('Sababi', 'Reason', 'Причина')}
                <input
                  className="input"
                  minLength={5}
                  maxLength={300}
                  required
                  value={end.text}
                  onChange={(e) => setEnd({ ...end, text: e.target.value })}
                />
              </label>
            ) : (
              <label>
                {L(
                  'Tasdiqlash uchun shuni yozing:',
                  'To confirm, type:',
                  'Для подтверждения введите:',
                )}{' '}
                <b data-sign>{sign(end.student)}</b>
                <input
                  className="input"
                  required
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={end.text}
                  onChange={(e) => setEnd({ ...end, text: e.target.value })}
                />
              </label>
            )}
            <div className="row-actions">
              <Button
                type="submit"
                variant={end.kind === 'erase' ? 'danger' : 'default'}
                disabled={
                  busy ||
                  (end.kind === 'erase' &&
                    end.text.trim().toLowerCase() !== sign(end.student).trim().toLowerCase())
                }
              >
                {end.kind === 'close'
                  ? L('Hisobni yopish', 'Close account', 'Закрыть аккаунт')
                  : L('Butunlay o‘chirish', 'Delete for good', 'Удалить навсегда')}
              </Button>
              <Button type="button" variant="outline" onClick={() => setEnd(null)}>
                {L('Bekor qilish', 'Cancel', 'Отмена')}
              </Button>
            </div>
          </form>
        </section>
      )}
      {grades && (
        <section className="panel profile-card" data-card="grades">
          <h2>
            📊 {grades.student.name}
            {grades.student.group ? ' · ' + grades.student.group : ''} · {grades.points}{' '}
            {L('ball', 'points', 'баллов')}
          </h2>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{L('Test', 'Quiz', 'Тест')}</th>
                  <th>%</th>
                  <th>{L('Natija', 'Result', 'Результат')}</th>
                  <th>{L('Sana', 'Date', 'Дата')}</th>
                </tr>
              </thead>
              <tbody>
                {grades.attempts.map((x) => (
                  <tr key={x.id}>
                    <td>{quizTitle(x.quizId)}</td>
                    <td>{x.score ?? '—'}</td>
                    <td>{x.passed ? '✅' : '—'}</td>
                    <td>{x.submittedAt ? when(x.submittedAt) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!grades.attempts.length && (
              <p className="muted">
                {L('Hali test topshirmagan.', 'No quizzes yet.', 'Тестов пока нет.')}
              </p>
            )}
          </div>
          {!!grades.corrections.length && (
            <>
              <h3>{L('Tuzatishlar tarixi', 'Correction history', 'История исправлений')}</h3>
              <ul className="session-list">
                {grades.corrections.map((c, i) => (
                  <li key={i}>
                    <div>
                      <b>{c.field}</b>: {JSON.stringify(c.old)} → {JSON.stringify(c.new)}
                      <small>
                        {when(c.at)} · {c.reason}
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Button variant="outline" onClick={() => setGrades(null)}>
            {L('Yopish', 'Close', 'Закрыть')}
          </Button>
        </section>
      )}
      {admin && joinOn && (
        <section className="panel profile-card" data-card="course-groups">
          <h2>
            <ListChecks size={18} aria-hidden="true" />{' '}
            {L('Kursdagi guruhlar', 'Course groups', 'Группы курса')}
          </h2>
          <p className="muted">
            {L(
              'Foydalanuvchi «Tadbirkorlik asoslari» kursini boshlaganda shu ro‘yxatdan guruhini tanlaydi. Guruhga o‘qituvchi biriktiring — so‘rovlarni u tasdiqlaydi.',
              'When a user starts the course they pick their group from this list. Assign a teacher to each group — the teacher approves the requests.',
              'Начиная курс, пользователь выбирает группу из этого списка. Назначьте группе преподавателя — он подтверждает запросы.',
            )}
          </p>
          <form
            className="row-actions"
            onSubmit={(e) => {
              e.preventDefault();
              const id = newGroup.trim();
              if (!id) return;
              void act(async () => {
                await api('/api/accounts', 'POST', { action: 'courseGroup', group: id, on: true });
                setNewGroup('');
                await load();
              });
            }}
          >
            <input
              className="input"
              placeholder={L(
                'Guruh nomi, masalan AP-223',
                'Group name, e.g. AP-223',
                'Название группы, например AP-223',
              )}
              maxLength={40}
              value={newGroup}
              onChange={(e) => setNewGroup(e.target.value)}
            />
            <Button disabled={busy || !newGroup.trim()}>{L('Qo‘shish', 'Add', 'Добавить')}</Button>
          </form>
          <ul className="session-list">
            {courseGroups.map((g) => (
              <li key={g.id}>
                <div>
                  <b>{g.id}</b>
                  <small>
                    {g.selectable
                      ? L('Kursda tanlanadi', 'Shown in the course', 'Доступна в курсе')
                      : L('Kursda ko‘rinmaydi', 'Hidden in the course', 'Скрыта в курсе')}
                  </small>
                </div>
                <div className="row-actions">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => toggleGroup(g.id, !g.selectable)}
                  >
                    {g.selectable
                      ? L('Yashirish', 'Hide', 'Скрыть')
                      : L('Ko‘rsatish', 'Show', 'Показать')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {admin && !!deletions.length && (
        <section className="panel profile-card" data-card="deletions">
          <h2>
            🗑{' '}
            {L('Hisobni o‘chirish so‘rovlari', 'Account deletion requests', 'Запросы на удаление')}
          </h2>
          <ul className="session-list">
            {deletions.map((d) => (
              <li key={d.id}>
                <div>
                  <b>{d.name}</b>
                  <small>{when(d.requestedAt)}</small>
                </div>
                <div className="row-actions">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      if (
                        !confirm(
                          L(
                            'Shaxsiy ma’lumotlar qaytarib bo‘lmaydigan qilib o‘chiriladi, baholar ismsiz qoladi. Davom etasizmi?',
                            'Personal data will be permanently deleted; grades stay without a name. Continue?',
                            'Личные данные будут удалены безвозвратно, оценки останутся без имени. Продолжить?',
                          ),
                        )
                      )
                        return;
                      void act(async () => {
                        await api('/api/accounts', 'POST', {
                          action: 'deletion',
                          requestId: d.id,
                          approve: true,
                        });
                        await load();
                      });
                    }}
                  >
                    {L('Tasdiqlash', 'Approve', 'Подтвердить')}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        await api('/api/accounts', 'POST', {
                          action: 'deletion',
                          requestId: d.id,
                          approve: false,
                        });
                        await load();
                      })
                    }
                  >
                    {L('Rad etish', 'Reject', 'Отклонить')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
