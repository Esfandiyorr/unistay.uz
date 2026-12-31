import { useId, type ReactNode } from 'react';
import type { ThemeBase } from '@/lib/cms/theme';

/* 🧑‍🎓 Pastki burchakdagi yordamchining ko'rinishi: har dizaynning o'z uslubida chizilgan (rasm fayli emas, SVG —
   har o'lchamda tiniq). «Asl» — robotcha, qolganlari — shu dizayndagi qahramonga o'xshagan odam. Bular chizma qahramon:
   foydalanuvchining jinsi yoki rasmi bilan bog'liq emas. Administrator yaratgan dizayn asosining qahramonini oladi. */

const Asl = () => (
  <>
    <path d="M32 9v9" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
    <circle className="robot-lamp" cx="32" cy="7.5" r="4.2" fill="#fbbf24" />
    <rect x="3.5" y="29" width="7" height="15" rx="3.5" fill="#ddd6fe" />
    <rect x="53.5" y="29" width="7" height="15" rx="3.5" fill="#ddd6fe" />
    <rect x="9" y="16" width="46" height="40" rx="15" fill="#fff" />
    <rect x="15" y="23" width="34" height="25" rx="11" fill="#2e1065" />
    <g className="robot-eyes" fill="#7dd3fc">
      <ellipse cx="25" cy="33" rx="3.4" ry="4.4" />
      <ellipse cx="39" cy="33" rx="3.4" ry="4.4" />
    </g>
    <path
      d="M27 41.2c3 2.6 7 2.6 10 0"
      fill="none"
      stroke="#7dd3fc"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
  </>
);

/** jingalak soch, qulog'ida qalam, yashil ko'ylak */
const Daftar = () => (
  <>
    <g stroke="#231c17" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
      <path d="M9 98C10 82 22 76 38 72h20c16 4 28 10 29 26Z" fill="#1f6b4a" />
      <path d="M39 71 48 88 57 71Z" fill="#fff8ec" />
      <path d="M38 71 31 78 43 90 48 87ZM58 71 65 78 53 90 48 87Z" fill="#2a7f5a" />
      <path d="M41 60v11c3 5 11 5 14 0V60Z" fill="#d98f5f" />
      <ellipse cx="28.5" cy="47" rx="4.5" ry="5.5" fill="#eeae7e" />
      <ellipse cx="67.5" cy="47" rx="4.5" ry="5.5" fill="#eeae7e" />
      <path
        d="M29.5 40c0 19 8 27 18.5 27S66.5 59 66.5 40C66.5 27 59 22 48 22s-18.5 5-18.5 18Z"
        fill="#f2b585"
      />
    </g>
    <path
      d="M26 42c-6-2-6-9-2-11-2-6 3-11 8-10 1-6 8-9 13-6 4-5 12-4 14 1 6-1 11 4 9 9 5 2 6 8 2 11 1 3-1 6-4 6-1-6-3-9-7-11-3 3-8 3-11 0-3 3-8 3-11 0-5 2-8 5-11 11Z"
      fill="#231c17"
      stroke="#231c17"
      strokeWidth="2.6"
      strokeLinejoin="round"
    />
    <g fill="none" stroke="#6b5647" strokeWidth="1.7" strokeLinecap="round">
      <path d="M31 27c1-4 6-4 7-1M44 20c2-3 7-2 7 1M57 23c3-2 6 0 6 3M27 36c0-3 3-4 5-3M64 34c2-1 4 0 4 2" />
    </g>
    <g className="robot-eyes" fill="#231c17">
      <ellipse cx="40.5" cy="46" rx="2.7" ry="3.4" />
      <ellipse cx="55.5" cy="46" rx="2.7" ry="3.4" />
      <circle cx="41.5" cy="44.7" r="1" fill="#fff" />
      <circle cx="56.5" cy="44.7" r="1" fill="#fff" />
    </g>
    <g fill="none" stroke="#231c17" strokeWidth="2.2" strokeLinecap="round">
      <path d="M36.5 39.5c2-2 5-2 7-.8M52.5 38.7c2-1.2 5-1.2 7 .8M48 47.5c1.8 2 1.8 4-.8 4.2" />
    </g>
    <path
      d="M41 55.5c4 1.6 10 1.6 14 0-1 6-4 7.5-7 7.5s-6-1.5-7-7.5Z"
      fill="#fff"
      stroke="#231c17"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <g stroke="#ea6a3a" strokeWidth="1.7" strokeLinecap="round" opacity=".75">
      <path d="M33.5 54l3-3M35.5 55.5l3-3M57.5 55.5l3-3M59.5 55.5l3-3" />
    </g>
    <g stroke="#5fae88" strokeWidth="1.7" strokeLinecap="round" opacity=".9">
      <path d="M17 93l5-9M23 94l6-10M73 84l5 9M67 85l5 9" />
    </g>
    <g transform="translate(10.5 -4.5) rotate(-32 71 36)">
      <path
        d="M60 33.5h17l6 3-6 3H60Z"
        fill="#f6a83a"
        stroke="#231c17"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M60 33.5h-4v6h4Z"
        fill="#ef692c"
        stroke="#231c17"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </g>
  </>
);

