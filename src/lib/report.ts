import type { Session } from "./db/sessions";
import { explainDtc } from "./obd/dtc";
import { economy } from "./obd/fuel";
import { PIDS, type PidCommand } from "./obd/pids";

interface ReportOptions {
  /** رقم الهيكل بيان خاص، فلا يدخل التقرير إلا بطلب صريح. */
  includeVin?: boolean;
  carName?: string;
}

export const formatDate = (ms: number) =>
  new Date(ms).toLocaleString("ar-u-nu-latn", { dateStyle: "medium", timeStyle: "short" });

export const formatReading = (pid: PidCommand, value: number) => value.toFixed(PIDS[pid].digits);

export function faultLines(title: string, codes: string[] | null): string[] {
  if (codes === null) return [`${title}: لم ترد السيارة`];
  if (!codes.length) return [`${title}: لا أكواد`];
  return [
    `${title}:`,
    ...codes.map((code) => {
      const e = explainDtc(code);
      return e.known ? `- ${code}: ${e.title}. الأسباب المحتملة: ${e.causes}. النصيحة: ${e.advice}` : `- ${code}: ${e.title}`;
    }),
  ];
}

export function toTextReport(session: Session, { includeVin = false, carName = "BYD Seal 05" }: ReportOptions = {}): string {
  const { faults, trip } = session;
  const consumption = economy(trip);
  const readings = session.supported.flatMap((pid) => {
    const values = session.samples.flatMap((s) => s.values[pid] ?? []);
    if (!values.length) return [];
    const f = (v: number) => formatReading(pid, v);
    const min = values.reduce((a, b) => Math.min(a, b));
    const max = values.reduce((a, b) => Math.max(a, b));
    return [`- ${PIDS[pid].label} (${PIDS[pid].unit}): آخر ${f(values.at(-1)!)}، أدنى ${f(min)}، أعلى ${f(max)}`];
  });

  return [
    `تقرير تشخيص ${carName}`,
    ...(session.simulated ? ["تنبيه: بيانات محاكاة، ليست من سيارة حقيقية"] : []),
    `المصدر: ${session.source}`,
    `القارئ: ${session.adapter}`,
    `البداية: ${formatDate(session.startedAt)}`,
    `النهاية: ${session.endedAt ? formatDate(session.endedAt) : "لم تُغلق الجلسة"}`,
    ...(includeVin && session.vin ? [`رقم الهيكل: ${session.vin}`] : []),
    "",
    "== الأعطال ==",
    ...(faults
      ? [
          `وقت القراءة: ${formatDate(faults.readAt)}`,
          ...faultLines("المخزّنة", faults.stored),
          ...faultLines("المعلّقة", faults.pending),
          ...faultLines("الدائمة", faults.permanent),
        ]
      : ["لم تُقرأ الأعطال في هذه الجلسة"]),
    "",
    `== القراءات (${session.samples.length} عيّنة) ==`,
    ...(readings.length ? readings : ["لا قراءات"]),
    "",
    "== الوقود ==",
    `المسافة: ${trip.km.toFixed(2)} كم`,
    `الوقود المستهلك: ${trip.litres.toFixed(3)} لتر`,
    `الصرفية: ${consumption === null ? "غير متاحة" : `${consumption.toFixed(1)} لتر/100 كم`}`,
    "",
    "الشرح إرشادي ولا يغني عن فحص فني مختص.",
  ].join("\n");
}

export const toJsonReport = (session: Session, { includeVin = false }: ReportOptions = {}) =>
  JSON.stringify({ ...session, vin: includeVin ? session.vin : null }, null, 2);
