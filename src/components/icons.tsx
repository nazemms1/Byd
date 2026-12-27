const PATHS = {
  plug: "M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0V8ZM12 17v4",
  gauge: "M4.5 18a9 9 0 1 1 15 0M12 14l4-5M12 14h.01",
  fuel: "M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M3.5 20h12M5 11h9M14 8h2.5L19 10.5V17a1.5 1.5 0 0 1-3 0v-2.5h-2",
  alert: "M12 4 2.5 20h19L12 4ZM12 10v4.5M12 17.2h.01",
  home: "M4 11.5 12 5l8 6.5M6 10v9.500h12V10M10 19.500V14h4v5.500",
  stethoscope: "M9 5H6v5a4 4 0 0 0 8 0V5h-3M10 14v1.500a4.500 4.500 0 0 0 9 0V13M19 13a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3Z",
  chart: "M4 20h16M7 20v-6M12 20V6M17 20v-9",
  wrench: "M14.500 6.500a4 4 0 0 1 5-1l-2.500 2.500 1 2 2 1 .5-.5a4 4 0 0 1-5.500 4L9 20.500a2 2 0 0 1-3-3l6-6a4 4 0 0 1 2.500-5Z",
  signal: "M5 12.500a10 10 0 0 1 14 0M8 15.500a6 6 0 0 1 8 0M12 19h.01M2.500 9.500a14 14 0 0 1 19 0",
  battery: "M3 8h15v8H3zM21 11v2M6 11v2M9 11v2",
  save: "M12 4v10M8 10.500l4 4 4-4M5 16v3h14v-3",
  car: "M4 16v-3l2-5.500h12l2 5.500v3H4ZM4 13h16M6 16v2.500M18 16v2.500",
  drop: "M12 4s6 6.500 6 10.500a6 6 0 0 1-12 0C6 10.500 12 4 12 4Z",
  road: "M8 4 5 20M16 4l3 16M12 5v2M12 11v2M12 17v2",
  history: "M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5M12 8v4.5l3 1.8",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z",
  check: "M5 12.5 10 17.5 19.5 7",
  chevron: "m6 9 6 6 6-6",
  logout: "M10 4h8a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-8M7 8l-4 4 4 4M3 12h11",
  lock: "M6 11h12v9H6ZM8 11V8a4 4 0 0 1 8 0v3",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-6" }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
