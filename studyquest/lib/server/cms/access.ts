import 'server-only';
import type { Actor } from '../../types';
import { ApiError, check } from '../auth';
import { dutyKey, hasDuty, isChief } from '../admin/duties';
import { requireModule } from '../admin/gate';
import { mfaReady, mfaRequiredMessage } from '../unistay/access';
import { standalone } from '../unistay/mode';
import { isStaffRole } from '../../unistay/permissions';
import { ADMIN_PERMS, CMS_PERMS, PERM_TITLE, type CmsConfig, type CmsPerm } from '../../cms/types';
import { cmsStore } from './store';

/* 🔐 10.1: kontent vakolatlari. Bosh administratorda hammasi bor va u boshqalarga beradi. Administratorga alohida
   yozuv bo'lmasa — qoralama bilan ishlash (ko'rish, matn, rasm, dizayn); nashr qilish, tiklash va arxivlashni
   bosh administrator alohida beradi. Administrator bo'lmagan xodimga nashr huquqi berilmaydi.
   Vakolat har so'rovda bazadan o'qiladi: olib qo'yilsa, keyingi so'rovdayoq yopiladi. */
const ADMIN_DEFAULT: CmsPerm[] = ['view', 'text', 'image', 'design', 'edit'];
export type CmsAccess = { chief: boolean; perms: CmsPerm[] };

export function permsFrom(cfg: CmsConfig, a: Pick<Actor, 'id' | 'role'>, chief: boolean) {
  if (chief) return [...CMS_PERMS];
  const row = cfg.perms[dutyKey(a.id)];
  const own = row?.uid === a.id ? row.perms || [] : null;
  if (a.role === 'admin') return CMS_PERMS.filter((p) => (own || ADMIN_DEFAULT).includes(p));
  if (!own || (standalone() && !isStaffRole(a.role))) return [];
  return CMS_PERMS.filter((p) => own.includes(p) && !ADMIN_PERMS.includes(p));
}
export async function cmsAccess(a: Actor, cfg?: CmsConfig): Promise<CmsAccess> {
  const chief = await isChief(a);
  if (!chief && a.role !== 'admin' && (await hasDuty(a, 'assistant'))) {
    // 🤝 yordamchi: qoralama tayyorlaydi, nashr qilish — administratorda
    const more = permsFrom(cfg || (await cmsStore().config()), a, false);
    return {
      chief,
      perms: CMS_PERMS.filter((p) => ADMIN_DEFAULT.includes(p) || more.includes(p)),
    };
  }
  return {
    chief,
    perms: chief ? [...CMS_PERMS] : permsFrom(cfg || (await cmsStore().config()), a, false),
  };
}
export const permMessage = (p: CmsPerm) => `Bu amal uchun «${PERM_TITLE[p]}» vakolati kerak.`;
export async function requirePerm(a: Actor, ...need: CmsPerm[]): Promise<CmsAccess> {
  requireModule('cms');
  const x = await cmsAccess(a);
  for (const p of need) check(x.perms.includes(p), 403, permMessage(p));
  if (standalone() && !mfaReady(a)) throw new ApiError(403, mfaRequiredMessage, 'MFA_REQUIRED');
  return x;
}