/** ryukzakli bola, yumshoq hajmli ranglar */
const Campus = ({ id }: { id: string }) => (
  <>
    <defs>
      <radialGradient id={id + 'c1'} cx=".4" cy=".3" r=".8">
        <stop offset="0" stopColor="#ffd9b8" />
        <stop offset=".6" stopColor="#f3ae80" />
        <stop offset="1" stopColor="#cf7a5b" />
      </radialGradient>
      <linearGradient id={id + 'c2'} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#5b8cff" />
        <stop offset=".55" stopColor="#2c4fd6" />
        <stop offset="1" stopColor="#4a2bb5" />
      </linearGradient>
      <linearGradient id={id + 'c3'} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#7a4a3c" />
        <stop offset=".5" stopColor="#4a2a2e" />
        <stop offset="1" stopColor="#3b1f55" />
      </linearGradient>
      <linearGradient id={id + 'c4'} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffc05e" />
        <stop offset="1" stopColor="#f08a24" />
      </linearGradient>
    </defs>
    <path d="M8 98C9 80 24 73 40 71h16c16 2 31 9 32 27Z" fill={`url(#${id}c2)`} />
    <path
      d="M30 74c-2 8-1 16 1 24h-9c-2-7-2-14 0-20ZM66 74c2 8 1 16-1 24h9c2-7 2-14 0-20Z"
      fill={`url(#${id}c4)`}
    />
    <path d="M33 73c3-6 27-6 30 0 0 9-7 14-15 14s-15-5-15-14Z" fill="#22389f" />
    <path d="M40 60h16v12c-2 7-14 7-16 0Z" fill="#c97a58" />
    <path d="M41.5 80v9M54.5 80v9" stroke="#e8eeff" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="27.5" cy="46" r="5.5" fill="#e2966c" />
    <circle cx="68.5" cy="46" r="5.5" fill="#cf7a5b" />
    <path
      d="M28 40c0 20 9 28 20 28s20-8 20-28c0-14-8-20-20-20S28 26 28 40Z"
      fill={`url(#${id}c1)`}
    />
    <path
      d="M27 43c-6-13 1-27 14-28 4-5 17-5 22 1 8 3 11 15 6 27-1-6-3-9-6-12-9 3-19 1-24-4-3 6-8 8-12 16Z"
      fill={`url(#${id}c3)`}
    />
    <path
      d="M33 24c3-4 8-6 13-5M52 16c5 0 9 3 11 7"
      fill="none"
      stroke="#c79bff"
      strokeWidth="2"
      strokeLinecap="round"
      opacity=".75"
    />
    <g className="robot-eyes">
      <ellipse cx="39.5" cy="46" rx="4.3" ry="5" fill="#fff" />
      <ellipse cx="56.5" cy="46" rx="4.3" ry="5" fill="#fff" />
      <circle cx="40" cy="46.5" r="3.3" fill="#4b2417" />
      <circle cx="56" cy="46.5" r="3.3" fill="#4b2417" />
      <circle cx="41.3" cy="45" r="1.2" fill="#fff" />
      <circle cx="57.3" cy="45" r="1.2" fill="#fff" />
    </g>
    <path
      d="M35 38.5c2-2 6-2.3 8-1M53 37.5c2-1.3 6-1 8 1"
      fill="none"
      stroke="#4a2a2e"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    <path
      d="M46.5 51.5c1 1.3 2.5 1.3 3.5 0"
      fill="none"
      stroke="#b96345"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path d="M40 56c5 2 11 2 16 0-1 5-4 7-8 7s-7-2-8-7Z" fill="#fff" />
    <path
      d="M40 56c5 2 11 2 16 0"
      fill="none"
      stroke="#a24a3c"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <ellipse cx="34" cy="54" rx="3.6" ry="2.3" fill="#ff7d6b" opacity=".45" />
    <ellipse cx="62" cy="54" rx="3.6" ry="2.3" fill="#ff7d6b" opacity=".45" />
  </>
);

