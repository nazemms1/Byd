import { describe, expect, test } from "vitest";
import { decodeDtc, explainDtc, parseDtcMessages } from "./dtc";

test.each([
  [0x01, 0x71, "P0171"],
  [0x1a, 0x3c, "P1A3C"],
  [0x0a, 0x80, "P0A80"],
  [0x40, 0x35, "C0035"],
  [0x92, 0x34, "B1234"],
  [0xc1, 0x00, "U0100"],
  [0xff, 0xff, "U3FFF"],
])("decodeDtc %i,%i = %s", (a, b, code) => expect(decodeDtc(a, b)).toBe(code));

describe("parseDtcMessages", () => {
  test("CAN: بايت العدد ثم الأكواد", () => {
    expect(parseDtcMessages("03", [[0x43, 2, 0x01, 0x71, 0x04, 0x20]])).toEqual(["P0171", "P0420"]);
  });
  test("CAN: صفر أكواد", () => {
    expect(parseDtcMessages("03", [[0x43, 0]])).toEqual([]);
  });
  test("ناقل أقدم: ثلاث خانات ثابتة دون بايت عدد، والأصفار حشو", () => {
    expect(parseDtcMessages("03", [[0x43, 0x01, 0x71, 0, 0, 0, 0]])).toEqual(["P0171"]);
  });
  test("يجمع ردود عدة وحدات دون تكرار", () => {
    expect(
      parseDtcMessages("07", [[0x47, 1, 0x03, 0x00], [0x47, 0], [0x47, 2, 0x03, 0x00, 0xc1, 0x00]]),
    ).toEqual(["P0300", "U0100"]);
  });
  test("يرفض رداً مبتوراً بدل إخفاء أكواد", () => {
    expect(() => parseDtcMessages("03", [[0x43, 3, 0x01, 0x71]])).toThrow();
  });
  test("يرفض رداً لخدمة أخرى", () => {
    expect(() => parseDtcMessages("03", [[0x47, 0]])).toThrow();
    expect(() => parseDtcMessages("03", [])).toThrow();
  });
});

describe("explainDtc", () => {
  test("كود معروف له شرح عربي", () => {
    const e = explainDtc("P0171");
    expect(e.known).toBe(true);
    expect(e.title).toMatch(/[\u0600-\u06FF]/);
  });
  test("كود غير موجود يظهر كما هو دون تخمين", () => {
    expect(explainDtc("P1A3C")).toEqual({ code: "P1A3C", known: false, title: "غير معروف" });
  });
  test("أسماء خصائص الكائنات ليست أكواداً", () => {
    expect(explainDtc("constructor").known).toBe(false);
  });
});
