import { useId } from "react";

// The BrandSight "Dial B" mark: a score dial (28 ticks, about 70% lit)
// around a bold B. The B is an outlined path (Inter ExtraBold) so it does
// not depend on any font. The tab icon (src/app/icon.svg) is a bolder,
// 16-tick sibling of this mark so it stays crisp at 16px.
const B_PATH =
  "M116 0H780C1110 0 1297 176 1297 416C1297 632 1141 767 962 774V790C1124 823 1239 941 1239 1112C1239 1337 1067 1490 734 1490H116ZM469 285V647H704C843 647 929 572 929 456C929 350 855 285 697 285ZM469 876V1208H680C802 1208 879 1145 879 1045C879 938 793 876 674 876Z";

export function BrandMark({ className }: { className?: string }) {
  const gradientId = useId();
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2563eb" />
          <stop offset="1" stopColor="#06b6d4" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill={`url(#${gradientId})`} />
      <g stroke="#fff" strokeWidth="3.2" strokeLinecap="round" fill="none">
        <path d="M32.00 12.50L32.00 5.00M36.34 12.99L38.01 5.68M40.46 14.43L43.71 7.67M44.16 16.75L48.83 10.89M47.25 19.84L53.11 15.17M49.57 23.54L56.33 20.29M51.01 27.66L58.32 25.99M51.50 32.00L59.00 32.00M51.01 36.34L58.32 38.01M49.57 40.46L56.33 43.71M47.25 44.16L53.11 48.83M44.16 47.25L48.83 53.11M40.46 49.57L43.71 56.33M36.34 51.01L38.01 58.32M32.00 51.50L32.00 59.00M27.66 51.01L25.99 58.32M23.54 49.57L20.29 56.33M19.84 47.25L15.17 53.11M16.75 44.16L10.89 48.83M14.43 40.46L7.67 43.71" />
        <path d="M12.99 36.34L5.68 38.01M12.50 32.00L5.00 32.00M12.99 27.66L5.68 25.99M14.43 23.54L7.67 20.29M16.75 19.84L10.89 15.17M19.84 16.75L15.17 10.89M23.54 14.43L20.29 7.67M27.66 12.99L25.99 5.68" strokeOpacity=".3" />
      </g>
      <path
        transform="translate(23.031 42) scale(0.01270 -0.01270)"
        d={B_PATH}
        fill="#fff"
      />
    </svg>
  );
}
