import { describe, expect, test } from "vitest";
import type { Faults, Readings } from "./db/sessions";
import { assessHealth, systemOf, type SystemId } from "./health";

const clean: Faults = { readAt: 0, mil: false, stored: [], pending: [], permanent: [] };
const good: Readings = { "0105": 90, "0142": 14, "012F": 60, "015B": 60, "015C": 95 };
const status = (id: SystemId, readings: Readings = good, faults: Faults | null = clean) =>
  assessHealth(readings, faults).systems.find((s) => s.id === id)!.status;

test.each<[string, SystemId]>([
  ["P0217", "cooling"], ["P0128", "cooling"], ["P0171", "engine"], ["P0300", "engine"], ["P0420", "emissions"],
  ["P0562", "electrical"], ["P0700", "transmission"], ["P0A80", "hybrid"], ["P0AA6", "hybrid"],
  ["C0035", "brakes"], ["U0121", "brakes"], ["U0100", "network"], ["P1A3C", "other"], ["B1234", "other"],
])("%s يتبع %s", (code, system) => expect(systemOf(code)).toBe(system));

describe("assessHealth", () => {
  test("سيارة سليمة", () => {
    const h = assessHealth(good, clean);
    expect(h.overall).toBe("ok");
    expect(status("engine")).toBe("ok");
  });
  test("الفرامل لا تُعلن سليمة لأن القارئ العادي لا يراها", () => expect(status("brakes")).toBe("unknown"));
  test("دون فحص أعطال لا نحكم على المحرك", () => {
    expect(status("engine", good, null)).toBe("unknown");
    expect(assessHealth(good, null).overall).toBe("unknown");
  });
  test("قائمة لم ترد عليها السيارة تمنع الحكم بالسلامة", () => {
    expect(status("engine", good, { ...clean, stored: null })).toBe("unknown");
  });
  test("حرارة مرتفعة", () => {
    expect(status("cooling", { ...good, "0105": 112 })).toBe("stop");
    expect(status("cooling", { ...good, "0105": 106 })).toBe("watch");
    expect(assessHealth({ ...good, "0105": 112 }, clean).overall).toBe("stop");
  });
  test("جهد 12 فولت", () => {
    expect(status("electrical", { ...good, "0142": 11.6 })).toBe("watch");
    expect(status("electrical", { ...good, "0142": 15.6 })).toBe("watch");
  });
  test("كود خطر يوقف نظامه", () => expect(status("hybrid", good, { ...clean, stored: ["P0AA6"] })).toBe("stop"));
  test("كود مجهول يظهر في نظام مستقل ولا يضيع", () => {
    const h = assessHealth(good, { ...clean, stored: ["P1A3C"] });
    expect(h.systems.find((s) => s.id === "other")).toMatchObject({ status: "watch", codes: ["P1A3C"] });
    expect(assessHealth(good, clean).systems.some((s) => s.id === "other")).toBe(false);
  });
  test("لمبة المحرك مضاءة دون كود تستدعي الانتباه", () => {
    expect(status("engine", good, { ...clean, mil: true })).toBe("watch");
  });
});
