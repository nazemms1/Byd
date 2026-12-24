import type { Session } from "./db/sessions";
import { addInterval, economy, EMPTY_TRIP, isContinuous, type Trip } from "./obd/fuel";

export interface DayStats {
  /** YYYY-MM-DD بتوقيت الجهاز */
  day: string;
  sessions: number;
  engineStarts: number;
  maxSpeed: number | null;
  /** متوسط السرعة أثناء الحركة، دون وقت الوقوف */
  avgSpeed: number | null;
  movingMs: number;
  km: number;
  litres: number;
  economy: number | null;
  /** حصة المسافة المقطوعة ومحرك البنزين متوقف */
  electricShare: number | null;
}

interface Totals {
  sessions: number;
  engineStarts: number;
  maxSpeed: number | null;
  movingMs: number;
  km: number;
  /** المسافة التي عُرفت خلالها دورات المحرك */
  rpmKm: number;
  electricKm: number;
  trip: Trip;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function dayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** إحصاءات كل يوم من الجلسات المسجلة، الأحدث أولاً. ما لم يُسجَّل لا يظهر هنا. */
export function dailyStats(sessions: Session[]): DayStats[] {
  const days = new Map<string, Totals>();
  const dayOf = (t: number) => {
    const key = dayKey(t);
    let totals = days.get(key);
    if (!totals) {
      totals = { sessions: 0, engineStarts: 0, maxSpeed: null, movingMs: 0, km: 0, rpmKm: 0, electricKm: 0, trip: EMPTY_TRIP };
      days.set(key, totals);
    }
    return totals;
  };

  for (const { startedAt, samples } of sessions) {
    dayOf(startedAt).sessions++;
    samples.forEach((sample, i) => {
      const day = dayOf(sample.t);
      const { "010D": speed, "010C": rpm, "015E": rate } = sample.values;
      if (speed !== undefined) day.maxSpeed = Math.max(day.maxSpeed ?? 0, speed);
      const before = samples[i - 1];
      if (!before || !isContinuous(before.t, sample.t)) return;

      const { "010D": speed0, "010C": rpm0, "015E": rate0 } = before.values;
      if (rpm0 === 0 && rpm !== undefined && rpm > 0) day.engineStarts++;
      if (speed === undefined || speed0 === undefined) return;
      const ms = sample.t - before.t;
      const km = (((speed0 + speed) / 2) * ms) / 3_600_000;
      if (km > 0) day.movingMs += ms;
      day.km += km;
      if (rpm !== undefined && rpm0 !== undefined) {
        day.rpmKm += km;
        if (rpm === 0 && rpm0 === 0) day.electricKm += km;
      }
      day.trip = addInterval(
        day.trip,
        { t: before.t, speed: speed0, rate: rate0 ?? null },
        { t: sample.t, speed, rate: rate ?? null },
      );
    });
  }

  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, d]) => ({
      day,
      sessions: d.sessions,
      engineStarts: d.engineStarts,
      maxSpeed: d.maxSpeed,
      avgSpeed: d.movingMs ? d.km / (d.movingMs / 3_600_000) : null,
      movingMs: d.movingMs,
      km: d.km,
      litres: d.trip.litres,
      economy: economy(d.trip),
      electricShare: d.rpmKm ? d.electricKm / d.rpmKm : null,
    }));
}

/** جلسات السيارة الحقيقية وحدها إن وُجدت، وإلا جلسات المحاكي مع التصريح بذلك. */
export function pickSessions(all: Session[]): { sessions: Session[]; simulated: boolean } {
  const real = all.filter((s) => !s.simulated);
  if (real.length || !all.length) return { sessions: real, simulated: false };
  return { sessions: all, simulated: true };
}
