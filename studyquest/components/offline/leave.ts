/** 📥 24: hisobdan chiqishdan oldingi savol. Internetsiz darslar bo'limi yoqiq bo'lsa agent.tsx o'zini shu yerga
    yozadi; yozilmagan bo'lsa — hech narsa so'ralmaydi. */
let guard: (() => Promise<boolean>) | null = null;
export const setLeaveGuard = (g: typeof guard) => {
  guard = g;
};
export const mayLeave = async () => (guard ? guard().catch(() => true) : true);
