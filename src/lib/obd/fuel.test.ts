import { expect, test } from "vitest";
import { addInterval, economy, EMPTY_TRIP, type FuelSample } from "./fuel";

const run = (samples: FuelSample[]) =>
  samples.slice(1).reduce((trip, s, i) => addInterval(trip, samples[i], s), EMPTY_TRIP);

test("ساعة على 60 كم/س و4 لتر/س = 60 كم و4 لتر و6.67 لتر/100كم", () => {
  const trip = run(Array.from({ length: 3601 }, (_, i) => ({ t: i * 1000, speed: 60, rate: 4 })));
  expect(trip.km).toBeCloseTo(60, 6);
  expect(trip.litres).toBeCloseTo(4, 6);
  expect(economy(trip)).toBeCloseTo(6.6667, 3);
});
test("سرعة متغيرة تُحسب بمتوسط الفترة", () => {
  // 0→72 كم/س خلال 4 ثوانٍ = 40 متراً
  expect(run([{ t: 0, speed: 0, rate: 0 }, { t: 4000, speed: 72, rate: 0 }]).km).toBeCloseTo(0.04, 9);
});
test("لا صرفية عند مسافة صفر رغم استهلاك الوقود", () => {
  const trip = run([{ t: 0, speed: 0, rate: 1 }, { t: 1000, speed: 0, rate: 1 }]);
  expect(trip.litres).toBeGreaterThan(0);
  expect(economy(trip)).toBeNull();
});
test("فترة تنقصها قراءة لا تدخل في الحساب", () => {
  expect(run([{ t: 0, speed: 60, rate: null }, { t: 1000, speed: 60, rate: 4 }])).toEqual(EMPTY_TRIP);
});
test("فجوة الانقطاع لا تُحسب مسافة", () => {
  expect(run([{ t: 0, speed: 60, rate: 4 }, { t: 60_000, speed: 60, rate: 4 }])).toEqual(EMPTY_TRIP);
});
test("سير على الكهرباء: صرفية وقود صفر", () => {
  expect(economy(run([{ t: 0, speed: 50, rate: 0 }, { t: 1000, speed: 50, rate: 0 }]))).toBe(0);
});