/** quloqchinli qiz, qalin siyoh chiziq */
const Comic = () => (
  <>
    <path d="M60 22C74 6 95 18 91 40c-2 12-9 17-8 30-9-6-13-18-10-29Z" fill="#151a25" />
    <path
      d="M70 24c10-4 17 6 15 17"
      fill="none"
      stroke="#5a6b86"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <g stroke="#151a25" strokeWidth="3.2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M7 98C8 82 22 75 38 72h18c16 3 30 10 31 26Z" fill="#ef5a2b" />
      <path d="M38 71 47 87 56 71Z" fill="#fff6df" />
      <path d="M37 71 28 77 40 92 47 87ZM57 71 66 77 54 92 47 87Z" fill="#ff7a45" />
      <path d="M39 60v11c3 5 13 5 16 0V60Z" fill="#d97b42" />
      <path d="M28 40c0 19 8 29 19 29s19-10 19-29c0-13-8-19-19-19s-19 6-19 19Z" fill="#f6ae6c" />
    </g>
    <path d="M65.5 40c0 16-6 25-14 27.5 5-6 8-14 8.5-26Z" fill="#dc8347" />
    <path
      d="M25 45C20 24 32 9 47 9s28 14 23 36c-2-6-4-10-6-13-11 1-21-2-26-8-1 8-7 12-13 21Z"
      fill="#151a25"
    />
    <path
      d="M36 19c4-3 9-3.5 14-2.5M31 27c1-2 2-3 3-4"
      fill="none"
      stroke="#5a6b86"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M24 45C20 21 33 8.5 47 8.5S74 21 70 45"
      fill="none"
      stroke="#151a25"
      strokeWidth="7.5"
    />
    <path d="M24 45C20 21 33 8.5 47 8.5S74 21 70 45" fill="none" stroke="#49d2cb" strokeWidth="3" />
    <rect
      x="17"
      y="39"
      width="12"
      height="20"
      rx="5.5"
      fill="#1fa8a2"
      stroke="#151a25"
      strokeWidth="3"
    />
    <rect
      x="65"
      y="39"
      width="12"
      height="20"
      rx="5.5"
      fill="#1fa8a2"
      stroke="#151a25"
      strokeWidth="3"
    />
    <g className="robot-eyes">
      <path
        d="M33.5 46.5c1.5-5 8.5-5 10 0-2 3.5-8 3.5-10 0ZM50.5 46.5c1.5-5 8.5-5 10 0-2 3.5-8 3.5-10 0Z"
        fill="#fff"
        stroke="#151a25"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="39" cy="46" r="2.4" fill="#151a25" />
      <circle cx="56" cy="46" r="2.4" fill="#151a25" />
    </g>
    <path
      d="M32.5 38c3-3 8-3 11-1M50.5 37c3-2 8-2 11 1"
      fill="none"
      stroke="#151a25"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <path
      d="M48 48l2 4.5h-3"
      fill="none"
      stroke="#151a25"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M39 56.5c5 1.5 11 1.5 16-.5-1 6-4 8-8 8s-7-2-8-7.5Z"
      fill="#fff"
      stroke="#151a25"
      strokeWidth="2.6"
      strokeLinejoin="round"
    />
    <g stroke="#151a25" strokeWidth="2.2" strokeLinecap="round">
      <path d="M17 94l3-8M23 94l3-8M72 86l3 8M66 87l3 7" />
    </g>
  </>
);

