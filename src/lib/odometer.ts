import type { Session } from "./db/sessions";

/** أعلى قراءة معروفة للعداد: من السيارة الحقيقية أو مما أدخله المستخدم. */
export function latestOdometer(sessions: Session[], manual: number | null, refuels: { odometer: number }[] = []): number | null {
  const known = sessions
    .filter((s) => !s.simulated)
    .flatMap((s) => s.samples.findLast((x) => x.values["01A6"] !== undefined)?.values["01A6"] ?? []);
  if (manual !== null) known.push(manual);
  known.push(...refuels.map((r) => r.odometer));
  return known.length ? known.reduce((a, b) => Math.max(a, b)) : null;
}
