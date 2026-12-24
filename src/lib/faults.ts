import type { Faults } from "./db/sessions";
import { explainDtc, type Severity } from "./obd/dtc";

export interface FaultSummary {
  total: number;
  worst: Severity | null;
  /** لم ترد السيارة على إحدى القوائم */
  incomplete: boolean;
  text: string;
}

const RANK: Severity[] = ["monitor", "soon", "stop"];

function countText(total: number): string {
  if (total === 1) return "كود عطل واحد";
  if (total === 2) return "كودا عطل";
  return total <= 10 ? `${total} أكواد أعطال` : `${total} كود عطل`;
}

export function summarizeFaults({ stored, pending, permanent }: Faults): FaultSummary {
  const lists = [stored, pending, permanent];
  const codes = [...new Set(lists.flatMap((list) => list ?? []))];
  const ranks = codes.map((code) => {
    const e = explainDtc(code);
    return RANK.indexOf(e.known ? e.severity : "soon"); // المجهول يحتاج فنياً
  });
  const incomplete = lists.includes(null);
  if (!codes.length) {
    return { total: 0, worst: null, incomplete, text: incomplete ? "قراءة الأعطال غير مكتملة" : "لا أكواد أعطال" };
  }
  return { total: codes.length, worst: RANK[Math.max(...ranks)], incomplete, text: countText(codes.length) };
}
