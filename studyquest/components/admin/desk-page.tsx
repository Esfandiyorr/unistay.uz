'use client';
import { useEffect, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '../provider';
import { navigate, settingsPath } from '../nav';
import { Button } from '../ui/button';
import { SupportInbox } from '../support-chat';
import { AccountHelpAdmin } from '../account-help';
import { HELPER_CARDS, isHelper, isStaffLike, sectionsFor, type Section } from '@/lib/admin/duties';
import { BackOffice } from '../backoffice';
import type { BoSection } from '../backoffice/sections';
import { GroupRequests } from './group-requests';
import { LibraryAdmin } from '../backoffice/library-admin';
import { ServicesAdmin } from '../backoffice/services-admin';
import { DeskHome } from './desk';
import { AboutDesk } from './about';
import { ApplicationsDesk } from './applications';
import { GrantsDesk } from './grants';
import { MarketDesk, MarketReports } from './market';
import { CasesDesk } from './cases';
import { ClaimsDesk } from './finance/claims';
import { RoadmapsDesk } from './roadmaps';
import { PayoutsDesk } from './payouts';
import { SystemStatus } from './system-status';
import { UsageStats } from './usage-stats';
import { WorkOrders } from './work-orders';

/* 🗂 10: #ishlar — «Bugungi ishlar» va undan ochiladigan ish joylari. Administrator va o'qituvchidan tashqari faqat
   vakolat berilgan xodimga ochiladi va faqat o'z bo'limlari ko'rinadi. Bu yerdagi tekshiruv — ko'rinish uchun,
   ma'lumotni server beradi (lib/server/admin/duties.ts). */
type Place = {
  id: string;
  need: Section;
  /** faqat shu modul yoqilgan bo'lsa ochiladi */
  module?: string;
  title: string;
  body: (id: string, admin: boolean) => ReactNode;
  /** faqat administrator yordamchisiga (administratorning o'z paneli bor) */
  helper?: boolean;
};
const cardOf = (id: string) =>
  (HELPER_CARDS as readonly string[]).includes(id) ? (id as BoSection) : undefined;
const PLACES: Place[] = [
  {
    id: 'xabarlar',
    need: 'messages',
    title: 'Adminga xabarlar',
    body: (id) => <SupportInbox initial={id || undefined} />,
  },
  {
    id: 'guruhlar',
    need: 'groups',
    module: 'course-groups',
    title: 'Guruhga qo‘shilish so‘rovlari',
    body: () => <GroupRequests />,
  },
  {
    // 🤝 «Sayt boshqaruvi»ning yordamchiga ochiq bo'limlari: e'lon, test, video, kitob, dizayn qoralamalari
    id: 'boshqaruv',
    need: 'manual',
    title: 'Sayt boshqaruvi',
    helper: true,
    body: (id) => (
      <BackOffice key={id} openTab={() => {}} only={HELPER_CARDS} initialSection={cardOf(id)} />
    ),
  },
  { id: 'yordam', need: 'accounts', title: 'Kirish yordami', body: () => <AccountHelpAdmin /> },
  {
    id: 'buyurtma',
    need: 'orders',
    title: 'Xizmat buyurtmalari',
    body: (id, admin) =>
      admin ? <ServicesAdmin key={id} initial={id} /> : <WorkOrders initial={id} />,
  },
  {
    id: 'kutubxona',
    need: 'library',
    title: 'Kutubxona materiallari',
    body: (id) => <LibraryAdmin initial={id} />,
  },
  {
    // 💳 15: bildirishnoma va «Bugungi ishlar»dan ochiladi; vakolatni server tekshiradi
    id: 'tolov',
    need: 'payments',
    module: 'finance',
    title: 'To‘lovlarni tekshirish',
    body: (id) => <ClaimsDesk key={id} initial={id} />,
  },
  {
    // 🛟 16.1: nizo va pul qaytarish so'rovlari
    id: 'murojaat',
    need: 'disputes',
    module: 'order-care',
    title: 'Buyurtma bo‘yicha murojaatlar',
    body: (id) => <CasesDesk key={id} initial={id} />,
  },
  {
    id: 'yechish',
    need: 'payouts',
    module: 'earnings',
    title: 'Pul yechish so‘rovlari',
    body: (id) => <PayoutsDesk key={id} initial={id} />,
  },
  {
    // 🎓 16.1: «O'qituvchi bo'lish» arizalari
    id: 'ariza',
    need: 'applications',
    module: 'teacher-apply',
    title: 'O‘qituvchilik arizalari',
    body: (id) => <ApplicationsDesk key={id} initial={id} />,
  },
  {
    // 🌍 17: grantlar katalogini yuritish — kiritish, manbani tekshirish, nashr
    id: 'grantlar',
    need: 'grants',
    module: 'grant-ai',
    title: 'Grantlar katalogi',
    body: (id) => <GrantsDesk key={id} initial={id} />,
  },
  {
    // 🛍 20: e'lonlarni nashrdan oldin tekshirish, qoidalar tasdig'i
    id: 'bozor',
    need: 'market',
    module: 'marketplace',
    title: 'Marketplace e’lonlari',
    body: (id) => <MarketDesk key={id} initial={id} />,
  },
  {
    id: 'bozor-shikoyat',
    need: 'market-reports',
    module: 'marketplace',
    title: 'Marketplace: shikoyat va e’tirozlar',
    body: (id) => <MarketReports key={id} initial={id} />,
  },
  {
    // 🧭 19: «Men haqimda» savollarini boshqarish va javoblarni o'qish — faqat administrator
    id: 'men-haqimda',
    need: 'about',
    module: 'passport',
    title: 'Men haqimda: savol va javoblar',
    body: (id) => <AboutDesk sub={id} />,
  },
  {
    // 🗺 so'rov va CV'ga qarab yo'l xaritasi tuzib yuborish
    id: 'xarita',
    need: 'roadmaps',
    module: 'roadmaps',
    title: 'Yo‘l xaritalari',
    body: (id) => <RoadmapsDesk key={id} id={id} />,
  },
  { id: 'tizim', need: 'system', title: 'Tizim holati', body: () => <SystemStatus /> },
  {
    id: 'foydalanish',
    need: 'system',
    module: 'usage-stats',
    title: 'Foydalanish statistikasi',
    body: () => <UsageStats />,
  },
];
let asked = 0;
/** 🔐 Kod ilovasi hali ulanmagan xodim. Hozirgina ulagan bo'lsa (sahifadagi ma'lumot eski), holat qayta so'raladi. */
function NeedCode() {
  const { data, refresh } = useApp();
  useEffect(() => {
    if (Date.now() - asked < 1000) return;
    asked = Date.now();
    void refresh();
  }, [refresh]);
  return (
    <section className="panel feature-closed" role="status" data-desk="mfa">
      <span aria-hidden="true">🔐</span>
      <h1>Ikki bosqichli kirish kerak</h1>
      <p>
        Xodim bo‘limlari telefondagi kod ilovasi ulangach ochiladi: Profil → Sozlamalar → «Ikki
        bosqichli kirish».
      </p>
      <Button onClick={() => navigate(settingsPath(data))}>Sozlamalarga o‘tish</Button>
    </section>
  );
}
export function DeskPage({ sub }: { sub: string }) {
  const { data } = useApp();
  const user = data?.user;
  if (!user || !isStaffLike(user.role, user.duties))
    return (
      <section className="panel feature-closed" role="status">
        <span aria-hidden="true">🔒</span>
        <h1>Bu bo‘limga ruxsat yo‘q</h1>
      </section>
    );
  if (user.needMfa) return <NeedCode />;
  const [id, ...rest] = sub.split('/');
  const mine = sectionsFor(user.role, user.duties || [], !!data?.enabledModules);
  const place = PLACES.find(
    (p) =>
      p.id === id &&
      mine.includes(p.need) &&
      (!p.helper || isHelper(user)) &&
      (!p.module || !!data?.enabledModules?.includes(p.module)),
  );
  if (!place) return <DeskHome />;
  return (
    <div className="dk">
      <a className="ask-back" href={user.role === 'admin' ? '#admin' : '#ishlar'}>
        <ArrowLeft size={16} /> Bugungi ishlar
      </a>
      {/* «Sayt boshqaruvi»ning o'z sarlavhasi bor — ikki marta ko'rinmasin */}
      <h1 className={place.helper ? 'sr-only' : 'dk-place'}>{place.title}</h1>
      {place.body(rest.join('/'), user.role === 'admin')}
    </div>
  );
}
