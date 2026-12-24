import { describe, expect, test } from "vitest";
import { refuelEconomy, refuelProblem, type Refuel } from "./refuel";

let n = 0;
const fill = (odometer: number, litres: number, full = true): Refuel => ({ id: `r${++n}`, date: "2026-12-24", odometer, litres, full });

describe("refuelEconomy", () => {
  test("من خزان ممتلئ إلى ممتلئ", () => {
    const r = refuelEconomy([fill(10_000, 40), fill(10_800, 48)]);
    expect(r.average).toBeCloseTo(6, 6);
    expect(r.entries.map((e) => [e.odometer, e.economy])).toEqual([[10_800, 6], [10_000, null]]);
  });
  test("التعبئة الجزئية تُضاف إلى الفترة ولا تُحسب وحدها", () => {
    const r = refuelEconomy([fill(10_000, 40), fill(10_400, 20, false), fill(11_000, 40)]);
    expect(r.entries.map((e) => e.economy)).toEqual([6, null, null]);
  });
  test("ما قبل أول خزان ممتلئ لا يدخل الحساب", () => {
    expect(refuelEconomy([fill(9_000, 30, false), fill(10_000, 40), fill(10_500, 30)]).average).toBeCloseTo(6, 6);
  });
  test("المتوسط موزون بالمسافة، وترتيب الإدخال لا يهم", () => {
    const r = refuelEconomy([fill(11_100, 10), fill(10_000, 40), fill(11_000, 50)]);
    expect(r.average).toBeCloseTo((60 / 1100) * 100, 6);
  });
  test("لا نتيجة قبل تعبئتين كاملتين أو دون مسافة", () => {
    expect(refuelEconomy([]).average).toBeNull();
    expect(refuelEconomy([fill(10_000, 40)]).average).toBeNull();
    expect(refuelEconomy([fill(10_000, 40), fill(10_000, 5)]).average).toBeNull();
  });
});

describe("refuelProblem", () => {
  const ok = { odometer: 12_000, litres: 40 };
  test("إدخال سليم", () => expect(refuelProblem(ok, 65)).toBeNull());
  test("حقول ناقصة", () => {
    expect(refuelProblem({ ...ok, odometer: null }, 65)).toMatch(/العداد/);
    expect(refuelProblem({ ...ok, litres: 0 }, 65)).toMatch(/اللترات/);
  });
  test("لترات أكبر من الخزان", () => expect(refuelProblem({ ...ok, litres: 400 }, 65)).toMatch(/سعة الخزان/));
});
