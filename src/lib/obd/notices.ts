import type { Readings } from "../db/sessions";

export interface Notice {
  kind: "stop" | "info";
  text: string;
}

/** حد تحذيري عام، وليس رقماً من مواصفات BYD. */
export const COOLANT_LIMIT_C = 110;

export function liveNotices(readings: Readings): Notice[] {
  const notices: Notice[] = [];
  const coolant = readings["0105"];
  if (coolant !== undefined && coolant >= COOLANT_LIMIT_C) {
    notices.push({
      kind: "stop",
      text: `حرارة سائل التبريد ${coolant}°م. أوقف السيارة بأمان وأطفئها، ولا تفتح غطاء التبريد وهو ساخن، وراجع فنياً.`,
    });
  }
  if (readings["010C"] === 0) {
    notices.push({ kind: "info", text: "محرك البنزين متوقف الآن. هذا طبيعي في السيارة الهجينة وليس عطلاً." });
  }
  return notices;
}
