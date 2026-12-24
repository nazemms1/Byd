"use client";

import { useState } from "react";
import { Bar } from "@/components/meters";
import { Alert, PageTitle, Panel } from "@/components/ui";
import { dailyStats, pickSessions, type DayStats } from "@/lib/stats";
import { useSessions } from "@/lib/use-sessions";

const show = (value: number | null, digits = 0) => (value === null ? "–" : value.toFixed(digits));

function dayName(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("ar-u-nu-latn", { weekday: "long", day: "numeric", month: "long" });
}

function Day({ stats }: { stats: DayStats }) {
  const minutes = Math.round(stats.movingMs / 60_000);
  const main = [
    ["المسافة", show(stats.km, 1), "كم"],
    ["أقصى سرعة", show(stats.maxSpeed), "كم/س"],
    ["متوسط السرعة", show(stats.avgSpeed), "كم/س"],
    ["الصرفية", show(stats.economy, 1), "لتر/100 كم"],
  ];
  const more = [
    ["عدد مرات التسجيل", String(stats.sessions)],
    ["تشغيلات محرك البنزين", String(stats.engineStarts)],
    ["وقت الحركة", minutes < 60 ? `${minutes} دقيقة` : `${Math.floor(minutes / 60)} ساعة و${minutes % 60} دقيقة`],
    ["الوقود المستهلك", `${stats.litres.toFixed(2)} لتر`],
    ["السير على الكهرباء", stats.electricShare === null ? "–" : `${Math.round(stats.electricShare * 100)}% من المسافة`],
  ];
  return (
    <Panel>
      <h2 className="text-xl font-bold">{dayName(stats.day)}</h2>
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4">
        {main.map(([label, value, unit]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1">
              <bdi className="text-4xl font-bold tabular-nums">{value}</bdi> <span className="text-sm text-muted">{unit}</span>
            </dd>
          </div>
        ))}
      </dl>
      <dl className="mt-6 grid gap-x-10 border-t border-line pt-2 sm:grid-cols-2">
        {more.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-2.5">
            <dt className="text-muted">{label}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export default function StatsPage() {
  const { sessions: all, failed } = useSessions();
  const [selected, setSelected] = useState<string | null>(null);
  const { sessions, simulated } = pickSessions(all ?? []);
  const days = dailyStats(sessions);
  const current = days.find((d) => d.day === selected) ?? days[0];
  const longest = Math.max(...days.map((d) => d.km), 0.001);

  return (
    <>
      <PageTitle title="الإحصاءات اليومية">
        تُحسب من الوقت الذي كان فيه التطبيق متصلاً فقط. ما قدته دون اتصال لا يظهر هنا.
      </PageTitle>
      {failed && <Alert tone="stop">تعذّر الوصول إلى السجل المحفوظ على هذا الجهاز.</Alert>}
      {simulated && <Alert tone="soon">هذه أرقام من المحاكي. ستختفي من الإحصاءات عند أول اتصال بسيارتك.</Alert>}
      {all && !current && <Panel>لا بيانات بعد. تبدأ الإحصاءات مع أول جلسة اتصال.</Panel>}
      {current && <Day stats={current} />}
      {days.length > 1 && (
        <Panel>
          <h2 className="text-lg font-bold">الأيام السابقة</h2>
          <ul className="mt-3 divide-y divide-line">
            {days.map((d) => (
              <li key={d.day}>
                <button
                  type="button"
                  aria-pressed={d === current}
                  onClick={() => setSelected(d.day)}
                  className="grid min-h-14 w-full grid-cols-[8.5rem_1fr_5rem] items-center gap-3 rounded-lg px-2 text-start hover:bg-raised aria-pressed:font-bold aria-pressed:text-accent"
                >
                  <span>{dayName(d.day)}</span>
                  <Bar value={d.km} max={longest} />
                  <span className="text-end tabular-nums">{d.km.toFixed(1)} كم</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
