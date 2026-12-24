import { describe, expect, test } from "vitest";
import { createBackup, parseBackup, sessionsToRestore } from "./backup";
import { mergeGarage } from "./backup-merge";
import type { Session } from "./db/sessions";
import { DEFAULT_GARAGE, type Garage } from "./garage";
import type { Car } from "./cars";

const session = (id: string, samples = 1): Session => ({
  id, startedAt: 5, endedAt: 9, source: "قارئ بلوتوث", simulated: false, adapter: "ELM327", vin: "LTEST000000000000",
  supported: ["010D"], carId: "main", samples: Array.from({ length: samples }, (_, i) => ({ t: 5 + i, values: { "010D": 60 } })),
  faults: { readAt: 6, mil: true, stored: ["P0171"], pending: [], permanent: null }, trip: { km: 1, litres: 0.1 },
});
const refuel = { id: "r1", date: "2026-12-01", odometer: 10_000, litres: 40, full: true };
const garage: Garage = { ...DEFAULT_GARAGE, odometer: 10_000, refuels: [refuel] };

const car: Car = { id: "main", name: "سيارتي", note: "", garage, updatedAt: 3, deleted: false };

test("نسخة ثم استعادة تعيد البيانات نفسها", () => {
  const restored = parseBackup(createBackup([session("a")], [car], 100));
  expect(restored).toEqual({ createdAt: 100, sessions: [session("a")], cars: [car] });
});

describe("parseBackup يرفض ما ليس نسخة صالحة", () => {
  test.each(["", "{", "[]", "null", '{"app":"other"}', '{"app":"byd-diag","version":99,"sessions":[]}'])("%j", (text) => {
    expect(() => parseBackup(text)).toThrow(/[\u0600-\u06FF]/);
  });
  test("جلسة تالفة توقف الاستعادة بدل إدخال بيانات خاطئة", () => {
    const raw = JSON.parse(createBackup([session("a")], [car], 1));
    raw.sessions[0].samples = "x";
    expect(() => parseBackup(JSON.stringify(raw))).toThrow();
  });
  test("قيم وأكواد غير معروفة تُحذف", () => {
    const raw = JSON.parse(createBackup([session("a")], [car], 1));
    raw.sessions[0].samples[0].values = { "010D": 60, evil: 1, "0105": "hot" };
    raw.sessions[0].faults.stored = ["P0171", "<script>"];
    const [s] = parseBackup(JSON.stringify(raw)).sessions;
    expect(s.samples[0].values).toEqual({ "010D": 60 });
    expect(s.faults!.stored).toEqual(["P0171"]);
  });
});

test("الاستعادة لا تستبدل جلسة محلية إلا بنسخة أكمل", () => {
  const local = [session("same", 3), session("older", 1)];
  const incoming = [session("same", 2), session("older", 4), session("new")];
  expect(sessionsToRestore(local, incoming).map((s) => s.id)).toEqual(["older", "new"]);
});

describe("mergeGarage", () => {
  test("هاتف جديد يأخذ كل شيء من النسخة", () => expect(mergeGarage(DEFAULT_GARAGE, garage)).toEqual(garage));
  test("لا يضيع الأحدث محلياً", () => {
    const oil = DEFAULT_GARAGE.service.engineOil;
    const local: Garage = {
      ...garage, odometer: 12_000, levels: { coolant: { low: true, at: 50 } },
      service: { ...garage.service, engineOil: { ...oil, km: 11_000, date: "2026-12-20" } },
      refuels: [{ ...refuel, id: "r2", odometer: 11_000 }],
    };
    const backup: Garage = {
      ...garage, tankLitres: 48, levels: { coolant: { low: false, at: 10 }, washer: { low: false, at: 10 } },
      service: { ...garage.service, engineOil: { ...oil, km: 5_000, date: "2026-01-01" } },
    };
    const merged = mergeGarage(local, backup);
    expect(merged.odometer).toBe(12_000);
    expect(merged.tankLitres).toBe(48);
    expect(merged.service.engineOil.km).toBe(11_000);
    expect(merged.levels).toEqual({ coolant: { low: true, at: 50 }, washer: { low: false, at: 10 } });
    expect(merged.refuels.map((r) => r.id).sort()).toEqual(["r1", "r2"]);
  });
});