/** stiker qiz, issiq pastel ranglar */
const Notebook = () => (
  <>
    <path
      d="M11 97C12 82 25 76 39 72V63C31 58 27 50 27 40c0-9 4-15 10-18-3-10 3-17 11-17s14 7 11 17c6 3 10 9 10 18 0 10-4 18-12 23v9c14 4 27 10 28 25Z"
      fill="#fff8ea"
      stroke="#fff8ea"
      strokeWidth="9"
      strokeLinejoin="round"
    />
    <circle cx="48" cy="14.5" r="9.5" fill="#6b4a3a" stroke="#4a3227" strokeWidth="2.2" />
    <path
      d="M42 12c3-4 9-4 12 0M41.5 17c4-3 9-3 13 0"
      fill="none"
      stroke="#9a7460"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    <g stroke="#4a3227" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M11 98C12 83 25 76 39 72h18c14 4 27 11 28 26Z" fill="#e79a9c" />
      <path d="M36 72.5 48 81l12-8.5c-2-2-3-2.5-4-2.5H40c-1 0-2 .5-4 2.5Z" fill="#fffdf6" />
      <path d="M41 60v10.5c3 4.5 11 4.5 14 0V60Z" fill="#e0a07c" />
      <path
        d="M29.5 41c0 18 8 26 18.5 26s18.5-8 18.5-26c0-13-8-18-18.5-18s-18.5 5-18.5 18Z"
        fill="#f7cba8"
      />
      <path
        d="M27.5 45C24 29 35 20 48 20s24 9 20.5 25c-2-7-6-11-10-14-6 3-15 3-21 0-4 3-8 7-10 14Z"
        fill="#6b4a3a"
      />
    </g>
    <path
      d="M34 29c4-4 9-5.5 14-5.5M61 29c-1.5-1.5-3-3-5-3.7"
      fill="none"
      stroke="#9a7460"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
    <path
      d="M28 46c-2 6 0 10 2 13M68 46c2 6 0 10-2 13"
      fill="none"
      stroke="#6b4a3a"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    <g className="robot-eyes" fill="#4a3227">
      <ellipse cx="40.5" cy="47" rx="2.5" ry="3.2" />
      <ellipse cx="55.5" cy="47" rx="2.5" ry="3.2" />
      <circle cx="41.4" cy="45.8" r=".9" fill="#fff" />
      <circle cx="56.4" cy="45.8" r=".9" fill="#fff" />
    </g>
    <path
      d="M37 41c1.5-1.5 4-1.7 5.5-.8M53.5 40.2c1.5-.9 4-.7 5.5.8M47 52c.8.9 1.7.9 2.5 0M42.5 57c3 3.6 8 3.6 11 0"
      fill="none"
      stroke="#4a3227"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <circle cx="35.5" cy="54" r="3.6" fill="#f28b82" opacity=".55" />
    <circle cx="60.5" cy="54" r="3.6" fill="#f28b82" opacity=".55" />
    <path
      d="M20 95v-8M27 95V84M34 95V83M41 95V85M55 95V85M62 95V83M69 95V84M76 95v-8"
      stroke="#c9777c"
      strokeWidth="1.7"
      strokeLinecap="round"
      opacity=".8"
    />
    <g fill="#ffcf49" stroke="#4a3227" strokeWidth="1.6">
      <path
        transform="translate(6.5 13) scale(.78)"
        d="M29.5 59l1.3 2.6 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4Z"
        strokeLinejoin="round"
      />
    </g>
  </>
);

