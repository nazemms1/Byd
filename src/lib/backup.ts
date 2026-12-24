import type { Faults, Readings, Session } from "./db/sessions";
import { parseCar, type Car } from "./cars";
import { PIDS, type PidCommand } from "./obd/pids";

const APP = "byd-diag";
const VERSION = 1;

export interface Backup {
  createdAt: number;
  sessions: Session[];
  cars: Car[];
}

export const createBackup = (sessions: Session[], cars: Car[], now: number) =>
  JSON.stringify({ app: APP, version: VERSION, createdAt: now, sessions, cars });

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isPid = (v: unknown): v is PidCommand => typeof v === "string" && Object.hasOwn(PIDS, v);
const isCode = (v: unknown): v is string => typeof v === "string" && /^[PCBU][0-3][0-9A-F]{3}$/.test(v);

function check(ok: boolean): asserts ok {
  if (!ok) throw new Error("ملف النسخة الاحتياطية تالف، ولم يُستعد منه شيء.");
}

function parseFaults(raw: unknown): Faults | null {
  if (raw === null) return null;
  check(isRecord(raw) && isNumber(raw.readAt));
  const codes = (v: unknown) => {
    check(v === null || Array.isArray(v));
    return v && v.filter(isCode);
  };
  return {
    readAt: raw.readAt,
    ...(typeof raw.mil === "boolean" || raw.mil === null ? { mil: raw.mil } : {}),
    stored: codes(raw.stored),
    pending: codes(raw.pending),
    permanent: codes(raw.permanent),
  };
}

export function parseSession(raw: unknown): Session {
  check(isRecord(raw));
  const { id, startedAt, endedAt, source, simulated, adapter, vin, supported, samples, faults, trip, carId } = raw;
  check(typeof id === "string" && isNumber(startedAt) && (endedAt === null || isNumber(endedAt)));
  check(typeof source === "string" && typeof simulated === "boolean" && typeof adapter === "string");
  check((vin === null || typeof vin === "string") && Array.isArray(supported) && Array.isArray(samples));
  check(isRecord(trip) && isNumber(trip.km) && isNumber(trip.litres));
  return {
    id, startedAt, endedAt, source, simulated, adapter, vin,
    supported: supported.filter(isPid),
    samples: samples.map((s: unknown) => {
      check(isRecord(s) && isNumber(s.t) && isRecord(s.values));
      const values = Object.entries(s.values).filter(([pid, value]) => isPid(pid) && isNumber(value));
      return { t: s.t, values: Object.fromEntries(values) as Readings };
    }),
    faults: parseFaults(faults),
    trip: { km: trip.km, litres: trip.litres },
    ...(typeof carId === "string" ? { carId } : {}),
  };
}

export function parseBackup(text: string): Backup {
  let raw: unknown = null;
  try {
    raw = JSON.parse(text);
  } catch {
    // يُعامل كملف غير صالح
  }
  if (!isRecord(raw) || raw.app !== APP) throw new Error("هذا الملف ليس نسخة احتياطية من هذا التطبيق.");
  if (raw.version !== VERSION) throw new Error("هذه النسخة من إصدار أحدث. حدّث التطبيق ثم أعد المحاولة.");
  check(isNumber(raw.createdAt) && Array.isArray(raw.sessions) && Array.isArray(raw.cars));
  return {
    createdAt: raw.createdAt,
    sessions: raw.sessions.map(parseSession),
    cars: raw.cars.map((value: unknown) => {
      const car = parseCar(value);
      check(car !== null);
      return car;
    }),
  };
}

/** الجلسات الناقصة محلياً، أو التي تحوي نسختها قراءات أكثر. */
export function sessionsToRestore(local: Session[], incoming: Session[]): Session[] {
  const sizes = new Map(local.map((s) => [s.id, s.samples.length]));
  return incoming.filter((s) => s.samples.length > (sizes.get(s.id) ?? -1));
}
