import { describe, expect, test } from "vitest";
import type { Session } from "./db/sessions";
import { toJsonReport, toTextReport } from "./report";

const session: Session = {
  id: "s1", startedAt: Date.UTC(2026, 11, 24, 9), endedAt: Date.UTC(2026, 11, 24, 10),
  source: "محاكي: أعطال", simulated: true, adapter: "ELM327 v1.5", vin: "LTEST000000000000",
  supported: ["0105", "010D", "015B"],
  samples: [
    { t: 0, values: { "0105": 80, "010D": 0 } },
    { t: 1, values: { "0105": 90, "010D": 60 } },
  ],
  faults: { readAt: Date.UTC(2026, 11, 24, 9, 5), stored: ["P0171", "P1A3C"], pending: [], permanent: null },
  trip: { km: 60, litres: 4 },
};

describe("التقرير النصي", () => {
  const text = toTextReport(session);
  test("يصرّح بأن البيانات من المحاكي", () => expect(text).toContain("ليست من سيارة حقيقية"));
  test("المعروف بشرحه وغير المعروف كما هو", () => {
    expect(text).toMatch(/P0171.*خليط الوقود فقير/);
    expect(text).toMatch(/P1A3C.*غير معروف/);
  });
  test("يميّز «لا أكواد» عن «لم ترد السيارة»", () => {
    expect(text).toMatch(/المعلّقة: لا أكواد/);
    expect(text).toMatch(/الدائمة: لم ترد السيارة/);
  });
  test("أدنى وأعلى وآخر قيمة، دون القراءات التي لم تصل", () => {
    expect(text).toMatch(/حرارة سائل التبريد.*آخر 90.*أدنى 80.*أعلى 90/);
    expect(text).not.toContain("شحن البطارية");
  });
  test("الصرفية", () => expect(text).toContain("6.7 لتر/100 كم"));
  test("يخفي رقم الهيكل إلا إذا طُلب", () => {
    expect(text).not.toContain("LTEST000000000000");
    expect(toTextReport(session, { includeVin: true })).toContain("LTEST000000000000");
  });
  test("الأعطال غير المقروءة لا تظهر كأنها سليمة", () => {
    const t = toTextReport({ ...session, faults: null });
    expect(t).toContain("لم تُقرأ الأعطال");
    expect(t).not.toContain("لا أكواد");
  });
});

test("JSON يخفي رقم الهيكل افتراضياً ويحفظ العينات", () => {
  const parsed = JSON.parse(toJsonReport(session));
  expect(parsed.vin).toBeNull();
  expect(parsed.samples).toHaveLength(2);
  expect(parsed.simulated).toBe(true);
  expect(JSON.parse(toJsonReport(session, { includeVin: true })).vin).toBe("LTEST000000000000");
});
