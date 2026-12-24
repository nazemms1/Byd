import type { Refuel } from "./refuel";

export type ServiceId =
  | "engineOil" | "airFilter" | "cabinFilter" | "fuelFilter" | "brakeFluid"
  | "sparkPlugs" | "transmissionOil" | "powerCoolant" | "brakes" | "coolantCheck";
export type LevelId = "engineOil" | "coolant" | "brakeFluid" | "washer" | "tyres";

export interface ServiceRecord {
  /** قراءة العداد عند آخر صيانة */
  km: number | null;
  /** تاريخ آخر صيانة، YYYY-MM-DD */
  date: string | null;
  everyKm: number;
  everyMonths: number | null;
}

export interface LevelCheck {
  low: boolean;
  at: number;
}

export interface Garage {
  tankLitres: number;
  odometer: number | null;
  service: Record<ServiceId, ServiceRecord>;
  levels: Partial<Record<LevelId, LevelCheck>>;
  refuels: Refuel[];
}

const every = (everyKm: number, everyMonths: number | null): ServiceRecord => ({ km: null, date: null, everyKm, everyMonths });

/**
 * الفترات من جدول BYD الأوروبي لطراز Seal U DM-i، وهو الأقرب المتاح وليس جدول Seal 05.
 * سعة الخزان من auto-data.net. كلها قابلة للتعديل من شاشة الصيانة.
 */
export const DEFAULT_GARAGE: Garage = {
  tankLitres: 65,
  odometer: null,
  service: {
    engineOil: every(15_000, 12),
    airFilter: every(15_000, 12),
    cabinFilter: every(30_000, 24),
    fuelFilter: every(30_000, 24),
    brakeFluid: every(30_000, 24),
    coolantCheck: every(30_000, 24),
    brakes: every(30_000, 24),
    sparkPlugs: every(45_000, null),
    transmissionOil: every(60_000, 48),
    powerCoolant: every(90_000, 72),
  },
  levels: {},
  refuels: [],
};

const DAY = 86_400_000;
const LEVEL_CHECK_DAYS = 30;
const SOON_KM = 1000;
const SOON_DAYS = 30;

export interface ServiceStatus {
  state: "unknown" | "ok" | "soon" | "due";
  kmLeft: number | null;
  daysLeft: number | null;
}

/** الموعد بالمسافة أو بالزمن، أيهما أسبق. */
export function serviceStatus(record: ServiceRecord, odometer: number | null, now: number): ServiceStatus {
  const { km, date, everyKm, everyMonths } = record;
  const kmLeft = km !== null && odometer !== null ? km + everyKm - odometer : null;
  let daysLeft: number | null = null;
  if (date && everyMonths !== null) {
    const [y, m, d] = date.split("-").map(Number);
    daysLeft = Math.round((new Date(y, m - 1 + everyMonths, d).getTime() - now) / DAY);
  }
  if (kmLeft === null && daysLeft === null) return { state: "unknown", kmLeft, daysLeft };
  const within = (km: number, days: number) =>
    (kmLeft !== null && kmLeft <= km) || (daysLeft !== null && daysLeft <= days);
  return { state: within(0, 0) ? "due" : within(SOON_KM, SOON_DAYS) ? "soon" : "ok", kmLeft, daysLeft };
}

export type LevelState = "unknown" | "ok" | "low" | "stale";

export function levelState(check: LevelCheck | undefined, now: number): LevelState {
  if (!check) return "unknown";
  if (check.low) return "low";
  return now - check.at > LEVEL_CHECK_DAYS * DAY ? "stale" : "ok";
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const positive = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
const kilometres = (v: unknown) => (v === 0 || positive(v) ? v : null);
const isoDate = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

const isRefuel = (r: unknown): r is Refuel =>
  isRecord(r) && typeof r.id === "string" && isoDate(r.date) !== null && positive(r.odometer) && positive(r.litres) && typeof r.full === "boolean";

/** يقرأ المحفوظ ويستبدل أي قيمة تالفة بالافتراضي. */
export function parseGarage(json: string | null): Garage {
  let raw: unknown = null;
  try {
    raw = JSON.parse(json ?? "null");
  } catch {
    // محفوظ تالف: نعود للافتراضي
  }
  if (!isRecord(raw)) return DEFAULT_GARAGE;
  const service = isRecord(raw.service) ? raw.service : {};
  const levels = isRecord(raw.levels) ? raw.levels : {};
  return {
    tankLitres: positive(raw.tankLitres) ? raw.tankLitres : DEFAULT_GARAGE.tankLitres,
    odometer: kilometres(raw.odometer),
    service: Object.fromEntries(
      Object.entries(DEFAULT_GARAGE.service).map(([id, base]) => {
        const r = isRecord(service[id]) ? service[id] : {};
        return [
          id,
          {
            km: kilometres(r.km),
            date: isoDate(r.date),
            everyKm: positive(r.everyKm) ? r.everyKm : base.everyKm,
            everyMonths: positive(r.everyMonths) ? r.everyMonths : base.everyMonths,
          },
        ];
      }),
    ) as Garage["service"],
    levels: Object.fromEntries(
      Object.entries(levels).filter(([, c]) => isRecord(c) && typeof c.low === "boolean" && typeof c.at === "number"),
    ) as Garage["levels"],
    refuels: Array.isArray(raw.refuels) ? raw.refuels.filter(isRefuel) : [],
  };
}
