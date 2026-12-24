"use client";

import { Bar, Sparkline } from "@/components/meters";
import { RefuelLog } from "@/components/refuel-log";
import { NotConnected, PageTitle, Panel } from "@/components/ui";
import { economy } from "@/lib/obd/fuel";
import { useGarage } from "@/lib/use-garage";
import { useDiag } from "@/lib/session/use-diag";

export default function FuelPage() {
  const { status, readings, recent, trip } = useDiag();
  const level = readings["012F"];
  const rate = readings["015E"];
  const consumption = economy(trip);
  const { tankLitres } = useGarage();
  const litresLeft = level === undefined ? null : (level / 100) * tankLitres;
  const range = litresLeft !== null && consumption ? (litresLeft / consumption) * 100 : null;
  const totals = [
    ["المسافة", trip.km.toFixed(2), "كم"],
    ["الوقود المستهلك", trip.litres.toFixed(3), "لتر"],
  ];

  return (
    <>
      <PageTitle title="الوقود">
        الصرفية = اللترات ÷ المسافة × 100. تشمل البنزين فقط، ولا تحسب الكهرباء المستهلكة من البطارية.
      </PageTitle>
      {status === "idle" ? (
        <NotConnected icon="fuel" what="ابدأ جلسة ليُحسب مستوى الخزان والصرفية." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Panel className="flex flex-col justify-between md:row-span-2">
            <div>
              <h2 className="text-muted">صرفية هذه الجلسة</h2>
              {consumption === null ? (
                <p className="mt-3 leading-relaxed">تظهر بعد أن تتحرك السيارة ويصل معدل الاستهلاك.</p>
              ) : (
                <p className="mt-2 flex items-baseline gap-2">
                  <bdi className="text-7xl font-bold tabular-nums">{consumption.toFixed(1)}</bdi>
                  <span className="text-muted">لتر/100 كم</span>
                </p>
              )}
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-line pt-5">
              {totals.map(([label, value, unit]) => (
                <div key={label}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="mt-1 text-2xl font-semibold tabular-nums">
                    <bdi>{value}</bdi> <span className="text-sm font-normal text-muted">{unit}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>
          {level !== undefined && (
            <Panel>
              <h2 className="text-muted">الوقود في الخزان</h2>
              <p className="mt-1 mb-4 flex items-baseline gap-2">
                <bdi className="text-4xl font-bold tabular-nums">{litresLeft!.toFixed(1)}</bdi>
                <span className="text-muted">لتر من {tankLitres}</span>
                <bdi className="ms-auto text-lg font-semibold tabular-nums">{Math.round(level)}%</bdi>
              </p>
              <Bar value={level} />
              {range !== null && (
                <p className="mt-3 text-sm text-muted">يكفي نحو {Math.round(range / 10) * 10} كم بصرفية هذه الجلسة، دون احتساب الكهرباء.</p>
              )}
            </Panel>
          )}
          {rate !== undefined && (
            <Panel>
              <h2 className="text-muted">معدل الاستهلاك الآن</h2>
              <p className="mt-1 mb-3 flex items-baseline gap-2">
                <bdi className="text-4xl font-bold tabular-nums">{rate.toFixed(1)}</bdi>
                <span className="text-muted">لتر/ساعة</span>
              </p>
              <Sparkline values={recent.flatMap((r) => r["015E"] ?? [])} />
            </Panel>
          )}
        </div>
      )}
      <RefuelLog />
    </>
  );
}
