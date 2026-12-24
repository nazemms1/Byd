import type { Faults } from "@/lib/db/sessions";
import { explainDtc, type Severity } from "@/lib/obd/dtc";
import { repairFor, type RepairLevel } from "@/lib/repairs";
import { Icon } from "./icons";

const SEVERITY: Record<Severity, { label: string; className: string }> = {
  stop: { label: "توقف وراجع فنياً", className: "bg-stop-soft text-stop" },
  soon: { label: "افحص قريباً", className: "bg-soon-soft text-soon" },
  monitor: { label: "راقب", className: "bg-accent-soft text-accent" },
};

const WHO: Record<RepairLevel, string> = {
  owner: "يمكنك البدء بنفسك",
  technician: "يحتاج فنياً",
  specialist: "مختص فقط، لا تصلحه بنفسك",
};

function Repair({ code }: { code: string }) {
  const guide = repairFor(code);
  if (!guide) return null;
  return (
    <details className="group mt-3 rounded-xl bg-raised">
      <summary className="flex min-h-12 list-none items-center gap-2 px-4 font-semibold [&::-webkit-details-marker]:hidden">
        <Icon name="wrench" className="size-5 text-accent" />
        خطوات الإصلاح
        <span className="ms-auto text-sm font-normal text-muted">{WHO[guide.who]}</span>
        <Icon name="chevron" className="size-5 text-muted group-open:rotate-180" />
      </summary>
      <ol className="list-outside list-decimal space-y-2 ps-9 pe-4 pb-4 leading-relaxed marker:font-bold marker:text-accent">
        {guide.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </details>
  );
}

function Fault({ code }: { code: string }) {
  const e = explainDtc(code);
  const badge = e.known ? SEVERITY[e.severity] : { label: "اعرضه على فني", className: "bg-soon-soft text-soon" };
  return (
    <li className="border-t border-line py-4 first:border-t-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-3">
        <bdi className="text-xl font-bold tabular-nums">{code}</bdi>
        <span className={`rounded-lg px-2.5 py-1 text-sm font-semibold ${badge.className}`}>{badge.label}</span>
      </div>
      <p className="mt-2 font-semibold">{e.title}</p>
      {e.known ? (
        <dl className="mt-2 grid gap-x-8 gap-y-2 leading-relaxed sm:grid-cols-2">
          <div>
            <dt className="text-sm text-muted">الأسباب المحتملة</dt>
            <dd>{e.causes}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">النصيحة</dt>
            <dd>{e.advice}</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-1 text-muted">هذا الكود ليس في القاموس. أعطه للفني كما هو.</p>
      )}
      <Repair code={code} />
    </li>
  );
}

const GROUPS = [
  ["stored", "المخزّنة", "أعطال أكدتها السيارة"],
  ["pending", "المعلّقة", "رُصدت ولم تتأكد بعد"],
  ["permanent", "الدائمة", "تبقى حتى تتأكد السيارة من الإصلاح"],
] as const;

export function FaultList({ faults }: { faults: Faults }) {
  return (
    <div className="divide-y divide-line">
      {GROUPS.map(([key, title, hint]) => {
        const codes = faults[key];
        return (
          <section key={key} className="py-5 first:pt-0 last:pb-0">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-bold">
                {title} <span className="text-sm font-normal text-muted">{hint}</span>
              </h2>
              {codes?.length === 0 && <span className="shrink-0 text-muted">لا أكواد</span>}
            </div>
            {codes === null && <p className="mt-1 text-soon">لم ترد السيارة، فلا يمكن الحكم بخلوّها من الأعطال.</p>}
            {codes && codes.length > 0 && (
              <ul>
                {codes.map((code) => (
                  <Fault key={code} code={code} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
