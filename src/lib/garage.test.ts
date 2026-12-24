import { expect, test } from "vitest";
import { DEFAULT_GARAGE, levelState, parseGarage, serviceStatus } from "./garage";

const now = new Date(2026, 11, 24).getTime();
const oil = { km: 10_000, date: "2026-06-24", everyKm: 15_000, everyMonths: 12 };

test("الموعد بالمسافة أو بالزمن، أيهما أسبق", () => {
  expect(serviceStatus(oil, 12_000, now)).toMatchObject({ state: "ok", kmLeft: 13_000 });
  expect(serviceStatus(oil, 24_500, now)).toMatchObject({ state: "soon", kmLeft: 500 });
  expect(serviceStatus(oil, 25_000, now)).toMatchObject({ state: "due", kmLeft: 0 });
  expect(serviceStatus({ ...oil, date: "2025-12-01" }, 12_000, now).state).toBe("due");
  expect(serviceStatus({ ...oil, date: "2026-01-10" }, 12_000, now)).toMatchObject({ state: "soon", daysLeft: 17 });
});
test("دون سجل أو عداد لا نفترض أن الصيانة بخير", () => {
  expect(serviceStatus({ ...oil, km: null, date: null }, 12_000, now).state).toBe("unknown");
  expect(serviceStatus({ ...oil, date: null }, null, now).state).toBe("unknown");
  expect(serviceStatus({ ...oil, km: null }, null, now).state).toBe("ok");
});
test("بند دون مدة زمنية يعتمد المسافة فقط", () => {
  expect(serviceStatus({ km: 0, date: "2020-01-01", everyKm: 45_000, everyMonths: null }, 10_000, now)).toMatchObject({ state: "ok", daysLeft: null });
});
test("فحص المستوى يقدم بعد 30 يوماً", () => {
  const day = 86_400_000;
  expect(levelState(undefined, now)).toBe("unknown");
  expect(levelState({ low: false, at: now - 5 * day }, now)).toBe("ok");
  expect(levelState({ low: false, at: now - 31 * day }, now)).toBe("stale");
  expect(levelState({ low: true, at: now - 31 * day }, now)).toBe("low");
});
test("parseGarage يتحمل بيانات تالفة أو ناقصة", () => {
  expect(parseGarage(null)).toEqual(DEFAULT_GARAGE);
  expect(parseGarage("{oops")).toEqual(DEFAULT_GARAGE);
  expect(parseGarage('{"tankLitres":-3,"odometer":"x","service":{"engineOil":{"km":5}}}')).toMatchObject({
    tankLitres: 65, odometer: null, service: { engineOil: { km: 5, date: null, everyKm: 15_000, everyMonths: 12 } },
  });
  const g = { ...DEFAULT_GARAGE, tankLitres: 60, odometer: 20_000 };
  expect(parseGarage(JSON.stringify(g))).toEqual(g);
});
test("سجل التعبئة يُقرأ وتُحذف مدخلاته التالفة", () => {
  const good = { id: "a", date: "2026-12-01", odometer: 1000, litres: 40, full: true };
  const saved = JSON.stringify({ refuels: [good, { ...good, litres: -1 }, null, { ...good, date: "x" }] });
  expect(parseGarage(saved).refuels).toEqual([good]);
  expect(parseGarage("{}").refuels).toEqual([]);
});