/* do'ppili kubik bola: [x, y, eni, bo'yi, rang]; hajm — o'ng va ustki yuzalar */
const px = (list: [number, number, number, number, string][]) =>
  list.map(([x, y, w, h, fill], i) => (
    <path key={i} fill={fill} d={`M${x} ${y}h${w}v${h}h-${w}Z`} />
  ));
function Box({
  at: [x, y, w, h],
  d,
  face,
  side,
  top,
}: {
  at: [number, number, number, number];
  d: number;
  face: string;
  side: string;
  top: string;
}) {
  const up = Math.round(d * 7) / 10;
  return (
    <>
      <path fill={side} d={`M${x + w} ${y}l${d}-${up}v${h}l-${d} ${up}Z`} />
      <path fill={top} d={`M${x} ${y}l${d}-${up}h${w}l-${d} ${up}Z`} />
      {px([[x, y, w, h, face]])}
    </>
  );
}
const HAIR = '#2a201c',
  WHITE = '#fff',
  INK = '#1d2330',
  CAP = '#0d5735';
const Voxel = () => (
  <>
    <Box at={[12, 76, 64, 24]} d={9} face="#1f9d55" side="#137040" top="#34c472" />
    <Box at={[34, 68, 20, 9]} d={6} face="#e39a63" side="#b9713f" top="#f5b985" />
    {px([
      [36, 77, 5, 13, '#f4f4f0'],
      [47, 77, 5, 13, '#f4f4f0'],
      [41, 77, 6, 6, '#137040'],
    ])}
    <Box at={[20, 32, 48, 38]} d={10} face="#f8bd86" side="#d08a53" top="#ffd3a6" />
    {px([
      [20, 32, 48, 7, HAIR],
      [20, 39, 6, 10, HAIR],
      [62, 39, 6, 8, HAIR],
      [32, 39, 8, 3, HAIR],
    ])}
    <path fill="#1b1411" d="M68 32l10-7v18l-10 7Z" />
    <Box at={[19, 17, 50, 16]} d={10} face="#147a4b" side={CAP} top="#1fa367" />
    {px(
      [23, 37, 51].flatMap(
        (x) =>
          [
            [x + 4, 20, 4, 11, WHITE],
            [x, 24, 12, 4, WHITE],
            [x + 4, 24, 4, 4, '#e23b2e'],
          ] as [number, number, number, number, string][],
      ),
    )}
    {px([[19, 31, 50, 2, CAP]])}
    <g className="robot-eyes">
      {px([
        [29, 47, 9, 9, WHITE],
        [33, 47, 5, 9, INK],
        [33, 47, 2, 3, WHITE],
        [50, 47, 9, 9, WHITE],
        [54, 47, 5, 9, INK],
        [54, 47, 2, 3, WHITE],
      ])}
    </g>
    {px([
      [24, 57, 5, 4, '#f28d6b'],
      [59, 57, 5, 4, '#f28d6b'],
      [36, 59, 16, 3, '#7b2d20'],
      [38, 62, 12, 3, '#7b2d20'],
      [38, 59, 12, 2, WHITE],
    ])}
  </>
);

const FACES: Record<ThemeBase, [viewBox: string, face: (p: { id: string }) => ReactNode]> = {
  asl: ['0 0 64 64', Asl],
  daftar: ['13 9 70 70', Daftar],
  campus: ['13 11 70 70', Campus],
  comic: ['9 4 76 76', Comic],
  notebook: ['12 2 74 74', Notebook],
  voxel: ['11 6 76 76', Voxel],
};
export function RobotFace({ base }: { base: string }) {
  const id = useId().replace(/[^\w-]/g, '');
  const [viewBox, Face] = FACES[base as ThemeBase] || FACES.asl;
  return (
    <span className="robot-avatar" data-face={base} aria-hidden="true">
      <svg className="robot-face" viewBox={viewBox} focusable="false">
        <Face id={id} />
      </svg>
    </span>
  );
}
