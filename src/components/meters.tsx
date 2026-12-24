import { fraction, sparkline } from "@/lib/chart";

// قوس 240 درجة مركزه (100,100) ونصف قطره 80
const ARC = "M30.72 140 A80 80 0 1 1 169.28 140";

interface GaugeProps {
  label: string;
  value: number;
  unit: string;
  max: number;
  note?: string;
}

export function Gauge({ label, value, unit, max, note }: GaugeProps) {
  return (
    <figure className="flex min-w-0 flex-col items-center">
      <svg
        direction="ltr"
        viewBox="0 0 200 162"
        className="w-full max-w-72"
        role="img"
        aria-label={`${label}: ${value.toFixed(0)} ${unit}`}
      >
        <path d={ARC} fill="none" strokeWidth="13" className="stroke-track" />
        <path
          d={ARC}
          fill="none"
          strokeWidth="13"
          pathLength={100}
          strokeDasharray={`${fraction(value, 0, max) * 100} 200`}
          className="stroke-accent motion-safe:transition-[stroke-dasharray] motion-safe:duration-700"
        />
        <g textAnchor="middle">
          <text x="100" y="112" className="fill-ink text-[46px] font-bold tabular-nums">
            {value.toFixed(0)}
          </text>
          <text x="100" y="136" className="fill-muted text-[14px]">
            {unit}
          </text>
          <text x="31" y="159" className="fill-muted text-[12px]">
            0
          </text>
          <text x="169" y="159" className="fill-muted text-[12px]">
            {max}
          </text>
        </g>
      </svg>
      <figcaption className="mt-1 text-center font-semibold">
        {label}
        {note && <span className="block text-sm font-normal text-muted">{note}</span>}
      </figcaption>
    </figure>
  );
}

const BAR_COLORS = { accent: "bg-accent", soon: "bg-soon", stop: "bg-stop" };

export function Bar({ value, max = 100, tone = "accent" }: { value: number; max?: number; tone?: keyof typeof BAR_COLORS }) {
  return (
    <div aria-hidden className="h-2 overflow-hidden rounded-full bg-track">
      <div
        className={`h-full rounded-full motion-safe:transition-[width] motion-safe:duration-700 ${BAR_COLORS[tone]}`}
        style={{ width: `${fraction(value, 0, max) * 100}%` }}
      />
    </div>
  );
}

export function Sparkline({ values }: { values: number[] }) {
  const points = sparkline(values, 100, 36);
  return (
    <svg aria-hidden viewBox="0 -2 100 40" preserveAspectRatio="none" className="h-10 w-full">
      {points && (
        <polyline
          points={points}
          fill="none"
          strokeWidth="2"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className="stroke-accent"
        />
      )}
    </svg>
  );
}
