import { STATUS_LABELS, type Health, type HealthStatus } from "@/lib/health";
import { Icon, type IconName } from "./icons";
import { Alert, type Tone } from "./ui";

const STATUS: Record<HealthStatus, { label: string; className: string; icon: IconName }> = {
  ok: { label: STATUS_LABELS.ok, className: "bg-ok-soft text-ok", icon: "check" },
  watch: { label: STATUS_LABELS.watch, className: "bg-soon-soft text-soon", icon: "alert" },
  stop: { label: STATUS_LABELS.stop, className: "bg-stop-soft text-stop", icon: "alert" },
  unknown: { label: STATUS_LABELS.unknown, className: "bg-raised text-muted", icon: "signal" },
};

export function StatusBadge({ status }: { status: HealthStatus }) {
  const { label, className } = STATUS[status];
  return <span className={`rounded-lg px-2.5 py-1 text-sm font-semibold ${className}`}>{label}</span>;
}

export function HealthSummary({ health }: { health: Health }) {
  const { overall, systems } = health;
  const count = (s: HealthStatus) => systems.filter((x) => x.status === s).length;
  const view: Record<HealthStatus, [Tone, string, string]> = {
    ok: ["ok", "لا مشاكل ظاهرة", "كل ما يستطيع القارئ فحصه سليم. الفرامل والوسائد وخلايا البطارية تحتاج جهاز الوكيل."],
    watch: ["soon", "السيارة تحتاج انتباهاً", "راجع الأنظمة المعلّمة أدناه وخطوات إصلاحها."],
    stop: ["stop", "توقف وراجع فنياً", "يوجد خلل خطر. لا تكمل القيادة قبل فحصه."],
    unknown: ["info", "الفحص غير مكتمل", "لم ترد السيارة على بعض الطلبات، فلا يمكن الحكم عليها كلها."],
  };
  const [tone, title, text] = view[overall];
  return (
    <Alert tone={tone} title={title}>
      <p>{text}</p>
      <p className="mt-1 text-sm text-muted">
        سليم: {count("ok")}، يحتاج انتباهاً: {count("watch") + count("stop")}، غير مؤكد: {count("unknown")}
      </p>
    </Alert>
  );
}

export function HealthGrid({ health }: { health: Health }) {
  return (
    <ul className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2">
      {health.systems.map(({ id, name, status, findings, codes }) => {
        const { label, className, icon } = STATUS[status];
        return (
          <li key={id} className="flex gap-3 bg-panel p-4 last:odd:sm:col-span-2">
            <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${className}`}>
              <Icon name={icon} className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-semibold">{name}</span>
                <span className="text-sm text-muted">{label}</span>
              </p>
              <p className="mt-0.5 text-sm leading-relaxed text-muted">
                {codes.length > 0 && <bdi className="block font-semibold text-ink">{codes.join(" ")}</bdi>}
                {findings.join("، ") || (codes.length ? "" : status === "ok" ? "لا أكواد" : "لم تكتمل قراءة الأكواد")}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
