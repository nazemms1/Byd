import type { Faults, Readings } from "./db/sessions";
import { explainDtc } from "./obd/dtc";
import { COOLANT_LIMIT_C } from "./obd/notices";

export type SystemId =
  | "engine" | "cooling" | "hybrid" | "electrical" | "fuel" | "transmission" | "emissions" | "network" | "brakes" | "other";
export type HealthStatus = "ok" | "watch" | "stop" | "unknown";

export const STATUS_LABELS: Record<HealthStatus, string> = { ok: "سليم", watch: "يحتاج انتباهاً", stop: "توقف", unknown: "غير مؤكد" };

export interface SystemHealth {
  id: SystemId;
  name: string;
  status: HealthStatus;
  findings: string[];
  codes: string[];
}

export interface Health {
  overall: HealthStatus;
  systems: SystemHealth[];
}

const NAMES: Record<SystemId, string> = {
  engine: "محرك البنزين",
  cooling: "التبريد",
  hybrid: "نظام الهجين",
  electrical: "الكهرباء 12 فولت",
  fuel: "الوقود",
  transmission: "ناقل الحركة",
  emissions: "العادم والانبعاثات",
  network: "شبكة وحدات التحكم",
  brakes: "الفرامل والثبات",
  other: "أكواد غير مصنّفة",
};

const COOLING = new Set(["P0117", "P0118", "P0128", "P0217"]);

/** نظام الكود حسب التقسيم القياسي. أكواد الشركة المصنّعة لا يُخمَّن نظامها. */
export function systemOf(code: string): SystemId {
  if (COOLING.has(code)) return "cooling";
  if (code === "U0121" || code.startsWith("C0")) return "brakes";
  if (code.startsWith("U0")) return "network";
  if (/^P0[ABC]/.test(code)) return "hybrid";
  if (/^P0[0-3]/.test(code)) return "engine";
  if (code.startsWith("P04")) return "emissions";
  if (/^P0[56]/.test(code)) return "electrical";
  if (/^P0[7-9]/.test(code)) return "transmission";
  return "other";
}

const RANK: Record<HealthStatus, number> = { ok: 0, unknown: 1, watch: 2, stop: 3 };
const worst = (list: HealthStatus[]) => list.reduce<HealthStatus>((a, b) => (RANK[b] > RANK[a] ? b : a), "ok");

/** حدود عامة للتنبيه، وليست أرقاماً من مواصفات BYD. */
const LIMITS = { coolantWatch: 105, oilWatch: 125, voltageLow: 12, voltageHigh: 15.2, fuelLow: 15, chargeLow: 10 };

export function assessHealth(readings: Readings, faults: Faults | null): Health {
  const lists = faults ? [faults.stored, faults.pending, faults.permanent] : [];
  const codes = [...new Set(lists.flatMap((l) => l ?? []))];
  const codesComplete = faults !== null && !lists.includes(null);
  const notes: Partial<Record<SystemId, [HealthStatus, string][]>> = {};
  const note = (id: SystemId, status: HealthStatus, text: string) => (notes[id] ??= []).push([status, text]);

  const { "0105": coolant, "015C": oil, "0142": voltage, "012F": fuel, "015B": charge } = readings;
  if (coolant === undefined) note("cooling", "unknown", "لم تصل قراءة الحرارة");
  else if (coolant >= COOLANT_LIMIT_C) note("cooling", "stop", `الحرارة ${coolant}°م. أوقف السيارة بأمان`);
  else if (coolant >= LIMITS.coolantWatch) note("cooling", "watch", `الحرارة ${coolant}°م، أعلى من المعتاد`);
  else note("cooling", "ok", `الحرارة ${coolant}°م`);

  if (oil !== undefined) note("engine", oil >= LIMITS.oilWatch ? "watch" : "ok", `حرارة الزيت ${oil}°م`);
  if (faults?.mil && !codes.length) note("engine", "watch", "لمبة المحرك مضاءة دون كود قياسي. افحصها بجهاز الوكيل");

  if (voltage === undefined) note("electrical", "unknown", "لم تصل قراءة الجهد");
  else {
    const text = `الجهد ${voltage.toFixed(1)} فولت`;
    if (voltage < LIMITS.voltageLow) note("electrical", "watch", `${text}، منخفض. افحص بطارية 12 فولت`);
    else if (voltage > LIMITS.voltageHigh) note("electrical", "watch", `${text}، مرتفع. افحص نظام الشحن`);
    else note("electrical", "ok", text);
  }

  if (fuel === undefined) note("fuel", "unknown", "لم تصل قراءة مستوى الوقود");
  else note("fuel", fuel <= LIMITS.fuelLow ? "watch" : "ok", `المستوى ${Math.round(fuel)}%`);

  if (charge !== undefined) note("hybrid", charge <= LIMITS.chargeLow ? "watch" : "ok", `الشحن ${Math.round(charge)}%`);
  note("hybrid", "ok", "صحة خلايا البطارية تحتاج جهاز الوكيل");
  note("brakes", "unknown", "أكواد ABS والوسائد لا تظهر عادةً في القارئ العادي");

  const systems = (Object.keys(NAMES) as SystemId[]).flatMap((id): SystemHealth[] => {
    const own = codes.filter((code) => systemOf(code) === id);
    if (id === "other" && !own.length) return [];
    const fromCodes = own.map((code): HealthStatus => {
      const e = explainDtc(code);
      return e.known && e.severity === "stop" ? "stop" : "watch";
    });
    const entries = notes[id] ?? [];
    const coverage: HealthStatus = codesComplete || id === "fuel" ? "ok" : "unknown";
    return [
      {
        id,
        name: NAMES[id],
        status: worst([coverage, ...fromCodes, ...entries.map(([s]) => s)]),
        findings: entries.map(([, text]) => text),
        codes: own,
      },
    ];
  });

  // الفرامل غير مرئية دائماً للقارئ العادي، فلا تمنع وحدها الحكم العام
  const relevant = systems.filter((s) => s.id !== "brakes" || s.status !== "unknown");
  return { overall: worst(relevant.map((s) => s.status)), systems };
}
