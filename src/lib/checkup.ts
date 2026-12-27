import type { Faults, Readings, Session } from "./db/sessions";
import { assessHealth, STATUS_LABELS } from "./health";
import { PIDS, type PidCommand } from "./obd/pids";
import { faultLines, formatDate, formatReading } from "./report";

/** أحدث جلسة قُرئت فيها الأعطال، مع آخر قيمة وصلت لكل قراءة فيها. */
export function lastCheckup(sessions: Session[]): { session: Session & { faults: Faults }; values: Readings } | null {
  const checked = sessions.filter((s): s is Session & { faults: Faults } => s.faults !== null);
  if (!checked.length) return null;
  const session = checked.reduce((a, b) => (b.faults.readAt > a.faults.readAt ? b : a));
  return { session, values: Object.assign({}, ...session.samples.map((s) => s.values)) };
}

interface CheckupState {
  source: string;
  simulated: boolean;
  readings: Readings;
  faults: Faults;
}

/** ملخص قصير يُرسل للميكانيكي. لا يدخله رقم الهيكل، لأنه يخرج من الجهاز. */
export function toCheckupReport(carName: string, { source, simulated, readings, faults }: CheckupState): string {
  const { overall, systems } = assessHealth(readings, faults);
  const attention = systems
    .filter((s) => s.status === "watch" || s.status === "stop")
    .map((s) => `- ${[`${s.name}: ${STATUS_LABELS[s.status]}`, ...s.findings, s.codes.join("، ")].filter(Boolean).join(". ")}`);
  const values = (Object.keys(readings) as PidCommand[]).map(
    (pid) => `- ${PIDS[pid].label}: ${formatReading(pid, readings[pid]!)} ${PIDS[pid].unit}`,
  );
  return [
    `تقرير فحص ${carName}`,
    ...(simulated ? ["تنبيه: بيانات محاكاة، ليست من سيارة حقيقية"] : []),
    `وقت الفحص: ${formatDate(faults.readAt)}`,
    `المصدر: ${source}`,
    `التقييم العام: ${STATUS_LABELS[overall]}`,
    "",
    "== الأعطال ==",
    ...faultLines("المخزّنة", faults.stored),
    ...faultLines("المعلّقة", faults.pending),
    ...faultLines("الدائمة", faults.permanent),
    "",
    "== ما يحتاج انتباهاً ==",
    ...(attention.length ? attention : ["لا شيء مما يستطيع القارئ فحصه"]),
    "",
    "== القراءات ==",
    ...(values.length ? values : ["لا قراءات"]),
    "",
    "الشرح إرشادي ولا يغني عن فحص فني مختص.",
  ].join("\n");
}
