import { expect, test } from "vitest";
import dictionary from "@/data/dtc-ar.json";
import { repairFor } from "./repairs";

test.each(Object.keys(dictionary))("%s له خطوات إصلاح", (code) => {
  const guide = repairFor(code)!;
  expect(guide.steps.length).toBeGreaterThanOrEqual(3);
});
test("الجهد العالي والفرامل لمختص فقط", () => {
  for (const code of ["P0A7F", "P0A80", "P0AA6", "C0035", "U0121"]) expect(repairFor(code)!.who).toBe("specialist");
});
test("كود غير معروف دون خطوات مخترعة", () => expect(repairFor("P1A3C")).toBeNull());
