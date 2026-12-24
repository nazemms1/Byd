import { describe, expect, test } from "vitest";
import type { Readings, Session } from "./db/sessions";
import { EMPTY_TRIP } from "./obd/fuel";
import { dailyStats, pickSessions } from "./stats";

const at = (day: number, h = 9, m = 0, s = 0) => new Date(2026, 11, day, h, m, s).getTime();
const session = (startedAt: number, values: Readings[], stepMs = 1000, extra: Partial<Session> = {}): Session => ({
  id: String(startedAt), startedAt, endedAt: null, source: "", simulated: false, adapter: "", vin: null, supported: [],
  samples: values.map((v, i) => ({ t: startedAt + i * stepMs, values: v })), faults: null, trip: EMPTY_TRIP, ...extra,
});
const steady = (n: number, v: Readings) => Array.from({ length: n }, () => v);

describe("dailyStats", () => {
  test("ساعة على 60 كم/س و4 لتر/س", () => {
    const [day] = dailyStats([session(at(24), steady(3601, { "010D": 60, "015E": 4, "010C": 1500 }))]);
    expect(day).toMatchObject({ day: "2026-12-24", sessions: 1, maxSpeed: 60 });
    expect(day.km).toBeCloseTo(60, 5);
    expect(day.litres).toBeCloseTo(4, 5);
    expect(day.economy).toBeCloseTo(6.667, 2);
    expect(day.avgSpeed).toBeCloseTo(60, 5);
    expect(day.movingMs).toBe(3_600_000);
  });
  test("متوسط السرعة لا يحسب وقت الوقوف", () => {
    const [day] = dailyStats([session(at(24), [...steady(5, { "010D": 0 }), ...steady(5, { "010D": 40 })])]);
    expect(day.avgSpeed).toBeGreaterThan(35);
    expect(day.maxSpeed).toBe(40);
  });
  test("تشغيل محرك البنزين هو الانتقال من صفر إلى دوران", () => {
    const rpm = [0, 0, 1200, 1300, 0, 1100].map((v) => ({ "010C": v }));
    expect(dailyStats([session(at(24), rpm)])[0].engineStarts).toBe(2);
  });
  test("محرك يعمل عند بداية التسجيل لا يُحسب تشغيلاً لم نشاهده", () => {
    expect(dailyStats([session(at(24), steady(3, { "010C": 1200 }))])[0].engineStarts).toBe(0);
  });
  test("المسافة تُحسب دون معدل الوقود، والصرفية تبقى غير متاحة", () => {
    const [day] = dailyStats([session(at(24), steady(3, { "010D": 60 }))]);
    expect(day.km).toBeGreaterThan(0);
    expect(day.economy).toBeNull();
  });
  test("نسبة السير على الكهرباء", () => {
    const values = [...steady(3, { "010D": 50, "010C": 0 }), ...steady(2, { "010D": 50, "010C": 1500 })];
    expect(dailyStats([session(at(24), values)])[0].electricShare).toBeCloseTo(0.5, 5);
  });
  test("تجمع جلسات اليوم، وتوزع الرحلة العابرة لمنتصف الليل، والأحدث أولاً", () => {
    const night = session(at(23, 23, 59, 58), steady(5, { "010D": 36 }));
    const days = dailyStats([night, session(at(24, 9), steady(3, { "010D": 80 })), session(at(24, 18), steady(3, { "010D": 20 }))]);
    expect(days.map((d) => [d.day, d.sessions])).toEqual([["2026-12-24", 2], ["2026-12-23", 1]]);
    expect(days[1].km).toBeCloseTo(0.01, 6);
    expect(days[0].maxSpeed).toBe(80);
  });
  test("قيم غائبة تبقى null لا صفراً", () => {
    expect(dailyStats([session(at(24), [{}])])[0]).toMatchObject({ maxSpeed: null, avgSpeed: null, economy: null, electricShare: null });
  });
});

test("بيانات السيارة لا تختلط بالمحاكي", () => {
  const real = session(1, []);
  const mock = session(2, [], 1000, { simulated: true });
  expect(pickSessions([mock, real])).toEqual({ sessions: [real], simulated: false });
  expect(pickSessions([mock])).toEqual({ sessions: [mock], simulated: true });
  expect(pickSessions([])).toEqual({ sessions: [], simulated: false });
});
