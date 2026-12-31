import type { WorkState } from './courses/draft';

/* 👩‍🏫 [53]: ustozning birinchi ekrani uchun yig'indi. Faqat sonlar va o'z kurslari nomi: xaridor ismi, to'lovi yoki
   boshqa ustozning ishi bu yerga kelmaydi. Manba ochilmasa — null («Ma'lumot olinmadi»), nol emas. */
export type DeskWork = { id: string; title: string; state: WorkState; note?: string; at: number };
export type TeacherDesk = {
  /** ikki bosqichli himoya yoqilmagan: guruh, kurs va sotuv ochilmaydi */
  mfa?: true;
  groups?: { id: string; n: number }[] | null;
  /** tekshirish yoki javob kutayotganlar */
  asks?: number | null;
  joins?: number | null;
  works?: { drafts: DeskWork[]; review: DeskWork[]; answers: DeskWork[]; live: number } | null;
  /** tiyinda, tasdiqlangan tushumdan; faqat o'z kurslari */
  sales?: { sold: number; share: number; free: number } | null;
};
