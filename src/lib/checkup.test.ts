import { describe, expect, test } from "vitest";
import { lastCheckup, toCheckupReport } from "./checkup";
import type { Faults, Session } from "./db/sessions";
import { EMPTY_TRIP } from "./obd/fuel";

const faults = (readAt: number, stored: string[] = []): Faults => ({ readAt, stored, pending: [], permanent: [] });
const session = (id: string, patch: Partial<Session> = {}): Session => ({
  id, startedAt: 0, endedAt: 1, source: "قارئ بلوتوث", simulated: false, adapter: "ELM327", vin: "LTEST000000000000",
  supported: [], samples: [], faults: null, trip: EMPTY_TRIP, ...patch,
});

describe("آخر فحص", () => {
  test("أحدث جلسة قُرئت فيها الأعطال، ولو تلتها جلسات دون فحص", () => {
    const found = lastCheckup([session("c", { startedAt: 30 }), session("a", { faults: faults(10) }), session("b", { faults: faults(20) })]);
    expect(found?.session.id).toBe("b");
  });
  test("يجمع آخر قيمة لكل قراءة، فالبطيئة لا تأتي في كل عيّنة", () => {
    const samples = [{ t: 0, values: { "0105": 80, "012F": 50 } }, { t: 1, values: { "0105": 90 } }];
    expect(lastCheckup([session("a", { faults: faults(1), samples })])?.values).toEqual({ "0105": 90, "012F": 50 });
  });
  test("لا فحص بعد", () => expect(lastCheckup([session("a")])).toBeNull());
});

describe("تقرير الفحص للميكانيكي", () => {
  const state = {
    source: "قارئ بلوتوث", simulated: false, vin: "LTEST000000000000",
    readings: { "0105": 112, "0142": 13.9 },
    faults: faults(Date.UTC(2026, 11, 27, 9), ["P0171", "P1A3C"]),
  };
  const text = toCheckupReport("سيارتي", state);
  test("اسم السيارة، والأكواد بشرحها، وغير المعروف كما هو", () => {
    expect(text).toContain("سيارتي");
    expect(text).toMatch(/P0171.*خليط الوقود فقير/);
    expect(text).toMatch(/P1A3C.*غير معروف/);
  });
  test("الأنظمة التي تحتاج انتباهاً، والقراءات بوحداتها", () => {
    expect(text).toMatch(/التبريد.*أوقف السيارة بأمان/);
    expect(text).toContain("حرارة سائل التبريد: 112 °م");
    expect(text).toContain("جهد وحدة التحكم: 13.9 فولت");
  });
  test("لا يحمل رقم الهيكل أبداً", () => expect(text).not.toContain("LTEST"));
  test("يصرّح إن كانت البيانات من المحاكي", () => {
    expect(toCheckupReport("س", { ...state, simulated: true })).toContain("ليست من سيارة حقيقية");
    expect(text).not.toContain("ليست من سيارة حقيقية");
  });
});
