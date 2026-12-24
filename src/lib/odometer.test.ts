import { expect, test } from "vitest";
import type { Session } from "./db/sessions";
import { latestOdometer } from "./odometer";

const s = (simulated: boolean, km: number) =>
  ({ simulated, samples: [{ t: 0, values: { "01A6": km } }, { t: 1, values: {} }] }) as unknown as Session;

test("تعبئة الوقود تحدّث العداد", () => {
  expect(latestOdometer([], 11_000, [{ odometer: 13_000 }])).toBe(13_000);
});
test("يأخذ أعلى قراءة حقيقية ويتجاهل المحاكي", () => {
  expect(latestOdometer([s(true, 99_999), s(false, 12_000)], 11_000)).toBe(12_000);
  expect(latestOdometer([s(true, 99_999)], 11_000)).toBe(11_000);
  expect(latestOdometer([s(true, 99_999)], null)).toBeNull();
});
