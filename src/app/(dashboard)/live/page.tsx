"use client";

import type { ReactNode } from "react";
import { Bar, Gauge, Sparkline } from "@/components/meters";
import { Alert, NotConnected, PageTitle, Panel } from "@/components/ui";
import { COOLANT_LIMIT_C, liveNotices } from "@/lib/obd/notices";
import { PIDS, type PidCommand } from "@/lib/obd/pids";
import { formatReading } from "@/lib/report";
import { useDiag } from "@/lib/session/use-diag";

const DETAILS: PidCommand[] = ["0104", "0111", "010F", "0146", "011F", "01A6", "0131", "0130", "0121"];

function detailText(pid: PidCommand, value: number) {
  if (pid !== "011F") return `${Math.round(value).toLocaleString("en")} ${PIDS[pid].unit}`;
  const minutes = Math.floor(value / 60);
  return minutes < 60 ? `${minutes} دقيقة` : `${Math.floor(minutes / 60)} ساعة و${minutes % 60} دقيقة`;
}

export default function LivePage() {
  const { status, readings, recent } = useDiag();
  const speed = readings["010D"];
  const rpm = readings["010C"];
  const tooHot = (pid: PidCommand, value: number) => pid === "0105" && value >= COOLANT_LIMIT_C;

  const metrics: [PidCommand, (value: number) => ReactNode][] = [
    ["0105", (v) => <Bar value={v} max={130} tone={tooHot("0105", v) ? "stop" : "accent"} />],
    ["015C", (v) => <Bar value={v} max={150} />],
    ["015B", (v) => <Bar value={v} />],
    ["012F", (v) => <Bar value={v} />],
    ["015E", () => <Sparkline values={recent.flatMap((r) => r["015E"] ?? [])} />],
    ["0142", (v) => <Bar value={v} max={16} />],
  ];

  return (
    <>
      <PageTitle title="القراءات الحية" />
      {status === "idle" && <NotConnected icon="gauge" what="لا توجد قراءات لأن التطبيق غير متصل." />}
      {status === "connected" && !Object.keys(readings).length && <Panel>بانتظار أول قراءة…</Panel>}
      {liveNotices(readings).map((n) => (
        <Alert key={n.kind} tone={n.kind}>
          {n.text}
        </Alert>
      ))}
      {(speed !== undefined || rpm !== undefined) && (
        <Panel className="flex justify-evenly gap-4 *:flex-1 sm:py-8">
          {speed !== undefined && <Gauge label="السرعة" value={speed} unit={PIDS["010D"].unit} max={180} />}
          {rpm !== undefined && (
            <Gauge
              label="دورات المحرك"
              value={rpm}
              unit={PIDS["010C"].unit}
              max={6000}
              note={rpm === 0 ? "المحرك متوقف" : undefined}
            />
          )}
        </Panel>
      )}
      <dl className="flex flex-wrap gap-3">
        {metrics.map(([pid, visual]) => {
          const value = readings[pid];
          if (value === undefined) return null;
          return (
            <div
              key={pid}
              className="flex min-w-36 flex-1 basis-[30%] flex-col rounded-2xl border border-line bg-panel p-4 sm:p-5"
            >
              <dt className="text-sm text-muted">{PIDS[pid].label}</dt>
              <dd className="flex flex-1 flex-col">
                <p className="mt-1 mb-3 flex items-baseline gap-1.5">
                  <bdi className={`text-3xl font-bold tabular-nums ${tooHot(pid, value) ? "text-stop" : ""}`}>
                    {formatReading(pid, value)}
                  </bdi>
                  <span className="text-sm text-muted">{PIDS[pid].unit}</span>
                </p>
                <div className="mt-auto">{visual(value)}</div>
              </dd>
            </div>
          );
        })}
      </dl>
      {DETAILS.some((pid) => readings[pid] !== undefined) && (
        <Panel>
          <h2 className="text-lg font-bold">تفاصيل أكثر</h2>
          <dl className="mt-2 grid gap-x-10 sm:grid-cols-2">
            {DETAILS.map((pid) => {
              const value = readings[pid];
              if (value === undefined) return null;
              return (
                <div key={pid} className="flex items-baseline justify-between gap-4 border-b border-line py-3">
                  <dt className="text-muted">{PIDS[pid].label}</dt>
                  <dd className="shrink-0 font-semibold tabular-nums">{detailText(pid, value)}</dd>
                </div>
              );
            })}
          </dl>
        </Panel>
      )}
    </>
  );
}
