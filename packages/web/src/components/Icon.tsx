const icons = {
  x: <path d="m6.5 6.5 11 11m0-11-11 11" />,
  heart: (
    <path
      d="M12 20.2C9 18 2.7 13 2.7 8.3a5.1 5.1 0 0 1 9.3-2.9 5.1 5.1 0 0 1 9.3 2.9C21.3 13 15 18 12 20.2Z"
      fill="currentColor"
    />
  ),
  plus: <path d="M5 12h14M12 5v14" />,
  join: <path d="M15 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M3 12h13m-5-5 5 5-5 5" />,
  group: (
    <>
      <circle cx="9" cy="7.7" r="3.4" />
      <path d="M2.5 20v-1a6.5 5.3 0 0 1 13 0v1M16 4.6c3.8.7 3.9 5.6 0 6.3m2.2 3c2.2 1 3.3 2.4 3.3 4.9v1" />
    </>
  ),
  deck: (
    <>
      <rect x="9" y="4.5" width="11.5" height="16.5" rx="2.5" transform="rotate(12 15 13)" />
      <path d="m6 17-1.6.3L2.1 5a1.8 1.8 0 0 1 1.4-2l7.9-1.3M13 12l1.5 2 3.2-3" />
    </>
  ),
  bowl: (
    <path d="M2 11h20c-1 5-4.7 8.5-10 8.5S3 16 2 11Zm6.5 10h7M7 7.5c2-2-2-3 0-5M12 7.5c2-2-2-3 0-5M17 7.5c2-2-2-3 0-5" />
  ),
  pin: (
    <>
      <path d="M19.5 10c0 5.3-7.5 11-7.5 11S4.5 15.3 4.5 10a7.5 7.5 0 0 1 15 0Z" />
      <circle cx="12" cy="10" r="2.6" />
    </>
  ),
  route: <path d="M3 11 21 3l-8 18-2-8-8-2Z" />,
  share: <path d="M12 15V3m-5 5 5-5 5 5M5 12H3.5v7a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7H19" />,
  check: <path d="m4 12 5 5L20 6" />,
  star: (
    <path
      d="m12 2 3 6.6 7 .9-5 5 1.25 7-6.25-3.4-6.25 3.4 1.25-7-5-5 7-.9Z"
      fill="currentColor"
      stroke="none"
    />
  ),
};

export function Icon({ name, size = 19 }: { name: keyof typeof icons; size?: number }) {
  return (
    <svg
      className="line-icon"
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.95"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {icons[name]}
    </svg>
  );
}
