import { describe, expect, test } from "vitest";
import { fraction, sparkline } from "./chart";

describe("fraction", () => {
  test.each([
    [90, 0, 180, 0.5],
    [40, 40, 120, 0],
    [200, 0, 180, 1],
    [-5, 0, 180, 0],
  ])("%d ضمن %d..%d = %d", (v, min, max, f) => expect(fraction(v, min, max)).toBe(f));
});

describe("sparkline", () => {
  test("يمتد من اليسار إلى اليمين والأعلى قيمةً في الأعلى", () => {
    expect(sparkline([0, 10, 5], 100, 20)).toBe("0,20 50,0 100,10");
  });
  test("قيمة ثابتة ترسم خطاً في المنتصف", () => {
    expect(sparkline([4, 4], 100, 20)).toBe("0,10 100,10");
  });
  test("لا خط لأقل من قيمتين", () => expect(sparkline([4], 100, 20)).toBeNull());
});
